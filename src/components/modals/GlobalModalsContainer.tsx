import React, { Suspense } from "react";
import { useUIStore } from "../../stores/useUIStore";
import { useAcademicStore } from "../../stores/useAcademicStore";
import { useScheduleStore } from "../../stores/useScheduleStore";
import { lazyWithRetry } from "../../utils/lazyWithRetry";
import { AppRoute } from "../../router";
import { Course } from "../../data";
import { SharedScheduleSnapshot } from "../../core/sharedSchedules";
import {
  getStudentCreditLimits,
  hasStudentAcademicWarning,
} from "../../core/academicPolicy";
import { isCourseAvailable } from "../../core/courseProgress";
import { SEMESTERS } from "../../constants";
import { FEATURE_FLAGS } from "../../constants/featureFlags";

const ResetConfirmationModal = lazyWithRetry(() =>
  import("./ResetConfirmationModal").then((m) => ({
    default: m.ResetConfirmationModal,
  })),
);
const MajorSelectorModal = lazyWithRetry(() =>
  import("./MajorSelectorModal").then((m) => ({
    default: m.MajorSelectorModal,
  })),
);
const SupportModal = lazyWithRetry(() => import("./SupportModal"));
const ExportModal = lazyWithRetry(() => import("./ExportModal"));
const WeeklyScheduleModal = lazyWithRetry(() =>
  import("./WeeklyScheduleModal").then((m) => ({
    default: m.WeeklyScheduleModal,
  })),
);
const AddCourseModal = lazyWithRetry(() =>
  import("./AddCourseModal").then((m) => ({
    default: m.AddCourseModal,
  })),
);
const StudentRecordsModal = lazyWithRetry(() =>
  import("./StudentRecordsModal").then((m) => ({
    default: m.StudentRecordsModal,
  })),
);
const AcademicCalendarModal = lazyWithRetry(() =>
  import("./AcademicCalendarModal").then((m) => ({
    default: m.AcademicCalendarModal,
  })),
);
const SystemHealthModal = lazyWithRetry(() =>
  import("./SystemHealthModal").then((m) => ({
    default: m.SystemHealthModal,
  })),
);
const AcademicAdvisorModal = lazyWithRetry(() =>
  import("./AcademicAdvisorModal").then((m) => ({
    default: m.AcademicAdvisorModal,
  })),
);
const ThemeStudioModal = lazyWithRetry(() =>
  import("./ThemeStudioModal").then((m) => ({
    default: m.ThemeStudioModal,
  })),
);
import {
  ShareScheduleModal,
  LoadScheduleModal,
  SharedSchedulePreviewModal,
} from "./SharedScheduleModals";
import { CommandPaletteModal } from "./CommandPaletteModal";
import { CourseComparisonDrawer } from "./CourseComparisonDrawer";

export interface GlobalModalsContainerProps {
  currentRoute: AppRoute;
  navigateTo: (route: AppRoute) => void;
  isAdmin: boolean;
  isDarkMode: boolean;
  earnedCredits: number;
  degreeTotalCredits: number;
  onConfirmReset: () => void;
  onSelectMajor: (majorId: string) => void;
  onCreateSharedLink: () => Promise<void>;
  onLoadSharedSchedule: (code: string) => Promise<void>;
  onApplySharedSchedule: (
    schedule: SharedScheduleSnapshot,
    code: string,
  ) => void;
  onAddCustomCourse: (course: Course) => void;
  onApplyExemption: (courseCode: string, shouldExempt: boolean) => void;
}

export const GlobalModalsContainer: React.FC<GlobalModalsContainerProps> = ({
  currentRoute,
  navigateTo,
  isAdmin,
  isDarkMode,
  earnedCredits,
  degreeTotalCredits,
  onConfirmReset,
  onSelectMajor,
  onCreateSharedLink,
  onLoadSharedSchedule,
  onApplySharedSchedule,
  onAddCustomCourse,
  onApplyExemption,
}) => {
  const ui = useUIStore();
  const academic = useAcademicStore();
  const schedule = useScheduleStore();

  const {
    courses,
    completedCourses,
    plannedCourses,
    courseGrades,
    categoryRequirements,
    currentStudent,
    activeMajorId,
    selectedElectives,
    failedCourseIds,
    planStartSemester,
    planEndSemester,
    hidePastSemesters,
    currentPlanningSemester,
  } = academic;

  const { weeklySchedule, setWeeklySchedule } = schedule;

  const showCalendar = ui.isCalendarModalOpen || currentRoute === "calendar";
  const closeCalendar = () => {
    ui.setCalendarModalOpen(false);
    if (currentRoute === "calendar") {
      navigateTo("plan");
    }
  };

  const handleApplyRecommendedPlan = (recCourses: Course[]) => {
    const targetSemester = currentPlanningSemester || SEMESTERS[0] || "";
    const coursesById = new Map(courses.map((c) => [c.id, c]));
    let currentSemCredits = Object.entries(plannedCourses)
      .filter(([, sem]) => sem === targetSemester)
      .reduce(
        (sum, [courseId]) => sum + (coursesById.get(courseId)?.credits ?? 3),
        0,
      );

    const { maxCredits } = getStudentCreditLimits({
      student: currentStudent,
      semesterName: targetSemester,
    });

    const nextPlanned = { ...plannedCourses };
    let addedCount = 0;

    for (const course of recCourses) {
      if (completedCourses.has(course.id)) continue;
      if (nextPlanned[course.id] === targetSemester) continue;
      if (!isCourseAvailable(course, completedCourses, courses)) continue;
      const credits = course.credits ?? 3;
      if (currentSemCredits + credits > maxCredits) continue;
      nextPlanned[course.id] = targetSemester;
      currentSemCredits += credits;
      addedCount += 1;
    }

    if (addedCount > 0) {
      academic.setPlannedCourses(nextPlanned);
      ui.showToast(
        `تمت إضافة ${addedCount} مساقات مقترحة إلى خطة ${targetSemester} بنجاح.`,
      );
    } else {
      ui.showToast(
        `لم تتم إضافة مساقات جديدة؛ إما أنها مخططة/مكتملة مسبقاً أو تجاوزت حد الساعات (${maxCredits} س) في ${targetSemester}.`,
      );
    }
  };

  return (
    <Suspense fallback={null}>
      {ui.showResetConfirm && (
        <ResetConfirmationModal
          showResetConfirm={ui.showResetConfirm}
          onClose={() => ui.setShowResetConfirm(false)}
          onConfirm={onConfirmReset}
        />
      )}

      {ui.showMajorSelector && (
        <MajorSelectorModal
          isOpen={ui.showMajorSelector}
          onClose={() => ui.setShowMajorSelector(false)}
          onSelectMajor={onSelectMajor}
          currentMajorId={activeMajorId}
          isGuest={!currentStudent}
          onOpenLogin={
            FEATURE_FLAGS.edugateImportEnabled
              ? () => navigateTo("login")
              : undefined
          }
        />
      )}

      {ui.showSupportModal && (
        <SupportModal
          isSupportModalOpen={ui.showSupportModal}
          onClose={() => ui.setShowSupportModal(false)}
        />
      )}

      {ui.isExportModalOpen && (
        <ExportModal
          isExportModalOpen={ui.isExportModalOpen}
          onClose={() => ui.setExportModalOpen(false)}
          completedCredits={earnedCredits}
          plannedCourses={plannedCourses}
          completedCourses={completedCourses}
          courses={courses}
          courseGrades={courseGrades}
          weeklySchedule={weeklySchedule}
          selectedElectives={selectedElectives}
          failedCourseIds={failedCourseIds}
          planStartSemester={planStartSemester}
          planEndSemester={planEndSemester}
          hidePastSemesters={hidePastSemesters}
          darkMode={isDarkMode}
          categoryRequirements={categoryRequirements}
          totalDegreeCredits={degreeTotalCredits}
          activeMajorId={activeMajorId}
        />
      )}

      {ui.isShareScheduleOpen && (
        <ShareScheduleModal
          isOpen={ui.isShareScheduleOpen}
          onClose={() => ui.setShareScheduleOpen(false)}
          code={ui.shareCode}
          loading={ui.isSharing}
          error={ui.shareError}
          onCreate={onCreateSharedLink}
        />
      )}

      {ui.isLoadScheduleOpen && (
        <LoadScheduleModal
          isOpen={ui.isLoadScheduleOpen}
          onClose={() => ui.setLoadScheduleOpen(false)}
          loading={ui.isLoadScheduleLoading}
          error={ui.loadScheduleError}
          onLoad={onLoadSharedSchedule}
        />
      )}

      {ui.loadedSchedule && (
        <SharedSchedulePreviewModal
          schedule={ui.loadedSchedule.schedule}
          code={ui.loadedSchedule.code}
          warning={ui.loadedSchedule.viewCountWarning}
          onClose={() => ui.setLoadedSchedule(null)}
          onApply={() => {
            if (ui.loadedSchedule) {
              onApplySharedSchedule(
                ui.loadedSchedule.schedule,
                ui.loadedSchedule.code,
              );
              ui.setLoadedSchedule(null);
            }
          }}
        />
      )}

      {ui.isWeeklyScheduleModalOpen && (
        <WeeklyScheduleModal
          isOpen={ui.isWeeklyScheduleModalOpen}
          onClose={() => ui.setWeeklyScheduleModalOpen(false)}
          plannedCourses={plannedCourses}
          courses={courses}
          weeklySchedule={weeklySchedule}
          setWeeklySchedule={setWeeklySchedule}
          completedCourses={completedCourses}
          activeMajorId={activeMajorId}
          totalDegreeCredits={degreeTotalCredits}
        />
      )}

      {ui.isAddCourseModalOpen && (
        <AddCourseModal
          isOpen={ui.isAddCourseModalOpen}
          onClose={() => ui.setAddCourseModalOpen(false)}
          onAddCourse={onAddCustomCourse}
        />
      )}

      {ui.isRecordsModalOpen && (
        <StudentRecordsModal
          isOpen={ui.isRecordsModalOpen}
          onClose={() => ui.setRecordsModalOpen(false)}
          profile={currentStudent}
          onOpenSyncModal={() => {
            ui.setRecordsModalOpen(false);
            navigateTo("login");
          }}
          completedCourseIds={completedCourses}
          onApplyExemption={onApplyExemption}
        />
      )}

      {showCalendar && (
        <AcademicCalendarModal isOpen={true} onClose={closeCalendar} />
      )}

      {ui.isSystemHealthModalOpen && (
        <SystemHealthModal
          isOpen={true}
          onClose={() => ui.setSystemHealthModalOpen(false)}
        />
      )}

      {ui.isAdvisorModalOpen && (
        <AcademicAdvisorModal
          isOpen={true}
          onClose={() => ui.setAdvisorModalOpen(false)}
          courses={courses}
          completedCourses={completedCourses}
          studentGpa={
            typeof currentStudent?.gpa === "number" ? currentStudent.gpa : 75
          }
          hasAcademicWarning={hasStudentAcademicWarning(currentStudent)}
          completedHours={earnedCredits}
          onApplyRecommendedPlan={handleApplyRecommendedPlan}
        />
      )}

      <CommandPaletteModal
        isOpen={ui.isCommandPaletteOpen}
        onClose={() => ui.setCommandPaletteOpen(false)}
        courses={courses}
        completedCourses={completedCourses}
        onNavigate={(route) => {
          navigateTo(route);
          ui.setCommandPaletteOpen(false);
        }}
        onOpenExport={() => {
          ui.setCommandPaletteOpen(false);
          ui.setExportModalOpen(true);
        }}
        onOpenMajorSelector={() => {
          ui.setCommandPaletteOpen(false);
          ui.setShowMajorSelector(true);
        }}
        onSelectMajor={(majorId) => {
          onSelectMajor(majorId);
          ui.setCommandPaletteOpen(false);
        }}
        onOpenComparison={() => {
          ui.setCommandPaletteOpen(false);
          ui.setComparisonOpen(true);
        }}
        onOpenCalendar={() => {
          ui.setCommandPaletteOpen(false);
          ui.setCalendarModalOpen(true);
        }}
        onOpenSystemHealth={
          isAdmin
            ? () => {
                ui.setCommandPaletteOpen(false);
                ui.setSystemHealthModalOpen(true);
              }
            : undefined
        }
        onOpenAdvisor={() => {
          ui.setCommandPaletteOpen(false);
          ui.setAdvisorModalOpen(true);
        }}
        onPrintTranscript={() => {
          ui.setCommandPaletteOpen(false);
          window.print();
        }}
        activeMajorId={activeMajorId}
      />

      <CourseComparisonDrawer
        isOpen={ui.isComparisonOpen}
        onClose={() => ui.setComparisonOpen(false)}
        courses={courses}
        completedCourses={completedCourses}
        plannedCourses={plannedCourses}
        onToggleComplete={academic.toggleCompleteCourse}
        onPlanCourse={(courseId: string) => academic.planCourse(courseId)}
        initialCourseA={
          ui.comparisonCourseId
            ? courses.find((c) => c.id === ui.comparisonCourseId) || null
            : null
        }
      />

      {ui.isThemeStudioOpen && (
        <ThemeStudioModal
          isOpen={ui.isThemeStudioOpen}
          onClose={() => ui.setThemeStudioOpen(false)}
        />
      )}
    </Suspense>
  );
};
