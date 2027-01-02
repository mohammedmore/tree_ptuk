import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { themeManager } from "../themeManager";
import { triggerHaptic } from "../utils/haptics";
import { SEMESTERS, TOTAL_CREDITS } from "../constants";
import {
  autoPopulateUpcomingSemester,
  determineUpcomingSemester,
} from "../utils/semesterUtils";
import type { Course, ScheduleEntry } from "../data";
import {
  clearActiveMajor,
  fetchMajorPlan,
  setActiveMajorId,
} from "../services/majorService";
import {
  fetchSyncStatus,
  getCatalogFreshnessInfo,
  type SyncStatus,
} from "../services/syncService";
import {
  exchangeExtensionImportCode,
  getCachedStudentProfile,
  STORAGE_STUDENT_KEY,
  type StudentSyncProfile,
} from "../services/studentService";
import {
  fetchScheduleByCode,
  normalizeScheduleCode,
  shareScheduleToCloud,
  type SharedScheduleSnapshot,
} from "../core/sharedSchedules";
import {
  enqueueMutation,
  drainOfflineQueue,
  getOfflineQueue,
} from "../core/offlineQueue";
import { writeAppStorageValue } from "../appStorage";
import { CSV_HEADERS, escapeCsvValue, parseCsvRows } from "../core/csv";
import {
  calculateCategoryCredits,
  calculateDegreeCredits,
} from "../core/courseProgress";
import { normalizeDayKey } from "../core/scheduleTimeParser";
import type { MultiBlockScheduleEntry } from "../core/sectionSwap";
import { DAY_NAME_BY_KEY } from "../components/modals/weeklySchedule/types";
import { usePrivacyMask } from "./usePrivacyMask";
import { useLanguageStore } from "../i18n";
import type { AppRoute } from "../router";
import {
  useAcademicStore,
  useAuthStore,
  useScheduleStore,
  useUIStore,
} from "../stores";

function formatMinutesHHMM(totalMinutes: number): string {
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

export function usePlannerShell(navigateTo: (route: AppRoute) => void) {
  const { language, toggleLanguage } = useLanguageStore();

  const authStudent = useAuthStore((s) => s.currentStudent);
  const academic = useAcademicStore();
  const schedule = useScheduleStore();
  const ui = useUIStore();

  const currentStudent = authStudent ?? academic.currentStudent;
  const {
    courses,
    activeMajorId,
    activeMajorName,
    categoryRequirements,
    completedCourses,
    plannedCourses,
    currentPlanningSemester,
    courseGrades,
    failedCourseIds,
    selectedElectives,
  } = academic;
  const { weeklySchedule } = schedule;

  const [themeMode, setThemeMode] = useState<
    "light" | "dark" | "system" | "high-contrast"
  >(() => {
    themeManager.initialize();
    if (themeManager.isHighContrast) return "high-contrast";
    if (themeManager.isSystemTheme) return "system";
    return themeManager.isDarkMode ? "dark" : "light";
  });
  const [isDarkMode, setIsDarkMode] = useState(() => themeManager.isDarkMode);

  const cycleTheme = useCallback(() => {
    if (themeMode === "dark") {
      themeManager.setTheme("light");
      setThemeMode("light");
      setIsDarkMode(false);
    } else if (themeMode === "light") {
      themeManager.followSystem();
      setThemeMode("system");
      setIsDarkMode(themeManager.isDarkMode);
    } else {
      themeManager.setTheme("dark");
      setThemeMode("dark");
      setIsDarkMode(true);
    }
    triggerHaptic();
  }, [themeMode]);

  const showAppToast = useCallback((msg: string) => {
    useUIStore.getState().showToast(msg, 2500);
  }, []);

  const degreeTotalCredits = useMemo(() => {
    if (
      currentStudent?.totalCredits &&
      currentStudent.totalCredits >= 60 &&
      currentStudent.totalCredits <= 260
    ) {
      return currentStudent.totalCredits;
    }
    if (categoryRequirements && Object.keys(categoryRequirements).length > 0) {
      const sum = Object.entries(categoryRequirements).reduce(
        (acc, [cat, val]) => {
          if (cat.includes("استدراكي")) return acc;
          return acc + (Number(val) || 0);
        },
        0,
      );
      if (sum >= 60 && sum <= 260) return sum;
    }
    return TOTAL_CREDITS;
  }, [categoryRequirements, currentStudent?.totalCredits]);

  const earnedCredits = useMemo(
    () => calculateDegreeCredits(courses, completedCourses),
    [courses, completedCourses],
  );

  const completedCreditsPerCategory = useMemo(
    () => calculateCategoryCredits(courses, completedCourses),
    [courses, completedCourses],
  );

  const handleSetCurrentPlanningSemester = useCallback(
    (semester: string | null) => {
      const resolved = semester || (SEMESTERS[0] ?? "");
      useAcademicStore.getState().setCurrentPlanningSemester(resolved);
    },
    [],
  );

  // Privacy Screen Mask Mode & 30-min inactivity lockout
  const {
    isPrivacyMasked,
    togglePrivacyMask: rawTogglePrivacyMask,
    setPrivacyMask,
  } = usePrivacyMask();

  const togglePrivacyMask = useCallback(() => {
    const next = rawTogglePrivacyMask();
    triggerHaptic("selection");
    showAppToast(
      next
        ? "تم تفعيل تمويه الخصوصية للبيانات الحساسة."
        : "تم إيقاف تمويه الخصوصية.",
    );
  }, [rawTogglePrivacyMask, showAppToast]);

  useEffect(() => {
    if (!currentStudent) return;
    const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;
    let timeoutId: number;
    const resetTimer = () => {
      window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(() => {
        setPrivacyMask(true);
        showAppToast(
          "تم قفل شاشة الدرجات تلقائياً بعد 30 دقيقة من عدم النشاط لحماية خصوصيتك.",
        );
      }, INACTIVITY_TIMEOUT_MS);
    };
    const events = ["mousedown", "keydown", "touchstart", "scroll"];
    events.forEach((ev) =>
      window.addEventListener(ev, resetTimer, { passive: true }),
    );
    resetTimer();
    return () => {
      window.clearTimeout(timeoutId);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [currentStudent, setPrivacyMask, showAppToast]);

  // Sync status
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  useEffect(() => {
    fetchSyncStatus()
      .then(setSyncStatus)
      .catch((e) => console.error("Sync status check failed", e));
  }, []);

  // Align upcoming semester & auto-populate once per synced student snapshot (A4)
  const lastSyncedStudentKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!currentStudent) return;
    const syncKey = `${currentStudent.studentId}_${currentStudent.lastSyncedAt || ""}`;
    if (lastSyncedStudentKeyRef.current === syncKey) return;
    lastSyncedStudentKeyRef.current = syncKey;

    const acadState = useAcademicStore.getState();
    const effectiveCourses =
      Array.isArray(currentStudent.planCourses) &&
      currentStudent.planCourses.length > 0
        ? currentStudent.planCourses
        : acadState.courses;

    const upcomingSem = determineUpcomingSemester(
      currentStudent,
      acadState.completedCourses,
      effectiveCourses,
    );
    const hasUpcomingPlanned = Object.values(acadState.plannedCourses).some(
      (s) => s === upcomingSem,
    );
    if (!hasUpcomingPlanned && effectiveCourses.length > 0) {
      const populated = autoPopulateUpcomingSemester(
        effectiveCourses,
        upcomingSem,
        acadState.completedCourses,
        acadState.plannedCourses,
        currentStudent.registeredCourseIds,
      );
      acadState.setPlannedCourses(populated);
    }
  }, [currentStudent]);

  const syncLastUpdatedAt = syncStatus?.lastSyncTime ?? null;
  const syncTimeText = useMemo(() => {
    return getCatalogFreshnessInfo(syncLastUpdatedAt).relativeText;
  }, [syncLastUpdatedAt]);

  const majorRequestSeqRef = useRef(0);

  // Sync major plan if activeMajorId does not match cached student plan
  useEffect(() => {
    if (!activeMajorId) return;
    const student =
      useAuthStore.getState().currentStudent ?? getCachedStudentProfile();
    const derivedStudentMajorId =
      student?.majorId ||
      (student?.majorName
        ? student.majorName.trim().replace(/\s+/g, "-")
        : undefined);
    if (
      student &&
      (activeMajorId === student.majorId ||
        activeMajorId === student.majorName ||
        activeMajorId === derivedStudentMajorId) &&
      student.planCourses?.length
    ) {
      return;
    }
    const requestSeq = ++majorRequestSeqRef.current;
    let cancelled = false;
    fetchMajorPlan(activeMajorId)
      .then((detail) => {
        if (
          cancelled ||
          requestSeq !== majorRequestSeqRef.current ||
          !detail ||
          useAcademicStore.getState().activeMajorId !== activeMajorId
        ) {
          return;
        }
        const store = useAcademicStore.getState();
        if (Array.isArray(detail.courses) && detail.courses.length > 0) {
          store.setCourses(detail.courses);
        }
        store.setActiveMajor(
          activeMajorId,
          detail.name || store.activeMajorName,
          detail.categoryRequirements,
        );
      })
      .catch((e) => console.error("Initial major plan fetch failed:", e));
    return () => {
      cancelled = true;
    };
  }, [activeMajorId]);

  const handleToggleComplete = useCallback((courseId: string) => {
    useAcademicStore.getState().toggleCompleteCourse(courseId);
  }, []);

  const handleToggleEquivalent = useCallback((courseId: string) => {
    const store = useAcademicStore.getState();
    const isCurrentlyEq =
      store.completedCourses.has(courseId) &&
      store.courseGrades[courseId] === -1;

    if (isCurrentlyEq) {
      store.setCompletedCourses((prev) => {
        const next = new Set(prev);
        next.delete(courseId);
        return next;
      });
      store.setCourseGrades((prev) => {
        const next = { ...prev };
        delete next[courseId];
        return next;
      });
      triggerHaptic("light");
    } else {
      store.setCompletedCourses((prev) => new Set(prev).add(courseId));
      store.setCourseGrades((prev) => ({ ...prev, [courseId]: -1 }));
      store.setPlannedCourses((prev) => {
        if (!prev[courseId]) return prev;
        const copy = { ...prev };
        delete copy[courseId];
        return copy;
      });
      triggerHaptic("success");
    }
  }, []);

  const handlePlanCourse = useCallback((courseId: string) => {
    useAcademicStore.getState().planCourse(courseId);
  }, []);

  // Global keyboard shortcuts (Alt+B sidebar collapse, Ctrl+K command palette)
  useEffect(() => {
    const handleSidebarShortcut = (e: KeyboardEvent) => {
      if (
        e.altKey &&
        (e.code === "KeyB" || e.key.toLowerCase() === "b" || e.key === "لا")
      ) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toUpperCase();
        if (tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
          e.preventDefault();
          useUIStore.getState().toggleSidebarCollapsed();
        }
      }
    };
    const handleCommandShortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        const curr = useUIStore.getState().isCommandPaletteOpen;
        useUIStore.getState().setCommandPaletteOpen(!curr);
      }
    };
    window.addEventListener("keydown", handleSidebarShortcut);
    window.addEventListener("keydown", handleCommandShortcut);
    return () => {
      window.removeEventListener("keydown", handleSidebarShortcut);
      window.removeEventListener("keydown", handleCommandShortcut);
    };
  }, []);

  // D8: Remove magic localStorage ptuk_admin_mode gate; gate via student role or DEV mode
  const isAdmin = useMemo(() => {
    const isProfileAdmin =
      (currentStudent as { role?: string; isAdmin?: boolean } | null)?.role ===
        "admin" ||
      (currentStudent as { role?: string; isAdmin?: boolean } | null)
        ?.isAdmin === true;
    const isDev = Boolean(import.meta.env?.DEV);
    return Boolean(isProfileAdmin || isDev);
  }, [currentStudent]);

  // Auto load shared schedule from URL (?code=... or ?s=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code") ?? params.get("s");
    if (!code) return;
    void (async () => {
      const uiStore = useUIStore.getState();
      try {
        uiStore.setLoadScheduleState({ isLoadScheduleLoading: true });
        const result = await fetchScheduleByCode(code);
        uiStore.setLoadedSchedule(result);
      } catch (err) {
        console.error("Auto load failed", err);
      } finally {
        uiStore.setLoadScheduleState({ isLoadScheduleLoading: false });
      }
    })();
  }, []);

  // A14: useRef lock against concurrent double-submits
  const isSharingLockRef = useRef(false);

  const handleCreateSharedLink = useCallback(async () => {
    if (isSharingLockRef.current) return;
    isSharingLockRef.current = true;
    const uiStore = useUIStore.getState();
    uiStore.setShareState({ isSharing: true, shareError: null });
    try {
      const acad = useAcademicStore.getState();
      const sched = useScheduleStore.getState();
      const coursesMap = new Map(acad.courses.map((c) => [c.id, c]));
      const completedList = Array.from(acad.completedCourses).map((id) => {
        const c = coursesMap.get(id);
        return {
          courseCode: id,
          courseName: c?.name || id,
          credits: c?.credits || 3,
          category: c?.category || "متطلب تخصص",
        };
      });

      const weeklyConverted: Record<string, Record<string, unknown>> = {};
      Object.entries(sched.weeklySchedule).forEach(([sem, entries]) => {
        const semEntries: Record<string, unknown> = {};
        weeklyConverted[sem] = semEntries;
        Object.entries(entries).forEach(([cId, entry]) => {
          semEntries[cId] = {
            courseId: cId,
            startTime: entry.startTime,
            endTime: entry.endTime,
            section: entry.section || "",
            instructor: entry.instructor || "",
            room: entry.room || entry.location || "",
            days: entry.days || (entry.day ? [entry.day] : []),
            blocks: (entry as MultiBlockScheduleEntry).blocks,
          };
        });
      });

      const snapshot: SharedScheduleSnapshot = {
        version: 2,
        name: "خطة الطالب",
        exportedAt: new Date().toISOString(),
        plannedCourses: acad.plannedCourses,
        completedCourses: completedList,
        weeklySchedule:
          weeklyConverted as SharedScheduleSnapshot["weeklySchedule"],
        courses: acad.courses.map((c) => ({
          courseId: c.id,
          courseCode: c.id,
          courseName: c.name,
          credits: c.credits,
          category: c.category,
          prerequisites: c.prerequisites || [],
          semester: acad.plannedCourses[c.id] || "",
          color: "",
          section: "",
          startTime: "",
          endTime: "",
          days: [],
          instructor: "",
          room: "",
          completed: acad.completedCourses.has(c.id),
          failed: acad.failedCourseIds.includes(c.id),
          grade: acad.courseGrades[c.id] ?? null,
        })),
        courseGrades: acad.courseGrades,
        failedCourseIds: acad.failedCourseIds,
        selectedElectives: acad.selectedElectives,
        preferences: {
          planStartSemester: acad.planStartSemester,
          planEndSemester: acad.planEndSemester,
          hidePastSemesters: acad.hidePastSemesters,
          darkMode: isDarkMode,
        },
      };

      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        enqueueMutation("SHARE_SCHEDULE", snapshot);
        uiStore.setShareState({
          shareError:
            "أنت غير متصل بالإنترنت حالياً. تم حفظ طلب المشاركة في الطابور وسيُرفع تلقائياً فور عودة الاتصال.",
        });
        showAppToast("تم حفظ طلب المشاركة للمزامنة فور عودة الإنترنت.");
        return;
      }

      const code = await shareScheduleToCloud(snapshot);
      uiStore.setShareState({ shareCode: code });
    } catch (err: unknown) {
      console.error("Share schedule failed", err);
      uiStore.setShareState({
        shareError:
          err instanceof Error ? err.message : "تعذر إنشاء رابط المشاركة.",
      });
    } finally {
      isSharingLockRef.current = false;
      uiStore.setShareState({ isSharing: false });
    }
  }, [isDarkMode, showAppToast]);

  // Automatically drain pending offline mutations whenever connectivity returns
  useEffect(() => {
    if (typeof window === "undefined") return;
    const flushOfflineQueue = async () => {
      if (getOfflineQueue().length === 0) return;
      const synced = await drainOfflineQueue(async (item) => {
        if (item.type === "SHARE_SCHEDULE" && item.payload) {
          const code = await shareScheduleToCloud(
            item.payload as SharedScheduleSnapshot,
          );
          useUIStore.getState().setShareState({
            shareCode: code,
            shareError: null,
          });
          return true;
        }
        return true;
      });
      if (synced > 0) {
        showAppToast(
          `تمت مزامنة ${synced} عملية معلقة بنجاح بعد عودة الاتصال.`,
        );
      }
    };

    if (typeof navigator === "undefined" || navigator.onLine) {
      void flushOfflineQueue();
    }
    const handleOnline = () => {
      void flushOfflineQueue();
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [showAppToast]);

  const handleOpenShare = useCallback(() => {
    const uiStore = useUIStore.getState();
    uiStore.setToolsMenuOpen(false);
    uiStore.setShareScheduleOpen(true);
    if (!uiStore.shareCode) {
      void handleCreateSharedLink();
    }
  }, [handleCreateSharedLink]);

  const handleLoadSharedSchedule = useCallback(
    async (value: string, pin?: string) => {
      const uiStore = useUIStore.getState();
      uiStore.setLoadScheduleState({
        isLoadScheduleLoading: true,
        loadScheduleError: null,
      });
      const code = normalizeScheduleCode(value);
      try {
        const result = await fetchScheduleByCode(code, pin);
        uiStore.setLoadedSchedule(result);
        uiStore.setLoadScheduleOpen(false);
      } catch (error: unknown) {
        uiStore.setLoadScheduleState({
          loadScheduleError:
            error instanceof Error
              ? error.message
              : "تعذر جلب الجدول. تحقق من الرمز والاتصال.",
        });
      } finally {
        uiStore.setLoadScheduleState({ isLoadScheduleLoading: false });
      }
    },
    [],
  );

  const applySharedSchedule = useCallback(() => {
    const uiStore = useUIStore.getState();
    const loaded = uiStore.loadedSchedule;
    if (!loaded) return;
    const { schedule: shared } = loaded;
    const acad = useAcademicStore.getState();
    const sched = useScheduleStore.getState();
    const knownCourseIds = new Set(acad.courses.map((c) => c.id));

    if (shared.plannedCourses) {
      acad.setPlannedCourses(
        Object.fromEntries(
          Object.entries(shared.plannedCourses).filter(([id]) =>
            knownCourseIds.has(id),
          ),
        ),
      );
    }

    if (shared.weeklySchedule) {
      const importedWeekly = Object.fromEntries(
        Object.entries(shared.weeklySchedule).map(([semester, entries]) => [
          semester,
          Object.fromEntries(
            Object.entries(entries)
              .filter(([cId]) => knownCourseIds.has(cId))
              .map(([cId, entry]) => [cId, { ...entry } as ScheduleEntry]),
          ),
        ]),
      ) as Record<string, Record<string, ScheduleEntry>>;
      sched.setWeeklySchedule(importedWeekly);
    }

    if (shared.completedCourses) {
      acad.setCompletedCourses(
        new Set(
          shared.completedCourses
            .map((sc) => sc.courseCode)
            .filter((id) => knownCourseIds.has(id)),
        ),
      );
    }

    if (shared.courseGrades) acad.setCourseGrades(shared.courseGrades);
    if (shared.failedCourseIds) {
      acad.setFailedCourseIds(
        shared.failedCourseIds.filter((id) => knownCourseIds.has(id)),
      );
    }
    if (shared.selectedElectives)
      acad.setSelectedElectives(shared.selectedElectives);
    if (shared.preferences) {
      if (shared.preferences.planStartSemester)
        acad.setPlanStartSemester(shared.preferences.planStartSemester);
      if (shared.preferences.planEndSemester)
        acad.setPlanEndSemester(shared.preferences.planEndSemester);
      if (shared.preferences.hidePastSemesters !== undefined)
        acad.setHidePastSemesters(shared.preferences.hidePastSemesters);
    }
    uiStore.setLoadedSchedule(null);
  }, []);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImportCsv = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) {
        showAppToast("حجم الملف يتجاوز الحد المسموح (5 ميغابايت).");
        e.target.value = "";
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const result = event.target?.result;
          if (typeof result !== "string") return;
          const rows = parseCsvRows(result);
          const [header, ...records] = rows;
          if (
            header?.length !== CSV_HEADERS.length ||
            header.some((v, idx) => v.trim() !== CSV_HEADERS[idx])
          ) {
            showAppToast(
              "صيغة الملف غير مدعومة. استخدم ملف CSV المُصدّر من الموقع.",
            );
            return;
          }
          const acad = useAcademicStore.getState();
          const knownCourseIds = new Set(acad.courses.map((c) => c.id));
          const importedCourseIds = new Set<string>();
          for (const row of records) {
            if (row.every((v) => v.trim() === "")) continue;
            if (row.length !== 5) continue;
            const courseId = (row[0] ?? "").trim();
            if (!knownCourseIds.has(courseId)) continue;
            if ((row[4] ?? "").trim() === "منجز") {
              importedCourseIds.add(courseId);
            }
          }
          acad.setCompletedCourses(
            (prev) => new Set([...prev, ...importedCourseIds]),
          );
          showAppToast(
            `تم استيراد ${importedCourseIds.size} مادة منجزة بنجاح.`,
          );
        } catch (err) {
          console.error(err);
          showAppToast("تعذّر استيراد ملف CSV.");
        }
      };
      reader.readAsText(file);
      if (fileInputRef.current) fileInputRef.current.value = "";
    },
    [showAppToast],
  );

  const handleExportCsv = useCallback(() => {
    const acad = useAcademicStore.getState();
    useUIStore.getState().setToolsMenuOpen(false);
    const headers = CSV_HEADERS.map(escapeCsvValue).join(",");
    const rows = acad.courses.map((course) => {
      const status = acad.completedCourses.has(course.id) ? "منجز" : "غير منجز";
      return [course.id, course.name, course.category, course.credits, status]
        .map(escapeCsvValue)
        .join(",");
    });
    const csvContent = "\uFEFF" + [headers, ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute(
      "download",
      `study_plan_${new Date().toISOString().split("T")[0]}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }, []);

  const handleAddCustomCourse = useCallback((newCourse: Course) => {
    const acad = useAcademicStore.getState();
    if (!acad.courses.some((c) => c.id === newCourse.id)) {
      acad.setCourses([...acad.courses, newCourse]);
    }
    useUIStore.getState().setAddCourseModalOpen(false);
  }, []);

  const handleConfirmReset = useCallback(() => {
    const acad = useAcademicStore.getState();
    const sched = useScheduleStore.getState();
    const uiStore = useUIStore.getState();
    uiStore.setUndoSnapshot({
      completedCourses: new Set(acad.completedCourses),
      plannedCourses: { ...acad.plannedCourses },
      weeklySchedule: { ...sched.weeklySchedule },
      courseGrades: { ...acad.courseGrades },
      failedCourseIds: [...acad.failedCourseIds],
    });
    acad.resetAcademicProgress();
    sched.clearWeeklySchedule();
    uiStore.setShowResetConfirm(false);
    showAppToast("تمت إعادة ضبط الخطة بنجاح. يمكنك التراجع خلال 7 ثوانٍ.");
  }, [showAppToast]);

  const handleUndoReset = useCallback(() => {
    const uiStore = useUIStore.getState();
    const snap = uiStore.undoSnapshot;
    if (!snap) return;
    const acad = useAcademicStore.getState();
    const sched = useScheduleStore.getState();
    acad.setCompletedCourses(snap.completedCourses);
    acad.setPlannedCourses(snap.plannedCourses);
    sched.setWeeklySchedule(snap.weeklySchedule);
    acad.setCourseGrades(snap.courseGrades);
    acad.setFailedCourseIds(snap.failedCourseIds);
    uiStore.setUndoSnapshot(null);
    showAppToast("تم استرجاع الخطة السابقة بكافة بياناتها بنجاح.");
  }, [showAppToast]);

  const handleLoginSuccess = useCallback(
    (profile: StudentSyncProfile) => {
      // Cancel any in-flight manual major switch so the imported major always takes precedence
      majorRequestSeqRef.current += 1;
      const studentMajorId =
        profile.majorId ||
        (profile.majorName
          ? profile.majorName.trim().replace(/\s+/g, "-")
          : "my-major");
      const studentMajorName = profile.majorName || "تخصص الطالب";

      // A13 / 19.1: Persist major plan cache without bulk-deleting ptuk_major_plan_*
      setActiveMajorId(studentMajorId, studentMajorName);
      if (
        Array.isArray(profile.planCourses) &&
        profile.planCourses.length > 0
      ) {
        try {
          localStorage.setItem(
            `ptuk_major_plan_${studentMajorId.toLowerCase().trim()}`,
            JSON.stringify({
              id: studentMajorId,
              name: studentMajorName,
              courses: profile.planCourses,
              categoryRequirements: profile.categoryRequirements,
            }),
          );
        } catch (err) {
          console.warn("Failed to cache major plan:", err);
        }
      }

      useAuthStore.getState().loginWithProfile(profile);

      // A4: Compute upcoming semester & auto-populate from effectiveCourses (never stale closure)
      const acadState = useAcademicStore.getState();
      const effectiveCourses =
        Array.isArray(profile.planCourses) && profile.planCourses.length > 0
          ? profile.planCourses
          : acadState.courses;
      const upcomingSem = determineUpcomingSemester(
        profile,
        acadState.completedCourses,
        effectiveCourses,
      );
      const hasUpcomingPlanned = Object.values(acadState.plannedCourses).some(
        (s) => s === upcomingSem,
      );
      if (!hasUpcomingPlanned && effectiveCourses.length > 0) {
        const populated = autoPopulateUpcomingSemester(
          effectiveCourses,
          upcomingSem,
          acadState.completedCourses,
          acadState.plannedCourses,
          profile.registeredCourseIds,
        );
        acadState.setPlannedCourses(populated);
      }

      // A5: Key weeklySchedule entries strictly by canonical courseId with days[] & full blocks
      if (
        Array.isArray(profile.enrolledCourses) &&
        profile.enrolledCourses.length > 0
      ) {
        const targetSem =
          acadState.currentPlanningSemester ||
          profile.currentSemester ||
          (SEMESTERS[0] ?? "");
        const newSched: Record<string, MultiBlockScheduleEntry> = {};

        profile.enrolledCourses.forEach((ec) => {
          const courseId = String(ec.code || "").trim();
          if (!courseId) return;
          const rawBlocks = Array.isArray(ec.blocks) ? ec.blocks : [];
          const normalizedBlocks = rawBlocks.map((b) => {
            const canonicalDays = (b.days ?? []).map(
              (d) => normalizeDayKey(d) ?? d,
            );
            return {
              days: canonicalDays,
              start: b.start > 24 ? b.start / 60 : b.start,
              end: b.end > 24 ? b.end / 60 : b.end,
              startTime: formatMinutesHHMM(b.start),
              endTime: formatMinutesHHMM(b.end),
            };
          });
          const uniqueDays = Array.from(
            new Set(
              normalizedBlocks.flatMap((b) =>
                b.days.map((d) => DAY_NAME_BY_KEY.get(d) ?? d),
              ),
            ),
          ).filter(Boolean);
          const firstBlock = normalizedBlocks[0];
          newSched[courseId] = {
            startTime: firstBlock?.startTime ?? "08:00",
            endTime: firstBlock?.endTime ?? "09:30",
            section: ec.sec,
            instructor: ec.instructor,
            room: ec.room,
            days: uniqueDays,
            blocks: normalizedBlocks,
          };
        });

        if (Object.keys(newSched).length > 0) {
          useScheduleStore
            .getState()
            .adoptSemesterSchedule(targetSem, newSched);
        }
      }

      navigateTo("plan");
    },
    [navigateTo],
  );

  // Auto-consume one-time browser extension handoff code (?ext_import=...)
  const extImportHandledRef = useRef(false);
  useEffect(() => {
    if (extImportHandledRef.current || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const extCode = params.get("ext_import");
    if (!extCode) return;
    extImportHandledRef.current = true;

    // Immediately scrub the one-time code from the URL bar and history
    params.delete("ext_import");
    const cleanSearch = params.toString();
    const cleanUrl = `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ""}${window.location.hash}`;
    window.history.replaceState({}, "", cleanUrl);

    void (async () => {
      try {
        const profile = await exchangeExtensionImportCode(extCode);
        handleLoginSuccess(profile);
        showAppToast(
          `تم استيراد خطة ${profile.majorName || "تخصصك"} وسجلك الأكاديمي من إضافة Edugate بنجاح.`,
        );
      } catch (err: unknown) {
        console.error("Extension import handoff failed:", err);
        showAppToast(
          err instanceof Error
            ? err.message
            : "تعذر إكمال الاستيراد من إضافة Edugate. حاول المزامنة مجدداً.",
        );
      }
    })();
  }, [handleLoginSuccess, showAppToast]);

  // A12: Reset all student/academic/schedule state and student storage keys while keeping ptuk_major_plan_*
  const handleLogout = useCallback(async () => {
    await useAuthStore.getState().logout({ callApi: true });
    clearActiveMajor();
    useUIStore.getState().setToolsMenuOpen(false);
    navigateTo("login");
  }, [navigateTo]);

  const handleApplyExemption = useCallback(
    (courseCode: string, shouldExempt: boolean) => {
      const acad = useAcademicStore.getState();
      acad.setCompletedCourses((prev) => {
        const next = new Set(prev);
        if (shouldExempt) {
          next.add(courseCode);
          if (courseCode === "15200106") next.add("15200099");
        } else {
          next.delete(courseCode);
        }
        try {
          writeAppStorageValue("completed_courses", next);
        } catch (err) {
          console.warn("Failed to update completed_courses storage:", err);
        }
        return next;
      });

      try {
        const cached = getCachedStudentProfile();
        if (cached) {
          const passed = new Set(cached.passedCourseIds || []);
          if (shouldExempt) {
            passed.add(courseCode);
            if (courseCode === "15200106") passed.add("15200099");
          } else {
            passed.delete(courseCode);
          }
          cached.passedCourseIds = Array.from(passed);
          localStorage.setItem(STORAGE_STUDENT_KEY, JSON.stringify(cached));
          useAuthStore.getState().setCurrentStudent({ ...cached });
        }
      } catch (err) {
        console.warn("Failed to persist updated student profile:", err);
      }
    },
    [],
  );

  return {
    language,
    toggleLanguage,
    themeMode,
    isDarkMode,
    cycleTheme,
    isPrivacyMasked,
    togglePrivacyMask,
    isAdmin,
    currentStudent,
    courses,
    activeMajorId,
    activeMajorName,
    categoryRequirements,
    completedCourses,
    plannedCourses,
    currentPlanningSemester,
    courseGrades,
    failedCourseIds,
    selectedElectives,
    weeklySchedule,
    degreeTotalCredits,
    earnedCredits,
    completedCreditsPerCategory,
    syncTimeText,
    syncLastUpdatedAt,
    ui,
    academic,
    schedule,
    fileInputRef,
    showAppToast,
    handleSetCurrentPlanningSemester,
    handleToggleComplete,
    handleToggleEquivalent,
    handlePlanCourse,
    handleCreateSharedLink,
    handleOpenShare,
    handleLoadSharedSchedule,
    applySharedSchedule,
    handleImportCsv,
    handleExportCsv,
    handleAddCustomCourse,
    handleConfirmReset,
    handleUndoReset,
    handleLoginSuccess,
    handleLogout,
    handleApplyExemption,
  };
}
