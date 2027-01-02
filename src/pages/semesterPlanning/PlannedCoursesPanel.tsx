import React from "react";
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  ChevronLeft,
  ListPlus,
  Lock,
  RotateCcw,
  Trash2,
  Unlock,
} from "lucide-react";
import { UI_COPY } from "../../constants/uiCopy";
import type { Course } from "../../data";
import { cn } from "../../utils";
import { triggerHaptic } from "../../utils/haptics";
import type { BottleneckInfo } from "../../utils/planningEnhancements";
import type { CoursePrereqStatus, CourseSeasonInfo } from "./types";

interface PlannedCoursesPanelProps {
  activeSemester: string;
  currentSemesterPlannedIds: string[];
  coursesById: Map<string, Course>;
  lockedSemesters: Set<string>;
  scheduleFeasibility: {
    hasClash: boolean;
    warnings: string[];
    feasibleCount: number;
    hasConflict: boolean;
    conflicts: string[];
  };
  bottleneckMap: Map<string, BottleneckInfo>;
  checkCoursePrerequisites: (c: Course, sem: string) => CoursePrereqStatus;
  checkCourseSeasonality: (c: Course, sem: string) => CourseSeasonInfo;
  handleToggleLockSemester: (sem: string) => void;
  handleAutoSuggestForActiveSemester: () => void;
  handleClearSemester: () => void;
  handleRemoveCourse: (courseId: string) => void;
  handleCommitSemester: () => void;
  currentPlannedCredits: number;
  creditLimit: number;
  isOverLimit: boolean;
  excessCredits: number;
  estimatedTuition: { totalJOD: number; totalILS: number };
}

export const PlannedCoursesPanel: React.FC<PlannedCoursesPanelProps> = ({
  activeSemester,
  currentSemesterPlannedIds,
  coursesById,
  lockedSemesters,
  scheduleFeasibility,
  bottleneckMap,
  checkCoursePrerequisites,
  checkCourseSeasonality,
  handleToggleLockSemester,
  handleAutoSuggestForActiveSemester,
  handleClearSemester,
  handleRemoveCourse,
  handleCommitSemester,
  currentPlannedCredits,
  creditLimit,
  isOverLimit,
  excessCredits,
  estimatedTuition,
}) => {
  const isLocked = lockedSemesters.has(activeSemester);

  return (
    <section className="hidden md:flex w-full flex-1 flex-col bg-[var(--surface)] min-h-0 overflow-hidden">
      <div className="p-3 sm:p-4 border-b border-[var(--line)] flex items-center justify-between shrink-0 gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <h2 className="text-[15px] sm:text-[16px] font-bold text-[var(--text)] truncate m-0">
            مواد الفصل
          </h2>
          <span className="text-[11px] font-semibold text-[var(--text-2)] tabular-nums bg-[var(--sunken)] px-2 py-0.5 rounded-full border border-[var(--line-control)] shrink-0">
            {currentSemesterPlannedIds.length} مساقات
          </span>
          {scheduleFeasibility.hasConflict && (
            <span
              className="text-[10.5px] font-medium text-rose-700 dark:text-rose-300 bg-rose-500/10 border border-rose-500/30 px-2 py-0.5 rounded-md flex items-center gap-1 shrink-0"
              title={scheduleFeasibility.conflicts.join(" | ")}
            >
              <AlertTriangle size={11} className="shrink-0" />
              <span>تعارض في المواعيد</span>
            </span>
          )}
          {!scheduleFeasibility.hasConflict &&
            scheduleFeasibility.warnings.length > 0 && (
              <span
                className="text-[10.5px] font-medium text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded-md flex items-center gap-1 shrink-0"
                title={scheduleFeasibility.warnings.join(" | ")}
              >
                <AlertTriangle size={11} className="shrink-0" />
                <span>
                  شعب غير متوفرة ({scheduleFeasibility.warnings.length})
                </span>
              </span>
            )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            aria-pressed={isLocked}
            aria-label={
              isLocked
                ? `فتح قفل ${activeSemester}`
                : `قفل ${activeSemester} لمنع التعديل`
            }
            onClick={() => handleToggleLockSemester(activeSemester)}
            className={cn(
              "p-1.5 rounded-lg border transition-colors cursor-pointer",
              isLocked
                ? "bg-amber-500/15 border-amber-500/30 text-amber-800 dark:text-amber-300"
                : "bg-[var(--surface)] border-[var(--line-control)] text-[var(--text-2)] hover:text-[var(--text)]",
            )}
            title={
              isLocked
                ? "الفصل مقفل (انقر لفتح القفل)"
                : "قفل الفصل لمنع التعديل التلقائي"
            }
          >
            {isLocked ? <Lock size={13} /> : <Unlock size={13} />}
          </button>

          <button
            type="button"
            disabled={isLocked}
            onClick={handleAutoSuggestForActiveSemester}
            className="text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] px-2.5 py-1 rounded-md transition-colors flex items-center gap-1 cursor-pointer border border-[var(--accent)]/30 disabled:opacity-40 disabled:cursor-not-allowed"
            title={
              isLocked
                ? "الفصل مقفل حالياً"
                : "اقتراح وإضافة المساقات الموصى بها لهذا الفصل تلقائياً"
            }
          >
            <ListPlus size={12} />
            <span>{UI_COPY.suggestCourses}</span>
          </button>
          {currentSemesterPlannedIds.length > 0 && (
            <button
              type="button"
              disabled={isLocked}
              onClick={handleClearSemester}
              className="text-[11px] font-medium text-[var(--text-2)] hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-500/10 px-2 py-1 rounded-md transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title={
                isLocked ? "الفصل مقفل حالياً" : "تفريغ جميع مواد هذا الفصل"
              }
            >
              <RotateCcw size={12} />
              <span>تفريغ</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-[var(--line)] custom-scrollbar min-h-0">
        {currentSemesterPlannedIds.length === 0 ? (
          <div className="p-8 text-center text-[14px] text-[var(--text-2)] flex flex-col items-center justify-center gap-3">
            <Calendar
              size={32}
              className="text-[var(--text-2)] opacity-60 mb-1"
            />
            <p className="font-medium text-[var(--text)] m-0">
              لم تُضف مواد بعد لهذا الفصل
            </p>
            <p className="text-[12px] text-[var(--text-2)] max-w-[260px] m-0">
              اضغط على زر (إضافة) بجانب أي مساق من القائمة، أو أضف مواد الخطة
              المقترحة بنقرة واحدة:
            </p>
            <button
              type="button"
              disabled={isLocked}
              onClick={handleAutoSuggestForActiveSemester}
              className="px-3.5 py-1.5 bg-[var(--accent)] text-[var(--text-on-accent)] rounded-[var(--r-control)] text-[12px] font-semibold hover:opacity-90 transition-opacity flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ListPlus size={13} />
              <span>{UI_COPY.suggestCourses}</span>
            </button>
          </div>
        ) : (
          currentSemesterPlannedIds.map((id) => {
            const c = coursesById.get(id);
            if (!c) return null;

            const prereqStatus = checkCoursePrerequisites(c, activeSemester);
            const seasonInfo = checkCourseSeasonality(c, activeSemester);
            const bInfo = bottleneckMap.get(c.id);

            return (
              <div
                key={c.id}
                className="p-3.5 px-4 flex items-center justify-between hover:bg-[var(--sunken)] transition-colors gap-2"
              >
                <div className="flex flex-col justify-center min-w-0 pr-1 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[14px] font-semibold text-[var(--text)] truncate">
                      {c.name}
                    </span>
                    {bInfo && bInfo.isBottleneck && (
                      <span
                        className="text-[9.5px] font-bold px-1.5 py-0.5 rounded inline-flex items-center gap-0.5 bg-[var(--warn-soft)] text-[var(--warn)] border border-[var(--warn)]/30"
                        title={`مسار ${bInfo.trackName}: متطلب لـ ${bInfo.dependentCount} مساقات لاحقة (عمق ${bInfo.depth})`}
                      >
                        {bInfo.badgeLabel}
                      </span>
                    )}
                  </div>

                  <div className="text-[12px] text-[var(--text-2)] tabular-nums flex items-center flex-wrap gap-2 mt-0.5">
                    <span dir="ltr" className="font-mono">
                      {c.id}
                    </span>
                    <span>•</span>
                    <span>{c.credits} س</span>

                    {seasonInfo.isMismatch && (
                      <span className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-500/10 px-1.5 py-0.5 rounded flex items-center gap-1 font-medium">
                        <AlertTriangle size={11} />
                        {seasonInfo.label}
                      </span>
                    )}

                    {!prereqStatus.ok && (
                      <span className="text-[11px] text-rose-700 dark:text-rose-300 bg-rose-500/10 px-1.5 py-0.5 rounded flex items-center gap-1 font-medium">
                        <AlertCircle size={11} />
                        {prereqStatus.creditThresholdViolated
                          ? `يتطلب ${prereqStatus.minCreditsRequired} س`
                          : `متطلب: ${prereqStatus.missingPrereqNames.join("، ")}`}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center shrink-0">
                  <button
                    type="button"
                    disabled={isLocked}
                    aria-label={`حذف ${c.name} من الخطة`}
                    onClick={() => {
                      if (isLocked) return;
                      triggerHaptic("warning");
                      handleRemoveCourse(c.id);
                    }}
                    className="w-7 h-7 flex items-center justify-center text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                    title={
                      isLocked ? "الفصل مقفل ومحمي" : "إزالة المساق من الخطة"
                    }
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="p-4 border-t border-[var(--line)] bg-[var(--surface)] space-y-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span
              className={cn(
                "text-[20px] font-bold leading-none",
                isOverLimit ? "text-[var(--danger)]" : "text-[var(--text)]",
              )}
            >
              {currentPlannedCredits}
            </span>
            <span className="text-[13px] font-medium text-[var(--text-2)]">
              / {creditLimit} ساعة معتمدة
            </span>
          </div>

          {isOverLimit ? (
            <span className="inline-flex items-center gap-1 text-[11.5px] text-[var(--danger)] font-semibold tabular-nums bg-[var(--danger-soft)] border border-[var(--danger)]/30 px-2.5 py-0.5 rounded-full">
              <AlertTriangle size={12} aria-hidden="true" />
              <span>تجاوز بـ {excessCredits} س</span>
            </span>
          ) : (
            <span className="text-[11.5px] text-[var(--text-2)] font-medium tabular-nums bg-[var(--sunken)] border border-[var(--line)] px-2.5 py-0.5 rounded-full">
              متبقي {Math.max(0, creditLimit - currentPlannedCredits)} س
            </span>
          )}
        </div>

        <div
          role="progressbar"
          aria-label="حمل الساعات المخططة للفصل"
          aria-valuenow={currentPlannedCredits}
          aria-valuemin={0}
          aria-valuemax={creditLimit}
          className="w-full h-2 bg-[var(--sunken)] border border-[var(--line)] rounded-full overflow-hidden"
        >
          <div
            className={cn(
              "h-full rounded-full transition-[width] duration-300",
              isOverLimit ? "bg-[var(--danger)]" : "bg-[var(--accent)]",
            )}
            style={{
              width: `${Math.min(100, Math.round((currentPlannedCredits / Math.max(1, creditLimit)) * 100))}%`,
            }}
          />
        </div>

        {currentPlannedCredits > 0 && (
          <div className="flex items-center justify-between text-[12px] bg-[var(--sunken)]/70 px-3 py-2 rounded-xl border border-[var(--line)] text-[var(--text-2)]">
            <span>الرسوم التقديرية للفصل</span>
            <span className="font-bold text-[var(--text)] tabular-nums">
              {estimatedTuition.totalJOD} د.أ{" "}
              <span className="text-[11px] font-normal text-[var(--text-3)]">
                (~{estimatedTuition.totalILS} ₪)
              </span>
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={handleCommitSemester}
          className="w-full h-10 px-4 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-bold text-[13.5px] rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2 active:scale-[0.99]"
        >
          <span>تثبيت الفصل والانتقال للتالي</span>
          <ChevronLeft size={16} />
        </button>
      </div>
    </section>
  );
};
