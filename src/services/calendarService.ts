/**
 * PTUK Academic Calendar Service
 * Connects to live PTUK calendar scraper backend, caches responses,
 * and seamlessly provides authentic university academic dates and milestones.
 */

import {
  CalendarEvent,
  AcademicSemester,
  UpcomingMilestone,
  AcademicCalendarResponse,
  getEnrichedAcademicCalendar,
} from "../data/ptukAcademicCalendar";
import { apiClient } from "./apiClient";

export type {
  CalendarEvent,
  AcademicSemester,
  UpcomingMilestone,
  AcademicCalendarResponse,
};

const STORAGE_CALENDAR_CACHE = "ptuk_academic_calendar_cache";

/**
 * Fetches academic calendar. Checks live API first, then local cache,
 * then authentic pre-scraped PTUK calendar.
 */
export async function fetchAcademicCalendar(): Promise<AcademicCalendarResponse> {
  try {
    const data = await apiClient.get<
      AcademicCalendarResponse & { error?: string }
    >("/api/calendar", { timeoutMs: 6000, skipAuth: true });
    if (
      data.success &&
      Array.isArray(data.semesters) &&
      data.semesters.length > 0
    ) {
      try {
        if (typeof window !== "undefined" && window.localStorage) {
          window.localStorage.setItem(
            STORAGE_CALENDAR_CACHE,
            JSON.stringify(data),
          );
        }
      } catch {
        // Ignore storage errors
      }
      return data;
    }
    throw new Error(data.error || "Failed to load calendar");
  } catch {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        const cached = window.localStorage.getItem(STORAGE_CALENDAR_CACHE);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (
            parsed &&
            Array.isArray(parsed.semesters) &&
            parsed.semesters.length > 0
          ) {
            return parsed;
          }
        }
      }
    } catch {
      // Ignore cache read error
    }

    return getEnrichedAcademicCalendar();
  }
}

/**
 * Forces a fresh re-scrape of the academic calendar from PTUK official site.
 */
export async function syncAcademicCalendar(): Promise<AcademicCalendarResponse> {
  const data = await apiClient.post<
    AcademicCalendarResponse & { error?: string }
  >("/api/calendar/sync", undefined, { timeoutMs: 15000 });

  if (
    data.success &&
    Array.isArray(data.semesters) &&
    data.semesters.length > 0
  ) {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(
          STORAGE_CALENDAR_CACHE,
          JSON.stringify(data),
        );
      }
    } catch {
      // Ignore storage errors
    }
    return data;
  }
  throw new Error(data.error || "تعذر تحديث التقويم الأكاديمي من الخادم.");
}
