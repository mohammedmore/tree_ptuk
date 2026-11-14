import { create } from "zustand";
import type { ScheduleEntry } from "../data";
import type { ScheduleDraft } from "../core/scheduleDrafts";
import type { TrackedSeat } from "../core/seatTracker";
import { readAppStorageValue, writeAppStorageValue } from "../appStorage";
import { normalizeDayKey } from "../core/scheduleTimeParser";

export type WeeklyScheduleMap = Record<string, Record<string, ScheduleEntry>>;

const STORAGE_SEATS_KEY = "ptuk_tracked_seats_v1";

function hasLocalStorage(): boolean {
  try {
    return typeof window !== "undefined" && Boolean(window.localStorage);
  } catch {
    return false;
  }
}

function hasLegacyCompoundScheduleKeys(rawSerialized: string | null): boolean {
  if (!rawSerialized) return false;
  try {
    const parsed: unknown = JSON.parse(rawSerialized);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return false;
    }
    const candidate =
      "schemaVersion" in parsed && "value" in parsed
        ? (parsed as { value: unknown }).value
        : parsed;
    if (
      !candidate ||
      typeof candidate !== "object" ||
      Array.isArray(candidate)
    ) {
      return false;
    }
    for (const entries of Object.values(candidate)) {
      if (!entries || typeof entries !== "object" || Array.isArray(entries)) {
        continue;
      }
      for (const rawKey of Object.keys(entries)) {
        if (canonicalizeScheduleCourseId(rawKey) !== rawKey) {
          return true;
        }
      }
    }
  } catch {
    return false;
  }
  return false;
}

function safeReadWeeklySchedule(): WeeklyScheduleMap {
  if (!hasLocalStorage()) return {};
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem("weekly_schedule");
  } catch {
    raw = null;
  }
  const hadLegacyKeys = hasLegacyCompoundScheduleKeys(raw);
  const loaded = readAppStorageValue<WeeklyScheduleMap>(
    "weekly_schedule",
    {},
    () => {},
  );
  if (hadLegacyKeys && Object.keys(loaded).length > 0) {
    safeWriteWeeklySchedule(loaded);
  }
  return loaded;
}

function safeWriteWeeklySchedule(schedule: WeeklyScheduleMap): void {
  if (!hasLocalStorage()) return;
  writeAppStorageValue("weekly_schedule", schedule);
}

function safeReadTrackedSeats(): TrackedSeat[] {
  if (!hasLocalStorage()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_SEATS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function safeWriteTrackedSeats(seats: TrackedSeat[]): void {
  if (!hasLocalStorage()) return;
  try {
    window.localStorage.setItem(STORAGE_SEATS_KEY, JSON.stringify(seats));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Strips a trailing `_${day}` suffix ONLY when the suffix is a valid day token,
 * preserving course codes with underscores such as `CS_101`.
 */
export function canonicalizeScheduleCourseId(rawCourseId: string): string {
  const match = /^(.+)_([^_]+)$/.exec(rawCourseId);
  if (match && match[1] && match[2] && normalizeDayKey(match[2]) !== null) {
    return match[1];
  }
  return rawCourseId;
}

export interface ScheduleState {
  weeklySchedule: WeeklyScheduleMap;
  scheduleDrafts: ScheduleDraft[];
  activeDraftId: string | null;
  trackedSeats: TrackedSeat[];
  timeFormat: "12h" | "24h";

  // Actions
  setWeeklySchedule: (
    schedule:
      WeeklyScheduleMap | ((prev: WeeklyScheduleMap) => WeeklyScheduleMap),
  ) => void;
  setScheduleEntry: (
    semesterOrDay: string,
    courseIdOrTime: string,
    entry: ScheduleEntry | null,
  ) => void;
  setCourseScheduleEntry: (
    semester: string,
    courseId: string,
    entry: ScheduleEntry | null,
  ) => void;
  removeCourseScheduleEntry: (semester: string, courseId: string) => void;
  adoptSemesterSchedule: (
    semester: string,
    entries: Record<string, ScheduleEntry>,
  ) => void;
  clearSemesterSchedule: (semester: string) => void;
  clearWeeklySchedule: () => void;
  setScheduleDrafts: (drafts: ScheduleDraft[]) => void;
  setActiveDraftId: (id: string | null) => void;
  setTrackedSeats: (
    seats: TrackedSeat[] | ((prev: TrackedSeat[]) => TrackedSeat[]),
  ) => void;
  addTrackedSeat: (seat: TrackedSeat) => void;
  removeTrackedSeat: (courseCode: string, sec: string) => void;
  setTimeFormat: (format: "12h" | "24h") => void;
  hydrateFromStorage: () => void;
  clearAllScheduleState: () => void;
}

export const useScheduleStore = create<ScheduleState>((set) => ({
  weeklySchedule: safeReadWeeklySchedule(),
  scheduleDrafts: [],
  activeDraftId: null,
  trackedSeats: safeReadTrackedSeats(),
  timeFormat: "12h",

  setWeeklySchedule: (schedule) =>
    set((state) => {
      const next =
        typeof schedule === "function"
          ? schedule(state.weeklySchedule)
          : schedule;
      safeWriteWeeklySchedule(next);
      return { weeklySchedule: next };
    }),

  setScheduleEntry: (semesterOrDay, courseIdOrTime, entry) =>
    set((state) => {
      const next: WeeklyScheduleMap = { ...state.weeklySchedule };
      if (!next[semesterOrDay]) next[semesterOrDay] = {};

      if (entry === null) {
        const updatedBucket = { ...next[semesterOrDay] };
        delete updatedBucket[courseIdOrTime];
        if (Object.keys(updatedBucket).length === 0) {
          delete next[semesterOrDay];
        } else {
          next[semesterOrDay] = updatedBucket;
        }
      } else {
        next[semesterOrDay] = {
          ...next[semesterOrDay],
          [courseIdOrTime]: entry,
        };
      }

      safeWriteWeeklySchedule(next);
      return { weeklySchedule: next };
    }),

  setCourseScheduleEntry: (semester, courseId, entry) =>
    set((state) => {
      const canonicalId = canonicalizeScheduleCourseId(courseId);
      const next: WeeklyScheduleMap = { ...state.weeklySchedule };
      const currentSem = { ...(next[semester] || {}) };

      if (entry === null) {
        delete currentSem[canonicalId];
        if (Object.keys(currentSem).length === 0) {
          delete next[semester];
        } else {
          next[semester] = currentSem;
        }
      } else {
        currentSem[canonicalId] = entry;
        next[semester] = currentSem;
      }

      safeWriteWeeklySchedule(next);
      return { weeklySchedule: next };
    }),

  removeCourseScheduleEntry: (semester, courseId) =>
    set((state) => {
      const canonicalId = canonicalizeScheduleCourseId(courseId);
      const existingSem = state.weeklySchedule[semester];
      if (!existingSem) return state;

      const updatedSem = { ...existingSem };
      delete updatedSem[courseId];
      delete updatedSem[canonicalId];

      const next: WeeklyScheduleMap = { ...state.weeklySchedule };
      if (Object.keys(updatedSem).length === 0) {
        delete next[semester];
      } else {
        next[semester] = updatedSem;
      }

      safeWriteWeeklySchedule(next);
      return { weeklySchedule: next };
    }),

  adoptSemesterSchedule: (semester, entries) =>
    set((state) => {
      const normalizedEntries: Record<string, ScheduleEntry> = {};
      for (const [rawId, entry] of Object.entries(entries)) {
        const canonicalId = canonicalizeScheduleCourseId(rawId);
        normalizedEntries[canonicalId] = entry;
      }
      const next: WeeklyScheduleMap = {
        ...state.weeklySchedule,
        [semester]: normalizedEntries,
      };
      safeWriteWeeklySchedule(next);
      return { weeklySchedule: next };
    }),

  clearSemesterSchedule: (semester) =>
    set((state) => {
      if (!state.weeklySchedule[semester]) return state;
      const next: WeeklyScheduleMap = { ...state.weeklySchedule };
      delete next[semester];
      safeWriteWeeklySchedule(next);
      return { weeklySchedule: next };
    }),

  clearWeeklySchedule: () => {
    safeWriteWeeklySchedule({});
    set({ weeklySchedule: {} });
  },

  setScheduleDrafts: (scheduleDrafts) => set({ scheduleDrafts }),
  setActiveDraftId: (activeDraftId) => set({ activeDraftId }),

  setTrackedSeats: (seats) =>
    set((state) => {
      const next =
        typeof seats === "function" ? seats(state.trackedSeats) : seats;
      safeWriteTrackedSeats(next);
      return { trackedSeats: next };
    }),

  addTrackedSeat: (seat) =>
    set((state) => {
      const filtered = state.trackedSeats.filter(
        (s) => !(s.courseCode === seat.courseCode && s.sec === seat.sec),
      );
      const next = [seat, ...filtered];
      safeWriteTrackedSeats(next);
      return { trackedSeats: next };
    }),

  removeTrackedSeat: (courseCode, sec) =>
    set((state) => {
      const next = state.trackedSeats.filter(
        (s) => !(s.courseCode === courseCode && s.sec === sec),
      );
      safeWriteTrackedSeats(next);
      return { trackedSeats: next };
    }),

  setTimeFormat: (timeFormat) => set({ timeFormat }),

  hydrateFromStorage: () => {
    set({
      weeklySchedule: safeReadWeeklySchedule(),
      trackedSeats: safeReadTrackedSeats(),
    });
  },

  clearAllScheduleState: () => {
    set({
      weeklySchedule: {},
      scheduleDrafts: [],
      activeDraftId: null,
      trackedSeats: [],
    });
  },
}));
