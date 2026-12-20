import dotenv from "dotenv";
import { withSession, waitForPrimeFacesIdle } from "./edugateSession.js";
import { SELECTORS } from "./selectors.js";
import { classifyPortalMessage } from "./messages.js";
import { maskStudentId } from "../securityVault.js";
import { normalizeDigitsAndText } from "../portal/TranscriptParser.js";

dotenv.config();

const ONLINE_REGISTRATION_URL = SELECTORS.URLS.onlineRegistration;

const ERROR_MESSAGE_CODES = new Set([
  "SECTION_FULL",
  "TIME_CONFLICT",
  "PREREQ_MISSING",
  "HOURS_LIMIT",
  "FINANCIAL_HOLD",
  "WINDOW_CLOSED",
  "ADVISOR_APPROVAL_REQUIRED",
  "ALREADY_REGISTERED",
  "UNKNOWN_MESSAGE",
]);

function resolvePortalUrl(portalUrl) {
  if (!portalUrl) return ONLINE_REGISTRATION_URL;
  if (process.env.NODE_ENV !== "test") {
    return ONLINE_REGISTRATION_URL;
  }
  try {
    const parsed = new URL(portalUrl);
    if (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost") {
      return parsed.toString();
    }
  } catch {}
  return ONLINE_REGISTRATION_URL;
}

function normalizeSectionNumber(sec) {
  if (sec === null || sec === undefined) return "";
  const norm = normalizeDigitsAndText(String(sec));
  if (!norm) return "";
  const parsed = parseInt(norm, 10);
  return Number.isNaN(parsed) ? norm : String(parsed);
}

/**
 * Reads the registered courses table rows in a section-aware manner.
 * @param {import('playwright').Page} page
 * @returns {Promise<Array<{ courseId: string, section: string, rawText: string }>>}
 */
export async function readRegisteredTableRows(page) {
  const rawRows = await page
    .evaluate((selector) => {
      const matched = Array.from(document.querySelectorAll(selector));
      const trSet = new Set();
      for (const el of matched) {
        if (el.tagName === "TR") {
          trSet.add(el);
        } else {
          el.querySelectorAll("tr").forEach((tr) => trSet.add(tr));
        }
      }

      return Array.from(trSet).map((tr) => {
        const dataCourse = tr.getAttribute("data-course-id") || "";
        const dataSec = tr.getAttribute("data-section") || "";
        const cells = Array.from(tr.querySelectorAll("td")).map((td) =>
          (td.textContent || td.innerText || "").trim(),
        );
        const rawText = (tr.textContent || tr.innerText || "").trim();
        return { dataCourse, dataSec, cells, rawText };
      });
    }, SELECTORS.REGISTRATION_FORM.registeredCoursesTable)
    .catch(() => []);

  const parsedRows = [];
  for (const row of rawRows) {
    const normRaw = normalizeDigitsAndText(row.rawText || "");
    const normCells = (row.cells || []).map((c) => normalizeDigitsAndText(c));

    let courseId = normalizeDigitsAndText(row.dataCourse || "");
    if (!courseId) {
      for (const cell of normCells) {
        const m = cell.match(/\b\d{6,8}\b/);
        if (m) {
          courseId = m[0];
          break;
        }
      }
    }
    if (!courseId) {
      const m = normRaw.match(/\b\d{6,8}\b/);
      if (m) courseId = m[0];
    }
    if (!courseId) continue;

    let section = normalizeSectionNumber(row.dataSec || "");
    if (!section) {
      for (const cell of normCells) {
        if (cell === courseId) continue;
        const explicitSec = cell.match(
          /(?:شعبة|الشعبة|sec(?:tion)?)\s*[:：]?\s*(\d{1,3})/i,
        );
        if (explicitSec) {
          section = normalizeSectionNumber(explicitSec[1]);
          break;
        }
      }
    }
    if (!section) {
      for (const cell of normCells) {
        if (cell === courseId) continue;
        if (/^\d{1,3}$/.test(cell)) {
          section = normalizeSectionNumber(cell);
          break;
        }
      }
    }

    parsedRows.push({
      courseId,
      section,
      rawText: normRaw,
    });
  }

  return parsedRows;
}

function countMatchingRows(rows, courseId, section) {
  const targetCourse = normalizeDigitsAndText(String(courseId || ""));
  const targetSec = normalizeSectionNumber(section);
  return rows.filter((r) => {
    if (r.courseId !== targetCourse) return false;
    if (!targetSec) return true;
    if (r.section) return normalizeSectionNumber(r.section) === targetSec;
    return false;
  }).length;
}

async function readLatestPortalNotice(page) {
  const locator = page.locator(
    `${SELECTORS.NOTICES.growl}, ${SELECTORS.NOTICES.messages}`,
  );
  const count = await locator.count().catch(() => 0);
  if (count === 0) return "";
  const texts = await locator.allTextContents().catch(() => []);
  for (let i = texts.length - 1; i >= 0; i--) {
    const trimmed = String(texts[i] || "").trim();
    if (trimmed) return trimmed;
  }
  return "";
}

async function capturePortalActionState(page) {
  const notice = await readLatestPortalNotice(page);
  const rowsSig = await page
    .evaluate((selector) => {
      const matched = Array.from(document.querySelectorAll(selector));
      const trs = [];
      for (const el of matched) {
        if (el.tagName === "TR") trs.push(el);
        else el.querySelectorAll("tr").forEach((tr) => trs.push(tr));
      }
      return trs
        .map(
          (tr) =>
            `${tr.getAttribute("data-course-id") || ""}:${tr.getAttribute("data-section") || ""}:${(tr.textContent || "").trim()}`,
        )
        .join("|");
    }, SELECTORS.REGISTRATION_FORM.registeredCoursesTable)
    .catch(() => "");
  return { notice, rowsSig };
}

async function waitForPortalActionSettlement(page, prevState, timeoutMs = 800) {
  await waitForPrimeFacesIdle(page);
  const currentState = await capturePortalActionState(page);
  if (
    currentState.notice !== prevState.notice ||
    currentState.rowsSig !== prevState.rowsSig
  ) {
    return;
  }

  try {
    await page.waitForFunction(
      ({ noticeSel, tableSel, prevNotice, prevRowsSig }) => {
        const pf = window.PrimeFaces;
        const pfIdle =
          !pf ||
          !pf.ajax ||
          !pf.ajax.Queue ||
          pf.ajax.Queue.isEmpty() !== false;
        const jqIdle = !window.jQuery || window.jQuery.active === 0;
        if (!pfIdle || !jqIdle) return false;

        const noticeEls = Array.from(document.querySelectorAll(noticeSel));
        let curNotice = "";
        for (let i = noticeEls.length - 1; i >= 0; i--) {
          const t = (noticeEls[i].textContent || "").trim();
          if (t) {
            curNotice = t;
            break;
          }
        }

        const matched = Array.from(document.querySelectorAll(tableSel));
        const trs = [];
        for (const el of matched) {
          if (el.tagName === "TR") trs.push(el);
          else el.querySelectorAll("tr").forEach((tr) => trs.push(tr));
        }
        const curRowsSig = trs
          .map(
            (tr) =>
              `${tr.getAttribute("data-course-id") || ""}:${tr.getAttribute("data-section") || ""}:${(tr.textContent || "").trim()}`,
          )
          .join("|");

        return curNotice !== prevNotice || curRowsSig !== prevRowsSig;
      },
      {
        noticeSel: `${SELECTORS.NOTICES.growl}, ${SELECTORS.NOTICES.messages}`,
        tableSel: SELECTORS.REGISTRATION_FORM.registeredCoursesTable,
        prevNotice: prevState.notice,
        prevRowsSig: prevState.rowsSig,
      },
      { timeout: timeoutMs },
    );
  } catch {
    // Bounded wait elapsed without DOM change; proceed safely
  }
}

/**
 * Checks whether the official PTUK Edugate online registration window is open for the given student.
 * Returns a typed status enum:
 * 'portal_open' | 'portal_closed' | 'financial_hold' | 'login_failed' | 'portal_unreachable' | 'unknown_page'
 *
 * @param {string} studentId
 * @param {string} password
 * @param {object} [options]
 * @returns {Promise<{ isOpen: boolean, status: string, message: string, rawNotice?: string }>}
 */
export async function checkOnlineRegistrationStatus(
  studentId,
  password,
  options = {},
) {
  if (!studentId || !password) {
    throw new Error(
      "الرقم الجامعي وكلمة المرور مطلوبان للتحقق من بوابة التسجيل.",
    );
  }

  const portalUrl = resolvePortalUrl(options.portalUrl);
  const sessionRunner = options.withSessionFn || withSession;
  const sessionOpts = { ...(options.sessionOptions || {}), studentId };

  try {
    return await sessionRunner(async (page) => {
      try {
        await page.goto(portalUrl, {
          waitUntil: "domcontentloaded",
          timeout: 20000,
        });
      } catch (navErr) {
        return {
          isOpen: false,
          status: "portal_unreachable",
          message: `تعذر الوصول إلى سيرفر بوابة الجامعة Edugate: ${navErr.message}`,
        };
      }

      const passInput = page.locator(SELECTORS.LOGIN.passwordInput).first();
      if ((await passInput.count()) > 0) {
        await page.fill(SELECTORS.LOGIN.usernameInput, studentId);
        await passInput.fill(password);
        await Promise.all([
          page
            .waitForNavigation({
              waitUntil: "domcontentloaded",
              timeout: 15000,
            })
            .catch(() => {}),
          page.click(SELECTORS.LOGIN.submitButton),
        ]);
        await waitForPrimeFacesIdle(page, 10000);

        if ((await page.locator(SELECTORS.LOGIN.passwordInput).count()) > 0) {
          const errorMsg = await page
            .locator(SELECTORS.LOGIN.errorMessage)
            .first()
            .textContent()
            .catch(() => null);

          return {
            isOpen: false,
            status: "login_failed",
            message:
              errorMsg?.trim() || "بيانات الدخول غير صحيحة في بوابة الجامعة.",
          };
        }
      }

      if (
        portalUrl === ONLINE_REGISTRATION_URL &&
        !page.url().includes("onlineRegistration") &&
        !page.url().includes("courseRegistration")
      ) {
        await page
          .goto(portalUrl, {
            waitUntil: "domcontentloaded",
            timeout: 15000,
          })
          .catch(() => {});
      }

      const inspection = await page.evaluate(() => {
        const text = (
          document.body?.innerText ||
          document.body?.textContent ||
          ""
        ).trim();
        const norm = text.replace(/\s+/g, " ");

        const isFinancial =
          norm.includes("مراجعة الدائرة المالية") ||
          norm.includes("الدائرة المالية") ||
          norm.includes("قيد مالي") ||
          norm.includes("براءة ذمة");

        const isNoticeClosed =
          norm.includes("غير متاح") ||
          norm.includes("غير مفتوح") ||
          norm.includes("التسجيل مغلق") ||
          norm.includes("لا يمكنك التسجيل") ||
          norm.includes("فترة التسجيل غير متاحة") ||
          norm.includes("موعد التسجيل غير متاح");

        const hasActionForm =
          document.querySelectorAll(
            "form input[type='text'], form select, .ui-button, table",
          ).length > 0;

        return {
          url: window.location.href,
          textSnippet: text.slice(0, 400),
          isFinancial,
          isNoticeClosed,
          hasActionForm,
        };
      });

      if (inspection.isFinancial) {
        return {
          isOpen: false,
          status: "financial_hold",
          message:
            "نافذة التسجيل مقيدة حالياً بسبب قيد مالي أو ضرورة مراجعة الدائرة المالية لتسديد الرسوم.",
          rawNotice: inspection.textSnippet,
        };
      }

      if (inspection.isNoticeClosed) {
        return {
          isOpen: false,
          status: "portal_closed",
          message:
            "نافذة التسجيل الإلكتروني مغلقة حالياً حسب التقويم الأكاديمي لجامعة خضوري.",
          rawNotice: inspection.textSnippet,
        };
      }

      if (inspection.hasActionForm) {
        return {
          isOpen: true,
          status: "portal_open",
          message: "بوابة التسجيل الإلكتروني في خضوري متاحة للتسجيل الآن.",
          rawNotice: inspection.textSnippet,
        };
      }

      return {
        isOpen: false,
        status: "unknown_page",
        message:
          "تم فتح البوابة ولكن استجابة الصفحة غير مألوفة أو قيد التحديث.",
        rawNotice: inspection.textSnippet,
      };
    }, sessionOpts);
  } catch (err) {
    return {
      isOpen: false,
      status: "portal_unreachable",
      message: `خطأ في الاتصال بالبوابة: ${err.message}`,
    };
  }
}

function buildFallbackCandidates(item, targetPlan, plans, autoFallbackOnFull) {
  const candidates = [];
  const seen = new Set();

  const pushCandidate = (
    courseId,
    courseName,
    section,
    effectivePlan,
    isFallback,
  ) => {
    const cleanCourse = normalizeDigitsAndText(String(courseId || ""));
    const cleanSec = normalizeSectionNumber(section);
    if (!cleanCourse || !cleanSec) return;
    const dedupeKey = `${cleanCourse}:${cleanSec}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    candidates.push({
      courseId: cleanCourse,
      courseName,
      section: String(section).trim(),
      effectivePlan,
      isFallback,
    });
  };

  pushCandidate(
    item.courseId,
    item.courseName,
    item.section,
    targetPlan,
    false,
  );

  if (autoFallbackOnFull) {
    if (item.reserveSection && String(item.reserveSection).trim()) {
      pushCandidate(
        item.courseId,
        item.courseName,
        item.reserveSection,
        targetPlan,
        true,
      );
    }

    const nextPlanKeys =
      targetPlan === "A" ? ["B", "C"] : targetPlan === "B" ? ["C"] : [];

    for (const planKey of nextPlanKeys) {
      const planItems = plans?.[planKey]?.items || [];
      for (const alt of planItems) {
        if (
          normalizeDigitsAndText(String(alt.courseId || "")) ===
          normalizeDigitsAndText(String(item.courseId || ""))
        ) {
          pushCandidate(
            alt.courseId,
            alt.courseName || item.courseName,
            alt.section,
            planKey,
            true,
          );
          if (alt.reserveSection && String(alt.reserveSection).trim()) {
            pushCandidate(
              alt.courseId,
              alt.courseName || item.courseName,
              alt.reserveSection,
              planKey,
              true,
            );
          }
        }
      }
    }
  }

  return candidates;
}

/**
 * Performs automated registration on PTUK Edugate with cascading plan fallback.
 * Strictly adheres to Fail-Closed, Pre-Batch Snapshot, Section-Aware Verification,
 * UNKNOWN_MESSAGE abort, and Post-Submit Confirmation principles.
 *
 * @param {object} params
 * @param {string} params.studentId
 * @param {string} params.password
 * @param {Array<object>} [params.items]
 * @param {object} [params.plans]
 * @param {object} [params.options]
 * @returns {Promise<object>}
 */
export async function executeRealEdugateRegistration({
  studentId,
  password,
  items = [],
  plans = {},
  options = {},
}) {
  const startTime = Date.now();
  const {
    targetPlan = "A",
    autoFallbackOnFull = true,
    requireAllOrNothing = false,
  } = options;

  const portalUrl = resolvePortalUrl(options.portalUrl);
  const sessionRunner = options.withSessionFn || withSession;
  const sessionOpts = { ...(options.sessionOptions || {}), studentId };

  return sessionRunner(async (page) => {
    console.log(
      `🚀 [LIVE REGISTRATION] Connecting student (${maskStudentId(studentId)}) to Edugate onlineRegistration...`,
    );

    // 1. Navigate to online registration
    await page.goto(portalUrl, {
      waitUntil: "domcontentloaded",
      timeout: 20000,
    });

    // 2. Perform Login if password form presents
    const passInput = page.locator(SELECTORS.LOGIN.passwordInput).first();
    if ((await passInput.count()) > 0) {
      await page.fill(SELECTORS.LOGIN.usernameInput, studentId);
      await passInput.fill(password);
      await Promise.all([
        page
          .waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 })
          .catch(() => {}),
        page.click(SELECTORS.LOGIN.submitButton),
      ]);
      await waitForPrimeFacesIdle(page, 10000);

      if ((await page.locator(SELECTORS.LOGIN.passwordInput).count()) > 0) {
        const errorMsg = await page
          .locator(SELECTORS.LOGIN.errorMessage)
          .first()
          .textContent()
          .catch(() => null);

        throw new Error(
          errorMsg?.trim() || "بيانات الدخول غير صحيحة في بوابة خضوري.",
        );
      }
    }

    // 3. Ensure we are landed on the registration view
    if (
      portalUrl === ONLINE_REGISTRATION_URL &&
      !page.url().includes("onlineRegistration") &&
      !page.url().includes("courseRegistration")
    ) {
      await page
        .goto(portalUrl, {
          waitUntil: "domcontentloaded",
          timeout: 15000,
        })
        .catch(() => {});
    }

    // 4. Check portal state (closed window, financial hold, etc.)
    const pageInspection = await page.evaluate(() => {
      const text = (
        document.body?.innerText ||
        document.body?.textContent ||
        ""
      ).trim();
      const norm = text.replace(/\s+/g, " ");

      const isFinancial =
        norm.includes("مراجعة الدائرة المالية") ||
        norm.includes("الدائرة المالية") ||
        norm.includes("قيد مالي") ||
        norm.includes("براءة ذمة");

      const isClosed =
        norm.includes("غير متاح") ||
        norm.includes("غير مفتوح") ||
        norm.includes("التسجيل مغلق") ||
        norm.includes("فترة التسجيل غير متاحة") ||
        norm.includes("لا يمكنك التسجيل") ||
        norm.includes("موعد التسجيل غير متاح");

      return {
        isFinancial,
        isClosed,
        textSnippet: text.slice(0, 500),
      };
    });

    if (pageInspection.isFinancial || pageInspection.isClosed) {
      const failureCode = pageInspection.isFinancial
        ? "FINANCIAL_HOLD"
        : "PORTAL_WINDOW_CLOSED";
      const failureMsg = pageInspection.isFinancial
        ? "نافذة التسجيل مقيدة حالياً بسبب قيد مالي أو عدم استكمال براءة الذمة في الدائرة المالية."
        : "نافذة التسجيل في بوابة الجامعة غير مفتوحة حالياً حسب التقويم الأكاديمي.";

      console.warn(`⚠️ [LIVE REGISTRATION] Portal blocked: ${failureCode}`);

      const results = items.map((item) => ({
        courseId: item.courseId,
        courseName: item.courseName,
        section: item.section,
        originalPlan: targetPlan,
        effectivePlan: targetPlan,
        effectiveSection: item.section,
        status: pageInspection.isFinancial ? "financial_hold" : "portal_closed",
        message: failureMsg,
        retriesCount: 1,
        timestamp: new Date().toISOString(),
        fallbackUsed: false,
        verified: false,
      }));

      return {
        status: pageInspection.isFinancial ? "financial_hold" : "portal_closed",
        activePlan: targetPlan,
        startTime,
        endTime: Date.now(),
        durationMs: Date.now() - startTime,
        totalItems: items.length,
        registeredCount: 0,
        failedCount: items.length,
        items: results,
        diagnostics: [
          {
            type: "warning",
            code: failureCode,
            title: pageInspection.isFinancial
              ? "قيد مالي مطلوب تسديده"
              : "فترة التسجيل غير متاحة حالياً",
            detail: pageInspection.textSnippet || failureMsg,
          },
        ],
        isOfficial: true,
        isSimulation: false,
        portalNotice: pageInspection.textSnippet,
        disclaimer:
          "تم الاتصال الرسمي ببوابة الجامعة https://edugate.ptuk.edu.ps/student/onlineRegistration وتبين أن التسجيل غير متاح للطالب حالياً.",
      };
    }

    // 5. Check if actionable registration DOM components exist
    const courseInputLocator = page
      .locator(SELECTORS.REGISTRATION_FORM.candidateCourseInput)
      .first();
    const addButtonLocator = page
      .locator(SELECTORS.REGISTRATION_FORM.candidateAddButton)
      .first();

    const hasCourseInput = (await courseInputLocator.count()) > 0;
    const hasAddButton = (await addButtonLocator.count()) > 0;

    if (!hasCourseInput || !hasAddButton) {
      console.warn(
        "🛡️ [FAIL CLOSED] Required registration elements not identified on page. Halting safely.",
      );

      const results = items.map((item) => ({
        courseId: item.courseId,
        courseName: item.courseName,
        section: item.section,
        originalPlan: targetPlan,
        effectivePlan: targetPlan,
        effectiveSection: item.section,
        status: "failed",
        errorCode: "EVIDENCE_REQUIRED",
        message:
          "لم يتم العثور على أزرار إضافة المساقات المعتمدة في واجهة الصفحة الحالية. تطبيقاً لمبدأ الأمان (Fail-Closed) لم يتم العبث بحسابك الجامعي.",
        retriesCount: 1,
        timestamp: new Date().toISOString(),
        fallbackUsed: false,
        verified: false,
      }));

      return {
        status: "failed",
        activePlan: targetPlan,
        startTime,
        endTime: Date.now(),
        durationMs: Date.now() - startTime,
        totalItems: items.length,
        registeredCount: 0,
        failedCount: items.length,
        items: results,
        diagnostics: [
          {
            type: "error",
            code: "UNVERIFIED_PORTAL_STRUCTURE",
            title: "هيكل صفحة التسجيل بحاجة لتوثيق (Evidence Required)",
            detail:
              "لم تتعرف خوارزمية الأتمتة على أزرار التثبيت في صفحة Edugate الحالية. لمنع أي تسجيل خاطئ أو عبث بالسجل، تم إيقاف العملية بأمان (Fail-Closed).",
          },
        ],
        isOfficial: true,
        isSimulation: false,
        portalNotice: pageInspection.textSnippet,
        disclaimer:
          "تم إيقاف المحاولة بأمان لعدم مطابقة عناصر الصفحة مع الأدلة الموثقة. سجلك الجامعي لم يتأثر.",
      };
    }

    // 6. Actionable Elements Present -> Capture Pre-Batch Snapshot
    console.log(
      "✅ [LIVE REGISTRATION] Registration controls detected. Capturing pre-batch snapshot...",
    );
    const preBatchSnapshot = await readRegisteredTableRows(page);
    let lastKnownRows = preBatchSnapshot;

    const results = [];
    const diagnostics = [];
    let registeredCount = 0;
    let failedCount = 0;
    let abortedOnUnknown = false;

    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx];
      const candidates = buildFallbackCandidates(
        item,
        targetPlan,
        plans,
        autoFallbackOnFull,
      );

      let chosenCandidate = candidates[0] || {
        courseId: item.courseId,
        courseName: item.courseName,
        section: item.section,
        effectivePlan: targetPlan,
        isFallback: false,
      };
      let isVerified = false;
      let statusMsg = "";
      let itemStatus = "failed";
      let errorCode = undefined;
      let attemptsCount = 0;

      try {
        for (const candidate of candidates) {
          attemptsCount++;
          chosenCandidate = candidate;

          await courseInputLocator.fill(candidate.courseId);

          const sectionLocator = page
            .locator(SELECTORS.REGISTRATION_FORM.candidateSectionInput)
            .first();
          if ((await sectionLocator.count()) > 0) {
            const tagName = await sectionLocator
              .evaluate((el) => el.tagName)
              .catch(() => "INPUT");
            if (tagName === "SELECT") {
              await sectionLocator
                .selectOption(String(candidate.section))
                .catch(() => sectionLocator.fill(String(candidate.section)));
            } else {
              await sectionLocator.fill(String(candidate.section));
            }
          }

          const preAddState = await capturePortalActionState(page);
          await addButtonLocator.click();
          await waitForPortalActionSettlement(page, preAddState);

          const noticeText = await readLatestPortalNotice(page);
          const classified = classifyPortalMessage(noticeText);
          const postAddRows = await readRegisteredTableRows(page);

          const preCount = countMatchingRows(
            lastKnownRows,
            candidate.courseId,
            candidate.section,
          );
          const postCount = countMatchingRows(
            postAddRows,
            candidate.courseId,
            candidate.section,
          );
          lastKnownRows = postAddRows;

          const isNewlyAdded = postCount > preCount;
          const isExplicitError = ERROR_MESSAGE_CODES.has(classified.code);

          // Fail-closed: if portal returns an unrecognized notice AND did not add the course section
          if (classified.code === "UNKNOWN_MESSAGE" && !isNewlyAdded) {
            abortedOnUnknown = true;
            itemStatus = "failed";
            errorCode = "UNKNOWN_MESSAGE";
            statusMsg = classified.userMessage;
            diagnostics.push({
              type: "error",
              code: "UNKNOWN_PORTAL_MESSAGE",
              title: "رسالة غير مصنفة من بوابة الجامعة — إيقاف آمن",
              detail:
                classified.normalizedText ||
                noticeText ||
                "استجابة غير معروفة من الخادم",
              courseId: candidate.courseId,
            });
            break;
          }

          // Section-aware verification: exact (courseId, section) must exist in table
          if (postCount > 0 && (isNewlyAdded || !isExplicitError)) {
            isVerified = true;
            itemStatus = "registered";
            statusMsg = candidate.isFallback
              ? `تم تثبيت تسجيل المساق (${candidate.courseId}) في الشعبة البديلة (${candidate.section}) من الخطة (${candidate.effectivePlan}) بنجاح.`
              : `تم تثبيت تسجيل المساق (${candidate.courseId}) الشعبة (${candidate.section}) بنجاح.`;
            if (candidate.isFallback) {
              diagnostics.push({
                type: "info",
                code: "FALLBACK_USED",
                title: `التحول إلى الشعبة البديلة (${candidate.section})`,
                detail: statusMsg,
                courseId: candidate.courseId,
              });
            }
            break;
          }

          // Only fall back on SECTION_FULL or TIME_CONFLICT when autoFallbackOnFull is enabled
          if (
            autoFallbackOnFull &&
            (classified.code === "SECTION_FULL" ||
              classified.code === "TIME_CONFLICT")
          ) {
            errorCode = classified.code;
            statusMsg = classified.userMessage;
            continue;
          }

          // Non-fallback error or table didn't update
          itemStatus = "failed";
          errorCode =
            classified.code !== "NO_MESSAGE"
              ? classified.code
              : "TABLE_NOT_UPDATED";
          statusMsg =
            classified.code !== "NO_MESSAGE" &&
            classified.code !== "UNKNOWN_MESSAGE"
              ? classified.userMessage
              : "لم يظهر المساق بالشعبة المطلوبة في جدول المساقات المسجلة بعد إرسال الطلب.";
          break;
        }
      } catch (err) {
        itemStatus = "failed";
        errorCode = "EXECUTION_ERROR";
        statusMsg = `خطأ أثناء تنفيذ العملية: ${err.message}`;
      }

      if (itemStatus === "registered") {
        registeredCount++;
      } else {
        failedCount++;
      }

      results.push({
        courseId: item.courseId,
        courseName: item.courseName,
        section: item.section,
        originalPlan: targetPlan,
        effectivePlan: chosenCandidate.effectivePlan,
        effectiveSection: chosenCandidate.section,
        status: itemStatus,
        errorCode,
        message: statusMsg,
        retriesCount: Math.max(1, attemptsCount),
        timestamp: new Date().toISOString(),
        fallbackUsed: Boolean(chosenCandidate.isFallback),
        verified: isVerified,
        confirmedAfterSubmit: false,
      });

      if (abortedOnUnknown) {
        for (let remIdx = idx + 1; remIdx < items.length; remIdx++) {
          const remItem = items[remIdx];
          failedCount++;
          results.push({
            courseId: remItem.courseId,
            courseName: remItem.courseName,
            section: remItem.section,
            originalPlan: targetPlan,
            effectivePlan: targetPlan,
            effectiveSection: remItem.section,
            status: "aborted",
            errorCode: "ABORTED_ON_UNKNOWN_MESSAGE",
            message:
              "تم إيقاف تسجيل هذا المساق بأمان بسبب رسالة غير مصنفة في خطوة سابقة (Fail-Closed).",
            retriesCount: 0,
            timestamp: new Date().toISOString(),
            fallbackUsed: false,
            verified: false,
            confirmedAfterSubmit: false,
          });
        }
        break;
      }
    }

    // 7. Enforce requireAllOrNothing before clicking final submit
    if (requireAllOrNothing && failedCount > 0 && registeredCount > 0) {
      for (const r of results) {
        if (r.status === "registered") {
          r.status = "rolled_back";
          r.verified = false;
          r.confirmedAfterSubmit = false;
          r.message =
            "تم إيقاف التثبيت النهائي للدفعة لعدم اكتمال تسجيل جميع المساقات (All-or-Nothing).";
        }
      }
      diagnostics.push({
        type: "error",
        code: "ALL_OR_NOTHING_ROLLBACK",
        title: "إيقاف التثبيت النهائي للدفعة (All-or-Nothing)",
        detail:
          "فشل تسجيل أحد المساقات، لذا لم يتم النقر على زر التثبيت النهائي.",
      });
      registeredCount = 0;
      failedCount = results.length;
    }

    // 8. Click final submission button ONLY when safe, then verify post-submit persistence + notice
    const submitBtn = page
      .locator(SELECTORS.REGISTRATION_FORM.candidateSubmitButton)
      .first();

    const shouldSubmit =
      registeredCount > 0 &&
      !abortedOnUnknown &&
      !(requireAllOrNothing && failedCount > 0) &&
      (await submitBtn.count()) > 0;

    let postSubmitFailed = false;
    if (shouldSubmit) {
      const preSubmitState = await capturePortalActionState(page);
      await submitBtn.click();
      await waitForPortalActionSettlement(page, preSubmitState);

      const postSubmitNotice = await readLatestPortalNotice(page);
      const postSubmitClassified = classifyPortalMessage(postSubmitNotice);
      const postSubmitRows = await readRegisteredTableRows(page);

      const allPersisted = results
        .filter((r) => r.status === "registered")
        .every(
          (r) =>
            countMatchingRows(postSubmitRows, r.courseId, r.effectiveSection) >
            0,
        );

      const looksLikeConfirm =
        /(نجاح|تم\s+التثبيت|تم\s+التسجيل|تم\s+تأكيد|تم\s+الحفظ|success|confirmed|saved)/i.test(
          postSubmitClassified.normalizedText || "",
        );

      const hasSubmitError =
        (postSubmitClassified.code !== "NO_MESSAGE" &&
          postSubmitClassified.code !== "UNKNOWN_MESSAGE") ||
        (postSubmitClassified.code === "UNKNOWN_MESSAGE" && !looksLikeConfirm);

      if (!allPersisted || hasSubmitError) {
        postSubmitFailed = true;
        const failReason = !allPersisted
          ? "اختفت بعض المساقات من جدول المساقات المسجلة بعد النقر على التثبيت النهائي."
          : postSubmitClassified.userMessage;

        for (const r of results) {
          if (r.status === "registered") {
            r.status = "failed";
            r.verified = false;
            r.confirmedAfterSubmit = false;
            r.errorCode = "POST_SUBMIT_FAILED";
            r.message = failReason;
          }
        }
        registeredCount = 0;
        failedCount = results.length;
        diagnostics.push({
          type: "error",
          code: "POST_SUBMIT_FAILED",
          title: "فشل التحقق بعد التثبيت النهائي",
          detail: failReason,
        });
      } else {
        for (const r of results) {
          if (r.status === "registered") {
            r.confirmedAfterSubmit = true;
          }
        }
      }
    } else if (registeredCount > 0 && !abortedOnUnknown) {
      // No final submit button on page (e.g. instant-commit form): table persistence already verified
      for (const r of results) {
        if (r.status === "registered") {
          r.confirmedAfterSubmit = true;
        }
      }
    }

    const overallStatus =
      abortedOnUnknown || postSubmitFailed
        ? "failed"
        : registeredCount === items.length && failedCount === 0
          ? "completed"
          : registeredCount > 0
            ? "partial"
            : "failed";

    return {
      status: overallStatus,
      activePlan: targetPlan,
      startTime,
      endTime: Date.now(),
      durationMs: Date.now() - startTime,
      totalItems: items.length,
      registeredCount,
      failedCount,
      abortedOnUnknown,
      items: results,
      diagnostics,
      isOfficial: true,
      isSimulation: false,
      disclaimer:
        "تم تنفيذ الطلب عبر الاتصال المباشر ببوابة جامعة فلسطين التقنية - خضوري مع التحقق من الحالة.",
    };
  }, sessionOpts);
}
