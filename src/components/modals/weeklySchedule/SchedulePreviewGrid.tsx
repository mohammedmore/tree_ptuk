import React, { useMemo } from "react";
import { X } from "lucide-react";
import {
  normalizeDayKey,
  type GeneratedScheduleCourse,
} from "../../../services/scheduleSolver";
import { getSectionCapacityDetails } from "../../../core/seatTracker";
import { cn } from "../../../utils";
import { triggerHaptic } from "../../../utils/haptics";
import {
  BASE_GRID_END_HOUR,
  BASE_GRID_START_HOUR,
  DAYS,
  DAY_KEYS,
  DAY_NAME_BY_KEY,
  formatScheduleTime,
  formatSectionCapacityDisplay,
  getCoursePalette,
  toDecimalHour,
} from "./types";
import { ScheduleDailyView, type DailyLectureItem } from "./ScheduleDailyView";

interface SchedulePreviewGridProps {
  activeSchedule: GeneratedScheduleCourse[];
  selectedCourseCodes: string[];
  scheduleViewMode: "daily" | "weekly";
  selectedDayKey: string;
  setSelectedDayKey: (dayKey: string) => void;
  onToggleExcludedSection: (courseCode: string, section: string) => void;
}

export const SchedulePreviewGrid: React.FC<SchedulePreviewGridProps> = ({
  activeSchedule,
  selectedCourseCodes,
  scheduleViewMode,
  selectedDayKey,
  setSelectedDayKey,
  onToggleExcludedSection,
}) => {
  const daysWithLecturesCount = useMemo(() => {
    const map: Record<string, number> = {};
    DAY_KEYS.forEach((key) => {
      let count = 0;
      activeSchedule.forEach((item) => {
        if (
          item.section.blocks.some((b) =>
            b.days.some((d) => (normalizeDayKey(d) ?? d) === key),
          )
        ) {
          count++;
        }
      });
      map[key] = count;
    });
    return map;
  }, [activeSchedule]);

  const activeDayKey = useMemo(() => {
    if (selectedDayKey === "all") return "all";
    if (
      daysWithLecturesCount[selectedDayKey] &&
      daysWithLecturesCount[selectedDayKey] > 0
    ) {
      return selectedDayKey;
    }
    const firstWithLectures = DAY_KEYS.find(
      (key) => (daysWithLecturesCount[key] ?? 0) > 0,
    );
    return firstWithLectures ?? selectedDayKey;
  }, [selectedDayKey, daysWithLecturesCount]);

  // Dynamic end hour: minimum 18:00 (1080 min), extending dynamically for evening sessions
  const { gridEndHour, gridHours } = useMemo(() => {
    let maxEnd = BASE_GRID_END_HOUR;
    for (const item of activeSchedule) {
      for (const b of item.section.blocks ?? []) {
        const endHour = toDecimalHour(b.end);
        if (endHour > maxEnd) {
          maxEnd = Math.min(23, Math.ceil(endHour));
        }
      }
    }
    const span = maxEnd - BASE_GRID_START_HOUR + 1;
    return {
      gridEndHour: maxEnd,
      gridHours: Array.from(
        { length: span },
        (_, i) => i + BASE_GRID_START_HOUR,
      ),
    };
  }, [activeSchedule]);

  const totalGridHours = Math.max(1, gridEndHour - BASE_GRID_START_HOUR + 1);

  const getLecturesForDay = (dayKey: string): DailyLectureItem[] => {
    return activeSchedule
      .flatMap((item) => {
        const courseIdx = selectedCourseCodes.indexOf(item.courseCode);
        const palette = getCoursePalette(item.courseCode, courseIdx);
        const capInfo = getSectionCapacityDetails(
          item.section,
          item.courseCode,
        );

        return item.section.blocks
          .filter((block) =>
            block.days.some((d) => (normalizeDayKey(d) ?? d) === dayKey),
          )
          .map((block) => ({
            courseCode: item.courseCode,
            courseName: item.courseName,
            section: item.section.sec,
            instructor: item.section.instructor,
            room: item.section.room,
            start: toDecimalHour(block.start),
            end: toDecimalHour(block.end),
            palette,
            capInfo,
          }));
      })
      .sort((a, b) => a.start - b.start);
  };

  if (scheduleViewMode === "daily") {
    return (
      <ScheduleDailyView
        activeDayKey={activeDayKey}
        setSelectedDayKey={setSelectedDayKey}
        daysWithLecturesCount={daysWithLecturesCount}
        getLecturesForDay={getLecturesForDay}
        onToggleExcludedSection={onToggleExcludedSection}
      />
    );
  }

  return (
    <section
      aria-label="الشبكة الأسبوعية"
      className="shrink-0 overflow-hidden bg-[var(--surface)] rounded-xl border border-[var(--line)] shadow-xs"
    >
      <div className="overflow-auto custom-scrollbar">
        <div className="min-w-[850px]">
          <div className="grid grid-cols-[3.5rem_repeat(6,minmax(0,1fr))] border-b border-[var(--line)] bg-[var(--sunken)]">
            <div
              aria-hidden="true"
              className="sticky right-0 z-10 bg-[var(--sunken)] border-l border-[var(--line)]"
            />
            {DAYS.map((day) => (
              <div
                key={day}
                className="border-r border-[var(--line)] px-1 py-2.5 text-center text-xs font-semibold text-[var(--text)]"
              >
                {day}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-[3.5rem_repeat(6,minmax(0,1fr))]">
            <div className="sticky right-0 z-10 bg-[var(--sunken)] border-l border-[var(--line)]">
              {gridHours.map((hour) => (
                <div
                  key={hour}
                  className="h-14 border-b border-[var(--line)] px-1 pt-1 text-center text-[10px] font-mono text-[var(--text-2)]"
                >
                  {hour >= 12
                    ? `${hour === 12 ? 12 : hour - 12}:00 م`
                    : `${hour}:00 ص`}
                </div>
              ))}
            </div>
            {DAY_KEYS.map((dayKey) => (
              <div
                key={dayKey}
                className="relative border-r border-[var(--line)]"
              >
                {gridHours.map((hour) => (
                  <div
                    key={hour}
                    className="h-14 border-b border-[var(--line)]/50"
                  />
                ))}
                {activeSchedule.flatMap((item) => {
                  const courseIdx = selectedCourseCodes.indexOf(
                    item.courseCode,
                  );
                  const palette = getCoursePalette(item.courseCode, courseIdx);
                  return item.section.blocks
                    .filter((block) => {
                      const bStart = toDecimalHour(block.start);
                      const bEnd = toDecimalHour(block.end);
                      return (
                        block.days.some(
                          (d) => (normalizeDayKey(d) ?? d) === dayKey,
                        ) &&
                        bEnd > BASE_GRID_START_HOUR &&
                        bStart < gridEndHour + 1
                      );
                    })
                    .map((block, blockIndex) => {
                      const start = Math.max(
                        toDecimalHour(block.start),
                        BASE_GRID_START_HOUR,
                      );
                      const end = Math.min(
                        toDecimalHour(block.end),
                        gridEndHour + 1,
                      );
                      if (end <= start) return null;
                      const top = `${((start - BASE_GRID_START_HOUR) / totalGridHours) * 100}%`;
                      const height = `${((end - start) / totalGridHours) * 100}%`;
                      const capInfo = getSectionCapacityDetails(
                        item.section,
                        item.courseCode,
                      );
                      const capDisplay = formatSectionCapacityDisplay(capInfo, {
                        compact: true,
                      });

                      return (
                        <article
                          key={`${item.courseCode}-${dayKey}-${blockIndex}`}
                          style={{ top, height }}
                          className={cn(
                            "absolute inset-x-1 z-[1] overflow-hidden rounded-lg border-2 p-1.5 text-[9px] shadow-xs hover:shadow-md transition-all flex flex-col justify-between",
                            palette.border,
                            palette.bg,
                            palette.text,
                          )}
                          aria-label={`${item.courseName}، رمز ${item.courseCode}، شعبة ${item.section.sec}، ${DAY_NAME_BY_KEY.get(dayKey)}، ${formatScheduleTime(block.start)} إلى ${formatScheduleTime(block.end)}، ${item.section.room ?? "قاعة غير محددة"}، ${item.section.instructor ?? "مدرس غير محدد"}`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1 leading-tight">
                              <h4
                                className={cn(
                                  "font-bold truncate text-[10px]",
                                  palette.text,
                                )}
                              >
                                {item.courseName}
                              </h4>
                              <span
                                className={cn(
                                  "font-mono text-[8px] border px-1 rounded shrink-0 font-bold",
                                  palette.badge,
                                )}
                              >
                                {item.courseCode}
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-1 text-[9px] text-[var(--text)] font-semibold mt-0.5">
                              <div className="flex items-center gap-1 min-w-0">
                                <span className="shrink-0">
                                  شعبة {item.section.sec}
                                </span>
                                <span
                                  className={cn(
                                    "px-1 py-0.2 rounded text-[7.5px] font-mono font-bold shrink-0 border",
                                    capInfo.isFull
                                      ? "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30"
                                      : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
                                  )}
                                  title={capDisplay.title}
                                >
                                  {capDisplay.text}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleExcludedSection(
                                    item.courseCode,
                                    item.section.sec,
                                  );
                                  triggerHaptic();
                                }}
                                title="استبعاد هذه الشعبة من كل الاحتمالات المقترحة"
                                aria-label={`استبعاد شعبة ${item.section.sec}`}
                                className="p-0.5 rounded transition-all cursor-pointer text-[var(--text-2)] hover:text-[var(--danger)]"
                              >
                                <X size={10} />
                              </button>
                            </div>

                            <p className="truncate text-[var(--text-2)] mt-0.5 text-[9px]">
                              د. {item.section.instructor ?? "غير محدد"}
                            </p>
                          </div>

                          <div className="border-t border-[var(--line)] pt-0.5 flex items-center justify-between text-[8.5px] font-mono text-[var(--text-2)]">
                            <span className="truncate max-w-[55%]">
                              {item.section.room ?? "غير محددة"}
                            </span>
                            <span dir="ltr">
                              {formatScheduleTime(block.start)}–
                              {formatScheduleTime(block.end)}
                            </span>
                          </div>
                        </article>
                      );
                    });
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
