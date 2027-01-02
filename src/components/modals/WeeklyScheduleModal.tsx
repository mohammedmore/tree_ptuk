import React, { useEffect, useMemo, useRef, useState } from "react";
import { Calendar } from "lucide-react";
import { BaseModal } from "../common/BaseModal";
import { ErrorBoundary } from "../common/ErrorBoundary";
import type { Course, ScheduleEntry } from "../../data";
import { cn } from "../../utils";
import { SEMESTERS } from "../../constants";
import {
  fetchSyncStatus,
  triggerManualSync,
  type SyncStatus,
} from "../../services/syncService";
import {
  fetchCourses,
  fetchCoursesByCodes,
  searchCourses,
  isOfflineCatalog,
  clearCoursesCache,
} from "../../services/courseService";
import {
  calculateScheduleQuality,
  getBlockStats,
  type CatalogCourse,
  type CatalogScheduleFilters,
  type ConflictAutoFix,
  type ConflictExplanation,
  type GeneratedScheduleCourse,
} from "../../services/scheduleSolver";
import {
  generateSchedulesAsync,
  explainConflictsAsync,
} from "../../services/scheduleSolverClient";
import { triggerHaptic } from "../../utils/haptics";
import {
  trackMultipleSections,
  isSectionClosed,
  getSectionCapacityDetails,
  ensureNotificationPermission,
  sendBrowserNotification,
} from "../../core/seatTracker";
import {
  getSemesterDrafts,
  createSemesterDraft,
} from "../../core/scheduleDrafts";
import { hasStudentAcademicWarning } from "../../core/academicPolicy";
import { UI_COPY } from "../../constants/uiCopy";
import { useAcademicStore } from "../../stores";
import { readAppStorageValue } from "../../appStorage";
import {
  GRID_END_MINUTES as WEEKLY_GRID_END_MINUTES,
  HOURS as WEEKLY_HOURS,
  buildScheduleEntriesFromGenerated,
  type EligibleCourseGroup,
  type EligibleCourseItem,
} from "./weeklySchedule/types";
import {
  buildEffectiveScheduleFilters,
  buildEligibleMajorCourses,
  groupEligibleCourses,
} from "./weeklySchedule/solverHelpers";
import { SolverCourseSelector } from "./weeklySchedule/SolverCourseSelector";
import { SolverPreferencesForm } from "./weeklySchedule/SolverPreferencesForm";
import { SolverResultsPreview } from "./weeklySchedule/SolverResultsPreview";

export const GRID_END_MINUTES = WEEKLY_GRID_END_MINUTES; // 18 * 60 (1080)
export const HOURS = WEEKLY_HOURS; // Array.from({ length: 11 }, (_, i) => i + 8)

interface WeeklyScheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  plannedCourses: Record<string, string>;
  courses: Course[];
  weeklySchedule: Record<string, Record<string, ScheduleEntry>>;
  setWeeklySchedule: React.Dispatch<
    React.SetStateAction<Record<string, Record<string, ScheduleEntry>>>
  >;
  completedCourses?: Set<string>;
  activeMajorId?: string;
  totalDegreeCredits?: number;
  selectedSemester?: string;
  preferredDoctor?: string | null;
}

export const WeeklyScheduleModal: React.FC<WeeklyScheduleModalProps> = ({
  isOpen,
  onClose,
  plannedCourses,
  courses,
  setWeeklySchedule,
  completedCourses,
  activeMajorId,
  totalDegreeCredits,
  selectedSemester: propSelectedSemester,
  preferredDoctor: propPreferredDoctor,
}) => {
  const currentStudent = useAcademicStore((s) => s.currentStudent);
  const courseGrades = useAcademicStore((s) => s.courseGrades);

  const [selectedSemester, setSelectedSemester] = useState<string>(() => {
    if (propSelectedSemester && SEMESTERS.includes(propSelectedSemester)) {
      return propSelectedSemester;
    }
    try {
      const stored = sessionStorage.getItem("ptuk_selected_semester");
      if (stored && SEMESTERS.includes(stored)) return stored;
    } catch {}
    const storeSemester = useAcademicStore.getState().currentPlanningSemester;
    if (storeSemester && SEMESTERS.includes(storeSemester))
      return storeSemester;
    return (
      SEMESTERS.find((semester) =>
        Object.values(plannedCourses).includes(semester),
      ) ||
      SEMESTERS[0] ||
      ""
    );
  });

  const [preferredDoctor, setPreferredDoctor] = useState<string | null>(() => {
    if (propPreferredDoctor) return propPreferredDoctor;
    try {
      return sessionStorage.getItem("ptuk_preferred_doctor") || null;
    } catch {
      return null;
    }
  });
  const [earliestClassTime, setEarliestClassTime] = useState<string>("");
  const [latestClassTime, setLatestClassTime] = useState<string>("");

  const [selectedCourseCodes, setSelectedCourseCodes] = useState<string[]>(() =>
    Object.entries(plannedCourses)
      .filter(([, semester]) => semester === selectedSemester)
      .map(([courseId]) => courseId),
  );
  const [availableCourses, setAvailableCourses] = useState<CatalogCourse[]>([]);
  const [selectedCourses, setSelectedCourses] = useState<CatalogCourse[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [searchResults, setSearchResults] = useState<CatalogCourse[]>([]);
  const [isCourseLoading, setIsCourseLoading] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isSelectionLoading, setIsSelectionLoading] = useState(false);
  const [courseLoadError, setCourseLoadError] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const [courseLoadAttempt, setCourseLoadAttempt] = useState(0);
  const [selectionLoadAttempt, setSelectionLoadAttempt] = useState(0);
  const [activeScheduleIndex, setActiveScheduleIndex] = useState(0);
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const [isComparing, setIsComparing] = useState(false);
  const [compareScheduleIndexA, setCompareScheduleIndexA] = useState(0);
  const [compareScheduleIndexB, setCompareScheduleIndexB] = useState(1);
  const [adoptedFeedback, setAdoptedFeedback] = useState(false);
  const [trackedFeedback, setTrackedFeedback] = useState<string | null>(null);
  const [eligibleGroupBy, setEligibleGroupBy] = useState<"year" | "category">(
    "year",
  );
  const [scheduleFilters, setScheduleFilters] =
    useState<CatalogScheduleFilters>({
      freeDays: [],
      excludedSections: {},
      pinnedSections: {},
      timePreference: "",
      maxGap: null,
      diverseSolutions: true,
    });
  const [syncInfo, setSyncInfo] = useState<SyncStatus | null>(null);
  const [isSyncRefreshing, setIsSyncRefreshing] = useState(false);
  const [isAddCourseOpen, setIsAddCourseOpen] = useState<boolean>(
    () => selectedCourseCodes.length === 0,
  );
  const [scheduleViewMode, setScheduleViewMode] = useState<"daily" | "weekly">(
    () =>
      typeof window !== "undefined" && window.innerWidth < 768
        ? "daily"
        : "weekly",
  );
  const [selectedDayKey, setSelectedDayKey] = useState<string>("أح");
  const [generatedSchedules, setGeneratedSchedules] = useState<
    GeneratedScheduleCourse[][]
  >([]);
  const [conflictExplanation, setConflictExplanation] =
    useState<ConflictExplanation | null>(null);
  const [isSolvingWorker, setIsSolvingWorker] = useState<boolean>(false);

  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    fetchSyncStatus()
      .then(setSyncInfo)
      .catch(() => {});
  }, [isOpen]);

  useEffect(() => {
    if (propSelectedSemester && SEMESTERS.includes(propSelectedSemester)) {
      setSelectedSemester(propSelectedSemester);
    }
  }, [propSelectedSemester]);

  useEffect(() => {
    if (propPreferredDoctor !== undefined) {
      setPreferredDoctor(propPreferredDoctor ?? null);
    }
  }, [propPreferredDoctor]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const handleManualSync = async () => {
    setIsSyncRefreshing(true);
    try {
      await triggerManualSync();
      const updated = await fetchSyncStatus();
      setSyncInfo(updated);
      clearCoursesCache();
      setCourseLoadAttempt((attempt) => attempt + 1);
    } catch (err) {
      console.error("Manual sync error:", err);
    } finally {
      setIsSyncRefreshing(false);
    }
  };

  const coursesById = useMemo(
    () => new Map(courses.map((course) => [course.id, course])),
    [courses],
  );

  const semesterCourses = useMemo(
    () =>
      Object.entries(plannedCourses)
        .filter(([, semester]) => semester === selectedSemester)
        .flatMap(([id]) => {
          const course = coursesById.get(id);
          return course ? [course] : [];
        }),
    [plannedCourses, selectedSemester, coursesById],
  );

  const completedSet = useMemo(
    () => completedCourses ?? new Set<string>(),
    [completedCourses],
  );

  const selectedYearName = useMemo(
    () => selectedSemester.split(" - ")[0] || "",
    [selectedSemester],
  );

  const openCatalogCoursesMap = useMemo(() => {
    const map = new Map<string, CatalogCourse>();
    for (const c of availableCourses) {
      if (c && c.id && (c.sections?.length ?? 0) > 0) {
        map.set(c.id, c);
      }
    }
    return map;
  }, [availableCourses]);

  const eligibleMajorCourses = useMemo<EligibleCourseItem[]>(
    () =>
      buildEligibleMajorCourses({
        courses,
        completedSet,
        openCatalogCoursesMap,
        plannedCourses,
        selectedSemester,
        selectedYearName,
      }),
    [
      courses,
      completedSet,
      openCatalogCoursesMap,
      plannedCourses,
      selectedSemester,
      selectedYearName,
    ],
  );

  const retakeCourseIds = useMemo(() => {
    const ids = new Set<string>();
    currentStudent?.failedCourseIds?.forEach((id) => ids.add(id));
    const storedFailed = readAppStorageValue<string[]>(
      "failed_course_ids",
      [],
      () => {},
    );
    if (Array.isArray(storedFailed)) {
      storedFailed.forEach((id) => ids.add(id));
    }
    Object.entries(courseGrades ?? {}).forEach(([id, grade]) => {
      if (typeof grade === "number" && grade > 0 && grade < 60) {
        ids.add(id);
      }
    });
    return ids;
  }, [currentStudent, courseGrades]);

  const groupedEligibleCourses = useMemo<EligibleCourseGroup[]>(
    () =>
      groupEligibleCourses({
        eligibleMajorCourses,
        eligibleGroupBy,
        retakeCourseIds,
        totalDegreeCredits,
        activeMajorId,
      }),
    [
      eligibleMajorCourses,
      eligibleGroupBy,
      retakeCourseIds,
      totalDegreeCredits,
      activeMajorId,
    ],
  );

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const loadAvailableCourses = async () => {
      setIsCourseLoading(true);
      setCourseLoadError(null);
      try {
        const forceRefresh = courseLoadAttempt > 0;
        if (forceRefresh) clearCoursesCache();
        const loadedCourses = await fetchCourses(forceRefresh);
        if (cancelled) return;
        setIsOffline(isOfflineCatalog());
        setAvailableCourses(loadedCourses);
        const coursesWithSections = new Set(
          loadedCourses
            .filter((course) => (course.sections?.length ?? 0) > 0)
            .map((course) => course.id),
        );
        // Preserve 0-section courses that belong to the student's degree plan (A11)
        setSelectedCourseCodes((current) =>
          current.filter(
            (code) => coursesWithSections.has(code) || coursesById.has(code),
          ),
        );
      } catch (error) {
        if (!cancelled) {
          setIsOffline(isOfflineCatalog());
          setCourseLoadError(
            error instanceof Error ? error.message : "تعذر تحميل المساقات.",
          );
        }
      } finally {
        if (!cancelled) setIsCourseLoading(false);
      }
    };
    void loadAvailableCourses();
    return () => {
      cancelled = true;
    };
  }, [isOpen, courseLoadAttempt, coursesById]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(searchQuery), 300);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (!isOpen || !debouncedQuery.trim()) {
      setIsSearching(false);
      setSearchError(null);
      setSearchResults([]);
      return;
    }
    let cancelled = false;
    const runSearch = async () => {
      setIsSearching(true);
      setSearchError(null);
      try {
        const results = await searchCourses(debouncedQuery);
        if (!cancelled) setSearchResults(results);
      } catch (error) {
        if (!cancelled) {
          setSearchError(
            error instanceof Error ? error.message : "تعذر البحث عن المساقات.",
          );
        }
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    };
    void runSearch();
    return () => {
      cancelled = true;
    };
  }, [isOpen, debouncedQuery]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const loadSelectedCourses = async () => {
      if (selectedCourseCodes.length === 0) {
        setSelectedCourses([]);
        setSelectionError(null);
        setIsSelectionLoading(false);
        return;
      }
      setIsSelectionLoading(true);
      setSelectionError(null);
      try {
        const loadedCourses = await fetchCoursesByCodes(selectedCourseCodes);
        if (cancelled) return;
        const byCode = new Map<string, CatalogCourse>(
          loadedCourses.map((c) => [c.id, c]),
        );
        const ordered: CatalogCourse[] = selectedCourseCodes.map((code) => {
          const found = byCode.get(code);
          if (found) return found;
          const planCourse = coursesById.get(code);
          return {
            id: code,
            code,
            name: planCourse?.name ?? code,
            credits: planCourse?.credits ?? 3,
            sections: [],
          };
        });
        setSelectedCourses(ordered);
      } catch (error) {
        if (!cancelled) {
          setSelectionError(
            error instanceof Error ? error.message : "تعذر تحميل شعب المساقات.",
          );
        }
      } finally {
        if (!cancelled) setIsSelectionLoading(false);
      }
    };
    void loadSelectedCourses();
    return () => {
      cancelled = true;
    };
  }, [isOpen, selectedCourseCodes, selectionLoadAttempt, coursesById]);

  const selectionReady =
    selectedCourses.length === selectedCourseCodes.length &&
    selectedCourseCodes.every(
      (code, index) => selectedCourses[index]?.id === code,
    );

  const selectedTotalCredits = useMemo(
    () =>
      selectedCourseCodes.reduce((sum, id) => {
        const c = coursesById.get(id);
        return sum + (c?.credits ?? 3);
      }, 0),
    [selectedCourseCodes, coursesById],
  );

  const isProbation = useMemo(
    () =>
      hasStudentAcademicWarning(currentStudent) ||
      (typeof currentStudent?.gpa === "number" &&
        currentStudent.gpa > 0 &&
        currentStudent.gpa < 60),
    [currentStudent],
  );

  const effectiveFilters = useMemo<CatalogScheduleFilters>(
    () =>
      buildEffectiveScheduleFilters({
        scheduleFilters,
        earliestClassTime,
        latestClassTime,
        preferredDoctor,
        selectedCourses,
      }),
    [
      scheduleFilters,
      earliestClassTime,
      latestClassTime,
      preferredDoctor,
      selectedCourses,
    ],
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (scheduleFilters.freeDays?.length)
      count += scheduleFilters.freeDays.length;
    if (scheduleFilters.timePreference) count += 1;
    if (scheduleFilters.maxGap !== null && scheduleFilters.maxGap !== undefined)
      count += 1;
    if (scheduleFilters.excludedSections) {
      count += Object.keys(scheduleFilters.excludedSections).length;
    }
    if (earliestClassTime) count += 1;
    if (latestClassTime) count += 1;
    if (preferredDoctor) count += 1;
    return count;
  }, [scheduleFilters, earliestClassTime, latestClassTime, preferredDoctor]);

  useEffect(() => {
    let isCancelled = false;
    if (!selectionReady || selectedCourseCodes.length === 0) {
      setGeneratedSchedules([]);
      setConflictExplanation(null);
      setIsSolvingWorker(false);
      return;
    }
    setIsSolvingWorker(true);
    generateSchedulesAsync(selectedCourses, effectiveFilters)
      .then(async (schedules) => {
        if (isCancelled) return;
        setGeneratedSchedules(schedules);
        if (schedules.length === 0) {
          const explanation = await explainConflictsAsync(
            selectedCourses,
            effectiveFilters,
          );
          if (!isCancelled) setConflictExplanation(explanation);
        } else {
          setConflictExplanation(null);
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          console.error("Worker solver error:", err);
          setGeneratedSchedules([]);
        }
      })
      .finally(() => {
        if (!isCancelled) setIsSolvingWorker(false);
      });
    return () => {
      isCancelled = true;
    };
  }, [selectionReady, selectedCourseCodes, selectedCourses, effectiveFilters]);

  useEffect(() => {
    if (!isOpen || generatedSchedules.length <= 1) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null;
      if (
        activeEl &&
        (activeEl.tagName === "INPUT" ||
          activeEl.tagName === "TEXTAREA" ||
          activeEl.tagName === "SELECT" ||
          activeEl.isContentEditable)
      ) {
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setActiveScheduleIndex((i) =>
          Math.min(generatedSchedules.length - 1, i + 1),
        );
        triggerHaptic("selection");
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setActiveScheduleIndex((i) => Math.max(0, i - 1));
        triggerHaptic("selection");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, generatedSchedules.length]);

  const activeSchedule = useMemo(
    () => generatedSchedules[activeScheduleIndex] ?? [],
    [generatedSchedules, activeScheduleIndex],
  );
  const activeScheduleStats = useMemo(
    () => (activeSchedule.length ? getBlockStats(activeSchedule) : null),
    [activeSchedule],
  );
  const scheduleQuality = useMemo(
    () =>
      activeSchedule.length ? calculateScheduleQuality(activeSchedule) : null,
    [activeSchedule],
  );

  const scheduleFeedbackReset = (ms: number) => {
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => {
      setAdoptedFeedback(false);
      setTrackedFeedback(null);
    }, ms);
  };

  const handleAdoptSchedule = (scheduleToAdopt: GeneratedScheduleCourse[]) => {
    if (!scheduleToAdopt?.length) return;
    const semesterEntries = buildScheduleEntriesFromGenerated(scheduleToAdopt);
    setWeeklySchedule((prev) => ({
      ...prev,
      [selectedSemester]: {
        ...(prev[selectedSemester] ?? {}),
        ...semesterEntries,
      },
    }));
    triggerHaptic("success");
    setAdoptedFeedback(true);
    scheduleFeedbackReset(3000);
  };

  const handleAdoptAsDraft = (scheduleToAdopt: GeneratedScheduleCourse[]) => {
    if (!scheduleToAdopt?.length) return;
    const scheduleEntries = buildScheduleEntriesFromGenerated(scheduleToAdopt);
    const currentDrafts = getSemesterDrafts(selectedSemester);
    const draftName = `مسودة بديلة ${currentDrafts.length + 1}`;
    createSemesterDraft(selectedSemester, draftName, scheduleEntries);
    triggerHaptic("success");
    setAdoptedFeedback(true);
    setTrackedFeedback(
      `تم حفظ هذا الجدول كمسودة بديلة جديدة باسم «${draftName}» دون استبدال جدولك الحالي.`,
    );
    scheduleFeedbackReset(4500);
  };

  const handleTrackScheduleSections = async () => {
    if (!activeSchedule.length) return;
    const closedSections = activeSchedule.filter((item) =>
      isSectionClosed(item.section.status),
    );
    if (closedSections.length === 0) {
      setTrackedFeedback(
        "جميع شعب هذا الجدول مفتوحة حالياً (لا توجد شعب مغلقة بحاجة للتتبع).",
      );
      scheduleFeedbackReset(4000);
      return;
    }
    trackMultipleSections(
      closedSections.map((item) => {
        const cap = getSectionCapacityDetails(item.section, item.courseCode);
        return {
          courseCode: item.courseCode,
          courseName: item.courseName,
          sec: item.section.sec,
          instructor: item.section.instructor,
          room: item.section.room,
          isFull: true,
          registered: cap.registered,
          capacity: cap.capacity,
        };
      }),
    );
    const perm = await ensureNotificationPermission();
    if (perm === "granted") {
      sendBrowserNotification(
        "تم حفظ تتبع الشعب المغلقة في الجدول",
        `تمت إضافة (${closedSections.length}) شعبة مغلقة للمتابعة. سيتم تنبيهك تلقائياً عند أول تحديث للشعب يظهر فيه مقعد مفتوح.`,
      );
      setTrackedFeedback(
        `تمت إضافة ${closedSections.length} شعبة مغلقة للمتابعة عند تحديث الشعب!`,
      );
    } else {
      setTrackedFeedback(
        `تمت إضافة ${closedSections.length} شعبة مغلقة! يُرجى السماح بإشعارات المتصفح ليصلك التنبيه عند تحديث الشعب.`,
      );
    }
    scheduleFeedbackReset(4000);
  };

  const toggleGeneratedCourse = (courseId: string) => {
    setSelectedCourseCodes((current) =>
      current.includes(courseId)
        ? current.filter((selectedId) => selectedId !== courseId)
        : [...current, courseId],
    );
    setActiveScheduleIndex(0);
  };

  const addGeneratedCourse = (courseId: string) => {
    setSelectedCourseCodes((current) =>
      current.includes(courseId) ? current : [...current, courseId],
    );
    setSearchQuery("");
    setDebouncedQuery("");
    setActiveScheduleIndex(0);
  };

  const handleApplyAutoFix = (fix: ConflictAutoFix) => {
    if (fix.type === "remove_course" && fix.courseCode) {
      toggleGeneratedCourse(fix.courseCode);
    } else if (fix.type === "clear_free_days") {
      setScheduleFilters((prev) => ({ ...prev, freeDays: [] }));
      setActiveScheduleIndex(0);
    } else if (fix.type === "unpin_section" && fix.courseCode) {
      setScheduleFilters((prev) => {
        const pinnedSections = { ...prev.pinnedSections };
        delete pinnedSections[fix.courseCode!];
        return { ...prev, pinnedSections };
      });
      setActiveScheduleIndex(0);
    } else if (fix.type === "clear_exclusions" && fix.courseCode) {
      setScheduleFilters((prev) => {
        const excludedSections = { ...prev.excludedSections };
        delete excludedSections[fix.courseCode!];
        return { ...prev, excludedSections };
      });
      setActiveScheduleIndex(0);
    } else if (fix.type === "clear_commuter_filter") {
      setEarliestClassTime("");
      setLatestClassTime("");
      setActiveScheduleIndex(0);
    } else if (fix.type === "remove_max_gap") {
      setScheduleFilters((prev) => ({ ...prev, maxGap: null }));
      setActiveScheduleIndex(0);
    }
  };

  const changeSemester = (semester: string) => {
    setSelectedSemester(semester);
    try {
      sessionStorage.setItem("ptuk_selected_semester", semester);
    } catch {}
    useAcademicStore.getState().setCurrentPlanningSemester?.(semester);
    setActiveScheduleIndex(0);
    const plannedCodes = Object.entries(plannedCourses)
      .filter(([, plannedSemester]) => plannedSemester === semester)
      .map(([courseId]) => courseId);
    setSelectedCourseCodes(
      availableCourses.length
        ? plannedCodes.filter(
            (code) =>
              availableCourses.some(
                (course) =>
                  course.id === code && (course.sections?.length ?? 0) > 0,
              ) || coursesById.has(code),
          )
        : plannedCodes,
    );
  };

  const toggleFreeDay = (dayKey: string) => {
    setScheduleFilters((current) => {
      const freeDays = current.freeDays ?? [];
      return {
        ...current,
        freeDays: freeDays.includes(dayKey)
          ? freeDays.filter((day) => day !== dayKey)
          : [...freeDays, dayKey],
      };
    });
    setActiveScheduleIndex(0);
  };

  const toggleExcludedSection = (courseCode: string, section: string) => {
    setScheduleFilters((current) => {
      const excludedSections = { ...current.excludedSections };
      const excluded = new Set(excludedSections[courseCode] ?? []);
      if (excluded.has(section)) excluded.delete(section);
      else excluded.add(section);
      if (excluded.size) excludedSections[courseCode] = [...excluded];
      else delete excludedSections[courseCode];
      return { ...current, excludedSections };
    });
    setActiveScheduleIndex(0);
  };

  const courseSearchResults = (
    searchQuery.trim() && debouncedQuery === searchQuery ? searchResults : []
  )
    .filter(
      (course) =>
        (course.sections?.length ?? 0) > 0 &&
        !selectedCourseCodes.includes(course.id),
    )
    .slice(0, 20);

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      title="الجدول الدراسي الأسبوعي"
      maxWidth="max-w-6xl"
    >
      <ErrorBoundary>
        <div className="flex flex-col h-full max-h-[calc(100dvh-7rem)] sm:max-h-[85vh]">
          <div className="flex flex-col sm:flex-row gap-2 sm:gap-4 mb-3 sm:mb-4 items-center justify-between">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-[var(--text)]">
              <Calendar size={18} className="text-[var(--accent)]" />
              <span>{UI_COPY.scheduleGenerator}</span>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 w-full md:w-auto">
              <label
                htmlFor="weekly-schedule-semester"
                className="text-xs font-bold text-[var(--text-2)] whitespace-nowrap"
              >
                الفصل:
              </label>
              <select
                id="weekly-schedule-semester"
                value={selectedSemester}
                onChange={(e) => changeSemester(e.target.value)}
                className={cn(
                  "flex-1 md:w-48 p-2 bg-[var(--surface)] text-[var(--text)] border border-[var(--line-control)] rounded-xl font-bold text-sm focus:border-[var(--accent)] outline-none transition-all cursor-pointer",
                )}
              >
                {SEMESTERS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <section className="flex-1 min-h-0 flex flex-col gap-3 overflow-y-auto">
            <section
              aria-label="اختيار المساقات"
              className="shrink-0 rounded-[var(--r-surface)] border border-[var(--line)] bg-[var(--sunken)] p-3"
            >
              <SolverCourseSelector
                syncInfo={syncInfo}
                isSyncRefreshing={isSyncRefreshing}
                onManualSync={handleManualSync}
                selectedCourseCodes={selectedCourseCodes}
                selectedCourses={selectedCourses}
                availableCourses={availableCourses}
                coursesById={coursesById}
                semesterCourses={semesterCourses}
                selectedTotalCredits={selectedTotalCredits}
                isProbation={isProbation}
                isAddCourseOpen={isAddCourseOpen}
                setIsAddCourseOpen={setIsAddCourseOpen}
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
                debouncedQuery={debouncedQuery}
                isCourseLoading={isCourseLoading}
                isSearching={isSearching}
                isOffline={isOffline}
                courseLoadError={courseLoadError}
                searchError={searchError}
                courseSearchResults={courseSearchResults}
                onRetryLoadCourses={() => setCourseLoadAttempt((n) => n + 1)}
                eligibleMajorCourses={eligibleMajorCourses}
                groupedEligibleCourses={groupedEligibleCourses}
                eligibleGroupBy={eligibleGroupBy}
                setEligibleGroupBy={setEligibleGroupBy}
                onToggleCourse={toggleGeneratedCourse}
                onAddCourse={addGeneratedCourse}
                onAddAllEligible={() => {
                  const codes = eligibleMajorCourses.map((c) => c.id);
                  setSelectedCourseCodes((prev) =>
                    Array.from(new Set([...prev, ...codes])),
                  );
                  triggerHaptic("selection");
                  setActiveScheduleIndex(0);
                }}
                onAddGroupCourses={(groupCourses) => {
                  const codes = groupCourses.map((c) => c.id);
                  setSelectedCourseCodes((prev) =>
                    Array.from(new Set([...prev, ...codes])),
                  );
                  triggerHaptic("selection");
                  setActiveScheduleIndex(0);
                }}
              />

              {selectionError && (
                <div
                  role="alert"
                  className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-700 dark:text-red-300"
                >
                  <span>{selectionError}</span>
                  <button
                    type="button"
                    onClick={() => setSelectionLoadAttempt((n) => n + 1)}
                    className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                  >
                    إعادة المحاولة
                  </button>
                </div>
              )}

              <SolverPreferencesForm
                isFiltersOpen={isFiltersOpen}
                setIsFiltersOpen={setIsFiltersOpen}
                activeFilterCount={activeFilterCount}
                scheduleFilters={scheduleFilters}
                setScheduleFilters={setScheduleFilters}
                earliestClassTime={earliestClassTime}
                setEarliestClassTime={setEarliestClassTime}
                latestClassTime={latestClassTime}
                setLatestClassTime={setLatestClassTime}
                preferredDoctor={preferredDoctor}
                onClearPreferredDoctor={() => {
                  setPreferredDoctor(null);
                  try {
                    sessionStorage.removeItem("ptuk_preferred_doctor");
                  } catch {}
                  setActiveScheduleIndex(0);
                }}
                selectedCourses={selectedCourses}
                generatedSchedulesCount={generatedSchedules.length}
                isComparing={isComparing}
                setIsComparing={setIsComparing}
                onToggleFreeDay={toggleFreeDay}
                onToggleExcludedSection={toggleExcludedSection}
                onResetFilters={() => {
                  setScheduleFilters({
                    freeDays: [],
                    excludedSections: {},
                    pinnedSections: {},
                    timePreference: "",
                    maxGap: null,
                    diverseSolutions: true,
                  });
                  setEarliestClassTime("");
                  setLatestClassTime("");
                  setPreferredDoctor(null);
                  setActiveScheduleIndex(0);
                }}
                onResetScheduleIndex={() => setActiveScheduleIndex(0)}
              />
            </section>

            <SolverResultsPreview
              conflictExplanation={conflictExplanation}
              onApplyAutoFix={handleApplyAutoFix}
              isComparing={isComparing}
              setIsComparing={setIsComparing}
              generatedSchedules={generatedSchedules}
              compareScheduleIndexA={compareScheduleIndexA}
              setCompareScheduleIndexA={setCompareScheduleIndexA}
              compareScheduleIndexB={compareScheduleIndexB}
              setCompareScheduleIndexB={setCompareScheduleIndexB}
              activeScheduleIndex={activeScheduleIndex}
              setActiveScheduleIndex={setActiveScheduleIndex}
              activeSchedule={activeSchedule}
              activeScheduleStats={activeScheduleStats}
              scheduleQuality={scheduleQuality}
              selectionReady={selectionReady}
              isSelectionLoading={isSelectionLoading}
              isSolvingWorker={isSolvingWorker}
              selectedCourseCodes={selectedCourseCodes}
              adoptedFeedback={adoptedFeedback}
              trackedFeedback={trackedFeedback}
              onAdoptSchedule={handleAdoptSchedule}
              onAdoptAsDraft={handleAdoptAsDraft}
              onTrackScheduleSections={handleTrackScheduleSections}
              scheduleViewMode={scheduleViewMode}
              setScheduleViewMode={setScheduleViewMode}
              selectedDayKey={selectedDayKey}
              setSelectedDayKey={setSelectedDayKey}
              courses={courses}
              completedCourses={completedCourses}
              onAddCourse={addGeneratedCourse}
              onToggleExcludedSection={toggleExcludedSection}
            />
          </section>

          <div className="mt-4 pt-3 border-t border-[var(--line)] flex justify-between items-center text-[10px] font-bold text-[var(--text-3)]">
            <div className="flex gap-4">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
                جدولك مرتب
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[var(--text-2)]" />
                يتم الحفظ تلقائياً
              </span>
            </div>
          </div>
        </div>
      </ErrorBoundary>
    </BaseModal>
  );
};

export default WeeklyScheduleModal;
