/**
 * PTUK Planner — Edugate Sync (Manifest V3 Service Worker)
 * Coordinates extraction from the student's authenticated Edugate tab on explicit click,
 * sends the structured academic data to tree-ptuk-red.vercel.app, and opens the planner
 * with a short-lived single-use handoff code.
 */

const PLANNER_ORIGIN = "https://tree-ptuk-red.vercel.app";

async function openOrReusePlannerTab(targetUrl) {
  const tabs = await chrome.tabs.query({});
  const existing = tabs.find(
    (t) => typeof t.url === "string" && t.url.startsWith(PLANNER_ORIGIN),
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
    throw new Error(
      "تعذر قراءة بيانات صفحة بوابة الطالب. أعد تحميل الصفحة وحاول مجدداً.",
    );
  }
  if (extracted.error) {
    throw new Error(extracted.error);
  }

  const response = await fetch(`${PLANNER_ORIGIN}/api/student/import-extension`, {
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

  const targetUrl = `${PLANNER_ORIGIN}/?ext_import=${encodeURIComponent(data.handoffCode)}`;
  await openOrReusePlannerTab(targetUrl);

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
      try {
        const [activeTab] = await chrome.tabs.query({
          active: true,
          currentWindow: true,
        });
        const stored = await chrome.storage.local.get("lastSyncSummary");
        sendResponse({
          ok: true,
          isOnEdugate: Boolean(
            typeof activeTab?.url === "string" &&
              activeTab.url.startsWith("https://edugate.ptuk.edu.ps/"),
          ),
          activeUrl: activeTab?.url || "",
          lastSyncSummary: stored.lastSyncSummary || null,
        });
      } catch (err) {
        sendResponse({
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "تعذر فحص حالة التبويب الحالي.",
        });
      }
    })();
    return true;
  }

  if (message?.type === "PTUK_CLEAR_SUMMARY") {
    (async () => {
      await chrome.storage.local.remove("lastSyncSummary");
      sendResponse({ ok: true });
    })();
    return true;
  }

  return false;
});
