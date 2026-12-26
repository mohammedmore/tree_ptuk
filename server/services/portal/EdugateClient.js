import { saveStudentRecord, getStudentRecord, getCourses } from "../../db.js";
import {
  hashStudentPassword,
  verifyStudentPassword,
  maskStudentId,
} from "../securityVault.js";
import { edugateCircuitBreaker } from "../../utils/circuitBreaker.js";
import { edugateBrowserPool } from "../scrapers/edugateBrowserPool.js";
import { waitForPrimeFacesIdle } from "../scrapers/edugateSession.js";
import {
  TranscriptParser,
  normalizeDigitsAndText,
  extractStudentCohortYear,
} from "./TranscriptParser.js";
import { CurriculumBuilder } from "./CurriculumBuilder.js";
import { DemoProfileGenerator } from "./DemoProfileGenerator.js";
import {
  EDUGATE_PLAN_SOURCE,
  EDUGATE_LIVE_CURRICULUM_SOURCE,
  normalizeEdugateMajorPlan,
} from "../majorPlanParser.js";
import { parseExemptionExamRows } from "../exemptionExamParser.js";
import {
  domExtractLandingMetadata,
  parseLandingTextMetadata,
  domExtractSemesterTables,
  domExtractExemptionExams,
  domExtractMajorPlanData,
  domExtractTransactions,
  domExtractFinancialPayments,
  cleanStudentName,
} from "./edugateDomExtractors.js";

function isVerifiedEdugatePlanSource(source) {
  return (
    source === EDUGATE_PLAN_SOURCE || source === EDUGATE_LIVE_CURRICULUM_SOURCE
  );
}

const EDUGATE_LOGIN_URLS = [
  "https://edugate.ptuk.edu.ps/faces/ui/login.xhtml",
  "https://edugate.ptuk.edu.ps/faces/ui/pages/guest/login.xhtml",
];
const EDUGATE_TRANSCRIPT_URLS = [
  "https://edugate.ptuk.edu.ps/faces/ui/pages/student/transcript/index.xhtml",
  "https://edugate.ptuk.edu.ps/faces/ui/pages/stu/transcript.xhtml",
  "https://edugate.ptuk.edu.ps/faces/ui/pages/student/marks/index.xhtml",
  "https://edugate.ptuk.edu.ps/faces/ui/pages/student/academicRecord/index.xhtml",
  "https://edugate.ptuk.edu.ps/student/transcript",
];
const EDUGATE_MAJOR_PLAN_URLS = [
  "https://edugate.ptuk.edu.ps/faces/ui/pages/student/majorPlan/index.xhtml",
  "https://edugate.ptuk.edu.ps/faces/ui/pages/student/plan/index.xhtml",
  "https://edugate.ptuk.edu.ps/faces/ui/pages/student/studyPlan/index.xhtml",
  "https://edugate.ptuk.edu.ps/faces/ui/pages/student/studentPlan/index.xhtml",
  "https://edugate.ptuk.edu.ps/faces/ui/pages/student/planTree/index.xhtml",
  "https://edugate.ptuk.edu.ps/faces/ui/pages/stu/plan.xhtml",
  "https://edugate.ptuk.edu.ps/student/majorPlan",
  "https://edugate.ptuk.edu.ps/student/plan",
  "https://edugate.ptuk.edu.ps/student/studyPlan",
];
const EDUGATE_EXEMPTION_EXAMS_URLS = [
  "https://edugate.ptuk.edu.ps/faces/ui/pages/student/exemptionExams/index.xhtml",
  "https://edugate.ptuk.edu.ps/faces/ui/pages/stu/exemptionExams.xhtml",
  "https://edugate.ptuk.edu.ps/student/exemptionExams",
];
const EDUGATE_TRANSACTIONS_URLS = [
  "https://edugate.ptuk.edu.ps/faces/ui/pages/student/academicTransactions/index.xhtml",
  "https://edugate.ptuk.edu.ps/faces/ui/pages/stu/academicTransactions.xhtml",
  "https://edugate.ptuk.edu.ps/student/academicTransactions",
];
const EDUGATE_FINANCIAL_URLS = [
  "https://edugate.ptuk.edu.ps/faces/ui/pages/student/financialRecord/index.xhtml",
  "https://edugate.ptuk.edu.ps/faces/ui/pages/stu/financialRecord.xhtml",
  "https://edugate.ptuk.edu.ps/student/financialRecord",
];

function isExplicitDemoRequest(normId, rawPassword, options = {}) {
  const lowerId = String(normId || "").toLowerCase();
  return (
    options.demoMode === true ||
    lowerId === "demo" ||
    lowerId.startsWith("demo_") ||
    rawPassword === "demo"
  );
}

/**
 * Navigates to a target Edugate portal section using intact PrimeFaces sidebar
 * navigation first when already on an authenticated portal page, falling back
 * to direct JSF URLs and restoring the origin page if direct navigation fails.
 */
export async function navigateEdugateSection(
  page,
  { menuSelectors = [], urls = [], verifyFn = null, label = "", keywords = [] },
) {
  if (label) console.log(`🧭 جاري الانتقال إلى ${label}...`);

  const originUrl = typeof page.url === "function" ? page.url() || "" : "";
  const isOnAuthenticatedPortal =
    originUrl.startsWith("http") && !originUrl.includes("login.xhtml");

  const tryMenuAndKeywordNavigation = async () => {
    try {
      await page.evaluate(() => {
        document.querySelectorAll(".layout-tabmenu-content").forEach((el) => {
          el.classList.add("layout-tabmenu-content-active");
          el.style.display = "block";
        });
        document.querySelectorAll(".layout-wrapper").forEach((el) => {
          el.classList.add("layout-wrapper-menu-active");
        });
        const headers = document.querySelectorAll(
          '.ui-panelmenu-header:not(.ui-state-active), .layout-menu .menu-category-header, [data-widget="panelmenu"] h3',
        );
        headers.forEach((h) => {
          try {
            h.click();
          } catch {}
        });
      });
      await waitForPrimeFacesIdle(page, 3000);
    } catch {}

    const initialUrl = typeof page.url === "function" ? page.url() || "" : "";

    for (const selector of menuSelectors) {
      try {
        const loc = page.locator(selector).first();
        if ((await loc.count()) > 0) {
          console.log(
            `🔗 تجربة النقر على خيار القائمة لـ (${label}): ${selector}`,
          );
          await Promise.all([
            page
              .waitForLoadState("domcontentloaded", { timeout: 10000 })
              .catch(() => {}),
            loc.click({ timeout: 5000, force: true }).catch(() => {}),
          ]);
          await waitForPrimeFacesIdle(page, 5000);
          await page
            .waitForSelector("table, .ui-datatable, .ui-treetable, form", {
              timeout: 1200,
            })
            .catch(() => {});
          if (verifyFn) {
            const ok = await verifyFn(page);
            if (ok) {
              console.log(
                `✅ تم تأكيد الوصول عبر النقر على القائمة لـ: ${label}`,
              );
              return true;
            }
          } else {
            const newUrl =
              typeof page.url === "function" ? page.url() || "" : "";
            const hasTable = await page
              .evaluate(
                () =>
                  document.querySelectorAll(
                    "table, .ui-datatable, .ui-treetable",
                  ).length > 0,
              )
              .catch(() => false);
            if (newUrl !== initialUrl || hasTable) {
              return true;
            }
          }
        }
      } catch {}
    }

    if (keywords && keywords.length > 0) {
      try {
        const clicked = await page.evaluate((kws) => {
          const anchors = Array.from(
            document.querySelectorAll(
              'a, button, [role="menuitem"], .ui-menuitem-link',
            ),
          );
          for (const a of anchors) {
            const txt = (a.innerText || a.textContent || "").trim();
            if (kws.some((kw) => txt.includes(kw))) {
              let p = a.parentElement;
              while (p && p !== document.body) {
                if (p.style.display === "none") p.style.display = "";
                p = p.parentElement;
              }
              a.click();
              return txt;
            }
          }
          return null;
        }, keywords);

        if (clicked) {
          console.log(
            `🔗 تم النقر على رابط القائمة بالنص (${clicked}) لـ: ${label}`,
          );
          await waitForPrimeFacesIdle(page, 5000);
          await page
            .waitForSelector("table, .ui-datatable, .ui-treetable, form", {
              timeout: 1200,
            })
            .catch(() => {});
          if (verifyFn) {
            const ok = await verifyFn(page);
            if (ok) return true;
          } else {
            const newUrl =
              typeof page.url === "function" ? page.url() || "" : "";
            const hasTable = await page
              .evaluate(
                () =>
                  document.querySelectorAll(
                    "table, .ui-datatable, .ui-treetable",
                  ).length > 0,
              )
              .catch(() => false);
            if (newUrl !== initialUrl || hasTable) {
              return true;
            }
          }
        }
      } catch {}
    }

    return false;
  };

  const hasMenuHints = menuSelectors.length > 0 || keywords.length > 0;
  let triedMenu = false;

  if (isOnAuthenticatedPortal && hasMenuHints) {
    triedMenu = true;
    const okFromMenu = await tryMenuAndKeywordNavigation();
    if (okFromMenu) return true;
  }

  for (const url of urls) {
    try {
      console.log(`🌐 محاولة الانتقال المباشر للرابط (${label}): ${url}`);
      const resp = await page.goto(url, {
        waitUntil: "domcontentloaded",
        timeout: 15000,
      });
      if (resp && resp.status() < 400) {
        await waitForPrimeFacesIdle(page, 5000);
        if (verifyFn) {
          let ok = await verifyFn(page);
          if (!ok) {
            await page
              .waitForSelector("table, .ui-datatable, .ui-treetable, form", {
                timeout: 1500,
              })
              .catch(() => {});
            await waitForPrimeFacesIdle(page, 3000);
            ok = await verifyFn(page);
          }
          if (ok) {
            console.log(
              `✅ تم الوصول وتأكيد الصفحة بنجاح عبر الرابط المباشر (${label}): ${url}`,
            );
            return true;
          }
        } else {
          const currentUrl =
            typeof page.url === "function" ? page.url() || "" : "";
          const pageOk = await page
            .evaluate(() => {
              const txt = (
                document.body?.innerText ||
                document.body?.textContent ||
                ""
              ).trim();
              if (
                txt.includes("404") ||
                txt.includes("Not Found") ||
                txt.includes("Error 500")
              )
                return false;
              const hasElements =
                document.querySelectorAll(
                  "table, .ui-datatable, .ui-treetable, .ui-panel, form",
                ).length > 0;
              return txt.length > 50 && hasElements;
            })
            .catch(() => false);

          if (pageOk && !currentUrl.includes("login.xhtml")) {
            console.log(
              `✅ تم الوصول بنجاح عبر الرابط المباشر (${label}): ${url}`,
            );
            return true;
          }
        }
      }
    } catch (err) {
      console.warn(`⚠️ فشل فتح الرابط المباشر ${url}: ${err.message}`);
    }
  }

  if (isOnAuthenticatedPortal) {
    try {
      await page
        .goto(originUrl, {
          waitUntil: "domcontentloaded",
          timeout: 12000,
        })
        .catch(() => {});
      await waitForPrimeFacesIdle(page, 3000);
    } catch {}
  }

  if (!triedMenu && hasMenuHints) {
    return await tryMenuAndKeywordNavigation();
  }

  return false;
}

/**
 * Orchestrates authenticated Playwright scraping and record synchronization
 * against the PTUK Edugate student portal.
 */
export class EdugateClient {
  constructor(deps = {}) {
    this.browserPool = deps.browserPool || edugateBrowserPool;
    this.circuitBreaker = deps.circuitBreaker || edugateCircuitBreaker;
    this.saveStudentRecord = deps.saveStudentRecord || saveStudentRecord;
    this.getStudentRecord = deps.getStudentRecord || getStudentRecord;
    this.getCourses = deps.getCourses || getCourses;
    this.transcriptParser = deps.transcriptParser || new TranscriptParser();
    this.curriculumBuilder = deps.curriculumBuilder || new CurriculumBuilder();
    this.demoProfileGenerator =
      deps.demoProfileGenerator || new DemoProfileGenerator();
  }

  async authenticateAndSyncStudent(studentId, password, options = {}) {
    const normId = String(studentId || "").trim();
    const rawPassword = String(password || "").trim();

    if (!normId) {
      throw new Error("يرجى إدخال الرقم الجامعي للطالب.");
    }

    const cohortYear = extractStudentCohortYear(normId);
    const isDemoMode = isExplicitDemoRequest(normId, rawPassword, options);

    if (isDemoMode) {
      const existing = this.getStudentRecord(normId);
      if (existing && existing.isLiveEdugate) {
        throw new Error(
          "طلب مرفوض: لا يمكن استبدال سجل طالب موثق ببيانات معاينة تجريبية.",
        );
      }
      const data = this.demoProfileGenerator.generateDemoProfile(normId);
      this.saveStudentRecord(normId, data);
      return data;
    }

    if (!rawPassword) {
      throw new Error(
        "يرجى إدخال كلمة المرور للمزامنة الحية، أو تفعيل وضع المعاينة التجريبية (demoMode).",
      );
    }

    // ─── 0-Second Fast Cached Authentication ───────────────────────
    if (!options.forceLive && rawPassword) {
      const existing = this.getStudentRecord(normId);
      if (
        existing &&
        isVerifiedEdugatePlanSource(existing.planSource) &&
        Array.isArray(existing.planCourses) &&
        existing.planCourses.length > 0 &&
        existing.authHash &&
        (await verifyStudentPassword(rawPassword, existing.authHash))
      ) {
        console.log(
          `⚡ [FAST CACHE] استرجاع فوري لسجل الطالب (${maskStudentId(normId)}) من الكاش (0 ثوانٍ).`,
        );
        return {
          ...existing,
          fromCache: true,
        };
      }
    }

    // ─── Upstream Circuit Breaker Check ─────────────────────────────
    const circuitCheck = this.circuitBreaker.canExecute();
    if (!circuitCheck.allowed) {
      throw new Error(circuitCheck.reason);
    }

    try {
      console.log(
        `🔐 محاولة تسجيل الدخول للطالب (${maskStudentId(normId)}) عبر بوابة خضوري Edugate...`,
      );

      const studentRecord = await this.browserPool.withStudentContext(
        normId,
        async (page) => {
          // 1. Go to Edugate login page (try candidate URLs)
          let loginLoaded = false;
          for (const loginUrl of EDUGATE_LOGIN_URLS) {
            try {
              const resp = await page.goto(loginUrl, {
                waitUntil: "domcontentloaded",
                timeout: 20000,
              });
              if (resp && resp.status() < 400) {
                loginLoaded = true;
                break;
              }
            } catch {}
          }

          if (!loginLoaded) {
            await page.goto(EDUGATE_LOGIN_URLS[0], {
              waitUntil: "domcontentloaded",
              timeout: 20000,
            });
          }

          const userField = page
            .locator(
              'input[type="text"]:visible, input[name*="j_idt17"], input[name*="user"], input[id*="username"], input[name*="username"]',
            )
            .first();
          const passField = page
            .locator(
              'input[type="password"]:visible, input[name*="j_idt21"], input[id*="password"], input[name*="password"]',
            )
            .first();
          const submitButton = page
            .locator(
              'input[type="submit"]:visible, button[type="submit"]:visible, .ui-button:visible, button:has-text("دخول"), button:has-text("تسجيل الدخول")',
            )
            .first();

          if ((await passField.count()) > 0) {
            await userField.fill(normId);
            await passField.fill(rawPassword);

            await Promise.all([
              page
                .waitForNavigation({
                  waitUntil: "domcontentloaded",
                  timeout: 20000,
                })
                .catch(() => {}),
              submitButton.click(),
            ]);

            await waitForPrimeFacesIdle(page, 10000);
            await page
              .waitForSelector(
                '.topbar-username, .user-name, input[type="password"]:visible, .ui-growl-message, .layout-topbar, table, .layout-wrapper',
                { timeout: 3000 },
              )
              .catch(() => {});

            if (
              (await page.locator('input[type="password"]:visible').count()) > 0
            ) {
              const errorMsg = await page
                .locator(
                  ".ui-growl-title, .ui-growl-message, .ui-messages-error, .alert-danger, .error, .ui-messages-error-summary",
                )
                .first()
                .textContent()
                .catch(() => null);

              throw new Error(
                errorMsg?.trim() ||
                  "بيانات الدخول غير صحيحة. يرجى التأكد من اسم المستخدم أو الرقم الجامعي وكلمة المرور.",
              );
            }
          }

          console.log(
            "✅ تم تسجيل الدخول بنجاح! جاري سحب بيانات الملف الشخصي والسجل الأكاديمي...",
          );

          // 2. Extract Student Metadata from Landing Page
          const domMetadata = await page
            .evaluate(domExtractLandingMetadata)
            .catch(() => ({}));
          const landingRaw = await page
            .evaluate(() => document.body.innerText)
            .catch(() => "");

          const landingMeta = parseLandingTextMetadata(
            domMetadata,
            landingRaw,
            normId,
            cohortYear,
          );

          let {
            actualStudentId,
            resolvedCohort,
            studentName,
            college,
            majorName,
            academicWarning,
          } = landingMeta;
          const {
            currentSemester,
            academicStatus,
            academicAdvisor,
            financialBalance,
            scrapedDegree,
          } = landingMeta;

          // 3. Scrape Full Transcript
          await navigateEdugateSection(page, {
            urls: EDUGATE_TRANSCRIPT_URLS,
            menuSelectors: [
              'a:has-text("السجل الأكاديمي")',
              'a:has-text("كشف العلامات")',
              'a:has-text("السجل")',
              'span:has-text("السجل الأكاديمي")',
              '.ui-menuitem-link:has-text("السجل")',
              'a[href*="transcript"]',
              'a[href*="marks"]',
            ],
            verifyFn: async (p) => {
              return await p
                .evaluate(() => {
                  const txt =
                    (document.body?.innerText || "") +
                    (document.body?.textContent || "");
                  const hasTables =
                    document.querySelectorAll("table, .ui-datatable").length >
                    0;
                  return (
                    (txt.includes("السجل") ||
                      txt.includes("العلامات") ||
                      txt.includes("المعدل") ||
                      txt.includes("المقرر") ||
                      txt.includes("الساعات")) &&
                    hasTables
                  );
                })
                .catch(() => false);
            },
            label: "السجل الأكاديمي وكشف العلامات",
          });

          await page
            .evaluate(() => {
              document
                .querySelectorAll(
                  ".ui-accordion-content, .ui-panel-content, .ui-datatable-data",
                )
                .forEach((el) => {
                  el.style.display = "block";
                  el.style.visibility = "visible";
                });
              document
                .querySelectorAll(
                  ".ui-accordion-header:not(.ui-state-active), .ui-fieldset-toggler",
                )
                .forEach((h) => {
                  try {
                    h.click();
                  } catch {}
                });
              if (
                document.querySelectorAll("table tbody tr, table tr").length ===
                0
              ) {
                const showBtn = Array.from(
                  document.querySelectorAll(
                    "button, input[type='submit'], .ui-button",
                  ),
                ).find((b) => {
                  const t = (
                    b.textContent ||
                    b.innerText ||
                    b.value ||
                    ""
                  ).trim();
                  return t === "عرض" || t === "بحث" || t.includes("عرض السجل");
                });
                if (showBtn) {
                  try {
                    showBtn.click();
                  } catch {}
                }
              }
            })
            .catch(() => {});
          await waitForPrimeFacesIdle(page, 5000);

          const transcriptRawText = await page
            .evaluate(
              () =>
                (document.body.innerText || "") +
                "\n" +
                (document.body.textContent || ""),
            )
            .catch(() => "");
          const transcriptFullText = normalizeDigitsAndText(transcriptRawText);

          if (!studentName) {
            const transNameMatch = transcriptFullText.match(
              /(?:اسم الطالب|الاسم|الطالب|Student Name)\s*[:：\s]*([^\n\r\t:]{3,60}?)(?=\s*(?:رقم الطالب|الرقم الجامعي|الكلية|التخصص|Student ID|رقم|\d{7,10}|$))/i,
            );
            if (transNameMatch) {
              studentName = cleanStudentName(transNameMatch[1]);
            }
          }
          if (!actualStudentId || !/^\d{7,10}$/.test(actualStudentId)) {
            const transIdMatch = transcriptFullText.match(
              /(?:الرقم الجامعي|رقم الطالب|Student ID)\s*[:：\n\r\t]*(\d{7,10})/i,
            );
            if (transIdMatch) {
              actualStudentId = transIdMatch[1].trim();
              resolvedCohort = extractStudentCohortYear(actualStudentId);
            }
          }
          if (!majorName) {
            const transMajorMatch = transcriptFullText.match(
              /(?:التخصص|البرنامج|البرنامج الأكاديمي)\s*[:：\n\r\t]*([^\n\r\t]{3,60})/i,
            );
            if (transMajorMatch) {
              majorName = transMajorMatch[1].trim();
            }
          }
          if (!college) {
            const transColMatch = transcriptFullText.match(
              /(?:الكلية|Faculty|College)\s*[:：\n\r\t]*([^\n\r\t]{3,60})/i,
            );
            if (transColMatch) {
              college = transColMatch[1].trim();
            }
          }

          const gpaMatch = transcriptFullText.match(
            /(?:المعدل\s*التراكمي|المعدل\s*العام|مجموع\s*المعدل|Cumulative\s*GPA|GPA)\s*[:：]?\s*%?\s*([\d.]+)/i,
          );
          const parsedGpa = gpaMatch ? parseFloat(gpaMatch[1]) : null;

          const transcriptWarningMatch = transcriptFullText.match(
            /(?:حالة\s*الإنذار|حالة\s*الانذار|الإنذار)\s*[:：]?\s*([^\n\r\t]+)/i,
          );
          if (transcriptWarningMatch) {
            academicWarning = transcriptWarningMatch[1].trim();
          }

          const semesterTables = await page.evaluate(domExtractSemesterTables);

          // 3.5. Scrape Exemption / Placement Exams
          let scrapedExams = [];
          try {
            await navigateEdugateSection(page, {
              urls: EDUGATE_EXEMPTION_EXAMS_URLS,
              menuSelectors: [
                'a:has-text("امتحانات المستوى")',
                'a:has-text("امتحانات الإعفاء")',
                'a:has-text("المستوى")',
                'a[href*="exemption"]',
              ],
              verifyFn: async (p) => {
                return await p
                  .evaluate(() => {
                    const txt =
                      (document.body?.innerText || "") +
                      (document.body?.textContent || "");
                    return (
                      txt.includes("امتحان") ||
                      txt.includes("المستوى") ||
                      txt.includes("الإعفاء")
                    );
                  })
                  .catch(() => false);
              },
              label: "امتحانات المستوى والإعفاء",
            });

            scrapedExams = await page.evaluate(domExtractExemptionExams);
          } catch (examErr) {
            console.warn(
              `⚠️ تعذر جلب صفحة امتحانات الإعفاء: ${examErr.message}`,
            );
          }

          // 3.7. Scrape Major Plan (/student/majorPlan)
          let scrapedPlanCourses = [];
          let scrapedPlanSource = null;
          let scrapedMajorCategoryRequirements = {};
          let scrapedMajorTotalCredits = 0;
          try {
            await navigateEdugateSection(page, {
              urls: EDUGATE_MAJOR_PLAN_URLS,
              menuSelectors: [
                'a:has-text("الخطة الدراسية")',
                'a:has-text("خطة الطالب")',
                'a:has-text("شجرة الخطة")',
                'a:has-text("الخطة الاسترشادية")',
                'a:has-text("الخطة")',
                'span:has-text("الخطة الدراسية")',
                'a[href*="majorPlan"]',
                'a[href*="plan"]',
                'a[href*="curriculum"]',
              ],
              keywords: [
                "الخطة الدراسية",
                "خطة الطالب",
                "شجرة الخطة",
                "الخطة الاسترشادية",
                "الخطة",
                "خطة التخصص",
                "majorPlan",
                "Study Plan",
                "Academic Plan",
              ],
              verifyFn: async (p) => {
                return await p
                  .evaluate(() => {
                    const txt =
                      (document.body?.innerText || "") +
                      (document.body?.textContent || "");
                    const hasTables =
                      document.querySelectorAll(
                        "table, .ui-treetable, .ui-datatable, .ui-accordion",
                      ).length > 0;
                    return (
                      (txt.includes("الخطة") ||
                        txt.includes("المقرر") ||
                        txt.includes("متطلب") ||
                        txt.includes("الساعات")) &&
                      hasTables
                    );
                  })
                  .catch(() => false);
              },
              label: "الخطة الدراسية",
            });

            await page
              .evaluate(() => {
                document
                  .querySelectorAll(
                    ".ui-accordion-content, .ui-panel-content, .ui-treetable-data, .ui-datatable-data",
                  )
                  .forEach((el) => {
                    el.style.display = "block";
                    el.style.visibility = "visible";
                    el.style.height = "auto";
                  });
                document
                  .querySelectorAll(
                    ".ui-accordion-header:not(.ui-state-active)",
                  )
                  .forEach((h) => {
                    try {
                      h.click();
                    } catch {}
                  });
                document
                  .querySelectorAll(
                    ".ui-treetable-toggler:not(.ui-icon-triangle-1-s)",
                  )
                  .forEach((t) => {
                    try {
                      t.click();
                    } catch {}
                  });
                document
                  .querySelectorAll(".ui-fieldset-toggler")
                  .forEach((t) => {
                    try {
                      t.click();
                    } catch {}
                  });
                const showBtn = Array.from(
                  document.querySelectorAll(
                    "button, input[type='submit'], .ui-button",
                  ),
                ).find((b) => {
                  const t = (
                    b.textContent ||
                    b.innerText ||
                    b.value ||
                    ""
                  ).trim();
                  return t === "عرض" || t === "بحث" || t.includes("عرض الخطة");
                });
                if (showBtn) {
                  try {
                    showBtn.click();
                  } catch {}
                }
              })
              .catch(() => {});
            await waitForPrimeFacesIdle(page, 5000);

            const scrapedPlanResult = await page.evaluate(
              domExtractMajorPlanData,
            );

            const normalizedPlan = normalizeEdugateMajorPlan(
              Array.isArray(scrapedPlanResult)
                ? { courses: scrapedPlanResult }
                : scrapedPlanResult,
            );
            scrapedPlanCourses = normalizedPlan.courses;
            scrapedPlanSource = normalizedPlan.source;
            scrapedMajorCategoryRequirements =
              normalizedPlan.categoryRequirements;
            scrapedMajorTotalCredits = normalizedPlan.totalDegreeCredits;
          } catch (planErr) {
            console.warn(`⚠️ تعذر جلب صفحة الخطة الدراسية: ${planErr.message}`);
          }

          const parsedTranscript = this.transcriptParser.parseTranscriptTables({
            semesterTables,
            parsedGpa,
            scrapedExams,
            scrapedPlanCourses,
            parsedExemptionData: parseExemptionExamRows(scrapedExams),
          });

          const {
            passedCourseIds,
            registeredCourseIds,
            failedCourseIds,
            courseGrades,
            structuredSemesters,
            exemptionExams,
          } = parsedTranscript;

          // 4. Match with Major Curriculum Plan & Persist
          const curriculum =
            await this.curriculumBuilder.buildCohortCurriculumAndPersist({
              actualStudentId,
              resolvedCohort,
              majorName,
              college,
              scrapedDegree,
              structuredSemesters,
              scrapedPlanCourses,
              scrapedPlanSource,
              scrapedMajorCategoryRequirements,
              scrapedMajorTotalCredits,
              passedCourseIds,
              registeredCourseIds,
              failedCourseIds,
              courseGrades,
              parsedGpa,
              isLiveEdugate: true,
            });

          majorName = curriculum.majorName;
          college = curriculum.college;

          // 5. Build Enrolled Courses with Section Details from DB
          const enrolledCourses = [];
          const dbCourses = await this.getCourses({
            codes: Array.from(registeredCourseIds),
          });
          const dbCourseMap = new Map(dbCourses.map((c) => [c.code, c]));

          for (const regCode of registeredCourseIds) {
            const match = dbCourseMap.get(regCode);
            const planCourse = curriculum.coursesWithStatus.find(
              (c) => c.code === regCode,
            );
            const courseName = match?.name || planCourse?.name || regCode;

            if (
              match &&
              Array.isArray(match.sections) &&
              match.sections.length > 0
            ) {
              const sec = match.sections[0];
              enrolledCourses.push({
                code: regCode,
                name: courseName,
                sec: sec.sec || "1",
                instructor: sec.instructor,
                room: sec.room,
                building: sec.building,
                blocks: sec.blocks || [],
              });
            } else {
              enrolledCourses.push({
                code: regCode,
                name: courseName,
                sec: "1",
                blocks: [],
              });
            }
          }

          // 6. Scrape Academic Transactions & Financial Records
          let liveTransactions = [];
          try {
            await navigateEdugateSection(page, {
              menuSelectors: [
                'a:has-text("الحركات الأكاديمية")',
                'a:has-text("حركات أكاديمية")',
                'a[href*="academicTransactions"]',
                'a[href*="transaction"]',
              ],
              urls: EDUGATE_TRANSACTIONS_URLS,
              label: "الحركات الأكاديمية",
            });

            liveTransactions = await page.evaluate(domExtractTransactions);
          } catch {}

          if (!liveTransactions || liveTransactions.length === 0) {
            liveTransactions = [];
          }

          const liveFinancial = {
            balance: financialBalance || "0 دائن",
            currency: "دينار أردني (JOD)",
            totalDebit: null,
            totalCredit: null,
            payments: [],
            hasPortalData: false,
          };

          try {
            await navigateEdugateSection(page, {
              menuSelectors: [
                'a:has-text("السجل المالي")',
                'a:has-text("البيانات المالية")',
                'a:has-text("حساب الطالب")',
                'a[href*="financial"]',
              ],
              urls: EDUGATE_FINANCIAL_URLS,
              label: "السجل المالي",
            });

            const extractedFin = await page.evaluate(
              domExtractFinancialPayments,
            );

            if (extractedFin && extractedFin.length > 0) {
              liveFinancial.payments = extractedFin;
              liveFinancial.hasPortalData = true;
            }
          } catch {}

          if (
            !studentName ||
            studentName.includes("رقم") ||
            studentName.length < 3
          ) {
            studentName = `طالب جامعي (${maskStudentId(actualStudentId)})`;
          }

          const record = {
            studentId: actualStudentId,
            studentName,
            cohortYear: resolvedCohort,
            majorId: curriculum.cleanMajorKey,
            majorName,
            college: curriculum.cleanMajorRecord.college,
            degree: curriculum.resolvedDegree,
            academicStatus: academicStatus || "منتظم",
            academicAdvisor: academicAdvisor || "غير محدد",
            academicWarning: academicWarning || "لا يوجد",
            currentSemester: currentSemester || "الفصل الحالي",
            financialBalance: financialBalance || "0",
            earnedCredits: curriculum.earnedCredits,
            totalCredits: curriculum.finalTotalCredits,
            planSource:
              curriculum.planSource ||
              scrapedPlanSource ||
              (curriculum.coursesWithStatus.length > 0
                ? EDUGATE_LIVE_CURRICULUM_SOURCE
                : undefined),
            gpa: curriculum.gpa,
            courseGrades,
            planCourses: curriculum.coursesWithStatus,
            passedCourseIds: Array.from(passedCourseIds),
            registeredCourseIds: Array.from(registeredCourseIds),
            failedCourseIds: Array.from(failedCourseIds),
            remainingCourseIds: curriculum.coursesWithStatus
              .filter((c) => c.status === "remaining")
              .map((c) => c.id),
            enrolledCourses,
            semesters: structuredSemesters,
            transactions: liveTransactions,
            financial: liveFinancial,
            exemptionExams,
            categoryRequirements: curriculum.calculatedCategoryReqs,
            isLiveEdugate: true,
            lastSyncedAt: new Date().toISOString(),
          };

          if (rawPassword) {
            record.authHash = await hashStudentPassword(rawPassword);
          }

          return record;
        },
      );

      this.saveStudentRecord(studentRecord.studentId, studentRecord);
      if (normId !== studentRecord.studentId) {
        this.saveStudentRecord(normId, studentRecord);
      }

      console.log(
        `✅ تمت مزامنة الطالب (${maskStudentId(studentRecord.studentId)}) بنجاح: ${studentRecord.passedCourseIds.length} مادة مجتازة، ${studentRecord.registeredCourseIds.length} مسجلة حالياً، معدل: ${studentRecord.gpa}.`,
      );

      this.circuitBreaker.recordSuccess();
      return studentRecord;
    } catch (err) {
      this.circuitBreaker.recordFailure(err);
      console.error(
        `⚠️ خطأ أثناء مزامنة بيانات الطالب (${maskStudentId(normId)}): ${err.message}`,
      );

      const isAuthError =
        err.message?.includes("بيانات الدخول غير صحيحة") ||
        err.message?.includes("كلمة المرور") ||
        err.message?.includes("اسم المستخدم") ||
        err.message?.includes("الرقم الجامعي");

      if (isAuthError) {
        throw err;
      }

      const existingSaved = this.getStudentRecord(normId);
      if (
        existingSaved &&
        existingSaved.isLiveEdugate &&
        isVerifiedEdugatePlanSource(existingSaved.planSource) &&
        Array.isArray(existingSaved.planCourses) &&
        existingSaved.planCourses.length > 0
      ) {
        if (
          rawPassword &&
          existingSaved.authHash &&
          !(await verifyStudentPassword(rawPassword, existingSaved.authHash))
        ) {
          throw new Error(
            "بيانات الدخول غير صحيحة. يرجى التأكد من اسم المستخدم أو الرقم الجامعي وكلمة المرور.",
          );
        }
        console.log(
          `📦 استرجاع آخر نسخة محفوظة للطالب (${maskStudentId(normId)}) من قاعدة البيانات.`,
        );
        return {
          ...existingSaved,
          note: "تعذر الاتصال المباشر بالبوابة حالياً؛ تم تحميل آخر بيانات معتمدة تم سحبها لسجلك الأكاديمي.",
          fromCache: true,
        };
      }

      if (isDemoMode) {
        const fallback = this.demoProfileGenerator.generateDemoProfile(normId);
        fallback.note =
          "تم تفعيل الخطة المعتمدة للدفعة وحساب المواد المنجزة احتياطياً.";
        this.saveStudentRecord(normId, fallback);
        return fallback;
      }

      throw new Error(
        `تعذر استكمال سحب البيانات من بوابة الطالب: ${err.message}`,
      );
    }
  }
}
