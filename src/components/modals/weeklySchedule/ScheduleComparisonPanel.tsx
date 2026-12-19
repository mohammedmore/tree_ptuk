import React from "react";
import { Check, Columns } from "lucide-react";
import {
  normalizeDayKey,
  type GeneratedScheduleCourse,
} from "../../../services/scheduleSolver";
import { cn } from "../../../utils";
import {
  BASE_GRID_END_HOUR,
  BASE_GRID_START_HOUR,
  DAYS,
  DAY_KEYS,
  formatScheduleTime,
  getCoursePalette,
  toDecimalHour,
} from "./types";

interface ScheduleComparisonPanelProps {
  generatedSchedules: GeneratedScheduleCourse[][];
  compareScheduleIndexA: number;
  setCompareScheduleIndexA: React.Dispatch<React.SetStateAction<number>>;
  compareScheduleIndexB: number;
  setCompareScheduleIndexB: React.Dispatch<React.SetStateAction<number>>;
  activeScheduleIndex: number;
  selectedCourseCodes: string[];
  setIsComparing: (open: boolean) => void;
  onAdoptSchedule: (schedule: GeneratedScheduleCourse[]) => void;
}

const MiniScheduleGrid: React.FC<{
  schedule: GeneratedScheduleCourse[] | undefined;
  selectedCourseCodes: string[];
}> = ({ schedule, selectedCourseCodes }) => {
  if (!schedule || schedule.length === 0) {
    return (
      <div className="h-44 rounded-xl border border-dashed border-[var(--line-control)] bg-[var(--sunken)] flex items-center justify-center text-xs text-[var(--text-2)] font-bold">
        لا توجد بيانات لهذا الجدول
      </div>
    );
  }

  let maxEnd = BASE_GRID_END_HOUR;
  for (const item of schedule) {
    for (const b of item.section.blocks ?? []) {
      const h = toDecimalHour(b.end);
      if (h > maxEnd) maxEnd = Math.min(23, Math.ceil(h));
    }
  }
  const gridSpan = maxEnd - BASE_GRID_START_HOUR;

  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] overflow-hidden shadow-2xs">
      <div className="grid grid-cols-6 border-b border-[var(--line)] bg-[var(--sunken)] text-center text-[10px] font-bold text-[var(--text-2)] py-1">
        {DAYS.map((day) => (
          <div key={day} className="truncate px-0.5">
            {day}
          </div>
        ))}
      </div>

      <div className="relative h-48 bg-[var(--surface)]">
        <div className="absolute inset-0 grid grid-rows-10 pointer-events-none">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="border-b border-[var(--line)]/25" />
          ))}
        </div>

        <div className="absolute inset-0 grid grid-cols-6 divide-x divide-x-reverse divide-[var(--line)]/30">
          {DAY_KEYS.map((dayKey) => (
            <div key={dayKey} className="relative h-full">
              {schedule.flatMap((item) => {
                const courseIdx = selectedCourseCodes.indexOf(item.courseCode);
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
                      bStart < maxEnd
                    );
                  })
                  .map((block, idx) => {
                    const start = Math.max(
                      toDecimalHour(block.start),
                      BASE_GRID_START_HOUR,
                    );
                    const end = Math.min(toDecimalHour(block.end), maxEnd);
                    if (end <= start) return null;
                    const top = `${((start - BASE_GRID_START_HOUR) / gridSpan) * 100}%`;
                    const height = `${((end - start) / gridSpan) * 100}%`;

                    return (
                      <div
                        key={`${item.courseCode}-${dayKey}-${idx}`}
                        style={{ top, height }}
                        className={cn(
                          "absolute inset-x-0.5 rounded border overflow-hidden p-0.5 text-center flex flex-col justify-center transition-all cursor-default shadow-2xs",
                          palette.bg,
                          palette.border,
                          palette.text,
                        )}
                        title={`${item.courseName} (شعبة ${item.section.sec}) - ${formatScheduleTime(block.start)} إلى ${formatScheduleTime(block.end)}`}
                      >
                        <span className="font-bold text-[8.5px] leading-tight truncate block">
                          {item.courseName}
                        </span>
                        <span className="text-[7.5px] opacity-80 font-mono truncate block">
                          ش.{item.section.sec}
                        </span>
                      </div>
                    );
                  });
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const ScheduleComparisonPanel: React.FC<
  ScheduleComparisonPanelProps
> = ({
  generatedSchedules,
  compareScheduleIndexA,
  setCompareScheduleIndexA,
  compareScheduleIndexB,
  setCompareScheduleIndexB,
  activeScheduleIndex,
  selectedCourseCodes,
  setIsComparing,
  onAdoptSchedule,
}) => {
  return (
    <section
      aria-label="مقارنة الجداول جنباً إلى جنب"
      className="mt-3 rounded-[var(--r-surface)] border border-[var(--line)] bg-[var(--sunken)] p-3.5 space-y-3.5 animate-in fade-in duration-200"
    >
      <div className="flex items-center justify-between border-b border-[var(--line)] pb-2">
        <div className="flex items-center gap-2">
          <Columns size={18} className="text-[var(--accent)]" />
          <h3 className="font-bold text-sm text-[var(--text)]">
            مقارنة جدولين جنباً إلى جنب (جدول أسبوعي مصغر)
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setIsComparing(false)}
          className="text-xs font-bold text-[var(--accent)] hover:underline cursor-pointer"
        >
          إغلاق المقارنة ✕
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {[
          {
            label: "الجدول الأول (أ):",
            btnLabel: "اعتماد جدول (أ) كجدول أسبوعي",
            idx: compareScheduleIndexA,
            setIdx: setCompareScheduleIndexA,
          },
          {
            label: "الجدول الثاني (ب):",
            btnLabel: "اعتماد جدول (ب) كجدول أسبوعي",
            idx: compareScheduleIndexB,
            setIdx: setCompareScheduleIndexB,
          },
        ].map((slot) => (
          <div
            key={slot.label}
            className="bg-[var(--surface)] border border-[var(--line)] rounded-xl p-3 space-y-2.5 shadow-2xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-2">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-xs text-[var(--accent)]">
                  {slot.label}
                </span>
                <div className="flex items-center gap-1 bg-[var(--sunken)] border border-[var(--line-control)] rounded-lg p-0.5">
                  <button
                    type="button"
                    disabled={slot.idx <= 0}
                    onClick={() => slot.setIdx((i) => Math.max(0, i - 1))}
                    className="w-6 h-6 rounded flex items-center justify-center text-xs font-bold hover:bg-[var(--surface)] disabled:opacity-30 cursor-pointer"
                    title="الاحتمال السابق"
                  >
                    -
                  </button>
                  <div className="flex items-center px-1">
                    <input
                      type="number"
                      min={1}
                      max={generatedSchedules.length}
                      value={slot.idx + 1}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        if (
                          !isNaN(val) &&
                          val >= 1 &&
                          val <= generatedSchedules.length
                        ) {
                          slot.setIdx(val - 1);
                        }
                      }}
                      aria-label={`رقم الاحتمال ${slot.label}`}
                      className="w-12 text-center font-mono font-bold text-xs bg-[var(--surface)] border border-[var(--line-control)] rounded px-1 py-0.5 text-[var(--text)]"
                      title="اكتب رقم الاحتمال مباشرة"
                    />
                    <span className="text-[10px] text-[var(--text-2)] mr-1">
                      / {generatedSchedules.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={slot.idx >= generatedSchedules.length - 1}
                    onClick={() =>
                      slot.setIdx((i) =>
                        Math.min(generatedSchedules.length - 1, i + 1),
                      )
                    }
                    className="w-6 h-6 rounded flex items-center justify-center text-xs font-bold hover:bg-[var(--surface)] disabled:opacity-30 cursor-pointer"
                    title="الاحتمال التالي"
                  >
                    +
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => slot.setIdx(activeScheduleIndex)}
                className="text-[11px] px-2 py-1 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] font-bold hover:opacity-85 transition-opacity cursor-pointer shrink-0"
                title="تعيين الجدول المعروض حالياً بالرئيسية"
              >
                تعيين الحالي ({activeScheduleIndex + 1})
              </button>
            </div>

            <MiniScheduleGrid
              schedule={generatedSchedules[slot.idx]}
              selectedCourseCodes={selectedCourseCodes}
            />

            <button
              type="button"
              onClick={() =>
                onAdoptSchedule(generatedSchedules[slot.idx] ?? [])
              }
              className="w-full py-2 bg-[var(--accent)] hover:opacity-90 text-[var(--text-on-accent)] rounded-lg text-xs font-bold transition-opacity cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs"
            >
              <Check size={14} />
              <span>{slot.btnLabel}</span>
            </button>
          </div>
        ))}
      </div>
    </section>
  );
};
