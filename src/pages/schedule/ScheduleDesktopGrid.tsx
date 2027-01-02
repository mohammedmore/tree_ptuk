import React, { useMemo } from "react";
import {
  AlertTriangle,
  LayoutGrid,
  Calendar,
  Coffee,
  ArrowLeftRight,
} from "lucide-react";
import type { ScheduleEntry } from "../../data";
import {
  DAYS,
  SESSION_COLORS,
  type ScheduledLectureItem,
  type ScheduleGapItem,
} from "./scheduleUtils";
import { cn } from "../../utils";
import { triggerHaptic } from "../../utils/haptics";

interface ScheduleDesktopGridProps {
  scheduledList: ScheduledLectureItem[];
  scheduleGaps: ScheduleGapItem[];
  courseColorIndexMap: Map<string, number>;
  currentDayIdx: number;
  currentMinutesFrom8: number;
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
  onOpenSolver: () => void;
}

export const ScheduleDesktopGrid: React.FC<ScheduleDesktopGridProps> = ({
  scheduledList,
  scheduleGaps,
  courseColorIndexMap,
  currentDayIdx,
  currentMinutesFrom8,
  onSelectEntry,
  onOpenSwapModal,
  onOpenSolver,
}) => {
  const hours = useMemo(() => {
    const maxEndHour = Math.min(
      22,
      Math.max(
        18,
        ...scheduledList.map((item) =>
          Math.ceil(8 + item.startRow + item.durationRows),
        ),
      ),
    );
    const list: number[] = [];
    for (let h = 8; h < maxEndHour; h++) {
      list.push(h);
    }
    return list;
  }, [scheduledList]);

  return (
    <div className="hidden md:flex flex-col flex-1 p-4 sm:p-5 overflow-x-auto">
      <div
        id="weekly-schedule-grid-container"
        className="min-w-[750px] border border-[var(--line)] bg-[var(--surface)] rounded-2xl overflow-hidden shadow-[var(--shadow-card)]"
      >
        {/* Header Row */}
        <div className="grid grid-cols-7 border-b border-[var(--line)] bg-[var(--sunken)]/80">
          <div className="py-2.5 px-3 text-center text-[11.5px] text-[var(--text-3)] border-l border-[var(--line)] font-semibold">
            الوقت
          </div>
          {DAYS.map((day, idx) => (
            <div
              key={day}
              className={cn(
                "py-2.5 px-3 text-center text-[13px] font-bold border-l last:border-l-0 border-[var(--line)]",
                idx === currentDayIdx
                  ? "text-[var(--accent)] bg-[var(--accent-soft)]/50"
                  : "text-[var(--text-2)]",
              )}
            >
              {day}
            </div>
          ))}
        </div>

        {/* Time Rows + Lecture Cards */}
        <div className="relative">
          {hours.map((hour) => (
            <div
              key={hour}
              className="grid grid-cols-7 h-20 border-b last:border-b-0 border-[var(--line)]/70"
            >
              <div
                dir="ltr"
                className="py-1.5 px-2 text-center text-[11.5px] text-[var(--text-3)] tabular-nums border-l border-[var(--line)] bg-[var(--sunken)]/40 flex items-start justify-center font-mono"
              >
                {String(hour).padStart(2, "0")}:00
              </div>

              {DAYS.map((_, dayIdx) => (
                <div
                  key={dayIdx}
                  className={cn(
                    "border-l last:border-l-0 border-[var(--line)]/70 relative",
                    dayIdx === currentDayIdx && "bg-[var(--accent-soft)]/10",
                  )}
                />
              ))}
            </div>
          ))}

          {scheduledList.map((item) => {
            const colIdx = item.dayIndex;
            const topPx = item.startRow * 80;
            const heightPx = item.durationRows * 80;
            const colorIdx = courseColorIndexMap.get(item.courseId) ?? 0;
            const palette = SESSION_COLORS[colorIdx] ?? SESSION_COLORS[0]!;

            const isConflict = item.isConflict;
            const isLive =
              currentDayIdx === item.dayIndex &&
              currentMinutesFrom8 >= item.startRow * 60 &&
              currentMinutesFrom8 <= (item.startRow + item.durationRows) * 60;

            return (
              <div
                key={item.key}
                data-course-id={item.courseId}
                data-section={item.entry.section}
                style={{
                  position: "absolute",
                  top: `${topPx + 3}px`,
                  height: `${heightPx - 6}px`,
                  right: `calc((100% / 7) * ${colIdx + 1} + 2px)`,
                  width: `calc(100% / 7 - 5px)`,
                }}
                className={cn(
                  "rounded-lg overflow-hidden transition-colors duration-150",
                  isConflict
                    ? "border border-dashed border-[var(--warn)] bg-[var(--warn-soft)]"
                    : isLive
                      ? cn(
                          "border-2 border-[var(--accent)] ring-2 ring-[var(--accent)]/25",
                          palette.bg,
                          "shadow-[var(--shadow-pop)]",
                        )
                      : cn(
                          "border border-[var(--line)]",
                          palette.bg,
                          "hover:border-[var(--line-control)] shadow-[var(--shadow-card)]",
                        ),
                )}
              >
                {!isConflict && (
                  <div
                    className={cn(
                      "absolute right-0 top-0 bottom-0 w-[3.5px] pointer-events-none",
                      isLive ? "bg-[var(--accent)]" : palette.bar,
                    )}
                  />
                )}

                <button
                  type="button"
                  aria-label={`${item.courseName} شعبة ${item.entry.section || ""}`}
                  onClick={() =>
                    onSelectEntry({
                      courseName: item.courseName,
                      courseId: item.courseId,
                      entry: item.entry,
                    })
                  }
                  title={`${item.courseName} (${item.courseId}) - شعبة ${item.entry.section || "—"}${isLive ? " (المحاضرة جارية الآن)" : ""}`}
                  className="w-full h-full p-1.5 pr-2.5 text-right flex flex-col justify-between overflow-hidden leading-tight cursor-pointer"
                >
                  <div className="space-y-0.5 w-full">
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1 overflow-hidden">
                        {isConflict && (
                          <AlertTriangle
                            size={12}
                            aria-hidden="true"
                            className="text-[var(--warn)] shrink-0"
                          />
                        )}
                        <span className="text-[12px] font-bold text-[var(--text)] line-clamp-1">
                          {item.courseName}
                        </span>
                      </div>
                      {isLive && (
                        <span className="shrink-0 text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-700 text-white">
                          جارية الآن
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-1 text-[10.5px] text-[var(--text-2)] tabular-nums flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono bg-[var(--surface)] px-1 py-0.2 rounded text-[10px] border border-[var(--line-control)] text-[var(--text-2)] font-semibold">
                          {item.courseId}
                        </span>
                        <span className="font-medium text-[var(--text)]">
                          {item.entry.section
                            ? `شعبة ${item.entry.section}`
                            : "—"}
                        </span>
                      </div>
                    </div>

                    <div className="text-[10.5px] text-[var(--text-2)] truncate">
                      <span>د. {item.entry.instructor || "غير محدد"}</span>
                    </div>
                  </div>

                  <div className="w-full border-t border-[var(--line)]/50 pt-1 mt-0.5 flex items-center justify-between text-[10px] text-[var(--text-2)] tabular-nums">
                    <span
                      className="truncate max-w-[55%] font-medium text-[var(--text-2)]"
                      title={
                        item.entry.room ||
                        item.entry.location ||
                        "قاعة غير محددة"
                      }
                    >
                      {item.entry.room ||
                        item.entry.location ||
                        "قاعة غير محددة"}
                    </span>
                    <span dir="ltr" className="font-mono shrink-0">
                      {item.startTime} - {item.endTime}
                    </span>
                  </div>
                </button>

                {isConflict && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("selection");
                      onOpenSwapModal({
                        courseId: item.courseId,
                        courseName: item.courseName,
                        currentSection: String(item.entry.section || ""),
                      });
                    }}
                    className="absolute top-1.5 left-1.5 z-10 flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-700 hover:bg-rose-800 text-white text-[9.5px] font-bold transition-all cursor-pointer shadow-2xs"
                    title="استبدال الشعبة الحالية بشعبة أخرى غير متعارضة"
                  >
                    <ArrowLeftRight size={10} aria-hidden="true" />
                    <span>تبديل</span>
                  </button>
                )}
              </div>
            );
          })}

          {scheduleGaps.map((gap) => {
            const colIdx = gap.dayIndex;
            const topPx = gap.startRow * 80;
            const heightPx = gap.durationRows * 80;
            const hCount = Math.floor(gap.minutes / 60);
            const mins = gap.minutes % 60;
            const timeLabel =
              hCount > 0 && mins > 0
                ? `${hCount} س و ${mins} د`
                : hCount > 0
                  ? `${hCount} ${hCount === 1 ? "ساعة" : hCount === 2 ? "ساعتان" : "ساعات"}`
                  : `${mins} دقيقة`;

            return (
              <div
                key={gap.key}
                style={{
                  position: "absolute",
                  top: `${topPx + 4}px`,
                  height: `${heightPx - 8}px`,
                  right: `calc((100% / 7) * ${colIdx + 1})`,
                  width: `calc(100% / 7 - 4px)`,
                }}
                className="flex flex-col items-center justify-center p-1 rounded-[var(--r-control)] border border-dashed border-[var(--line-control)]/60 bg-[var(--sunken)]/30 text-[var(--text-2)] select-none transition-colors hover:border-[var(--line-control)] pointer-events-auto text-center"
                title={`فترة فراغ: ${timeLabel} بين ${gap.prevCourseName} و ${gap.nextCourseName}`}
              >
                <div className="flex items-center gap-1 text-[10.5px] font-medium text-[var(--text-2)]">
                  <Coffee
                    size={12}
                    aria-hidden="true"
                    className="text-amber-700 dark:text-amber-400 shrink-0"
                  />
                  <span className="font-semibold">فراغ: {timeLabel}</span>
                </div>
                <span className="text-[9px] text-[var(--text-2)] truncate max-w-[90%]">
                  بين {gap.prevCourseName.split(" ")[0]} و{" "}
                  {gap.nextCourseName.split(" ")[0]}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {scheduledList.length === 0 && (
        <div className="py-12 px-4 text-center max-w-lg mx-auto space-y-3">
          <div className="w-12 h-12 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center mx-auto">
            <Calendar size={24} aria-hidden="true" />
          </div>
          <h3 className="text-[16px] font-semibold text-[var(--text)]">
            لا توجد شعب مجدولة لهذا الفصل بعد
          </h3>
          <p className="text-[13px] text-[var(--text-2)] leading-relaxed">
            لم تقم بإضافة أي شعب دراسية بعد. يمكنك استخدام ميزة "إنشاء جدول"
            لتوليد أفضل الجداول الخالية من التعارضات بضغطة زر واحدة.
          </p>
          <button
            type="button"
            onClick={onOpenSolver}
            className="mt-2 inline-flex items-center gap-2 px-4 py-2 bg-[var(--accent)] text-[var(--text-on-accent)] rounded-[var(--r-control)] text-[13px] font-medium hover:opacity-90 transition-opacity cursor-pointer shadow-xs"
          >
            <LayoutGrid size={15} aria-hidden="true" />
            <span>إنشاء جدول</span>
          </button>
        </div>
      )}
    </div>
  );
};
