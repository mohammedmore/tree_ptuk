import { courses as fallbackCourses } from "../data.ts";
import { apiClient, getBaseApiUrl } from "./apiClient";
import { normalizeDayKey } from "./scheduleSolver";
import { saveCatalogToIndexedDB, loadCatalogFromIndexedDB } from "./catalogDb";
import { fetchCatalogFromSupabase } from "./supabaseCatalogClient";

const STORAGE_CACHE_KEY = "ptuk_catalog_courses_cache";

function getCoursesEndpointPath() {
  const env =
    typeof import.meta !== "undefined" && import.meta.env
      ? import.meta.env
      : undefined;
  const proc =
    typeof globalThis !== "undefined" && "process" in globalThis
      ? globalThis.process?.env
      : undefined;

  const direct = env?.VITE_API_URL || proc?.VITE_API_URL;
  if (direct) return direct;

  return `${getBaseApiUrl()}/api/courses`;
}

let coursesCache;
let isOfflineFallbackActive = false;

/**
 * Returns true if the most recent courses were loaded from local storage or static fallback.
 * @returns {boolean}
 */
export function isOfflineCatalog() {
  return isOfflineFallbackActive;
}

/**
 * Clears the in-memory cache so subsequent calls re-fetch or re-evaluate.
 */
export function clearCoursesCache() {
  coursesCache = undefined;
}

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asText(value, fieldName) {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new Error(`Invalid course response: ${fieldName} is missing.`);
  }
  const text = String(value).trim();
  if (!text) {
    throw new Error(`Invalid course response: ${fieldName} is empty.`);
  }
  return text;
}

function parseBlock(block) {
  if (!isRecord(block)) {
    throw new Error("Invalid course response: a schedule block is malformed.");
  }
  const rawDays = block.days ?? block.d ?? block.day;
  if (!Array.isArray(rawDays)) {
    throw new Error("Invalid course response: a schedule block is malformed.");
  }
  const start = block.start ?? block.s;
  const end = block.end ?? block.e;
  const isOnlineZero = start === 0 && end === 0;
  if (
    typeof start !== "number" ||
    !Number.isFinite(start) ||
    typeof end !== "number" ||
    !Number.isFinite(end) ||
    (!isOnlineZero && end <= start) ||
    !rawDays.every((day) => typeof day === "string")
  ) {
    throw new Error(
      "Invalid course response: a schedule block has invalid times or days.",
    );
  }
  const normalizedDays = rawDays.map(normalizeDayKey).filter(Boolean);
  return {
    days: normalizedDays.length > 0 ? normalizedDays : rawDays,
    start,
    end,
    ...(typeof (block.rawTime ?? block.t) === "string"
      ? { rawTime: block.rawTime ?? block.t }
      : {}),
    ...(typeof block.isOnline === "boolean"
      ? { isOnline: block.isOnline }
      : isOnlineZero
        ? { isOnline: true }
        : {}),
  };
}

function parseSection(section) {
  if (!isRecord(section)) {
    throw new Error("Invalid course response: a section is malformed.");
  }
  const rawBlocks = section.blocks ?? section.b;
  return {
    sec: asText(
      section.sec ?? section.section ?? section.sectionNumber ?? section.s,
      "section number",
    ),
    instructor:
      typeof (section.instructor ?? section.ins) === "string"
        ? (section.instructor ?? section.ins)
        : undefined,
    room:
      typeof (section.room ?? section.rm) === "string"
        ? (section.room ?? section.rm)
        : undefined,
    status:
      typeof (section.status ?? section.st) === "string"
        ? (section.status ?? section.st)
        : undefined,
    building:
      typeof (section.building ?? section.bld) === "string"
        ? (section.building ?? section.bld)
        : undefined,
    capacity:
      typeof section.capacity === "number" ? section.capacity : undefined,
    registered:
      typeof section.registered === "number" ? section.registered : undefined,
    available:
      typeof section.available === "number" ? section.available : undefined,
    isOnline:
      typeof section.isOnline === "boolean" ? section.isOnline : undefined,
    rawTime: typeof section.rawTime === "string" ? section.rawTime : undefined,
    blocks: Array.isArray(rawBlocks) ? rawBlocks.map(parseBlock) : [],
  };
}

function parseCourse(course) {
  if (!isRecord(course)) {
    throw new Error("Invalid course response: a course entry is malformed.");
  }
  const sections = course.sections;
  if (sections !== undefined && !Array.isArray(sections)) {
    throw new Error("Invalid course response: sections must be an array.");
  }
  const prerequisites = course.prerequisites;
  const coPrerequisites = course.coPrerequisites;
  return {
    id: asText(course.id ?? course.code ?? course.courseCode, "course code"),
    name: asText(
      course.name ?? course.courseName ?? course.title,
      "course name",
    ),
    code: asText(course.code ?? course.id ?? course.courseCode, "course code"),
    type: typeof course.type === "string" ? course.type : undefined,
    category: typeof course.category === "string" ? course.category : undefined,
    color: typeof course.color === "string" ? course.color : undefined,
    credits:
      typeof course.credits === "number" && Number.isFinite(course.credits)
        ? course.credits
        : undefined,
    prerequisites: Array.isArray(prerequisites) ? prerequisites : [],
    coPrerequisites: Array.isArray(coPrerequisites) ? coPrerequisites : [],
    seasonal: typeof course.seasonal === "string" ? course.seasonal : undefined,
    availableSemesters: Array.isArray(course.availableSemesters)
      ? course.availableSemesters
      : undefined,
    semester: typeof course.semester === "string" ? course.semester : undefined,
    sections: sections?.map(parseSection),
  };
}

function parseCourses(payload) {
  const entries = Array.isArray(payload)
    ? payload
    : isRecord(payload) && Array.isArray(payload.courses)
      ? payload.courses
      : isRecord(payload) && Array.isArray(payload.data)
        ? payload.data
        : null;

  if (!entries) {
    throw new Error("Invalid response from the course service.");
  }

  return entries.map(parseCourse);
}

function saveToLocalStorage(data) {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(data));
    }
  } catch {
    // Ignore quota or privacy mode errors
  }
}

function loadFromLocalStorage() {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const raw = window.localStorage.getItem(STORAGE_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const courses = parseCourses(parsed);
        if (courses.length > 0) return courses;
      }
    }
  } catch {
    // Ignore corrupted cache
  }
  return null;
}

function getStaticFallbackCourses() {
  return fallbackCourses.map((course) => ({
    id: course.id,
    name: course.name,
    type: course.category,
    category: course.category,
    code: course.id,
    credits: course.credits,
    prerequisites: Array.isArray(course.prerequisites)
      ? course.prerequisites
      : [],
    coPrerequisites: Array.isArray(course.coPrerequisites)
      ? course.coPrerequisites
      : [],
    seasonal: course.seasonal,
    availableSemesters: course.availableSemesters,
    semester: course.semester,
    sections: [],
  }));
}

function normalizeSearchText(value) {
  return String(value)
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ـ/g, "")
    .trim();
}

async function loadCourses() {
  const base = getCoursesEndpointPath();
  const url = base.includes("?") ? `${base}&limit=2500` : `${base}?limit=2500`;
  try {
    const data = await apiClient.get(url, {
      timeoutMs: 6000,
      skipAuth: true,
    });
    const courses = parseCourses(data);
    if (courses.length > 0) {
      saveToLocalStorage(courses);
      saveCatalogToIndexedDB(courses).catch(() => {});
      isOfflineFallbackActive = false;
      return courses;
    }
    throw new Error("لم يتم العثور على مساقات في الاستجابة.");
  } catch (fetchError) {
    // 1. Try direct read-only Supabase catalog (works on Vercel without Express API)
    try {
      const supabaseCourses = await fetchCatalogFromSupabase();
      if (supabaseCourses && supabaseCourses.length > 0) {
        const parsed = parseCourses(supabaseCourses);
        if (parsed.length > 0) {
          saveToLocalStorage(parsed);
          saveCatalogToIndexedDB(parsed).catch(() => {});
          isOfflineFallbackActive = false;
          return parsed;
        }
      }
    } catch {
      // Continue to offline caches
    }

    // 2. Attempt graceful fallback: IndexedDB first, then localStorage, then static
    try {
      const idbCourses = await loadCatalogFromIndexedDB();
      if (idbCourses && idbCourses.length > 0) {
        isOfflineFallbackActive = true;
        return idbCourses;
      }
    } catch {
      // Ignore IDB read error and fallback to storage
    }

    const cached = loadFromLocalStorage();
    if (cached && cached.length > 0) {
      isOfflineFallbackActive = true;
      saveCatalogToIndexedDB(cached).catch(() => {});
      return cached;
    }

    const fallback = getStaticFallbackCourses();
    if (fallback.length > 0) {
      isOfflineFallbackActive = true;
      return fallback;
    }

    throw fetchError;
  }
}

/**
 * Gets all available courses and retains the resolved list in memory.
 * @param {boolean} [forceRefresh=false]
 * @returns {Promise<import("./scheduleSolver").CatalogCourse[]>}
 */
export function fetchCourses(forceRefresh = false) {
  if (forceRefresh || !coursesCache) {
    coursesCache = loadCourses().catch((error) => {
      coursesCache = undefined;
      throw error;
    });
  }
  return coursesCache;
}

/**
 * Searches course names and codes, case-insensitively, including Arabic variants.
 * @param {string} query
 * @returns {Promise<import("./scheduleSolver").CatalogCourse[]>}
 */
export async function searchCourses(query) {
  const normalizedQuery = normalizeSearchText(query);
  const courses = await fetchCourses();
  if (!normalizedQuery) return courses.slice(0, 15);

  const localMatches = courses.flatMap((course) => {
    const normalizedId = normalizeSearchText(course.id);
    const normalizedName = normalizeSearchText(course.name);
    const ranks = [
      normalizedId === normalizedQuery ? 0 : Infinity,
      normalizedName === normalizedQuery ? 1 : Infinity,
      normalizedId.startsWith(normalizedQuery) ? 2 : Infinity,
      normalizedName.startsWith(normalizedQuery) ? 3 : Infinity,
      normalizedId.includes(normalizedQuery) ? 4 : Infinity,
      normalizedName.includes(normalizedQuery) ? 5 : Infinity,
    ];
    const rank = Math.min(...ranks);
    return Number.isFinite(rank) ? [{ course, rank }] : [];
  });

  const sortedLocal = localMatches
    .sort((first, second) => first.rank - second.rank)
    .map(({ course }) => course);

  if (sortedLocal.length >= 5 || typeof window === "undefined") {
    return sortedLocal.slice(0, 20);
  }

  // If local catalog yielded few matches, query backend search endpoint directly
  try {
    const base = getCoursesEndpointPath();
    const searchUrl = `${base}${base.includes("?") ? "&" : "?"}search=${encodeURIComponent(query.trim())}&limit=25`;
    const serverData = await apiClient.get(searchUrl, {
      timeoutMs: 4000,
      skipAuth: true,
    });
    const serverCourses = parseCourses(serverData);
    const seen = new Set(sortedLocal.map((c) => c.id));
    const combined = [...sortedLocal];
    for (const sc of serverCourses) {
      if (!seen.has(sc.id)) {
        seen.add(sc.id);
        combined.push(sc);
      }
    }
    return combined.slice(0, 20);
  } catch {
    // Fallback to local matches
  }

  return sortedLocal.slice(0, 20);
}

/**
 * Returns full course records, including all sections and meeting blocks, in
 * the order requested. Unknown and duplicate codes are ignored.
 * @param {string[]} codes
 * @returns {Promise<import("./scheduleSolver").CatalogCourse[]>}
 */
export async function fetchCoursesByCodes(codes) {
  if (!Array.isArray(codes)) {
    throw new TypeError("Course codes must be provided as an array.");
  }

  const courses = await fetchCourses();
  const coursesByCode = new Map(courses.map((course) => [course.id, course]));
  const seen = new Set();
  return codes.flatMap((code) => {
    const normalizedCode = String(code).trim();
    let course = coursesByCode.get(normalizedCode);
    if (!course) {
      const staticMatch = fallbackCourses.find((c) => c.id === normalizedCode);
      if (staticMatch) {
        course = {
          id: staticMatch.id,
          name: staticMatch.name,
          type: staticMatch.category,
          category: staticMatch.category,
          sections: [],
        };
      }
    }
    if (!course || seen.has(normalizedCode)) return [];
    seen.add(normalizedCode);
    return [course];
  });
}
