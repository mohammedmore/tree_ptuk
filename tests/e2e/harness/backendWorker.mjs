import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const cwd = process.cwd();

async function importOptional(relPath) {
  const fullPath = path.join(cwd, relPath);
  if (!fs.existsSync(fullPath)) {
    return null;
  }
  try {
    return await import(pathToFileURL(fullPath).href);
  } catch {
    return null;
  }
}

async function main() {
  const startupStartMs = Date.now();
  const slowStartupThresholdMs = 5000;
  let currentPhase = "init";
  const phaseStartMs = new Map();
  const phaseDurationsMs = {};

  const slowHeartbeat = setTimeout(() => {
    const elapsed = Date.now() - startupStartMs;
    process.stderr.write(
      `[backendWorker] slow startup (${elapsed}ms) currently in phase="${currentPhase}", completed=${JSON.stringify(phaseDurationsMs)}\n`,
    );
  }, slowStartupThresholdMs);
  if (typeof slowHeartbeat.unref === "function") {
    slowHeartbeat.unref();
  }

  const startPhase = (name) => {
    currentPhase = name;
    phaseStartMs.set(name, Date.now());
  };

  const endPhase = (name) => {
    const started = phaseStartMs.get(name);
    if (typeof started === "number") {
      phaseDurationsMs[name] = Date.now() - started;
    }
  };

  try {
    const appPath = path.join(cwd, "server", "app.js");

    startPhase("import-app");
    const appMod = await import(pathToFileURL(appPath).href);
    endPhase("import-app");

    startPhase("import-optional");
    const dbMod = await importOptional(path.join("server", "db.js"));
    const sqliteMod = await importOptional(path.join("server", "sqliteDb.js"));
    const regMod = await importOptional(
      path.join("server", "routes", "registration.js"),
    );
    endPhase("import-optional");

    const app = appMod.default ?? appMod.app;
    if (!app) {
      throw new Error(`No Express app export found in ${appPath}`);
    }

    startPhase("init-db");
    if (dbMod && typeof dbMod.initDatabaseStore === "function") {
      await dbMod.initDatabaseStore();
    }
    endPhase("init-db");

    startPhase("seed");
    const seedFilePath = process.env.SEED_FILE_PATH;
    if (seedFilePath && fs.existsSync(seedFilePath)) {
      const raw = fs.readFileSync(seedFilePath, "utf8");
      const seed = JSON.parse(raw);

      if (
        Array.isArray(seed.courses) &&
        seed.courses.length > 0 &&
        dbMod &&
        typeof dbMod.upsertCatalogCourses === "function"
      ) {
        await dbMod.upsertCatalogCourses(seed.courses);
      }

      if (
        Array.isArray(seed.majors) &&
        seed.majors.length > 0 &&
        dbMod &&
        typeof dbMod.upsertMajor === "function"
      ) {
        for (const major of seed.majors) {
          if (major && major.id) {
            dbMod.upsertMajor(major);
          }
        }
      }

      if (dbMod && typeof dbMod.persistStateSync === "function") {
        dbMod.persistStateSync();
      }
    }
    endPhase("seed");

    const server = http.createServer(app);
    let shuttingDown = false;

    const shutdown = async () => {
      if (shuttingDown) return;
      shuttingDown = true;

      try {
        if (regMod && typeof regMod.closeAllSseClients === "function") {
          regMod.closeAllSseClients();
        }
      } catch {
        // ignore SSE cleanup errors during shutdown
      }

      await new Promise((resolve) => {
        const forceTimer = setTimeout(() => {
          if (typeof server.closeAllConnections === "function") {
            try {
              server.closeAllConnections();
            } catch {
              // ignore
            }
          }
          resolve();
        }, 1500);
        if (typeof forceTimer.unref === "function") {
          forceTimer.unref();
        }

        server.close(() => {
          clearTimeout(forceTimer);
          resolve();
        });

        if (typeof server.closeAllConnections === "function") {
          try {
            server.closeAllConnections();
          } catch {
            // ignore
          }
        }
      });

      try {
        if (sqliteMod && typeof sqliteMod.getSqliteDb === "function") {
          const sqlite = sqliteMod.getSqliteDb();
          if (sqlite) {
            try {
              sqlite.pragma("wal_checkpoint(TRUNCATE)");
            } catch {
              // ignore
            }
            try {
              sqlite.close();
            } catch {
              // ignore
            }
          }
        }
      } catch {
        // ignore sqlite cleanup errors during shutdown
      }

      process.exit(0);
    };

    process.on("message", (msg) => {
      if (msg && typeof msg === "object" && msg.type === "shutdown") {
        void shutdown();
      }
    });

    process.on("SIGTERM", () => {
      void shutdown();
    });

    process.on("SIGINT", () => {
      void shutdown();
    });

    startPhase("listen");
    await new Promise((resolve, reject) => {
      let listenSettled = false;

      server.on("error", (err) => {
        if (!listenSettled) {
          listenSettled = true;
          clearTimeout(slowHeartbeat);
          reject(err);
          return;
        }
        const message =
          err instanceof Error ? err.stack || err.message : String(err);
        process.stderr.write(`[backendWorker] server error: ${message}\n`);
      });

      server.listen(0, "127.0.0.1", () => {
        if (listenSettled) return;
        listenSettled = true;
        clearTimeout(slowHeartbeat);
        endPhase("listen");
        const totalStartupMs = Date.now() - startupStartMs;
        if (
          totalStartupMs >= slowStartupThresholdMs ||
          process.env.E2E_TIMING_DEBUG === "1"
        ) {
          process.stderr.write(
            `[backendWorker] startup completed in ${totalStartupMs}ms: ${JSON.stringify(phaseDurationsMs)}\n`,
          );
        }

        const addr = server.address();
        if (!addr || typeof addr === "string") {
          reject(new Error("Failed to bind ephemeral HTTP port"));
          return;
        }
        const apiBaseUrl = `http://127.0.0.1:${addr.port}`;
        if (typeof process.send === "function") {
          process.send({
            type: "ready",
            port: addr.port,
            apiBaseUrl,
            startupMs: totalStartupMs,
            phaseDurationsMs,
          });
        }
        resolve();
      });
    });
  } catch (err) {
    clearTimeout(slowHeartbeat);
    const elapsed = Date.now() - startupStartMs;
    process.stderr.write(
      `[backendWorker] startup failed in phase="${currentPhase}" after ${elapsed}ms, completed=${JSON.stringify(phaseDurationsMs)}\n`,
    );
    throw err;
  }
}

main().catch((err) => {
  const message = err instanceof Error ? err.stack || err.message : String(err);
  process.stderr.write(`${message}\n`);
  process.exit(1);
});
