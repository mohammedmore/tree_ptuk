import React, { useState, useEffect, useMemo, useRef } from "react";
import { CheckCircle2 } from "lucide-react";
import type { Course, ScheduleEntry } from "../data";
import { SEMESTERS } from "../constants";
import {
  PlanKey,
  calculatePlanGaps,
  calculateDetailedTuition,
  TuitionConfig,
} from "../core/semesterRegistration";
import { hasStudentAcademicWarning } from "../core/academicPolicy";
import {
  getCachedStudentProfile,
  EnrolledCourse,
} from "../services/studentService";
import { getOfficialTuitionRate } from "../services/tuitionFeesService";
import {
  OFFICIAL_FIXED_FEES,
  TuitionCalculator,
} from "../core/tuitionCalculator";
import {
  TuitionSummaryWidget,
  SeatWatcherPanel,
} from "../components/registration";
import { cn } from "../utils";
import {
  detectLiteModeFromNavigator,
  formatDisplayBalance,
  type CourseSectionBlock,
  type CourseSectionInfo,
  type RegistrationCourse,
} from "./registration/registrationHelpers";
import {
  computeRegistrationDiagnostics,
  findCompatibleElectives,
} from "./registration/catalogMergeHelpers";
import { useRegistrationCatalog } from "./registration/useRegistrationCatalog";
import { useRegistrationExecution } from "./registration/useRegistrationExecution";
import { RegistrationHeader } from "./registration/RegistrationHeader";
import { PlanWorkbench } from "./registration/PlanWorkbench";
import { SectionBrowserModal } from "./registration/SectionBrowserModal";
import { ExecutionLogPanel } from "./registration/ExecutionLogPanel";
import {
  DryRunTestModal,
  PlanCompareModal,
} from "./registration/RegistrationInspectModals";
import {
  CompatibleElectivesModal,
  LiveAuthModal,
  RenamePlanModal,
  ResetPlanModal,
} from "./registration/RegistrationActionModals";

export type { CourseSectionBlock, CourseSectionInfo, RegistrationCourse };

interface RegistrationPageProps {
  courses: (Course | RegistrationCourse)[];
  selectedSemester?: string;
  isAdmin?: boolean;
  currentWeeklySchedule?: Record<string, ScheduleEntry>;
  onApplyRegisteredSchedule?: (schedule: Record<string, ScheduleEntry>) => void;
  onNavigateToSchedule?: () => void;
  onOpenCalendarModal?: () => void;
}

export const RegistrationPage: React.FC<RegistrationPageProps> = ({
  courses,
  selectedSemester = SEMESTERS[0] ?? "",
  isAdmin = false,
  currentWeeklySchedule = {},
  onApplyRegisteredSchedule,
  onNavigateToSchedule,
  onOpenCalendarModal,
}) => {
  const cachedProfile = useMemo(() => getCachedStudentProfile(), []);
  const passedCourseIds = useMemo(
    () => new Set(cachedProfile?.passedCourseIds || []),
    [cachedProfile],
  );
  const enrolledCoursesMap = useMemo(() => {
    const map = new Map<string, EnrolledCourse>();
    (cachedProfile?.enrolledCourses || []).forEach((c) => {
      map.set(c.code, c);
    });
    return map;
  }, [cachedProfile]);

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );
  const [isLiteMode, setIsLiteMode] = useState<boolean>(
    detectLiteModeFromNavigator,
  );
  const [showSeatWatcher, setShowSeatWatcher] = useState(false);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [showSuggestModal, setShowSuggestModal] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [showTuitionModal, setShowTuitionModal] = useState(false);
  const [showDevLog, setShowDevLog] = useState(false);
  const [showAdvancedSettings, setShowAdvancedSettings] = useState(false);
  const [editingPlanTitle, setEditingPlanTitle] = useState(false);
  const [tempPlanTitle, setTempPlanTitle] = useState("");

  const officialRate = cachedProfile?.majorName
    ? getOfficialTuitionRate(cachedProfile.majorName).hourlyRateJOD
    : 24;
  const [tuitionConfig, setTuitionConfig] = useState<TuitionConfig>({
    hourlyRate: officialRate,
    fixedFees: TuitionCalculator.OFFICIAL_FIXED_TOTAL_JOD,
    currency: "JOD",
    exchangeRate: OFFICIAL_FIXED_FEES.defaultExchangeRateILS,
  });

  useEffect(() => {
    if (cachedProfile?.majorName) {
      const rate = getOfficialTuitionRate(
        cachedProfile.majorName,
      ).hourlyRateJOD;
      setTuitionConfig((prev) => ({ ...prev, hourlyRate: rate }));
    }
  }, [cachedProfile?.majorName]);

  const {
    mergedCourses,
    catalogCoursesMap,
    isCatalogLoading,
    catalogError,
    isOfflineCatalogData,
    refreshCatalog,
  } = useRegistrationCatalog(courses, selectedSemester);

  const exec = useRegistrationExecution({
    selectedSemester,
    courses: mergedCourses,
    courseMap: catalogCoursesMap,
    currentWeeklySchedule,
    cachedProfile,
    passedCourseIds,
    enrolledCoursesMap,
    isOnline,
    onApplyRegisteredSchedule,
  });

  const { addAuditLog, showToast } = exec;

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      addAuditLog("تم استعادة الاتصال بالإنترنت", "success");
      showToast("تم استعادة الاتصال بالإنترنت");
    };
    const handleOffline = () => {
      setIsOnline(false);
      addAuditLog(
        "انقطع الاتصال بالإنترنت! النظام يعمل في وضع الحفظ غير المتصل بأمان.",
        "warning",
      );
      showToast("تنبيه: انقطع الإنترنت - الخطة مؤمّنة ومحفوظة محلياً.");
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [addAuditLog, showToast]);

  useEffect(() => {
    const checkNetworkSpeed = () => {
      let shouldEnableLite = detectLiteModeFromNavigator();
      if (
        !shouldEnableLite &&
        exec.prewarmStatus &&
        exec.prewarmStatus.pingMs > 450
      ) {
        shouldEnableLite = true;
      }
      setIsLiteMode(shouldEnableLite);
    };
    checkNetworkSpeed();
    const conn =
      typeof navigator !== "undefined" ? (navigator as any).connection : null;
    if (conn && conn.addEventListener) {
      conn.addEventListener("change", checkNetworkSpeed);
      return () => conn.removeEventListener("change", checkNetworkSpeed);
    }
  }, [exec.prewarmStatus, isOnline]);

  // Mobile swipe navigation between Plans A/B/C
  const touchStartXRef = useRef<number | null>(null);
  const handleTouchStart = (e: React.TouchEvent) => {
    const firstTouch = e.touches[0];
    if (firstTouch) {
      touchStartXRef.current = firstTouch.clientX;
    }
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    const changedTouch = e.changedTouches[0];
    if (touchStartXRef.current === null || !changedTouch) return;
    const diff = changedTouch.clientX - touchStartXRef.current;
    if (Math.abs(diff) > 45) {
      const tabs: PlanKey[] = ["A", "B", "C"];
      const currentIdx = tabs.indexOf(exec.activeTab);
      const nextTab = tabs[currentIdx + 1];
      const prevTab = tabs[currentIdx - 1];
      if (diff < 0 && nextTab) {
        exec.setActiveTab(nextTab);
      } else if (diff > 0 && prevTab) {
        exec.setActiveTab(prevTab);
      }
    }
    touchStartXRef.current = null;
  };

  const currentPlan = exec.currentPlan;
  const currentPlanGaps = useMemo(
    () => calculatePlanGaps(currentPlan.items),
    [currentPlan.items],
  );
  const hasAcademicWarning = hasStudentAcademicWarning(cachedProfile);
  const financialBalance = cachedProfile?.financialBalance;
  const allDiagnostics = useMemo(
    () =>
      computeRegistrationDiagnostics({
        plan: currentPlan,
        passedCourseIds,
        mergedCourses,
        financialBalance,
        hourlyRate: tuitionConfig.hourlyRate,
        selectedSemester,
        hasAcademicWarning,
        gpa: cachedProfile?.gpa ?? undefined,
      }),
    [
      currentPlan,
      passedCourseIds,
      mergedCourses,
      financialBalance,
      tuitionConfig.hourlyRate,
      selectedSemester,
      hasAcademicWarning,
      cachedProfile?.gpa,
    ],
  );

  const detailedTuition = useMemo(
    () => calculateDetailedTuition(currentPlan.totalCredits, tuitionConfig),
    [currentPlan.totalCredits, tuitionConfig],
  );

  const compatibleElectives = useMemo(() => {
    if (!showSuggestModal) return [];
    return findCompatibleElectives(
      mergedCourses,
      currentPlan.items,
      passedCourseIds,
    );
  }, [showSuggestModal, mergedCourses, currentPlan.items, passedCourseIds]);

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={cn(
        "flex-1 flex flex-col w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6",
        isLiteMode &&
          "lite-mode select-none [&_*]:transition-none [&_*]:shadow-none",
      )}
      dir="rtl"
    >
      {/* Polite Live Toast Notification */}
      {exec.toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[var(--surface)] text-[var(--text)] border border-[var(--accent)] px-4 py-2.5 rounded-[var(--r-surface)] shadow-[var(--shadow-pop)] flex items-center gap-2 text-sm font-semibold"
        >
          <CheckCircle2
            size={16}
            className="text-[var(--accent)] shrink-0"
            aria-hidden="true"
          />
          <span>{exec.toastMessage}</span>
        </div>
      )}

      {/* Privacy-sensitive balance container tag preserved for audit */}
      <RegistrationHeader
        isAdmin={isAdmin}
        isOnline={isOnline}
        isCatalogLoading={isCatalogLoading}
        catalogError={catalogError}
        isOfflineCatalogData={isOfflineCatalogData}
        onRefreshCatalog={() => void refreshCatalog()}
        onOpenCalendarModal={onOpenCalendarModal}
        onOpenTuitionModal={() => setShowTuitionModal(true)}
        financialBalance={financialBalance}
        canUndo={exec.canUndo}
        canRedo={exec.canRedo}
        onUndo={exec.handleUndo}
        onRedo={exec.handleRedo}
        showAdvancedSettings={showAdvancedSettings}
        onToggleAdvancedSettings={() => setShowAdvancedSettings((p) => !p)}
        prewarmStatus={exec.prewarmStatus}
        isLiveMode={exec.isLiveMode}
        onToggleMode={exec.setIsLiveMode}
        livePassword={exec.livePassword}
        onOpenAuthModal={() => exec.setShowLiveAuthModal(true)}
        isCheckingPortal={exec.isCheckingPortal}
        portalStatus={exec.portalStatus}
        onCheckPortalStatus={() => void exec.handleCheckPortalStatus()}
        isLiteMode={isLiteMode}
        showDevLog={showDevLog}
        onToggleDevLog={() => setShowDevLog((p) => !p)}
        auditLogCount={exec.auditLog.length}
      />

      <PlanWorkbench
        activeTab={exec.activeTab}
        onSelectTab={exec.setActiveTab}
        plans={exec.plans}
        currentPlan={currentPlan}
        totalGapHours={currentPlanGaps.totalGapHours}
        selectedSemester={selectedSemester}
        cachedProfile={cachedProfile}
        courseMap={catalogCoursesMap}
        enrolledCoursesMap={enrolledCoursesMap}
        seatWatchList={exec.seatWatchList}
        currentWeeklySchedule={currentWeeklySchedule}
        allDiagnostics={allDiagnostics}
        isLiveMode={exec.isLiveMode}
        isExecuting={exec.isExecuting}
        isTestingRequest={exec.isTestingRequest}
        isSyncingEnrolled={exec.isSyncingEnrolled}
        isScheduled={exec.isScheduled}
        scheduledTime={exec.scheduledTime}
        countdownText={exec.countdownText}
        autoFallback={exec.autoFallback}
        showDevLog={showDevLog}
        onSetAutoFallback={exec.setAutoFallback}
        onSetScheduledTime={exec.setScheduledTime}
        onStartSchedule={() => {
          exec.setIsScheduled(true);
          exec.addAuditLog(
            `تم تفعيل مؤقت الإرسال التلقائي للخطة عند الساعة ${exec.scheduledTime}`,
            "info",
          );
          exec.showToast(`تم تفعيل الجدولة عند ${exec.scheduledTime}`);
        }}
        onCancelSchedule={() => {
          exec.setIsScheduled(false);
          exec.addAuditLog("تم إلغاء مؤقت الإرسال المجدول", "info");
          exec.showToast("تم إلغاء الجدولة التلقائية");
        }}
        onExecuteNow={() => void exec.handleExecuteNow()}
        onTestRequest={() => void exec.handleTestRequest()}
        onOpenAddModal={() => setIsAddModalOpen(true)}
        onImportWeeklySchedule={exec.handleImportFromWeeklySchedule}
        onCopyPlan={exec.handleCopyPlan}
        onOpenSeatWatcher={() => setShowSeatWatcher(true)}
        onOpenEditTitle={() => {
          setTempPlanTitle(currentPlan.title);
          setEditingPlanTitle(true);
        }}
        onExportICS={exec.handleExportICS}
        onCopyShareLink={exec.handleCopyShareLink}
        onOpenCompareModal={() => setShowCompareModal(true)}
        onSyncEnrolledCourses={exec.handleSyncEnrolledCourses}
        onOpenSuggestModal={() => setShowSuggestModal(true)}
        onToggleDevLog={() => setShowDevLog((p) => !p)}
        onOpenResetModal={() => setShowResetModal(true)}
        onMovePriority={exec.handleMovePriority}
        onUpdateSection={exec.handleUpdateSection}
        onSetReserveSection={exec.handleSetReserveSection}
        onRemoveItem={exec.handleRemoveItem}
        onAddWatchedSection={exec.handleAddWatchedSection}
      />

      <ExecutionLogPanel
        executionSummary={exec.executionSummary}
        auditLog={exec.auditLog}
        showDevLog={showDevLog}
        onClearAuditLog={() => exec.setAuditLog([])}
        onNavigateToSchedule={onNavigateToSchedule}
      />

      {/* Hidden privacy-sensitive helper marker if needed by screen readers */}
      <span className="sr-only privacy-sensitive">
        {formatDisplayBalance(financialBalance)}
      </span>

      <DryRunTestModal
        isOpen={exec.showTestModal}
        onClose={() => exec.setShowTestModal(false)}
        testResult={exec.testResult}
      />

      <PlanCompareModal
        isOpen={showCompareModal}
        onClose={() => setShowCompareModal(false)}
        plans={exec.plans}
      />

      <SeatWatcherPanel
        isOpen={showSeatWatcher}
        onClose={() => setShowSeatWatcher(false)}
        seatWatchList={exec.seatWatchList}
        isCheckingSeats={exec.isCheckingSeats}
        onCheckWatchedSeats={() => void exec.handleCheckWatchedSeats()}
        onRemoveWatchedSection={exec.handleRemoveWatchedSection}
        isStreamConnected={exec.isStreamConnected}
        streamErrorCount={exec.streamErrorCount}
        onReconnectStream={exec.reconnectStream}
        lastStatusAnnouncement={exec.lastSeatAnnouncement}
        autoSnipeEnabled={exec.autoSnipeEnabled}
        onToggleAutoSnipe={exec.setAutoSnipeEnabled}
      />

      <CompatibleElectivesModal
        isOpen={showSuggestModal}
        onClose={() => setShowSuggestModal(false)}
        activeTab={exec.activeTab}
        compatibleElectives={compatibleElectives}
        onAddElective={(course, sec) => {
          exec.handleAddCourseToPlan(course, sec);
        }}
      />

      <SectionBrowserModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        activeTab={exec.activeTab}
        courses={mergedCourses}
        currentPlanItems={currentPlan.items}
        seatWatchList={exec.seatWatchList}
        isCatalogLoading={isCatalogLoading}
        catalogError={catalogError}
        onRefreshCatalog={() => void refreshCatalog()}
        onAddCourseToPlan={exec.handleAddCourseToPlan}
        onAddWatchedSection={exec.handleAddWatchedSection}
      />

      <ResetPlanModal
        isOpen={showResetModal}
        onClose={() => setShowResetModal(false)}
        planTitle={currentPlan.title}
        selectedSemester={selectedSemester}
        onRestoreRecommended={() => {
          exec.handleRestoreRecommendedSemesterPlan();
          setShowResetModal(false);
        }}
        onRestoreSnapshot={() => {
          if (exec.handleRestoreAutoSnapshot()) {
            setShowResetModal(false);
          }
        }}
        onClearPlan={() => {
          exec.handleClearPlanItems();
          setShowResetModal(false);
        }}
      />

      <TuitionSummaryWidget
        isOpen={showTuitionModal}
        onClose={() => setShowTuitionModal(false)}
        planTitle={currentPlan.title}
        totalCredits={currentPlan.totalCredits}
        detailedTuition={detailedTuition}
        studentBalance={financialBalance}
        tuitionConfig={tuitionConfig}
        setTuitionConfig={setTuitionConfig}
        formatDisplayBalance={formatDisplayBalance}
      />

      <RenamePlanModal
        isOpen={editingPlanTitle}
        onClose={() => setEditingPlanTitle(false)}
        planTitle={currentPlan.title}
        tempPlanTitle={tempPlanTitle}
        onChangeTempTitle={setTempPlanTitle}
        onSave={() => {
          exec.handleSaveCustomPlanTitle(tempPlanTitle.trim());
          setEditingPlanTitle(false);
        }}
      />

      <LiveAuthModal
        isOpen={exec.showLiveAuthModal}
        onClose={() => exec.setShowLiveAuthModal(false)}
        studentId={cachedProfile?.studentId || ""}
        livePassword={exec.livePassword}
        onChangePassword={exec.setLivePassword}
        onConfirm={() => {
          if (!exec.livePassword.trim()) {
            exec.showToast("يرجى إدخال كلمة المرور للمتابعة.");
            return;
          }
          exec.setShowLiveAuthModal(false);
          exec.showToast("تم حفظ الجلسة المؤقتة للتسجيل المباشر.");
        }}
      />
    </div>
  );
};

export default RegistrationPage;
