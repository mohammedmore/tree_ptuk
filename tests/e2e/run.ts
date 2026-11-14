import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createIsolatedTestEnv } from "./harness/index.ts";
import type {
  E2ERunnerOptions,
  E2ERunSummary,
  E2ETestCase,
  E2ETestRegistry,
  E2ETestResult,
  E2ETier,
  E2ETierSummary,
} from "./harness/types.ts";
import {
  aiMajor,
  boundaryCatalog,
  cseMajor,
  diplomaMajor,
  edgeCatalog,
  normalCatalog,
} from "./fixtures/index.ts";

const E2E_DIR = path.dirname(fileURLToPath(import.meta.url));
const TIER_DIRS: readonly string[] = ["tier1", "tier2", "tier3", "tier4"];

function parseCliArgs(argv: string[]): E2ERunnerOptions {
  const options: E2ERunnerOptions = {
    tier: "all",
  };

  for (const arg of argv) {
    if (arg === "--smoke") {
      options.tier = "smoke";
      continue;
    }
    if (arg === "--headed") {
      options.headed = true;
      continue;
    }
    if (arg === "--json") {
      options.json = true;
      continue;
    }
    if (arg.startsWith("--tier=")) {
      const raw = arg.slice("--tier=".length).trim().toLowerCase();
      if (raw === "smoke" || raw === "all") {
        options.tier = raw;
      } else if (raw === "1" || raw === "2" || raw === "3" || raw === "4") {
        options.tier = Number(raw) as 1 | 2 | 3 | 4;
      } else {
        throw new Error(`Invalid --tier value: ${raw}`);
      }
      continue;
    }
    if (arg.startsWith("--filter=")) {
      options.filter = arg.slice("--filter=".length).trim();
      continue;
    }
    throw new Error(`Unknown CLI argument: ${arg}`);
  }

  return options;
}

function collectE2eFilesInDir(dirPath: string): string[] {
  if (!fs.existsSync(dirPath)) {
    return [];
  }
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectE2eFilesInDir(fullPath));
    } else if (entry.isFile() && entry.name.endsWith(".e2e.ts")) {
      files.push(fullPath);
    }
  }

  return files.sort((a, b) => a.localeCompare(b));
}

function discoverTestFiles(): string[] {
  const files: string[] = [];
  const smokeFile = path.join(E2E_DIR, "smoke.e2e.ts");
  if (fs.existsSync(smokeFile)) {
    files.push(smokeFile);
  }
  for (const tierDir of TIER_DIRS) {
    files.push(...collectE2eFilesInDir(path.join(E2E_DIR, tierDir)));
  }
  return files;
}

interface ImportedTestModule {
  tests?: unknown;
  registerTests?: (registry: E2ETestRegistry) => void;
}

function isE2ETestCase(candidate: unknown): candidate is E2ETestCase {
  if (!candidate || typeof candidate !== "object") return false;
  const obj = candidate as Partial<E2ETestCase>;
  return (
    typeof obj.id === "string" &&
    (obj.tier === 1 ||
      obj.tier === 2 ||
      obj.tier === 3 ||
      obj.tier === 4 ||
      obj.tier === "smoke") &&
    typeof obj.feature === "string" &&
    typeof obj.title === "string" &&
    typeof obj.run === "function"
  );
}

async function loadTestCases(files: string[]): Promise<E2ETestCase[]> {
  const registeredById = new Map<string, E2ETestCase>();
  const registry: E2ETestRegistry = {
    register: (testCase: E2ETestCase) => {
      registeredById.set(testCase.id, testCase);
    },
  };

  for (const filePath of files) {
    const mod = (await import(
      pathToFileURL(filePath).href
    )) as ImportedTestModule;

    if (typeof mod.registerTests === "function") {
      mod.registerTests(registry);
    }
    if (Array.isArray(mod.tests)) {
      for (const item of mod.tests) {
        if (isE2ETestCase(item) && !registeredById.has(item.id)) {
          registeredById.set(item.id, item);
        }
      }
    }
  }

  return Array.from(registeredById.values());
}

function filterTests(
  allTests: E2ETestCase[],
  options: E2ERunnerOptions,
): E2ETestCase[] {
  const tierFilter = options.tier ?? "all";
  const substring = options.filter ? options.filter.toLowerCase() : "";

  return allTests.filter((testCase) => {
    if (tierFilter !== "all" && testCase.tier !== tierFilter) {
      return false;
    }
    if (substring) {
      const haystack = [
        testCase.id,
        testCase.feature,
        testCase.title,
        ...(testCase.tags ?? []),
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(substring)) {
        return false;
      }
    }
    return true;
  });
}

function mergeSeedCatalogs() {
  const byCode = new Map(normalCatalog.map((c) => [c.code, c]));
  for (const course of [...edgeCatalog, ...boundaryCatalog]) {
    if (!byCode.has(course.code)) {
      byCode.set(course.code, course);
    }
  }
  return Array.from(byCode.values());
}

function buildTierSummaries(results: E2ETestResult[]): E2ETierSummary[] {
  const order: E2ETier[] = ["smoke", 1, 2, 3, 4];
  const map = new Map<E2ETier, E2ETierSummary>();

  for (const r of results) {
    const existing = map.get(r.tier) ?? {
      tier: r.tier,
      total: 0,
      passed: 0,
      failed: 0,
    };
    existing.total += 1;
    if (r.passed) {
      existing.passed += 1;
    } else {
      existing.failed += 1;
    }
    map.set(r.tier, existing);
  }

  const summaries: E2ETierSummary[] = [];
  for (const tier of order) {
    const item = map.get(tier);
    if (item) {
      summaries.push(item);
    }
  }
  return summaries;
}

function printHumanSummary(summary: E2ERunSummary): void {
  process.stdout.write("\n=== E2E Run Summary ===\n");
  for (const tierSummary of summary.tiers) {
    process.stdout.write(
      `Tier ${String(tierSummary.tier)}: ${tierSummary.passed}/${tierSummary.total} passed (${tierSummary.failed} failed)\n`,
    );
  }
  process.stdout.write(
    `Total: ${summary.passed}/${summary.total} passed, ${summary.failed} failed in ${summary.durationMs}ms\n`,
  );

  const failedResults = summary.results.filter((r) => !r.passed);
  if (failedResults.length > 0) {
    process.stdout.write("\nFailed tests:\n");
    for (const failed of failedResults) {
      process.stdout.write(
        `  - [${String(failed.tier)}][${failed.feature}] ${failed.id}: ${failed.title}\n    ${failed.error ?? "Unknown error"}\n`,
      );
    }
  }
}

export async function runE2ESuite(
  options: E2ERunnerOptions = {},
): Promise<E2ERunSummary> {
  const runStart = Date.now();
  const files = discoverTestFiles();
  const allTests = await loadTestCases(files);
  const selected = filterTests(allTests, options);

  if (selected.length === 0) {
    throw new Error(
      `No E2E tests matched selection (tier=${String(options.tier ?? "all")}, filter=${options.filter ?? ""}).`,
    );
  }

  const results: E2ETestResult[] = [];
  const env = await createIsolatedTestEnv({
    headed: options.headed,
    backend: {
      seedCourses: mergeSeedCatalogs(),
      seedMajors: [cseMajor, aiMajor, diplomaMajor],
    },
  });

  try {
    for (const testCase of selected) {
      const testStart = Date.now();
      if (!options.json) {
        process.stdout.write(
          `RUN  [${String(testCase.tier)}][${testCase.feature}] ${testCase.id} - ${testCase.title}\n`,
        );
      }
      try {
        await testCase.run(env);
        const durationMs = Date.now() - testStart;
        results.push({
          id: testCase.id,
          tier: testCase.tier,
          feature: testCase.feature,
          title: testCase.title,
          passed: true,
          durationMs,
        });
        if (!options.json) {
          process.stdout.write(`PASS ${testCase.id} (${durationMs}ms)\n`);
        }
      } catch (err) {
        const durationMs = Date.now() - testStart;
        const message =
          err instanceof Error ? err.stack || err.message : String(err);
        results.push({
          id: testCase.id,
          tier: testCase.tier,
          feature: testCase.feature,
          title: testCase.title,
          passed: false,
          durationMs,
          error: message,
        });
        if (!options.json) {
          process.stdout.write(
            `FAIL ${testCase.id} (${durationMs}ms): ${message}\n`,
          );
        }
      }
    }
  } finally {
    await env.teardown();
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.length - passed;

  return {
    total: results.length,
    passed,
    failed,
    durationMs: Date.now() - runStart,
    tiers: buildTierSummaries(results),
    results,
  };
}

async function main(): Promise<void> {
  const options = parseCliArgs(process.argv.slice(2));
  const summary = await runE2ESuite(options);

  if (options.json) {
    process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  } else {
    printHumanSummary(summary);
  }

  process.exitCode = summary.failed > 0 ? 1 : 0;
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  main().catch((err) => {
    const message =
      err instanceof Error ? err.stack || err.message : String(err);
    process.stderr.write(`E2E runner failed: ${message}\n`);
    process.exitCode = 1;
  });
}
