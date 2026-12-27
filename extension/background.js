/**
 * PTUK Edugate Sync — Manifest V3 Service Worker
 * Coordinates extraction from the student's authenticated Edugate tab,
 * sends the structured DOM payload to tree-ptuk, and opens the planner
 * with a short-lived single-use handoff code.
 */

const DEFAULT_PLANNER_URL = "https://tree-ptuk.onrender.com";

async function getPlannerBaseUrl() {
  const { plannerBaseUrl } = await chrome.storage.local.get("plannerBaseUrl");
  const raw =
    typeof plannerBaseUrl === "string" && plannerBaseUrl.trim()
      ? plannerBaseUrl.trim()
      : DEFAULT_PLANNER_URL;
  return raw.replace(/\/+$/, "");
}

async function openOrReusePlannerTab(targetUrl, baseOrigin) {
  const tabs = await chrome.tabs.query({});
  const existing = tabs.find(
    (t) => typeof t.url === "string" && t.url.startsWith(baseOrigin),
  );
  if (existing && typeof existing.id === "number") {
    await chrome.tabs.update(existing.id, { url: targetUrl, active: true });
    if (typeof existing.windowId === "number") {
      await chrome.windows.update(existing.windowId, { focused: true });
    }
    return existing.id;
  }
  const created = await chrome.tabs.create({ url: targetUrl, active: true });
  return created.id;
}

async function runEdugateSync() {
  const [activeTab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });

  if (
    !activeTab ||
    typeof activeTab.id !== "number" ||
    typeof activeTab.url !== "string" ||
    !activeTab.url.startsWith("https://edugate.ptuk.edu.ps/")
  ) {
    throw new Error(
      "يرجى فتح بوابة خضوري (edugate.ptuk.edu.ps) وتسجيل الدخول أولاً، ثم الضغط على زر المزامنة.",
    );
  }

  const results = await chrome.scripting.executeScript({
    target: { tabId: activeTab.id },
    files: ["extractor.js"],
  });

  const extracted = results?.[0]?.result;
  if (!extracted) {
    throw new Error("تعذر قراءة بيانات صفحة بوابة الطالب. أعد تحميل الصفحة وحاول مجدداً.");
  }
  if (extracted.error) {
    throw new Error(extracted.error);
  }

  const plannerBase = await getPlannerBaseUrl();
  const response = await fetch(`${plannerBase}/api/student/import-extension`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(extracted.payload),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success || !data?.handoffCode) {
    throw new Error(
      data?.error ||
        `تعذر إرسال البيانات إلى مخطط خضوري (HTTP ${response.status}).`,
    );
  }

  const summary = {
    ...data.summary,
    syncedAt: new Date().toISOString(),
  };
  await chrome.storage.local.set({ lastSyncSummary: summary });

  const targetUrl = `${plannerBase}/?ext_import=${encodeURIComponent(data.handoffCode)}`;
  await openOrReusePlannerTab(targetUrl, plannerBase);

  return { ok: true, summary };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "PTUK_START_SYNC") {
    (async () => {
      try {
        const result = await runEdugateSync();
        sendResponse(result);
      } catch (err) {
        sendResponse({
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "حدث خطأ غير متوقع أثناء المزامنة.",
        });
      }
    })();
    return true;
  }

  if (message?.type === "PTUK_GET_STATE") {
    (async () => {
      const [activeTab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      const stored = await chrome.storage.local.get([
        "plannerBaseUrl",
        "lastSyncSummary",
      ]);
      sendResponse({
        ok: true,
        isOnEdugate: Boolean(
          typeof activeTab?.url === "string" &&
            activeTab.url.startsWith("https://edugate.ptuk.edu.ps/"),
        ),
        activeUrl: activeTab?.url || "",
        plannerBaseUrl: stored.plannerBaseUrl || DEFAULT_PLANNER_URL,
        lastSyncSummary: stored.lastSyncSummary || null,
      });
    })();
    return true;
  }

  if (message?.type === "PTUK_SET_PLANNER_URL") {
    (async () => {
      const raw = String(message.url || "").trim().replace(/\/+$/, "");
      if (
        raw &&
        !raw.startsWith("https://tree-ptuk.onrender.com") &&
        !raw.startsWith("http://localhost:3001") &&
        !raw.startsWith("http://127.0.0.1:3001")
      ) {
        sendResponse({
          ok: false,
          error: "عنوان الخادم غير مدعوم في صلاحيات الإضافة.",
        });
        return;
      }
      await chrome.storage.local.set({
        plannerBaseUrl: raw || DEFAULT_PLANNER_URL,
      });
      sendResponse({ ok: true, plannerBaseUrl: raw || DEFAULT_PLANNER_URL });
    })();
    return true;
  }

  return false;
});
