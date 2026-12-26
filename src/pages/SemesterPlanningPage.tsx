import React from "react";
import { CheckCircle2 } from "lucide-react";
import {
  MultiColumnRoadmapView,
  ScenarioSaveModal,
} from "../components/planner";
import type { SemesterPlanningPageProps } from "./semesterPlanning/types";
import { checkCourseSeasonality } from "./semesterPlanning/planningHelpers";
import { useSemesterPlanning } from "./semesterPlanning/useSemesterPlanning";
import { PlanningHeader } from "./semesterPlanning/PlanningHeader";
import { TranscriptSemesterView } from "./semesterPlanning/TranscriptSemesterView";
import { AvailableCoursesPanel } from "./semesterPlanning/AvailableCoursesPanel";
import { PlannedCoursesPanel } from "./semesterPlanning/PlannedCoursesPanel";
import { MobilePlannedSheet } from "./semesterPlanning/MobilePlannedSheet";
import { ClearSemesterModal } from "./semesterPlanning/ClearSemesterModal";

export type { SemesterPlanningPageProps };

export const SemesterPlanningPage: React.FC<SemesterPlanningPageProps> = (
  props,
) => {
  const vm = useSemesterPlanning(props);

  return (
    <div
      dir="rtl"
      className="w-full min-h-[calc(100dvh-52px)] md:h-[calc(100dvh-52px)] md:overflow-hidden bg-[var(--bg)] flex flex-col text-[var(--text)]"
    >
      {vm.toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 right-6 z-[var(--z-toast)] px-4 py-3 bg-[var(--surface)] border border-[var(--accent)] text-[var(--text)] rounded-[var(--r-control)] text-[14px] font-medium flex items-center gap-2"
        >
          <CheckCircle2 size={16} className="text-[var(--accent)] shrink-0" />
          <span>{vm.toastMessage}</span>
        </div>
      )}

      <div data-feature-tour="semester-select semester-layout semester-auto-plan semester-plan-options">
        <PlanningHeader
          onNavigateBackToPlan={props.onNavigateBackToPlan}
          isTranscriptSemester={vm.isTranscriptSemester}
          activeTranscriptRecord={vm.activeTranscriptRecord}
          hasAcademicWarning={vm.hasAcademicWarning}
          isAutoHighGpaEligible={vm.isAutoHighGpaEligible}
          localHighGpa={vm.localHighGpa}
          setLocalHighGpa={vm.setLocalHighGpa}
          creditLimit={vm.creditLimit}
          activeSemester={vm.activeSemester}
          setCurrentPlanningSemester={vm.setCurrentPlanningSemester}
          scopedSemesters={vm.scopedSemesters}
          transcriptSemestersMap={vm.transcriptSemestersMap}
          upcomingPlanningSemester={vm.upcomingPlanningSemester}
          layoutView={vm.layoutView}
          setLayoutView={vm.setLayoutView}
          autoPlanMenuRef={vm.autoPlanMenuRef}
          showAutoPlanDropdown={vm.showAutoPlanDropdown}
          setShowAutoPlanDropdown={vm.setShowAutoPlanDropdown}
          handleAutoPlanToGraduation={vm.handleAutoPlanToGraduation}
          moreActionsRef={vm.moreActionsRef}
          showMoreActions={vm.showMoreActions}
          setShowMoreActions={vm.setShowMoreActions}
          scenarios={vm.scenarios}
          activeScenarioId={vm.activeScenarioId}
          handleSwitchScenario={vm.handleSwitchScenario}
          handleSaveNewScenario={vm.handleSaveNewScenario}
        />
      </div>

      {vm.layoutView === "multi" ? (
        <MultiColumnRoadmapView
          multiScrollRef={vm.multiScrollRef}
          semesters={vm.scopedSemesters}
          transcriptSemestersMap={vm.transcriptSemestersMap}
          lockedSemesters={vm.lockedSemesters}
          plannedCourses={props.plannedCourses}
          coursesById={vm.coursesById}
          activeSemester={vm.activeSemester}
          localHighGpa={vm.localHighGpa}
          dragOverSemester={vm.dragOverSemester}
          draggedCourseId={vm.draggedCourseId}
          bottleneckMap={vm.bottleneckMap}
          getSemesterCreditLimit={vm.getSemesterCreditLimit}
          checkCoursePrerequisites={vm.checkPrereqsForSemester}
          checkCourseSeasonality={checkCourseSeasonality}
          setDragOverSemester={vm.setDragOverSemester}
          setDraggedCourseId={vm.setDraggedCourseId}
          handleMoveCourseToSemester={vm.handleMoveCourseToSemester}
          handleToggleLockSemester={vm.handleToggleLockSemester}
          handleRemoveCourse={vm.handleRemoveCourse}
          onSelectSemester={(sem) => {
            vm.setCurrentPlanningSemester(sem);
            vm.setLayoutView("single");
          }}
        />
      ) : vm.isTranscriptSemester && vm.activeTranscriptRecord ? (
        <TranscriptSemesterView
          activeTranscriptRecord={vm.activeTranscriptRecord}
          activeSemester={vm.activeSemester}
          upcomingPlanningSemester={vm.upcomingPlanningSemester}
          setCurrentPlanningSemester={vm.setCurrentPlanningSemester}
          onOpenRecordsModal={props.onOpenRecordsModal}
          showToast={vm.showToast}
        />
      ) : (
        <div className="flex-1 flex flex-col md:flex-row divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-[var(--line)] overflow-hidden min-h-0">
          <div
            data-feature-tour="semester-course-pool semester-course-details"
            className="flex-1 md:flex-none md:w-[54%] lg:w-[52%] flex flex-col min-w-0 min-h-0 overflow-hidden"
          >
            <AvailableCoursesPanel
              searchQuery={vm.searchQuery}
              setSearchQuery={vm.setSearchQuery}
              hourFilter={vm.hourFilter}
              setHourFilter={vm.setHourFilter}
              availableCoursesCount={vm.availableCoursesCount}
              groupedAvailable={vm.groupedAvailable}
              collapsedCategories={vm.collapsedCategories}
              setCollapsedCategories={vm.setCollapsedCategories}
              areAllOpen={vm.areAllOpen}
              handleToggleAllCategories={vm.handleToggleAllCategories}
              effectiveCategoryRequirements={vm.effectiveCategoryRequirements}
              categoryProgress={vm.categoryProgress}
              activeSemester={vm.activeSemester}
              currentSemesterPlannedIds={vm.currentSemesterPlannedIds}
              plannedCourses={props.plannedCourses}
              lockedSemesters={vm.lockedSemesters}
              completedCourses={props.completedCourses}
              allPrev={vm.allPrev}
              bottleneckMap={vm.bottleneckMap}
              checkCourseSeasonality={checkCourseSeasonality}
              checkCoursePrerequisites={vm.checkPrereqsForSemester}
              handleAddCourse={vm.handleAddCourse}
              handleRemoveCourse={vm.handleRemoveCourse}
            />
          </div>

          <div
            data-feature-tour="semester-schedule semester-summary"
            className="hidden md:flex md:w-[46%] lg:w-[48%] flex-col min-w-0 min-h-0 overflow-hidden"
          >
            <PlannedCoursesPanel
              activeSemester={vm.activeSemester}
              currentSemesterPlannedIds={vm.currentSemesterPlannedIds}
              coursesById={vm.coursesById}
              lockedSemesters={vm.lockedSemesters}
              scheduleFeasibility={vm.scheduleFeasibility}
              bottleneckMap={vm.bottleneckMap}
              checkCoursePrerequisites={vm.checkPrereqsForSemester}
              checkCourseSeasonality={checkCourseSeasonality}
              handleToggleLockSemester={vm.handleToggleLockSemester}
              handleAutoSuggestForActiveSemester={
                vm.handleAutoSuggestForActiveSemester
              }
              handleClearSemester={vm.handleClearSemester}
              handleRemoveCourse={vm.handleRemoveCourse}
              handleCommitSemester={vm.handleCommitSemester}
              currentPlannedCredits={vm.currentPlannedCredits}
              creditLimit={vm.creditLimit}
              isOverLimit={vm.isOverLimit}
              excessCredits={vm.excessCredits}
              estimatedTuition={vm.estimatedTuition}
            />
          </div>
        </div>
      )}

      {vm.layoutView === "single" && (
        <MobilePlannedSheet
          isTranscriptSemester={vm.isTranscriptSemester}
          activeTranscriptRecord={vm.activeTranscriptRecord}
          activeSemester={vm.activeSemester}
          upcomingPlanningSemester={vm.upcomingPlanningSemester}
          setCurrentPlanningSemester={vm.setCurrentPlanningSemester}
          showToast={vm.showToast}
          currentPlannedCredits={vm.currentPlannedCredits}
          creditLimit={vm.creditLimit}
          isOverLimit={vm.isOverLimit}
          excessCredits={vm.excessCredits}
          estimatedTuition={vm.estimatedTuition}
          currentSemesterPlannedIds={vm.currentSemesterPlannedIds}
          showMobilePlannedSheet={vm.showMobilePlannedSheet}
          setShowMobilePlannedSheet={vm.setShowMobilePlannedSheet}
          handleCommitSemester={vm.handleCommitSemester}
          handleClearSemester={vm.handleClearSemester}
          handleMoveCourseSemester={vm.handleMoveCourseSemester}
          handleRemoveCourse={vm.handleRemoveCourse}
          lockedSemesters={vm.lockedSemesters}
          coursesById={vm.coursesById}
          checkCoursePrerequisites={vm.checkPrereqsForSemester}
          checkCourseSeasonality={checkCourseSeasonality}
          bottleneckMap={vm.bottleneckMap}
          currentSemesterIndex={vm.currentSemesterIndex}
        />
      )}

      <ClearSemesterModal
        isOpen={vm.confirmClearOpen}
        onClose={() => vm.setConfirmClearOpen(false)}
        activeSemester={vm.activeSemester}
        onConfirmClear={vm.executeClearSemester}
      />

      <ScenarioSaveModal
        isOpen={vm.saveScenarioModalOpen}
        onClose={() => vm.setSaveScenarioModalOpen(false)}
        scenarioName={vm.newScenarioName}
        setScenarioName={vm.setNewScenarioName}
        onConfirmSave={vm.handleConfirmSaveScenario}
      />
    </div>
  );
};

export default SemesterPlanningPage;
