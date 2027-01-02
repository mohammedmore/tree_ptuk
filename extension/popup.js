const statusBadge = document.getElementById("status-badge");
const adminConfigBadge = document.getElementById("admin-config-badge");
const contextMessage = document.getElementById("context-message");
const branchSelect = document.getElementById("branch-select");
const adminSyncBtn = document.getElementById("admin-sync-btn");
const openEdugateBtn = document.getElementById("open-edugate-btn");
const adminSettingsDetails = document.getElementById("admin-settings-details");
const supabaseUrlInput = document.getElementById("supabase-url-input");
const supabaseKeyInput = document.getElementById("supabase-key-input");
const saveAdminConfigBtn = document.getElementById("save-admin-config-btn");
const feedbackBox = document.getElementById("feedback-box");
const adminSummaryCard = document.getElementById("admin-summary-card");
const adminSummaryTime = document.getElementById("admin-summary-time");
const adminSummaryCourses = document.getElementById("admin-summary-courses");
const adminSummarySections = document.getElementById("admin-summary-sections");
const adminSummaryBlocks = document.getElementById("admin-summary-blocks");
const adminSummaryPages = document.getElementById("admin-summary-pages");

function showFeedback(message, type) {
  feedbackBox.textContent = message;
  feedbackBox.className = `feedback ${type}`;
}

function clearFeedback() {
  feedbackBox.textContent = "";
  feedbackBox.className = "feedback hidden";
}

function formatArabicTime(isoString) {
  if (!isoString) return "—";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "—";
  const hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const period = hours >= 12 ? "م" : "ص";
  const h12 = hours % 12 || 12;
  return `${d.getDate()}/${d.getMonth() + 1} • ${h12}:${minutes} ${period}`;
}

function renderAdminSummary(summary) {
  if (!summary) {
    adminSummaryCard.classList.add("hidden");
    return;
  }
  adminSummaryCard.classList.remove("hidden");
  adminSummaryTime.textContent = formatArabicTime(summary.syncedAt);
  adminSummaryCourses.textContent = String(summary.totalCourses ?? 0);
  adminSummarySections.textContent = String(summary.totalSections ?? 0);
  adminSummaryBlocks.textContent = String(summary.totalBlocks ?? 0);
  adminSummaryPages.textContent = String(summary.pagesFetched ?? 0);
}

async function refreshState() {
  try {
    const state = await chrome.runtime.sendMessage({ type: "PTUK_GET_STATE" });
    if (!state?.ok) return;

    renderAdminSummary(state.lastAdminSync);

    if (state.adminSupabaseUrl && !supabaseUrlInput.value) {
      supabaseUrlInput.value = state.adminSupabaseUrl;
    }

    if (state.hasAdminConfig) {
      adminConfigBadge.textContent = "جاهز للرفع";
      adminConfigBadge.className = "badge badge-ok";
    } else {
      adminConfigBadge.textContent = "أدخل Supabase";
      adminConfigBadge.className = "badge badge-warn";
      adminSettingsDetails.open = true;
    }

    if (state.isOnEdugate) {
      statusBadge.textContent = "متصل بـ Edugate";
      statusBadge.className = "badge badge-ok";
      contextMessage.textContent =
        "بوابة خضوري مفتوحة الآن. تأكد أنك سجّلت دخولك ثم اضغط «تحديث جميع شعب الموقع الآن».";
      adminSyncBtn.disabled = !state.hasAdminConfig;
    } else {
      statusBadge.textContent = "افتح Edugate أولاً";
      statusBadge.className = "badge badge-warn";
      contextMessage.textContent =
        "افتح بوابة خضوري (edugate.ptuk.edu.ps) وسجّل دخولك من متصفحك بشكل طبيعي، ثم ارجع هنا واضغط تحديث.";
      adminSyncBtn.disabled = true;
    }
  } catch (err) {
    showFeedback(
      err instanceof Error ? err.message : "تعذر فحص حالة التبويب الحالي.",
      "error",
    );
  }
}

// Live progress updates while sectionsExtractor & uploader run
chrome.runtime.onMessage.addListener((message) => {
  if (message?.type !== "PTUK_ADMIN_SYNC_PROGRESS") return;
  if (message.stage === "fetching") {
    showFeedback(
      `جاري سحب الصفحة ${message.page} (${message.branchName})... تم استخراج ${message.totalSections} شعبة من ${message.totalCourses} مساق`,
      "info",
    );
  } else if (message.stage === "uploading") {
    showFeedback(
      `جاري رفع الشعب إلى Supabase (دفعة ${message.batchIndex} من ${message.totalBatches})... إجمالي ${message.totalSections} شعبة`,
      "info",
    );
  }
});

saveAdminConfigBtn.addEventListener("click", async () => {
  clearFeedback();
  saveAdminConfigBtn.disabled = true;
  try {
    const res = await chrome.runtime.sendMessage({
      type: "PTUK_SAVE_ADMIN_CONFIG",
      supabaseUrl: supabaseUrlInput.value,
      serviceRoleKey: supabaseKeyInput.value,
    });
    if (!res?.ok) {
      showFeedback(res?.error || "تعذر حفظ الإعدادات.", "error");
      return;
    }
    supabaseKeyInput.value = "";
    adminSettingsDetails.open = false;
    showFeedback("تم حفظ إعدادات Supabase على هذا المتصفح بنجاح!", "success");
    await refreshState();
  } catch (err) {
    showFeedback(
      err instanceof Error ? err.message : "تعذر حفظ الإعدادات.",
      "error",
    );
  } finally {
    saveAdminConfigBtn.disabled = false;
  }
});

adminSyncBtn.addEventListener("click", async () => {
  clearFeedback();
  adminSyncBtn.disabled = true;
  adminSyncBtn.textContent = "جاري سحب ورفع الشعب...";
  showFeedback("جاري فتح جدول الشعب المطروحة وسحب جميع الصفحات...", "info");

  try {
    const response = await chrome.runtime.sendMessage({
      type: "PTUK_ADMIN_SYNC_SECTIONS",
      branch: branchSelect.value || "1",
    });

    if (!response?.ok) {
      showFeedback(
        response?.error || "تعذر إكمال تحديث الشعب. حاول مجدداً.",
        "error",
      );
      return;
    }

    renderAdminSummary(response.summary);
    if (response.summary?.metadataWarning) {
      showFeedback(response.summary.metadataWarning, "info");
    } else {
      showFeedback(
        `تم تحديث الموقع بنجاح! (${response.summary.totalCourses} مساق، ${response.summary.totalSections} شعبة، ${response.summary.totalBlocks} موعد).`,
        "success",
      );
    }
  } catch (err) {
    showFeedback(
      err instanceof Error ? err.message : "حدث خطأ غير متوقع أثناء التحديث.",
      "error",
    );
  } finally {
    adminSyncBtn.textContent = "تحديث جميع شعب الموقع الآن";
    await refreshState();
  }
});

openEdugateBtn.addEventListener("click", async () => {
  await chrome.tabs.create({
    url: "https://edugate.ptuk.edu.ps/faces/ui/login.xhtml",
    active: true,
  });
});

void refreshState();
