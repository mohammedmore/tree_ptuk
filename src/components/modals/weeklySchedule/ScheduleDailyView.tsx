import React from "react";
import { Clock, MapPin, Coffee, X } from "lucide-react";
import type { SectionCapacityDetails } from "../../../core/seatTracker";
import { cn } from "../../../utils";
import { triggerHaptic } from "../../../utils/haptics";
import {
  DAY_KEYS,
  DAY_NAME_BY_KEY,
  formatScheduleTime,
  formatSectionCapacityDisplay,
  type CourseColorPalette,
} from "./types";

export interface DailyLectureItem {
  courseCode: string;
  courseName: string;
  section: string;
  instructor?: string;
  room?: string;
  start: number;
  end: number;
  palette: CourseColorPalette;
  capInfo: SectionCapacityDetails;
}

interface ScheduleDailyViewProps {
  activeDayKey: string;
  setSelectedDayKey: (dayKey: string) => void;
  daysWithLecturesCount: Record<string, number>;
  getLecturesForDay: (dayKey: string) => DailyLectureItem[];
  onToggleExcludedSection: (courseCode: string, section: string) => void;
}

export const ScheduleDailyView: React.FC<ScheduleDailyViewProps> = ({
  activeDayKey,
  setSelectedDayKey,
  daysWithLecturesCount,
  getLecturesForDay,
  onToggleExcludedSection,
}) => {
  const targetDayKeys =
    activeDayKey === "all"
      ? DAY_KEYS.filter((k) => (daysWithLecturesCount[k] ?? 0) > 0)
      : [activeDayKey];

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 custom-scrollbar">
        {DAY_KEYS.map((key) => {
          const dayName = DAY_NAME_BY_KEY.get(key) ?? key;
          const count = daysWithLecturesCount[key] ?? 0;
          const isSelected = activeDayKey === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setSelectedDayKey(key);
                triggerHaptic("selection");
              }}
              className={cn(
                "flex-1 min-w-[70px] py-2 px-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-0.5 shrink-0 shadow-2xs",
                isSelected
                  ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--text-on-accent)] font-bold shadow-xs"
                  : count > 0
                    ? "border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--sunken)] text-[var(--text)] font-semibold"
                    : "border-transparent bg-[var(--sunken)]/60 text-[var(--text-2)] opacity-75",
              )}
            >
              <span className="text-xs">{dayName}</span>
              <span
                className={cn(
                  "text-[10px] font-mono px-1.5 py-0.2 rounded-full",
                  isSelected
                    ? "bg-white/20 text-white font-bold"
                    : count > 0
                      ? "bg-[var(--accent-soft)] text-[var(--accent)] font-bold"
                      : "text-[var(--text-2)]",
                )}
              >
                {count > 0
                  ? `${count} ${count === 1 ? "مادة" : "مواد"}`
                  : "عطلة"}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            setSelectedDayKey("all");
            triggerHaptic("selection");
          }}
          className={cn(
            "py-2 px-3 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center shrink-0 text-xs font-bold shadow-2xs",
            activeDayKey === "all"
              ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--text-on-accent)] shadow-xs"
              : "border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--sunken)] text-[var(--text)]",
          )}
        >
          <span>كل الأيام</span>
          <span className="text-[10px] opacity-80 font-mono">أجندة</span>
        </button>
      </div>

      {targetDayKeys.length === 0 ? (
        <div className="py-12 px-4 rounded-[var(--r-surface)] border-2 border-dashed border-[var(--line)] bg-[var(--sunken)] text-center flex flex-col items-center justify-center gap-2">
          <Coffee size={32} className="text-[var(--accent)] opacity-70" />
          <h4 className="text-sm font-bold text-[var(--text)]">
            لا توجد محاضرات في هذا الجدول
          </h4>
          <p className="text-xs text-[var(--text-2)]">
            لم يتم العثور على أي شعب مطروحة لهذا اليوم.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {targetDayKeys.map((dayKey) => {
            const dayName = DAY_NAME_BY_KEY.get(dayKey) ?? dayKey;
            const lectures = getLecturesForDay(dayKey);
            const dayTotalGap = lectures.slice(1).reduce((sum, lec, idx) => {
              const prevLec = lectures[idx];
              if (!prevLec) return sum;
              return sum + Math.max(0, lec.start - prevLec.end);
            }, 0);

            return (
              <div
                key={dayKey}
                className="rounded-[var(--r-surface)] border border-[var(--line)] bg-[var(--surface)] p-3.5 shadow-xs space-y-3"
              >
                <div className="flex items-center justify-between border-b border-[var(--line)] pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent)]" />
                    <h3 className="text-sm font-black text-[var(--text)]">
                      {dayName}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-bold font-mono">
                    <span className="text-[var(--text-2)]">
                      {lectures.length > 0
                        ? `${lectures.length} ${lectures.length === 1 ? "محاضرة" : "محاضرات"}`
                        : "عطلة"}
                    </span>
                    {dayTotalGap > 0 && (
                      <span className="text-[var(--text)] font-bold px-1.5 py-0.5 rounded bg-[var(--sunken)] border border-[var(--line)] text-[10px]">
                        فراغ: {Math.round(dayTotalGap * 10) / 10}س
                      </span>
                    )}
                  </div>
                </div>

                {lectures.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[var(--text-2)] font-bold bg-[var(--sunken)] rounded-xl border border-dashed border-[var(--line)]">
                    يوم عطلة خالٍ من المحاضرات
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {lectures.map((lec, idx) => {
                      const nextLec = lectures[idx + 1];
                      const gap = nextLec ? nextLec.start - lec.end : 0;
                      const capDisplay = formatSectionCapacityDisplay(
                        lec.capInfo,
                        { withUnit: true },
                      );

                      return (
                        <React.Fragment
                          key={`${lec.courseCode}-${dayKey}-${idx}`}
                        >
                          <article
                            className={cn(
                              "rounded-xl border-2 p-3 text-xs transition-all flex flex-col gap-2.5 shadow-2xs",
                              lec.palette.bg,
                              lec.palette.border,
                              lec.palette.text,
                            )}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h4
                                    className={cn(
                                      "font-black text-sm leading-snug",
                                      lec.palette.text,
                                    )}
                                  >
                                    {lec.courseName}
                                  </h4>
                                  <span
                                    className={cn(
                                      "font-mono text-[10px] border px-1.5 py-0.5 rounded font-bold shrink-0",
                                      lec.palette.badge,
                                    )}
                                  >
                                    {lec.courseCode}
                                  </span>
                                </div>
                                <p className="text-[11px] text-[var(--text-2)] mt-0.5">
                                  د. {lec.instructor || "مدرس غير محدد"}
                                </p>
                              </div>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleExcludedSection(
                                    lec.courseCode,
                                    lec.section,
                                  );
                                  triggerHaptic("selection");
                                }}
                                title="استبعاد هذه الشعبة من الاحتمالات المقترحة"
                                aria-label={`استبعاد شعبة ${lec.section} لمادة ${lec.courseName}`}
                                className="p-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--text-2)] hover:text-[var(--danger)] hover:border-[var(--danger)]/30 transition-colors cursor-pointer shrink-0"
                              >
                                <X size={13} />
                              </button>
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--line)]/40 flex-wrap text-[11px]">
                              <div className="flex items-center gap-3 text-[var(--text)] font-bold">
                                <span
                                  className="flex items-center gap-1 font-mono"
                                  dir="ltr"
                                >
                                  <Clock
                                    size={12}
                                    className="text-[var(--accent)]"
                                  />
                                  {formatScheduleTime(lec.start)} –{" "}
                                  {formatScheduleTime(lec.end)}
                                </span>
                                <span className="flex items-center gap-1 text-[var(--text-2)]">
                                  <MapPin
                                    size={12}
                                    className="text-[var(--text-2)]"
                                  />
                                  {lec.room || "قاعة غير محددة"}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="px-2 py-0.5 rounded-md bg-[var(--surface)] border border-[var(--line)] font-bold text-[10px] text-[var(--text)]">
                                  شعبة {lec.section}
                                </span>
                                <span
                                  className={cn(
                                    "px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border",
                                    lec.capInfo.isFull
                                      ? "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30"
                                      : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
                                  )}
                                  title={capDisplay.title}
                                >
                                  {capDisplay.text}
                                </span>
                              </div>
                            </div>
                          </article>

                          {nextLec && gap > 0 && (
                            <div className="flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-[var(--sunken)] border border-dashed border-[var(--line)] text-[10px] font-bold text-[var(--text-2)]">
                              <Clock
                                size={11}
                                className="text-[var(--accent)]"
                              />
                              <span>
                                استراحة{" "}
                                {gap === 1
                                  ? "ساعة واحدة"
                                  : gap === 1.5
                                    ? "ساعة ونصف"
                                    : gap === 2
                                      ? "ساعتان"
                                      : `${Math.round(gap * 10) / 10} ساعات`}{" "}
                                (من {formatScheduleTime(lec.end)} إلى{" "}
                                {formatScheduleTime(nextLec.start)})
                              </span>
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
