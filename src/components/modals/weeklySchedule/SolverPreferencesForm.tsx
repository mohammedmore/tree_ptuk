import React from "react";
import {
  ChevronDown,
  ChevronUp,
  Clock,
  Columns,
  Filter,
  UserRound,
  BusFront,
} from "lucide-react";
import type {
  CatalogCourse,
  CatalogScheduleFilters,
} from "../../../services/scheduleSolver";
import { getSectionCapacityDetails } from "../../../core/seatTracker";
import { cn } from "../../../utils";
import { triggerHaptic } from "../../../utils/haptics";
import { FILTER_DAY_OPTIONS, formatSectionCapacityDisplay } from "./types";

interface SolverPreferencesFormProps {
  isFiltersOpen: boolean;
  setIsFiltersOpen: React.Dispatch<React.SetStateAction<boolean>>;
  activeFilterCount: number;
  scheduleFilters: CatalogScheduleFilters;
  setScheduleFilters: React.Dispatch<
    React.SetStateAction<CatalogScheduleFilters>
  >;
  earliestClassTime: string;
  setEarliestClassTime: (val: string) => void;
  latestClassTime: string;
  setLatestClassTime: (val: string) => void;
  preferredDoctor: string | null;
  onClearPreferredDoctor: () => void;
  selectedCourses: CatalogCourse[];
  generatedSchedulesCount: number;
  isComparing: boolean;
  setIsComparing: React.Dispatch<React.SetStateAction<boolean>>;
  onToggleFreeDay: (dayKey: string) => void;
  onToggleExcludedSection: (courseCode: string, section: string) => void;
  onResetFilters: () => void;
  onResetScheduleIndex: () => void;
}

export const SolverPreferencesForm: React.FC<SolverPreferencesFormProps> = ({
  isFiltersOpen,
  setIsFiltersOpen,
  activeFilterCount,
  scheduleFilters,
  setScheduleFilters,
  earliestClassTime,
  setEarliestClassTime,
  latestClassTime,
  setLatestClassTime,
  preferredDoctor,
  onClearPreferredDoctor,
  selectedCourses,
  generatedSchedulesCount,
  isComparing,
  setIsComparing,
  onToggleFreeDay,
  onToggleExcludedSection,
  onResetFilters,
  onResetScheduleIndex,
}) => {
  const isCommuterActive =
    scheduleFilters.timePreference === "min_days" &&
    scheduleFilters.maxGap === 1 &&
    (earliestClassTime === "09:00" || earliestClassTime === "08:30") &&
    latestClassTime === "15:30";

  const handleToggleCommuterPreset = () => {
    if (isCommuterActive) {
      setScheduleFilters((prev) => ({
        ...prev,
        timePreference: "",
        maxGap: null,
      }));
      setEarliestClassTime("");
      setLatestClassTime("");
    } else {
      setScheduleFilters((prev) => ({
        ...prev,
        timePreference: "min_days",
        maxGap: 1,
      }));
      // Preserve explicit 08:30 commuter start if chosen, otherwise default to 08:30/09:00
      setEarliestClassTime(earliestClassTime === "08:30" ? "08:30" : "09:00");
      setLatestClassTime("15:30");
    }
    onResetScheduleIndex();
    triggerHaptic("selection");
  };

  return (
    <div className="mt-4 flex flex-col gap-3 border-t border-[var(--line)] pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            id="toggle-schedule-filters-btn"
            onClick={() => setIsFiltersOpen((prev) => !prev)}
            className={cn(
              "inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-xs font-bold transition-all shadow-2xs",
              isFiltersOpen || activeFilterCount > 0
                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                : "border-[var(--line)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--sunken)]",
            )}
          >
            <Filter
              size={15}
              className={activeFilterCount > 0 ? "text-[var(--accent)]" : ""}
            />
            <span>
              تخصيص وتصفية الجداول (أيام العطلة، تفضيل الوقت، وتثبيت الشعب)
            </span>
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-mono text-[var(--text-on-accent)]">
                {activeFilterCount}
              </span>
            )}
            {isFiltersOpen ? (
              <ChevronUp size={15} />
            ) : (
              <ChevronDown size={15} />
            )}
          </button>

          <button
            type="button"
            id="commuter-preset-btn"
            onClick={handleToggleCommuterPreset}
            className={cn(
              "inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-all shadow-2xs",
              isCommuterActive
                ? "border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/50"
                : "border-[var(--line)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--sunken)]",
            )}
            title="تفعيل نمط المسافر/الموظف بنقرة واحدة (ضغط أيام الدوام، أقصى فراغ 1 ساعة، محاضرات بين 08:30/09:00 و 15:30)"
          >
            <BusFront size={14} aria-hidden="true" />
            <span>نمط المسافر/الموظف</span>
            {isCommuterActive && (
              <span className="rounded-full bg-amber-600 text-white px-1.5 py-0.2 text-[10px] font-bold">
                مفعل ({earliestClassTime})
              </span>
            )}
          </button>

          <button
            type="button"
            id="commuter-early-preset-btn"
            onClick={() => {
              setScheduleFilters((prev) => ({
                ...prev,
                timePreference: "min_days",
                maxGap: 1,
              }));
              setEarliestClassTime("08:30");
              setLatestClassTime(latestClassTime || "15:30");
              onResetScheduleIndex();
              triggerHaptic("selection");
            }}
            className={cn(
              "inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold transition-all shadow-2xs",
              earliestClassTime === "08:30" &&
                scheduleFilters.timePreference === "min_days"
                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                : "border-[var(--line)] bg-[var(--surface)] text-[var(--text-2)] hover:bg-[var(--sunken)]",
            )}
            title="تفعيل نمط المسافرين بدءاً من الساعة 08:30 صباحاً"
          >
            <Clock size={12} />
            <span>مسافر 08:30</span>
          </button>

          {preferredDoctor && (
            <div className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3 text-xs font-bold text-[var(--accent)] shadow-2xs">
              <UserRound size={14} className="text-[var(--accent)]" />
              <span>تفضيل د. {preferredDoctor}</span>
              <button
                type="button"
                onClick={onClearPreferredDoctor}
                className="mr-1 h-4 w-4 rounded-full hover:bg-[var(--accent)]/20 cursor-pointer text-xs font-bold flex items-center justify-center transition-colors"
                title="إلغاء تفضيل هذا الدكتور"
              >
                ×
              </button>
            </div>
          )}
        </div>

        {generatedSchedulesCount > 1 && (
          <button
            type="button"
            id="toggle-compare-schedules-btn"
            onClick={() => setIsComparing((prev) => !prev)}
            className={cn(
              "inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-xs font-bold transition-all shadow-2xs",
              isComparing
                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                : "border-[var(--line)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--sunken)]",
            )}
          >
            <Columns size={15} />
            <span>
              {isComparing ? "إغلاق المقارنة" : "مقارنة جدولين جنباً إلى جنب"}
            </span>
          </button>
        )}
      </div>

      {isFiltersOpen && (
        <section
          aria-label="قيود الجدول المقترح"
          className="grid gap-4 rounded-[var(--r-surface)] border border-[var(--line)] bg-[var(--sunken)] p-4 transition-all"
        >
          <div className="flex items-center justify-between border-b border-[var(--line)] pb-2">
            <h3 className="text-xs font-black text-[var(--text)] flex items-center gap-1.5">
              <Filter size={14} className="text-[var(--accent)]" />
              <span>تخصيص الفلاتر والتفضيلات</span>
            </h3>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={onResetFilters}
                className="text-[11px] font-bold text-[var(--danger)] hover:underline cursor-pointer"
              >
                إلغاء جميع الفلاتر
              </button>
            )}
          </div>

          <fieldset className="min-w-0">
            <legend className="mb-2 text-xs font-black text-[var(--text-2)]">
              أيام العطلة المفضلة (أريدها خالية من المحاضرات)
            </legend>
            <div className="flex flex-wrap gap-2">
              {FILTER_DAY_OPTIONS.map(({ key, label }) => {
                const checked =
                  scheduleFilters.freeDays?.includes(key) ?? false;
                return (
                  <label
                    key={key}
                    className={cn(
                      "inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-xl border px-3 text-xs font-bold transition-colors",
                      checked
                        ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--text-on-accent)]"
                        : "border-[var(--line)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--sunken)]",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleFreeDay(key)}
                      className="accent-[var(--accent)]"
                    />
                    {label}
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <label
                htmlFor="weekly-time-preference"
                className="text-xs font-black text-[var(--text-2)]"
              >
                ترتيب وتفضيل الأوقات (قوالب الجدول)
              </label>
              <select
                id="weekly-time-preference"
                value={scheduleFilters.timePreference ?? ""}
                onChange={(event) => {
                  setScheduleFilters((current) => ({
                    ...current,
                    timePreference: event.target.value as
                      "morning" | "late" | "compact" | "min_days" | "",
                  }));
                  onResetScheduleIndex();
                }}
                className="min-h-10 rounded-xl border border-[var(--line-control)] bg-[var(--surface)] px-3 text-sm font-bold text-[var(--text)] cursor-pointer"
              >
                <option value="">بدون تفضيل (عرض كل الجداول)</option>
                <option value="min_days">
                  ضغط أيام الدوام (أقل عدد أيام في الجامعة - مثلاً 3 أيام)
                </option>
                <option value="compact">
                  جدول متصل ومضغوط (أقل وقت انتظار وفراغات بين المحاضرات)
                </option>
                <option value="morning">
                  الأوقات الصباحية أولاً (دوام مبكر)
                </option>
                <option value="late">
                  الأوقات المتأخرة أولاً (دوام مسائي/متأخر)
                </option>
              </select>
            </div>
            <div className="grid gap-1.5">
              <label
                htmlFor="weekly-max-gap"
                className="text-xs font-black text-[var(--text-2)]"
              >
                أقصى فراغ بين المحاضرات باليوم
              </label>
              <select
                id="weekly-max-gap"
                value={scheduleFilters.maxGap ?? ""}
                onChange={(event) => {
                  setScheduleFilters((current) => ({
                    ...current,
                    maxGap:
                      event.target.value === ""
                        ? null
                        : Number(event.target.value),
                  }));
                  onResetScheduleIndex();
                }}
                className="min-h-10 rounded-xl border border-[var(--line-control)] bg-[var(--surface)] px-3 text-sm font-bold text-[var(--text)] cursor-pointer"
              >
                <option value="">بدون حد للفراغ</option>
                <option value="0">جدول مكثف (بدون أي فراغ)</option>
                <option value="1">ساعة واحدة كحد أقصى</option>
                <option value="2">ساعتان كحد أقصى</option>
                <option value="3">3 ساعات كحد أقصى</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-2 border-t border-[var(--line)]/50">
            <div className="grid gap-1.5">
              <label
                htmlFor="commuter-earliest-time"
                className="text-xs font-black text-[var(--text-2)] flex items-center gap-1"
              >
                <Clock size={13} className="text-[var(--accent)]" />
                <span>أبكر موعد لبدء المحاضرات (تجنب الحواجز الصباحية)</span>
              </label>
              <select
                id="commuter-earliest-time"
                value={earliestClassTime}
                onChange={(e) => {
                  setEarliestClassTime(e.target.value);
                  onResetScheduleIndex();
                }}
                className="min-h-10 rounded-xl border border-[var(--line-control)] bg-[var(--surface)] px-3 text-sm font-bold text-[var(--text)] cursor-pointer"
              >
                <option value="">بدون قيد (من أي وقت مبكر)</option>
                <option value="08:00">08:00 صباحاً فما بعد</option>
                <option value="08:30">08:30 صباحاً فما بعد</option>
                <option value="09:00">
                  09:00 صباحاً فما بعد (نمط المسافرين)
                </option>
                <option value="09:30">09:30 صباحاً فما بعد</option>
                <option value="10:00">10:00 صباحاً فما بعد</option>
              </select>
            </div>
            <div className="grid gap-1.5">
              <label
                htmlFor="commuter-latest-time"
                className="text-xs font-black text-[var(--text-2)] flex items-center gap-1"
              >
                <Clock size={13} className="text-[var(--accent)]" />
                <span>أقصى موعد لانتهاء المحاضرات (تجنب أزمة المواصلات)</span>
              </label>
              <select
                id="commuter-latest-time"
                value={latestClassTime}
                onChange={(e) => {
                  setLatestClassTime(e.target.value);
                  onResetScheduleIndex();
                }}
                className="min-h-10 rounded-xl border border-[var(--line-control)] bg-[var(--surface)] px-3 text-sm font-bold text-[var(--text)] cursor-pointer"
              >
                <option value="">بدون قيد (حتى نهاية الدوام)</option>
                <option value="13:00">13:00 (1:00 مساءً كحد أقصى)</option>
                <option value="13:30">13:30 (1:30 مساءً كحد أقصى)</option>
                <option value="14:00">14:00 (2:00 مساءً كحد أقصى)</option>
                <option value="15:00">15:00 (3:00 مساءً كحد أقصى)</option>
                <option value="15:30">
                  15:30 (3:30 مساءً كحد أقصى - نمط المسافرين)
                </option>
                <option value="16:00">16:00 (4:00 مساءً كحد أقصى)</option>
                <option value="17:00">17:00 (5:00 مساءً كحد أقصى)</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3">
            <h4 className="text-xs font-black text-[var(--text-2)]">
              استبعاد شعب معينة من الجدول
            </h4>
            {selectedCourses.map((course) => {
              const sections = (course.sections ?? []).filter(
                (section) =>
                  !String(section.sec).includes("مختلط") &&
                  section.blocks.length > 0,
              );
              if (sections.length === 0) return null;
              const excluded = new Set(
                scheduleFilters.excludedSections?.[course.id] ?? [],
              );
              return (
                <fieldset
                  key={course.id}
                  className="grid min-w-0 gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3"
                >
                  <legend className="px-1 text-xs font-black text-[var(--text)]">
                    {course.name} ({course.id})
                  </legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {sections.map((section) => {
                      const cap = getSectionCapacityDetails(section, course.id);
                      const capDisplay = formatSectionCapacityDisplay(cap, {
                        withUnit: true,
                      });
                      return (
                        <label
                          key={section.sec}
                          className="inline-flex min-h-9 items-center gap-2 text-xs font-bold text-[var(--text)] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={excluded.has(section.sec)}
                            onChange={() =>
                              onToggleExcludedSection(course.id, section.sec)
                            }
                            className="accent-[var(--accent)]"
                          />
                          <span>استبعاد شعبة {section.sec}</span>
                          <span
                            className="text-[10px] font-mono text-[var(--text-2)]"
                            title={capDisplay.title}
                          >
                            ({capDisplay.text})
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
