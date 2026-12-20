import React from "react";
import { Calendar, ArrowLeftRight } from "lucide-react";
import type { ScheduleEntry } from "../../data";
import {
  DAYS,
  SESSION_COLORS,
  type ScheduledLectureItem,
} from "./scheduleUtils";
import { cn } from "../../utils";
import { triggerHaptic } from "../../utils/haptics";

interface ScheduleMobileAgendaProps {
  mobileDayIdx: number;
  onChangeMobileDayIdx: (idx: number) => void;
  scheduledList: ScheduledLectureItem[];
  courseColorIndexMap: Map<string, number>;
  onSelectEntry: (details: {
    courseName: string;
    courseId: string;
    entry: ScheduleEntry;
  }) => void;
  onOpenSwapModal: (target: {
    courseId: string;
    courseName: string;
    currentSection: string;
  }) => void;
}

export const ScheduleMobileAgenda: React.FC<ScheduleMobileAgendaProps> = ({
  mobileDayIdx,
  onChangeMobileDayIdx,
  scheduledList,
  courseColorIndexMap,
  onSelectEntry,
  onOpenSwapModal,
}) => {
  const dayLectures = scheduledList
    .filter((item) => item.dayIndex === mobileDayIdx)
    .sort((a, b) => a.startRow - b.startRow);

  return (
    <div className="block md:hidden p-4 space-y-4">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {DAYS.map((dayName, idx) => {
          const dayLectureCount = scheduledList.filter(
            (item) => item.dayIndex === idx,
          ).length;
          const isSelected = mobileDayIdx === idx;
          return (
            <button
              key={dayName}
              type="button"
              aria-pressed={isSelected}
              onClick={() => {
                triggerHaptic("selection");
                onChangeMobileDayIdx(idx);
              }}
              className={cn(
                "flex-1 min-w-[58px] py-2 px-1 rounded-xl text-center font-medium transition-all cursor-pointer border text-xs flex flex-col items-center gap-0.5 active:scale-95 select-none",
                isSelected
                  ? "bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)] shadow-xs"
                  : "bg-[var(--surface)] text-[var(--text-2)] border-[var(--line)] hover:bg-[var(--sunken)]",
              )}
            >
              <span>{dayName}</span>
              <span
                className={cn(
                  "text-[10px]",
                  isSelected
                    ? "text-[var(--text-on-accent)]"
                    : "text-[var(--text-2)]",
                )}
              >
                {dayLectureCount > 0 ? `${dayLectureCount} مواد` : "عطلة"}
              </span>
            </button>
          );
        })}
      </div>

      {dayLectures.length === 0 ? (
        <div className="py-12 px-4 rounded-[var(--r-surface)] bg-[var(--surface)] border border-[var(--line)] text-center space-y-2">
          <Calendar
            size={28}
            aria-hidden="true"
            className="mx-auto text-[var(--text-2)]"
          />
          <h3 className="text-sm font-semibold text-[var(--text)]">
            يوم دراسي خالٍ من المحاضرات
          </h3>
          <p className="text-xs text-[var(--text-2)] max-w-xs mx-auto">
            لا توجد محاضرات مجدولة ليوم {DAYS[mobileDayIdx]} في هذه المسودة.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {dayLectures.map((item) => {
            const colorIdx = courseColorIndexMap.get(item.courseId) ?? 0;
            const palette = SESSION_COLORS[colorIdx] ?? SESSION_COLORS[0]!;
            const secLabel =
              item.entry.section || (item.entry as any).sec || "";

            return (
              <div
                key={item.key}
                data-course-id={item.courseId}
                data-section={secLabel}
                className={cn(
                  "p-3.5 rounded-[var(--r-surface)] border transition-all flex items-start justify-between gap-2 shadow-2xs",
                  palette.bg,
                  item.isConflict
                    ? "border-rose-500 ring-2 ring-rose-500/30"
                    : "border-[var(--line)]",
                )}
              >
                <button
                  type="button"
                  aria-label={`${item.courseName} شعبة ${secLabel}`}
                  onClick={() =>
                    onSelectEntry({
                      courseId: item.courseId,
                      courseName: item.courseName,
                      entry: item.entry,
                    })
                  }
                  className="flex-1 min-w-0 text-right space-y-1 cursor-pointer"
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-xs text-[var(--text)] truncate">
                      {item.courseName}
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--line)] text-[var(--text-2)]">
                      شعبة {secLabel || "—"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-[var(--text-2)]">
                    <span className="font-mono" dir="ltr">
                      {item.startTime
                        ? `${item.startTime} - ${item.endTime}`
                        : (item.entry as any).time}
                    </span>
                    {item.entry.room && <span>• قاعة {item.entry.room}</span>}
                  </div>
                  {item.entry.instructor && (
                    <div className="text-[11px] text-[var(--text-2)] truncate">
                      المدرس: {item.entry.instructor}
                    </div>
                  )}
                </button>

                {item.isConflict && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("selection");
                      onOpenSwapModal({
                        courseId: item.courseId,
                        courseName: item.courseName,
                        currentSection: String(secLabel),
                      });
                    }}
                    className="shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-[10.5px] font-bold cursor-pointer"
                  >
                    <ArrowLeftRight size={10} aria-hidden="true" />
                    <span>تبديل</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
