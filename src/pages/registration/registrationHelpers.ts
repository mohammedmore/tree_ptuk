import type { Course, ScheduleEntry } from "../../data";
import type {
  PlanKey,
  RegistrationSectionBlock,
} from "../../core/semesterRegistration";
import {
  getStudentCreditLimits,
  type StudentCreditLimits,
} from "../../core/academicPolicy";
import {
  minutesToTimeString,
  parseTimeToMinutes,
} from "../../core/scheduleTimeParser";
import type {
  MultiBlockScheduleEntry,
  ScheduleBlockEntry,
} from "../../core/sectionSwap";
import type { StudentSyncProfile } from "../../services/studentService";
import { parseSemesterWeight } from "../../utils/semesterUtils";

export interface CourseSectionBlock {
  days: string[];
  start: number;
  end: number;
  rawTime?: string;
  isOnline?: boolean;
}

export interface CourseSectionInfo {
  sec: string | number;
  instructor?: string;
  room?: string;
  timeText?: string;
  status?: string;
  building?: string;
  capacity?: number | null;
  registered?: number | null;
  available?: number | null;
  isOnline?: boolean;
  blocks?: CourseSectionBlock[];
  [key: string]: any;
}

export interface RegistrationCourse extends Course {
  sections?: CourseSectionInfo[];
}

export interface AuditLogEntry {
  id: string;
  time: string;
  message: string;
  type: "info" | "success" | "warning" | "error";
}

export const REG_IDEMPOTENCY_STORAGE_KEY = "ptuk_reg_idempotency_key";

interface PersistedIdempotencyPayload {
  key: string;
  semester: string;
  planKey: PlanKey;
  createdAt: number;
}

function getSafeSessionStorage(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    // Ignore restricted storage environments
  }
  return null;
}

export function getOrCreatePersistedIdempotencyKey(
  semester: string,
  planKey: PlanKey,
  storageOverride?: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null,
): string {
  const storage =
    storageOverride !== undefined ? storageOverride : getSafeSessionStorage();
  if (storage) {
    try {
      const raw = storage.getItem(REG_IDEMPOTENCY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedIdempotencyPayload>;
        if (
          typeof parsed.key === "string" &&
          parsed.key.trim() !== "" &&
          parsed.semester === semester &&
          parsed.planKey === planKey
        ) {
          return parsed.key;
        }
      }
    } catch {
      // Fall through to generate a fresh key
    }
  }

  const key = `reg_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  if (storage) {
    try {
      const payload: PersistedIdempotencyPayload = {
        key,
        semester,
        planKey,
        createdAt: Date.now(),
      };
      storage.setItem(REG_IDEMPOTENCY_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }
  return key;
}

export function clearPersistedIdempotencyKey(
  storageOverride?: Pick<Storage, "removeItem"> | null,
): void {
  const storage =
    storageOverride !== undefined ? storageOverride : getSafeSessionStorage();
  if (!storage) return;
  try {
    storage.removeItem(REG_IDEMPOTENCY_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export function formatDisplayBalance(
  balance: string | number | undefined | null,
): string {
  if (balance == null || balance === "") return "0 د.أ";
  const str = String(balance).trim();
  if (
    str.includes("د.أ") ||
    str.includes("JOD") ||
    str.includes("شيكل") ||
    str.includes("ILS")
  ) {
    return str;
  }
  return `${str} د.أ`;
}

export function timeToDecimalHours(
  timeStr?: string,
  defaultHour = 8.5,
): number {
  if (!timeStr) return defaultHour;
  const parts = timeStr.trim().split(":");
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h)) return defaultHour;
  return h + (Number.isNaN(m) ? 0 : m / 60);
}

export function decimalHoursToTimeString(val: number): string {
  const totalMinutes = val > 24 ? Math.round(val) : Math.round(val * 60);
  return minutesToTimeString(totalMinutes);
}

export function formatEntryDays(
  entry: Pick<ScheduleEntry, "days" | "day">,
): string {
  const days =
    Array.isArray(entry.days) && entry.days.length > 0
      ? entry.days.filter((d) => typeof d === "string" && d.trim() !== "")
      : [];
  if (days.length > 0) {
    return days.join("، ");
  }
  if (typeof entry.day === "string" && entry.day.trim() !== "") {
    return entry.day.trim();
  }
  return "";
}

export function formatEntryTimeText(
  entry: ScheduleEntry | MultiBlockScheduleEntry,
): string {
  const multi = entry as MultiBlockScheduleEntry;
  if (Array.isArray(multi.blocks) && multi.blocks.length > 0) {
    const formattedParts = multi.blocks
      .map((b) => {
        const startStr =
          b.startTime ||
          (typeof b.start === "number" && b.start > 0
            ? decimalHoursToTimeString(b.start)
            : entry.startTime || "08:00");
        const endStr =
          b.endTime ||
          (typeof b.end === "number" && b.end > 0
            ? decimalHoursToTimeString(b.end)
            : entry.endTime || "09:00");
        const daysStr = Array.isArray(b.days)
          ? b.days
              .filter((d) => typeof d === "string" && d.trim() !== "")
              .join("، ")
          : "";
        return daysStr
          ? `${startStr}-${endStr} ${daysStr}`
          : `${startStr}-${endStr}`;
      })
      .filter(Boolean);
    if (formattedParts.length > 0) {
      return formattedParts.join(" | ");
    }
  }

  const daysStr = formatEntryDays(entry);
  const start = entry.startTime || "08:00";
  const end = entry.endTime || "09:00";
  return daysStr ? `${start}-${end} ${daysStr}` : `${start}-${end}`;
}

export function scheduleEntryToRegistrationBlocks(
  entry: ScheduleEntry | MultiBlockScheduleEntry,
): RegistrationSectionBlock[] {
  const multi = entry as MultiBlockScheduleEntry;
  if (Array.isArray(multi.blocks)) {
    return multi.blocks.map((b) => {
      const startMins = parseTimeToMinutes(b.startTime ?? b.start);
      const endMins = parseTimeToMinutes(b.endTime ?? b.end);
      const startHours =
        startMins !== null
          ? startMins / 60
          : timeToDecimalHours(b.startTime ?? entry.startTime, 8.5);
      const endHours =
        endMins !== null
          ? endMins / 60
          : timeToDecimalHours(b.endTime ?? entry.endTime, 9.5);
      const startStr =
        b.startTime ||
        (startMins !== null
          ? minutesToTimeString(startMins)
          : entry.startTime || "08:30");
      const endStr =
        b.endTime ||
        (endMins !== null
          ? minutesToTimeString(endMins)
          : entry.endTime || "09:30");

      return {
        days: Array.isArray(b.days) ? [...b.days] : [],
        start: startHours,
        end: endHours,
        rawTime: b.rawTime || `${startStr}-${endStr}`,
        ...(b.isOnline !== undefined ? { isOnline: b.isOnline } : {}),
      };
    });
  }

  const days =
    Array.isArray(entry.days) && entry.days.length > 0
      ? [...entry.days]
      : entry.day
        ? [entry.day]
        : [];
  if (days.length === 0 && !entry.startTime && !entry.endTime) {
    return [];
  }

  return [
    {
      days,
      start: timeToDecimalHours(entry.startTime, 8.5),
      end: timeToDecimalHours(entry.endTime, 9.5),
      rawTime: `${entry.startTime || "08:30"}-${entry.endTime || "09:30"}`,
      ...(multi.isOnline !== undefined ? { isOnline: multi.isOnline } : {}),
    },
  ];
}

export function extractTimesFromItem(item: {
  blocks?: CourseSectionBlock[];
  timeText?: string;
  room?: string;
  isOnline?: boolean;
}): {
  startTime: string;
  endTime: string;
  days: string[];
  isOnline: boolean;
  blocks: ScheduleBlockEntry[];
} {
  let startTime = "";
  let endTime = "";
  const allDays: string[] = [];
  const seenDays = new Set<string>();
  const normalizedBlocks: ScheduleBlockEntry[] = [];

  for (const block of item.blocks || []) {
    const blockDays = Array.isArray(block.days)
      ? block.days.filter((d) => typeof d === "string" && d.trim() !== "")
      : [];

    for (const d of blockDays) {
      if (!seenDays.has(d)) {
        seenDays.add(d);
        allDays.push(d);
      }
    }

    let bStart = "";
    let bEnd = "";
    if (block.rawTime) {
      const m = block.rawTime.match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/);
      if (m && m[1] !== undefined && m[2] !== undefined) {
        bStart = m[1].padStart(5, "0");
        bEnd = m[2].padStart(5, "0");
      }
    }

    if (
      !bStart &&
      typeof block.start === "number" &&
      typeof block.end === "number" &&
      (block.start > 0 || block.end > 0)
    ) {
      bStart = decimalHoursToTimeString(block.start);
      bEnd = decimalHoursToTimeString(block.end);
    }

    if (!startTime && bStart && bEnd) {
      startTime = bStart;
      endTime = bEnd;
    }

    normalizedBlocks.push({
      days: blockDays,
      start: Number(block.start) || 0,
      end: Number(block.end) || 0,
      ...(bStart ? { startTime: bStart } : {}),
      ...(bEnd ? { endTime: bEnd } : {}),
      ...(block.rawTime !== undefined ? { rawTime: block.rawTime } : {}),
      ...(block.isOnline !== undefined ? { isOnline: block.isOnline } : {}),
    });
  }

  if ((!startTime || !endTime) && item.timeText) {
    const m = item.timeText.match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/);
    if (m && m[1] !== undefined && m[2] !== undefined) {
      startTime = m[1].padStart(5, "0");
      endTime = m[2].padStart(5, "0");
    }
  }

  const room = (item.room || "").trim();
  const isOnline = Boolean(
    item.isOnline ||
    /^\d{4,5}$/.test(room) ||
    room.includes("5000") ||
    room.includes("10000") ||
    item.timeText?.includes("الكتروني") ||
    item.timeText?.includes("online"),
  );

  return {
    startTime: startTime || "08:00",
    endTime: endTime || "09:00",
    days: allDays,
    isOnline,
    blocks: normalizedBlocks,
  };
}

export function resolveSemesterCode(selectedSemester: string): string {
  const now = new Date();
  const calYear = now.getFullYear();
  const month = now.getMonth() + 1;
  let termDigit = "1";
  if (
    selectedSemester.includes("صيفي") ||
    selectedSemester.includes("الصيفي")
  ) {
    termDigit = "3";
  } else if (
    selectedSemester.includes("ثاني") ||
    selectedSemester.includes("الثاني")
  ) {
    termDigit = "2";
  }

  const weight = parseSemesterWeight(selectedSemester);
  const yearFromWeight = weight > 20000 ? Math.floor(weight / 10) : null;
  const academicYear =
    yearFromWeight ||
    (month < 9 && (termDigit === "2" || termDigit === "3")
      ? calYear - 1
      : calYear);
  return `${academicYear}${termDigit}`;
}

export function getRegistrationCreditLimits(
  student: StudentSyncProfile | null | undefined,
  semesterName: string,
  options: { isGraduating?: boolean } = {},
): StudentCreditLimits {
  return getStudentCreditLimits({
    student,
    semesterName,
    isSummer: semesterName.includes("صيفي") || semesterName.includes("الصيفي"),
    isGraduating: options.isGraduating,
  });
}

export function detectLiteModeFromNavigator(): boolean {
  if (typeof navigator === "undefined") return false;
  const conn = (navigator as any).connection;
  if (conn) {
    if (
      conn.saveData ||
      conn.effectiveType === "slow-2g" ||
      conn.effectiveType === "2g" ||
      conn.effectiveType === "3g"
    ) {
      return true;
    }
  }
  return !navigator.onLine;
}
