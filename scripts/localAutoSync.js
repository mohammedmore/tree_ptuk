import "dotenv/config";
import cron from "node-cron";
import { initDatabaseStore, getSyncStatus } from "../server/db.js";
import { runPTUKSync } from "./autoSync.js";

const SCHEDULE = "*/30 * * * *";
const ALREADY_SYNCED_MESSAGE = "تم التحديث مسبقاً هذا اليوم";
let syncInProgress = false;

function getToday() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

async function hasSyncedToday() {
  await initDatabaseStore();
  const status = getSyncStatus();
  if (!status?.lastSyncTime || status.lastSyncStatus !== "success") {
    return false;
  }
  const syncedDate = new Date(status.lastSyncTime);
  if (Number.isNaN(syncedDate.getTime())) {
    return false;
  }
  const year = syncedDate.getFullYear();
  const month = String(syncedDate.getMonth() + 1).padStart(2, "0");
  const day = String(syncedDate.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}` === getToday();
}

async function checkAndSync() {
  if (syncInProgress) {
    console.warn("Skipping PTUK sync: a previous run is still active.");
    return;
  }

  syncInProgress = true;

  try {
    if (await hasSyncedToday()) {
      console.log(ALREADY_SYNCED_MESSAGE);
      return;
    }

    console.log(`Starting PTUK sync at ${new Date().toLocaleString()}.`);
    await runPTUKSync();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`PTUK sync failed: ${message}`);
  } finally {
    syncInProgress = false;
  }
}

cron.schedule(SCHEDULE, checkAndSync, {
  name: "ptuk-30-minute-sync",
});

console.log(
  `PTUK sync scheduler is running; checking every 30 minutes (${SCHEDULE}).`,
);

await checkAndSync();
