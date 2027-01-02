import axios from "axios";
import * as cheerio from "cheerio";

const SCHEDULE_URL =
  "https://edugate.ptuk.edu.ps/faces/ui/pages/student/scheduleCourses/index.xhtml";
const PAGE_SIZE = 15;
const DEFAULT_MAX_PAGES = 200;
const PAGE_REQUEST_DELAY_MS = 1_200;
const MAX_REQUEST_RETRIES = 3;
const TIME_RANGE_PATTERN =
  /\[?\s*(\d{1,2}:\d{2})\s*[_\u2013\u2014-]\s*(\d{1,2}:\d{2})\s*\]?/g;

const DAY_ALIAS_MAP = {
  // Sunday
  الأحد: "الأحد",
  الاحد: "الأحد",
  أحد: "الأحد",
  احد: "الأحد",
  أح: "الأحد",
  اح: "الأحد",
  ح: "الأحد",
  sun: "الأحد",
  sunday: "الأحد",
  // Monday
  الاثنين: "الاثنين",
  الإثنين: "الاثنين",
  اثنين: "الاثنين",
  إثنين: "الاثنين",
  اث: "الاثنين",
  ن: "الاثنين",
  mon: "الاثنين",
  monday: "الاثنين",
  // Tuesday
  الثلاثاء: "الثلاثاء",
  ثلاثاء: "الثلاثاء",
  ثلا: "الثلاثاء",
  ثل: "الثلاثاء",
  ث: "الثلاثاء",
  tue: "الثلاثاء",
  tuesday: "الثلاثاء",
  // Wednesday
  الأربعاء: "الأربعاء",
  الاربعاء: "الأربعاء",
  أربعاء: "الأربعاء",
  اربعاء: "الأربعاء",
  ارب: "الأربعاء",
  ار: "الأربعاء",
  ر: "الأربعاء",
  wed: "الأربعاء",
  wednesday: "الأربعاء",
  // Thursday
  الخميس: "الخميس",
  خميس: "الخميس",
  خمـ: "الخميس",
  خم: "الخميس",
  خ: "الخميس",
  thu: "الخميس",
  thursday: "الخميس",
  // Friday
  الجمعة: "الجمعة",
  جمعة: "الجمعة",
  جمـ: "الجمعة",
  جم: "الجمعة",
  ج: "الجمعة",
  fri: "الجمعة",
  friday: "الجمعة",
  // Saturday
  السبت: "السبت",
  سبت: "السبت",
  سب: "السبت",
  س: "السبت",
  sat: "السبت",
  saturday: "السبت",
};

/**
 * Normalizes PTUK campus building names:
 * - Fixes common university typo entries (الرئيسيي -> الرئيسي, الخدامات -> الخدمات)
 * - Removes excessive whitespace and diacritics
 * - Normalizes empty or '--' markers to 'غير محدد'
 * @param {string} building
 * @returns {string}
 */
export function normalizeBuildingName(building) {
  if (!building || typeof building !== "string") return "غير محدد";
  let s = building.trim();
  if (s === "--" || s === "" || s === "-") return "غير محدد";

  s = s.replace(/المبنى الرئيسيي/g, "المبنى الرئيسي");
  s = s.replace(/الخدامات الطلابية/g, "الخدمات الطلابية");
  s = s.replace(/[\u064B-\u065F\u0670]/g, ""); // remove diacritics
  s = s.replace(/\s+/g, " ");
  s = s.replace(/مبنى\s+A_A_A/g, "مبنى A_A_A");
  s = s.replace(/مبنى\s+A_A\s+_C/g, "مبنى A_A_C");
  s = s.replace(/مبنى\s+A_A_B/g, "مبنى A_A_B");
  return s.trim() || "غير محدد";
}

/**
 * @typedef {Object} ScheduleBlock
 * @property {string[]} days
 * @property {number} start
 * @property {number} end
 * @property {string} rawTime
 */

/**
 * @typedef {Object} CourseSection
 * @property {string} sec
 * @property {string} room
 * @property {string} status
 * @property {string} instructor
 * @property {string} building
 * @property {string} [gender]
 * @property {ScheduleBlock[]} blocks
 */

/**
 * @typedef {Object} Course
 * @property {string} code
 * @property {string} name
 * @property {string} type
 * @property {CourseSection[]} sections
 */

/**
 * Decode XML entities in an update payload that is not wrapped in CDATA.
 *
 * @param {string} value
 * @returns {string}
 */
function decodeXmlEntities(value) {
  return value.replace(
    /&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi,
    (entity, code) => {
      if (code[0] === "#") {
        const radix = code[1].toLowerCase() === "x" ? 16 : 10;
        const digits = radix === 16 ? code.slice(2) : code.slice(1);
        const character = Number.parseInt(digits, radix);
        return Number.isFinite(character)
          ? String.fromCodePoint(character)
          : entity;
      }

      return (
        {
          amp: "&",
          lt: "<",
          gt: ">",
          quot: '"',
          apos: "'",
        }[code.toLowerCase()] ?? entity
      );
    },
  );
}

/**
 * Extract a JSF partial-response update body by its update id.
 *
 * @param {string} xml
 * @param {string} id
 * @returns {string | null}
 */
function getUpdateContent(xml, id) {
  const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const updatePattern = new RegExp(
    `<update\\b(?=[^>]*\\bid=(["'])${escapedId}\\1)[^>]*>([\\s\\S]*?)<\\/update>`,
    "i",
  );
  const match = updatePattern.exec(xml);

  if (!match) return null;

  const content = match[2].trim();
  const cdataMatch = /^<!\[CDATA\[([\s\S]*?)\]\]>$/.exec(content);
  return cdataMatch ? cdataMatch[1] : decodeXmlEntities(content);
}

/**
 * Extract the ViewState value from a PrimeFaces partial response.
 *
 * @param {string} xmlString
 * @returns {string | null}
 */
function extractViewState(xmlString) {
  const match = xmlString.match(
    /<update id="[^"]*ViewState[^"]*"><!\[CDATA\[(.*?)\]\]><\/update>/i,
  );

  return match?.[1] ?? null;
}

/**
 * Convert an HH:MM time to decimal hours.
 *
 * @param {string} value
 * @returns {number | null}
 */
function parseHour(value) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 24 || minutes > 59 || (hours === 24 && minutes !== 0))
    return null;

  return hours + minutes / 60;
}

/**
 * Return normalized day labels present in a text segment.
 * Comprehensive support for full Arabic day names, PTUK abbreviation codes (أح, اث, ثلا, ار, خمـ, جم, سب),
 * and single-letter codes (ح, ن, ث, ر, خ, ج, س).
 *
 * @param {string} value
 * @returns {string[]}
 */
export function parseDays(value) {
  if (!value || typeof value !== "string") return [];

  // Strip time patterns e.g. [ 09:00_10:00 ] or 09:00 - 10:00
  const withoutTime = value.replace(
    /\[?\s*\d{1,2}:\d{2}\s*[_–—-]\s*\d{1,2}:\d{2}\s*\]?/g,
    " ",
  );

  // Clean punctuation, Arabic tatweel (ـ), and diacritics except Arabic letters
  const tokens = withoutTime
    .replace(/(?:\u0640|[\u064B-\u065F]|\u0670)/gu, "")
    .replace(/[٠-٩\d]/g, " ")
    .replace(/[،,;:|\-_()[\]]/g, " ")
    .split(/\s+/)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  const matched = [];
  for (const token of tokens) {
    const canonical =
      DAY_ALIAS_MAP[token] || DAY_ALIAS_MAP[token.replace(/[إأآ]/g, "ا")];
    if (canonical && !matched.includes(canonical)) {
      matched.push(canonical);
    }
  }

  // Fallback substring check if tokens didn't hit (for connected strings)
  if (matched.length === 0) {
    const normalized = withoutTime
      .replace(/(?:\u0640|[\u064B-\u065F]|\u0670)/gu, "")
      .replace(/[إأآ]/g, "ا")
      .toLowerCase();
    for (const [alias, canonical] of Object.entries(DAY_ALIAS_MAP)) {
      const cleanAlias = alias.replace(/\u0640/g, "").replace(/[إأآ]/g, "ا");
      if (
        cleanAlias.length >= 2 &&
        normalized.includes(cleanAlias) &&
        !matched.includes(canonical)
      ) {
        matched.push(canonical);
      }
    }
  }

  return matched;
}

/**
 * Parse one or more time ranges from the schedule cell, retaining line boundaries
 * and associating each time range with its own adjacent day tokens when multiple
 * blocks are concatenated on a single line (e.g. "[ 09:00_10:00 ] ثلا خمـ[ 10:00_11:00 ] ثلا").
 *
 * @param {string} value
 * @returns {ScheduleBlock[]}
 */
export function parseScheduleBlocks(value) {
  if (!value || typeof value !== "string") return [];
  const normalized = value
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٫：]/g, (separator) => (separator === "٫" ? "." : ":"))
    .replace(/\u00a0/g, " ");
  const lines = normalized
    .split(/[\r\n|]+/)
    .map((line) => line.trim())
    .filter(Boolean);

  return lines.flatMap((line) => {
    const matches = [...line.matchAll(TIME_RANGE_PATTERN)];
    if (matches.length === 0) return [];

    const lineDays = parseDays(line);

    return matches.flatMap((match, idx) => {
      const start = parseHour(match[1]);
      const end = parseHour(match[2]);
      if (start === null || end === null || end <= start) return [];

      const matchStart = match.index ?? 0;
      const matchEnd = matchStart + match[0].length;
      const nextMatchStart =
        idx + 1 < matches.length
          ? (matches[idx + 1].index ?? line.length)
          : line.length;
      const prevMatchEnd =
        idx > 0
          ? (matches[idx - 1].index ?? 0) + matches[idx - 1][0].length
          : 0;

      // PTUK format places days immediately after each [HH:MM_HH:MM] block
      const trailingSegment = line.slice(matchEnd, nextMatchStart).trim();
      const leadingSegment = line.slice(prevMatchEnd, matchStart).trim();

      let segmentDays = parseDays(trailingSegment);
      let rawTime = trailingSegment
        ? `${match[0].trim()} ${trailingSegment}`.trim()
        : match[0].trim();

      if (segmentDays.length === 0 && leadingSegment) {
        segmentDays = parseDays(leadingSegment);
        if (segmentDays.length > 0) {
          rawTime = `${leadingSegment} ${match[0].trim()}`.trim();
        }
      }

      const days = segmentDays.length > 0 ? segmentDays : lineDays;
      return [{ days, start, end, rawTime }];
    });
  });
}

/**
 * Read a cell's visible text while preserving common HTML line breaks.
 *
 * @param {import("cheerio").Cheerio<import("domhandler").Element>} cell
 * @returns {string}
 */
function getCellText(cell) {
  const html = (cell.html() ?? "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:div|li|p|tr)>/gi, "\n");

  return cheerio
    .load(html)
    .root()
    .text()
    .replace(/\u00a0/g, " ")
    .trim();
}

/**
 * Extract data rows from either a complete table or a bare PrimeFaces row fragment.
 *
 * @param {string} xmlString
 * @returns {string[][]}
 */
function extractRowsFromXml(xmlString) {
  const $ = cheerio.load(`<table>${xmlString}</table>`);
  const rows = [];

  $("tr").each((_, tr) => {
    const cells = $(tr)
      .find("td")
      .map((_, td) => getCellText($(td)))
      .get();
    if (cells.length < 8) return;

    rows.push(cells);
  });

  return rows;
}

/**
 * Parse extracted table rows into grouped course records.
 * Retains all sections (co-ed "مختلط", male "طلاب", female "طالبات") without omitting valid data.
 *
 * @param {string[][]} rows
 * @param {Map<string, Course>} coursesByCode
 * @returns {number} Number of accepted data rows.
 */
function addTableRows(rows, coursesByCode) {
  let acceptedRows = 0;

  for (const values of rows) {
    const [
      ,
      code,
      name,
      type,
      rawSchedule = "",
      room = "",
      sectionNumber,
      status = "",
      instructor = "",
      building = "",
      _info = "",
    ] = values;
    if (!code || !name || !sectionNumber) continue;

    // Detect gender/section type instead of discarding sections
    let gender = "مختلط";
    const fullRowText = values.join(" ");
    if (fullRowText.includes("طالبات") || fullRowText.includes("إناث")) {
      gender = "طالبات";
    } else if (fullRowText.includes("طلاب") || fullRowText.includes("ذكور")) {
      gender = "طلاب";
    }

    let course = coursesByCode.get(code);
    if (!course) {
      course = { code, name, type, sections: [] };
      coursesByCode.set(code, course);
    }

    const cleanBuilding = normalizeBuildingName(building);

    let section = course.sections.find((item) => item.sec === sectionNumber);
    if (!section) {
      section = {
        sec: sectionNumber,
        room,
        status,
        instructor,
        building: cleanBuilding,
        gender,
        blocks: [],
      };
      course.sections.push(section);
    } else {
      section.room = room || section.room;
      section.status = status || section.status;
      section.instructor = instructor || section.instructor;
      if (cleanBuilding !== "غير محدد" || !section.building) {
        section.building = cleanBuilding;
      }
      section.gender = gender || section.gender;
    }

    section.blocks = [...section.blocks, ...parseScheduleBlocks(rawSchedule)];
    acceptedRows += 1;
  }

  return acceptedRows;
}

/**
 * Fetch a single page from PTUK Edugate with bounded exponential retries.
 */
async function fetchPageWithRetry(params, cookieHeader) {
  let lastError;
  for (let attempt = 0; attempt < MAX_REQUEST_RETRIES; attempt += 1) {
    try {
      const response = await axios.post(SCHEDULE_URL, params.toString(), {
        timeout: 35000,
        headers: {
          Accept: "application/xml, text/xml, */*; q=0.01",
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          Cookie: cookieHeader,
          "Faces-Request": "partial/ajax",
          Origin: "https://edugate.ptuk.edu.ps",
          Referer: SCHEDULE_URL,
          "X-Requested-With": "XMLHttpRequest",
        },
      });
      return response;
    } catch (err) {
      lastError = err;
      if (attempt < MAX_REQUEST_RETRIES - 1) {
        await new Promise((resolve) =>
          setTimeout(resolve, 1000 * 2 ** attempt),
        );
      }
    }
  }
  throw lastError;
}

/**
 * Fetch all PTUK course sections by following the JSF ViewState returned by each page.
 *
 * @param {string} cookieHeader
 * @param {string} initialViewState
 * @param {object} [options]
 * @param {string} [options.branch="1"] - "1" for Tulkarm, "3" for Ramallah, "4" for Al-Arroub
 * @param {number} [options.maxPages=200]
 * @param {number} [options.delayMs=1200]
 * @returns {Promise<Course[]>}
 */
async function scrapePTUKSchedules(
  cookieHeader,
  initialViewState,
  options = {},
) {
  if (typeof cookieHeader !== "string" || !cookieHeader.trim()) {
    throw new TypeError("cookieHeader must be a non-empty string.");
  }
  if (typeof initialViewState !== "string" || !initialViewState.trim()) {
    throw new TypeError("initialViewState must be a non-empty string.");
  }

  const branch = options.branch || "1";
  const maxPages = options.maxPages || DEFAULT_MAX_PAGES;
  const delayMs = options.delayMs || PAGE_REQUEST_DELAY_MS;

  const coursesByCode = new Map();
  let currentViewState = initialViewState.trim();

  for (let page = 0; page < maxPages; page += 1) {
    if (page > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }

    const firstOffset = page * PAGE_SIZE;
    const params = new URLSearchParams({
      "javax.faces.partial.ajax": "true",
      "javax.faces.source": "contents:scheduleDtl",
      "javax.faces.partial.execute":
        page === 0 ? "@all" : "contents:scheduleDtl",
      "javax.faces.partial.render": "contents:scheduleDtl contents:msgs",
      "javax.faces.behavior.event": "page",
      "javax.faces.partial.event": "page",
      "javax.faces.ViewState": currentViewState,
      "contents:j_idt117_input": branch,
    });
    params.append("contents:scheduleDtl_pagination", "true");
    params.append("contents:scheduleDtl_first", String(firstOffset));
    params.append("contents:scheduleDtl_rows", String(PAGE_SIZE));
    params.append("contents:scheduleDtl_rppDD", String(PAGE_SIZE));

    if (page > 0) {
      params.append("contents", "contents");
      params.append("contents:scheduleDtl_skipChildren", "true");
      params.append("contents:scheduleDtl_encodeFeature", "true");
    }

    let response;
    try {
      response = await fetchPageWithRetry(params, cookieHeader);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(
        `PTUK schedule request for page ${page + 1} failed: ${message}`,
        {
          cause: error,
        },
      );
    }

    const xml = String(response.data);
    const sessionExpiredMessage =
      "Session expired. Please provide a fresh PTUK cookie.";
    const isHtmlDocument = /^[\uFEFF\s]*<!DOCTYPE\s+html\b/i.test(xml);
    const hasLoginPageMarkers =
      /(?:login|sign[ -]?in|تسجيل الدخول|اسم المستخدم|كلمة المرور)/i.test(
        xml,
      ) &&
      (/<(?:html|form|input|body)\b/i.test(xml) ||
        /login\.(?:xhtml|jsf|html?)/i.test(xml));

    if (isHtmlDocument || hasLoginPageMarkers) {
      throw new Error(sessionExpiredMessage);
    }

    const nextViewState = extractViewState(xml);
    if (nextViewState?.trim()) currentViewState = nextViewState.trim();

    const tableHtml = getUpdateContent(xml, "contents:scheduleDtl");
    if (tableHtml === null) {
      console.log(`PTUK page ${page + 1}: extracted 0 valid rows.`);
      break;
    }

    const rows = extractRowsFromXml(tableHtml);
    const extractedRows = addTableRows(rows, coursesByCode);
    const allSections = [...coursesByCode.values()].flatMap(
      (course) => course.sections,
    );
    console.log(
      `📄 جلب الصفحة ${page + 1}: تم استخراج ${rows.length} شعبة (الإجمالي حتى الآن: ${allSections.length})`,
    );
    if (extractedRows === 0) break;
  }

  return [...coursesByCode.values()];
}

export {
  scrapePTUKSchedules,
  extractViewState,
  getUpdateContent,
  extractRowsFromXml,
  addTableRows,
};
export default scrapePTUKSchedules;
