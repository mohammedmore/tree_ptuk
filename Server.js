import app, { startServer } from "./server/app.js";
import {
  supabase,
  initDatabaseStore,
  closeDatabaseStore,
  persistStateSync,
} from "./server/db.js";
import { stopScheduler } from "./server/services/scheduler.js";
import { closeSharedBrowser } from "./server/services/studentPortalService.js";
import * as registrationRoute from "./server/routes/registration.js";

const PORT =
  process.env.PORT !== undefined && process.env.PORT !== ""
    ? process.env.PORT
    : 3001;

let server;
let isShuttingDown = false;

async function finalizeShutdownResources() {
  try {
    if (typeof registrationRoute.closeAllSseClients === "function") {
      registrationRoute.closeAllSseClients();
      console.log("📡 Active SSE clients closed gracefully.");
    }
  } catch {}
  try {
    persistStateSync();
    console.log("💾 SQLite WAL checkpointed to disk.");
  } catch (e) {
    console.warn("Error checkpointing state during shutdown:", e.message);
  }

  // Clean up Playwright headless browser instances to prevent zombie processes
  try {
    await closeSharedBrowser();
    console.log("🌐 Playwright browser instances closed cleanly.");
  } catch (e) {
    console.warn("Error closing Playwright browser:", e.message);
  }

  try {
    closeDatabaseStore();
    console.log("🗄️ SQLite database connection closed with WAL checkpoint.");
  } catch {}
}

// Graceful Shutdown handling for SIGTERM and SIGINT
function handleShutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log(`\n🛑 Received ${signal}. Initiating graceful shutdown...`);

  try {
    stopScheduler();
  } catch (e) {
    console.warn("Error stopping scheduler during shutdown:", e.message);
  }

  // Force exit if shutdown hangs beyond 5 seconds
  const forceExitTimer = setTimeout(() => {
    console.error("⚠️ Forcing exit after shutdown timeout.");
    process.exit(1);
  }, 5000);
  forceExitTimer.unref();

  if (server && typeof server.close === "function") {
    // Close HTTP server to stop accepting new requests
    server.close(async () => {
      console.log("🔒 HTTP server closed.");
      await finalizeShutdownResources();
      clearTimeout(forceExitTimer);
      process.exit(0);
    });
  } else {
    void finalizeShutdownResources().finally(() => {
      clearTimeout(forceExitTimer);
      process.exit(0);
    });
  }
}

process.on("SIGTERM", () => handleShutdown("SIGTERM"));
process.on("SIGINT", () => handleShutdown("SIGINT"));

async function main() {
  await initDatabaseStore();
  const startedServer = await startServer(PORT);
  if (!startedServer || typeof startedServer.close !== "function") {
    throw new Error(
      "startServer() did not return a valid http.Server instance.",
    );
  }

  startedServer.on("error", (err) => {
    if (isShuttingDown) return;
    console.error("❌ Fatal HTTP server error:", err?.message || err);
    try {
      stopScheduler();
    } catch {}
    try {
      closeDatabaseStore();
    } catch {}
    process.exit(1);
  });

  return startedServer;
}

try {
  server = await main();
} catch (err) {
  console.error("❌ Fatal server startup failure:", err?.message || err);
  try {
    stopScheduler();
  } catch {}
  try {
    closeDatabaseStore();
  } catch {}
  process.exit(1);
}

export { app, supabase, server };
