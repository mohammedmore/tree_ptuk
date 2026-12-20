import { AUTHENTIC_FALLBACK_CALENDAR } from "../services/scrapers/academicCalendarScraper.js";
import {
  sqliteSaveAcademicCalendar,
  sqliteGetAcademicCalendar,
  sqliteGetSyncStatus,
  sqliteUpdateSyncStatus,
} from "../sqliteDb.js";

const SYNC_LOCK_TIMEOUT_MS = 10 * 60 * 1000;

export class CalendarAndSyncRepository {
  constructor() {
    this.globalSyncLock = false;
    this.syncLockAcquiredAt = 0;
  }

  acquireSyncLock() {
    const now = Date.now();
    if (
      this.globalSyncLock &&
      now - this.syncLockAcquiredAt < SYNC_LOCK_TIMEOUT_MS
    ) {
      return false;
    }
    this.globalSyncLock = true;
    this.syncLockAcquiredAt = now;
    return true;
  }

  releaseSyncLock() {
    this.globalSyncLock = false;
    this.syncLockAcquiredAt = 0;
  }

  isSyncActive() {
    const now = Date.now();
    if (
      this.globalSyncLock &&
      now - this.syncLockAcquiredAt >= SYNC_LOCK_TIMEOUT_MS
    ) {
      this.globalSyncLock = false;
      this.syncLockAcquiredAt = 0;
    }
    return this.globalSyncLock;
  }

  getSyncStatus() {
    return sqliteGetSyncStatus();
  }

  updateSyncStatus(update = {}) {
    return sqliteUpdateSyncStatus(update);
  }

  saveAcademicCalendar(calendarData) {
    try {
      sqliteSaveAcademicCalendar(calendarData);
      return true;
    } catch (err) {
      console.error("❌ Failed to save academic calendar:", err.message);
      return false;
    }
  }

  /**
   * Always returns a deep clone so callers can enrich/mutate milestones
   * without corrupting AUTHENTIC_FALLBACK_CALENDAR or cached objects.
   */
  getAcademicCalendar() {
    try {
      const existing = sqliteGetAcademicCalendar();
      if (
        existing &&
        Array.isArray(existing.semesters) &&
        existing.semesters.length > 0
      ) {
        return structuredClone(existing);
      }
      const fallbackClone = structuredClone(AUTHENTIC_FALLBACK_CALENDAR);
      sqliteSaveAcademicCalendar(fallbackClone);
      return structuredClone(fallbackClone);
    } catch (err) {
      console.error("❌ Failed to get academic calendar:", err.message);
      return structuredClone(AUTHENTIC_FALLBACK_CALENDAR);
    }
  }
}
