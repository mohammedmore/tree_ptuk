import {
  normalizeDigitsAndText,
  extractStudentCohortYear,
} from "./TranscriptParser.js";

/**
 * Browser-context DOM extractor for Edugate landing metadata.
 * Executed inside `page.evaluate(...)`.
 */
export function domExtractLandingMetadata() {
  function cleanText(t) {
    if (!t) return "";
    return t
      .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .trim();
  }
  const data = {};

  const topbarEl = document.querySelector(
    ".layout-topbar .topbar-username, .user-name, .profile-name, #profile-menu, .layout-topbar-profile, .topbar-profile, .profile-name span, .user-display-name",
  );
  if (topbarEl) {
    const val = cleanText(topbarEl.textContent || "");
    if (
      val &&
      !val.includes("رقم") &&
      !val.includes("الكلية") &&
      val.length >= 3
    ) {
      data.studentName = val;
    }
  }

  const els = Array.from(
    document.querySelectorAll("td, th, span, label, div, p, strong, b"),
  );
  for (let i = 0; i < els.length; i++) {
    const txt = cleanText(els[i].innerText || els[i].textContent || "");
    if (/^(الرقم الجامعي|رقم الطالب|Student ID)[:：]?$/i.test(txt)) {
      const next = els[i].nextElementSibling || els[i + 1];
      if (next)
        data.studentId = cleanText(next.innerText || next.textContent || "");
    }
    if (
      !data.studentName &&
      /^(اسم الطالب|الاسم|الطالب|Student Name)[:：]?$/i.test(txt)
    ) {
      for (let j = 1; j <= 3 && i + j < els.length; j++) {
        const val = cleanText(
          els[i + j].innerText || els[i + j].textContent || "",
        );
        if (
          val &&
          val.length >= 3 &&
          !val.includes("رقم") &&
          !val.includes("الكلية") &&
          !val.includes("التخصص") &&
          !/^\d+$/.test(val)
        ) {
          data.studentName = val;
          break;
        }
      }
    }
    if (
      /^(التخصص|البرنامج|Major|البرنامج الأكاديمي|التخصص الرئيسي)[:：]?$/i.test(
        txt,
      )
    ) {
      const next = els[i].nextElementSibling || els[i + 1];
      if (next)
        data.majorName = cleanText(next.innerText || next.textContent || "");
    }
    if (/^(الكلية|Faculty|College)[:：]?$/i.test(txt)) {
      const next = els[i].nextElementSibling || els[i + 1];
      if (next)
        data.college = cleanText(next.innerText || next.textContent || "");
    }
    if (
      /^(المرشد الأكاديمي|المرشد الاكاديمي|المرشد|Advisor)[:：]?$/i.test(txt)
    ) {
      const next = els[i].nextElementSibling || els[i + 1];
      if (next)
        data.advisor = cleanText(next.innerText || next.textContent || "");
    }
    if (/^(الرصيد|الرصيد المالي|Balance)[:：]?$/i.test(txt)) {
      const next = els[i].nextElementSibling || els[i + 1];
      if (next)
        data.balance = cleanText(next.innerText || next.textContent || "");
    }
    if (/^(الحالة|الوضع الأكاديمي|Status)[:：]?$/i.test(txt)) {
      const next = els[i].nextElementSibling || els[i + 1];
      if (next)
        data.academicStatus = cleanText(
          next.innerText || next.textContent || "",
        );
    }
    if (/^(الدرجة|الدرجة العلمية|Degree)[:：]?$/i.test(txt)) {
      const next = els[i].nextElementSibling || els[i + 1];
      if (next)
        data.degree = cleanText(next.innerText || next.textContent || "");
    }
  }
  return data;
}

export function cleanStudentName(str) {
  if (!str) return "";
  let s = String(str).replace(/[:：]/g, " ").trim();
  s = s.replace(/^(اسم الطالب|الطالب|الاسم|Student Name)\s*/i, "").trim();
  s = s
    .split(/(?:رقم الطالب|الرقم الجامعي|الكلية|التخصص|Student ID|\d{7,10})/i)[0]
    .trim();
  if (
    s.includes("رقم") ||
    s.includes("الكلية") ||
    s.includes("التخصص") ||
    /^\d+$/.test(s) ||
    s.length < 3
  ) {
    return "";
  }
  return s;
}

export function parseLandingTextMetadata(
  domMetadata,
  landingRaw,
  normId,
  cohortYear,
) {
  const landingText = normalizeDigitsAndText(landingRaw);

  const studentIdMatch = landingText.match(
    /(?:رقم الطالب|الرقم الجامعي|Student ID)\s*[:：\n\r\t]*(\d{7,10})/i,
  );
  const actualStudentId =
    domMetadata.studentId || (studentIdMatch ? studentIdMatch[1] : normId);
  const resolvedCohort = extractStudentCohortYear(
    actualStudentId || normId || cohortYear,
  );

  let studentName = cleanStudentName(domMetadata.studentName);
  if (!studentName) {
    const studentNameMatch = landingText.match(
      /(?:اسم الطالب|الاسم|الطالب|Student Name)\s*[:：\s]*([^\n\r\t:]{3,60}?)(?=\s*(?:رقم الطالب|الرقم الجامعي|الكلية|التخصص|Student ID|رقم|\d{7,10}|$))/i,
    );
    if (studentNameMatch) {
      studentName = cleanStudentName(studentNameMatch[1]);
    }
  }
  if (!studentName) {
    const greetingMatch = landingText.match(
      /(?:مرحباً|مرحبا|أهلاً|اهلا)\s*(?:بك)?\s*([^\n\r\t:،,]{3,50})/i,
    );
    if (greetingMatch) {
      studentName = cleanStudentName(greetingMatch[1]);
    }
  }

  const currentSemesterMatch = landingText.match(
    /(?:الفصل الدراسي|الفصل الحالي|Semester)\s*[:：\n\r\t]*([^\n\r\t]{3,50})/i,
  );
  const now = new Date();
  const calYear = now.getFullYear();
  const month = now.getMonth() + 1;
  const defaultTermName =
    month >= 2 && month <= 5
      ? "الفصل الثاني"
      : month >= 6 && month <= 8
        ? "الفصل الصيفي"
        : "الفصل الأول";
  const defaultAcadYear =
    month >= 8 ? `${calYear}/${calYear + 1}` : `${calYear - 1}/${calYear}`;
  const dynamicFallbackSemester = `${defaultTermName} ${defaultAcadYear}`;
  const currentSemester = currentSemesterMatch
    ? currentSemesterMatch[1].trim()
    : dynamicFallbackSemester;

  const collegeMatch = landingText.match(
    /(?:الكلية|Faculty|College)\s*[:：\n\r\t]*([^\n\r\t]{3,60})/i,
  );
  const college =
    domMetadata.college || (collegeMatch ? collegeMatch[1].trim() : "");

  const majorMatch = landingText.match(
    /(?:التخصص|البرنامج|البرنامج الأكاديمي|Major)\s*[:：\n\r\t]*([^\n\r\t]{3,60})/i,
  );
  const majorName =
    domMetadata.majorName || (majorMatch ? majorMatch[1].trim() : "");

  const statusMatch = landingText.match(
    /(?:الحالة|الوضع الأكاديمي|Status)\s*[:：\n\r\t]*([^\n\r\t]{2,30})/i,
  );
  const academicStatus =
    domMetadata.academicStatus ||
    (statusMatch ? statusMatch[1].trim() : "منتظم");

  const advisorMatch = landingText.match(
    /(?:المرشد الأكاديمي|المرشد الاكاديمي|المرشد|Advisor)\s*[:：\n\r\t]*([^\n\r\t]{2,50})/i,
  );
  const academicAdvisor =
    domMetadata.advisor || (advisorMatch ? advisorMatch[1].trim() : "");

  const balanceMatch = landingText.match(
    /(?:الرصيد|الرصيد المالي|Balance)\s*[:：\n\r\t]*([^\n\r\t]{1,30})/i,
  );
  const financialBalance =
    domMetadata.balance || (balanceMatch ? balanceMatch[1].trim() : "");

  const warningMatch = landingText.match(
    /(?:حالة الإنذار|حالة الانذار|الإنذار الأكاديمي|الانذار الأكاديمي|Warning)\s*[:：\n\r\t]*([^\n\r\t]{2,30})/i,
  );
  const academicWarning = warningMatch ? warningMatch[1].trim() : "لا يوجد";

  const degreeMatch = landingText.match(
    /(?:الدرجة العلمية|الدرجة|Degree)\s*[:：\n\r\t]*([^\n\r\t]{3,30})/i,
  );
  const scrapedDegree =
    domMetadata.degree || (degreeMatch ? degreeMatch[1].trim() : "");

  return {
    actualStudentId,
    resolvedCohort,
    studentName,
    currentSemester,
    college,
    majorName,
    academicStatus,
    academicAdvisor,
    financialBalance,
    academicWarning,
    scrapedDegree,
  };
}

/**
 * Browser-context DOM extractor for Edugate semester transcript tables.
 */
export function domExtractSemesterTables() {
  function norm(str) {
    if (!str) return "";
    return str
      .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .trim();
  }

  function cleanCell(el) {
    if (!el) return "";
    const tag = (el.tagName || "").toLowerCase();
    if (tag === "th") {
      return norm(el.textContent || el.innerText || "").trim();
    }
    const clone = el.cloneNode(true);
    clone
      .querySelectorAll(".ui-column-title, script, style")
      .forEach((c) => c.remove());
    return norm(clone.textContent || clone.innerText || "").trim();
  }

  const results = [];
  const tables = Array.from(document.querySelectorAll("table")).filter(
    (t) => !t.parentElement?.closest("table"),
  );

  for (const table of tables) {
    const headerCells = Array.from(
      table.querySelectorAll(
        "th, thead td, tr.ui-state-default th, tr.ui-widget-header th, tr:first-child th",
      ),
    );
    const headers = headerCells.map((th) => cleanCell(th).toLowerCase());

    const trs = Array.from(table.querySelectorAll("tbody tr, tr"));
    if (trs.length === 0) continue;

    let semesterTitle = "";

    const caption = table.querySelector("caption");
    if (caption) {
      const cText = cleanCell(caption);
      if (
        cText.includes("الفصل") ||
        cText.includes("الدورة") ||
        /20\d\d/.test(cText)
      ) {
        semesterTitle = cText.split("\n")[0].trim();
      }
    }

    if (!semesterTitle) {
      const headerColspan = table.querySelector(
        "th[colspan], td[colspan], .ui-datatable-header",
      );
      if (headerColspan) {
        const hText = cleanCell(headerColspan);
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
      const fieldset = table.closest(
        "fieldset, .ui-fieldset, .ui-panel, .card, .panel",
      );
      if (fieldset) {
        const legend = fieldset.querySelector(
          "legend, .ui-fieldset-legend, .ui-panel-title, .card-header, h2, h3, h4",
        );
        if (legend) {
          const lText = cleanCell(legend);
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
      let prev = table.previousElementSibling;
      while (prev && !semesterTitle) {
        const text = cleanCell(prev);
        if (
          text.includes("الفصل") ||
          text.includes("الدورة") ||
          /20\d\d/.test(text)
        ) {
          semesterTitle = text.split("\n")[0].trim();
          break;
        }
        prev = prev.previousElementSibling;
      }
    }

    if (!semesterTitle && table.parentElement) {
      let parentPrev = table.parentElement.previousElementSibling;
      while (parentPrev && !semesterTitle) {
        const text = cleanCell(parentPrev);
        if (
          text.includes("الفصل") ||
          text.includes("الدورة") ||
          /20\d\d/.test(text)
        ) {
          semesterTitle = text.split("\n")[0].trim();
          break;
        }
        parentPrev = parentPrev.previousElementSibling;
      }
    }

    const colMap = {
      code: -1,
      name: -1,
      credits: -1,
      grade: -1,
      status: -1,
      regStatus: -1,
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
      else if (/(تقدير|التقدير|status|evaluation)/i.test(h))
        colMap.status = idx;
      else if (/(حالة|الحالة)/i.test(h)) colMap.regStatus = idx;
    });

    const rows = [];
    for (const tr of trs) {
      const tds = Array.from(tr.querySelectorAll("td"));
      if (tds.length < 2) continue;
      const cells = tds.map(cleanCell);
      const fullRowText = cells.join(" ");

      if (
        (fullRowText.includes("الفصل") || fullRowText.includes("الدورة")) &&
        /20\d\d/.test(fullRowText) &&
        !fullRowText.includes("رمز") &&
        !fullRowText.includes("المقرر")
      ) {
        if (rows.length > 0) {
          results.push({
            semesterTitle:
              semesterTitle || `الفصل الدراسي ${results.length + 1}`,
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
      statusText = statusText
        .replace(/^الحالة\s*/, "")
        .replace(/^التقدير\s*/, "")
        .trim();

      rows.push({
        code,
        name,
        credits,
        grade,
        statusText,
      });
    }

    if (rows.length > 0) {
      results.push({
        semesterTitle: semesterTitle || `الفصل الدراسي ${results.length + 1}`,
        rows,
      });
    }
  }
  return results;
}

/**
 * Browser-context DOM extractor for Edugate exemption exams table.
 */
export function domExtractExemptionExams() {
  function norm(s) {
    if (!s) return "";
    return s
      .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .trim();
  }

  const items = [];
  const tables = Array.from(document.querySelectorAll("table, .ui-datatable"));

  for (const table of tables) {
    const headerThs = Array.from(
      table.querySelectorAll("thead th, tr:first-child th, .ui-state-default"),
    );
    const headers = headerThs.map((th) =>
      norm(th.textContent || th.innerText).toLowerCase(),
    );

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

    const rows = Array.from(
      table.querySelectorAll("tbody tr, .ui-datatable-data tr, tr"),
    );

    for (const tr of rows) {
      if (tr.querySelector("th") && !tr.querySelector("td")) continue;

      const tds = Array.from(tr.querySelectorAll("td"));
      if (tds.length === 0) continue;

      const cells = tds.map((td) => norm(td.textContent || td.innerText));
      const rowText = cells.join(" ");

      if (rowText.includes("الامتحان") && rowText.includes("المقررات"))
        continue;

      const hasCheckIcon = Boolean(
        tr.querySelector(
          ".ui-icon-check, .ui-icon-circle-check, .fa-check, svg.lucide-check, [class*='check'], [class*='success']",
        ) || tr.querySelector("input[type='checkbox']:checked"),
      );

      const hasCloseIcon = Boolean(
        tr.querySelector(
          ".ui-icon-close, .ui-icon-circle-close, .fa-times, .fa-close, [class*='close'], [class*='error'], [class*='danger']",
        ),
      );

      let examName = examIdx !== -1 && cells[examIdx] ? cells[examIdx] : "";
      let semester = semIdx !== -1 && cells[semIdx] ? cells[semIdx] : "";
      let exemptedCoursesRaw =
        exemptCoursesIdx !== -1 && cells[exemptCoursesIdx]
          ? cells[exemptCoursesIdx]
          : "";
      const passedRaw =
        passedIdx !== -1 && cells[passedIdx] ? cells[passedIdx] : "";

      if (exemptCoursesIdx === -1) {
        const codeCell = cells.find((c) => /\b\d{6,8}\b/.test(c));
        if (codeCell) exemptedCoursesRaw = codeCell;
      }
      if (!examName && cells.length > 0) {
        examName = cells[0];
      }
      if (!semester && cells.length > 1 && /20\d\d/.test(cells[1])) {
        semester = cells[1];
      }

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
    }
  }

  if (items.length === 0) {
    const genericRows = Array.from(
      document.querySelectorAll(
        "table tbody tr, table tr, .ui-datatable-data tr",
      ),
    );
    for (const tr of genericRows) {
      const cells = Array.from(tr.querySelectorAll("td, th")).map((td) =>
        norm(td.textContent || td.innerText),
      );
      if (cells.length >= 2) {
        items.push({
          cells,
          text: cells.join(" "),
          examName: cells[0] || "",
          exemptedCoursesRaw: cells.find((c) => /\b\d{6,8}\b/.test(c)) || "",
          hasCheckIcon: Boolean(tr.querySelector(".ui-icon-check, .fa-check")),
          hasCloseIcon: Boolean(tr.querySelector(".ui-icon-close, .fa-times")),
        });
      }
    }
  }

  return items;
}

/**
 * Browser-context DOM extractor for Edugate study plan page.
 */
export function domExtractMajorPlanData() {
  function norm(s) {
    if (!s) return "";
    return s
      .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .trim();
  }

  function cleanCell(el) {
    if (!el) return "";
    const tag = (el.tagName || "").toLowerCase();
    if (tag === "th") {
      return norm(el.textContent || el.innerText || "").trim();
    }
    const clone = el.cloneNode(true);
    clone
      .querySelectorAll(".ui-column-title, script, style")
      .forEach((c) => c.remove());
    return norm(clone.textContent || clone.innerText || "").trim();
  }

  function isRemedial(code, name) {
    const c = String(code || "").trim();
    if (c === "15200099" || c === "15200098") return true;
    return typeof name === "string" && name.includes("استدراكي");
  }

  const results = [];
  const seenCodes = new Set();
  let currentCategory = "متطلب تخصص إجباري";
  let currentSemester = "";

  const tables = Array.from(
    document.querySelectorAll(
      "table, .ui-treetable-table, .ui-datatable-table, .ui-treetable, .ui-datatable",
    ),
  ).filter(
    (t) =>
      !t.parentElement?.closest(
        "table, .ui-treetable-table, .ui-datatable-table",
      ),
  );

  for (const table of tables) {
    const parentContainer = table.closest(
      "fieldset, .ui-fieldset, .ui-panel, .ui-accordion-content, .card, div",
    );
    const containerHeader = parentContainer
      ? norm(
          parentContainer.querySelector(
            "legend, .ui-panel-title, .ui-accordion-header, h2, h3, h4",
          )?.textContent || "",
        )
      : "";
    const headerContext = `${containerHeader} ${norm(table.querySelector("caption, th[colspan]")?.textContent || "")}`;

    if (headerContext.includes("متطلب جامعة")) {
      currentCategory = headerContext.includes("إجباري")
        ? "متطلب جامعة إجباري"
        : "متطلب جامعة اختياري";
    } else if (headerContext.includes("متطلب كلية")) {
      currentCategory = "متطلب كلية إجباري";
    } else if (headerContext.includes("متطلب تخصص")) {
      currentCategory = headerContext.includes("إجباري")
        ? "متطلب تخصص إجباري"
        : "متطلب تخصص اختياري";
    } else if (headerContext.includes("استدراكي")) {
      currentCategory = "متطلب استدراكي إجباري";
    }

    if (headerContext.includes("السنة") || headerContext.includes("الفصل")) {
      currentSemester = headerContext.split("\n")[0].trim();
    }

    const headerCells = Array.from(
      table.querySelectorAll(
        "th, thead td, tr.ui-state-default th, tr.ui-widget-header th, tr:first-child th",
      ),
    );
    const headers = headerCells.map((th) => cleanCell(th).toLowerCase());
    const colMap = {
      code: -1,
      name: -1,
      credits: -1,
      prereq: -1,
      status: -1,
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
      else if (/(سابق|المتطلب\s*السابق|متطلب|prereq)/i.test(h))
        colMap.prereq = idx;
      else if (/(حالة|الوضع|الحالة|status)/i.test(h)) colMap.status = idx;
    });

    const tableText = norm(table.textContent || "");
    const hasCourseColumnHeaders =
      colMap.code !== -1 ||
      colMap.name !== -1 ||
      colMap.credits !== -1 ||
      colMap.prereq !== -1;
    const isStudentMetadataTable =
      !hasCourseColumnHeaders &&
      (table.classList?.contains("ui-panelgrid") ||
        table.closest(".ui-panelgrid") === table) &&
      /(اسم\s*الطالب|رقم\s*الطالب|الرقم\s*الجامعي)/i.test(tableText);
    if (isStudentMetadataTable) {
      continue;
    }

    const rows = Array.from(table.querySelectorAll("tbody tr, tr"));
    for (const row of rows) {
      const cells = Array.from(row.querySelectorAll("td, th")).map(cleanCell);
      if (cells.length < 2) continue;
      const fullRowText = cells.join(" ");

      const hasCode = cells.some((c) => /\b\d{6,8}\b/.test(c));
      if (!hasCode) {
        if (fullRowText.includes("متطلب جامعة")) {
          currentCategory = fullRowText.includes("إجباري")
            ? "متطلب جامعة إجباري"
            : "متطلب جامعة اختياري";
        } else if (fullRowText.includes("متطلب كلية")) {
          currentCategory = "متطلب كلية إجباري";
        } else if (fullRowText.includes("متطلب تخصص")) {
          currentCategory = fullRowText.includes("إجباري")
            ? "متطلب تخصص إجباري"
            : "متطلب تخصص اختياري";
        } else if (fullRowText.includes("استدراكي")) {
          currentCategory = "متطلب استدراكي إجباري";
        }
        if (fullRowText.includes("السنة") || fullRowText.includes("الفصل")) {
          currentSemester = fullRowText.split("\n")[0].trim();
        }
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
      if (!code || seenCodes.has(code)) continue;
      seenCodes.add(code);

      let name = "";
      if (
        colMap.name !== -1 &&
        cells[colMap.name] &&
        !/^\d+$/.test(cells[colMap.name])
      ) {
        name = cells[colMap.name];
      } else {
        const nameCandidate =
          cells.find(
            (c) =>
              c !== code &&
              c.length > 3 &&
              !/^\d+(\.\d+)?$/.test(c) &&
              !/(ناجح|راسب|محتسب|معفى|معفاة|مسجل|معادل|منسحب|متطلب|إجباري|اختياري)/i.test(
                c,
              ),
          ) ||
          cells.find(
            (c) =>
              c !== code &&
              c.length > 3 &&
              !/^\d+(\.\d+)?$/.test(c) &&
              !/^(ناجح|راسب|محتسب|معفى|معفاة|مسجل|معادل|منسحب|متطلب\s*(جامعة|كلية|تخصص|استدراكي)(\s*(إجباري|اختياري))?|اسم\s*الطالب|رقم\s*الطالب|الرقم\s*الجامعي)$/i.test(
                c,
              ),
          );
        name = nameCandidate || "";
      }
      name = name.replace(/^اسم\s*المقرر\s*/, "").trim();
      if (!name) {
        seenCodes.delete(code);
        continue;
      }

      let credits = 3;
      if (colMap.credits !== -1 && /^\d+$/.test(cells[colMap.credits])) {
        credits = parseInt(cells[colMap.credits], 10) || 3;
      } else {
        const credCandidate = cells.find(
          (c) => c !== code && /^[1-6]$/.test(c),
        );
        credits = credCandidate ? parseInt(credCandidate, 10) : 3;
      }

      let prerequisites = [];
      if (colMap.prereq !== -1 && cells[colMap.prereq]) {
        prerequisites = (
          cells[colMap.prereq].match(/\b\d{6,8}\b/g) || []
        ).filter((c) => c !== code);
      }
      if (prerequisites.length === 0) {
        for (let i = 0; i < cells.length; i++) {
          if (i === colMap.code || i === colMap.name || i === colMap.credits)
            continue;
          const found = (cells[i].match(/\b\d{6,8}\b/g) || []).filter(
            (c) => c !== code,
          );
          if (found.length > 0) {
            prerequisites.push(...found);
          }
        }
      }
      prerequisites = Array.from(new Set(prerequisites));

      let rowCategory = currentCategory;
      if (fullRowText.includes("متطلب جامعة")) {
        rowCategory = fullRowText.includes("إجباري")
          ? "متطلب جامعة إجباري"
          : "متطلب جامعة اختياري";
      } else if (fullRowText.includes("متطلب كلية")) {
        rowCategory = "متطلب كلية إجباري";
      } else if (fullRowText.includes("متطلب تخصص")) {
        rowCategory = fullRowText.includes("إجباري")
          ? "متطلب تخصص إجباري"
          : "متطلب تخصص اختياري";
      } else if (fullRowText.includes("استدراكي") || isRemedial(code, name)) {
        rowCategory = "متطلب استدراكي إجباري";
      }

      const isCompleted =
        fullRowText.includes("منجز") ||
        fullRowText.includes("معفى") ||
        fullRowText.includes("معفاة") ||
        fullRowText.includes("ناجح") ||
        fullRowText.includes("محتسب") ||
        fullRowText.includes("معادل");

      const isRegistered =
        !isCompleted &&
        (fullRowText.includes("مسجل") || fullRowText.includes("قيد الدراسة"));

      results.push({
        id: code,
        code,
        name,
        credits,
        category: rowCategory,
        prerequisites,
        coPrerequisites: [],
        semester: currentSemester,
        recommendedSemester: currentSemester,
        isCompleted,
        isRegistered,
      });
    }
  }

  const scrapedCategoryRequirements = {};
  let scrapedTotalCredits = 0;

  document
    .querySelectorAll("table, .ui-datatable, .ui-panelgrid")
    .forEach((tbl) => {
      const rows = Array.from(tbl.querySelectorAll("tr"));
      rows.forEach((r) => {
        const text = norm(r.textContent || "");
        const cells = Array.from(r.querySelectorAll("td, th")).map((c) =>
          norm(c.textContent || "").trim(),
        );
        if (cells.length >= 2) {
          let matchedCat = "";
          if (
            text.includes("متطلب جامعة") ||
            text.includes("متطلبات جامعة") ||
            text.includes("متطلبات الجامعة")
          ) {
            matchedCat =
              text.includes("إجباري") || text.includes("إجبارية")
                ? "متطلب جامعة إجباري"
                : "متطلب جامعة اختياري";
          } else if (
            text.includes("متطلب كلية") ||
            text.includes("متطلبات كلية") ||
            text.includes("متطلبات الكلية")
          ) {
            matchedCat =
              text.includes("اختياري") || text.includes("اختيارية")
                ? "متطلب كلية اختياري"
                : "متطلب كلية إجباري";
          } else if (
            text.includes("متطلب تخصص") ||
            text.includes("متطلبات تخصص") ||
            text.includes("متطلبات التخصص")
          ) {
            matchedCat =
              text.includes("اختياري") || text.includes("اختيارية")
                ? "متطلب تخصص اختياري"
                : "متطلب تخصص إجباري";
          } else if (text.includes("استدراكي") || text.includes("استدراكية")) {
            matchedCat = "متطلب استدراكي إجباري";
          }

          if (matchedCat) {
            for (let i = 1; i < cells.length; i++) {
              const num = parseInt(cells[i], 10);
              if (!isNaN(num) && num >= 1 && num <= 140) {
                scrapedCategoryRequirements[matchedCat] = num;
                break;
              }
            }
          }

          if (
            text.includes("المجموع") ||
            text.includes("الإجمالي") ||
            text.includes("إجمالي الساعات") ||
            text.includes("مجموع الساعات")
          ) {
            for (let i = 1; i < cells.length; i++) {
              const num = parseInt(cells[i], 10);
              if (!isNaN(num) && num >= 60 && num <= 260) {
                scrapedTotalCredits = num;
                break;
              }
            }
          }
        }
      });
    });

  document
    .querySelectorAll("fieldset, .ui-fieldset, .ui-panel, .ui-accordion, div")
    .forEach((container) => {
      const headerEl = container.querySelector(
        "legend, .ui-fieldset-legend, .ui-panel-title, .ui-accordion-header, h2, h3, h4, caption",
      );
      if (!headerEl) return;
      const headerText = norm(headerEl.textContent || "").trim();
      if (!headerText) return;

      let matchedCat = "";
      if (
        headerText.includes("متطلب جامعة") ||
        headerText.includes("متطلبات جامعة") ||
        headerText.includes("متطلبات الجامعة")
      ) {
        matchedCat =
          headerText.includes("إجباري") || headerText.includes("إجبارية")
            ? "متطلب جامعة إجباري"
            : "متطلب جامعة اختياري";
      } else if (
        headerText.includes("متطلب كلية") ||
        headerText.includes("متطلبات كلية") ||
        headerText.includes("متطلبات الكلية")
      ) {
        matchedCat =
          headerText.includes("اختياري") || headerText.includes("اختيارية")
            ? "متطلب كلية اختياري"
            : "متطلب كلية إجباري";
      } else if (
        headerText.includes("متطلب تخصص") ||
        headerText.includes("متطلبات تخصص") ||
        headerText.includes("متطلبات التخصص")
      ) {
        matchedCat =
          headerText.includes("اختياري") || headerText.includes("اختيارية")
            ? "متطلب تخصص اختياري"
            : "متطلب تخصص إجباري";
      } else if (
        headerText.includes("استدراكي") ||
        headerText.includes("استدراكية")
      ) {
        matchedCat = "متطلب استدراكي إجباري";
      }

      if (matchedCat && !scrapedCategoryRequirements[matchedCat]) {
        const m =
          headerText.match(
            /(?:ساعات|ساعة|المعتمدة|المطلوبة|س\.م|عدد\s*الساعات)\s*[:：([\s]*(\d{1,3})/i,
          ) ||
          headerText.match(/\((\d{1,3})\s*(?:ساعة|ساعات|س\.م)?\)/) ||
          headerText.match(/\b(\d{1,3})\s*(?:ساعة|ساعات|س\.م)\b/);
        if (m) {
          const num = parseInt(m[1], 10);
          if (num >= 1 && num <= 140) {
            scrapedCategoryRequirements[matchedCat] = num;
          }
        }
      }
    });

  return {
    courses: results,
    categoryRequirements: scrapedCategoryRequirements,
    totalDegreeCredits: scrapedTotalCredits,
  };
}

export function domExtractTransactions() {
  function norm(s) {
    if (!s) return "";
    return s
      .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .trim();
  }
  const rows = Array.from(
    document.querySelectorAll("table tbody tr, table tr"),
  );
  return rows
    .map((r) => {
      const cells = Array.from(r.querySelectorAll("td")).map((c) =>
        norm(c.textContent || c.innerText),
      );
      if (cells.length >= 3 && cells[0]) {
        return {
          type: cells[0],
          semester: cells[1] || "",
          date: cells[2] || "",
          status: cells[3] || "معتمد",
          notes: cells[4] || "",
        };
      }
      return null;
    })
    .filter(Boolean);
}

export function domExtractFinancialPayments() {
  function norm(s) {
    if (!s) return "";
    return s
      .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .trim();
  }
  const rows = Array.from(
    document.querySelectorAll("table tbody tr, table tr"),
  );
  return rows
    .map((r) => {
      const cells = Array.from(r.querySelectorAll("td")).map((c) =>
        norm(c.textContent || c.innerText),
      );
      if (cells.length >= 4 && cells[0]) {
        return {
          receiptNo: cells[0],
          date: cells[1],
          amount: parseFloat(cells[2]) || 0,
          description: cells[3],
        };
      }
      return null;
    })
    .filter(Boolean);
}
