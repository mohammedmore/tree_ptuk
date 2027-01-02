import * as cheerio from "cheerio";
import { normalizeDigitsAndText } from "./TranscriptParser.js";

function cleanText(str) {
  return normalizeDigitsAndText(String(str || ""))
    .replace(/\u200f|\u200e|\ufeff/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const STATUS_REGEX =
  /(ناجح|راسب|محتسب|معفى|معفاة|مسجل|معادل|منسحب|غير مكتمل|حرمان|غياب|اجتياز|pass|fail|exempt|incomplete|withdrawn)/i;

const SEMESTER_HEADING_REGEX =
  /(?:الفصل\s*(?:الأول|الاول|الثاني|الصيفي|الدراسي)|\b(?:20\d{2}\s*[-/]\s*20\d{2})\b|الدورة\s*الصيفية)/i;

function inferCategoryFromHeading(heading) {
  const h = cleanText(heading).replace(/[إأآ]/g, "ا");
  if (!h) return "";
  if (h.includes("استدراكي")) return "متطلب استدراكي إجباري";
  if (h.includes("جامعة") && h.includes("اختياري")) return "متطلب جامعة اختياري";
  if (h.includes("جامعة") && h.includes("اجباري")) return "متطلب جامعة إجباري";
  if (h.includes("كلية") && h.includes("اختياري")) return "متطلب كلية اختياري";
  if (h.includes("كلية") && h.includes("اجباري")) return "متطلب كلية إجباري";
  if (h.includes("تخصص") && h.includes("اختياري")) return "متطلب تخصص اختياري";
  if (h.includes("تخصص") && h.includes("اجباري")) return "متطلب تخصص إجباري";
  if (h.includes("مساند")) return "متطلب مساند إجباري";
  if (h.includes("اختياري حر") || (h.includes("متطلب") && h.includes("حر")))
    return "متطلب اختياري حر";
  return "";
}

function extractHeadingCredits(heading) {
  const text = cleanText(heading);
  const match =
    text.match(/(?:\(\s*)?(\d{1,3})(?:\s*\))?\s*(?:ساعة|ساعات|معتمدة|س\.م)/) ||
    text.match(
      /(?:ساعات|ساعة|المعتمدة|المطلوبة|س\.م)\s*[:：(\s]*(\d{1,3})/,
    );
  if (!match) return null;
  const parsed = parseInt(match[1], 10);
  return parsed >= 1 && parsed <= 180 ? parsed : null;
}

function recordCategoryCredits(categoryRequirements, category, credits) {
  if (!category || !Number.isFinite(credits) || credits < 1 || credits > 180) {
    return;
  }
  if (
    category === "متطلب جامعة اختياري" &&
    categoryRequirements[category] &&
    credits <= 3
  ) {
    categoryRequirements[category] += credits;
  } else {
    categoryRequirements[category] = credits;
  }
}

function extractPrerequisiteRules(rawText, selfCode) {
  const text = cleanText(rawText);
  if (!text) return [];
  const rules = [];
  const seen = new Set();

  const orChainRegex =
    /\(?\s*\b\d{6,8}\b\s*\)?(?:\s*(?:\||\/|\bOR\b|او|أو)\s*\(?\s*\b\d{6,8}\b\s*\)?)+/gi;
  const remaining = text.replace(orChainRegex, (match) => {
    const codes = Array.from(
      new Set((match.match(/\b\d{6,8}\b/g) || []).filter((c) => c !== selfCode)),
    );
    if (codes.length >= 2) {
      const rule = codes.join("|");
      if (!seen.has(rule)) {
        seen.add(rule);
        rules.push(rule);
      }
    } else if (codes.length === 1 && !seen.has(codes[0])) {
      seen.add(codes[0]);
      rules.push(codes[0]);
    }
    return " ";
  });

  const standalone = (remaining.match(/\b\d{6,8}\b/g) || []).filter(
    (c) => c !== selfCode,
  );
  for (const code of standalone) {
    if (!seen.has(code)) {
      seen.add(code);
      rules.push(code);
    }
  }
  return rules;
}

function isLikelyHtml(input) {
  const sample = String(input || "").slice(0, 4000);
  return /<(?:!doctype|html|head|body|table|tr|td|div|tbody)\b/i.test(sample);
}

/**
 * Parses a saved Edugate HTML page using Cheerio (transcript, major plan,
 * exemption exams, and student metadata).
 */
function parseHtmlDocument(html) {
  const $ = cheerio.load(html);
  $("script, style, svg, noscript, .ui-column-title").remove();

  const domMetadata = {};
  const topUser = $(
    ".topbar-username, .user-name, .profile-name, .layout-topbar .username",
  )
    .first()
    .text();
  if (cleanText(topUser)) domMetadata.topbarName = cleanText(topUser);

  $("tr").each((_, row) => {
    const cells = $(row)
      .find("td, th")
      .map((__, el) => cleanText($(el).text()))
      .get()
      .filter(Boolean);
    if (cells.length >= 2) {
      for (let i = 0; i < cells.length - 1; i++) {
        const label = cells[i];
        const val = cells[i + 1];
        if (!val || val.length > 80) continue;
        if (/^(اسم الطالب|الاسم|الطالب|Student Name)$/i.test(label))
          domMetadata.studentName = val;
        else if (/^(الرقم الجامعي|رقم الطالب|Student ID)$/i.test(label))
          domMetadata.studentId = val;
        else if (/^(التخصص|البرنامج|البرنامج الأكاديمي|Major)$/i.test(label))
          domMetadata.majorName = val;
        else if (/^(الكلية|Faculty|College)$/i.test(label))
          domMetadata.college = val;
        else if (/^(الدرجة|الدرجة العلمية|Degree)$/i.test(label))
          domMetadata.degree = val;
        else if (/^(الحالة الأكاديمية|وضع الطالب|Status)$/i.test(label))
          domMetadata.academicStatus = val;
        else if (/^(المرشد الأكاديمي|المرشد|Advisor)$/i.test(label))
          domMetadata.academicAdvisor = val;
        else if (/^(الفصل الحالي|الفصل الدراسي)$/i.test(label))
          domMetadata.currentSemester = val;
        else if (/^(الرصيد|الرصيد المالي|Balance)$/i.test(label))
          domMetadata.financialBalance = val;
        else if (/^(الإنذار|حالة الإنذار|الانذار)$/i.test(label))
          domMetadata.academicWarning = val;
      }
    }
  });

  const bodyText = normalizeDigitsAndText(
    $.root()
      .text()
      .replace(/[ \t]+/g, " ")
      .replace(/\n{2,}/g, "\n"),
  );

  const semesterTables = [];
  const planCourses = [];
  const seenPlanCodes = new Set();
  const categoryRequirements = {};
  const scrapedExams = [];

  let totalDegreeCredits = 0;
  const totalMatch = bodyText.match(
    /(?:ساعات\s*الخطة|مجموع\s*الساعات|إجمالي\s*الساعات|اجمالي\s*الساعات|الساعات\s*المطلوبة\s*للتخرج)\s*[:：]?\s*(\d{2,3})/,
  );
  if (totalMatch) {
    totalDegreeCredits = parseInt(totalMatch[1], 10);
  }

  $("table").each((_, tableEl) => {
    const $table = $(tableEl);
    if ($table.find("table").length > 0) return;

    const headerRow = $table.find("thead tr").first().length
      ? $table.find("thead tr").first()
      : $table.find("tr").first();
    const headers = headerRow
      .find("th, td")
      .map((__, el) => cleanText($(el).text()))
      .get();

    const colMap = {
      code: -1,
      name: -1,
      credits: -1,
      grade: -1,
      status: -1,
      prereq: -1,
    };

    headers.forEach((h, idx) => {
      if (/(رمز|رقم|كود)\s*(المقرر|المساق|المادة)?|code/i.test(h))
        colMap.code = idx;
      else if (
        /((اسم|عنوان)\s*)?(المقرر|المساق|المادة)|name|title/i.test(h) &&
        !/(رمز|رقم|كود|سابق|حالة|ساعات)/i.test(h)
      )
        colMap.name = idx;
      else if (/(ساعات|الساعات|معتمدة|س\.م|س\.ع|credits|cr|hrs)/i.test(h))
        colMap.credits = idx;
      else if (/(علامة|الدرجة|النتيجة|العلامة|grade|mark|score)/i.test(h))
        colMap.grade = idx;
      else if (/(متطلب|المتطلب|سابق|prereq)/i.test(h)) colMap.prereq = idx;
      else if (/(تقدير|التقدير|حالة|الحالة|status|evaluation)/i.test(h))
        colMap.status = idx;
    });

    const tableText = cleanText($table.text());
    const hasCourseHeaders =
      colMap.code !== -1 ||
      colMap.name !== -1 ||
      colMap.credits !== -1 ||
      colMap.prereq !== -1;

    if (
      !hasCourseHeaders &&
      ($table.hasClass("ui-panelgrid") ||
        /(اسم\s*الطالب|رقم\s*الطالب|الرقم\s*الجامعي)/i.test(tableText))
    ) {
      return;
    }

    // Check context heading before table
    const container = $table
      .closest(".ui-panel, .ui-accordion-content, .ui-fieldset")
      .first();
    const headingCandidate = cleanText(
      container.prev().text() ||
        container.find(".ui-panel-title, legend").first().text() ||
        $table.prev().text(),
    );

    const detectedCategory = inferCategoryFromHeading(headingCandidate);
    if (detectedCategory) {
      const headingCredits = extractHeadingCredits(headingCandidate);
      if (headingCredits !== null) {
        recordCategoryCredits(
          categoryRequirements,
          detectedCategory,
          headingCredits,
        );
      }
    }

    const isPlanTable =
      colMap.prereq !== -1 ||
      Boolean(detectedCategory) ||
      /(متطلب\s*سابق|متطلبات\s*سابقة|الخطة\s*الدراسية)/i.test(
        `${headingCandidate} ${headers.join(" ")}`,
      );

    let semesterTitle = SEMESTER_HEADING_REGEX.test(headingCandidate)
      ? headingCandidate.slice(0, 100)
      : "";

    const semRows = [];
    $table.find("tbody tr, tr").each((__, trEl) => {
      const cells = $(trEl)
        .find("td")
        .map((___, tdEl) => cleanText($(tdEl).text()))
        .get();
      if (cells.length < 2) return;

      const joined = cells.join(" ");

      // Exemption exam row check
      if (
        /(امتحان|مستوى|إعفاء|اعفاء)/i.test(joined) &&
        /(انجليزي|إنجليزي|عربي|حاسوب|15200099|15200098|13010006)/i.test(joined)
      ) {
        scrapedExams.push({ cells, text: joined });
      }

      // Semester divider row inside transcript table
      if (
        (joined.includes("الفصل") || joined.includes("الدورة")) &&
        /20\d\d/.test(joined) &&
        !joined.includes("رمز") &&
        !joined.includes("المقرر")
      ) {
        if (semRows.length > 0) {
          semesterTables.push({
            semesterTitle:
              semesterTitle || `الفصل الدراسي ${semesterTables.length + 1}`,
            rows: [...semRows],
          });
          semRows.length = 0;
        }
        semesterTitle = joined.slice(0, 100);
        return;
      }

      let code = "";
      if (colMap.code !== -1 && cells[colMap.code]) {
        const m = cells[colMap.code].match(/\b\d{6,8}\b/);
        if (m) code = m[0];
      }
      if (!code) {
        for (const c of cells) {
          const m = c.match(/\b\d{6,8}\b/);
          if (m) {
            code = m[0];
            break;
          }
        }
      }
      if (!code) return;

      let name = "";
      if (
        colMap.name !== -1 &&
        cells[colMap.name] &&
        cells[colMap.name] !== code &&
        !/^\d+(\.\d+)?$/.test(cells[colMap.name])
      ) {
        name = cells[colMap.name];
      } else {
        name =
          cells.find(
            (c) =>
              c !== code &&
              c.length > 2 &&
              !/^\d+(\.\d+)?$/.test(c) &&
              !STATUS_REGEX.test(c) &&
              !/^متطلب\s*(جامعة|كلية|تخصص|استدراكي)/i.test(c),
          ) || `مساق ${code}`;
      }
      name = name.replace(/^اسم\s*المقرر\s*/, "").trim();

      let credits = 3;
      if (colMap.credits !== -1 && /^\d+$/.test(cells[colMap.credits] || "")) {
        credits = parseInt(cells[colMap.credits], 10);
      } else {
        const crCell = cells.find((c) => c !== code && /^[0-6]$/.test(c));
        if (crCell) credits = parseInt(crCell, 10);
      }

      let grade = null;
      if (colMap.grade !== -1 && cells[colMap.grade]) {
        const m = cells[colMap.grade].match(/\b([3-9]\d|100)(\.\d+)?\b/);
        if (m) grade = parseFloat(m[0]);
      }
      if (grade === null && !isPlanTable) {
        for (let i = 0; i < cells.length; i++) {
          if (i === colMap.code || i === colMap.credits) continue;
          const m = cells[i].match(/\b([3-9]\d|100)(\.\d+)?\b/);
          if (m) {
            grade = parseFloat(m[0]);
            break;
          }
        }
      }

      let statusText = "";
      if (colMap.status !== -1 && cells[colMap.status]) {
        statusText = cells[colMap.status];
      } else {
        statusText = cells.find((c) => STATUS_REGEX.test(c)) || "";
      }
      statusText = statusText
        .replace(/^الحالة\s*/, "")
        .replace(/^التقدير\s*/, "")
        .trim();

      if (isPlanTable) {
        if (!seenPlanCodes.has(code)) {
          seenPlanCodes.add(code);
          let prerequisites = [];
          if (colMap.prereq !== -1 && cells[colMap.prereq]) {
            prerequisites = extractPrerequisiteRules(
              cells[colMap.prereq],
              code,
            );
          } else {
            prerequisites = extractPrerequisiteRules(joined, code);
          }
          planCourses.push({
            id: code,
            code,
            name,
            credits,
            category: detectedCategory || "متطلب تخصص إجباري",
            prerequisites,
          });
        }
        // If plan table also shows student's pass/registered status or grade, capture transcript row too
        if (grade !== null || statusText) {
          semRows.push({ code, name, credits, grade, statusText });
        }
      } else {
        semRows.push({ code, name, credits, grade, statusText });
      }
    });

    if (semRows.length > 0) {
      semesterTables.push({
        semesterTitle:
          semesterTitle || `الفصل الدراسي ${semesterTables.length + 1}`,
        rows: semRows,
      });
    }
  });

  return {
    studentId: domMetadata.studentId || "",
    domMetadata,
    landingRaw: bodyText,
    transcriptRawText: bodyText,
    semesterTables,
    scrapedExams,
    scrapedPlanResult:
      planCourses.length > 0
        ? {
            courses: planCourses,
            categoryRequirements,
            totalDegreeCredits,
          }
        : null,
  };
}

/**
 * Parses a single row (from tab-separated desktop copy or multi-line mobile copy)
 * into a structured course object.
 */
function parseCourseRowTokens(code, tokens) {
  const nonCodeTokens = tokens
    .map((t) => cleanText(t))
    .filter((t) => t && t !== code);

  let statusText = "";
  let credits = 3;
  let creditsFound = false;
  let grade = null;
  let name = "";
  const prerequisites = extractPrerequisiteRules(
    nonCodeTokens.join(" "),
    code,
  );

  for (const tok of nonCodeTokens) {
    if (!statusText && STATUS_REGEX.test(tok)) {
      const m = tok.match(STATUS_REGEX);
      statusText = m ? m[0] : tok;
      continue;
    }

    if (/^[0-6]$/.test(tok) && !creditsFound) {
      credits = parseInt(tok, 10);
      creditsFound = true;
      continue;
    }

    if (/^(?:100|[3-9]\d)(?:\.\d+)?$/.test(tok) && grade === null) {
      grade = parseFloat(tok);
      continue;
    }

    // Inline grade/credits inside space-separated single line
    if (!name && tok.length >= 2 && /[\u0600-\u06FFa-zA-Z]{2,}/.test(tok)) {
      if (!/^(متطلب\s*(جامعة|كلية|تخصص|استدراكي)|رمز|رقم|اسم|الساعات|العلامة|التقدير|الحالة)$/i.test(tok)) {
        name = tok;
      }
    }
  }

  // Fallback for single space-separated lines without tabs (e.g. "19030101 مقدمة في البرمجة 3 92 ناجح")
  if (!name || (!creditsFound && grade === null && !statusText)) {
    const joined = nonCodeTokens.join(" ");
    if (!statusText) {
      const sm = joined.match(STATUS_REGEX);
      if (sm) statusText = sm[0];
    }
    if (grade === null) {
      const gm = joined.match(/\b(100|[3-9]\d)(?:\.\d+)?\b/);
      if (gm) grade = parseFloat(gm[0]);
    }
    if (!creditsFound) {
      const cm = joined.match(/(?:^|\s)([0-6])(?:\s|$)/);
      if (cm) {
        credits = parseInt(cm[1], 10);
        creditsFound = true;
      }
    }
    if (!name) {
      const cleanedName = joined
        .replace(/\b\d{6,8}\b/g, " ")
        .replace(STATUS_REGEX, " ")
        .replace(/\b\d+(?:\.\d+)?\b/g, " ")
        .replace(/[:：\-|/()]+/g, " ")
        .replace(/\b(?:او|أو|OR)\b/gi, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (cleanedName.length >= 2) {
        name = cleanedName;
      }
    }
  }

  return {
    code,
    name: name || `مساق ${code}`,
    credits,
    grade,
    statusText,
    prerequisites,
  };
}

/**
 * Parses plain text copied directly from PTUK Edugate (Ctrl+A -> Ctrl+C on desktop
 * or Select All -> Copy on mobile).
 */
function parsePlainText(rawInput) {
  const normalizedFull = normalizeDigitsAndText(String(rawInput || ""))
    .replace(/\u200f|\u200e|\ufeff/g, "")
    .replace(/\r\n?/g, "\n");

  const lines = normalizedFull.split("\n");
  const domMetadata = {};

  // Extract metadata from label:value or label\tvalue patterns
  const metaPatterns = [
    ["studentId", /(?:الرقم\s*الجامعي|رقم\s*الطالب|Student\s*ID)\s*[:：\t ]+(\d{7,10})/i],
    ["studentName", /(?:اسم\s*الطالب|Student\s*Name)\s*[:：\t ]+([^\n\t]{3,60})/i],
    ["majorName", /(?:التخصص|البرنامج\s*الأكاديمي|البرنامج|Major)\s*[:：\t ]+([^\n\t]{3,70})/i],
    ["college", /(?:الكلية|Faculty|College)\s*[:：\t ]+([^\n\t]{3,70})/i],
    ["degree", /(?:الدرجة\s*العلمية|الدرجة|Degree)\s*[:：\t ]+([^\n\t]{3,40})/i],
    ["academicStatus", /(?:الحالة\s*الأكاديمية|وضع\s*الطالب)\s*[:：\t ]+([^\n\t]{2,40})/i],
    ["academicAdvisor", /(?:المرشد\s*الأكاديمي|المرشد)\s*[:：\t ]+([^\n\t]{3,60})/i],
    ["academicWarning", /(?:حالة\s*الإنذار|حالة\s*الانذار|الإنذار)\s*[:：\t ]+([^\n\t]{2,40})/i],
  ];

  for (const [key, regex] of metaPatterns) {
    const m = normalizedFull.match(regex);
    if (m && m[1]) {
      domMetadata[key] = cleanText(m[1]);
    }
  }

  const semesterTables = [];
  let currentSemesterTitle = "السجل الأكاديمي";
  let currentRows = [];

  const planCourses = [];
  const seenPlanCodes = new Set();
  const categoryRequirements = {};
  let currentPlanCategory = "";
  let inPlanSection = /(?:الخطة\s*الدراسية|شجرة\s*الخطة|متطلب\s*سابق|متطلبات\s*سابقة)/i.test(
    normalizedFull,
  );

  const scrapedExams = [];

  let totalDegreeCredits = 0;
  const totalMatch = normalizedFull.match(
    /(?:ساعات\s*الخطة|مجموع\s*الساعات|إجمالي\s*الساعات|اجمالي\s*الساعات|الساعات\s*المطلوبة\s*للتخرج)\s*[:：]?\s*(\d{2,3})/,
  );
  if (totalMatch) {
    totalDegreeCredits = parseInt(totalMatch[1], 10);
  }

  const flushSemester = () => {
    if (currentRows.length > 0) {
      semesterTables.push({
        semesterTitle: currentSemesterTitle,
        rows: currentRows,
      });
      currentRows = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = cleanText(rawLine);
    if (!trimmed) continue;

    // Detect category headings (Major Plan)
    const detectedCat = inferCategoryFromHeading(trimmed);
    if (detectedCat && !/\b\d{6,8}\b/.test(trimmed)) {
      currentPlanCategory = detectedCat;
      inPlanSection = true;
      const headingCredits = extractHeadingCredits(trimmed);
      if (headingCredits !== null) {
        recordCategoryCredits(
          categoryRequirements,
          detectedCat,
          headingCredits,
        );
      }
      continue;
    }

    // Detect semester headings (Transcript)
    if (
      SEMESTER_HEADING_REGEX.test(trimmed) &&
      !/\b\d{6,8}\b/.test(trimmed) &&
      trimmed.length < 110
    ) {
      flushSemester();
      currentSemesterTitle = trimmed;
      inPlanSection = false;
      continue;
    }

    // Exemption exam line
    if (
      /(امتحان|مستوى|إعفاء|اعفاء)/i.test(trimmed) &&
      /(انجليزي|إنجليزي|عربي|حاسوب|15200099|15200098|13010006)/i.test(trimmed)
    ) {
      const examCells = rawLine.includes("\t")
        ? rawLine.split("\t").map(cleanText).filter(Boolean)
        : [trimmed];
      scrapedExams.push({ cells: examCells, text: trimmed });
    }

    // Check if this line starts/contains a 6-8 digit PTUK course code
    // Skip lines that are student ID metadata lines
    if (/(?:الرقم\s*الجامعي|رقم\s*الطالب|Student\s*ID)/i.test(trimmed)) {
      continue;
    }

    const codeMatch = trimmed.match(/\b(\d{6,8})\b/);
    if (!codeMatch) continue;
    const code = codeMatch[1];

    // Ignore 9-10 digit student IDs accidentally matched or years
    if (code === domMetadata.studentId) continue;

    let tokens = [];
    if (rawLine.includes("\t")) {
      tokens = rawLine.split("\t").map(cleanText).filter(Boolean);
    } else {
      const restOfLine = cleanText(trimmed.replace(code, " "));
      if (restOfLine.length >= 2) {
        tokens = [code, restOfLine];
      } else {
        // Mobile copy-paste: cells are on consecutive lines after the course code!
        tokens = [code];
        let lookahead = 1;
        while (lookahead <= 5 && i + lookahead < lines.length) {
          const nextLine = cleanText(lines[i + lookahead]);
          if (!nextLine) {
            lookahead++;
            continue;
          }
          if (
            /\b\d{6,8}\b/.test(nextLine) ||
            SEMESTER_HEADING_REGEX.test(nextLine) ||
            inferCategoryFromHeading(nextLine)
          ) {
            break;
          }
          tokens.push(nextLine);
          lookahead++;
        }
        i += lookahead - 1;
      }
    }

    const parsed = parseCourseRowTokens(code, tokens);

    // Filter out non-course false positives (e.g. receipt numbers without any name/grade/status)
    if (
      parsed.name === `مساق ${code}` &&
      parsed.grade === null &&
      !parsed.statusText
    ) {
      continue;
    }

    if (inPlanSection || currentPlanCategory) {
      if (!seenPlanCodes.has(parsed.code)) {
        seenPlanCodes.add(parsed.code);
        planCourses.push({
          id: parsed.code,
          code: parsed.code,
          name: parsed.name,
          credits: parsed.credits,
          category: currentPlanCategory || "متطلب تخصص إجباري",
          prerequisites: parsed.prerequisites,
        });
      }
      if (parsed.grade !== null || parsed.statusText) {
        currentRows.push({
          code: parsed.code,
          name: parsed.name,
          credits: parsed.credits,
          grade: parsed.grade,
          statusText: parsed.statusText,
        });
      }
    } else {
      currentRows.push({
        code: parsed.code,
        name: parsed.name,
        credits: parsed.credits,
        grade: parsed.grade,
        statusText: parsed.statusText,
      });
    }
  }

  flushSemester();

  return {
    studentId: domMetadata.studentId || "",
    domMetadata,
    landingRaw: normalizedFull,
    transcriptRawText: normalizedFull,
    semesterTables,
    scrapedExams,
    scrapedPlanResult:
      planCourses.length > 0
        ? {
            courses: planCourses,
            categoryRequirements,
            totalDegreeCredits,
          }
        : null,
  };
}

/**
 * Parses either a saved Edugate HTML page or copied plain text (desktop or mobile)
 * into the canonical payload accepted by `EdugateClient.importFromExtensionPayload`.
 *
 * @param {string} content
 * @returns {object}
 */
export function parseEdugatePasteOrHtml(content) {
  const raw = typeof content === "string" ? content.trim() : "";
  if (!raw || raw.length < 10) {
    throw new Error(
      "يرجى لصق نص السجل الأكاديمي أو الخطة الدراسية من بوابة Edugate أولاً.",
    );
  }

  if (isLikelyHtml(raw)) {
    const htmlParsed = parseHtmlDocument(raw);
    const hasHtmlData =
      htmlParsed.semesterTables.length > 0 ||
      Boolean(htmlParsed.scrapedPlanResult?.courses?.length);
    if (hasHtmlData) {
      return htmlParsed;
    }
    // Fall back to plain-text parsing of the extracted text if HTML structure was unconventional
    if (htmlParsed.transcriptRawText) {
      return parsePlainText(htmlParsed.transcriptRawText);
    }
  }

  return parsePlainText(raw);
}
