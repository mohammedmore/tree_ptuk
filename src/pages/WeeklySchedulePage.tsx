import React, { useState, useMemo, useEffect } from "react";
import { AlertTriangle, CalendarRange } from "lucide-react";
import type { Course, ScheduleEntry } from "../data";
import { SEMESTERS } from "../constants";
import {
  exportScheduleToICal,
  downloadScheduleImage,
} from "../services/icalExport";
import { updateDraftSchedule } from "../core/scheduleDrafts";
import { triggerHaptic } from "../utils/haptics";
import { DoctorScheduleModal } from "../components/modals/DoctorScheduleModal";
import { SectionSwapModal } from "../components/modals/SectionSwapModal";
import { fetchCourses } from "../services/courseService";
import {
  normalizeDayKey,
  type CatalogCourse,
  type CatalogSection,
} from "../services/scheduleSolver";
import { buildScheduleEntryFromSection } from "../core/sectionSwap";
import { useAcademicStore, useUIStore } from "../stores";
import {
  buildScheduledItems,
  computeScheduleGaps,
  computeGapStats,
  buildUnscheduledOrOnlineList,
  SESSION_COLORS,
} from "./schedule/scheduleUtils";
import { ScheduleHeader } from "./schedule/ScheduleHeader";
import { ScheduleMobileAgenda } from "./schedule/ScheduleMobileAgenda";
import { ScheduleDesktopGrid } from "./schedule/ScheduleDesktopGrid";
import { OnlineCoursesPanel } from "./schedule/OnlineCoursesPanel";
import { SectionDetailsModal } from "./schedule/SectionDetailsModal";
import { useWeeklyScheduleDrafts } from "./schedule/useWeeklyScheduleDrafts";

/**
 * Normalizes legacy `${courseId}_${day}` keys ONLY when the trailing suffix is a valid day token,
 * preserving course codes with underscores such as `CS_101`.
 */
export function cleanCourseId(rawCourseId: string): string {
  const match = /^(.+)_([^_]+)$/.exec(rawCourseId);
  if (match && match[1] && match[2] && normalizeDayKey(match[2]) !== null) {
    return match[1];
  }
  return rawCourseId;
}

interface WeeklySchedulePageProps {
  plannedCourses: Record<string, string>;
  courses: Course[];
  weeklySchedule: Record<string, Record<string, ScheduleEntry>>;
  setWeeklySchedule: React.Dispatch<
    React.SetStateAction<Record<string, Record<string, ScheduleEntry>>>
  >;
  onShareSchedule?: () => void;
  syncTimeText?: string;
  syncLastUpdatedAt?: string | null;
  onOpenScheduleSolver?: () => void;
  completedCourses?: Set<string>;
}

export const WeeklySchedulePage: React.FC<WeeklySchedulePageProps> = ({
  plannedCourses,
  courses,
  weeklySchedule,
  setWeeklySchedule,
  onShareSchedule,
  syncTimeText = "لم يتم التحديث بعد",
  syncLastUpdatedAt = null,
  onOpenScheduleSolver,
}) => {
  const [selectedSemester, setSelectedSemester] = useState<string>(() => {
    try {
      const stored = sessionStorage.getItem("ptuk_selected_semester");
      if (stored && SEMESTERS.includes(stored)) return stored;
    } catch {}
    const storeSemester = useAcademicStore.getState().currentPlanningSemester;
    if (storeSemester && SEMESTERS.includes(storeSemester))
      return storeSemester;
    return (
      SEMESTERS.find((sem: string) =>
        Object.values(plannedCourses).includes(sem),
      ) ||
      SEMESTERS[0] ||
      ""
    );
  });

  useEffect(() => {
    try {
      sessionStorage.setItem("ptuk_selected_semester", selectedSemester);
    } catch {}
    useAcademicStore.getState().setCurrentPlanningSemester?.(selectedSemester);
  }, [selectedSemester]);

  const currentSchedule = useMemo(
    () => weeklySchedule[selectedSemester] || {},
    [weeklySchedule, selectedSemester],
  );

  const {
    drafts,
    activeDraftId,
    handleSelectDraft,
    handleCreateNewDraft,
    handleDuplicateDraft,
    handleDeleteDraft,
    handleRenameDraft,
  } = useWeeklyScheduleDrafts({
    selectedSemester,
    currentSchedule,
    weeklySchedule,
    setWeeklySchedule,
  });

  const [doctorScheduleName, setDoctorScheduleName] = useState<string | null>(
    null,
  );
  const [catalogCoursesMap, setCatalogCoursesMap] = useState<
    Record<string, CatalogCourse>
  >({});
  const [swapCourseTarget, setSwapCourseTarget] = useState<{
    courseId: string;
    courseName: string;
    currentSection: string;
  } | null>(null);
  const [mobileDayIdx, setMobileDayIdx] = useState<number>(() => {
    const dayMap: Record<number, number> = {
      0: 0,
      1: 1,
      2: 2,
      3: 3,
      4: 4,
      6: 5,
    };
    return dayMap[new Date().getDay()] ?? 0;
  });

  useEffect(() => {
    let cancelled = false;
    fetchCourses().then((catalogList) => {
      if (cancelled) return;
      const map: Record<string, CatalogCourse> = {};
      for (const c of catalogList) {
        if (c && c.id) map[c.id] = c;
      }
      setCatalogCoursesMap(map);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const [currentDayIdx, setCurrentDayIdx] = useState<number>(-1);
  const [currentMinutesFrom8, setCurrentMinutesFrom8] = useState<number>(-1);

  useEffect(() => {
    const updateCurrentTime = () => {
      const now = new Date();
      const dayMap: Record<number, number> = {
        0: 0,
        1: 1,
        2: 2,
        3: 3,
        4: 4,
        6: 5,
      };
      setCurrentDayIdx(dayMap[now.getDay()] ?? -1);
      const hours = now.getHours();
      setCurrentMinutesFrom8(
        hours >= 8 && hours <= 22 ? (hours - 8) * 60 + now.getMinutes() : -1,
      );
    };
    updateCurrentTime();
    const interval = setInterval(updateCurrentTime, 30000);
    return () => clearInterval(interval);
  }, []);

  const [selectedEntryDetails, setSelectedEntryDetails] = useState<{
    courseName: string;
    courseId: string;
    entry: ScheduleEntry;
  } | null>(null);

  const coursesById = useMemo(
    () => new Map(courses.map((c) => [c.id, c])),
    [courses],
  );

  const semesterPlannedCourses = useMemo(() => {
    return Object.entries(plannedCourses)
      .filter(([, semName]) => semName === selectedSemester)
      .map(([id]) => cleanCourseId(id));
  }, [plannedCourses, selectedSemester]);

  const courseColorIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    const combinedIds = Array.from(
      new Set([
        ...semesterPlannedCourses,
        ...Object.keys(currentSchedule).map((id) => cleanCourseId(id)),
      ]),
    );
    combinedIds.forEach((id, idx) => {
      map.set(id, SESSION_COLORS.length > 0 ? idx % SESSION_COLORS.length : 0);
    });
    return map;
  }, [semesterPlannedCourses, currentSchedule]);

  const scheduledList = useMemo(
    () => buildScheduledItems(currentSchedule, coursesById, cleanCourseId),
    [currentSchedule, coursesById],
  );

  const scheduleGaps = useMemo(
    () => computeScheduleGaps(scheduledList),
    [scheduledList],
  );

  const conflictCount = useMemo(
    () => scheduledList.filter((item) => item.isConflict).length,
    [scheduledList],
  );

  const unscheduledOrOnlineList = useMemo(
    () =>
      buildUnscheduledOrOnlineList(currentSchedule, coursesById, cleanCourseId),
    [currentSchedule, coursesById],
  );

  const gapStats = useMemo(
    () => computeGapStats(scheduledList),
    [scheduledList],
  );

  const handleOpenSolver = () => {
    triggerHaptic("selection");
    useUIStore.getState().setWeeklyScheduleModalOpen(true);
    onOpenScheduleSolver?.();
  };

  const handleApplySectionSwap = (section: CatalogSection) => {
    if (!swapCourseTarget) return;
    const targetId = cleanCourseId(swapCourseTarget.courseId);
    const newEntry = buildScheduleEntryFromSection(section);

    setWeeklySchedule((prev) => {
      const semSchedule = { ...(prev[selectedSemester] || {}) };
      for (const existingKey of Object.keys(semSchedule)) {
        if (cleanCourseId(existingKey) === targetId) {
          delete semSchedule[existingKey];
        }
      }
      semSchedule[targetId] = newEntry;
      const updated = { ...prev, [selectedSemester]: semSchedule };
      updateDraftSchedule(selectedSemester, activeDraftId, semSchedule);
      return updated;
    });

    triggerHaptic("success");
    setSwapCourseTarget(null);
  };

  const handleRemoveCourseFromSchedule = (courseId: string) => {
    const cleanId = cleanCourseId(courseId);
    setWeeklySchedule((prev) => {
      const next = { ...prev };
      if (next[selectedSemester]) {
        const sem = { ...next[selectedSemester] };
        for (const key of Object.keys(sem)) {
          if (cleanCourseId(key) === cleanId || key === courseId) {
            delete sem[key];
          }
        }
        next[selectedSemester] = sem;
      }
      return next;
    });
  };

  const [isExportingPng, setIsExportingPng] = useState(false);

  const handleExportPng = async () => {
    try {
      setIsExportingPng(true);
      await downloadScheduleImage(
        "weekly-schedule-grid-container",
        `جدول_${selectedSemester.replace(/\s+/g, "_")}.png`,
      );
    } catch (err) {
      console.error("Export PNG error:", err);
    } finally {
      setIsExportingPng(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="w-full min-h-[calc(100dvh-var(--topbar-h))] bg-[var(--bg)] flex flex-col text-[var(--text)]"
    >
      <div data-feature-tour="schedule-semester schedule-export-share schedule-drafts">
        <ScheduleHeader
          syncTimeText={syncTimeText}
          syncLastUpdatedAt={syncLastUpdatedAt}
          scheduledCount={scheduledList.length}
          gapStats={gapStats}
          selectedSemester={selectedSemester}
          onChangeSemester={setSelectedSemester}
          onOpenSolver={handleOpenSolver}
          isExportingPng={isExportingPng}
          onExportPng={handleExportPng}
          onExportICal={() =>
            exportScheduleToICal(currentSchedule, selectedSemester, coursesById)
          }
          onPrint={() => window.print()}
          onShareSchedule={onShareSchedule}
          drafts={drafts}
          activeDraftId={activeDraftId}
          onSelectDraft={handleSelectDraft}
          onCreateNewDraft={handleCreateNewDraft}
          onDuplicateDraft={handleDuplicateDraft}
          onDeleteDraft={handleDeleteDraft}
          onRenameDraft={handleRenameDraft}
        />
      </div>

      {conflictCount > 0 && (
        <div
          role="alert"
          className="mx-4 sm:mx-6 mt-4 p-3.5 rounded-[var(--r-surface)] bg-rose-500/10 border border-rose-500/20 text-rose-800 dark:text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-3">
            <AlertTriangle
              size={20}
              className="text-rose-700 dark:text-rose-400 shrink-0"
              aria-hidden="true"
            />
            <div>
              <span className="font-bold text-sm block">
                تنبيه: يوجد {conflictCount} تعارض زمني في جدولك الحالي!
              </span>
              <span className="text-[11.5px] text-rose-800 dark:text-rose-300">
                انقر على زر "تبديل" في بطاقة المساق لاختيار شعبة بديلة متوافقة
                خالية من التعارض.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleOpenSolver}
            className="shrink-0 flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-bold transition-all shadow-xs cursor-pointer text-xs"
          >
            <CalendarRange size={14} aria-hidden="true" />
            <span>حل التعارضات تلقائياً</span>
          </button>
        </div>
      )}

      <div data-feature-tour="schedule-view">
        <ScheduleMobileAgenda
          mobileDayIdx={mobileDayIdx}
          onChangeMobileDayIdx={setMobileDayIdx}
          scheduledList={scheduledList}
          courseColorIndexMap={courseColorIndexMap}
          onSelectEntry={setSelectedEntryDetails}
          onOpenSwapModal={setSwapCourseTarget}
        />
      </div>

      <div
        data-feature-tour="schedule-view schedule-course-actions"
        className="flex-1 min-h-0"
      >
        <ScheduleDesktopGrid
          scheduledList={scheduledList}
          scheduleGaps={scheduleGaps}
          courseColorIndexMap={courseColorIndexMap}
          currentDayIdx={currentDayIdx}
          currentMinutesFrom8={currentMinutesFrom8}
          onSelectEntry={setSelectedEntryDetails}
          onOpenSwapModal={setSwapCourseTarget}
          onOpenSolver={handleOpenSolver}
        />
      </div>

      <OnlineCoursesPanel
        items={unscheduledOrOnlineList}
        onSelectEntry={setSelectedEntryDetails}
      />

      <SectionDetailsModal
        details={selectedEntryDetails}
        onClose={() => setSelectedEntryDetails(null)}
        onOpenDoctorSchedule={setDoctorScheduleName}
        onOpenSolver={handleOpenSolver}
        onRemoveCourse={handleRemoveCourseFromSchedule}
        onOpenSwapModal={setSwapCourseTarget}
      />

      <DoctorScheduleModal
        isOpen={Boolean(doctorScheduleName)}
        onClose={() => setDoctorScheduleName(null)}
        doctorName={doctorScheduleName}
        catalogCourses={catalogCoursesMap}
        courses={courses}
        onSelectDoctorFilter={(docName) => {
          try {
            sessionStorage.setItem("ptuk_preferred_doctor", docName);
          } catch {}
          handleOpenSolver();
        }}
      />

      {swapCourseTarget && (
        <SectionSwapModal
          isOpen={Boolean(swapCourseTarget)}
          onClose={() => setSwapCourseTarget(null)}
          courseId={cleanCourseId(swapCourseTarget.courseId)}
          courseName={swapCourseTarget.courseName}
          currentSection={swapCourseTarget.currentSection}
          catalogCourse={
            catalogCoursesMap[cleanCourseId(swapCourseTarget.courseId)]
          }
          currentSchedule={currentSchedule}
          coursesById={coursesById}
          onSelectSection={handleApplySectionSwap}
        />
      )}
    </div>
  );
};

export default WeeklySchedulePage;
