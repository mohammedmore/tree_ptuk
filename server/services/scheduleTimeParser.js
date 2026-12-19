/**
 * Canonical Day Keys: "سب", "أح", "اث", "ثلا", "ار", "خمـ", "جم"
 */
export const KNOWN_DAYS = ["سب", "أح", "اث", "ثلا", "ار", "خمـ"];

export const DAY_NAMES_MAP = {
  سب: "السبت",
  أح: "الأحد",
  اث: "الاثنين",
  ثلا: "الثلاثاء",
  ار: "الأربعاء",
  خمـ: "الخميس",
  جم: "الجمعة",
};

export const REVERSE_DAY_MAP = {
  السبت: "سب",
  سبت: "سب",
  سب: "سب",
  س: "سب",
  sat: "سب",
  saturday: "سب",
  الأحد: "أح",
  الاحد: "أح",
  أحد: "أح",
  احد: "أح",
  أح: "أح",
  اح: "أح",
  ح: "أح",
  sun: "أح",
  sunday: "أح",
  الاثنين: "اث",
  الإثنين: "اث",
  اثنين: "اث",
  إثنين: "اث",
  اث: "اث",
  ن: "اث",
  mon: "اث",
  monday: "اث",
  الثلاثاء: "ثلا",
  ثلاثاء: "ثلا",
  ثلا: "ثلا",
  ثل: "ثلا",
  ث: "ثلا",
  tue: "ثلا",
  tuesday: "ثلا",
  الأربعاء: "ار",
  الاربعاء: "ار",
  أربعاء: "ار",
  اربعاء: "ار",
  ارب: "ار",
  ار: "ار",
  ر: "ار",
  wed: "ار",
  wednesday: "ار",
  الخميس: "خمـ",
  خميس: "خمـ",
  خمـ: "خمـ",
  خم: "خمـ",
  خ: "خمـ",
  thu: "خمـ",
  thursday: "خمـ",
  الجمعة: "جم",
  جمعة: "جم",
  جم: "جم",
  ج: "جم",
  fri: "جم",
  friday: "جم",
};

/**
 * Standardizes Arabic/English day strings into canonical day keys.
 * @param {unknown} value
 * @returns {string | null}
 */
export function normalizeDayKey(value) {
  if (value === null || value === undefined) return null;
  const str = String(value).trim();
  if (!str) return null;
  if (KNOWN_DAYS.includes(str) || str === "جم") return str;

  const clean = str
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ـ/g, "")
    .trim();

  if (REVERSE_DAY_MAP[clean]) return REVERSE_DAY_MAP[clean];
  if (clean.includes("سبت") || clean === "س") return "سب";
  if (clean.includes("احد") || clean === "ح") return "أح";
  if (clean.includes("اثنين") || clean === "ن") return "اث";
  if (clean.includes("ثلاث") || clean === "ث") return "ثلا";
  if (clean.includes("اربع") || clean === "ر") return "ار";
  if (clean.includes("خميس") || clean === "خ") return "خمـ";
  if (clean.includes("جمع") || clean === "ج") return "جم";

  return null;
}

function normalizeNumeralChars(value) {
  return value
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
}

/**
 * Converts hour string or number to standard minutes from midnight.
 * Supports HH:MM (including 24:00 -> 1440), decimal hours (<= 24), and direct minutes (> 24 .. 1440).
 * @param {unknown} timeVal
 * @returns {number|null}
 */
export function parseTimeToMinutes(timeVal) {
  if (typeof timeVal === "number") {
    if (!Number.isFinite(timeVal) || timeVal < 0 || timeVal > 1440) {
      return null;
    }
    return timeVal <= 24 ? Math.round(timeVal * 60) : Math.round(timeVal);
  }
  if (timeVal === null || timeVal === undefined) return null;
  const clean = normalizeNumeralChars(String(timeVal)).trim();
  if (!clean) return null;

  const match = /^(?:([0-1]?\d|2[0-3]):([0-5]\d)|(24):(00))$/.exec(clean);
  if (match) {
    const h = Number(match[1] ?? match[3]);
    const m = Number(match[2] ?? match[4]);
    return h * 60 + m;
  }
  const num = Number(clean);
  if (Number.isFinite(num) && num >= 0 && num <= 1440) {
    return num <= 24 ? Math.round(num * 60) : Math.round(num);
  }
  return null;
}

/**
 * Formats minutes from midnight to HH:mm string.
 * @param {number} minutes
 * @returns {string}
 */
export function minutesToTimeString(minutes) {
  if (typeof minutes !== "number" || !Number.isFinite(minutes)) return "00:00";
  const safeMinutes = Math.max(0, Math.min(1439, Math.round(minutes)));
  const h = Math.floor(safeMinutes / 60);
  const m = safeMinutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
