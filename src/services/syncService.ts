import { apiClient } from "./apiClient";

export interface SyncStatus {
  success?: boolean;
  lastSyncTime: string | null;
  lastSyncStatus: "idle" | "running" | "success" | "error";
  totalCourses: number;
  totalSections: number;
  totalBlocks: number;
  durationSeconds?: number;
  lastErrorMessage?: string | null;
  nextScheduledSync?: string | null;
  syncIntervalCron?: string;
}

const STORAGE_SYNC_CACHE_KEY = "ptuk_sync_status_cache";

export async function fetchSyncStatus(): Promise<SyncStatus> {
  try {
    const data = await apiClient.get<SyncStatus>("/api/sync/status", {
      timeoutMs: 4000,
      skipAuth: true,
    });
    if (typeof window !== "undefined" && window.localStorage) {
      try {
        window.localStorage.setItem(
          STORAGE_SYNC_CACHE_KEY,
          JSON.stringify(data),
        );
      } catch {
        // Ignore storage quota error
      }
    }
    return data;
  } catch (err: unknown) {
    // Return cached status if available
    if (typeof window !== "undefined" && window.localStorage) {
      const cached = window.localStorage.getItem(STORAGE_SYNC_CACHE_KEY);
      if (cached) {
        try {
          return JSON.parse(cached) as SyncStatus;
        } catch {
          // ignore corrupted cache
        }
      }
    }

    const lastErrorMessage =
      err instanceof Error && err.message
        ? err.message
        : "تعذر الاتصال بخادم المزامنة.";

    return {
      success: false,
      lastSyncTime: null,
      lastSyncStatus: "error",
      totalCourses: 0,
      totalSections: 0,
      totalBlocks: 0,
      lastErrorMessage,
    };
  }
}

export async function triggerManualSync(): Promise<{
  success: boolean;
  message?: string;
}> {
  return apiClient.post<{ success: boolean; message?: string }>(
    "/api/sync/trigger",
    undefined,
    { timeoutMs: 15000 },
  );
}

/**
 * Format ISO date string into readable Arabic relative or absolute time.
 */
export function formatArabicSyncTime(
  isoString: string | null | undefined,
): string {
  if (!isoString) return "لم يتم التحديث بعد";

  const date = new Date(isoString);
  if (isNaN(date.getTime())) return "تاريخ غير معروف";

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMinutes < 1) return "الآن (منذ لحظات)";
  if (diffMinutes === 1) return "منذ دقيقة واحدة";
  if (diffMinutes === 2) return "منذ دقيقتين";
  if (diffMinutes >= 3 && diffMinutes <= 10) return `منذ ${diffMinutes} دقائق`;
  if (diffMinutes < 60) return `منذ ${diffMinutes} دقيقة`;
  if (diffHours === 1) return "منذ ساعة واحدة";
  if (diffHours === 2) return "منذ ساعتين";
  if (diffHours >= 3 && diffHours <= 10) return `منذ ${diffHours} ساعات`;
  if (diffHours < 24) return `منذ ${diffHours} ساعة`;
  if (diffDays === 1) return "أمس";
  if (diffDays === 2) return "منذ يومين";

  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const period = hours >= 12 ? "م" : "ص";
  const formattedHours = hours % 12 || 12;

  const day = date.getDate();
  const month = date.getMonth() + 1;
  const year = date.getFullYear();

  return `${day}/${month}/${year} في ${formattedHours}:${minutes} ${period}`;
}
