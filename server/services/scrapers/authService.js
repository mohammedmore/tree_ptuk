import dotenv from "dotenv";
import { withSession, waitForPrimeFacesIdle } from "./edugateSession.js";
import { SELECTORS } from "./selectors.js";

dotenv.config();

const DEFAULT_SCHEDULE_URL = SELECTORS.URLS.studentScheduleCourses;

/**
 * Authenticate to PTUK Edugate and return the browser session needed by the
 * JSF schedule scraper.
 *
 * @param {string} [customUsername]
 * @param {string} [customPassword]
 * @param {object} [options]
 * @returns {Promise<{ success: boolean, cookie: string, viewState: string }>}
 */
export async function authenticatePTUK(
  customUsername,
  customPassword,
  options = {},
) {
  const username = (customUsername || process.env.PTUK_USERNAME)?.trim();
  const password =
    customPassword !== undefined ? customPassword : process.env.PTUK_PASSWORD;

  if (!username || !password) {
    throw new Error("PTUK_USERNAME and PTUK_PASSWORD must be configured.");
  }

  const targetUrl = options.scheduleUrl || DEFAULT_SCHEDULE_URL;
  const sessionRunner = options.withSessionFn || withSession;

  return sessionRunner(
    async (page, session) => {
      try {
        await page.goto(targetUrl, {
          waitUntil: "domcontentloaded",
          timeout: 20000,
        });

        const passwordField = page
          .locator(SELECTORS.LOGIN.passwordInput)
          .first();
        if ((await passwordField.count()) > 0) {
          await page.fill(SELECTORS.LOGIN.usernameInput, username);
          await passwordField.fill(password);

          await Promise.all([
            page
              .waitForLoadState("domcontentloaded", { timeout: 15000 })
              .catch(() => {}),
            page.click(SELECTORS.LOGIN.submitButton),
          ]);
          await waitForPrimeFacesIdle(page, 15000);
          await page
            .waitForSelector(
              'input[type="password"], #contents\\:j_idt117_input, select[name*="j_idt117"], #contents\\:scheduleDtl_data',
              { timeout: 15000 },
            )
            .catch(() => {});

          if ((await page.locator('input[type="password"]').count()) > 0) {
            throw new Error(
              "PTUK Edugate did not accept the supplied credentials.",
            );
          }

          if (!page.url().includes("scheduleCourses")) {
            await page.goto(targetUrl, {
              waitUntil: "domcontentloaded",
              timeout: 15000,
            });
            await waitForPrimeFacesIdle(page, 10000);
          }
        }

        // 1. Select Branch dropdown (الدراسة النظامية - طولكرم = "1")
        const branchSelect = page.locator(
          '#contents\\:j_idt117_input, select[name*="j_idt117"]',
        );
        if ((await branchSelect.count()) > 0) {
          await branchSelect.selectOption({ index: 1 });
          await waitForPrimeFacesIdle(page, 10000);
        }

        const searchButton = page
          .locator(
            'button[id*="scheduleDtl"], button:has-text("بحث"), button:has-text("Search"), span:has-text("بحث")',
          )
          .first();

        if ((await searchButton.count()) > 0) {
          await searchButton.click();
        } else {
          await page.click('.ui-button[type="submit"]');
        }

        await waitForPrimeFacesIdle(page, 15000);
        await page
          .waitForSelector("#contents\\:scheduleDtl_data tr, table tbody tr", {
            timeout: 15000,
          })
          .catch(() => console.log("لم يتم العثور على جدول بعد البحث."));
        await page
          .waitForFunction(
            () =>
              Boolean(
                document
                  .querySelector('input[name="javax.faces.ViewState"]')
                  ?.getAttribute("value")
                  ?.trim(),
              ),
            null,
            { timeout: 10000 },
          )
          .catch(() => {});

        const context = session?.context || page.context();
        const sessionCookies = await context.cookies(targetUrl);
        const sessionCookie = sessionCookies.find(
          ({ name }) => name === "JSESSIONID",
        );

        if (!sessionCookie) {
          throw new Error(
            "PTUK Edugate did not provide a JSESSIONID session cookie.",
          );
        }

        const cookie = sessionCookies
          .map(({ name, value }) => `${name}=${value}`)
          .join("; ");

        const viewState = await page
          .locator(SELECTORS.LOGIN.viewState)
          .first()
          .getAttribute("value");

        if (!viewState?.trim()) {
          throw new Error(
            "Could not find javax.faces.ViewState on the schedule page.",
          );
        }

        return { success: true, cookie, viewState: viewState.trim() };
      } catch (error) {
        if (
          page &&
          process.env.NODE_ENV !== "production" &&
          process.env.DEBUG_SCREENSHOTS === "true"
        ) {
          try {
            await page.screenshot({
              path: "login-failed-debug.png",
              fullPage: true,
            });
          } catch (screenshotError) {
            console.error(
              "Could not save PTUK login debug screenshot:",
              screenshotError,
            );
          }
        }

        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`PTUK authentication failed: ${message}`, {
          cause: error,
        });
      }
    },
    { ...options, studentId: username },
  );
}

export default authenticatePTUK;
