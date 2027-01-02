/**
 * PTUK Edugate Sync — In-Page Authenticated DOM Extractor
 * Runs inside the student's already-authenticated edugate.ptuk.edu.ps tab.
 * Never handles or reads passwords; only reads academic metadata, transcript tables,
 * exemption exams, major study plan tables, and optional transactions/financial summary.
 */
(async () => {
  const TRANSCRIPT_URLS = [
    "/faces/ui/pages/student/transcript/index.xhtml",
    "/faces/ui/pages/stu/transcript.xhtml",
    "/faces/ui/pages/student/marks/index.xhtml",
    "/faces/ui/pages/student/academicRecord/index.xhtml",
  ];

  const MAJOR_PLAN_URLS = [
    "/faces/ui/pages/student/majorPlan/index.xhtml",
    "/faces/ui/pages/student/plan/index.xhtml",
    "/faces/ui/pages/student/studyPlan/index.xhtml",
    "/faces/ui/pages/student/studentPlan/index.xhtml",
    "/faces/ui/pages/student/planTree/index.xhtml",
    "/faces/ui/pages/stu/plan.xhtml",
  ];

  const EXEMPTION_URLS = [
    "/faces/ui/pages/student/exemptionExams/index.xhtml",
    "/faces/ui/pages/stu/exemptionExams.xhtml",
  ];

  const TRANSACTIONS_URLS = [
    "/faces/ui/pages/student/academicTransactions/index.xhtml",
    "/faces/ui/pages/stu/academicTransactions.xhtml",
  ];

  const FINANCIAL_URLS = [
    "/faces/ui/pages/student/financialRecord/index.xhtml",
    "/faces/ui/pages/stu/financialRecord.xhtml",
  ];

  const norm = (str) =>
    String(str || "")
      .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .replace(/\s+/g, " ")
      .trim();

  const cleanCell = (el) => {
    if (!el) return "";
    const clone = el.cloneNode(true);
    clone
      .querySelectorAll(".ui-column-title")
      .forEach((node) => node.remove());
    return norm(clone.innerText || clone.textContent || "");
  };

  // Verify the student is actually logged in on Edugate
  const hasVisiblePassword = Array.from(
    document.querySelectorAll('input[type="password"]'),
  ).some((el) => {
    const style = window.getComputedStyle(el);
    return (
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      el.offsetParent !== null
    );
  });

  if (window.location.href.includes("login.xhtml") || hasVisiblePassword) {
    return {
      error:
        "أنت ما زلت على صفحة تسجيل الدخول في Edugate. سجّل دخولك أولاً ثم اضغط «مزامنة».",
    };
  }

  function discoverMenuLinks(keywords, hrefFragments) {
    const found = [];
    const seen = new Set();
    for (const a of Array.from(document.querySelectorAll("a[href]"))) {
      const href = a.getAttribute("href") || "";
      if (
        !href ||
        href === "#" ||
        href.startsWith("javascript:") ||
        href.includes("login.xhtml") ||
        href.includes("logout")
      ) {
        continue;
      }
      const txt = norm(a.innerText || a.textContent || "");
      const matchesText = keywords.some((kw) => txt.includes(kw));
      const matchesHref = hrefFragments.some((frag) =>
        href.toLowerCase().includes(frag.toLowerCase()),
      );
      if (matchesText || matchesHref) {
        try {
          const abs = new URL(href, window.location.origin);
          if (abs.origin === window.location.origin && !seen.has(abs.pathname)) {
            seen.add(abs.pathname);
            found.push(abs.pathname + abs.search);
          }
        } catch {}
      }
    }
    return found;
  }

  function extractLandingMetadataFromDoc(doc) {
    const meta = {};
    const topUser = doc.querySelector(
      ".topbar-username, .user-name, .profile-name, .layout-topbar .username",
    );
    if (topUser) meta.topbarName = norm(topUser.textContent);

    const rows = Array.from(
      doc.querySelectorAll("tr, .ui-panelgrid-cell, .ui-g > div"),
    );
    for (const row of rows) {
      const cells = Array.from(row.querySelectorAll("td, th"))
        .map(cleanCell)
        .filter(Boolean);
      if (cells.length >= 2) {
        for (let i = 0; i < cells.length - 1; i++) {
          const label = cells[i];
          const val = cells[i + 1];
          if (!val || val.length > 80) continue;
          if (/^(اسم الطالب|الاسم|الطالب|Student Name)$/i.test(label))
            meta.studentName = val;
          else if (/^(الرقم الجامعي|رقم الطالب|Student ID)$/i.test(label))
            meta.studentId = val;
          else if (
            /^(التخصص|البرنامج|البرنامج الأكاديمي|Major)$/i.test(label)
          )
            meta.majorName = val;
          else if (/^(الكلية|Faculty|College)$/i.test(label))
            meta.college = val;
          else if (/^(الدرجة|الدرجة العلمية|Degree)$/i.test(label))
            meta.degree = val;
          else if (/^(الحالة الأكاديمية|وضع الطالب|Status)$/i.test(label))
            meta.academicStatus = val;
          else if (/^(المرشد الأكاديمي|المرشد|Advisor)$/i.test(label))
            meta.academicAdvisor = val;
          else if (/^(الفصل الحالي|الفصل الدراسي)$/i.test(label))
            meta.currentSemester = val;
          else if (/^(الرصيد|الرصيد المالي|Balance)$/i.test(label))
            meta.financialBalance = val;
          else if (/^(الإنذار|حالة الإنذار|الانذار)$/i.test(label))
            meta.academicWarning = val;
        }
      }
    }
    return meta;
  }

  function extractSemesterTablesFromDoc(doc) {
    const tables = Array.from(doc.querySelectorAll("table, .ui-datatable"));
    const results = [];

    for (const table of tables) {
      const trs = Array.from(table.querySelectorAll("tbody tr, tr"));
      if (trs.length < 1) continue;

      const headerRow =
        table.querySelector("thead tr") || table.querySelector("tr");
      const headers = headerRow
        ? Array.from(headerRow.querySelectorAll("th, td")).map(cleanCell)
        : [];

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

      let semesterTitle = "";
      let prev = table.previousElementSibling;
      let hop = 0;
      while (prev && hop < 4) {
        const t = cleanCell(prev);
        if (
          (t.includes("الفصل") || t.includes("الدورة") || /20\d\d/.test(t)) &&
          t.length < 120
        ) {
          semesterTitle = t.split("\n")[0].trim();
          break;
        }
        prev = prev.previousElementSibling;
        hop++;
      }
      if (!semesterTitle) {
        const panel = table.closest(
          ".ui-panel, .ui-accordion-content, .ui-fieldset",
        );
        const header =
          panel?.previousElementSibling ||
          panel?.querySelector(".ui-panel-title, legend");
        if (header) semesterTitle = cleanCell(header);
      }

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

  function extractMajorPlanFromDoc(doc) {
    const courses = [];
    const seenCodes = new Set();
    const categoryRequirements = {};
    let totalDegreeCredits = 0;

    const fullText = norm(doc.body?.innerText || doc.body?.textContent || "");
    const totalMatch = fullText.match(
      /(?:ساعات\s*الخطة|مجموع\s*الساعات|إجمالي\s*الساعات|اجمالي\s*الساعات|الساعات\s*المطلوبة\s*للتخرج)\s*[:：]?\s*(\d{2,3})/,
    );
    if (totalMatch) {
      totalDegreeCredits = parseInt(totalMatch[1], 10);
    }

    const inferCategoryFromHeading = (heading) => {
      const h = norm(heading).replace(/[إأآ]/g, "ا");
      if (!h) return "";
      if (h.includes("استدراكي")) return "متطلب استدراكي إجباري";
      if (h.includes("جامعة") && h.includes("اختياري"))
        return "متطلب جامعة اختياري";
      if (h.includes("جامعة")) return "متطلب جامعة إجباري";
      if (h.includes("كلية") && h.includes("اختياري"))
        return "متطلب كلية اختياري";
      if (h.includes("كلية")) return "متطلب كلية إجباري";
      if (h.includes("تخصص") && h.includes("اختياري"))
        return "متطلب تخصص اختياري";
      if (h.includes("تخصص")) return "متطلب تخصص إجباري";
      if (h.includes("مساند")) return "متطلب مساند إجباري";
      if (h.includes("حر")) return "متطلب اختياري حر";
      return "";
    };

    const extractPrerequisiteRules = (rawText, selfCode) => {
      const text = norm(rawText);
      if (!text) return [];
      const rules = [];
      const seen = new Set();
      const orChainRegex =
        /\(?\s*\b\d{6,8}\b\s*\)?(?:\s*(?:\||\/|\bOR\b|او|أو)\s*\(?\s*\b\d{6,8}\b\s*\)?)+/gi;
      const remaining = text.replace(orChainRegex, (match) => {
        const codes = Array.from(
          new Set(
            (match.match(/\b\d{6,8}\b/g) || []).filter((c) => c !== selfCode),
          ),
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
      for (const c of standalone) {
        if (!seen.has(c)) {
          seen.add(c);
          rules.push(c);
        }
      }
      return rules;
    };

    const tables = Array.from(
      doc.querySelectorAll("table, .ui-treetable, .ui-datatable"),
    );
    for (const table of tables) {
      const headerRow =
        table.querySelector("thead tr") || table.querySelector("tr");
      const headers = headerRow
        ? Array.from(headerRow.querySelectorAll("th, td")).map(cleanCell)
        : [];

      const colMap = { code: -1, name: -1, credits: -1, prereq: -1, status: -1 };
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
        else if (/(متطلب|المتطلب|سابق|prereq)/i.test(h)) colMap.prereq = idx;
        else if (/(حالة|الوضع|الحالة|status)/i.test(h)) colMap.status = idx;
      });

      const tableText = norm(table.textContent || "");
      const hasCourseHeaders =
        colMap.code !== -1 ||
        colMap.name !== -1 ||
        colMap.credits !== -1 ||
        colMap.prereq !== -1;
      if (
        !hasCourseHeaders &&
        (table.classList?.contains("ui-panelgrid") ||
          table.closest(".ui-panelgrid") === table) &&
        /(اسم\s*الطالب|رقم\s*الطالب|الرقم\s*الجامعي)/i.test(tableText)
      ) {
        continue;
      }

      let currentCategory = "";
      const container = table.closest(
        ".ui-panel, .ui-accordion-content, .ui-fieldset",
      );
      const headingEl =
        container?.previousElementSibling ||
        container?.querySelector(".ui-panel-title, legend") ||
        table.previousElementSibling;
      if (headingEl) {
        const headingText = norm(headingEl.textContent);
        currentCategory = inferCategoryFromHeading(headingText);
        const crMatch =
          headingText.match(
            /(?:\(\s*)?(\d{1,3})(?:\s*\))?\s*(?:ساعة|ساعات|معتمدة|س\.م)/,
          ) ||
          headingText.match(
            /(?:ساعات|ساعة|المعتمدة|المطلوبة|س\.م)\s*[:：(\s]*(\d{1,3})/,
          );
        if (currentCategory && crMatch) {
          const parsedCr = parseInt(crMatch[1], 10);
          if (parsedCr >= 1 && parsedCr <= 180) {
            if (
              currentCategory === "متطلب جامعة اختياري" &&
              categoryRequirements[currentCategory] &&
              parsedCr <= 3
            ) {
              categoryRequirements[currentCategory] += parsedCr;
            } else {
              categoryRequirements[currentCategory] = parsedCr;
            }
          }
        }
      }

      const rows = Array.from(table.querySelectorAll("tbody tr, tr"));
      for (const row of rows) {
        const cells = Array.from(row.querySelectorAll("td, th")).map(cleanCell);
        if (cells.length < 2) continue;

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
          cells[colMap.name] !== code &&
          !/^\d+(\.\d+)?$/.test(cells[colMap.name])
        ) {
          name = cells[colMap.name];
        } else {
          name =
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
            ) ||
            "";
        }
        name = name.replace(/^اسم\s*المقرر\s*/, "").trim();
        if (!name) {
          seenCodes.delete(code);
          continue;
        }

        let credits = 3;
        if (colMap.credits !== -1 && /^\d+$/.test(cells[colMap.credits] || "")) {
          credits = parseInt(cells[colMap.credits], 10);
        } else {
          const crCell = cells.find((c) => c !== code && /^[0-6]$/.test(c));
          if (crCell) credits = parseInt(crCell, 10);
        }

        let prerequisites = [];
        if (colMap.prereq !== -1 && cells[colMap.prereq]) {
          prerequisites = extractPrerequisiteRules(cells[colMap.prereq], code);
        } else {
          prerequisites = extractPrerequisiteRules(cells.join(" "), code);
        }

        courses.push({
          id: code,
          code,
          name,
          credits,
          category: currentCategory || "متطلب تخصص إجباري",
          prerequisites,
        });
      }
    }

    return {
      courses,
      categoryRequirements,
      totalDegreeCredits,
    };
  }

  function extractExemptionExamsFromDoc(doc) {
    const rows = [];
    for (const tr of Array.from(doc.querySelectorAll("table tbody tr, table tr"))) {
      const cells = Array.from(tr.querySelectorAll("td"))
        .map(cleanCell)
        .filter(Boolean);
      if (cells.length >= 2) {
        const joined = cells.join(" ");
        if (
          /(انجليزي|إنجليزي|عربي|حاسوب|مستوى|إعفاء|15200099|15200098|13010006)/i.test(
            joined,
          )
        ) {
          rows.push({ cells, text: joined });
        }
      }
    }
    return rows;
  }

  function extractTransactionsFromDoc(doc) {
    const items = [];
    for (const tr of Array.from(doc.querySelectorAll("table tbody tr"))) {
      const cells = Array.from(tr.querySelectorAll("td"))
        .map(cleanCell)
        .filter(Boolean);
      if (cells.length >= 3) {
        items.push({
          type: cells[0] || "حركة أكاديمية",
          semester: cells[1] || "",
          date: cells[2] || "",
          status: cells[3] || "مكتمل",
          notes: cells.slice(4).join(" - "),
        });
      }
    }
    return items.slice(0, 100);
  }

  function extractFinancialPaymentsFromDoc(doc) {
    const items = [];
    for (const tr of Array.from(doc.querySelectorAll("table tbody tr"))) {
      const cells = Array.from(tr.querySelectorAll("td"))
        .map(cleanCell)
        .filter(Boolean);
      if (cells.length >= 3) {
        const amountCell = cells.find((c) => /^\d+(\.\d+)?$/.test(c));
        const amount = amountCell ? parseFloat(amountCell) : 0;
        if (amount > 0) {
          items.push({
            receiptNo: cells[0] || "—",
            date: cells[1] || "",
            amount,
            description: cells.slice(2).join(" - "),
          });
        }
      }
    }
    return items.slice(0, 100);
  }

  async function fetchDocument(path) {
    try {
      const url = new URL(path, window.location.origin).toString();
      const resp = await fetch(url, {
        method: "GET",
        credentials: "include",
        headers: { Accept: "text/html,application/xhtml+xml" },
      });
      if (!resp.ok) return null;
      const html = await resp.text();
      if (
        !html ||
        html.includes('type="password"') ||
        html.includes("login.xhtml") ||
        html.includes("challenges.cloudflare.com")
      ) {
        return null;
      }
      const parser = new DOMParser();
      return parser.parseFromString(html, "text/html");
    } catch {
      return null;
    }
  }

  function expandCurrentDocument() {
    document
      .querySelectorAll(
        ".ui-accordion-content, .ui-panel-content, .ui-treetable-data, .ui-datatable-data",
      )
      .forEach((el) => {
        el.style.display = "block";
        el.style.visibility = "visible";
      });
  }

  expandCurrentDocument();

  // 1. Extract from current live page first
  const domMetadata = extractLandingMetadataFromDoc(document);
  const landingRaw = norm(
    document.body?.innerText || document.body?.textContent || "",
  );

  let semesterTables = extractSemesterTablesFromDoc(document);
  let transcriptRawText = semesterTables.length > 0 ? landingRaw : "";
  let scrapedPlanResult = extractMajorPlanFromDoc(document);
  let scrapedExams = extractExemptionExamsFromDoc(document);
  let transactions = [];
  let financialPayments = [];

  // 2. Discover sidebar links from the live page + fallback candidate URLs
  const transcriptCandidates = Array.from(
    new Set([
      ...discoverMenuLinks(
        ["السجل الأكاديمي", "كشف العلامات", "السجل"],
        ["transcript", "marks", "academicRecord"],
      ),
      ...TRANSCRIPT_URLS,
    ]),
  );

  const majorPlanCandidates = Array.from(
    new Set([
      ...discoverMenuLinks(
        ["الخطة الدراسية", "خطة الطالب", "شجرة الخطة", "الخطة الاسترشادية", "الخطة"],
        ["majorPlan", "studyPlan", "studentPlan", "planTree", "/plan"],
      ),
      ...MAJOR_PLAN_URLS,
    ]),
  );

  const exemptionCandidates = Array.from(
    new Set([
      ...discoverMenuLinks(
        ["امتحانات المستوى", "امتحانات الإعفاء", "المستوى"],
        ["exemption"],
      ),
      ...EXEMPTION_URLS,
    ]),
  );

  const transactionCandidates = Array.from(
    new Set([
      ...discoverMenuLinks(
        ["الحركات الأكاديمية", "حركات أكاديمية"],
        ["academicTransactions", "transaction"],
      ),
      ...TRANSACTIONS_URLS,
    ]),
  );

  const financialCandidates = Array.from(
    new Set([
      ...discoverMenuLinks(
        ["السجل المالي", "البيانات المالية", "حساب الطالب"],
        ["financial"],
      ),
      ...FINANCIAL_URLS,
    ]),
  );

  // 3. Fetch transcript if not on current page
  if (semesterTables.length === 0) {
    for (const path of transcriptCandidates) {
      const doc = await fetchDocument(path);
      if (!doc) continue;
      const found = extractSemesterTablesFromDoc(doc);
      if (found.length > 0) {
        semesterTables = found;
        transcriptRawText = norm(
          doc.body?.innerText || doc.body?.textContent || "",
        );
        Object.assign(domMetadata, extractLandingMetadataFromDoc(doc));
        break;
      }
    }
  }

  // 4. Fetch major plan if not on current page
  if (!scrapedPlanResult || scrapedPlanResult.courses.length === 0) {
    for (const path of majorPlanCandidates) {
      const doc = await fetchDocument(path);
      if (!doc) continue;
      const found = extractMajorPlanFromDoc(doc);
      if (found.courses.length > 0) {
        scrapedPlanResult = found;
        Object.assign(domMetadata, extractLandingMetadataFromDoc(doc));
        break;
      }
    }
  }

  // 5. Fetch exemption exams if empty
  if (scrapedExams.length === 0) {
    for (const path of exemptionCandidates) {
      const doc = await fetchDocument(path);
      if (!doc) continue;
      const found = extractExemptionExamsFromDoc(doc);
      if (found.length > 0) {
        scrapedExams = found;
        break;
      }
    }
  }

  // 6. Best-effort academic transactions & financial payments
  for (const path of transactionCandidates) {
    const doc = await fetchDocument(path);
    if (!doc) continue;
    const found = extractTransactionsFromDoc(doc);
    if (found.length > 0) {
      transactions = found;
      break;
    }
  }

  for (const path of financialCandidates) {
    const doc = await fetchDocument(path);
    if (!doc) continue;
    const found = extractFinancialPaymentsFromDoc(doc);
    if (found.length > 0) {
      financialPayments = found;
      break;
    }
  }

  const hasPlan = Boolean(scrapedPlanResult?.courses?.length);
  const hasTranscript = semesterTables.length > 0;
  if (!hasPlan && !hasTranscript) {
    return {
      error:
        "لم نعثر على جدول السجل الأكاديمي أو الخطة الدراسية في هذه الصفحة. افتح صفحة «السجل الأكاديمي» أو «الخطة الدراسية» داخل Edugate ثم اضغط «مزامنة».",
    };
  }

  return {
    payload: {
      studentId: domMetadata.studentId || "",
      domMetadata,
      landingRaw,
      transcriptRawText: transcriptRawText || landingRaw,
      semesterTables,
      scrapedExams,
      scrapedPlanResult: hasPlan ? scrapedPlanResult : null,
      transactions,
      financialPayments,
    },
  };
})();
