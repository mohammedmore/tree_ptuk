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
 * Shared Playwright browser pool with active-context refcounting,
 * concurrent launch deduplication, lazy Playwright loading, and per-student mutexes.
 */
export class EdugateBrowserPool {
  /**
   * @param {object} [options]
   * @param {{ launch: Function }} [options.launcher]
   * @param {number} [options.idleTimeoutMs=180000]
   * @param {number} [options.defaultTimeoutMs=25000]
   * @param {number} [options.maxConcurrentContexts=3]
   * @param {number} [options.acquireQueueTimeoutMs=30000]
   */
  constructor({
    launcher = null,
    idleTimeoutMs = 3 * 60 * 1000,
    defaultTimeoutMs = 25000,
    maxConcurrentContexts = Number(
      process.env.EDUGATE_MAX_CONCURRENT_CONTEXTS,
    ) || (process.env.NODE_ENV === "production" ? 1 : 3),
    acquireQueueTimeoutMs = 30000,
  } = {}) {
    this.launcher = launcher;
    this.idleTimeoutMs = idleTimeoutMs;
    this.defaultTimeoutMs = defaultTimeoutMs;
    this.maxConcurrentContexts = Math.max(
      1,
      Math.floor(Number(maxConcurrentContexts) || 3),
    );
    this.acquireQueueTimeoutMs = acquireQueueTimeoutMs;
    this.browser = null;
    this.launchPromise = null;
    this.activeContexts = 0;
    this.contexts = new Set();
    this.releasedContexts = new WeakSet();
    this.idleTimer = null;
    this.studentLocks = new Map();
    this.waitQueue = [];
  }

  #acquireSlot() {
    if (this.activeContexts < this.maxConcurrentContexts) {
      this.activeContexts += 1;
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      const waiter = {
        resolve: () => {
          if (waiter.timer) clearTimeout(waiter.timer);
          resolve();
        },
        reject: (err) => {
          if (waiter.timer) clearTimeout(waiter.timer);
          reject(err);
        },
        timer: null,
      };

      if (
        Number.isFinite(this.acquireQueueTimeoutMs) &&
        this.acquireQueueTimeoutMs > 0
      ) {
        waiter.timer = setTimeout(() => {
          const idx = this.waitQueue.indexOf(waiter);
          if (idx !== -1) this.waitQueue.splice(idx, 1);
          const err = new Error(
            "الخادم مشغول حالياً بطلبات مزامنة أخرى، يرجى المحاولة بعد قليل.",
          );
          err.statusCode = 503;
          reject(err);
        }, this.acquireQueueTimeoutMs);
        if (waiter.timer.unref) waiter.timer.unref();
      }

      this.waitQueue.push(waiter);
    });
  }

  #releaseSlot() {
    const nextWaiter = this.waitQueue.shift();
    if (nextWaiter) {
      // Transfer the active slot directly to the next queued waiter
      nextWaiter.resolve();
      return;
    }
    this.activeContexts = Math.max(0, this.activeContexts - 1);
    this.#scheduleIdleTimerIfZero();
  }

  async #getLauncher() {
    if (this.launcher) return this.launcher;
    const pw = await import("playwright");
    return pw.chromium;
  }

  #clearIdleTimer() {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  #scheduleIdleTimerIfZero() {
    this.#clearIdleTimer();
    if (
      this.activeContexts === 0 &&
      this.waitQueue.length === 0 &&
      !this.launchPromise &&
      this.browser &&
      Number.isFinite(this.idleTimeoutMs) &&
      this.idleTimeoutMs > 0
    ) {
      this.idleTimer = setTimeout(() => {
        void this.closeAll();
      }, this.idleTimeoutMs);
      if (this.idleTimer.unref) {
        this.idleTimer.unref();
      }
    }
  }

  /**
   * Acquires or launches the shared Chromium browser instance,
   * deduplicating concurrent launch calls.
   * @param {{ headless?: boolean }} [options]
   */
  async acquireBrowser({ headless = true } = {}) {
    this.#clearIdleTimer();

    if (
      this.browser &&
      (typeof this.browser.isConnected !== "function" ||
        this.browser.isConnected())
    ) {
      return this.browser;
    }

    if (!this.launchPromise) {
      this.launchPromise = (async () => {
        const launcher = await this.#getLauncher();
        const launched = await launcher.launch({
          headless,
          args: DEFAULT_LAUNCH_ARGS,
        });
        this.browser = launched;
        return launched;
      })().finally(() => {
        this.launchPromise = null;
      });
    }

    return this.launchPromise;
  }

  /**
   * Acquires an isolated, refcounted BrowserContext + Page from the pool.
   * Enforces maxConcurrentContexts to protect container memory from Chromium OOM.
   * @param {{ headless?: boolean, timeoutMs?: number, blockMedia?: boolean }} [options]
   */
  async acquireContext({
    headless = true,
    timeoutMs = this.defaultTimeoutMs,
    blockMedia = true,
  } = {}) {
    this.#clearIdleTimer();
    await this.#acquireSlot();

    let context = null;
    try {
      const browser = await this.acquireBrowser({ headless });
      context = await browser.newContext({
        locale: "ar-PS",
        userAgent: DEFAULT_USER_AGENT,
      });

      if (typeof context.setDefaultTimeout === "function") {
        context.setDefaultTimeout(timeoutMs);
      }

      if (blockMedia && typeof context.route === "function") {
        await context.route("**/*", (route) => {
          const type = route.request().resourceType();
          if (type === "image" || type === "media" || type === "font") {
            return route.abort();
          }
          return route.continue();
        });
      }

      const page = await context.newPage();
      this.contexts.add(context);
      return { browser, context, page };
    } catch (err) {
      if (context) {
        this.releasedContexts.add(context);
        this.contexts.delete(context);
        if (typeof context.close === "function") {
          await context.close().catch(() => {});
        }
      }
      this.#releaseSlot();
      throw err;
    }
  }

  /**
   * Releases a pooled BrowserContext idempotently (double-release safe).
   * @param {import('playwright').BrowserContext | null | undefined} context
   */
  async releaseContext(context) {
    if (!context || this.releasedContexts.has(context)) {
      return;
    }
    this.releasedContexts.add(context);
    this.contexts.delete(context);

    try {
      if (typeof context.close === "function") {
        await context.close().catch(() => {});
      }
    } finally {
      this.#releaseSlot();
    }
  }

  /**
   * Executes a callback with an automatically released BrowserContext + Page.
   * @template T
   * @param {(page: import('playwright').Page, handle: { browser: any, context: any, page: any }) => Promise<T>} fn
   * @param {{ headless?: boolean, timeoutMs?: number, blockMedia?: boolean }} [options]
   * @returns {Promise<T>}
   */
  async withContext(fn, options = {}) {
    const handle = await this.acquireContext(options);
    try {
      return await fn(handle.page, handle);
    } finally {
      await this.releaseContext(handle.context);
    }
  }

  /**
   * Serializes operations targeting the same studentId while allowing
   * different students to execute concurrently.
   * @template T
   * @param {string | number} studentId
   * @param {() => Promise<T>} fn
   * @returns {Promise<T>}
   */
  async withStudentLock(studentId, fn) {
    const normId = String(studentId || "")
      .trim()
      .toLowerCase();
    if (!normId) {
      return fn();
    }

    const prev = this.studentLocks.get(normId) || Promise.resolve();
    const tail = prev.catch(() => {}).then(() => fn());

    this.studentLocks.set(normId, tail);

    try {
      return await tail;
    } finally {
      if (this.studentLocks.get(normId) === tail) {
        this.studentLocks.delete(normId);
      }
    }
  }

  /**
   * Serializes per studentId and runs inside a refcounted pooled BrowserContext.
   * @template T
   * @param {string | number} studentId
   * @param {(page: import('playwright').Page, handle: { browser: any, context: any, page: any }) => Promise<T>} fn
   * @param {{ headless?: boolean, timeoutMs?: number, blockMedia?: boolean }} [options]
   * @returns {Promise<T>}
   */
  async withStudentContext(studentId, fn, options = {}) {
    return this.withStudentLock(studentId, () => this.withContext(fn, options));
  }

  /**
   * Closes all active contexts and the shared browser instance.
   */
  async closeAll() {
    this.#clearIdleTimer();

    const pendingWaiters = this.waitQueue.splice(0, this.waitQueue.length);
    for (const waiter of pendingWaiters) {
      waiter.reject(new Error("تم إغلاق متصفح المزامنة مؤقتاً."));
    }

    if (this.launchPromise) {
      await this.launchPromise.catch(() => {});
    }

    const activeList = Array.from(this.contexts);
    this.contexts.clear();
    for (const ctx of activeList) {
      this.releasedContexts.add(ctx);
      if (typeof ctx.close === "function") {
        await ctx.close().catch(() => {});
      }
    }
    this.activeContexts = 0;

    if (this.browser) {
      const browserRef = this.browser;
      this.browser = null;
      if (typeof browserRef.close === "function") {
        await browserRef.close().catch(() => {});
      }
    }
  }

  getStats() {
    return {
      hasBrowser: Boolean(this.browser),
      isConnected: Boolean(
        this.browser &&
        (typeof this.browser.isConnected !== "function" ||
          this.browser.isConnected()),
      ),
      activeContexts: this.activeContexts,
      maxConcurrentContexts: this.maxConcurrentContexts,
      queuedRequests: this.waitQueue.length,
      pendingStudentLocks: this.studentLocks.size,
    };
  }
}

export const edugateBrowserPool = new EdugateBrowserPool();

export async function closeSharedBrowser() {
  await edugateBrowserPool.closeAll();
}
