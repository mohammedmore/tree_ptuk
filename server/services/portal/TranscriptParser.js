import * as cheerio from "cheerio";

export const REMEDIAL_COURSE_CODES = new Set(["15200099", "15200098"]);

/**
 * Normalizes Arabic-Indic digits (٠-٩) and Persian digits (۰-۹) to standard ASCII (0-9)
 * and strips diacritics/tashkeel.
 * @param {string} str
 * @returns {string}
 */
export function normalizeDigitsAndText(str) {
  if (typeof str !== "string") return "";
  return str
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .trim();
}

/**
 * Parses academic year and semester number to calculate a chronological sorting weight.
 * e.g., "الفصل الأول 2021/2022" -> 20211, "الفصل الثاني 2021/2022" -> 20212, "الصيفي 2021/2022" -> 20213
 * @param {string} title
 * @returns {number}
 */
export function parseSemesterWeight(title) {
  const norm = normalizeDigitsAndText(title || "");
  const yearMatch = norm.match(/\b(20\d{2})\b/);
  const startYear = yearMatch
    ? parseInt(yearMatch[1], 10)
    : new Date().getFullYear();

  let termIndex = 1;
  if (
    norm.includes("ثاني") ||
    norm.includes("الثاني") ||
    norm.includes("2nd") ||
    norm.includes("Second")
  ) {
    termIndex = 2;
  } else if (
    norm.includes("صيفي") ||
    norm.includes("الصيفي") ||
    norm.includes("الدورة الصيفية") ||
    norm.includes("Summer")
  ) {
    termIndex = 3;
  } else if (
    norm.includes("أول") ||
    norm.includes("الأول") ||
    norm.includes("1st") ||
    norm.includes("First")
  ) {
    termIndex = 1;
  }

  return startYear * 10 + termIndex;
}

/**
 * Extract 4-digit academic admission cohort year from student ID.
 * Handles PTUK 8-digit format (12214050 -> 2022, 12301234 -> 2023) and 9-digit format (202310123 -> 2023).
 * @param {string} id
 * @returns {string}
 */
export function extractStudentCohortYear(id) {
  const currentYear = new Date().getFullYear();
  if (!id) return String(currentYear - 1);
  const s = String(id).trim();
  const fourDigitMatch = s.match(/\b(20\d{2})\b/);
  if (fourDigitMatch) return fourDigitMatch[1];
  const ptukMatch = s.match(/^1(2\d)/);
  if (ptukMatch) return String(2000 + parseInt(ptukMatch[1], 10));
  if (s.length >= 4 && /^\d{4}$/.test(s.substring(0, 4))) {
    return s.substring(0, 4);
  }
  return String(currentYear - 1);
}

/**
 * Remedial courses excluded from earned degree credits:
 * strictly English Remedial (15200099) and Arabic Remedial (15200098),
 * or courses explicitly categorized/named as remedial.
 * (Note: 13010006 Computer Skills is degree-bearing.)
 * @param {string} code
 * @param {string} [name]
 * @param {string} [category]
 * @returns {boolean}
 */
export function isRemedialCourseCode(code, name, category) {
  const normCode = String(code || "").trim();
  if (REMEDIAL_COURSE_CODES.has(normCode)) return true;
  if (
    category === "متطلب استدراكي إجباري" ||
    category === "متطلب استدراكي" ||
    category === "استدراكي"
  ) {
    return true;
  }
  if (typeof name === "string" && name.includes("استدراكي")) {
    return true;
  }
  return false;
}

/**
 * Parses scraped exemption and placement exam rows from Edugate PTUK.
 * Handles single or multiple comma-separated course codes in the "المقررات المعفاة" column
 * (e.g. "15200099,15200106" for English level exam exempting both Remedial English and English 1).
 *
 * @param {Array<object>} scrapedExams
 * @returns {{ exemptionExams: Array<object>, passedCourseCodes: Set<string> }}
 */
export function parseExemptionExamRows(scrapedExams) {
  const exemptionExams = [];
  const passedCourseCodes = new Set();

  if (!Array.isArray(scrapedExams)) {
    return { exemptionExams, passedCourseCodes };
  }

  for (const item of scrapedExams) {
    const rowText = normalizeDigitsAndText(
      item.text || (item.cells || []).join(" "),
    );
    if (
      (rowText.includes("رمز المقرر") && rowText.includes("اسم المقرر")) ||
      (rowText.includes("اسم الامتحان") && rowText.includes("النتيجة")) ||
      (rowText.includes("الامتحان") && rowText.includes("المقررات المعفاة"))
    ) {
      continue;
    }

    const examName = normalizeDigitsAndText(
      item.examName || item.cells?.[0] || "",
    );
    const semester = normalizeDigitsAndText(
      item.semester || item.cells?.[1] || "",
    );
    const exemptedRaw = normalizeDigitsAndText(item.exemptedCoursesRaw || "");
    const passedRaw = normalizeDigitsAndText(item.passedRaw || "");
    const normalizedCells = (item.cells || []).map((c) =>
      normalizeDigitsAndText(String(c)),
    );

    let examGrade = null;
    if (typeof item.grade === "number" && !Number.isNaN(item.grade)) {
      examGrade = item.grade;
    } else {
      for (const trimmedCell of normalizedCells) {
        const n = parseFloat(trimmedCell);
        if (
          !Number.isNaN(n) &&
          n >= 0 &&
          n <= 100 &&
          trimmedCell.length <= 5 &&
          !/^\d{6,8}$/.test(trimmedCell)
        ) {
          examGrade = n;
          break;
        }
      }
    }

    const isExplicitFail =
      Boolean(item.hasCloseIcon) ||
      (examGrade !== null && examGrade < 50) ||
      /(راسب|غير معفى|غير مجتاز|فشل|fail|no|\bلا\b)/i.test(passedRaw) ||
      /(راسب|غير معفى|غير مجتاز)/i.test(rowText);

    let foundCodes = [];
    if (exemptedRaw) {
      const matches = exemptedRaw.match(/\b\d{6,8}\b/g);
      if (matches) foundCodes.push(...matches);
    }
    if (foundCodes.length === 0) {
      const matches = rowText.match(/\b\d{6,8}\b/g);
      if (matches) {
        foundCodes.push(...matches);
      }
    }

    foundCodes = Array.from(new Set(foundCodes));

    const isEnglishExam =
      examName.includes("انجليزي") ||
      examName.includes("إنجليزية") ||
      examName.includes("English") ||
      rowText.includes("انجليزي") ||
      rowText.includes("إنجليزية") ||
      rowText.includes("English") ||
      foundCodes.some((c) => c === "15200099" || c === "15200106");

    const isComputerExam =
      examName.includes("حاسوب") ||
      examName.includes("Computer") ||
      rowText.includes("حاسوب") ||
      rowText.includes("Computer") ||
      foundCodes.includes("13010006");

    const isArabicExam =
      examName.includes("عربي") ||
      examName.includes("عربية") ||
      examName.includes("Arabic") ||
      rowText.includes("عربي") ||
      rowText.includes("عربية") ||
      rowText.includes("Arabic") ||
      foundCodes.includes("15200098");

    const hasExplicitEnglish1 =
      /(?:لغة\s+إ?نجليزي[ةه]\s*\(?1\)?|إ?نجليزي\s*\(?1\)?|\bEnglish\s*1\b)(?!\d)/i.test(
        rowText,
      ) ||
      /(?:لغة\s+إ?نجليزي[ةه]\s*\(?1\)?|إ?نجليزي\s*\(?1\)?|\bEnglish\s*1\b)(?!\d)/i.test(
        exemptedRaw,
      );

    const hasExplicitEnglish2 =
      /(?:لغة\s+إ?نجليزي[ةه]\s*\(?2\)?|إ?نجليزي\s*\(?2\)?|\bEnglish\s*2\b)(?!\d)/i.test(
        rowText,
      ) ||
      /(?:لغة\s+إ?نجليزي[ةه]\s*\(?2\)?|إ?نجليزي\s*\(?2\)?|\bEnglish\s*2\b)(?!\d)/i.test(
        exemptedRaw,
      );

    if (isEnglishExam && !isExplicitFail) {
      if ((examGrade !== null && examGrade >= 80) || hasExplicitEnglish1) {
        if (!foundCodes.includes("15200106")) foundCodes.push("15200106");
        if (!foundCodes.includes("15200099")) foundCodes.unshift("15200099");
      } else if (foundCodes.length === 0) {
        foundCodes.push("15200099");
      }
    }

    if (hasExplicitEnglish2 && !isExplicitFail) {
      if (!foundCodes.includes("15200112")) foundCodes.push("15200112");
      if (!foundCodes.includes("15200106")) foundCodes.push("15200106");
      if (!foundCodes.includes("15200099")) foundCodes.unshift("15200099");
    }

    if (foundCodes.length === 0) {
      if (isEnglishExam) foundCodes.push("15200099");
      else if (isComputerExam) foundCodes.push("13010006");
      else if (isArabicExam) foundCodes.push("15200098");
      else {
        const anyCode = normalizedCells.find((c) => /^\d{6,8}$/.test(c));
        if (anyCode) foundCodes.push(anyCode);
      }
    }

    const hasExemptionList = Boolean(exemptedRaw && foundCodes.length > 0);
    const isPassedOrExempt =
      !isExplicitFail &&
      (Boolean(item.hasCheckIcon) ||
        hasExemptionList ||
        (examGrade !== null && examGrade >= 50) ||
        /(معفى|معفاة|ناجح|اجتياز|محتسب|معادل|نعم|pass|exempt|yes)/i.test(
          passedRaw,
        ) ||
        /(معفى|معفاة|ناجح|اجتياز|محتسب|معادل|pass|exempt)/i.test(rowText) ||
        normalizedCells.some((cell) => {
          const num = parseFloat(cell);
          return (
            !Number.isNaN(num) &&
            num >= 50 &&
            num <= 100 &&
            !foundCodes.includes(cell)
          );
        }));

    if (foundCodes.includes("15200106") && !foundCodes.includes("15200099")) {
      foundCodes.unshift("15200099");
    }

    for (const code of foundCodes) {
      let courseName = "";
      if (code === "15200099") courseName = "إنجليزي إستدراكي";
      else if (code === "15200106") courseName = "اللغة الإنجليزية (1)";
      else if (code === "15200112") courseName = "اللغة الإنجليزية (2)";
      else if (code === "13010006") courseName = "مهارات الحاسوب وتطبيقاته";
      else if (code === "15200098") courseName = "لغة عربية إستدراكية";
      else if (code === "15200102") courseName = "اللغة العربية";
      else if (code === "15200103") courseName = "مهارات اللغة العربية";
      else courseName = `مساق ${code}`;

      const resolvedExamName =
        examName ||
        (isEnglishExam
          ? "امتحان مستوى انجليزي"
          : isComputerExam
            ? "امتحان مهارات حاسوب"
            : isArabicExam
              ? "امتحان مستوى عربي"
              : "امتحان مستوى");

      const statusDesc = isPassedOrExempt
        ? code === "15200106"
          ? examGrade !== null && examGrade >= 80
            ? "معفى/ناجح (تفوق امتحان مستوى ≥ 80)"
            : "معفى/ناجح (إعفاء مستوى)"
          : "معفى/ناجح"
        : "غير معفى/راسب";

      exemptionExams.push({
        code,
        name: courseName,
        examName: resolvedExamName,
        semester: semester || undefined,
        status: statusDesc,
        grade: examGrade,
        isPassed: isPassedOrExempt,
        rawText: rowText,
      });

      if (isPassedOrExempt) {
        passedCourseCodes.add(code);
      }
    }
  }

  return { exemptionExams, passedCourseCodes };
}

/**
 * Pure domain parser for PTUK Edugate transcripts, exemption tables,
 * remedial exclusions, and GPA calculations (zero Playwright or DB dependencies).
 */
export class TranscriptParser {
  parseTranscriptTables({
    semesterTables = [],
    parsedGpa = null,
    scrapedExams = [],
    scrapedPlanCourses = [],
    parsedExemptionData = null,
  } = {}) {
    const passedCourseIds = new Set();
    const registeredCourseIds = new Set();
    const failedCourseIds = new Set();
    const courseGrades = {};
    const courseCreditsMap = new Map();
    const courseNameMap = new Map();
    const structuredSemesters = [];

    const chronologicalTables = [...semesterTables].sort(
      (a, b) =>
        parseSemesterWeight(a.semesterTitle) -
        parseSemesterWeight(b.semesterTitle),
    );

    const latestTable =
      chronologicalTables.length > 0
        ? chronologicalTables[chronologicalTables.length - 1]
        : null;

    for (const semTable of chronologicalTables) {
      const isLatestSemester = semTable === latestTable;
      const semCourses = [];
      for (const row of semTable.rows || []) {
        const code = normalizeDigitsAndText(String(row.code || ""));
        const name = normalizeDigitsAndText(String(row.name || ""));
        const credits =
          typeof row.credits === "number" && Number.isFinite(row.credits)
            ? row.credits
            : parseInt(
                normalizeDigitsAndText(String(row.credits || "3")),
                10,
              ) || 3;
        const grade =
          typeof row.grade === "number" && Number.isFinite(row.grade)
            ? row.grade
            : null;
        const statusText = normalizeDigitsAndText(String(row.statusText || ""));

        if (!code) continue;
        courseCreditsMap.set(code, credits);
        if (name) courseNameMap.set(code, name);

        const isExplicitPass =
          /(ناجح|محتسب|معادل|معفى|معفاة|اجتياز|pass|exempt|cr)/i.test(
            statusText,
          );
        const isExplicitFail =
          /(راسب|غير مجتاز|حرمان|غياب|fail|withdrawn|منسحب)/i.test(statusText);

        let isPassed = false;
        let isFailed = false;
        let isRegistered = false;

        if (grade !== null) {
          if (grade >= 50) {
            isPassed = true;
          } else {
            isFailed = true;
          }
        } else if (isExplicitPass) {
          isPassed = true;
        } else if (isExplicitFail) {
          isFailed = true;
        } else if (!isLatestSemester) {
          isPassed = true;
        } else {
          isRegistered = true;
        }

        const resolvedStatus = isPassed
          ? statusText || "ناجح"
          : isFailed
            ? statusText || "راسب"
            : "مسجل";

        semCourses.push({
          code,
          name,
          status: resolvedStatus,
          credits,
          grade,
          isPassed,
          isRegistered,
          isFailed,
        });

        if (grade !== null) {
          courseGrades[code] = grade;
        } else if (
          isPassed &&
          (courseGrades[code] === undefined ||
            (typeof courseGrades[code] === "number" &&
              courseGrades[code] >= 0 &&
              courseGrades[code] < 50))
        ) {
          courseGrades[code] = -1;
        }

        if (isPassed) {
          passedCourseIds.add(code);
          failedCourseIds.delete(code);
          registeredCourseIds.delete(code);
        } else if (isFailed) {
          failedCourseIds.add(code);
          passedCourseIds.delete(code);
          registeredCourseIds.delete(code);
        } else if (isRegistered) {
          registeredCourseIds.add(code);
        }
      }

      structuredSemesters.push({
        title: semTable.semesterTitle || "فصل دراسي",
        courses: semCourses,
      });
    }

    structuredSemesters.sort(
      (a, b) => parseSemesterWeight(b.title) - parseSemesterWeight(a.title),
    );

    const { exemptionExams: parsedExams, passedCourseCodes } =
      parsedExemptionData || parseExemptionExamRows(scrapedExams);
    const exemptionExams = [...parsedExams];

    for (const code of passedCourseCodes) {
      passedCourseIds.add(code);
      failedCourseIds.delete(code);
      registeredCourseIds.delete(code);
      const matchingExam = parsedExams.find(
        (e) => e.code === code && e.grade !== null,
      );
      if (matchingExam?.grade !== null && matchingExam?.grade !== undefined) {
        courseGrades[code] = matchingExam.grade;
      } else if (
        courseGrades[code] === undefined ||
        (typeof courseGrades[code] === "number" &&
          courseGrades[code] >= 0 &&
          courseGrades[code] < 50)
      ) {
        courseGrades[code] = -1;
      }
    }

    // Smart Remedial & Prerequisite Inference
    if (passedCourseIds.has("15200112")) {
      passedCourseIds.add("15200106");
      if (
        courseGrades["15200106"] === undefined ||
        (typeof courseGrades["15200106"] === "number" &&
          courseGrades["15200106"] >= 0 &&
          courseGrades["15200106"] < 50)
      ) {
        courseGrades["15200106"] = -1;
      }
      if (!exemptionExams.some((e) => e.code === "15200106")) {
        exemptionExams.push({
          code: "15200106",
          name: "اللغة الإنجليزية (1)",
          status: "معفى (مستنتج من اجتياز لغة إنجليزية 2)",
          examName: "امتحان مستوى انجليزي",
          grade: null,
          isPassed: true,
        });
      }
    }

    if (passedCourseIds.has("15200106") || passedCourseIds.has("15200112")) {
      passedCourseIds.add("15200099");
      if (
        courseGrades["15200099"] === undefined ||
        (typeof courseGrades["15200099"] === "number" &&
          courseGrades["15200099"] >= 0 &&
          courseGrades["15200099"] < 50)
      ) {
        courseGrades["15200099"] = -1;
      }
      if (!exemptionExams.some((e) => e.code === "15200099")) {
        exemptionExams.push({
          code: "15200099",
          name: "إنجليزي إستدراكي",
          status: "معفى (مستنتج من اجتياز لغة إنجليزية 1)",
          grade: null,
          isPassed: true,
        });
      }
    }

    if (
      passedCourseIds.has("12140101") ||
      passedCourseIds.has("12010101") ||
      passedCourseIds.has("12140111")
    ) {
      passedCourseIds.add("13010006");
      if (
        courseGrades["13010006"] === undefined ||
        (typeof courseGrades["13010006"] === "number" &&
          courseGrades["13010006"] >= 0 &&
          courseGrades["13010006"] < 50)
      ) {
        courseGrades["13010006"] = -1;
      }
      if (!exemptionExams.some((e) => e.code === "13010006")) {
        exemptionExams.push({
          code: "13010006",
          name: "مهارات الحاسوب وتطبيقاته",
          status: "معفى/ناجح",
          grade: null,
          isPassed: true,
        });
      }
    }

    if (passedCourseIds.has("15200103")) {
      passedCourseIds.add("15200098");
      if (
        courseGrades["15200098"] === undefined ||
        (typeof courseGrades["15200098"] === "number" &&
          courseGrades["15200098"] >= 0 &&
          courseGrades["15200098"] < 50)
      ) {
        courseGrades["15200098"] = -1;
      }
    }

    for (const pc of scrapedPlanCourses) {
      if (pc.credits && !courseCreditsMap.has(pc.code)) {
        courseCreditsMap.set(pc.code, Number(pc.credits) || 3);
      }
      if (pc.name && !courseNameMap.has(pc.code)) {
        courseNameMap.set(pc.code, pc.name);
      }
      if (pc.isCompleted) {
        passedCourseIds.add(pc.code);
        failedCourseIds.delete(pc.code);
        registeredCourseIds.delete(pc.code);
      } else if (pc.isRegistered && !passedCourseIds.has(pc.code)) {
        registeredCourseIds.add(pc.code);
      }
    }

    const defaultCreditsByCode = {
      13010006: 1,
      13010007: 1,
      15200104: 1,
    };

    let earnedCredits = 0;
    for (const code of passedCourseIds) {
      const name = courseNameMap.get(code);
      if (isRemedialCourseCode(code, name)) continue;
      const cr = courseCreditsMap.get(code) ?? defaultCreditsByCode[code] ?? 3;
      earnedCredits += cr;
    }

    let gpa = parsedGpa;
    if (gpa === null || Number.isNaN(gpa) || gpa <= 0) {
      let totalQualityPoints = 0;
      let totalGpaHours = 0;
      for (const [code, grade] of Object.entries(courseGrades)) {
        const name = courseNameMap.get(code);
        if (isRemedialCourseCode(code, name)) continue;
        if (
          typeof grade === "number" &&
          grade >= 0 &&
          grade <= 100 &&
          grade !== -1
        ) {
          const cr =
            courseCreditsMap.get(code) ?? defaultCreditsByCode[code] ?? 3;
          totalQualityPoints += grade * cr;
          totalGpaHours += cr;
        }
      }
      gpa =
        totalGpaHours > 0
          ? parseFloat((totalQualityPoints / totalGpaHours).toFixed(2))
          : 0.0;
    }

    return {
      passedCourseIds,
      registeredCourseIds,
      failedCourseIds,
      courseGrades,
      structuredSemesters,
      exemptionExams,
      earnedCredits,
      gpa,
    };
  }

  /**
   * Parses raw transcript HTML using Cheerio without launching Playwright.
   * @param {string} html
   */
  parseTranscriptHtml(html) {
    const $ = cheerio.load(String(html || ""));
    const fullText = normalizeDigitsAndText($.root().text());
    const gpaMatch = fullText.match(
      /(?:المعدل\s*التراكمي|المعدل\s*العام|مجموع\s*المعدل|Cumulative\s*GPA|GPA)\s*[:：]?\s*%?\s*([\d.]+)/i,
    );
    const parsedGpa = gpaMatch ? parseFloat(gpaMatch[1]) : null;

    const cleanCell = (el) => {
      const tag = (el.tagName || "").toLowerCase();
      if (tag === "th") {
        return normalizeDigitsAndText($(el).text());
      }
      const clone = $(el).clone();
      clone.find(".ui-column-title, script, style").remove();
      return normalizeDigitsAndText(clone.text());
    };

    const semesterTables = [];
    $("table").each((_, tableEl) => {
      const $table = $(tableEl);
      if ($table.parent().closest("table").length > 0) return;

      const headers = $table
        .find("th, thead td, tr.ui-state-default th, tr.ui-widget-header th")
        .map((__, th) => cleanCell(th).toLowerCase())
        .get();

      const trs = $table.find("tbody tr, tr").toArray();
      if (trs.length === 0) return;

      let semesterTitle = "";
      const caption = $table.find("caption").first();
      if (caption.length) {
        const cText = cleanCell(caption[0]);
        if (
          cText.includes("الفصل") ||
          cText.includes("الدورة") ||
          /20\d\d/.test(cText)
        ) {
          semesterTitle = cText.split("\n")[0].trim();
        }
      }

      if (!semesterTitle) {
        const headerColspan = $table
          .find("th[colspan], td[colspan], .ui-datatable-header")
          .first();
        if (headerColspan.length) {
          const hText = cleanCell(headerColspan[0]);
          if (
            hText.includes("الفصل") ||
            hText.includes("الدورة") ||
            /20\d\d/.test(hText)
          ) {
            semesterTitle = hText.split("\n")[0].trim();
          }
        }
      }

      if (!semesterTitle) {
        const fieldset = $table.closest(
          "fieldset, .ui-fieldset, .ui-panel, .card, .panel",
        );
        if (fieldset.length) {
          const legend = fieldset
            .find(
              "legend, .ui-fieldset-legend, .ui-panel-title, .card-header, h2, h3, h4",
            )
            .first();
          if (legend.length) {
            const lText = cleanCell(legend[0]);
            if (
              lText.includes("الفصل") ||
              lText.includes("الدورة") ||
              /20\d\d/.test(lText)
            ) {
              semesterTitle = lText.split("\n")[0].trim();
            }
          }
        }
      }

      if (!semesterTitle) {
        let prev = $table.prev();
        while (prev.length && !semesterTitle) {
          const text = cleanCell(prev[0]);
          if (
            text.includes("الفصل") ||
            text.includes("الدورة") ||
            /20\d\d/.test(text)
          ) {
            semesterTitle = text.split("\n")[0].trim();
            break;
          }
          prev = prev.prev();
        }
      }

      const colMap = {
        code: -1,
        name: -1,
        credits: -1,
        grade: -1,
        status: -1,
      };
      headers.forEach((h, idx) => {
        if (/(رمز|رقم|كود)\s*(المقرر|المساق|المادة)?|code/i.test(h))
          colMap.code = idx;
        else if (/(اسم|عنوان)\s*(المقرر|المساق|المادة)|name|title/i.test(h))
          colMap.name = idx;
        else if (/(ساعات|الساعات|معتمدة|س\.م|س\.ع|credits|cr|hrs)/i.test(h))
          colMap.credits = idx;
        else if (/(علامة|الدرجة|النتيجة|العلامة|grade|mark|score)/i.test(h))
          colMap.grade = idx;
        else if (/(تقدير|التقدير|حالة|الحالة|status|evaluation)/i.test(h))
          colMap.status = idx;
      });

      const rows = [];
      for (const tr of trs) {
        const tds = $(tr).find("td").toArray();
        if (tds.length < 2) continue;
        const cells = tds.map((td) => cleanCell(td));
        const fullRowText = cells.join(" ");

        if (
          (fullRowText.includes("الفصل") || fullRowText.includes("الدورة")) &&
          /20\d\d/.test(fullRowText) &&
          !fullRowText.includes("رمز") &&
          !fullRowText.includes("المقرر")
        ) {
          if (rows.length > 0) {
            semesterTables.push({
              semesterTitle:
                semesterTitle || `الفصل الدراسي ${semesterTables.length + 1}`,
              rows: [...rows],
            });
            rows.length = 0;
          }
          semesterTitle = fullRowText.split("\n")[0].trim();
          continue;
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
        if (!code) continue;

        let name = "";
        if (
          colMap.name !== -1 &&
          cells[colMap.name] &&
          !/^\d+$/.test(cells[colMap.name])
        ) {
          name = cells[colMap.name];
        } else {
          const nameCandidate = cells.find(
            (c) =>
              c !== code &&
              c.length > 3 &&
              !/^\d+(\.\d+)?$/.test(c) &&
              !/(ناجح|راسب|محتسب|معفى|معفاة|مسجل|معادل|منسحب)/i.test(c),
          );
          name = nameCandidate || `مساق ${code}`;
        }
        name = name.replace(/^اسم\s*المقرر\s*/, "").trim();

        let credits = 3;
        if (colMap.credits !== -1 && /^\d+$/.test(cells[colMap.credits])) {
          credits = parseInt(cells[colMap.credits], 10) || 3;
        } else {
          const credCandidate = cells.find(
            (c) => c !== code && /^[1-6]$/.test(c),
          );
          if (credCandidate) credits = parseInt(credCandidate, 10);
        }

        let grade = null;
        if (colMap.grade !== -1 && cells[colMap.grade]) {
          const m = cells[colMap.grade].match(/\b([3-9]\d|100)(\.\d+)?\b/);
          if (m) grade = parseFloat(m[0]);
        }
        if (grade === null) {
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
          const statusCandidate = cells.find((c) =>
            /(ناجح|راسب|محتسب|معفى|معفاة|مسجل|معادل|منسحب|غير مكتمل|حرمان|غياب|اجتياز|pass|fail|exempt|incomplete|withdrawn)/i.test(
              c,
            ),
          );
          statusText = statusCandidate || "";
        }

        rows.push({ code, name, credits, grade, statusText });
      }

      if (rows.length > 0) {
        semesterTables.push({
          semesterTitle:
            semesterTitle || `الفصل الدراسي ${semesterTables.length + 1}`,
          rows,
        });
      }
    });

    return { semesterTables, parsedGpa };
  }

  /**
   * Parses raw exemption exam HTML using Cheerio without launching Playwright.
   * @param {string} html
   */
  parseExemptionHtml(html) {
    const $ = cheerio.load(String(html || ""));
    const items = [];

    $("table, .ui-datatable").each((_, tableEl) => {
      const $table = $(tableEl);
      const headers = $table
        .find("thead th, tr:first-child th, .ui-state-default")
        .map((__, th) => normalizeDigitsAndText($(th).text()).toLowerCase())
        .get();

      let examIdx = -1;
      let semIdx = -1;
      let exemptCoursesIdx = -1;
      let passedIdx = -1;

      headers.forEach((h, idx) => {
        if (/(امتحان|الامتحان|exam)/i.test(h)) examIdx = idx;
        else if (/(فصل|الفصل|semester)/i.test(h)) semIdx = idx;
        else if (
          /(مقررات معفاة|المقررات المعفاة|المواد المعفاة|المقررات|المعفاة|exempt)/i.test(
            h,
          )
        )
          exemptCoursesIdx = idx;
        else if (/(ناجح|النتيجة|الحالة|اجتياز|pass|result)/i.test(h))
          passedIdx = idx;
      });

      $table.find("tbody tr, .ui-datatable-data tr, tr").each((__, tr) => {
        const $tr = $(tr);
        if ($tr.find("th").length > 0 && $tr.find("td").length === 0) return;
        const tds = $tr.find("td").toArray();
        if (tds.length === 0) return;

        const cells = tds.map((td) => normalizeDigitsAndText($(td).text()));
        const rowText = cells.join(" ");
        if (rowText.includes("الامتحان") && rowText.includes("المقررات"))
          return;

        const hasCheckIcon = Boolean(
          $tr.find(
            ".ui-icon-check, .ui-icon-circle-check, .fa-check, svg.lucide-check, [class*='check'], [class*='success']",
          ).length > 0 || $tr.find("input[type='checkbox']:checked").length > 0,
        );
        const hasCloseIcon = Boolean(
          $tr.find(
            ".ui-icon-close, .ui-icon-circle-close, .fa-times, .fa-close, [class*='close'], [class*='error'], [class*='danger']",
          ).length > 0,
        );

        let examName =
          examIdx !== -1 && cells[examIdx] ? cells[examIdx] : cells[0] || "";
        let semester =
          semIdx !== -1 && cells[semIdx]
            ? cells[semIdx]
            : cells[1] && /20\d\d/.test(cells[1])
              ? cells[1]
              : "";
        let exemptedCoursesRaw =
          exemptCoursesIdx !== -1 && cells[exemptCoursesIdx]
            ? cells[exemptCoursesIdx]
            : cells.find((c) => /\b\d{6,8}\b/.test(c)) || "";
        const passedRaw =
          passedIdx !== -1 && cells[passedIdx] ? cells[passedIdx] : "";

        items.push({
          cells,
          text: rowText,
          examName,
          semester,
          exemptedCoursesRaw,
          passedRaw,
          hasCheckIcon,
          hasCloseIcon,
        });
      });
    });

    return parseExemptionExamRows(items);
  }
}
