/**
 * PTUK Planner — Edugate Sync (Manifest V3 Service Worker)
 * - Student sync: extracts authenticated Edugate academic record/plan.
 * - Admin 1-Click Sections Sync: extracts ALL offered course sections from the
 *   admin's live Edugate tab (Cloudflare-compatible) and uploads them directly
 *   to Supabase along with `catalog_metadata.last_synced_at`.
 */

const PLANNER_ORIGIN = "https://tree-ptuk-red.vercel.app";
const ADMIN_CONFIG_KEY = "adminSupabaseConfig";
const ADMIN_LAST_SYNC_KEY = "lastAdminSectionsSync";
const UPLOAD_COURSE_BATCH_SIZE = 120;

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

function buildSupabaseHeaders(serviceRoleKey, extra = {}) {
  return {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    "Content-Type": "application/json",
    Accept: "application/json",
    ...extra,
  };
}

function chunkArray(items, size) {
  const out = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

function notifyPopupProgress(payload) {
  try {
    chrome.runtime.sendMessage({
      type: "PTUK_ADMIN_SYNC_PROGRESS",
      ...payload,
    });
  } catch {
    // Popup closed
  }
}

async function uploadBatchViaRpc(supabaseUrl, serviceRoleKey, courseBatch) {
  const p_courses = courseBatch.map((c) => ({
    code: c.code,
    name: c.name,
    type: c.type || "عام",
  }));
  const p_sections = courseBatch.flatMap((c) =>
    c.sections.map((s) => ({
      course_code: c.code,
      sec_number: s.sec,
      instructor: s.instructor || "",
      room: s.room || "",
      building: s.building || "غير محدد",
      status: s.status || "",
    })),
  );
  const p_blocks = courseBatch.flatMap((c) =>
    c.sections.flatMap((s) =>
      s.blocks.flatMap((b) =>
        b.days.map((day) => ({
          course_code: c.code,
          sec_number: s.sec,
          day,
          start_hour: b.start,
          end_hour: b.end,
          raw_time: b.rawTime || "",
        })),
      ),
    ),
  );

  const res = await fetch(`${supabaseUrl}/rest/v1/rpc/sync_catalog_atomic`, {
    method: "POST",
    headers: buildSupabaseHeaders(serviceRoleKey),
    body: JSON.stringify({ p_courses, p_sections, p_blocks }),
  });

  if (res.status === 404) {
    return { rpcMissing: true };
  }

  const data = await res.json().catch(() => null);
  if (!res.ok || data?.success === false) {
    throw new Error(
      data?.error || data?.message || `فشل رفع الدفعة إلى Supabase (HTTP ${res.status}).`,
    );
  }
  return { rpcMissing: false };
}

async function uploadBatchViaRestTables(supabaseUrl, serviceRoleKey, courseBatch) {
  const coursesData = courseBatch.map((c) => ({
    code: c.code,
    name: c.name,
    type: c.type || "عام",
  }));
  const sectionsData = courseBatch.flatMap((c) =>
    c.sections.map((s) => ({
      course_code: c.code,
      sec_number: s.sec,
      instructor: s.instructor || "",
      room: s.room || "",
      building: s.building || "غير محدد",
      status: s.status || "",
    })),
  );

  // 1. Upsert courses
  const coursesRes = await fetch(
    `${supabaseUrl}/rest/v1/courses?on_conflict=code`,
    {
      method: "POST",
      headers: buildSupabaseHeaders(serviceRoleKey, {
        Prefer: "resolution=merge-duplicates,return=minimal",
      }),
      body: JSON.stringify(coursesData),
    },
  );
  if (!coursesRes.ok) {
    const errText = await coursesRes.text().catch(() => "");
    throw new Error(`فشل حفظ المساقات (HTTP ${coursesRes.status}): ${errText}`);
  }

  // 2. Upsert sections and return IDs
  const sectionsRes = await fetch(
    `${supabaseUrl}/rest/v1/sections?on_conflict=course_code,sec_number&select=id,course_code,sec_number`,
    {
      method: "POST",
      headers: buildSupabaseHeaders(serviceRoleKey, {
        Prefer: "resolution=merge-duplicates,return=representation",
      }),
      body: JSON.stringify(sectionsData),
    },
  );
  if (!sectionsRes.ok) {
    const errText = await sectionsRes.text().catch(() => "");
    throw new Error(`فشل حفظ الشعب (HTTP ${sectionsRes.status}): ${errText}`);
  }
  const sectionRows = await sectionsRes.json();
  if (!Array.isArray(sectionRows) || sectionRows.length === 0) return;

  // 3. Delete old blocks for these section IDs
  const idList = sectionRows.map((r) => r.id).join(",");
  const delRes = await fetch(
    `${supabaseUrl}/rest/v1/section_blocks?section_id=in.(${idList})`,
    {
      method: "DELETE",
      headers: buildSupabaseHeaders(serviceRoleKey, {
        Prefer: "return=minimal",
      }),
    },
  );
  if (!delRes.ok) {
    const errText = await delRes.text().catch(() => "");
    throw new Error(`فشل تحديث المواعيد القديمة (HTTP ${delRes.status}): ${errText}`);
  }

  // 4. Insert fresh blocks
  const idByKey = new Map(
    sectionRows.map((r) => [`${r.course_code}\u0000${r.sec_number}`, r.id]),
  );
  const blocksData = courseBatch.flatMap((c) =>
    c.sections.flatMap((s) => {
      const sectionId = idByKey.get(`${c.code}\u0000${s.sec}`);
      if (!sectionId) return [];
      return s.blocks.flatMap((b) =>
        b.days.map((day) => ({
          section_id: sectionId,
          day,
          start_hour: b.start,
          end_hour: b.end,
          raw_time: b.rawTime || "",
        })),
      );
    }),
  );

  if (blocksData.length > 0) {
    for (const blockChunk of chunkArray(blocksData, 500)) {
      const insRes = await fetch(`${supabaseUrl}/rest/v1/section_blocks`, {
        method: "POST",
        headers: buildSupabaseHeaders(serviceRoleKey, {
          Prefer: "return=minimal",
        }),
        body: JSON.stringify(blockChunk),
      });
      if (!insRes.ok) {
        const errText = await insRes.text().catch(() => "");
        throw new Error(`فشل حفظ مواعيد الشعب (HTTP ${insRes.status}): ${errText}`);
      }
    }
  }
}

async function runAdminSectionsSync(branch = "1") {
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
      "يرجى فتح بوابة خضوري (edugate.ptuk.edu.ps) وتسجيل الدخول أولاً ثم الضغط على زر تحديث الشعب.",
    );
  }

  const stored = await chrome.storage.local.get(ADMIN_CONFIG_KEY);
  const config = stored?.[ADMIN_CONFIG_KEY];
  const supabaseUrl = String(config?.supabaseUrl || "").trim().replace(/\/+$/, "");
  const serviceRoleKey = String(config?.serviceRoleKey || "").trim();

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "يرجى إدخال رابط Supabase ومفتاح Service Role في قسم «إعدادات Supabase» أولاً (مرة واحدة فقط).",
    );
  }

  // 1. Inject sectionsExtractor.js and execute full pagination inside the authenticated Edugate tab
  await chrome.scripting.executeScript({
    target: { tabId: activeTab.id },
    files: ["sectionsExtractor.js"],
  });

  const execResults = await chrome.scripting.executeScript({
    target: { tabId: activeTab.id },
    func: (selectedBranch) => window.__PTUK_EXTRACT_ALL_SECTIONS__(selectedBranch),
    args: [String(branch || "1")],
  });

  const extracted = execResults?.[0]?.result;
  if (!extracted || !extracted.ok || !Array.isArray(extracted.catalog)) {
    throw new Error(
      extracted?.error || "تعذر سحب الشعب من بوابة خضوري. تأكد من تسجيل الدخول.",
    );
  }

  const { catalog, stats } = extracted;
  const batches = chunkArray(catalog, UPLOAD_COURSE_BATCH_SIZE);
  let useRestFallback = false;

  for (let i = 0; i < batches.length; i += 1) {
    notifyPopupProgress({
      stage: "uploading",
      batchIndex: i + 1,
      totalBatches: batches.length,
      totalCourses: stats.totalCourses,
      totalSections: stats.totalSections,
    });

    if (!useRestFallback) {
      const rpcResult = await uploadBatchViaRpc(
        supabaseUrl,
        serviceRoleKey,
        batches[i],
      );
      if (rpcResult.rpcMissing) {
        useRestFallback = true;
        await uploadBatchViaRestTables(supabaseUrl, serviceRoleKey, batches[i]);
      }
    } else {
      await uploadBatchViaRestTables(supabaseUrl, serviceRoleKey, batches[i]);
    }
  }

  // 2. Record exact last-updated timestamp in catalog_metadata
  const syncedAt = new Date().toISOString();
  let metadataWarning = null;
  try {
    const metaRes = await fetch(
      `${supabaseUrl}/rest/v1/catalog_metadata?on_conflict=id`,
      {
        method: "POST",
        headers: buildSupabaseHeaders(serviceRoleKey, {
          Prefer: "resolution=merge-duplicates,return=minimal",
        }),
        body: JSON.stringify({
          id: 1,
          last_synced_at: syncedAt,
          total_courses: stats.totalCourses,
          total_sections: stats.totalSections,
          total_blocks: stats.totalBlocks,
          synced_by: "chrome-extension-admin",
        }),
      },
    );
    if (!metaRes.ok) {
      metadataWarning =
        "تم رفع الشعب بنجاح، لكن تعذر تحديث جدول catalog_metadata (نفّذ supabase/catalog_metadata.sql مرة واحدة في Supabase).";
    }
  } catch {
    metadataWarning =
      "تم رفع الشعب بنجاح، لكن تعذر تحديث جدول catalog_metadata.";
  }

  const summary = {
    totalCourses: stats.totalCourses,
    totalSections: stats.totalSections,
    totalBlocks: stats.totalBlocks,
    pagesFetched: stats.pagesFetched,
    branch: String(branch || "1"),
    syncedAt,
    metadataWarning,
  };
  await chrome.storage.local.set({ [ADMIN_LAST_SYNC_KEY]: summary });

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

  if (message?.type === "PTUK_ADMIN_SYNC_SECTIONS") {
    (async () => {
      try {
        const result = await runAdminSectionsSync(message.branch || "1");
        sendResponse(result);
      } catch (err) {
        sendResponse({
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "حدث خطأ غير متوقع أثناء تحديث الشعب.",
        });
      }
    })();
    return true;
  }

  if (message?.type === "PTUK_SAVE_ADMIN_CONFIG") {
    (async () => {
      try {
        const supabaseUrl = String(message.supabaseUrl || "")
          .trim()
          .replace(/\/+$/, "");
        const serviceRoleKey = String(message.serviceRoleKey || "").trim();

        if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseUrl)) {
          throw new Error(
            "رابط Supabase غير صالح. يجب أن يكون بصيغة https://xxxx.supabase.co",
          );
        }
        if (serviceRoleKey.length < 20) {
          throw new Error("مفتاح Service Role غير صالح أو قصير جداً.");
        }

        await chrome.storage.local.set({
          [ADMIN_CONFIG_KEY]: { supabaseUrl, serviceRoleKey },
        });
        sendResponse({ ok: true });
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : "تعذر حفظ الإعدادات.",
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
        const stored = await chrome.storage.local.get([
          "lastSyncSummary",
          ADMIN_CONFIG_KEY,
          ADMIN_LAST_SYNC_KEY,
        ]);
        const adminConfig = stored?.[ADMIN_CONFIG_KEY];
        sendResponse({
          ok: true,
          isOnEdugate: Boolean(
            typeof activeTab?.url === "string" &&
              activeTab.url.startsWith("https://edugate.ptuk.edu.ps/"),
          ),
          activeUrl: activeTab?.url || "",
          lastSyncSummary: stored?.lastSyncSummary || null,
          hasAdminConfig: Boolean(
            adminConfig?.supabaseUrl && adminConfig?.serviceRoleKey,
          ),
          adminSupabaseUrl: adminConfig?.supabaseUrl || "",
          lastAdminSync: stored?.[ADMIN_LAST_SYNC_KEY] || null,
        });
      } catch {
        sendResponse({ ok: false, isOnEdugate: false });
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
