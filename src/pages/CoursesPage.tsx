import React, {
  useState,
  useMemo,
  useEffect,
  useRef,
  useCallback,
} from "react";
import type { Course, ScheduleEntry } from "../data";
import { calculateDegreeCredits } from "../core/courseProgress";
import { toggleTrackSection } from "../core/seatTracker";
import type { CatalogSection } from "../services/scheduleSolver";
import { SEMESTERS } from "../constants";
import type { AppRoute } from "../router";
import { DoctorScheduleModal } from "../components/modals/DoctorScheduleModal";
import { buildScheduleEntryFromSection } from "../core/sectionSwap";
import { useVirtualizer } from "../hooks/useVirtualizer";
import { triggerHaptic } from "../utils/haptics";
import { useAcademicStore } from "../stores";
import {
  computeEffectiveBaseGpa,
  calculateCourseGpaImpact,
} from "./courses/coursesUtils";
import {
  CoursesHeaderFilters,
  type CoursesStatusFilter,
} from "./courses/CoursesHeaderFilters";
import { CourseRow } from "./courses/CourseRow";
import { CoursesCatalogTable } from "./courses/CoursesCatalogTable";
import { CoursesFloatingToasts } from "./courses/CoursesFloatingToasts";
import { GpaImpactModal } from "./courses/GpaImpactModal";
import { SeatTrackingModal } from "./courses/SeatTrackingModal";
import { useCoursesTracking } from "./courses/useCoursesTracking";
import { useCoursesCatalogState } from "./courses/useCoursesCatalogState";

interface CoursesPageProps {
  courses: Course[];
  completedCourses: Set<string>;
  plannedCourses: Record<string, string>;
  courseGrades?: Record<string, number>;
  currentGpa?: number;
  currentPlanningSemester?: string | null;
  categoryRequirements?: Record<string, number>;
  onNavigate?: (route: AppRoute) => void;
  onToggleComplete: (courseId: string) => void;
  onToggleEquivalent?: (courseId: string) => void;
  onPlanCourse: (courseId: string) => void;
  activeMajorName?: string;
  syncTimeText?: string;
  syncLastUpdatedAt?: string | null;
  weeklySchedule?: Record<string, Record<string, ScheduleEntry>>;
  setWeeklySchedule?: React.Dispatch<
    React.SetStateAction<Record<string, Record<string, ScheduleEntry>>>
  >;
  failedCourseIds?: Set<string> | string[];
}

export const CoursesPage: React.FC<CoursesPageProps> = ({
  courses,
  completedCourses,
  plannedCourses,
  courseGrades,
  currentGpa,
  currentPlanningSemester,
  categoryRequirements = {},
  onNavigate,
  onToggleComplete,
  onToggleEquivalent,
  onPlanCourse,
  activeMajorName: _activeMajorName = "الخطة الدراسية الجامعية",
  syncTimeText = "لم يتم التحديث بعد",
  syncLastUpdatedAt = null,
  weeklySchedule,
  setWeeklySchedule,
  failedCourseIds: failedCourseIdsProp,
}) => {
  const storeFailedIds = useAcademicStore((s) => s.failedCourseIds);
  const failedCourseIds = useMemo(() => {
    if (failedCourseIdsProp) {
      return failedCourseIdsProp instanceof Set
        ? failedCourseIdsProp
        : new Set(failedCourseIdsProp);
    }
    return new Set(storeFailedIds || []);
  }, [failedCourseIdsProp, storeFailedIds]);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<CoursesStatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [viewMode, setViewMode] = useState<"flat" | "grouped">("grouped");
  const [collapsedYears, setCollapsedYears] = useState<Record<string, boolean>>(
    {
      "year-3": true,
      "year-4": true,
      "year-5": true,
      "electives-remedial": true,
    },
  );
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);
  const [selectedInstructor, setSelectedInstructor] = useState("all");
  const [doctorScheduleModalName, setDoctorScheduleModalName] = useState<
    string | null
  >(null);
  const [swapNotice, setSwapNotice] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);
  const [seasonalFilter, setSeasonalFilter] = useState("all");
  const [gpaModalCourse, setGpaModalCourse] = useState<Course | null>(null);
  const [customGrade, setCustomGrade] = useState(85);
  const [plannedNotice, setPlannedNotice] = useState<{
    courseId: string;
    courseName: string;
    semester: string;
    isAdded: boolean;
  } | null>(null);

  const [hoveredPeek, setHoveredPeek] = useState<{
    course: Course;
    targetRect: DOMRect;
  } | null>(null);
  const peekTimerRef = useRef<number | null>(null);

  const handleShowPeek = useCallback((c: Course, targetEl: HTMLElement) => {
    if (peekTimerRef.current) window.clearTimeout(peekTimerRef.current);
    setHoveredPeek({ course: c, targetRect: targetEl.getBoundingClientRect() });
  }, []);

  const handleHidePeek = useCallback(() => {
    peekTimerRef.current = window.setTimeout(() => setHoveredPeek(null), 150);
  }, []);

  const [scrollProgress, setScrollProgress] = useState(0);
  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.scrollY || document.documentElement.scrollTop;
      const scrollHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      if (scrollHeight > 0) {
        setScrollProgress(
          Math.min(100, Math.max(0, (scrollY / scrollHeight) * 100)),
        );
      }
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const tracking = useCoursesTracking(expandedCourseId);
  const catalogState = useCoursesCatalogState({
    courses,
    completedCourses,
    courseGrades,
    categoryRequirements,
    catalogMap: tracking.catalogMap,
    trackedMap: tracking.trackedMap,
    searchQuery,
    statusFilter,
    categoryFilter,
    selectedInstructor,
    seasonalFilter,
  });

  const activePlanningSem = currentPlanningSemester || SEMESTERS[0] || "";
  const activeSemesterSchedule = useMemo(
    () => weeklySchedule?.[activePlanningSem] || {},
    [weeklySchedule, activePlanningSem],
  );

  const isBrowserNotifActive =
    typeof window !== "undefined" &&
    "Notification" in window &&
    Notification.permission === "granted";

  const currentDegreeCredits = useMemo(
    () => calculateDegreeCredits(courses, completedCourses),
    [courses, completedCourses],
  );

  const { baseGpa: currentComputedGpa, gradedCredits: gradedAttemptedCredits } =
    useMemo(
      () =>
        computeEffectiveBaseGpa(
          courses,
          completedCourses,
          courseGrades || {},
          failedCourseIds,
          currentGpa,
        ),
      [courses, completedCourses, courseGrades, failedCourseIds, currentGpa],
    );

  const calculateGpaImpact = useCallback(
    (courseCredits: number, expectedGrade: number, courseId?: string) => {
      const isRetake = Boolean(
        courseId &&
        failedCourseIds.has(courseId) &&
        !completedCourses.has(courseId),
      );
      return calculateCourseGpaImpact(
        currentComputedGpa,
        gradedAttemptedCredits,
        courseCredits,
        expectedGrade,
        {
          isRetake,
          previousGrade: courseId ? courseGrades?.[courseId] : undefined,
        },
      );
    },
    [
      currentComputedGpa,
      gradedAttemptedCredits,
      failedCourseIds,
      completedCourses,
      courseGrades,
    ],
  );

  const handleSwapSection = (
    courseId: string,
    courseName: string,
    targetSection: CatalogSection,
  ) => {
    if (!setWeeklySchedule) return;
    const newEntry = buildScheduleEntryFromSection(targetSection);
    setWeeklySchedule((prev) => ({
      ...prev,
      [activePlanningSem]: {
        ...(prev[activePlanningSem] || {}),
        [courseId]: newEntry,
      },
    }));
    if (
      tracking.isSpecificSectionTracked(courseId, String(targetSection.sec))
    ) {
      toggleTrackSection(courseId, courseName, String(targetSection.sec));
    }
    triggerHaptic("swap");
    setSwapNotice({
      message: `تم التبديل بنجاح إلى شعبة ${targetSection.sec} لمساق «${courseName}» في جدول ${activePlanningSem}.`,
      type: "success",
    });
    setTimeout(() => setSwapNotice(null), 5000);
  };

  const handleTogglePlanWithNotice = (course: Course) => {
    const isCurrentlyPlanned = Boolean(plannedCourses[course.id]);
    onPlanCourse(course.id);
    const targetSemester =
      plannedCourses[course.id] ||
      currentPlanningSemester ||
      SEMESTERS[0] ||
      "";
    setPlannedNotice({
      courseId: course.id,
      courseName: course.name,
      semester: targetSemester,
      isAdded: !isCurrentlyPlanned,
    });
    setTimeout(() => {
      setPlannedNotice((prev) => (prev?.courseId === course.id ? null : prev));
    }, 7000);
  };

  const catalogTableRef = useRef<HTMLDivElement>(null);
  const estimateRowHeight = useCallback(
    (index: number) =>
      catalogState.filteredCourses[index]?.id === expandedCourseId ? 420 : 56,
    [catalogState.filteredCourses, expandedCourseId],
  );
  const { virtualItems, paddingTop, paddingBottom } = useVirtualizer({
    count: catalogState.filteredCourses.length,
    estimateSize: estimateRowHeight,
    overscan: 6,
    containerRef: catalogTableRef,
    useWindowScroll: true,
  });

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[var(--bg)]" dir="rtl">
      <div
        className="fixed top-0 left-0 right-0 h-[2.5px] z-50 bg-transparent pointer-events-none"
        aria-hidden="true"
      >
        <div
          className="h-full bg-[var(--accent)] transition-all duration-75 ease-out"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      <div data-feature-tour="courses-view courses-search courses-categories courses-instructors courses-status">
        <CoursesHeaderFilters
          syncTimeText={syncTimeText}
          syncLastUpdatedAt={syncLastUpdatedAt}
          totalEquivalentCredits={catalogState.totalEquivalentCredits}
          viewMode={viewMode}
          onChangeViewMode={setViewMode}
          searchQuery={searchQuery}
          onChangeSearchQuery={setSearchQuery}
          statusFilter={statusFilter}
          onChangeStatusFilter={setStatusFilter}
          totalCoursesCount={courses.length}
          availableCount={catalogState.availableCoursesSet.size}
          completedCount={completedCourses.size}
          remainingCount={catalogState.remainingCoursesSet.size}
          trackedCount={tracking.trackedList.length}
          seasonalFilter={seasonalFilter}
          onChangeSeasonalFilter={setSeasonalFilter}
          allInstructors={catalogState.allInstructors}
          doctorCourseCountMap={catalogState.doctorCourseCountMap}
          selectedInstructor={selectedInstructor}
          onSelectInstructor={setSelectedInstructor}
          onOpenDoctorSchedule={setDoctorScheduleModalName}
          categories={catalogState.categories}
          categoryFilter={categoryFilter}
          onChangeCategoryFilter={setCategoryFilter}
          electiveBuckets={catalogState.electiveBuckets}
        />
      </div>

      <div
        data-feature-tour="courses-actions courses-export"
        className="flex-1 min-h-0"
      >
        <CoursesCatalogTable
          viewMode={viewMode}
          statusFilter={statusFilter}
          permissionWarning={tracking.permissionWarning}
          onDismissPermissionWarning={() => tracking.setPermissionWarning(null)}
          webPushNotice={tracking.webPushNotice}
          isBrowserNotifActive={isBrowserNotifActive}
          onEnableWebPush={tracking.handleEnableWebPush}
          onTestBrowserNotification={tracking.handleTestBrowserNotification}
          yearGroups={catalogState.yearGroups}
          collapsedYears={collapsedYears}
          onToggleYearCollapse={(yearId) =>
            setCollapsedYears((prev) => ({ ...prev, [yearId]: !prev[yearId] }))
          }
          catalogTableRef={catalogTableRef}
          filteredCourses={catalogState.filteredCourses}
          virtualItems={virtualItems}
          paddingTop={paddingTop}
          paddingBottom={paddingBottom}
          renderRow={(c) => (
            <CourseRow
              key={c.id}
              course={c}
              courses={courses}
              coursesById={catalogState.coursesById}
              completedCourses={completedCourses}
              plannedCourses={plannedCourses}
              courseGrades={courseGrades}
              fulfilledCategoryCourseIds={
                catalogState.fulfilledCategoryCourseIds
              }
              availableCoursesSet={catalogState.availableCoursesSet}
              currentDegreeCredits={currentDegreeCredits}
              expandedCourseId={expandedCourseId}
              onToggleExpand={(id) =>
                setExpandedCourseId((prev) => (prev === id ? null : id))
              }
              statusFilter={statusFilter}
              trackedList={tracking.trackedList}
              trackedMap={tracking.trackedMap}
              catalogMap={tracking.catalogMap}
              unlockedCourses={catalogState.unlockedMap[c.id] || []}
              activeSemesterSchedule={activeSemesterSchedule}
              activePlanningSem={activePlanningSem}
              onToggleComplete={onToggleComplete}
              onToggleEquivalent={onToggleEquivalent}
              onShowPeek={handleShowPeek}
              onHidePeek={handleHidePeek}
              onOpenGpaModal={setGpaModalCourse}
              onOpenTrackingModal={tracking.setSelectedCourseForTracking}
              onTogglePlanWithNotice={handleTogglePlanWithNotice}
              onOpenDoctorSchedule={setDoctorScheduleModalName}
              onSwapSection={handleSwapSection}
              onToggleSpecificSection={tracking.handleToggleSpecificSection}
              isSpecificSectionTracked={tracking.isSpecificSectionTracked}
            />
          )}
        />
      </div>

      <GpaImpactModal
        course={gpaModalCourse}
        onClose={() => setGpaModalCourse(null)}
        currentComputedGpa={currentComputedGpa}
        gradedAttemptedCredits={gradedAttemptedCredits}
        customGrade={customGrade}
        onChangeCustomGrade={setCustomGrade}
        calculateImpact={calculateGpaImpact}
      />

      <SeatTrackingModal
        course={tracking.selectedCourseForTracking}
        onClose={() => tracking.setSelectedCourseForTracking(null)}
        catalogCourse={tracking.catalogCourseForTracking}
        isLoadingSections={tracking.isLoadingSections}
        permissionWarning={tracking.permissionWarning}
        onDismissPermissionWarning={() => tracking.setPermissionWarning(null)}
        isAllSectionsTracked={tracking.isAllSectionsTracked}
        isSpecificSectionTracked={tracking.isSpecificSectionTracked}
        onToggleAllClosedSections={tracking.handleToggleAllClosedSections}
        onToggleSpecificSection={tracking.handleToggleSpecificSection}
        onTestBrowserNotification={tracking.handleTestBrowserNotification}
      />

      <CoursesFloatingToasts
        plannedNotice={plannedNotice}
        onDismissPlannedNotice={() => setPlannedNotice(null)}
        swapNotice={swapNotice}
        onDismissSwapNotice={() => setSwapNotice(null)}
        onNavigate={onNavigate}
        hoveredPeek={hoveredPeek}
        onPeekMouseEnter={() => {
          if (peekTimerRef.current) window.clearTimeout(peekTimerRef.current);
        }}
        onPeekMouseLeave={() => setHoveredPeek(null)}
        completedCourses={completedCourses}
        plannedCourses={plannedCourses}
        courseGrades={courseGrades}
        courses={courses}
        currentDegreeCredits={currentDegreeCredits}
      />

      <DoctorScheduleModal
        isOpen={Boolean(doctorScheduleModalName)}
        onClose={() => setDoctorScheduleModalName(null)}
        doctorName={doctorScheduleModalName}
        catalogCourses={tracking.catalogMap}
        courses={courses}
        onSelectDoctorFilter={setSelectedInstructor}
      />
    </div>
  );
};

export default CoursesPage;
