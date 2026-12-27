const statusBadge = document.getElementById("status-badge");
const contextMessage = document.getElementById("context-message");
const syncBtn = document.getElementById("sync-btn");
const openEdugateBtn = document.getElementById("open-edugate-btn");
const feedbackBox = document.getElementById("feedback-box");
const summaryCard = document.getElementById("summary-card");
const summaryMajor = document.getElementById("summary-major");
const summaryGpa = document.getElementById("summary-gpa");
const summaryPassed = document.getElementById("summary-passed");
const summaryPlan = document.getElementById("summary-plan");
const serverSelect = document.getElementById("server-select");

function showFeedback(message, type) {
  feedbackBox.textContent = message;
  feedbackBox.className = `feedback ${type}`;
}

function clearFeedback() {
  feedbackBox.textContent = "";
  feedbackBox.className = "feedback hidden";
}

function renderSummary(summary) {
  if (!summary) {
    summaryCard.classList.add("hidden");
    return;
  }
  summaryCard.classList.remove("hidden");
  summaryMajor.textContent = summary.majorName || "تخصص الطالب";
  summaryGpa.textContent =
    typeof summary.gpa === "number" ? `${summary.gpa.toFixed(2)}%` : "—";
  summaryPassed.textContent = String(summary.passedCount ?? 0);
  summaryPlan.textContent = String(summary.planCount ?? 0);
}

async function refreshState() {
  try {
    const state = await chrome.runtime.sendMessage({ type: "PTUK_GET_STATE" });
    if (!state?.ok) return;

    if (state.plannerBaseUrl) {
      serverSelect.value = state.plannerBaseUrl;
    }

    renderSummary(state.lastSyncSummary);

    if (state.isOnEdugate) {
      statusBadge.textContent = "متصل بـ Edugate";
      statusBadge.className = "badge badge-ok";
      contextMessage.textContent =
        "بوابة خضوري مفتوحة الآن. تأكد أنك سجّلت دخولك ثم اضغط «مزامنة السجل والخطة الآن».";
      syncBtn.disabled = false;
    } else {
      statusBadge.textContent = "افتح Edugate أولاً";
      statusBadge.className = "badge badge-warn";
      contextMessage.textContent =
        "افتح بوابة خضوري (edugate.ptuk.edu.ps) وسجّل دخولك من متصفحك بشكل طبيعي، ثم ارجع هنا واضغط مزامنة.";
      syncBtn.disabled = true;
    }
  } catch (err) {
    showFeedback(
      err instanceof Error ? err.message : "تعذر فحص حالة التبويب الحالي.",
      "error",
    );
  }
}

syncBtn.addEventListener("click", async () => {
  clearFeedback();
  syncBtn.disabled = true;
  syncBtn.textContent = "جاري سحب السجل والخطة...";
  showFeedback("جاري قراءة سجلك الأكاديمي وخطتك الدراسية من Edugate...", "info");

  try {
    const response = await chrome.runtime.sendMessage({
      type: "PTUK_START_SYNC",
    });

    if (!response?.ok) {
      showFeedback(
        response?.error || "تعذر إكمال المزامنة. حاول مجدداً.",
        "error",
      );
      return;
    }

    renderSummary(response.summary);
    showFeedback(
      "تمت المزامنة بنجاح! تم فتح مخطط خضوري بتخصصك وسجلك الأكاديمي.",
      "success",
    );
  } catch (err) {
    showFeedback(
      err instanceof Error ? err.message : "حدث خطأ غير متوقع أثناء المزامنة.",
      "error",
    );
  } finally {
    syncBtn.textContent = "مزامنة السجل والخطة الآن";
    await refreshState();
  }
});

openEdugateBtn.addEventListener("click", async () => {
  await chrome.tabs.create({
    url: "https://edugate.ptuk.edu.ps/faces/ui/login.xhtml",
    active: true,
  });
});

serverSelect.addEventListener("change", async () => {
  clearFeedback();
  const response = await chrome.runtime.sendMessage({
    type: "PTUK_SET_PLANNER_URL",
    url: serverSelect.value,
  });
  if (!response?.ok) {
    showFeedback(response?.error || "تعذر حفظ عنوان الخادم.", "error");
  }
});

void refreshState();
