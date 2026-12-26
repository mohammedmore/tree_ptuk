import {
  useState,
  useMemo,
  useCallback,
  useEffect,
  useRef,
  useDeferredValue,
} from "react";
import type { LayoutMode } from "../../core/graphLayout";
import { getCachedStudentProfile } from "../../services/studentService";
import { useAcademicStore } from "../../stores";
import type { PlanPageProps } from "./types";
import { buildMobileSemestersData } from "./planHelpers";
import * as derived from "./planDerivedHelpers";
import { usePlanGraph } from "./usePlanGraph";
import { usePlanMetrics } from "./usePlanMetrics";

export function usePlanController(props: PlanPageProps) {
  const {
    courses,
    completedCourses,
    plannedCourses,
    onToggleComplete,
    activeMajorName,
    activeMajorId,
    courseGrades = {},
    failedCourseIds = [],
    selectedElectives = {},
    setSelectedElectives,
    setPlannedCourses,
    categoryRequirements,
    totalDegreeCredits: externalTotalDegreeCredits,
  } = props;

  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isOptionsMenuOpen, setIsOptionsMenuOpen] = useState(false);
  const optionsMenuRef = useRef<HTMLDivElement>(null);

  const [viewMode, setViewMode] = useState<"map" | "list">("map");
  const [listGroupBy, setListGroupBy] = useState<"category" | "semester">(
    "semester",
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage(msg);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
      toastTimerRef.current = null;
    }, 2500);
  }, []);

  const [layoutMode, setLayoutMode] = useState<LayoutMode>("catalog");
  const [showGrades, setShowGrades] = useState(false);
  const [activeCriticalPathId, setActiveCriticalPathId] = useState<
    string | "all" | null
  >(null);
  const [a11yMessage, setA11yMessage] = useState<string>("");

  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [statusFilter, setStatusFilter] = useState<
    "all" | "available" | "completed" | "remaining"
  >("all");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [seasonFilter, setSeasonFilter] = useState<
    "all" | "first" | "second" | "summer"
  >("all");

  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [pinnedCourseId, setPinnedCourseId] = useState<string | null>(null);
  const [hoveredCourseId, setHoveredCourseId] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [showCategoryBreakdown, setShowCategoryBreakdown] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 768 : false,
  );

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        optionsMenuRef.current &&
        !optionsMenuRef.current.contains(e.target as HTMLElement)
      ) {
        setIsOptionsMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toUpperCase();
      const isEditable =
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        Boolean(target?.isContentEditable);

      if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !isEditable) {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      if (e.key === "Escape") {
        setSearchQuery("");
        setHoveredCourseId(null);
        if (pinnedCourseId) setPinnedCourseId(null);
        else setSelectedCourseId(null);
        setIsOptionsMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [pinnedCourseId]);

  const metrics = usePlanMetrics({
    courses,
    completedCourses,
    courseGrades,
    failedCourseIds,
    categoryRequirements,
    externalTotalDegreeCredits,
    activeMajorId,
    activeMajorName,
    deferredSearchQuery,
    statusFilter,
    yearFilter,
    categoryFilter,
    seasonFilter,
  });

  const graph = usePlanGraph({
    courses,
    coursesById: metrics.coursesById,
    courseDependentsMap: metrics.courseDependentsMap,
    completedCourses,
    plannedCourses,
    availableCoursesSet: metrics.availableCoursesSet,
    selectedCourseId,
    setSelectedCourseId,
    pinnedCourseId,
    setPinnedCourseId,
    hoveredCourseId,
    setHoveredCourseId,
    filteredCourseIds: metrics.filteredCourseIds,
    courseGrades,
    showGrades,
    layoutMode,
    viewMode,
    activeMajorName,
    advisoryPlan: metrics.advisoryPlan,
    criticalPathResult: metrics.criticalPathResult,
    activeCriticalPathId,
    setActiveCriticalPathId,
    onToggleComplete,
  });

  const mobileSemestersData = useMemo(
    () =>
      buildMobileSemestersData({
        planCourses: courses,
        completedCourses,
        plannedCourses,
        selectedElectives,
        advisoryPlan: metrics.advisoryPlan,
        activeMajorId,
        totalDegreeCredits: metrics.totalDegreeCredits,
      }),
    [
      courses,
      completedCourses,
      plannedCourses,
      selectedElectives,
      metrics.advisoryPlan,
      activeMajorId,
      metrics.totalDegreeCredits,
    ],
  );

  const selectedCourse = useMemo(() => {
    if (!selectedCourseId) return null;
    return (
      metrics.coursesById.get(selectedCourseId) ||
      metrics.defaultCoursesById.get(selectedCourseId) ||
      null
    );
  }, [selectedCourseId, metrics.coursesById, metrics.defaultCoursesById]);

  const unlockedCourses = useMemo(
    () =>
      selectedCourseId
        ? metrics.courseDependentsMap.get(selectedCourseId) || []
        : [],
    [selectedCourseId, metrics.courseDependentsMap],
  );

  const matchingCriticalPaths = useMemo(
    () =>
      selectedCourseId
        ? metrics.criticalPathResult.paths.filter((p) =>
            p.courseIds.includes(selectedCourseId),
          )
        : [],
    [selectedCourseId, metrics.criticalPathResult],
  );

  const clearAllFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setYearFilter("all");
    setCategoryFilter("all");
    setSeasonFilter("all");
  };

  const handleSyncFromPortal = useCallback(() => {
    const profile = getCachedStudentProfile();
    if (profile?.passedCourseIds?.length) {
      const store = useAcademicStore.getState();
      const nextCompleted = new Set(completedCourses);
      let addedCount = 0;
      for (const cId of profile.passedCourseIds) {
        if (!nextCompleted.has(cId)) {
          nextCompleted.add(cId);
          addedCount++;
        }
      }
      if (addedCount > 0) {
        store.setCompletedCourses(nextCompleted);
        showToast(`تمت مزامنة ${addedCount} مساق منجز من بورتال خضوري بنجاح!`);
      } else {
        showToast("جميع المساقات المنجزة متزامنة بالفعل مع بورتال خضوري.");
      }
    } else {
      window.location.hash = "#/login";
    }
  }, [completedCourses, showToast]);

  const handleApplyMajorTransfer = useCallback(
    async (newMajorId: string) => {
      if (!newMajorId) return;
      try {
        const result = await derived.executeMajorTransferMigration({
          newMajorId,
          completedCourses,
          coursesById: metrics.coursesById,
          plannedCourses,
          selectedElectives,
          setPlannedCourses,
          setSelectedElectives,
        });
        setSelectedCourseId(null);
        setPinnedCourseId(null);
        setActiveCriticalPathId(null);
        showToast(
          `تم تطبيق التحويل إلى "${result.majorName}" ومعادلة ${result.migratedCount} مساقاً بنجاح.`,
        );
      } catch {
        showToast("تعذر تحميل خطة التخصص المستهدف أثناء التحويل.");
      }
    },
    [
      completedCourses,
      metrics.coursesById,
      plannedCourses,
      selectedElectives,
      setPlannedCourses,
      setSelectedElectives,
      showToast,
    ],
  );

  return {
    isTransferModalOpen,
    setIsTransferModalOpen,
    isExportModalOpen,
    setIsExportModalOpen,
    isOptionsMenuOpen,
    setIsOptionsMenuOpen,
    optionsMenuRef,
    viewMode,
    setViewMode,
    listGroupBy,
    setListGroupBy,
    toastMessage,
    showToast,
    layoutMode,
    setLayoutMode,
    showGrades,
    setShowGrades,
    activeCriticalPathId,
    setActiveCriticalPathId,
    a11yMessage,
    setA11yMessage,
    searchQuery,
    setSearchQuery,
    statusFilter,
    setStatusFilter,
    yearFilter,
    setYearFilter,
    categoryFilter,
    setCategoryFilter,
    seasonFilter,
    setSeasonFilter,
    selectedCourseId,
    setSelectedCourseId,
    pinnedCourseId,
    setPinnedCourseId,
    hoveredCourseId,
    setHoveredCourseId,
    searchInputRef,
    showCategoryBreakdown,
    setShowCategoryBreakdown,
    isMobile,
    coursesById: metrics.coursesById,
    categories: metrics.categories,
    earnedCredits: metrics.earnedCredits,
    completedInPlanCount: metrics.completedInPlanCount,
    effectiveCategoryRequirements: metrics.effectiveCategoryRequirements,
    totalDegreeCredits: metrics.totalDegreeCredits,
    standingInfo: metrics.standingInfo,
    capstoneThreshold: metrics.capstoneThreshold,
    fieldTrainingThreshold: metrics.fieldTrainingThreshold,
    availableCoursesSet: metrics.availableCoursesSet,
    availableCoursesList: metrics.availableCoursesList,
    advisoryPlan: metrics.advisoryPlan,
    progressPercent: metrics.progressPercent,
    remainingCredits: metrics.remainingCredits,
    estimatedSemestersNeeded: metrics.estimatedSemestersNeeded,
    completedCreditsPerCategory: metrics.completedCreditsPerCategory,
    yearlyProgress: metrics.yearlyProgress,
    filteredCourseIds: metrics.filteredCourseIds,
    criticalPathResult: metrics.criticalPathResult,
    mobileSemestersData,
    selectedCourse,
    allCoursesMapCombined: metrics.allCoursesMapCombined,
    unlockedCourses,
    matchingCriticalPaths,
    hasActiveFilters: Boolean(
      searchQuery ||
      statusFilter !== "all" ||
      yearFilter !== "all" ||
      categoryFilter !== "all" ||
      seasonFilter !== "all",
    ),
    clearAllFilters,
    handleSyncFromPortal,
    handleApplyMajorTransfer,
    ...graph,
  };
}
