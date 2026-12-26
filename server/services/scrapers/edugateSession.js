import { edugateBrowserPool } from "./edugateBrowserPool.js";

const DEFAULT_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

const DEFAULT_LAUNCH_ARGS = [
  "--no-sandbox",
  "--disable-setuid-sandbox",
  "--disable-dev-shm-usage",
  "--disable-gpu",
  "--no-zygote",
  "--disable-extensions",
  "--disable-background-networking",
  "--disable-default-apps",
  "--disable-sync",
  "--disable-translate",
  "--mute-audio",
  "--no-first-run",
  "--renderer-process-limit=1",
  "--js-flags=--max-old-space-size=192",
];

/**
 * Manages a Playwright browser session for PTUK Edugate interactions.
 * Defaults to acquiring a refcounted context from `edugateBrowserPool`, while
 * supporting leak-safe isolated browsers or injected launchers (for tests).
 */
export class EdugateSession {
  constructor({
    headless = true,
    timeoutMs = 25000,
    usePool = true,
    isolatedBrowser = false,
    launcher = null,
    blockMedia = true,
  } = {}) {
    this.headless = headless;
    this.timeoutMs = timeoutMs;
    this.usePool = Boolean(usePool && !isolatedBrowser && !launcher);
    this.isolatedBrowser = Boolean(isolatedBrowser);
    this.launcher = launcher;
    this.blockMedia = blockMedia;
    this.browser = null;
    this.context = null;
    this.page = null;
    this._pooled = false;
  }

  async open() {
    if (this.usePool) {
      const handle = await edugateBrowserPool.acquireContext({
        headless: this.headless,
        timeoutMs: this.timeoutMs,
        blockMedia: this.blockMedia,
      });
      this.browser = handle.browser;
      this.context = handle.context;
      this.page = handle.page;
      this._pooled = true;
      return this;
    }

    try {
      const launcher = this.launcher || (await import("playwright")).chromium;
      this.browser = await launcher.launch({
        headless: this.headless,
        args: DEFAULT_LAUNCH_ARGS,
      });

      this.context = await this.browser.newContext({
        locale: "ar-PS",
        userAgent: DEFAULT_USER_AGENT,
      });
      if (typeof this.context.setDefaultTimeout === "function") {
        this.context.setDefaultTimeout(this.timeoutMs);
      }

      if (this.blockMedia && typeof this.context.route === "function") {
        // Filter heavy media to minimize bandwidth and accelerate PrimeFaces interactions
        await this.context.route("**/*", (route) => {
          const type = route.request().resourceType();
          if (type === "image" || type === "media" || type === "font") {
            return route.abort();
          }
          return route.continue();
        });
      }

      this.page = await this.context.newPage();
      this._pooled = false;
      return this;
    } catch (err) {
      await this.close();
      throw err;
    }
  }

  async close() {
    if (this._pooled) {
      const ctx = this.context;
      this.page = null;
      this.context = null;
      this.browser = null;
      this._pooled = false;
      if (ctx) {
        await edugateBrowserPool.releaseContext(ctx);
      }
      return;
    }

    this.page = null;
    if (this.context) {
      const ctx = this.context;
      this.context = null;
      if (typeof ctx.close === "function") {
        await ctx.close().catch(() => {});
      }
    }
    if (this.browser) {
      const browserRef = this.browser;
      this.browser = null;
      if (typeof browserRef.close === "function") {
        await browserRef.close().catch(() => {});
      }
    }
  }
}

/**
 * Executes a function within a guaranteed browser session lifecycle.
 * Serializes per `options.studentId` when provided.
 *
 * @template T
 * @param {(page: import('playwright').Page, session: EdugateSession) => Promise<T>} fn
 * @param {object} [options]
 * @returns {Promise<T>}
 */
export async function withSession(fn, options = {}) {
  const run = async () => {
    const session = new EdugateSession(options);
    try {
      await session.open();
      return await fn(session.page, session);
    } finally {
      await session.close();
    }
  };

  return options.studentId
    ? edugateBrowserPool.withStudentLock(options.studentId, run)
    : run();
}

/**
 * Waits for PrimeFaces AJAX queue and active jQuery XHRs to become idle.
 *
 * @param {import('playwright').Page} page
 * @param {number} [timeout=15000]
 * @returns {Promise<void>}
 */
export async function waitForPrimeFacesIdle(page, timeout = 15000) {
  try {
    await page.waitForFunction(
      () => {
        const pf = window.PrimeFaces;
        const pfIdle =
          !pf ||
          !pf.ajax ||
          !pf.ajax.Queue ||
          pf.ajax.Queue.isEmpty() !== false;
        const jqIdle = !window.jQuery || window.jQuery.active === 0;
        return pfIdle && jqIdle;
      },
      null,
      { timeout },
    );
  } catch {
    // If timeout or PrimeFaces not present, proceed safely
  }
}
