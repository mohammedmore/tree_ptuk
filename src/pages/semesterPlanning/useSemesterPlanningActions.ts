import { useEffect } from "react";
import type { Course } from "../../data";
import { SEMESTERS } from "../../constants";
import {
  getNextPlanningSemester,
  autoPopulateUpcomingSemester,
} from "../../utils/semesterUtils";
import { autoPlanToGraduation } from "../../utils/planningEnhancements";
import { saveScenario, type PlanScenario } from "../../core/planScenarios";
import { triggerHaptic } from "../../utils/haptics";
import { getStudentCreditLimits } from "../../core/academicPolicy";
import type { StudentSyncProfile } from "../../services/studentService";
import type { CoursePrereqStatus, TranscriptSemesterRecord } from "./types";
import { fitPlanWithinSemesterCreditLimit } from "./planningHelpers";

interface UseSemesterPlanningActionsParams {
  courses: Course[];
  coursesById: Map<string, Course>;
  completedCourses: Set<string>;
  plannedCourses: Record<string, string>;
  setPlannedCourses: React.Dispatch<
    React.SetStateAction<Record<string, string>>
  >;
  activeSemester: string;
  upcomingPlanningSemester: string;
  scopedSemesters: string[];
  isTranscriptSemester: boolean;
  lockedSemesters: Set<string>;
  setLockedSemesters: (
    locked: Set<string> | ((prev: Set<string>) => Set<string>),
  ) => void;
  transcriptSemestersMap: Map<string, TranscriptSemesterRecord>;
  registeredCourseCodes: Set<string>;
  currentSemesterPlannedIds: string[];
  currentPlannedCredits: number;
  creditLimit: number;
  localHighGpa: boolean;
  isAutoHighGpaEligible: boolean;
  effectiveCategoryRequirements: Record<string, number>;
  currentStudent: StudentSyncProfile | null;
  getSemesterCreditLimit: (sem: string, isHighGpa: boolean) => number;
  checkPrereqsForSemester: (c: Course, sem: string) => CoursePrereqStatus;
  setCurrentPlanningSemester: (sem: string | null) => void;
  onNavigateBackToPlan: () => void;
  showToast: (msg: string) => void;
  scenarios: PlanScenario[];
  setScenarios: React.Dispatch<React.SetStateAction<PlanScenario[]>>;
  setActiveScenarioId: React.Dispatch<React.SetStateAction<string>>;
  setSaveScenarioModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  newScenarioName: string;
  setNewScenarioName: React.Dispatch<React.SetStateAction<string>>;
  setConfirmClearOpen: React.Dispatch<React.SetStateAction<boolean>>;
  groupedAvailable: Record<string, Course[]>;
  areAllOpen: boolean;
  setCollapsedCategories: React.Dispatch<
    React.SetStateAction<Record<string, boolean>>
  >;
  manuallyClearedSemesters: React.MutableRefObject<Set<string>>;
  initialAutoSuggestAttempted: React.MutableRefObject<Set<string>>;
}

export function useSemesterPlanningActions(
  params: UseSemesterPlanningActionsParams,
) {
  const {
    courses,
    coursesById,
    completedCourses,
    plannedCourses,
    setPlannedCourses,
    activeSemester,
    upcomingPlanningSemester,
    scopedSemesters,
    isTranscriptSemester,
    lockedSemesters,
    setLockedSemesters,
    transcriptSemestersMap,
    registeredCourseCodes,
    currentSemesterPlannedIds,
    currentPlannedCredits,
    creditLimit,
    localHighGpa,
    isAutoHighGpaEligible,
    effectiveCategoryRequirements,
    currentStudent,
    getSemesterCreditLimit,
    checkPrereqsForSemester,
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
    groupedAvailable,
    areAllOpen,
    setCollapsedCategories,
    manuallyClearedSemesters,
    initialAutoSuggestAttempted,
  } = params;

  const handleMoveCourseToSemester = (
    courseId: string,
    targetSemester: string,
  ) => {
    if (!SEMESTERS.includes(targetSemester)) return;
    const sourceSemester = plannedCourses[courseId];
    if (sourceSemester && lockedSemesters.has(sourceSemester)) {
      showToast(
        `لا يمكن نقل المساق من (${sourceSemester}) لأنه فصل مقفل حالياً`,
      );
      return;
    }
    if (transcriptSemestersMap.has(targetSemester)) {
      showToast(
        `لا يمكن النقل إلى (${targetSemester}) لأنها فصل سابق معتمد بالسجل`,
      );
      return;
    }
    if (lockedSemesters.has(targetSemester)) {
      showToast(`الفصل (${targetSemester}) مقفل حالياً؛ يرجى فتح القفل أولاً`);
      return;
    }
    const c = coursesById.get(courseId);
    if (!c) return;
    const targetCredits = courses.reduce(
      (sum, course) =>
        course.id !== courseId && plannedCourses[course.id] === targetSemester
          ? sum + course.credits
          : sum,
      0,
    );
    const targetLimit = getSemesterCreditLimit(targetSemester, localHighGpa);
    if (
      plannedCourses[courseId] !== targetSemester &&
      targetCredits + c.credits > targetLimit
    ) {
      showToast(
        `لا يمكن إضافة "${c.name}"؛ الحد الأقصى لهذا الفصل ${targetLimit} ساعة.`,
      );
      return;
    }
    const prereqStatus = checkPrereqsForSemester(c, targetSemester);
    showToast(
      prereqStatus.ok
        ? `تم نقل "${c.name}" إلى ${targetSemester}`
        : `تنبيه: نقل "${c.name}" إلى ${targetSemester} قد يخل بمتطلب: ${prereqStatus.missingPrereqNames.join("، ")}`,
    );
    setPlannedCourses((prev) => ({ ...prev, [courseId]: targetSemester }));
    triggerHaptic("selection");
  };

  const handleMoveCourseSemester = (courseId: string, delta: number) => {
    const currentSem = plannedCourses[courseId];
    if (!currentSem) return;
    if (lockedSemesters.has(currentSem)) {
      showToast(`الفصل (${currentSem}) مقفل حالياً؛ يرجى فتح القفل أولاً`);
      return;
    }
    const nextIdx = SEMESTERS.indexOf(currentSem) + delta;
    const targetSem = SEMESTERS[nextIdx];
    if (targetSem) {
      handleMoveCourseToSemester(courseId, targetSem);
    }
  };

  const handleToggleLockSemester = (sem: string) => {
    const wasLocked = lockedSemesters.has(sem);
    setLockedSemesters((prev) => {
      const next = new Set(prev);
      if (next.has(sem)) next.delete(sem);
      else next.add(sem);
      return next;
    });
    showToast(
      wasLocked ? `تم فتح قفل (${sem})` : `تم قفل (${sem}) وحمايته من التعديل`,
    );
    triggerHaptic("selection");
  };

  const handleAutoPlanToGraduation = (includeSummer = false) => {
    const allPassedCodes = new Set<string>(completedCourses);
    transcriptSemestersMap.forEach((rec) => {
      rec.courses.forEach((c) => {
        if (c.isPassed) allPassedCodes.add(c.code);
      });
    });

    const regularMaxCredits = getStudentCreditLimits({
      student: currentStudent,
      isSummer: false,
      isHighGpa: localHighGpa,
      isGraduating: isAutoHighGpaEligible,
    }).maxCredits;
    const summerMaxCredits = getStudentCreditLimits({
      student: currentStudent,
      isSummer: true,
      isHighGpa: localHighGpa,
      isGraduating: isAutoHighGpaEligible,
    }).maxCredits;

    const updated = autoPlanToGraduation(
      courses,
      upcomingPlanningSemester,
      allPassedCodes,
      plannedCourses,
      lockedSemesters,
      regularMaxCredits,
      includeSummer,
      effectiveCategoryRequirements,
      registeredCourseCodes,
    );
    setPlannedCourses(updated);
    showToast(
      includeSummer
        ? `تم توزيع المساقات المتبقية بتوازن ذكي (سقف عادي ${regularMaxCredits}س / صيفي ${summerMaxCredits}س)`
        : `تم توزيع المساقات المتبقية بتوازن ذكي حتى التخرج (سقف ${regularMaxCredits}س)`,
    );
    triggerHaptic("success");
  };

  const handleAddCourse = (courseId: string) => {
    if (isTranscriptSemester) {
      showToast(
        `لا يمكن التعديل على (${activeSemester}) لأنه فصل معتمد بالسجل`,
      );
      return;
    }
    if (lockedSemesters.has(activeSemester)) {
      showToast(`الفصل (${activeSemester}) مقفل حالياً؛ يرجى فتح القفل أولاً`);
      return;
    }
    const existingSem = plannedCourses[courseId];
    if (existingSem && lockedSemesters.has(existingSem)) {
      showToast(`لا يمكن نقل المساق من (${existingSem}) لأنه فصل مقفل حالياً`);
      return;
    }
    const c = coursesById.get(courseId);
    if (!c) return;
    if (currentPlannedCredits + c.credits > creditLimit) {
      showToast(
        `لا يمكن إضافة "${c.name}"؛ الحد الأقصى لـ ${activeSemester} هو ${creditLimit} ساعة.`,
      );
      return;
    }
    setPlannedCourses((prev) => ({ ...prev, [courseId]: activeSemester }));
    showToast(`تمت إضافة "${c.name}" إلى ${activeSemester}`);
  };

  const handleRemoveCourse = (courseId: string) => {
    const courseSem = plannedCourses[courseId];
    if (courseSem && lockedSemesters.has(courseSem)) {
      showToast(`الفصل (${courseSem}) مقفل حالياً؛ يرجى فتح القفل أولاً`);
      return;
    }
    if (courseSem && transcriptSemestersMap.has(courseSem)) {
      showToast(`لا يمكن إزالة مساق من فصل معتمد بالسجل (${courseSem})`);
      return;
    }
    const c = coursesById.get(courseId);
    setPlannedCourses((prev) => {
      const updated = { ...prev };
      delete updated[courseId];
      return updated;
    });
    showToast(`تمت إزالة "${c?.name || courseId}" من الخطة`);
  };

  const handleAutoSuggestForActiveSemester = () => {
    if (isTranscriptSemester || lockedSemesters.has(activeSemester)) {
      showToast(`الفصل (${activeSemester}) مقفل حالياً؛ يرجى فتح القفل أولاً`);
      return;
    }
    manuallyClearedSemesters.current.delete(activeSemester);
    const allPassedCodes = new Set<string>(completedCourses);
    transcriptSemestersMap.forEach((rec) => {
      rec.courses.forEach((c) => {
        if (c.isPassed) allPassedCodes.add(c.code);
      });
    });
    const updated = autoPopulateUpcomingSemester(
      courses,
      activeSemester,
      allPassedCodes,
      plannedCourses,
      Array.from(registeredCourseCodes),
    );
    const cappedPlan = fitPlanWithinSemesterCreditLimit(
      courses,
      plannedCourses,
      updated,
      activeSemester,
      creditLimit,
    );
    setPlannedCourses(cappedPlan.plannedCourses);
    showToast(
      cappedPlan.omittedCourses > 0
        ? `تمت إضافة المساقات ضمن سقف ${creditLimit} ساعة، وتعذر إضافة ${cappedPlan.omittedCourses} مساق لتجاوز الحد.`
        : `تمت إضافة المساقات الموصى بها لـ (${activeSemester})`,
    );
  };

  useEffect(() => {
    if (
      !isTranscriptSemester &&
      !lockedSemesters.has(activeSemester) &&
      activeSemester === upcomingPlanningSemester
    ) {
      if (manuallyClearedSemesters.current.has(activeSemester)) return;
      if (initialAutoSuggestAttempted.current.has(activeSemester)) return;
      const plannedInActive = Object.values(plannedCourses).filter(
        (s) => s === activeSemester,
      ).length;
      if (plannedInActive === 0 && courses.length > 0) {
        initialAutoSuggestAttempted.current.add(activeSemester);
        const allPassedCodes = new Set<string>(completedCourses);
        transcriptSemestersMap.forEach((rec) => {
          rec.courses.forEach((c) => {
            if (c.isPassed) allPassedCodes.add(c.code);
          });
        });
        const updated = autoPopulateUpcomingSemester(
          courses,
          activeSemester,
          allPassedCodes,
          plannedCourses,
          Array.from(registeredCourseCodes),
        );
        const cappedPlan = fitPlanWithinSemesterCreditLimit(
          courses,
          plannedCourses,
          updated,
          activeSemester,
          creditLimit,
        );
        if (
          Object.keys(cappedPlan.plannedCourses).length >
          Object.keys(plannedCourses).length
        ) {
          setPlannedCourses(cappedPlan.plannedCourses);
        }
      }
    }
  }, [
    activeSemester,
    upcomingPlanningSemester,
    isTranscriptSemester,
    lockedSemesters,
    courses,
    creditLimit,
    completedCourses,
    registeredCourseCodes,
    transcriptSemestersMap,
    plannedCourses,
    setPlannedCourses,
    manuallyClearedSemesters,
    initialAutoSuggestAttempted,
  ]);

  useEffect(() => {
    const allPassedCodes = new Set<string>(completedCourses);
    transcriptSemestersMap.forEach((rec) => {
      rec.courses.forEach((c) => {
        if (c.isPassed) allPassedCodes.add(c.code);
      });
    });
    setPlannedCourses((prev) => {
      let hasErr = false;
      const clean: Record<string, string> = {};
      Object.entries(prev).forEach(([cId, sem]) => {
        if (
          allPassedCodes.has(cId) ||
          registeredCourseCodes.has(cId) ||
          transcriptSemestersMap.has(sem)
        ) {
          hasErr = true;
        } else {
          clean[cId] = sem;
        }
      });
      return hasErr ? clean : prev;
    });
  }, [
    completedCourses,
    registeredCourseCodes,
    transcriptSemestersMap,
    setPlannedCourses,
  ]);

  const handleClearSemester = () => {
    if (isTranscriptSemester || lockedSemesters.has(activeSemester)) {
      showToast(`الفصل (${activeSemester}) مقفل حالياً؛ يرجى فتح القفل أولاً`);
      return;
    }
    if (currentSemesterPlannedIds.length > 0) setConfirmClearOpen(true);
  };

  const executeClearSemester = () => {
    if (isTranscriptSemester || lockedSemesters.has(activeSemester)) {
      setConfirmClearOpen(false);
      showToast(`الفصل (${activeSemester}) مقفل حالياً؛ يرجى فتح القفل أولاً`);
      return;
    }
    manuallyClearedSemesters.current.add(activeSemester);
    setPlannedCourses((prev) => {
      const next = { ...prev };
      currentSemesterPlannedIds.forEach((id) => delete next[id]);
      return next;
    });
    setConfirmClearOpen(false);
    showToast(`تم تفريغ مواد ${activeSemester}`);
    triggerHaptic("warning");
  };

  const handleSwitchScenario = (scenarioId: string) => {
    setActiveScenarioId(scenarioId);
    const target = scenarios.find((s) => s.id === scenarioId);
    if (target && target.plannedCourses) {
      setPlannedCourses(target.plannedCourses);
      showToast(`تم التبديل إلى سيناريو "${target.name}"`);
    }
  };

  const handleSaveNewScenario = () => {
    setNewScenarioName(`خطة مخصصة ${scenarios.length + 1}`);
    setSaveScenarioModalOpen(true);
  };

  const handleConfirmSaveScenario = () => {
    const trimmed = newScenarioName.trim();
    if (!trimmed) return;
    const newSc: PlanScenario = {
      id: `custom_${Date.now()}`,
      name: trimmed,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      plannedCourses: { ...plannedCourses },
    };
    setScenarios([...scenarios, newSc]);
    saveScenario(newSc);
    setActiveScenarioId(newSc.id);
    setSaveScenarioModalOpen(false);
    setNewScenarioName("");
    showToast(`تم حفظ السيناريو "${newSc.name}" بنجاح`);
    triggerHaptic("success");
  };

  const handleToggleAllCategories = () => {
    const newState: Record<string, boolean> = {};
    Object.keys(groupedAvailable).forEach((cat) => {
      newState[cat] = areAllOpen;
    });
    setCollapsedCategories(newState);
  };

  const handleCommitSemester = () => {
    const nextSem = getNextPlanningSemester(activeSemester);
    if (
      nextSem &&
      nextSem !== activeSemester &&
      scopedSemesters.includes(nextSem)
    ) {
      setCurrentPlanningSemester(nextSem);
      showToast(`تم تثبيت الفصل والانتقال إلى ${nextSem}`);
    } else {
      showToast("تم الانتهاء من تخطيط جميع الفصول بنجاح!");
      setTimeout(() => onNavigateBackToPlan(), 1500);
    }
  };

  return {
    handleMoveCourseToSemester,
    handleMoveCourseSemester,
    handleToggleLockSemester,
    handleAutoPlanToGraduation,
    handleAddCourse,
    handleRemoveCourse,
    handleAutoSuggestForActiveSemester,
    handleClearSemester,
    executeClearSemester,
    handleSwitchScenario,
    handleSaveNewScenario,
    handleConfirmSaveScenario,
    handleToggleAllCategories,
    handleCommitSemester,
  };
}
