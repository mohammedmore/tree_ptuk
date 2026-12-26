import cron from "node-cron";
import { authenticatePTUK } from "./scrapers/authService.js";
import { scrapePTUKSchedules } from "./scrapers/ptukScraper.js";
import {
  upsertCatalogCourses,
  updateSyncStatus,
  getSyncStatus,
  acquireSyncLock,
  releaseSyncLock,
} from "../db.js";
import {
  optimizeSqliteDb,
  backupSqliteDb,
  sqlitePruneExpiredSecurityState,
} from "../sqliteDb.js";
import { edugateCircuitBreaker } from "../utils/circuitBreaker.js";

const DEFAULT_SCHEDULE = process.env.SYNC_CRON_SCHEDULE || "*/30 * * * *";
const DEFAULT_BACKUP_SCHEDULE =
  process.env.BACKUP_CRON_SCHEDULE || "0 3 * * *";
let cronJob = null;
let backupCronJob = null;

/**
 * Execute a complete PTUK schedule sync cycle.
 * @param {object} [options]
 * @param {boolean} [options.manual=false]
 */
export async function runSyncCycle(_options = {}) {
  // Check Circuit Breaker before initiating sync cycle
  const circuitCheck = edugateCircuitBreaker.canExecute();
  if (!circuitCheck.allowed) {
    console.warn(`⚠️ [SCHEDULER] تخطي دورة المزامنة: ${circuitCheck.reason}`);
    return {
      success: false,
      message: circuitCheck.reason,
      syncStatus: getSyncStatus(),
    };
  }

  if (!acquireSyncLock()) {
    console.warn("⏳ عملية مزامنة أخرى قيد التشغيل بالفعل، تم تخطي هذا الطلب.");
    return {
      success: false,
      message: "Sync already in progress.",
      syncStatus: getSyncStatus(),
    };
  }

  const startTime = Date.now();
  console.log(
    `🚀 [${new Date().toLocaleString()}] بدء دورة المزامنة التلقائية لمساقات وشعب خضوري...`,
  );

  updateSyncStatus({
    lastSyncStatus: "running",
    lastErrorMessage: null,
  });

  try {
    const username = process.env.PTUK_USERNAME?.trim();
    const password = process.env.PTUK_PASSWORD;

    if (!username || !password) {
      throw new Error(
        "لم يتم تعيين PTUK_USERNAME أو PTUK_PASSWORD في ملف .env للمزامنة التلقائية.",
      );
    }

    // 1. Authenticate to Edugate
    console.log("🔐 المصادقة مع بوابة Edugate عبر الحساب الجامعي المعرف...");
    const { cookie, viewState } = await authenticatePTUK();

    // 2. Scrape schedules
    console.log("📄 جاري سحب الشعب الدراسية من صفحات الجدول...");
    const catalog = await scrapePTUKSchedules(cookie, viewState);

    if (!Array.isArray(catalog) || catalog.length === 0) {
      throw new Error("لم يتم إرجاع أي مواد أو شعب من خوادم خضوري.");
    }

    // 3. Upsert into local SQLite database (single source of truth)
    const upsertStats = await upsertCatalogCourses(catalog);

    const durationSeconds = Number(
      ((Date.now() - startTime) / 1000).toFixed(2),
    );
    const nowIso = new Date().toISOString();

    const updatedStatus = updateSyncStatus({
      lastSyncTime: nowIso,
      lastSyncStatus: "success",
      totalCourses: upsertStats.totalCourses,
      totalSections: upsertStats.totalSections ?? upsertStats.insertedSections,
      totalBlocks: upsertStats.totalBlocks ?? 0,
      durationSeconds,
      lastErrorMessage: null,
    });

    console.log(
      `✅ تمت المزامنة بنجاح خلال ${durationSeconds} ثانية! (إجمالي المواد: ${upsertStats.totalCourses}، إجمالي الشعب: ${upsertStats.totalSections ?? upsertStats.insertedSections})`,
    );

    edugateCircuitBreaker.recordSuccess();

    return {
      success: true,
      durationSeconds,
      upsertStats,
      syncStatus: updatedStatus,
    };
  } catch (error) {
    edugateCircuitBreaker.recordFailure(error);
    const durationSeconds = Number(
      ((Date.now() - startTime) / 1000).toFixed(2),
    );
    const message = error instanceof Error ? error.message : String(error);
    console.error(`❌ فشلت دورة المزامنة: ${message}`);

    const failedStatus = updateSyncStatus({
      lastSyncStatus: "error",
      lastErrorMessage: message,
      durationSeconds,
    });

    return {
      success: false,
      error: message,
      durationSeconds,
      syncStatus: failedStatus,
    };
  } finally {
    releaseSyncLock();
  }
}

/**
 * Runs periodic SQLite maintenance and prunes expired security state.
 */
export async function runDatabaseMaintenance() {
  console.log("🧹 بدء دورة الصيانة الدورية وتفريغ البيانات المنتهية...");
  optimizeSqliteDb();
  sqlitePruneExpiredSecurityState();

  console.log("✨ اكتملت الصيانة الدورية لقاعدة SQLite بنجاح.");
  return { success: true, prunedSharedSchedules: 0 };
}

/**
 * Runs a daily online SQLite backup (keeps last 7 backups by default) alongside maintenance.
 */
export async function runDatabaseBackup(options = {}) {
  try {
    optimizeSqliteDb();
    sqlitePruneExpiredSecurityState();
    const result = await backupSqliteDb(options);
    console.log(
      `💾 تم إنشاء نسخة احتياطية لقاعدة SQLite بنجاح: ${result.backupPath} (المحتفظ بها: ${result.totalBackups}، المحذوفة: ${result.prunedCount})`,
    );
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`❌ فشل النسخ الاحتياطي لقاعدة SQLite: ${message}`);
    return { success: false, error: message };
  }
}

/**
 * Initializes and starts the background sync and daily backup schedulers.
 */
export function startScheduler() {
  if (cronJob) {
    console.log("⚠️ المجدول التلقائي يعمل مسبقاً.");
    return;
  }

  console.log(`⏰ تفعيل مجدول المزامنة التلقائي بجدول: (${DEFAULT_SCHEDULE})`);

  cronJob = cron.schedule(
    DEFAULT_SCHEDULE,
    () => {
      void runSyncCycle();
    },
    {
      name: "ptuk-auto-sync-worker",
    },
  );

  backupCronJob = cron.schedule(
    DEFAULT_BACKUP_SCHEDULE,
    () => {
      void runDatabaseBackup();
    },
    {
      name: "ptuk-daily-sqlite-backup",
    },
  );

  // Calculate approximate next sync time
  const nextRun = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  updateSyncStatus({
    nextScheduledSync: nextRun,
    syncIntervalCron: DEFAULT_SCHEDULE,
  });
}

/**
 * Stop background schedulers.
 */
export function stopScheduler() {
  if (cronJob) {
    cronJob.stop();
    cronJob = null;
    console.log("🛑 تم إيقاف مجدول المزامنة التلقائي.");
  }
  if (backupCronJob) {
    backupCronJob.stop();
    backupCronJob = null;
  }
}
