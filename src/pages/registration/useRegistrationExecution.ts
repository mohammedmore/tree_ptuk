import { useState, useEffect, useRef, useCallback } from "react";
import type { ScheduleEntry } from "../../data";
import type {
  PlanKey,
  RegistrationExecutionSummary,
  RegistrationPlan,
} from "../../core/semesterRegistration";
import {
  prewarmRegistration,
  executeRegistration,
  testRegistrationRequest,
  checkPortalRegistrationStatus,
  type PrewarmResult,
  type RegistrationTestResult,
  type PortalStatusResult,
} from "../../services/registrationService";
import type {
  StudentSyncProfile,
  EnrolledCourse,
} from "../../services/studentService";
import {
  type AuditLogEntry,
  type RegistrationCourse,
  getOrCreatePersistedIdempotencyKey,
  resolveSemesterCode,
} from "./registrationHelpers";
import { buildWeeklyScheduleFromSummary } from "./catalogMergeHelpers";
import { useRegistrationPlans } from "./useRegistrationPlans";
import { useSeatWatcher } from "./useSeatWatcher";

interface UseRegistrationExecutionParams {
  selectedSemester: string;
  courses: RegistrationCourse[];
  courseMap: Map<string, RegistrationCourse>;
  currentWeeklySchedule: Record<string, ScheduleEntry>;
  cachedProfile: StudentSyncProfile | null;
  passedCourseIds: ReadonlySet<string>;
  enrolledCoursesMap: Map<string, EnrolledCourse>;
  isOnline: boolean;
  onApplyRegisteredSchedule?: (schedule: Record<string, ScheduleEntry>) => void;
}

export function useRegistrationExecution({
  selectedSemester,
  courses,
  courseMap,
  currentWeeklySchedule,
  cachedProfile,
  passedCourseIds,
  enrolledCoursesMap,
  isOnline,
  onApplyRegisteredSchedule,
}: UseRegistrationExecutionParams) {
  const [prewarmStatus, setPrewarmStatus] = useState<PrewarmResult | null>(
    null,
  );
  const [isPrewarming, setIsPrewarming] = useState(false);
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);

  const [isTestingRequest, setIsTestingRequest] = useState(false);
  const [testResult, setTestResult] = useState<RegistrationTestResult | null>(
    null,
  );
  const [showTestModal, setShowTestModal] = useState(false);

  const [isExecuting, setIsExecuting] = useState(false);
  const [executionSummary, setExecutionSummary] =
    useState<RegistrationExecutionSummary | null>(null);
  const [autoFallback, setAutoFallback] = useState(true);
  const executionLockRef = useRef(false);

  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isLiveMode, setIsLiveMode] = useState<boolean>(false);
  const [livePassword, setLivePassword] = useState<string>("");
  const [showLiveAuthModal, setShowLiveAuthModal] = useState<boolean>(false);
  const [portalStatus, setPortalStatus] = useState<PortalStatusResult | null>(
    null,
  );
  const [isCheckingPortal, setIsCheckingPortal] = useState<boolean>(false);

  const [isScheduled, setIsScheduled] = useState(false);
  const [scheduledTime, setScheduledTime] = useState("08:00:00");
  const [countdownText, setCountdownText] = useState("");
  const [isSyncingEnrolled, setIsSyncingEnrolled] = useState(false);

  const studentId = cachedProfile?.studentId || "";

  const addAuditLog = useCallback(
    (
      message: string,
      type: "info" | "success" | "warning" | "error" = "info",
    ) => {
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}.${String(Math.floor(now.getMilliseconds() / 100))}`;
      setAuditLog((prev) => [
        {
          id: Math.random().toString(36).slice(2, 9),
          time: timeStr,
          message,
          type,
        },
        ...prev.slice(0, 49),
      ]);
    },
    [],
  );

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const planMgr = useRegistrationPlans({
    selectedSemester,
    courses,
    courseMap,
    currentWeeklySchedule,
    passedCourseIds,
    addAuditLog,
    showToast,
  });

  const applySummaryToWeeklySchedule = useCallback(
    (
      summary: RegistrationExecutionSummary,
      sourcePlans: Record<PlanKey, RegistrationPlan>,
      fallbackPlan: RegistrationPlan,
    ) => {
      setExecutionSummary(summary);
      if (!onApplyRegisteredSchedule || summary.registeredCount <= 0) return;
      onApplyRegisteredSchedule(
        buildWeeklyScheduleFromSummary(summary, sourcePlans, fallbackPlan),
      );
    },
    [onApplyRegisteredSchedule],
  );

  const seatWatcher = useSeatWatcher({
    isOnline,
    studentId,
    isLiveMode,
    livePassword,
    selectedSemester,
    plans: planMgr.plans,
    currentPlan: planMgr.currentPlan,
    courseMap,
    addAuditLog,
    showToast,
    onRegistrationResult: applySummaryToWeeklySchedule,
    resetIdempotencyKey: planMgr.resetIdempotencyKey,
  });

  const handlePrewarm = useCallback(async () => {
    setIsPrewarming(true);
    try {
      const clientSentAt = Date.now();
      const res = await prewarmRegistration(
        studentId,
        isLiveMode ? livePassword : undefined,
        !isLiveMode,
      );
      setPrewarmStatus(res);

      if (res.serverTimestamp) {
        const estimatedOffset =
          res.serverTimestamp - (clientSentAt + Math.floor(res.pingMs / 2));
        setServerOffsetMs(estimatedOffset);
      }
      addAuditLog(
        `تم فحص الاتصال بالبوابة (زمن الاستجابة: ${res.pingMs}ms)`,
        "info",
      );
    } catch (err: any) {
      addAuditLog(`فشل فحص الاتصال بالبوابة: ${err.message}`, "error");
      showToast(`تعذر الاتصال ببوابة الجامعة: ${err.message}`);
    } finally {
      setIsPrewarming(false);
    }
  }, [studentId, isLiveMode, livePassword, addAuditLog, showToast]);

  const handlePrewarmRef = useRef(handlePrewarm);
  useEffect(() => {
    handlePrewarmRef.current = handlePrewarm;
  }, [handlePrewarm]);

  useEffect(() => {
    void handlePrewarmRef.current();
  }, [selectedSemester]);

  useEffect(() => {
    const interval = setInterval(() => {
      prewarmRegistration(
        studentId,
        isLiveMode ? livePassword : undefined,
        !isLiveMode,
      ).catch(() => {});
    }, 90000);
    return () => clearInterval(interval);
  }, [studentId, isLiveMode, livePassword]);

  const handleTestRequest = async () => {
    if (planMgr.currentPlan.items.length === 0) {
      showToast("يرجى إضافة مساقات إلى الخطة أولاً لإجراء الفحص التجريبي.");
      return;
    }

    setIsTestingRequest(true);
    addAuditLog(
      "بدء تشغيل فحص تجريبي للطلب ومطابقة الشعب مع جدول الجامعة...",
      "info",
    );

    try {
      const semCode = resolveSemesterCode(selectedSemester);
      const res = await testRegistrationRequest(
        studentId,
        isLiveMode ? livePassword : undefined,
        planMgr.currentPlan,
        semCode,
        !isLiveMode,
      );
      setTestResult(res);
      setShowTestModal(true);

      if (res.statusCategory === "ready") {
        addAuditLog("اكتمل الفحص التجريبي: الطلب سليم ومطابق 100%", "success");
      } else {
        addAuditLog(
          `اكتمل الفحص التجريبي مع تنبيهات: ${res.statusTitle}`,
          "warning",
        );
      }
    } catch (err: any) {
      showToast(`فشل الفحص التجريبي: ${err.message}`);
      addAuditLog(`فشل الفحص التجريبي: ${err.message}`, "error");
    } finally {
      setIsTestingRequest(false);
    }
  };

  const handleSyncEnrolledCourses = () => {
    setIsSyncingEnrolled(true);
    setTimeout(() => {
      setIsSyncingEnrolled(false);
      const enrolledCount = planMgr.currentPlan.items.filter((i) =>
        enrolledCoursesMap.has(i.courseId),
      ).length;
      addAuditLog(
        `مزامنة المواد المسجلة بالبوابة: تم مطابقة ${enrolledCount} من أصل ${planMgr.currentPlan.items.length} مساقاً في خطتك`,
        "info",
      );
      showToast(
        `تمت المطابقة مع البوابة: (${enrolledCount} مساقات مسجلة فعلياً)`,
      );
    }, 600);
  };

  const handleCheckPortalStatus = async () => {
    if (!livePassword) {
      setShowLiveAuthModal(true);
      return;
    }
    setIsCheckingPortal(true);
    addAuditLog(
      "جاري فحص حالة نافذة التسجيل الإلكتروني في بوابة خضوري Edugate...",
      "info",
    );
    try {
      const res = await checkPortalRegistrationStatus(studentId, livePassword);
      setPortalStatus(res);
      if (res.isOpen) {
        addAuditLog(
          "نافذة التسجيل الإلكتروني في خضوري مفتوحة ومتاحة الآن!",
          "success",
        );
        showToast("نافذة التسجيل الإلكتروني مفتوحة ومتاحة في الجامعة!");
      } else {
        addAuditLog(`تنبيه البوابة: ${res.message}`, "warning");
        showToast(res.message);
      }
    } catch (err: any) {
      addAuditLog(`فشل فحص البوابة: ${err.message}`, "error");
      showToast(err.message || "تعذر الاتصال بالبوابة.");
    } finally {
      setIsCheckingPortal(false);
    }
  };

  const handleExecuteNow = async () => {
    if (executionLockRef.current || isExecuting) return;
    if (planMgr.currentPlan.items.length === 0) {
      showToast("يرجى إضافة مساقات إلى الخطة أولاً قبل بدء التسجيل.");
      return;
    }

    if (isLiveMode && !livePassword) {
      setShowLiveAuthModal(true);
      return;
    }

    executionLockRef.current = true;
    setIsExecuting(true);
    setIsScheduled(false);

    if (isLiveMode) {
      addAuditLog(
        "بدء الاتصال المباشر برابط التسجيل الإلكتروني (https://edugate.ptuk.edu.ps/student/onlineRegistration)...",
        "info",
      );
    } else {
      addAuditLog(
        `بدء محاكاة اعتماد الخطة (${planMgr.activeTab}) وتجهيزها للجدول...`,
        "info",
      );
    }

    try {
      const idempotencyKey = getOrCreatePersistedIdempotencyKey(
        selectedSemester,
        planMgr.activeTab,
      );
      const semCode = resolveSemesterCode(selectedSemester);
      const summary = await executeRegistration(
        studentId,
        isLiveMode ? livePassword : undefined,
        planMgr.plans,
        {
          demoMode: !isLiveMode,
          targetPlan: planMgr.activeTab,
          autoFallbackOnFull: autoFallback,
          maxRetries: 3,
          semester: semCode,
          idempotencyKey,
        },
      );

      const statusStr = String(summary.status);
      if (statusStr === "completed" || statusStr === "rolled_back") {
        planMgr.resetIdempotencyKey();
      }

      if (summary.status === "portal_closed") {
        addAuditLog(
          "تنبيه رسمي: نافذة التسجيل الإلكتروني مغلقة في بوابة خضوري حالياً حسب التقويم الأكاديمي.",
          "warning",
        );
        showToast("نافذة التسجيل مغلقة في Edugate حالياً.");
      } else if (summary.status === "financial_hold") {
        addAuditLog(
          "تنبيه مالي: يلزم تسديد الرسوم وبراءة الذمة من الدائرة المالية قبل التمكن من التسجيل.",
          "warning",
        );
        showToast("يوجد قيد مالي على حسابك الجامعي.");
      } else if (
        summary.diagnostics?.some(
          (d: any) => d.code === "UNVERIFIED_PORTAL_STRUCTURE",
        )
      ) {
        addAuditLog(
          "أمان الحساب (Fail-Closed): لم يتم العثور على أزرار التثبيت المعتمدة بالصفحة. تم إيقاف العملية بأمان دون تعديل حسابك.",
          "error",
        );
        showToast("هيكل صفحة التسجيل بحاجة لتوثيق رسمي (Fail-Closed).");
      } else if (summary.registeredCount > 0) {
        addAuditLog(
          isLiveMode
            ? `تم تسجيل ${summary.registeredCount} مساقات رسمياً في بوابة خضوري (Edugate)!`
            : `تم بنجاح اعتماد وتثبيت ${summary.registeredCount} مساقات في جدولك الأسبوعي المحلي (زمن المحاكاة: ${summary.durationMs}ms)`,
          "success",
        );
        showToast(
          isLiveMode
            ? `تم تسجيل ${summary.registeredCount} مساقات رسمياً في Edugate!`
            : "تم اعتماد وتثبيت الخطة في الجدول الأسبوعي بنجاح!",
        );
      }

      if (summary.failedCount > 0 && summary.status !== "portal_closed") {
        addAuditLog(
          `تعذر تسجيل ${summary.failedCount} مساقات بسبب امتلاء الشعب أو نقص الرصيد`,
          "warning",
        );
      }

      applySummaryToWeeklySchedule(summary, planMgr.plans, planMgr.currentPlan);
    } catch (err: any) {
      addAuditLog(`حدث خطأ أثناء معالجة الإرسال: ${err.message}`, "error");
      showToast(`فشل الإرسال: ${err.message}`);
    } finally {
      setIsExecuting(false);
      setTimeout(() => {
        executionLockRef.current = false;
      }, 1000);
    }
  };

  const handleExecuteNowRef = useRef<(() => Promise<void>) | null>(null);
  useEffect(() => {
    handleExecuteNowRef.current = handleExecuteNow;
  });

  useEffect(() => {
    if (!isScheduled) {
      setCountdownText("");
      return;
    }

    const interval = setInterval(() => {
      const now = new Date(Date.now() + serverOffsetMs);
      const cleanTime = scheduledTime.replace(/[٠-٩]/g, (d) =>
        String("٠١٢٣٤٥٦٧٨٩".indexOf(d)),
      );
      const parts = cleanTime.split(":").map(Number);
      const h =
        parts[0] !== undefined && Number.isFinite(parts[0]) ? parts[0] : 8;
      const m =
        parts[1] !== undefined && Number.isFinite(parts[1]) ? parts[1] : 0;
      const s =
        parts[2] !== undefined && Number.isFinite(parts[2]) ? parts[2] : 0;
      const target = new Date(now);
      target.setHours(h, m, s, 0);

      if (target.getTime() <= now.getTime()) {
        target.setDate(target.getDate() + 1);
      }

      const diffMs = target.getTime() - now.getTime();
      if (diffMs <= 1000) {
        clearInterval(interval);
        setIsScheduled(false);
        addAuditLog(
          "حان موعد فتح البوابة الرسمي! بدء الإرسال الفوري للطلب...",
          "success",
        );
        void handleExecuteNowRef.current?.();
      } else {
        const diffSec = Math.floor(diffMs / 1000);
        const hours = Math.floor(diffSec / 3600);
        const minutes = Math.floor((diffSec % 3600) / 60);
        const seconds = diffSec % 60;
        setCountdownText(
          `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`,
        );
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isScheduled, scheduledTime, serverOffsetMs, addAuditLog]);

  return {
    ...planMgr,
    ...seatWatcher,
    prewarmStatus,
    isPrewarming,
    isTestingRequest,
    testResult,
    showTestModal,
    setShowTestModal,
    isExecuting,
    executionSummary,
    autoFallback,
    setAutoFallback,
    auditLog,
    setAuditLog,
    addAuditLog,
    toastMessage,
    showToast,
    isLiveMode,
    setIsLiveMode,
    livePassword,
    setLivePassword,
    showLiveAuthModal,
    setShowLiveAuthModal,
    portalStatus,
    isCheckingPortal,
    isScheduled,
    setIsScheduled,
    scheduledTime,
    setScheduledTime,
    countdownText,
    isSyncingEnrolled,
    handlePrewarm,
    handleTestRequest,
    handleSyncEnrolledCourses,
    handleCheckPortalStatus,
    handleExecuteNow,
  };
}
