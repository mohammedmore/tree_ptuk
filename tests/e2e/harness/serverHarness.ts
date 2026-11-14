import crypto from "node:crypto";
import { fork, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Browser } from "playwright";
import { createServer as createViteServer, type ViteDevServer } from "vite";
import {
  createIsolatedContext,
  launchIsolatedBrowser,
} from "./browserHarness.ts";
import type {
  CreateIsolatedContextOptions,
  CreateIsolatedTestEnvOptions,
  IsolatedBackendHandle,
  IsolatedBackendOptions,
  IsolatedPageSession,
  IsolatedTestEnv,
  IsolatedViteHandle,
  IsolatedViteOptions,
} from "./types.ts";

const HARNESS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HARNESS_DIR, "..", "..", "..");
const WORKER_SCRIPT_PATH = path.join(HARNESS_DIR, "backendWorker.mjs");
const activeShadowDirs = new Set<string>();
let exitCleanupRegistered = false;

function registerExitCleanup(): void {
  if (exitCleanupRegistered) return;
  exitCleanupRegistered = true;
  process.once("exit", () => {
    for (const dir of Array.from(activeShadowDirs)) {
      try {
        cleanupShadowDir(dir);
      } catch {
        // best-effort cleanup on process exit
      }
    }
  });
}

function copyServerDirectory(srcDir: string, destDir: string): void {
  fs.cpSync(srcDir, destDir, {
    recursive: true,
    filter: (sourcePath: string) => {
      const base = path.basename(sourcePath);
      if (base === "node_modules" || base === "db.json") {
        return false;
      }
      if (
        base.endsWith(".sqlite") ||
        base.endsWith(".sqlite-wal") ||
        base.endsWith(".sqlite-shm")
      ) {
        return false;
      }
      return true;
    },
  });
}

function lstatExists(targetPath: string): boolean {
  try {
    fs.lstatSync(targetPath);
    return true;
  } catch (err) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? (err as { code?: unknown }).code
        : undefined;
    return code !== "ENOENT" && code !== "ENOTDIR";
  }
}

function unlinkNodeModulesLink(linkPath: string): void {
  let stat: fs.Stats;
  try {
    stat = fs.lstatSync(linkPath);
  } catch {
    return;
  }
  try {
    if (stat.isSymbolicLink()) {
      if (process.platform === "win32") {
        try {
          fs.rmdirSync(linkPath);
          return;
        } catch {
          // fall through to rmSync
        }
      }
      fs.rmSync(linkPath, { recursive: false, force: true });
    } else {
      fs.rmSync(linkPath, { recursive: true, force: true });
    }
  } catch {
    try {
      fs.unlinkSync(linkPath);
    } catch {
      try {
        fs.rmdirSync(linkPath);
      } catch {
        // ignore unlink fallback failure
      }
    }
  }
}

function cleanupShadowDir(tmpDir: string): void {
  const nodeModulesLink = path.join(tmpDir, "node_modules");
  unlinkNodeModulesLink(nodeModulesLink);

  // Guard against ever traversing into REPO_ROOT/node_modules if the junction could not be removed.
  if (lstatExists(nodeModulesLink)) {
    return;
  }

  if (fs.existsSync(tmpDir)) {
    fs.rmSync(tmpDir, {
      recursive: true,
      force: true,
      maxRetries: 6,
      retryDelay: 100,
    });
  }
  activeShadowDirs.delete(tmpDir);
}

async function allocateLoopbackPort(): Promise<number> {
  return new Promise<number>((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      if (!addr || typeof addr === "string") {
        srv.close(() => reject(new Error("Failed to allocate loopback port")));
        return;
      }
      const allocatedPort = addr.port;
      srv.close((closeErr) => {
        if (closeErr) {
          reject(closeErr);
        } else {
          resolve(allocatedPort);
        }
      });
    });
  });
}

function isAddrInUseError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const code = (err as Error & { code?: unknown }).code;
  return code === "EADDRINUSE" || err.message.includes("EADDRINUSE");
}

interface WorkerReadyMessage {
  type?: string;
  port?: number;
  apiBaseUrl?: string;
}

async function waitForWorkerReady(
  child: ChildProcess,
  timeoutMs = 45000,
): Promise<{ port: number; apiBaseUrl: string }> {
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(
        new Error(
          `Isolated backend worker timed out after ${timeoutMs}ms.\nstdout: ${stdout}\nstderr: ${stderr}`,
        ),
      );
    }, timeoutMs);

    child.stdout?.on("data", (chunk: Buffer | string) => {
      stdout += String(chunk);
    });
    child.stderr?.on("data", (chunk: Buffer | string) => {
      stderr += String(chunk);
    });

    child.on("message", (raw: unknown) => {
      if (settled) return;
      if (raw && typeof raw === "object") {
        const msg = raw as WorkerReadyMessage;
        if (
          msg.type === "ready" &&
          typeof msg.port === "number" &&
          typeof msg.apiBaseUrl === "string"
        ) {
          settled = true;
          clearTimeout(timer);
          resolve({ port: msg.port, apiBaseUrl: msg.apiBaseUrl });
        }
      }
    });

    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(
        new Error(
          `Isolated backend worker failed to spawn: ${err.message}\nstderr: ${stderr}`,
        ),
      );
    });

    child.on("exit", (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(
        new Error(
          `Isolated backend worker exited early (code=${String(code)}, signal=${String(signal)}).\nstdout: ${stdout}\nstderr: ${stderr}`,
        ),
      );
    });
  });
}

async function stopWorkerProcess(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) {
    return;
  }

  await new Promise<void>((resolve) => {
    let done = false;
    const finish = (): void => {
      if (done) return;
      done = true;
      clearTimeout(killTimer);
      resolve();
    };

    const killTimer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        // ignore if already dead
      }
      setTimeout(finish, 150);
    }, 3000);

    child.once("exit", finish);

    try {
      if (child.connected) {
        child.send({ type: "shutdown" });
      } else {
        child.kill("SIGTERM");
      }
    } catch {
      try {
        child.kill("SIGTERM");
      } catch {
        finish();
      }
    }
  });
}

export async function startIsolatedBackend(
  options?: IsolatedBackendOptions,
): Promise<IsolatedBackendHandle> {
  registerExitCleanup();
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "ptuk-e2e-"));
  activeShadowDirs.add(tempDir);
  const dataDir = path.join(tempDir, "data");
  const viteEnvDir = path.join(tempDir, "vite-env");

  const sessionSecret = `e2e-session-${crypto.randomBytes(20).toString("hex")}`;
  const adminApiKey = `e2e-admin-${crypto.randomBytes(12).toString("hex")}`;
  const syncApiKey = `e2e-sync-${crypto.randomBytes(12).toString("hex")}`;
  const studentAuthSecret = `e2e-student-${crypto.randomBytes(12).toString("hex")}`;

  let child: ChildProcess | null = null;

  try {
    copyServerDirectory(
      path.join(REPO_ROOT, "server"),
      path.join(tempDir, "server"),
    );

    const pkgSrc = path.join(REPO_ROOT, "package.json");
    if (fs.existsSync(pkgSrc)) {
      fs.copyFileSync(pkgSrc, path.join(tempDir, "package.json"));
    }

    const srcTargetDir = path.join(tempDir, "src");
    fs.mkdirSync(srcTargetDir, { recursive: true });
    for (const srcName of ["data.ts", "constants.ts"]) {
      const candidate = path.join(REPO_ROOT, "src", srcName);
      if (fs.existsSync(candidate)) {
        fs.copyFileSync(candidate, path.join(srcTargetDir, srcName));
      }
    }

    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(viteEnvDir, { recursive: true });

    const repoNodeModules = path.join(REPO_ROOT, "node_modules");
    const tmpNodeModules = path.join(tempDir, "node_modules");
    fs.symlinkSync(
      repoNodeModules,
      tmpNodeModules,
      process.platform === "win32" ? "junction" : "dir",
    );

    let seedFilePath = "";
    if (options?.seedCourses || options?.seedMajors) {
      seedFilePath = path.join(tempDir, "seed.json");
      fs.writeFileSync(
        seedFilePath,
        JSON.stringify({
          courses: options.seedCourses ?? [],
          majors: options.seedMajors ?? [],
        }),
        "utf8",
      );
    }

    const childEnv: NodeJS.ProcessEnv = {
      ...process.env,
      NODE_ENV: "test",
      PORT: "0",
      SQLITE_DB_PATH: path.join(dataDir, "planner.sqlite"),
      DATA_DIR: dataDir,
      PLANNER_DATA_DIR: dataDir,
      SESSION_SECRET: sessionSecret,
      ADMIN_API_KEY: adminApiKey,
      SYNC_API_KEY: syncApiKey,
      STUDENT_AUTH_SECRET: studentAuthSecret,
      VAULT_KEY: "",
      VAULT_KEY_V1: "",
      VAULT_KEY_V2: "",
      VAULT_ENCRYPTION_KEY: "",
      FRONTEND_URL: "",
      SUPABASE_URL: "",
      SUPABASE_SERVICE_ROLE_KEY: "",
      PTUK_USERNAME: "",
      PTUK_PASSWORD: "",
      DEBUG_SCREENSHOTS: "false",
      SEED_FILE_PATH: seedFilePath,
      ...(options?.envOverrides ?? {}),
    };

    child = fork(WORKER_SCRIPT_PATH, [], {
      cwd: tempDir,
      env: childEnv,
      execArgv: [],
      stdio: ["pipe", "pipe", "pipe", "ipc"],
    });

    const { port, apiBaseUrl } = await waitForWorkerReady(child);

    let closed = false;
    return {
      apiBaseUrl,
      port,
      tempDir,
      dataDir,
      adminApiKey,
      syncApiKey,
      sessionSecret,
      close: async () => {
        if (closed) return;
        closed = true;
        if (child) {
          await stopWorkerProcess(child);
        }
        cleanupShadowDir(tempDir);
      },
    };
  } catch (err) {
    if (child) {
      await stopWorkerProcess(child);
    }
    cleanupShadowDir(tempDir);
    throw err;
  }
}

async function warmViteServer(
  viteServer: ViteDevServer,
  port: number,
): Promise<void> {
  const baseUrl = `http://127.0.0.1:${port}`;
  const rootRes = await fetch(`${baseUrl}/`);
  await rootRes.text();
  if (!rootRes.ok) {
    throw new Error(
      `Vite warmup root request failed with status ${rootRes.status}`,
    );
  }

  await viteServer.warmupRequest("/src/main.tsx");
  await viteServer.warmupRequest("/src/pages/LoginPage.tsx");
  await viteServer.warmupRequest("/src/pages/PlanPage.tsx");

  const mainRes = await fetch(`${baseUrl}/src/main.tsx`);
  await mainRes.text();
  if (!mainRes.ok) {
    throw new Error(
      `Vite warmup /src/main.tsx request failed with status ${mainRes.status}`,
    );
  }

  await viteServer.waitForRequestsIdle();
}

export async function startIsolatedVite(
  options: IsolatedViteOptions,
): Promise<IsolatedViteHandle> {
  fs.mkdirSync(options.envDir, { recursive: true });
  const envFilePath = path.join(options.envDir, ".env");
  fs.writeFileSync(
    envFilePath,
    [
      "VITE_API_BASE_URL=",
      "VITE_SUPABASE_URL=https://mock-e2e-project.supabase.co",
      "VITE_SUPABASE_ANON_KEY=mock-e2e-anon-key",
      "",
    ].join("\n"),
    "utf8",
  );

  const maxAttempts = 5;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const port = await allocateLoopbackPort();
    let viteServer: ViteDevServer | null = null;
    try {
      viteServer = await createViteServer({
        root: REPO_ROOT,
        configFile: path.join(REPO_ROOT, "vite.config.ts"),
        envDir: options.envDir,
        logLevel: "silent",
        server: {
          host: "127.0.0.1",
          port,
          strictPort: true,
          hmr: false,
          proxy: {
            "/api": {
              target: options.apiBaseUrl,
              changeOrigin: true,
            },
          },
        },
      });
      await viteServer.listen();
      await warmViteServer(viteServer, port);
      const serverToClose = viteServer;
      let closed = false;
      return {
        appBaseUrl: `http://127.0.0.1:${port}`,
        port,
        close: async () => {
          if (closed) return;
          closed = true;
          await serverToClose.close();
        },
      };
    } catch (err) {
      lastError = err;
      if (viteServer) {
        try {
          await viteServer.close();
        } catch {
          // ignore close failure on failed start
        }
      }
      if (!isAddrInUseError(err) || attempt === maxAttempts) {
        throw err;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Failed to start isolated Vite dev server");
}

export async function createIsolatedTestEnv(
  options?: CreateIsolatedTestEnvOptions,
): Promise<IsolatedTestEnv> {
  let backend: IsolatedBackendHandle | null = null;
  let vite: IsolatedViteHandle | null = null;
  let browser: Browser | null = null;
  const openSessions = new Set<IsolatedPageSession>();
  let tornDown = false;

  const teardown = async (): Promise<void> => {
    if (tornDown) return;
    tornDown = true;

    const errors: unknown[] = [];

    for (const session of Array.from(openSessions)) {
      try {
        await session.close();
      } catch (err) {
        errors.push(err);
      }
      openSessions.delete(session);
    }

    if (browser) {
      try {
        await browser.close();
      } catch (err) {
        errors.push(err);
      }
      browser = null;
    }

    if (vite) {
      try {
        await vite.close();
      } catch (err) {
        errors.push(err);
      }
      vite = null;
    }

    if (backend) {
      try {
        await backend.close();
      } catch (err) {
        errors.push(err);
      }
      backend = null;
    }

    if (errors.length > 0) {
      const messages = errors.map((e) =>
        e instanceof Error ? e.message : String(e),
      );
      throw new Error(`Teardown encountered errors:\n${messages.join("\n")}`);
    }
  };

  try {
    backend = await startIsolatedBackend(options?.backend);
    vite = await startIsolatedVite({
      apiBaseUrl: backend.apiBaseUrl,
      envDir: path.join(backend.tempDir, "vite-env"),
    });
    browser = await launchIsolatedBrowser({ headed: options?.headed });

    const activeBrowser = browser;
    return {
      apiBaseUrl: backend.apiBaseUrl,
      appBaseUrl: vite.appBaseUrl,
      tempDir: backend.tempDir,
      dataDir: backend.dataDir,
      adminApiKey: backend.adminApiKey,
      syncApiKey: backend.syncApiKey,
      browser: activeBrowser,
      newPage: async (ctxOptions?: CreateIsolatedContextOptions) => {
        const session = await createIsolatedContext(activeBrowser, ctxOptions);
        openSessions.add(session);
        const origClose = session.close;
        return {
          ...session,
          close: async () => {
            openSessions.delete(session);
            await origClose();
          },
        };
      },
      teardown,
    };
  } catch (err) {
    await teardown().catch(() => {
      // swallow teardown errors so original startup error propagates
    });
    throw err;
  }
}
