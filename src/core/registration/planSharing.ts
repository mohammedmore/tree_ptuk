import { normalizeDayKey, parseTimeToMinutes } from "../scheduleTimeParser";
import {
  createDefaultRegistrationPlans,
  recalculatePlanMetrics,
} from "./planStorage";
import type {
  PlanKey,
  RegistrationPlan,
  RegistrationSectionItem,
} from "./types";

function encodeUtf8Base64(text: string): string {
  if (typeof TextEncoder !== "undefined" && typeof btoa === "function") {
    const bytes = new TextEncoder().encode(text);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i] ?? 0);
    }
    return btoa(binary);
  }
  return Buffer.from(text, "utf-8").toString("base64");
}

function decodeUtf8Base64(base64: string): string {
  const normalized = base64
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(base64.length / 4) * 4, "=");
  if (typeof TextDecoder !== "undefined" && typeof atob === "function") {
    const binary = atob(normalized);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder("utf-8").decode(bytes);
  }
  return Buffer.from(normalized, "base64").toString("utf-8");
}

function normalizeImportedItems(value: unknown): RegistrationSectionItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const raw = item as Record<string, unknown>;
    const courseId = String(raw.courseId ?? "").trim();
    if (!courseId) return [];
    const credits = Number(raw.credits);
    const priority = Number(raw.priority);
    return [
      {
        courseId,
        courseName: String(raw.courseName ?? courseId).trim() || courseId,
        section: String(raw.section ?? "1").trim() || "1",
        reserveSection:
          typeof raw.reserveSection === "string" && raw.reserveSection.trim()
            ? raw.reserveSection.trim()
            : undefined,
        credits: Number.isFinite(credits) && credits >= 0 ? credits : 3,
        priority:
          Number.isFinite(priority) && priority >= 1 && priority <= 3
            ? priority
            : 1,
        category: typeof raw.category === "string" ? raw.category : undefined,
        instructor:
          typeof raw.instructor === "string" ? raw.instructor : undefined,
        room: typeof raw.room === "string" ? raw.room : undefined,
        timeText: typeof raw.timeText === "string" ? raw.timeText : undefined,
        isOnline: typeof raw.isOnline === "boolean" ? raw.isOnline : undefined,
        blocks: Array.isArray(raw.blocks)
          ? (raw.blocks as RegistrationSectionItem["blocks"])
          : undefined,
      },
    ];
  });
}

/**
 * Exports registration plans to a portable, lightweight share code.
 */
export function exportPlansToShareCode(
  plans: Record<PlanKey, RegistrationPlan>,
): string {
  try {
    const compact: Record<string, unknown> = { v: 2 };
    (["A", "B", "C"] as PlanKey[]).forEach((k) => {
      compact[k] = {
        title: plans[k].title,
        items: plans[k].items.map((it) => ({
          courseId: it.courseId,
          courseName: it.courseName,
          section: it.section,
          reserveSection: it.reserveSection,
          credits: it.credits,
          priority: it.priority,
          blocks: it.blocks,
        })),
      };
    });
    return "REG2:" + encodeUtf8Base64(JSON.stringify(compact));
  } catch {
    return "";
  }
}

/**
 * Imports registration plans from a portable share string (supports both compact REG2 and legacy v1).
 */
export function importPlansFromShareCode(
  code: string,
): Record<PlanKey, RegistrationPlan> | null {
  try {
    const raw = code.trim();
    const isV2 = raw.startsWith("REG2:");
    const cleanBase64 = isV2 ? raw.slice(5) : raw;

    const json = decodeUtf8Base64(cleanBase64);
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== "object") return null;

    if (isV2 && parsed.v === 2) {
      const defaults = createDefaultRegistrationPlans();
      (["A", "B", "C"] as PlanKey[]).forEach((k) => {
        if (parsed[k]) {
          defaults[k] = recalculatePlanMetrics({
            ...defaults[k],
            title: parsed[k].title || defaults[k].title,
            items: normalizeImportedItems(parsed[k].items),
          });
        }
      });
      return defaults;
    }

    if (parsed.plans && parsed.plans.A) {
      const defaults = createDefaultRegistrationPlans();
      return {
        A: recalculatePlanMetrics({
          ...(parsed.plans.A || defaults.A),
          items: normalizeImportedItems(parsed.plans.A?.items),
        }),
        B: recalculatePlanMetrics({
          ...(parsed.plans.B || defaults.B),
          items: normalizeImportedItems(parsed.plans.B?.items),
        }),
        C: recalculatePlanMetrics({
          ...(parsed.plans.C || defaults.C),
          items: normalizeImportedItems(parsed.plans.C?.items),
        }),
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Generates shareable URL with plan payload - Point 15 & 36.
 */
export function generateShareablePlanUrl(
  plans: Record<PlanKey, RegistrationPlan>,
  origin: string = "",
): string {
  const code = exportPlansToShareCode(plans);
  const base =
    origin || (typeof window !== "undefined" ? window.location.origin : "");
  return `${base}/#/registration?shareCode=${encodeURIComponent(code)}`;
}

/**
 * Generates RFC 5545 iCalendar (.ics) format for phone and desktop calendar sync - Point 14.
 */
export function generateRegistrationCalendarICS(
  items: RegistrationSectionItem[],
  semesterTitle: string = "جدول الفصل الدراسي - خضوري",
): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const now = new Date();
  const dtStamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PTUK Student Portal//Registration Schedule//AR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${semesterTitle}`,
    "X-WR-TIMEZONE:Asia/Hebron",
  ];

  const dayMap: Record<string, { rruleDay: string; dayOffset: number }> = {
    أح: { rruleDay: "SU", dayOffset: 0 },
    اث: { rruleDay: "MO", dayOffset: 1 },
    ثلا: { rruleDay: "TU", dayOffset: 2 },
    ار: { rruleDay: "WE", dayOffset: 3 },
    خمـ: { rruleDay: "TH", dayOffset: 4 },
    سب: { rruleDay: "SA", dayOffset: 6 },
    جم: { rruleDay: "FR", dayOffset: 5 },
    U: { rruleDay: "SU", dayOffset: 0 },
    M: { rruleDay: "MO", dayOffset: 1 },
    T: { rruleDay: "TU", dayOffset: 2 },
    W: { rruleDay: "WE", dayOffset: 3 },
    R: { rruleDay: "TH", dayOffset: 4 },
    S: { rruleDay: "SA", dayOffset: 6 },
  };

  const baseDate = new Date();
  const currentDay = baseDate.getDay();
  const diffToSunday = (7 - currentDay) % 7;
  baseDate.setDate(baseDate.getDate() + diffToSunday);

  let eventCounter = 1;

  for (const item of items) {
    if (!item.blocks || item.blocks.length === 0) continue;

    for (const block of item.blocks) {
      const days = block.days || [];
      if (days.length === 0) continue;

      const rruleDays = Array.from(
        new Set(
          days
            .map((d) => {
              const k = normalizeDayKey(d);
              return k ? dayMap[k]?.rruleDay : undefined;
            })
            .filter((x): x is string => Boolean(x)),
        ),
      );

      if (rruleDays.length === 0) continue;

      const startTotalMins = Math.max(
        0,
        Math.min(1439, parseTimeToMinutes(block.start) ?? 8 * 60),
      );
      const parsedEnd = parseTimeToMinutes(block.end);
      const endTotalMins = Math.max(
        startTotalMins,
        Math.min(1439, parsedEnd !== null ? parsedEnd : startTotalMins + 60),
      );

      const startHours = Math.floor(startTotalMins / 60);
      const startMins = startTotalMins % 60;
      const endHours = Math.floor(endTotalMins / 60);
      const endMins = endTotalMins % 60;

      const primaryKey = normalizeDayKey(days[0]);
      const primaryOffset: number =
        primaryKey && dayMap[primaryKey] ? dayMap[primaryKey].dayOffset : 0;
      const eventDate = new Date(baseDate);
      eventDate.setDate(baseDate.getDate() + primaryOffset);

      const dtStart = `${eventDate.getFullYear()}${pad(eventDate.getMonth() + 1)}${pad(eventDate.getDate())}T${pad(startHours)}${pad(startMins)}00`;
      const dtEnd = `${eventDate.getFullYear()}${pad(eventDate.getMonth() + 1)}${pad(eventDate.getDate())}T${pad(endHours)}${pad(endMins)}00`;

      const untilDate = new Date(eventDate);
      untilDate.setDate(untilDate.getDate() + 16 * 7);
      const untilStr = `${untilDate.getUTCFullYear()}${pad(untilDate.getUTCMonth() + 1)}${pad(untilDate.getUTCDate())}T235959Z`;

      lines.push("BEGIN:VEVENT");
      lines.push(
        `UID:ptuk-${item.courseId}-${item.section}-${eventCounter++}@ptuk.edu.ps`,
      );
      lines.push(`DTSTAMP:${dtStamp}`);
      lines.push(`DTSTART;TZID=Asia/Hebron:${dtStart}`);
      lines.push(`DTEND;TZID=Asia/Hebron:${dtEnd}`);
      lines.push(
        `RRULE:FREQ=WEEKLY;BYDAY=${rruleDays.join(",")};UNTIL=${untilStr}`,
      );
      lines.push(`SUMMARY:${item.courseName} (شعبة ${item.section})`);
      lines.push(`LOCATION:${item.room || "قاعة المحاضرات - حرم خضوري"}`);
      lines.push(
        `DESCRIPTION:المساق: ${item.courseName}\\nالمدرس: ${item.instructor || "غير محدد"}\\nالشعبة: ${item.section}\\nالساعات: ${item.credits}`,
      );
      lines.push("BEGIN:VALARM");
      lines.push("ACTION:DISPLAY");
      lines.push(`DESCRIPTION:تذكير: محاضرة ${item.courseName} بعد 15 دقيقة`);
      lines.push("TRIGGER:-PT15M");
      lines.push("END:VALARM");
      lines.push("END:VEVENT");
    }
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
