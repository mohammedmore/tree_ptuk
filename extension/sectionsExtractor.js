/**
 * PTUK Planner — Full Offered Sections Extractor (Admin 1-Click Sync)
 *
 * Runs inside the admin's authenticated Edugate browser tab (passing Cloudflare
 * naturally via the browser's own session cookies & TLS stack). Paginates
 * through ALL offered course sections for the selected branch(es) and returns
 * the normalized catalog ready for atomic upload to Supabase.
 */

(function () {
  const SCHEDULE_URL =
    "https://edugate.ptuk.edu.ps/faces/ui/pages/student/scheduleCourses/index.xhtml";
  const PAGE_SIZE = 15;
  const MAX_PAGES = 400;
  const PAGE_DELAY_MS = 500;
  const MAX_RETRIES = 3;

  const TIME_RANGE_PATTERN =
    /\[?\s*(\d{1,2}:\d{2})\s*[_\u2013\u2014-]\s*(\d{1,2}:\d{2})\s*\]?/g;

  const DAY_ALIAS_MAP = {
    الأحد: "الأحد",
    الاحد: "الأحد",
    أحد: "الأحد",
    احد: "الأحد",
    أح: "الأحد",
    اح: "الأحد",
    ح: "الأحد",
    sun: "الأحد",
    sunday: "الأحد",
    الاثنين: "الاثنين",
    الإثنين: "الاثنين",
    اثنين: "الاثنين",
    إثنين: "الاثنين",
    اث: "الاثنين",
    ن: "الاثنين",
    mon: "الاثنين",
    monday: "الاثنين",
    الثلاثاء: "الثلاثاء",
    ثلاثاء: "الثلاثاء",
    ثلا: "الثلاثاء",
    ثل: "الثلاثاء",
    ث: "الثلاثاء",
    tue: "الثلاثاء",
    tuesday: "الثلاثاء",
    الأربعاء: "الأربعاء",
    الاربعاء: "الأربعاء",
    أربعاء: "الأربعاء",
    اربعاء: "الأربعاء",
    ارب: "الأربعاء",
    ار: "الأربعاء",
    ر: "الأربعاء",
    wed: "الأربعاء",
    wednesday: "الأربعاء",
    الخميس: "الخميس",
    خميس: "الخميس",
    خمـ: "الخميس",
    خم: "الخميس",
    خ: "الخميس",
    thu: "الخميس",
    thursday: "الخميس",
    الجمعة: "الجمعة",
    جمعة: "الجمعة",
    جمـ: "الجمعة",
    جم: "الجمعة",
    ج: "الجمعة",
    fri: "الجمعة",
    friday: "الجمعة",
    السبت: "السبت",
    سبت: "السبت",
    سب: "السبت",
    س: "السبت",
    sat: "السبت",
    saturday: "السبت",
  };

  function normalizeBuildingName(building) {
    if (!building || typeof building !== "string") return "غير محدد";
    let s = building.trim();
    if (s === "--" || s === "" || s === "-") return "غير محدد";
    s = s.replace(/المبنى الرئيسيي/g, "المبنى الرئيسي");
    s = s.replace(/الخدامات الطلابية/g, "الخدمات الطلابية");
    s = s.replace(/[\u064B-\u065F\u0670]/g, "");
    s = s.replace(/\s+/g, " ");
    s = s.replace(/مبنى\s+A_A_A/g, "مبنى A_A_A");
    s = s.replace(/مبنى\s+A_A\s+_C/g, "مبنى A_A_C");
    s = s.replace(/مبنى\s+A_A_B/g, "مبنى A_A_B");
    return s.trim() || "غير محدد";
  }

  function decodeXmlEntities(value) {
    return value.replace(
      /&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi,
      (entity, code) => {
        if (code[0] === "#") {
          const radix = code[1].toLowerCase() === "x" ? 16 : 10;
          const digits = radix === 16 ? code.slice(2) : code.slice(1);
          const ch = Number.parseInt(digits, radix);
          return Number.isFinite(ch) ? String.fromCodePoint(ch) : entity;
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

  function getUpdateContent(xml, id) {
    const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(
      `<update\\b(?=[^>]*\\bid=(["'])${escapedId}\\1)[^>]*>([\\s\\S]*?)<\\/update>`,
      "i",
    );
    const match = pattern.exec(xml);
    if (!match) return null;
    const content = match[2].trim();
    const cdataMatch = /^<!\[CDATA\[([\s\S]*?)\]\]>$/.exec(content);
    return cdataMatch ? cdataMatch[1] : decodeXmlEntities(content);
  }

  function extractViewStateFromXml(xmlString) {
    const match = xmlString.match(
      /<update[^>]*id=["'][^"']*ViewState[^"']*["'][^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/update>/i,
    );
    return match?.[1]?.trim() ?? null;
  }

  function parseHour(value) {
    const match = /^(\d{1,2}):(\d{2})$/.exec(value);
    if (!match) return null;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours > 24 || minutes > 59 || (hours === 24 && minutes !== 0))
      return null;
    return hours + minutes / 60;
  }

  function parseDays(value) {
    if (!value || typeof value !== "string") return [];
    const withoutTime = value.replace(
      /\[?\s*\d{1,2}:\d{2}\s*[_–—-]\s*\d{1,2}:\d{2}\s*\]?/g,
      " ",
    );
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

  function parseScheduleBlocks(value) {
    if (!value || typeof value !== "string") return [];
    const normalized = value
      .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .replace(/[٫：]/g, (sep) => (sep === "٫" ? "." : ":"))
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

  function extractCellText(td) {
    const html = (td.innerHTML || "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(?:div|li|p|tr)>/gi, "\n");
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
    return (doc.body.textContent || "").replace(/\u00a0/g, " ").trim();
  }

  function extractRowsFromFragment(tableHtml) {
    const doc = new DOMParser().parseFromString(
      `<table><tbody>${tableHtml}</tbody></table>`,
      "text/html",
    );
    const rows = [];
    doc.querySelectorAll("tr").forEach((tr) => {
      const tds = tr.querySelectorAll("td");
      if (tds.length < 8) return;
      const cells = Array.from(tds, extractCellText);
      rows.push(cells);
    });
    return rows;
  }

  function mergeBlocks(existing, incoming) {
    const seen = new Set(
      existing.map((b) => `${b.days.join(",")}|${b.start}|${b.end}`),
    );
    const merged = [...existing];
    for (const block of incoming) {
      const key = `${block.days.join(",")}|${block.start}|${block.end}`;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(block);
      }
    }
    return merged;
  }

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
      ] = values;
      if (!code || !name || !sectionNumber) continue;

      let gender = "مختلط";
      const fullRowText = values.join(" ");
      if (fullRowText.includes("طالبات") || fullRowText.includes("إناث")) {
        gender = "طالبات";
      } else if (fullRowText.includes("طلاب") || fullRowText.includes("ذكور")) {
        gender = "طلاب";
      }

      let course = coursesByCode.get(code);
      if (!course) {
        course = { code, name, type: type || "عام", sections: [] };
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

      section.blocks = mergeBlocks(
        section.blocks,
        parseScheduleBlocks(rawSchedule),
      );
      acceptedRows += 1;
    }
    return acceptedRows;
  }

  function detectBranchFieldName(doc) {
    const selects = Array.from(doc.querySelectorAll("select"));
    for (const sel of selects) {
      const optionsText = Array.from(sel.options)
        .map((o) => o.textContent || "")
        .join(" ");
      if (
        optionsText.includes("طولكرم") ||
        optionsText.includes("رام الله") ||
        optionsText.includes("العروب")
      ) {
        if (sel.name) return sel.name;
      }
    }
    return "contents:j_idt117_input";
  }

  async function sleep(ms) {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function postPageWithRetry(params) {
    let lastError;
    for (let attempt = 0; attempt < MAX_RETRIES; attempt += 1) {
      try {
        const res = await fetch(SCHEDULE_URL, {
          method: "POST",
          credentials: "include",
          headers: {
            Accept: "application/xml, text/xml, */*; q=0.01",
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            "Faces-Request": "partial/ajax",
            "X-Requested-With": "XMLHttpRequest",
          },
          body: params.toString(),
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return await res.text();
      } catch (err) {
        lastError = err;
        if (attempt < MAX_RETRIES - 1) {
          await sleep(800 * 2 ** attempt);
        }
      }
    }
    throw lastError;
  }

  function reportProgress(payload) {
    try {
      chrome.runtime.sendMessage({
        type: "PTUK_ADMIN_SYNC_PROGRESS",
        ...payload,
      });
    } catch {
      // Popup may be closed while sync runs in background
    }
  }

  async function runExtraction(branchOption) {
    // 1. Load scheduleCourses page inside the authenticated browser session
    const initRes = await fetch(SCHEDULE_URL, {
      method: "GET",
      credentials: "include",
    });
    if (!initRes.ok) {
      throw new Error(
        `تعذر فتح صفحة الشعب المطروحة في بوابة خضوري (HTTP ${initRes.status}).`,
      );
    }
    const initHtml = await initRes.text();
    const isLoginRedirect =
      initRes.url.includes("/login.xhtml") ||
      (/تسجيل الدخول|اسم المستخدم|كلمة المرور/.test(initHtml) &&
        !initHtml.includes("scheduleDtl"));

    if (isLoginRedirect) {
      throw new Error(
        "أنت غير مسجل الدخول في Edugate. يرجى تسجيل الدخول أولاً ثم المحاولة مجدداً.",
      );
    }

    const initDoc = new DOMParser().parseFromString(initHtml, "text/html");
    const vsInput = initDoc.querySelector('input[name="javax.faces.ViewState"]');
    let currentViewState = vsInput?.getAttribute("value")?.trim() || "";
    if (!currentViewState) {
      throw new Error(
        "لم يتم العثور على ViewState في صفحة الشعب المطروحة. أعد تحميل بوابة Edugate وحاول مجدداً.",
      );
    }

    const branchFieldName = detectBranchFieldName(initDoc);
    const branches =
      branchOption === "all" ? ["1", "3", "4"] : [String(branchOption || "1")];
    const branchNames = {
      1: "طولكرم",
      3: "رام الله",
      4: "العروب",
    };

    const coursesByCode = new Map();
    let totalPagesFetched = 0;

    for (const branch of branches) {
      let lastPageSignature = "";

      for (let page = 0; page < MAX_PAGES; page += 1) {
        if (totalPagesFetched > 0) {
          await sleep(PAGE_DELAY_MS);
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
          [branchFieldName]: branch,
          "contents:scheduleDtl_pagination": "true",
          "contents:scheduleDtl_first": String(firstOffset),
          "contents:scheduleDtl_rows": String(PAGE_SIZE),
          "contents:scheduleDtl_rppDD": String(PAGE_SIZE),
        });

        if (page > 0) {
          params.append("contents", "contents");
          params.append("contents:scheduleDtl_skipChildren", "true");
          params.append("contents:scheduleDtl_encodeFeature", "true");
        }

        const xml = await postPageWithRetry(params);
        totalPagesFetched += 1;

        if (/^[\uFEFF\s]*<!DOCTYPE\s+html\b/i.test(xml)) {
          throw new Error(
            "انتهت جلسة Edugate أثناء سحب الشعب. أعد تسجيل الدخول وحاول مجدداً.",
          );
        }

        const nextVs = extractViewStateFromXml(xml);
        if (nextVs) currentViewState = nextVs;

        const tableHtml = getUpdateContent(xml, "contents:scheduleDtl");
        if (tableHtml === null) break;

        const rows = extractRowsFromFragment(tableHtml);
        if (rows.length === 0) break;

        const signature = rows
          .map((r) => `${r[1] || ""}|${r[6] || ""}|${r[4] || ""}`)
          .join(";;");
        if (signature && signature === lastPageSignature) {
          break;
        }
        lastPageSignature = signature;

        const accepted = addTableRows(rows, coursesByCode);
        const totalSections = Array.from(coursesByCode.values()).reduce(
          (sum, c) => sum + c.sections.length,
          0,
        );

        reportProgress({
          stage: "fetching",
          branchName: branchNames[branch] || branch,
          page: page + 1,
          totalCourses: coursesByCode.size,
          totalSections,
        });

        if (accepted === 0 || rows.length < PAGE_SIZE) {
          break;
        }
      }
    }

    const catalog = Array.from(coursesByCode.values());
    const totalSections = catalog.reduce((s, c) => s + c.sections.length, 0);
    const totalBlocks = catalog.reduce(
      (s, c) =>
        s +
        c.sections.reduce(
          (secSum, sec) =>
            secSum +
            sec.blocks.reduce((bSum, b) => bSum + b.days.length, 0),
          0,
        ),
      0,
    );

    if (catalog.length === 0 || totalSections === 0) {
      throw new Error(
        "لم يتم العثور على أي شعب مطروحة في بوابة خضوري. تأكد من اختيار الفرع الصحيح.",
      );
    }

    return {
      ok: true,
      catalog,
      stats: {
        totalCourses: catalog.length,
        totalSections,
        totalBlocks,
        pagesFetched: totalPagesFetched,
      },
    };
  }

  // Expose function for chrome.scripting.executeScript args invocation
  window.__PTUK_EXTRACT_ALL_SECTIONS__ = runExtraction;
})();
