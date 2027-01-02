import React from "react";
import { ReactFlowProvider } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { CheckCircle2 } from "lucide-react";
import { PlannerNodeActionsContext } from "../components/planner/PlannerNodeActionsContext";
import { CourseSidebar } from "../components/planner/CourseSidebar";
import { MajorTransferModal } from "../components/modals/MajorTransferModal";
import { useAuthStore, useUIStore } from "../stores";
import type { PlanPageProps } from "./plan/types";
import { usePlanController } from "./plan/usePlanController";
import { PlanHeader } from "./plan/PlanHeader";
import { PlanOnboardingBanner } from "./plan/PlanOnboardingBanner";
import { PlanCanvas } from "./plan/PlanCanvas";
import { formatPrerequisiteRule } from "../core/courseProgress";

const ExportModal = React.lazy(
  () => import("../components/modals/ExportModal"),
);

export type { PlanPageProps };

function PlanFlowContent(props: PlanPageProps) {
  const vm = usePlanController(props);
  const currentStudent = useAuthStore((s) => s.currentStudent);
  const isGuestBannerDismissed = useUIStore((s) => s.isGuestBannerDismissed);
  const setGuestBannerDismissed = useUIStore((s) => s.setGuestBannerDismissed);
  const {
    courses,
    completedCourses,
    plannedCourses,
    onToggleComplete,
    onPlanCourse,
    activeMajorName,
    activeMajorId,
    onNavigateToSemesterPlanning,
    onAddCourse,
    weeklySchedule = {},
    courseGrades = {},
    failedCourseIds = [],
    selectedElectives = {},
    setSelectedElectives,
  } = props;

  const isDarkTheme =
    typeof document !== "undefined" &&
    (document.documentElement.classList.contains("dark") ||
      [
        "dark",
        "warm-espresso",
        "nordic-pine",
        "oxford-blue",
        "oled-pitch-black",
      ].includes(document.documentElement.dataset.theme || ""));

  return (
    <PlannerNodeActionsContext.Provider value={vm.plannerActions}>
      <div
        dir="rtl"
        className="w-full flex-1 min-h-0 md:h-[calc(100dvh-var(--topbar-h))] flex flex-col bg-[var(--bg-canvas)] overflow-hidden"
      >
        <div data-feature-tour="plan-overview plan-major-search plan-view-options plan-filters plan-sync">
          <PlanHeader
            viewMode={vm.viewMode}
            setViewMode={vm.setViewMode}
            earnedCredits={vm.earnedCredits}
            totalDegreeCredits={vm.totalDegreeCredits}
            progressPercent={vm.progressPercent}
            remainingCredits={vm.remainingCredits}
            estimatedSemestersNeeded={vm.estimatedSemestersNeeded}
            showCategoryBreakdown={vm.showCategoryBreakdown}
            setShowCategoryBreakdown={vm.setShowCategoryBreakdown}
            activeMajorName={activeMajorName}
            activeMajorId={activeMajorId}
            searchInputRef={vm.searchInputRef}
            searchQuery={vm.searchQuery}
            setSearchQuery={vm.setSearchQuery}
            optionsMenuRef={vm.optionsMenuRef}
            isOptionsMenuOpen={vm.isOptionsMenuOpen}
            setIsOptionsMenuOpen={vm.setIsOptionsMenuOpen}
            onOpenTransferModal={() => vm.setIsTransferModalOpen(true)}
            onAddCourse={onAddCourse}
            onOpenExportModal={() => vm.setIsExportModalOpen(true)}
            onSharePlanUrl={() => {
              if (typeof window !== "undefined") {
                const base = `${window.location.origin}${window.location.pathname}#/plan`;
                const shareUrl = activeMajorId
                  ? `${base}?major=${encodeURIComponent(activeMajorId)}`
                  : window.location.href;
                if (navigator.clipboard?.writeText) {
                  navigator.clipboard
                    .writeText(shareUrl)
                    .then(() => vm.showToast("تم نسخ رابط الخطة بنجاح"))
                    .catch(() => vm.showToast("تعذر نسخ الرابط تلقائياً"));
                } else {
                  vm.showToast("تعذر النسخ التلقائي في هذا المتصفح");
                }
              }
            }}
            onSyncFromPortal={vm.handleSyncFromPortal}
            yearlyProgress={vm.yearlyProgress}
            effectiveCategoryRequirements={vm.effectiveCategoryRequirements}
            completedCreditsPerCategory={vm.completedCreditsPerCategory}
            standingInfo={vm.standingInfo}
            capstoneThreshold={vm.capstoneThreshold}
            fieldTrainingThreshold={vm.fieldTrainingThreshold}
            statusFilter={vm.statusFilter}
            setStatusFilter={vm.setStatusFilter}
            availableCount={vm.availableCoursesSet.size}
            completedCount={vm.completedInPlanCount}
            totalCoursesCount={courses.length}
            criticalPathResult={vm.criticalPathResult}
            activeCriticalPathId={vm.activeCriticalPathId}
            setActiveCriticalPathId={vm.setActiveCriticalPathId}
            setPinnedCourseId={vm.setPinnedCourseId}
            setA11yMessage={vm.setA11yMessage}
            showGrades={vm.showGrades}
            setShowGrades={vm.setShowGrades}
            layoutMode={vm.layoutMode}
            setLayoutMode={vm.setLayoutMode}
            advisoryPlan={vm.advisoryPlan}
            yearFilter={vm.yearFilter}
            setYearFilter={vm.setYearFilter}
            categoryFilter={vm.categoryFilter}
            setCategoryFilter={vm.setCategoryFilter}
            categories={vm.categories}
            seasonFilter={vm.seasonFilter}
            setSeasonFilter={vm.setSeasonFilter}
            hasActiveFilters={vm.hasActiveFilters}
            filteredCount={vm.filteredCourseIds ? vm.filteredCourseIds.size : 0}
            clearAllFilters={vm.clearAllFilters}
            pinnedCourseId={vm.pinnedCourseId}
            coursesById={vm.coursesById}
          />
        </div>

        {Boolean(currentStudent) &&
          completedCourses.size === 0 &&
          !isGuestBannerDismissed && (
            <PlanOnboardingBanner
              onSyncFromPortal={vm.handleSyncFromPortal}
              onDismiss={() => setGuestBannerDismissed(true)}
            />
          )}

        <div
          aria-live="polite"
          aria-atomic="true"
          className="sr-only"
          id="planner-a11y-announcer"
        >
          {vm.a11yMessage}
        </div>

        <div className="sr-only">
          <h2>
            الخطة الأكاديمية لتخصص{" "}
            {activeMajorName || "الهندسة وتكنولوجيا المعلومات"}
          </h2>
          <p>إجمالي ساعات الخطة: {vm.totalDegreeCredits} ساعة معتمدة.</p>
          {vm.mobileSemestersData.columnHeaders.map((sem) => (
            <section key={sem.column}>
              <h3>
                {sem.title} ({sem.totalCredits} ساعة معتمدة)
              </h3>
              <ul>
                {vm.mobileSemestersData.coursesByColumn[sem.column]?.map(
                  (c) => (
                    <li key={c.id}>
                      <strong>{c.name}</strong> (رمز: {c.id}) - {c.credits}{" "}
                      ساعات.
                      {c.prerequisites &&
                        c.prerequisites.length > 0 &&
                        ` المتطلبات السابقة: ${c.prerequisites.map((p) => formatPrerequisiteRule(p)).join("، ")}`}
                    </li>
                  ),
                )}
              </ul>
            </section>
          ))}
        </div>

        <div
          data-feature-tour="plan-map plan-map-tools"
          className="flex-1 relative flex overflow-hidden min-h-0"
        >
          <PlanCanvas
            isMobile={vm.isMobile}
            viewMode={vm.viewMode}
            mobileSemestersData={vm.mobileSemestersData}
            completedCourses={completedCourses}
            plannedCourses={plannedCourses}
            availableCoursesSet={vm.availableCoursesSet}
            availableCoursesList={vm.availableCoursesList}
            filteredCourseIds={vm.filteredCourseIds}
            searchQuery={vm.searchQuery}
            onSearchQueryChange={vm.setSearchQuery}
            onSelectCourseId={vm.setSelectedCourseId}
            onFocusCourse={vm.handleFocusCourse}
            onToggleComplete={onToggleComplete}
            onPlanCourse={onPlanCourse}
            courses={courses}
            listGroupBy={vm.listGroupBy}
            setListGroupBy={vm.setListGroupBy}
            pinnedCourseId={vm.pinnedCourseId}
            setPinnedCourseId={vm.setPinnedCourseId}
            pinnedPath={vm.pinnedPath}
            hoveredCourseId={vm.hoveredCourseId}
            setHoveredCourseId={vm.setHoveredCourseId}
            hoveredPath={vm.hoveredPath}
            onFitPlan={vm.handleFitPlan}
            selectedElectives={selectedElectives}
            setSelectedElectives={setSelectedElectives}
            completedCreditsPerCategory={vm.completedCreditsPerCategory}
            onNavigateToSemesterPlanning={onNavigateToSemesterPlanning}
            effectiveCategoryRequirements={vm.effectiveCategoryRequirements}
            totalDegreeCredits={vm.totalDegreeCredits}
            activeMajorId={activeMajorId}
            clearAllFilters={vm.clearAllFilters}
            canvasNodes={vm.canvasNodes}
            canvasEdges={vm.canvasEdges}
            totalColumns={vm.totalColumns}
            maxNodeY={vm.maxNodeY}
            onNodeClick={vm.handleNodeClick}
            onNodeMouseEnter={vm.handleNodeMouseEnter}
            onNodeMouseLeave={vm.handleNodeMouseLeave}
            onPaneClick={() => {
              vm.setHoveredCourseId(null);
              if (vm.pinnedCourseId) {
                vm.setPinnedCourseId(null);
              } else {
                vm.setSelectedCourseId(null);
              }
            }}
          />

          <CourseSidebar
            course={vm.selectedCourse}
            isOpen={Boolean(vm.selectedCourse)}
            onClose={() => vm.setSelectedCourseId(null)}
            isCompleted={
              vm.selectedCourseId
                ? completedCourses.has(vm.selectedCourseId)
                : false
            }
            isPlanned={
              vm.selectedCourseId
                ? Boolean(plannedCourses[vm.selectedCourseId])
                : false
            }
            isAvailable={
              vm.selectedCourseId
                ? vm.availableCoursesSet.has(vm.selectedCourseId)
                : false
            }
            isPinned={
              vm.selectedCourseId
                ? vm.pinnedCourseId === vm.selectedCourseId
                : false
            }
            onTogglePin={vm.handleTogglePin}
            onToggleComplete={onToggleComplete}
            onPlanCourse={onPlanCourse}
            onSelectCourse={(id) => vm.setSelectedCourseId(id)}
            allCoursesMap={vm.allCoursesMapCombined}
            unlockedCourses={vm.unlockedCourses}
            matchingCriticalPaths={vm.matchingCriticalPaths}
            activeMajorId={activeMajorId}
          />
        </div>

        <MajorTransferModal
          isOpen={vm.isTransferModalOpen}
          onClose={() => vm.setIsTransferModalOpen(false)}
          currentMajorId={
            activeMajorId ||
            (activeMajorName?.includes("أنظمة") ? "cse-2023" : "general")
          }
          currentMajorName={activeMajorName || "التخصص الحالي"}
          completedCourses={completedCourses}
          courseGrades={courseGrades}
          allCourses={courses}
          onApplyTransfer={vm.handleApplyMajorTransfer}
        />

        {vm.isExportModalOpen && (
          <React.Suspense fallback={null}>
            <ExportModal
              isExportModalOpen={vm.isExportModalOpen}
              onClose={() => vm.setIsExportModalOpen(false)}
              completedCredits={vm.earnedCredits}
              plannedCourses={plannedCourses}
              completedCourses={completedCourses}
              courses={courses}
              courseGrades={courseGrades}
              weeklySchedule={weeklySchedule}
              selectedElectives={selectedElectives}
              failedCourseIds={failedCourseIds}
              planStartSemester="السنة الأولى - الفصل الأول"
              planEndSemester={
                vm.totalDegreeCredits <= 80
                  ? "السنة الثانية - الفصل الثاني"
                  : vm.totalDegreeCredits <= 140
                    ? "السنة الرابعة - الفصل الثاني"
                    : "السنة الخامسة - الفصل الثاني"
              }
              hidePastSemesters={false}
              darkMode={isDarkTheme}
              categoryRequirements={vm.effectiveCategoryRequirements}
              totalDegreeCredits={vm.totalDegreeCredits}
            />
          </React.Suspense>
        )}

        {vm.toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)] px-3.5 py-2 rounded-lg shadow-[var(--shadow-pop)] flex items-center gap-2 text-[13px] font-medium"
          >
            <CheckCircle2 size={16} className="text-[var(--accent)] shrink-0" />
            <span>{vm.toastMessage}</span>
          </div>
        )}
      </div>
    </PlannerNodeActionsContext.Provider>
  );
}

export function PlanPage(props: PlanPageProps) {
  return (
    <ReactFlowProvider>
      <PlanFlowContent {...props} />
    </ReactFlowProvider>
  );
}

export default PlanPage;
