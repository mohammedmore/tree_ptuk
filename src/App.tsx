import React from "react";
import { CheckCircle2, Lock } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { FEATURE_FLAGS } from "./constants/featureFlags";
import { useAppRoute } from "./router";
import { triggerHaptic } from "./utils/haptics";
import { lazyWithRetry } from "./utils/lazyWithRetry";
import {
  AppHeader,
  AppSidebar,
  ErrorBoundary,
  MobileBottomNav,
  OfflineBanner,
  UndoToast,
} from "./components/common";
import { GlobalModalsContainer } from "./components/modals/GlobalModalsContainer";
import { AcademicAuditPrint } from "./components/planner/AcademicAuditPrint";
import { usePlannerShell } from "./hooks/usePlannerShell";
import {
  useAcademicStore,
  useAuthStore,
  useScheduleStore,
  useUIStore,
} from "./stores";
import { cn } from "./utils";

const PlanPage = lazyWithRetry(() => import("./pages/PlanPage"));
const CoursesPage = lazyWithRetry(() => import("./pages/CoursesPage"));
const WeeklySchedulePage = lazyWithRetry(
  () => import("./pages/WeeklySchedulePage"),
);
const GPAPage = lazyWithRetry(() => import("./pages/GPAPage"));
const SemesterPlanningPage = lazyWithRetry(
  () => import("./pages/SemesterPlanningPage"),
);
const LoginPage = lazyWithRetry(() => import("./pages/LoginPage"));

const PageLoadingFallback = () => (
  <div
    className="flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6"
    role="status"
    aria-label="جاري تحميل الصفحة..."
  >
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--line)]">
      <div className="space-y-2">
        <div className="h-6 w-48 bg-[var(--sunken)] rounded-[var(--r-control)]" />
        <div className="h-4 w-72 bg-[var(--sunken)]/60 rounded-[var(--r-control)]" />
      </div>
      <div className="flex items-center gap-2">
        <div className="h-9 w-24 bg-[var(--sunken)] rounded-[var(--r-control)]" />
        <div className="h-9 w-28 bg-[var(--sunken)] rounded-[var(--r-control)]" />
      </div>
    </div>
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
      {[1, 2, 3, 4].map((i) => (
        <div
          key={i}
          className="p-4 rounded-[var(--r-surface)] border border-[var(--line)] bg-[var(--surface)] space-y-2"
        >
          <div className="h-3.5 w-16 bg-[var(--sunken)] rounded-[var(--r-control)]" />
          <div className="h-6 w-24 bg-[var(--sunken)]/80 rounded-[var(--r-control)]" />
        </div>
      ))}
    </div>
  </div>
);

export function App() {
  const [currentRoute, navigateTo] = useAppRoute();
  const authStudent = useAuthStore((s) => s.currentStudent);
  const academic = useAcademicStore(
    useShallow((s) => ({
      courses: s.courses,
      completedCourses: s.completedCourses,
      plannedCourses: s.plannedCourses,
      courseGrades: s.courseGrades,
      failedCourseIds: s.failedCourseIds,
      selectedElectives: s.selectedElectives,
      activeMajorId: s.activeMajorId,
      activeMajorName: s.activeMajorName,
      currentPlanningSemester: s.currentPlanningSemester,
      categoryRequirements: s.categoryRequirements,
      setSelectedElectives: s.setSelectedElectives,
      setPlannedCourses: s.setPlannedCourses,
      setCourseGrades: s.setCourseGrades,
      setFailedCourseIds: s.setFailedCourseIds,
    })),
  );
  const schedule = useScheduleStore(
    useShallow((s) => ({
      weeklySchedule: s.weeklySchedule,
      setWeeklySchedule: s.setWeeklySchedule,
    })),
  );
  const ui = useUIStore(
    useShallow((s) => ({
      isSidebarCollapsed: s.isSidebarCollapsed,
      toggleSidebarCollapsed: s.toggleSidebarCollapsed,
      isMobileSidebarOpen: s.isMobileSidebarOpen,
      setMobileSidebarOpen: s.setMobileSidebarOpen,
      toastMessage: s.toastMessage,
      undoSnapshot: s.undoSnapshot,
      setUndoSnapshot: s.setUndoSnapshot,
      setShowMajorSelector: s.setShowMajorSelector,
      setRecordsModalOpen: s.setRecordsModalOpen,
      setCalendarModalOpen: s.setCalendarModalOpen,
      setExportModalOpen: s.setExportModalOpen,
      setCommandPaletteOpen: s.setCommandPaletteOpen,
      setThemeStudioOpen: s.setThemeStudioOpen,
      setSystemHealthModalOpen: s.setSystemHealthModalOpen,
      setAddCourseModalOpen: s.setAddCourseModalOpen,
      setLoadScheduleOpen: s.setLoadScheduleOpen,
      setComparisonOpen: s.setComparisonOpen,
      setShowSupportModal: s.setShowSupportModal,
      setShowResetConfirm: s.setShowResetConfirm,
      setWeeklyScheduleModalOpen: s.setWeeklyScheduleModalOpen,
    })),
  );

  const shell = usePlannerShell(navigateTo);
  const currentStudent = authStudent ?? shell.currentStudent;

  return (
    <div
      dir={shell.language === "ar" ? "rtl" : "ltr"}
      data-privacy-mask={shell.isPrivacyMasked ? "true" : undefined}
      className={cn(
        "min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-row font-['IBM_Plex_Sans_Arabic',sans-serif]",
        shell.isPrivacyMasked && "privacy-mask-active",
      )}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:start-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-[var(--accent)] focus:text-[var(--text-on-accent)] focus:font-bold focus:rounded-[var(--r-control)] focus:shadow-[var(--shadow-pop)] focus:outline-hidden"
      >
        {shell.language === "ar"
          ? "تخطي إلى المحتوى الرئيسي"
          : "Skip to main content"}
      </a>

      <AppSidebar
        collapsed={ui.isSidebarCollapsed}
        onToggleCollapse={ui.toggleSidebarCollapsed}
        isMobileOpen={ui.isMobileSidebarOpen}
        onCloseMobile={() => ui.setMobileSidebarOpen(false)}
        currentRoute={currentRoute}
        onNavigate={navigateTo}
        currentStudent={currentStudent}
        activeMajorName={academic.activeMajorName}
        syncTimeText={shell.syncTimeText}
        onSelectMajor={() => ui.setShowMajorSelector(true)}
        onOpenRecords={() => ui.setRecordsModalOpen(true)}
        onOpenCalendar={() => ui.setCalendarModalOpen(true)}
        onOpenExport={() => ui.setExportModalOpen(true)}
        onOpenCommandPalette={() => ui.setCommandPaletteOpen(true)}
        onOpenThemeStudio={() => ui.setThemeStudioOpen(true)}
        language={shell.language}
        onToggleLanguage={() => {
          triggerHaptic("selection");
          shell.toggleLanguage();
        }}
        isPrivacyMasked={shell.isPrivacyMasked}
        onTogglePrivacyMask={shell.togglePrivacyMask}
        themeMode={shell.themeMode}
        onCycleTheme={shell.cycleTheme}
        isAdmin={shell.isAdmin}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <OfflineBanner />

        <AppHeader
          currentRoute={currentRoute}
          language={shell.language}
          activeMajorName={academic.activeMajorName}
          syncTimeText={shell.syncTimeText}
          isAdmin={shell.isAdmin}
          hasCurrentStudent={Boolean(currentStudent)}
          studentName={currentStudent?.studentName || currentStudent?.studentId}
          isPrivacyMasked={shell.isPrivacyMasked}
          themeMode={shell.themeMode}
          onLogin={() => navigateTo("login")}
          onOpenRecords={() => ui.setRecordsModalOpen(true)}
          onOpenCalendar={() => ui.setCalendarModalOpen(true)}
          onOpenThemeStudio={() => ui.setThemeStudioOpen(true)}
          onToggleLanguage={() => {
            triggerHaptic("selection");
            shell.toggleLanguage();
          }}
          onCycleTheme={shell.cycleTheme}
          onTogglePrivacyMask={shell.togglePrivacyMask}
          onOpenMobileSidebar={() => ui.setMobileSidebarOpen(true)}
          onOpenCommandPalette={() => ui.setCommandPaletteOpen(true)}
          onOpenSystemHealth={() => ui.setSystemHealthModalOpen(true)}
          onOpenMajorSelector={() => ui.setShowMajorSelector(true)}
          onOpenAddCourse={() => ui.setAddCourseModalOpen(true)}
          onOpenShare={shell.handleOpenShare}
          onOpenLoadSchedule={() => ui.setLoadScheduleOpen(true)}
          onOpenExport={() => ui.setExportModalOpen(true)}
          onTriggerImportCsv={() => shell.fileInputRef.current?.click()}
          onExportCsv={shell.handleExportCsv}
          onOpenComparison={() => ui.setComparisonOpen(true)}
          onOpenSupport={() => ui.setShowSupportModal(true)}
          onOpenResetConfirm={() => ui.setShowResetConfirm(true)}
          onLogout={() => {
            void shell.handleLogout();
          }}
          showAppToast={shell.showAppToast}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 flex flex-col pb-[calc(68px+env(safe-area-inset-bottom,0px))] md:pb-0 outline-hidden"
        >
          <ErrorBoundary>
            <React.Suspense fallback={<PageLoadingFallback />}>
              {(currentRoute === "plan" || currentRoute === "calendar") && (
                <PlanPage
                  courses={academic.courses}
                  completedCourses={academic.completedCourses}
                  plannedCourses={academic.plannedCourses}
                  onToggleComplete={shell.handleToggleComplete}
                  onPlanCourse={shell.handlePlanCourse}
                  activeMajorName={academic.activeMajorName}
                  activeMajorId={academic.activeMajorId}
                  onSelectMajor={() => ui.setShowMajorSelector(true)}
                  onNavigateToSemesterPlanning={() =>
                    navigateTo("semester-planning")
                  }
                  onAddCourse={() => ui.setAddCourseModalOpen(true)}
                  weeklySchedule={schedule.weeklySchedule}
                  courseGrades={academic.courseGrades}
                  failedCourseIds={academic.failedCourseIds}
                  selectedElectives={academic.selectedElectives}
                  setSelectedElectives={academic.setSelectedElectives}
                  setPlannedCourses={academic.setPlannedCourses}
                  categoryRequirements={academic.categoryRequirements}
                />
              )}

              {currentRoute === "semester-planning" && (
                <SemesterPlanningPage
                  courses={academic.courses}
                  completedCourses={academic.completedCourses}
                  plannedCourses={academic.plannedCourses}
                  setPlannedCourses={academic.setPlannedCourses}
                  currentPlanningSemester={academic.currentPlanningSemester}
                  setCurrentPlanningSemester={
                    shell.handleSetCurrentPlanningSemester
                  }
                  onNavigateBackToPlan={() => navigateTo("plan")}
                  hasHighGpa={(currentStudent?.gpa ?? 0) >= 80}
                  completedCreditsPerCategory={
                    shell.completedCreditsPerCategory
                  }
                  categoryRequirements={academic.categoryRequirements}
                  currentStudent={currentStudent}
                  courseGrades={academic.courseGrades}
                  onOpenRecordsModal={() => ui.setRecordsModalOpen(true)}
                  onOpenCalendarModal={() => ui.setCalendarModalOpen(true)}
                />
              )}

              {currentRoute === "courses" && (
                <CoursesPage
                  courses={academic.courses}
                  completedCourses={academic.completedCourses}
                  plannedCourses={academic.plannedCourses}
                  courseGrades={academic.courseGrades}
                  currentGpa={currentStudent?.gpa ?? undefined}
                  currentPlanningSemester={academic.currentPlanningSemester}
                  categoryRequirements={academic.categoryRequirements}
                  onNavigate={navigateTo}
                  onToggleComplete={shell.handleToggleComplete}
                  onToggleEquivalent={shell.handleToggleEquivalent}
                  onPlanCourse={shell.handlePlanCourse}
                  activeMajorName={academic.activeMajorName}
                  onSelectMajor={() => ui.setShowMajorSelector(true)}
                  syncTimeText={shell.syncTimeText}
                  weeklySchedule={schedule.weeklySchedule}
                  setWeeklySchedule={schedule.setWeeklySchedule}
                />
              )}

              {currentRoute === "schedule" && (
                <WeeklySchedulePage
                  courses={academic.courses}
                  plannedCourses={academic.plannedCourses}
                  weeklySchedule={schedule.weeklySchedule}
                  setWeeklySchedule={schedule.setWeeklySchedule}
                  onShareSchedule={shell.handleOpenShare}
                  onOpenScheduleSolver={() =>
                    ui.setWeeklyScheduleModalOpen(true)
                  }
                  syncTimeText={shell.syncTimeText}
                  completedCourses={academic.completedCourses}
                />
              )}

              {currentRoute === "gpa" &&
                (FEATURE_FLAGS.gpaLocked ? (
                  <div
                    dir="rtl"
                    className="flex-1 flex items-center justify-center p-6"
                  >
                    <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center shadow-sm space-y-4">
                      <div className="mx-auto w-12 h-12 rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)]">
                        <Lock size={22} aria-hidden="true" />
                      </div>
                      <div className="space-y-1.5">
                        <h1 className="text-lg font-bold text-[var(--text-primary)]">
                          قسم المعدل والعلامات مغلق حالياً
                        </h1>
                        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                          تم إغلاق هذا القسم مؤقتاً وسيُعاد فتحه لاحقاً. يمكنك
                          متابعة تخطيط موادك وجدولك بشكل طبيعي.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigateTo("plan")}
                        className="inline-flex items-center justify-center h-9 px-4 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-primary-text)] hover:bg-[var(--accent-primary-hover)] text-sm font-semibold transition-colors cursor-pointer"
                      >
                        العودة إلى الخطة
                      </button>
                    </div>
                  </div>
                ) : (
                  <GPAPage
                    courses={academic.courses}
                    completedCourses={academic.completedCourses}
                    courseGrades={academic.courseGrades}
                    setCourseGrades={academic.setCourseGrades}
                    failedCourseIds={new Set(academic.failedCourseIds)}
                    setFailedCourseIds={(ids) =>
                      academic.setFailedCourseIds(Array.from(ids))
                    }
                    activeMajorName={academic.activeMajorName}
                    onSelectMajor={() => ui.setShowMajorSelector(true)}
                    categoryRequirements={academic.categoryRequirements}
                    totalDegreeCredits={shell.degreeTotalCredits}
                  />
                ))}

              {currentRoute === "login" && (
                <LoginPage
                  onLoginSuccess={shell.handleLoginSuccess}
                  onContinueAsGuest={() => navigateTo("plan")}
                  onRetrieveCode={shell.handleLoadSharedSchedule}
                />
              )}
            </React.Suspense>
          </ErrorBoundary>
        </main>

        <MobileBottomNav currentRoute={currentRoute} />
      </div>

      {ui.toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)] px-3.5 py-2 rounded-lg shadow-[var(--shadow-pop)] flex items-center gap-2 text-[13px] font-medium"
        >
          <CheckCircle2 size={16} className="text-[var(--accent)] shrink-0" />
          <span>{ui.toastMessage}</span>
        </div>
      )}

      {ui.undoSnapshot && (
        <UndoToast
          message="تمت إعادة ضبط الخطة."
          onUndo={shell.handleUndoReset}
          onDismiss={() => ui.setUndoSnapshot(null)}
          durationMs={7000}
        />
      )}

      <React.Suspense fallback={null}>
        <GlobalModalsContainer
          currentRoute={currentRoute}
          navigateTo={navigateTo}
          isAdmin={shell.isAdmin}
          isDarkMode={shell.isDarkMode}
          earnedCredits={shell.earnedCredits}
          degreeTotalCredits={shell.degreeTotalCredits}
          onConfirmReset={shell.handleConfirmReset}
          onSelectMajor={shell.handleSelectMajor}
          onCreateSharedLink={shell.handleCreateSharedLink}
          onLoadSharedSchedule={shell.handleLoadSharedSchedule}
          onApplySharedSchedule={shell.applySharedSchedule}
          onAddCustomCourse={shell.handleAddCustomCourse}
          onApplyExemption={shell.handleApplyExemption}
        />

        {(currentRoute === "plan" ||
          currentRoute === "semester-planning" ||
          currentRoute === "courses") && (
          <AcademicAuditPrint
            courses={academic.courses}
            completedCourses={academic.completedCourses}
            plannedCourses={academic.plannedCourses}
            courseGrades={academic.courseGrades}
            activeMajorName={academic.activeMajorName}
            studentName={currentStudent?.studentName || "طالب جامعي"}
            studentId={currentStudent?.studentId || "—"}
            college={currentStudent?.college}
            totalCredits={shell.degreeTotalCredits}
            currentStudent={currentStudent}
            categoryRequirements={academic.categoryRequirements}
          />
        )}
      </React.Suspense>

      <input
        ref={shell.fileInputRef}
        type="file"
        accept=".csv"
        onChange={shell.handleImportCsv}
        className="hidden"
        aria-hidden="true"
      />
    </div>
  );
}

export default App;
