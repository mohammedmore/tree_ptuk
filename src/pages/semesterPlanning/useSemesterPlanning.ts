import {
  useState,
  useRef,
  useEffect,
  useDeferredValue,
  useCallback,
} from "react";
import {
  getStoredScenarios,
  type PlanScenario,
} from "../../core/planScenarios";
import { useAcademicStore } from "../../stores";
import type { SemesterPlanningPageProps } from "./types";
import { useSemesterPlanningDerived } from "./useSemesterPlanningDerived";
import { useSemesterPlanningActions } from "./useSemesterPlanningActions";

export function useSemesterPlanning(props: SemesterPlanningPageProps) {
  const {
    courses,
    completedCourses,
    plannedCourses,
    setPlannedCourses,
    currentPlanningSemester,
    setCurrentPlanningSemester,
    onNavigateBackToPlan,
    hasHighGpa = false,
    completedCreditsPerCategory = {},
    categoryRequirements: categoryRequirementsProp,
    currentStudent = null,
    courseGrades = {},
    activeMajorId: activeMajorIdProp,
    activeMajorName: activeMajorNameProp,
  } = props;

  const storeMajorId = useAcademicStore((s) => s.activeMajorId);
  const storeMajorName = useAcademicStore((s) => s.activeMajorName);
  const lockedSemesters = useAcademicStore((s) => s.lockedSemesters);
  const setLockedSemesters = useAcademicStore((s) => s.setLockedSemesters);

  const effectiveMajorId =
    activeMajorIdProp || currentStudent?.majorId || storeMajorId;
  const effectiveMajorName =
    activeMajorNameProp || currentStudent?.majorName || storeMajorName;

  const [layoutView, setLayoutView] = useState<"single" | "multi">("single");
  const [localHighGpa, setLocalHighGpa] = useState(hasHighGpa);
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [hourFilter, setHourFilter] = useState<number | null>(null);
  const [draggedCourseId, setDraggedCourseId] = useState<string | null>(null);
  const [dragOverSemester, setDragOverSemester] = useState<string | null>(null);
  const [scenarios, setScenarios] = useState<PlanScenario[]>(() =>
    getStoredScenarios(),
  );
  const [activeScenarioId, setActiveScenarioId] = useState("default-standard");
  const [showAutoPlanDropdown, setShowAutoPlanDropdown] = useState(false);
  const [showMoreActions, setShowMoreActions] = useState(false);
  const autoPlanMenuRef = useRef<HTMLDivElement>(null);
  const moreActionsRef = useRef<HTMLDivElement>(null);
  const multiScrollRef = useRef<HTMLDivElement>(null);

  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [saveScenarioModalOpen, setSaveScenarioModalOpen] = useState(false);
  const [newScenarioName, setNewScenarioName] = useState("");
  const [collapsedCategories, setCollapsedCategories] = useState<
    Record<string, boolean>
  >({});
  const [showMobilePlannedSheet, setShowMobilePlannedSheet] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const manuallyClearedSemesters = useRef<Set<string>>(new Set());
  const initialAutoSuggestAttempted = useRef<Set<string>>(new Set());

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        autoPlanMenuRef.current &&
        !autoPlanMenuRef.current.contains(event.target as Node)
      ) {
        setShowAutoPlanDropdown(false);
      }
      if (
        moreActionsRef.current &&
        !moreActionsRef.current.contains(event.target as Node)
      ) {
        setShowMoreActions(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (hasHighGpa) setLocalHighGpa(true);
  }, [hasHighGpa]);

  const showToast = useCallback((msg: string) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToastMessage(msg);
    toastTimeoutRef.current = setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
      toastTimeoutRef.current = null;
    }, 2800);
  }, []);

  const derivedState = useSemesterPlanningDerived({
    courses,
    completedCourses,
    plannedCourses,
    currentPlanningSemester,
    completedCreditsPerCategory,
    categoryRequirementsProp,
    currentStudent,
    courseGrades,
    effectiveMajorId,
    effectiveMajorName,
    lockedSemesters,
    deferredSearchQuery,
    hourFilter,
  });

  useEffect(() => {
    setLocalHighGpa(derivedState.isAutoHighGpaEligible);
  }, [derivedState.isAutoHighGpaEligible]);

  const creditLimit = derivedState.getSemesterCreditLimit(
    derivedState.activeSemester,
    localHighGpa,
  );
  const areAllOpen = Object.values(collapsedCategories).every((val) => !val);

  const actions = useSemesterPlanningActions({
    courses,
    coursesById: derivedState.coursesById,
    completedCourses,
    plannedCourses,
    setPlannedCourses,
    activeSemester: derivedState.activeSemester,
    upcomingPlanningSemester: derivedState.upcomingPlanningSemester,
    scopedSemesters: derivedState.scopedSemesters,
    isTranscriptSemester: derivedState.isTranscriptSemester,
    lockedSemesters,
    setLockedSemesters,
    transcriptSemestersMap: derivedState.transcriptSemestersMap,
    registeredCourseCodes: derivedState.registeredCourseCodes,
    currentSemesterPlannedIds: derivedState.currentSemesterPlannedIds,
    currentPlannedCredits: derivedState.currentPlannedCredits,
    creditLimit,
    localHighGpa,
    isAutoHighGpaEligible: derivedState.isAutoHighGpaEligible,
    effectiveCategoryRequirements: derivedState.effectiveCategoryRequirements,
    currentStudent,
    getSemesterCreditLimit: derivedState.getSemesterCreditLimit,
    checkPrereqsForSemester: derivedState.checkPrereqsForSemester,
    setCurrentPlanningSemester,
    onNavigateBackToPlan,
    showToast,
    scenarios,
    setScenarios,
    setActiveScenarioId,
    setSaveScenarioModalOpen,
    newScenarioName,
    setNewScenarioName,
    setConfirmClearOpen,
    groupedAvailable: derivedState.groupedAvailable,
    areAllOpen,
    setCollapsedCategories,
    manuallyClearedSemesters,
    initialAutoSuggestAttempted,
  });

  return {
    layoutView,
    setLayoutView,
    localHighGpa,
    setLocalHighGpa,
    searchQuery,
    setSearchQuery,
    hourFilter,
    setHourFilter,
    draggedCourseId,
    setDraggedCourseId,
    dragOverSemester,
    setDragOverSemester,
    lockedSemesters,
    scenarios,
    activeScenarioId,
    showAutoPlanDropdown,
    setShowAutoPlanDropdown,
    showMoreActions,
    setShowMoreActions,
    autoPlanMenuRef,
    moreActionsRef,
    multiScrollRef,
    confirmClearOpen,
    setConfirmClearOpen,
    saveScenarioModalOpen,
    setSaveScenarioModalOpen,
    newScenarioName,
    setNewScenarioName,
    collapsedCategories,
    setCollapsedCategories,
    showMobilePlannedSheet,
    setShowMobilePlannedSheet,
    toastMessage,
    showToast,
    creditLimit,
    isOverLimit: derivedState.currentPlannedCredits > creditLimit,
    excessCredits: derivedState.currentPlannedCredits - creditLimit,
    areAllOpen,
    setCurrentPlanningSemester,
    ...derivedState,
    ...actions,
  };
}
