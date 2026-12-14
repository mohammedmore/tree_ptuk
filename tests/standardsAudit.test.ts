import assert from "node:assert/strict";
import { test, describe } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const SRC_DIR = path.resolve(ROOT_DIR, "src");
const SERVER_DIR = path.resolve(ROOT_DIR, "server");
const TSC_BIN = path.resolve(
  ROOT_DIR,
  "node_modules",
  "typescript",
  "bin",
  "tsc",
);

function walkFiles(
  dir: string,
  predicate: (filePath: string) => boolean,
): string[] {
  let matched: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (
        entry.name !== "node_modules" &&
        entry.name !== ".git" &&
        entry.name !== "dist"
      ) {
        matched = matched.concat(walkFiles(fullPath, predicate));
      }
    } else if (entry.isFile() && predicate(fullPath)) {
      matched.push(fullPath);
    }
  }
  return matched;
}

function srgbToLinear(c: number): number {
  const norm = c / 255;
  return norm <= 0.03928 ? norm / 12.92 : Math.pow((norm + 0.055) / 1.055, 2.4);
}

function calcRelativeLuminance(hex: string): number {
  const cleanHex = hex.replace("#", "");
  const r = parseInt(cleanHex.slice(0, 2), 16);
  const g = parseInt(cleanHex.slice(2, 4), 16);
  const b = parseInt(cleanHex.slice(4, 6), 16);
  return (
    0.2126 * srgbToLinear(r) +
    0.7152 * srgbToLinear(g) +
    0.0722 * srgbToLinear(b)
  );
}

function calcContrastRatio(hex1: string, hex2: string): number {
  const l1 = calcRelativeLuminance(hex1);
  const l2 = calcRelativeLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("Global Standards Verification Suite (Milestone M2)", () => {
  // =========================================================================
  // 1. TypeScript Strictness & Type Safety Standards Audit
  // =========================================================================
  describe("1. TypeScript Strictness & Compiler Configuration", () => {
    test("compiler configuration enforces strict: true, allowJs: true, and noUncheckedIndexedAccess: true", () => {
      const tsconfigPath = path.join(ROOT_DIR, "tsconfig.json");
      assert.ok(
        fs.existsSync(tsconfigPath),
        "tsconfig.json must exist at project root",
      );

      const tsconfig = JSON.parse(fs.readFileSync(tsconfigPath, "utf8"));
      const options = tsconfig.compilerOptions || {};

      assert.equal(options.strict, true, "compilerOptions.strict must be true");
      assert.equal(
        options.allowJs,
        true,
        "compilerOptions.allowJs must be true",
      );
      assert.equal(
        options.checkJs,
        false,
        "compilerOptions.checkJs must be false",
      );
      assert.equal(
        options.noUncheckedIndexedAccess,
        true,
        "compilerOptions.noUncheckedIndexedAccess must be true",
      );
    });

    test(
      "current baseline tsc --noEmit compiles with 0 errors across codebase",
      { timeout: 120000 },
      () => {
        let exitCode = 0;
        let output = "";
        try {
          output = execFileSync(process.execPath, [TSC_BIN, "--noEmit"], {
            cwd: ROOT_DIR,
            encoding: "utf8",
            stdio: "pipe",
          });
        } catch (err: any) {
          exitCode = err.status ?? 1;
          output = (err.stdout || "") + (err.stderr || "");
        }

        const errorLines = output
          .split("\n")
          .filter((l) => l.includes(": error TS"));
        assert.equal(
          errorLines.length,
          0,
          `Baseline tsc --noEmit must pass with 0 errors across standard codebase. Unexpected errors:\n${errorLines.join("\n")}`,
        );
        assert.equal(exitCode, 0, "tsc --noEmit process must exit with code 0");
      },
    );

    test(
      "strict tsc --noEmit --noUncheckedIndexedAccess compiles with 0 errors",
      { timeout: 120000 },
      () => {
        let exitCode = 0;
        let output = "";
        try {
          output = execFileSync(
            process.execPath,
            [TSC_BIN, "--noEmit", "--noUncheckedIndexedAccess"],
            {
              cwd: ROOT_DIR,
              encoding: "utf8",
              stdio: "pipe",
            },
          );
        } catch (err: any) {
          exitCode = err.status ?? 1;
          output = (err.stdout || "") + (err.stderr || "");
        }

        const errorLines = output
          .split("\n")
          .filter((l) => l.includes(": error TS"));
        assert.equal(
          errorLines.length,
          0,
          `tsc --noEmit --noUncheckedIndexedAccess must pass with 0 errors. Unexpected errors:\n${errorLines.join("\n")}`,
        );
        assert.equal(
          exitCode,
          0,
          "tsc --noEmit --noUncheckedIndexedAccess must exit with code 0",
        );
      },
    );

    test("source code audit enforces reduced explicit any and non-null assertion ceilings in src/", () => {
      const tsFiles = walkFiles(
        SRC_DIR,
        (f) => f.endsWith(".ts") || f.endsWith(".tsx"),
      );
      assert.ok(
        tsFiles.length >= 80,
        `Expected >= 80 TypeScript files in src/, found ${tsFiles.length}`,
      );

      let totalAnyCount = 0;
      let asAnyCount = 0;
      let nonNullCount = 0;

      const fileStats: Record<
        string,
        { anyCount: number; asAnyCount: number; nonNullCount: number }
      > = {};

      for (const file of tsFiles) {
        const rel = path.relative(SRC_DIR, file).replace(/\\/g, "/");
        const content = fs.readFileSync(file, "utf8");
        const codeWithoutComments = content.replace(
          /\/\*[\s\S]*?\*\/|\/\/.*/g,
          "",
        );

        const anyMatches = content.match(/:\s*any\b|\bas\s+any\b|<any>/g) || [];
        const asAnyMatches = content.match(/\bas\s+any\b/g) || [];
        // Non-null assertion operator: identifier! or )! or ]! not followed by = or == (evaluated on stripped code)
        const nonNullMatches =
          codeWithoutComments.match(/[a-zA-Z0-9_)\]]!(?![=!])/g) || [];

        totalAnyCount += anyMatches.length;
        asAnyCount += asAnyMatches.length;
        nonNullCount += nonNullMatches.length;

        if (anyMatches.length > 0 || nonNullMatches.length > 0) {
          fileStats[rel] = {
            anyCount: anyMatches.length,
            asAnyCount: asAnyMatches.length,
            nonNullCount: nonNullMatches.length,
          };
        }
      }

      // Enforce remediated quality ceilings across decomposed src/
      assert.ok(
        totalAnyCount <= 80,
        `Expected <= 80 explicit any usages in src/, counted ${totalAnyCount}`,
      );
      assert.ok(
        asAnyCount <= 25,
        `Expected <= 25 'as any' bypass assertions in src/, counted ${asAnyCount}`,
      );
      assert.ok(
        nonNullCount <= 50,
        `Expected non-null assertions (!) in src/ to be <= 50, counted ${nonNullCount}`,
      );

      // Preserved invariant: core/graphLayout.ts compatibility
      assert.ok(
        (fileStats["core/graphLayout.ts"]?.nonNullCount ?? 0) >= 12,
        "core/graphLayout.ts compatibility preserved",
      );
    });
  });

  // =========================================================================
  // 2. ESLint & Static Analysis Standards Audit
  // =========================================================================
  describe("2. ESLint & Static Analysis Standards", () => {
    test("eslint.config.js configures real active rules, plugins, and languageOptions", () => {
      const eslintConfigPath = path.join(ROOT_DIR, "eslint.config.js");
      assert.ok(
        fs.existsSync(eslintConfigPath),
        "eslint.config.js must exist at project root",
      );

      const configContent = fs.readFileSync(eslintConfigPath, "utf8");

      assert.ok(
        configContent.includes("ignores:"),
        "eslint.config.js must define an ignores block",
      );
      assert.ok(
        configContent.includes("rules:"),
        "eslint.config.js must configure active lint rules",
      );
      assert.ok(
        configContent.includes("plugins:"),
        "eslint.config.js must configure plugins",
      );
      assert.ok(
        configContent.includes("languageOptions:"),
        "eslint.config.js must configure languageOptions",
      );
      assert.ok(
        configContent.includes("eslint-plugin-react-hooks"),
        "eslint.config.js must use eslint-plugin-react-hooks",
      );
      assert.ok(
        configContent.includes("eslint-plugin-jsx-a11y"),
        "eslint.config.js must use eslint-plugin-jsx-a11y",
      );
      assert.ok(
        configContent.includes("typescript-eslint"),
        "eslint.config.js must use typescript-eslint",
      );
    });

    test("package.json configures eslint, prettier, and static analysis devDependencies", () => {
      const pkgPath = path.join(ROOT_DIR, "package.json");
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));

      assert.equal(
        pkg.scripts?.lint,
        "tsc --noEmit",
        "package.json lint script must execute 'tsc --noEmit'",
      );

      const devDeps = pkg.devDependencies || {};
      for (const requiredDep of [
        "eslint",
        "prettier",
        "@eslint/js",
        "typescript-eslint",
        "eslint-plugin-react-hooks",
        "eslint-plugin-jsx-a11y",
        "globals",
      ]) {
        assert.ok(
          requiredDep in devDeps,
          `${requiredDep} must be present in package.json devDependencies`,
        );
      }
    });
  });

  // =========================================================================
  // 3. Code Modularity & Architectural Complexity Audit
  // =========================================================================
  describe("3. Code Modularity & Architectural Complexity", () => {
    test("decomposed modules stay within acceptable modular limits (< 1,000 lines)", () => {
      const modularFiles = [
        "server/services/studentPortalService.js",
        "src/App.tsx",
        "src/components/modals/WeeklyScheduleModal.tsx",
        "src/pages/RegistrationPage.tsx",
        "src/pages/CoursesPage.tsx",
        "src/pages/SemesterPlanningPage.tsx",
        "src/pages/GPAPage.tsx",
        "src/pages/PlanPage.tsx",
        "src/pages/WeeklySchedulePage.tsx",
        "src/pages/LoginPage.tsx",
      ];

      for (const relPath of modularFiles) {
        const fullPath = path.join(ROOT_DIR, relPath);
        assert.ok(fs.existsSync(fullPath), `File ${relPath} must exist`);

        const lineCount = fs.readFileSync(fullPath, "utf8").split("\n").length;
        assert.ok(
          lineCount < 1000,
          `File ${relPath} (${lineCount} lines) must be decomposed below 1,000 lines`,
        );
      }

      // Also verify every top-level page under src/pages/*.tsx is < 1,000 lines
      const pagesDir = path.join(SRC_DIR, "pages");
      for (const entry of fs.readdirSync(pagesDir, { withFileTypes: true })) {
        if (entry.isFile() && entry.name.endsWith(".tsx")) {
          const pagePath = path.join(pagesDir, entry.name);
          const lineCount = fs
            .readFileSync(pagePath, "utf8")
            .split("\n").length;
          assert.ok(
            lineCount < 1000,
            `Page src/pages/${entry.name} (${lineCount} lines) must be < 1,000 lines`,
          );
        }
      }
    });

    test("unified Zustand stores are adopted across App shell, GlobalModalsContainer, and core pages", () => {
      const appContent = fs.readFileSync(path.join(SRC_DIR, "App.tsx"), "utf8");
      for (const store of [
        "useAcademicStore",
        "useAuthStore",
        "useScheduleStore",
        "useUIStore",
      ]) {
        assert.ok(
          appContent.includes(store),
          `src/App.tsx must import and consume unified store ${store}`,
        );
      }

      const modalsContainerContent = fs.readFileSync(
        path.join(SRC_DIR, "components", "modals", "GlobalModalsContainer.tsx"),
        "utf8",
      );
      for (const store of [
        "useAcademicStore",
        "useScheduleStore",
        "useUIStore",
      ]) {
        assert.ok(
          modalsContainerContent.includes(store),
          `GlobalModalsContainer.tsx must consume unified store ${store}`,
        );
      }

      const pageStoreConsumers = [
        { file: "src/pages/CoursesPage.tsx", store: "useAcademicStore" },
        { file: "src/pages/WeeklySchedulePage.tsx", store: "useUIStore" },
        {
          file: "src/pages/SemesterPlanningPage.tsx",
          store: "useAcademicStore",
        },
      ];
      for (const item of pageStoreConsumers) {
        const pageContent = fs.readFileSync(
          path.join(ROOT_DIR, item.file),
          "utf8",
        );
        const helperPath =
          item.file === "src/pages/SemesterPlanningPage.tsx"
            ? path.join(
                SRC_DIR,
                "pages",
                "semesterPlanning",
                "useSemesterPlanning.ts",
              )
            : null;
        const combined = helperPath
          ? pageContent + "\n" + fs.readFileSync(helperPath, "utf8")
          : pageContent;
        assert.ok(
          combined.includes(item.store),
          `${item.file} (or its controller hook) must consume ${item.store}`,
        );
      }
    });
  });

  // =========================================================================
  // 4. WCAG 2.1 AA Accessibility Standards Audit
  // =========================================================================
  describe("4. WCAG 2.1 AA Accessibility Standards", () => {
    test("modals are standardized onto BaseModal.tsx with Tab focus traps, Escape, and role='dialog'", () => {
      const baseModalContent = fs.readFileSync(
        path.join(SRC_DIR, "components", "common", "BaseModal.tsx"),
        "utf8",
      );
      assert.ok(
        baseModalContent.includes('role="dialog"'),
        "BaseModal must set role='dialog'",
      );
      assert.ok(
        baseModalContent.includes('aria-modal="true"'),
        "BaseModal must set aria-modal='true'",
      );
      assert.ok(
        baseModalContent.includes('event.key !== "Tab"') ||
          baseModalContent.includes('event.key === "Tab"'),
        "BaseModal must implement Tab focus trap",
      );
      assert.ok(
        baseModalContent.includes('event.key === "Escape"'),
        "BaseModal must handle Escape key",
      );

      // Check files importing BaseModal
      const allSrcFiles = walkFiles(SRC_DIR, (f) => f.endsWith(".tsx"));
      const baseModalConsumers = allSrcFiles.filter((f) => {
        const content = fs.readFileSync(f, "utf8");
        return content.includes("BaseModal") && !f.endsWith("BaseModal.tsx");
      });

      assert.ok(
        baseModalConsumers.length >= 20,
        `Expected >= 20 modal/page components standardized onto BaseModal.tsx, found ${baseModalConsumers.length}`,
      );

      // Verify all formerly ad-hoc modal files in components/modals now import BaseModal
      const modalDir = path.join(SRC_DIR, "components", "modals");
      const standardizedModalFiles = [
        "AcademicAdvisorModal.tsx",
        "AcademicCalendarModal.tsx",
        "AddCourseModal.tsx",
        "CommandPaletteModal.tsx",
        "CourseComparisonDrawer.tsx",
        "DoctorScheduleModal.tsx",
        "ExportModal.tsx",
        "MajorSelectorModal.tsx",
        "MajorTransferModal.tsx",
        "ResetConfirmationModal.tsx",
        "SectionSwapModal.tsx",
        "SharedScheduleModals.tsx",
        "StudentRecordsModal.tsx",
        "SupportModal.tsx",
        "SystemHealthModal.tsx",
        "ThemeStudioModal.tsx",
        "WeeklyScheduleModal.tsx",
      ];

      for (const modalFile of standardizedModalFiles) {
        const fullPath = path.join(modalDir, modalFile);
        assert.ok(fs.existsSync(fullPath), `Modal ${modalFile} must exist`);
        const content = fs.readFileSync(fullPath, "utf8");
        assert.ok(
          content.includes("BaseModal"),
          `${modalFile} must use BaseModal.tsx`,
        );
      }

      // Verify page-extracted modals also use BaseModal
      const pageModals = [
        "src/pages/courses/GpaImpactModal.tsx",
        "src/pages/courses/SeatTrackingModal.tsx",
        "src/pages/gpa/WhatIfCoursePickerModal.tsx",
        "src/pages/registration/RegistrationActionModals.tsx",
        "src/pages/registration/RegistrationInspectModals.tsx",
        "src/pages/registration/SectionBrowserModal.tsx",
        "src/pages/schedule/SectionDetailsModal.tsx",
        "src/pages/semesterPlanning/ClearSemesterModal.tsx",
        "src/pages/semesterPlanning/MobilePlannedSheet.tsx",
      ];
      for (const modalRel of pageModals) {
        const content = fs.readFileSync(path.join(ROOT_DIR, modalRel), "utf8");
        assert.ok(
          content.includes("BaseModal"),
          `${modalRel} must use BaseModal.tsx`,
        );
      }
    });

    test("dynamic seat watcher alerts and status toasts include aria-live regions", () => {
      const seatWatcherContent = fs.readFileSync(
        path.join(
          SRC_DIR,
          "components",
          "registration",
          "SeatWatcherPanel.tsx",
        ),
        "utf8",
      );
      assert.ok(
        seatWatcherContent.includes("aria-live"),
        "SeatWatcherPanel.tsx must include aria-live region for real-time seat alerts",
      );

      const undoToastContent = fs.readFileSync(
        path.join(SRC_DIR, "components", "common", "UndoToast.tsx"),
        "utf8",
      );
      assert.ok(
        undoToastContent.includes("aria-live"),
        "UndoToast.tsx must include aria-live region",
      );

      const regPageContent = fs.readFileSync(
        path.join(SRC_DIR, "pages", "RegistrationPage.tsx"),
        "utf8",
      );
      assert.ok(
        regPageContent.includes("aria-live"),
        "RegistrationPage.tsx toast announcements must include aria-live",
      );

      const appContent = fs.readFileSync(path.join(SRC_DIR, "App.tsx"), "utf8");
      assert.ok(
        appContent.includes("aria-live"),
        "App.tsx global toast must include aria-live announcement",
      );

      const allTsxFiles = walkFiles(
        SRC_DIR,
        (f) => f.endsWith(".tsx") || f.endsWith(".ts"),
      );
      const filesWithAriaLive = allTsxFiles.filter((f) =>
        fs.readFileSync(f, "utf8").includes("aria-live"),
      );

      assert.ok(
        filesWithAriaLive.length >= 10,
        `Expected >= 10 files containing aria-live in src/, found ${filesWithAriaLive.length}`,
      );
    });

    test("color contrast calculations: text-slate-400 against white fails WCAG AA 4.5:1 (ratio 2.56:1)", () => {
      const slate400 = "#94a3b8";
      const white = "#ffffff";
      const contrastRatio = calcContrastRatio(slate400, white);

      // Contrast ratio is exactly 2.56:1 (mathematically 2.564041...:1, rounded to 2 decimals)
      const roundedRatio = Math.round(contrastRatio * 100) / 100;
      assert.ok(
        roundedRatio >= 2.55 && roundedRatio <= 2.58,
        `Calculated contrast ratio for #94a3b8 on #ffffff is ${roundedRatio}:1, expected ~2.56:1`,
      );
      assert.equal(
        roundedRatio,
        2.56,
        `Calculated contrast ratio for #94a3b8 on #ffffff must be exactly 2.56:1 (got ${roundedRatio}:1)`,
      );

      // Fails WCAG AA minimum normal text threshold of 4.5:1
      assert.ok(
        roundedRatio < 4.5,
        `Contrast ratio ${roundedRatio}:1 fails the 4.5:1 WCAG 2.1 AA minimum threshold`,
      );

      // Emerald-500 on white failure
      const emerald500 = "#10b981";
      const emeraldRatio =
        Math.round(calcContrastRatio(emerald500, white) * 100) / 100;
      assert.ok(
        emeraldRatio < 4.5,
        `Emerald-500 (${emeraldRatio}:1) fails WCAG AA threshold`,
      );

      // Emerald-600 on white failure
      const emerald600 = "#059669";
      const emerald600Ratio =
        Math.round(calcContrastRatio(emerald600, white) * 100) / 100;
      assert.ok(
        emerald600Ratio < 4.5,
        `Emerald-600 (${emerald600Ratio}:1) fails WCAG AA threshold`,
      );
    });

    test("form input labeling audit enforces htmlFor/id associations in PlanItemsTable.tsx and RegistrationPage.tsx", () => {
      const tableContent = fs.readFileSync(
        path.join(SRC_DIR, "components", "registration", "PlanItemsTable.tsx"),
        "utf8",
      );
      const tableLabelTags = tableContent.match(/<label\b[\s\S]*?>/g) || [];
      const tableLabels = tableLabelTags.filter(
        (tag) => !tag.includes("htmlFor"),
      );
      assert.equal(
        tableLabels.length,
        0,
        `PlanItemsTable.tsx must have 0 disconnected <label> tags without htmlFor, found ${tableLabels.length}`,
      );
      assert.ok(
        tableContent.includes("htmlFor={primarySectionInputId}") &&
          tableContent.includes("htmlFor={reserveSectionInputId}"),
        "PlanItemsTable.tsx must bind htmlFor to primarySectionInputId and reserveSectionInputId",
      );

      const regDir = path.join(SRC_DIR, "pages", "registration");
      const regFiles = [
        path.join(SRC_DIR, "pages", "RegistrationPage.tsx"),
        ...fs
          .readdirSync(regDir)
          .filter((f) => f.endsWith(".tsx"))
          .map((f) => path.join(regDir, f)),
      ];
      for (const filePath of regFiles) {
        const content = fs.readFileSync(filePath, "utf8");
        const regLabelTags = content.match(/<label\b[\s\S]*?>/g) || [];
        const unlinkedLabels = regLabelTags.filter(
          (tag) => !tag.includes("htmlFor"),
        );
        assert.equal(
          unlinkedLabels.length,
          0,
          `${path.relative(ROOT_DIR, filePath)} must have 0 disconnected <label> tags without htmlFor, found ${unlinkedLabels.length}`,
        );
      }
    });
  });

  // =========================================================================
  // 5. OWASP ASVS Security Standards Audit
  // =========================================================================
  describe("5. OWASP ASVS Security Standards", () => {
    test("OWASP A01 / BOLA audit: registration route enforces authenticateStudentSession and strict demoMode isolation", () => {
      const regRoutePath = path.join(SERVER_DIR, "routes", "registration.js");
      const regRouteContent = fs.readFileSync(regRoutePath, "utf8");

      // Old bypass condition must be gone
      assert.equal(
        regRouteContent.includes(
          "if (req.studentSession && !options.demoMode)",
        ),
        false,
        "registration.js must NOT contain the old BOLA bypass condition",
      );

      // Must import and enforce authenticateStudentSession + authorizeRegistrationAccess
      assert.ok(
        regRouteContent.includes("authenticateStudentSession"),
        "registration.js must use authenticateStudentSession middleware",
      );
      assert.ok(
        regRouteContent.includes("function authorizeRegistrationAccess") &&
          regRouteContent.includes(
            "allowDemo && demoMode === true && !hasPassword",
          ) &&
          regRouteContent.includes("if (!req.studentSession)"),
        "registration.js must enforce authorizeRegistrationAccess with strict demoMode === true isolation",
      );

      const secMiddlewarePath = path.join(
        SERVER_DIR,
        "middleware",
        "security.js",
      );
      const secMiddlewareContent = fs.readFileSync(secMiddlewarePath, "utf8");
      assert.ok(
        secMiddlewareContent.includes("verifySessionToken") &&
          secMiddlewareContent.includes(
            "export function authenticateStudentSession",
          ),
        "security.js must verify JWT session tokens in authenticateStudentSession",
      );
    });

    test("OWASP A02: auth token is stored strictly in sessionStorage and removed from localStorage", () => {
      const studentServiceContent = fs.readFileSync(
        path.join(SRC_DIR, "services", "studentService.ts"),
        "utf8",
      );
      const apiClientContent = fs.readFileSync(
        path.join(SRC_DIR, "services", "apiClient.ts"),
        "utf8",
      );

      assert.ok(
        studentServiceContent.includes(
          'STORAGE_STUDENT_KEY = "ptuk_synced_student_profile"',
        ),
        "studentService.ts must define storage key for student profile",
      );
      assert.ok(
        apiClientContent.includes(
          'STORAGE_STUDENT_TOKEN_KEY = "ptuk_student_token"',
        ) && studentServiceContent.includes("STORAGE_STUDENT_TOKEN_KEY"),
        "apiClient.ts / studentService.ts must define and share STORAGE_STUDENT_TOKEN_KEY",
      );
      assert.ok(
        studentServiceContent.includes(
          "window.sessionStorage?.setItem(STORAGE_STUDENT_TOKEN_KEY, token)",
        ) &&
          studentServiceContent.includes(
            "window.localStorage?.removeItem(STORAGE_STUDENT_TOKEN_KEY)",
          ),
        "studentService.ts must persist ptuk_student_token strictly in sessionStorage and purge it from localStorage",
      );
      assert.equal(
        studentServiceContent.includes(
          "localStorage.setItem(STORAGE_STUDENT_TOKEN_KEY",
        ),
        false,
        "studentService.ts must NEVER write ptuk_student_token to localStorage",
      );
    });

    test("OWASP A04: asynchronous crypto.scrypt prevents event loop thread starvation in securityVault.js", () => {
      const vaultPath = path.join(SERVER_DIR, "services", "securityVault.js");
      const vaultContent = fs.readFileSync(vaultPath, "utf8");

      const scryptSyncMatches =
        vaultContent.match(/crypto\.scryptSync\(/g) || [];
      assert.equal(
        scryptSyncMatches.length,
        0,
        `securityVault.js must contain 0 synchronous crypto.scryptSync invocations, found ${scryptSyncMatches.length}`,
      );

      assert.ok(
        vaultContent.includes("promisify(crypto.scrypt)"),
        "securityVault.js must wrap crypto.scrypt with promisify",
      );
      assert.ok(
        vaultContent.includes("async function hashStudentPassword(password)"),
        "hashStudentPassword must be async in securityVault.js",
      );
      assert.ok(
        vaultContent.includes(
          "async function verifyStudentPassword(password, storedHash)",
        ),
        "verifyStudentPassword must be async in securityVault.js",
      );
    });

    test("OWASP ASVS V9.2: strict TLS certificate verification is enforced in academicCalendarScraper.js", () => {
      const scraperPath = path.join(
        SERVER_DIR,
        "services",
        "scrapers",
        "academicCalendarScraper.js",
      );
      const scraperContent = fs.readFileSync(scraperPath, "utf8");

      assert.ok(
        !scraperContent.includes("rejectUnauthorized: false"),
        "academicCalendarScraper.js must NOT contain 'rejectUnauthorized: false' (strict TLS must be enforced)",
      );
      assert.ok(
        !scraperContent.includes(
          "new https.Agent({ rejectUnauthorized: false })",
        ),
        "academicCalendarScraper.js must NOT instantiate an https.Agent bypassing certificate validation",
      );
    });
  });

  describe("6. Editorial UI and copy standards", () => {
    test("source does not import decorative Sparkles icons", () => {
      const sourceFiles = walkFiles(SRC_DIR, (filePath) =>
        /\.(ts|tsx)$/.test(filePath),
      );
      const offenders = sourceFiles
        .filter((filePath) =>
          /\bSparkles\b/.test(fs.readFileSync(filePath, "utf8")),
        )
        .map((filePath) => path.relative(SRC_DIR, filePath));

      assert.deepEqual(offenders, [], "Remove Sparkles icon usage from src/");
    });

    test("page, component, and schedule-solver copy contains no emoji", () => {
      const uiDirectories = [
        path.join(SRC_DIR, "pages"),
        path.join(SRC_DIR, "components"),
        path.join(SRC_DIR, "services", "solver"),
      ];
      const emojiPattern = /\p{Extended_Pictographic}/u;
      const offenders = uiDirectories
        .flatMap((directory) =>
          walkFiles(directory, (filePath) => /\.(ts|tsx)$/.test(filePath)),
        )
        .filter((filePath) =>
          emojiPattern.test(fs.readFileSync(filePath, "utf8")),
        )
        .map((filePath) => path.relative(SRC_DIR, filePath));

      assert.deepEqual(offenders, [], "Remove emoji from UI and solver copy");
    });

    test("surface styling uses radius tokens instead of rounded-2xl", () => {
      const sourceFiles = walkFiles(SRC_DIR, (filePath) =>
        /\.(ts|tsx)$/.test(filePath),
      );
      const remainingUses = sourceFiles.reduce(
        (count, filePath) =>
          count +
          (fs.readFileSync(filePath, "utf8").match(/\brounded-2xl\b/g) ?? [])
            .length,
        0,
      );

      assert.ok(
        remainingUses <= 10,
        `Expected <= 10 rounded-2xl classes after radius normalization, found ${remainingUses}`,
      );
    });

    test("marketing-style smart labels are absent from visible interface copy", () => {
      const userFacingFiles = [
        ...walkFiles(path.join(SRC_DIR, "pages"), (filePath) =>
          /\.(ts|tsx)$/.test(filePath),
        ),
        ...walkFiles(path.join(SRC_DIR, "components"), (filePath) =>
          /\.(ts|tsx)$/.test(filePath),
        ),
      ];
      const marketingCopyPattern =
        /المرشد الأكاديمي الذكي|المولد الذكي|المولّد الذكي|الجدول الدراسي الذكي|خيارات التوزيع الذكي|توزيع ذكي/;
      const offenders = userFacingFiles
        .filter((filePath) =>
          marketingCopyPattern.test(fs.readFileSync(filePath, "utf8")),
        )
        .map((filePath) => path.relative(SRC_DIR, filePath));

      assert.deepEqual(offenders, [], "Replace AI-marketing interface copy");
    });

    test("course explanations use only official descriptions", () => {
      const explanationSource = fs.readFileSync(
        path.join(SRC_DIR, "core", "courseExplanations.ts"),
        "utf8",
      );

      assert.match(explanationSource, /Object\.hasOwn\(DESCRIPTIONS, id\)/);
      assert.match(
        explanationSource,
        /\? \(DESCRIPTIONS\[id\] \?\? null\)\s*:\s*null;/,
      );
    });

    test("student-facing registration diagnostics are gated to admins or development", () => {
      const registrationHeader = fs.readFileSync(
        path.join(SRC_DIR, "pages", "registration", "RegistrationHeader.tsx"),
        "utf8",
      );

      assert.match(
        registrationHeader,
        /isAdmin \|\| \(typeof import\.meta !== "undefined" && import\.meta\.env\?\.DEV\)/,
      );
      assert.match(registrationHeader, /البوابة متاحة/);
      assert.match(registrationHeader, /البوابة غير متاحة/);
    });
  });
});
