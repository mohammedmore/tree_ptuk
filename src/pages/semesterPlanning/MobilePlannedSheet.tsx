import React from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { BaseModal } from "../../components/common/BaseModal";
import { SEMESTERS } from "../../constants";
import type { Course } from "../../data";
import { cn } from "../../utils";
import { triggerHaptic } from "../../utils/haptics";
import { getNextPlanningSemester } from "../../utils/semesterUtils";
import type { BottleneckInfo } from "../../utils/planningEnhancements";
import type {
  CoursePrereqStatus,
  CourseSeasonInfo,
  TranscriptSemesterRecord,
} from "./types";

interface MobilePlannedSheetProps {
  isTranscriptSemester: boolean;
  activeTranscriptRecord?: TranscriptSemesterRecord;
  activeSemester: string;
  upcomingPlanningSemester: string;
  setCurrentPlanningSemester: (sem: string | null) => void;
  showToast: (msg: string) => void;
  currentPlannedCredits: number;
  creditLimit: number;
  isOverLimit: boolean;
  excessCredits: number;
  estimatedTuition: { totalJOD: number; totalILS: number };
  currentSemesterPlannedIds: string[];
  showMobilePlannedSheet: boolean;
  setShowMobilePlannedSheet: (open: boolean) => void;
  handleCommitSemester: () => void;
  handleClearSemester: () => void;
  handleMoveCourseSemester: (courseId: string, delta: number) => void;
  handleRemoveCourse: (courseId: string) => void;
  lockedSemesters: Set<string>;
  coursesById: Map<string, Course>;
  checkCoursePrerequisites: (c: Course, sem: string) => CoursePrereqStatus;
  checkCourseSeasonality: (c: Course, sem: string) => CourseSeasonInfo;
  bottleneckMap: Map<string, BottleneckInfo>;
  currentSemesterIndex: number;
}

export const MobilePlannedSheet: React.FC<MobilePlannedSheetProps> = ({
  isTranscriptSemester,
  activeTranscriptRecord,
  activeSemester,
  upcomingPlanningSemester,
  setCurrentPlanningSemester,
  showToast,
  currentPlannedCredits,
  creditLimit,
  isOverLimit,
  excessCredits,
  estimatedTuition,
  currentSemesterPlannedIds,
  showMobilePlannedSheet,
  setShowMobilePlannedSheet,
  handleCommitSemester,
  handleClearSemester,
  handleMoveCourseSemester,
  handleRemoveCourse,
  lockedSemesters,
  coursesById,
  checkCoursePrerequisites,
  checkCourseSeasonality,
  bottleneckMap,
  currentSemesterIndex,
}) => {
  const isLocked = lockedSemesters.has(activeSemester);

  return (
    <>
      <div className="md:hidden fixed bottom-[58px] inset-x-0 p-3 bg-[var(--surface)] border-t border-[var(--line)] flex items-center justify-between gap-3 z-[35]">
        {isTranscriptSemester && activeTranscriptRecord ? (
          <>
            <div>
              <div className="flex items-center gap-1.5">
                <span
                  className={cn(
                    "text-[13px] font-bold flex items-center gap-1",
                    activeTranscriptRecord.isCurrentOrInProgress
                      ? "text-blue-700 dark:text-blue-300"
                      : "text-emerald-700 dark:text-emerald-300",
                  )}
                >
                  {activeTranscriptRecord.isCurrentOrInProgress ? (
                    <>
                      <Clock size={14} />
                      قيد الدراسة (
                      {activeTranscriptRecord.registeredCredits ||
                        activeTranscriptRecord.totalCredits}{" "}
                      س)
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={14} />
                      معتمد بالسجل ({activeTranscriptRecord.passedCredits} س)
                    </>
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowMobilePlannedSheet(true)}
                className="text-[12px] text-[var(--accent)] font-medium hover:underline cursor-pointer block mt-0.5"
              >
                عرض مساقات الفصل ({activeTranscriptRecord.courses.length})
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                const targetSem =
                  upcomingPlanningSemester !== activeSemester
                    ? upcomingPlanningSemester
                    : getNextPlanningSemester(activeSemester);
                setCurrentPlanningSemester(targetSem);
                showToast(`تم الانتقال إلى فصل التخطيط (${targetSem})`);
              }}
              className="h-[38px] px-3.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-[12px] rounded-[var(--r-control)] transition-colors cursor-pointer flex items-center gap-1 shrink-0"
            >
              <span>الانتقال للتخطيط</span>
              <Sparkles size={14} />
            </button>
          </>
        ) : (
          <>
            <div>
              <div className="flex items-center gap-1.5">
                <span
                  className={cn(
                    "text-[14px] font-bold tabular-nums",
                    isOverLimit
                      ? "text-rose-700 dark:text-rose-300"
                      : "text-[var(--text)]",
                  )}
                >
                  {currentPlannedCredits} / {creditLimit} س
                </span>
                {isOverLimit && (
                  <span className="text-[10.5px] text-rose-700 dark:text-rose-300 font-bold bg-rose-500/10 px-1 py-0.5 rounded">
                    +{excessCredits}س
                  </span>
                )}
                {currentPlannedCredits > 0 && (
                  <span className="text-[11px] text-[var(--text-2)] tabular-nums">
                    ({estimatedTuition.totalJOD} د.أ)
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowMobilePlannedSheet(true)}
                className="text-[12px] text-[var(--accent)] font-medium hover:underline cursor-pointer block mt-0.5"
              >
                عرض المواد ({currentSemesterPlannedIds.length})
              </button>
            </div>

            <button
              type="button"
              onClick={handleCommitSemester}
              className="h-[38px] px-4 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-[13px] rounded-[var(--r-control)] transition-colors cursor-pointer flex items-center gap-1"
            >
              <span>تثبيت الفصل</span>
              <ChevronLeft size={15} />
            </button>
          </>
        )}
      </div>

      <BaseModal
        isOpen={showMobilePlannedSheet}
        onClose={() => setShowMobilePlannedSheet(false)}
        maxWidth="max-w-lg"
        dir="rtl"
        hideCloseButton
        ariaLabel={
          isTranscriptSemester
            ? `مساقات ${activeSemester}`
            : `مواد ${activeSemester}`
        }
        overlayClassName="items-end justify-center p-0"
        className="rounded-t-2xl rounded-b-none max-h-[80vh] pb-16"
        bodyClassName="flex flex-col flex-1 min-h-0 overflow-hidden"
      >
        <div className="w-12 h-1 bg-[var(--line-control)] rounded-full mx-auto my-2 shrink-0" />

        <div className="px-4 py-3 border-b border-[var(--line)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-[16px] font-bold text-[var(--text)] m-0">
              {isTranscriptSemester
                ? `مساقات ${activeSemester}`
                : `مواد ${activeSemester}`}
            </h3>
            <span
              className={cn(
                "text-[11px] px-2 py-0.5 rounded-full font-bold",
                isTranscriptSemester
                  ? activeTranscriptRecord?.isCurrentOrInProgress
                    ? "bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20"
                    : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20"
                  : "bg-[var(--accent-soft)] text-[var(--accent)]",
              )}
            >
              {isTranscriptSemester
                ? activeTranscriptRecord?.isCurrentOrInProgress
                  ? `${activeTranscriptRecord?.registeredCredits || activeTranscriptRecord?.totalCredits} س مسجلة`
                  : `${activeTranscriptRecord?.passedCredits} س محتسبة`
                : `${currentPlannedCredits} / ${creditLimit} س`}
            </span>
            {isLocked && !isTranscriptSemester && (
              <span className="text-[10.5px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 font-bold flex items-center gap-1">
                <Lock size={10} />
                مقفل
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {!isTranscriptSemester && currentSemesterPlannedIds.length > 0 && (
              <button
                type="button"
                disabled={isLocked}
                onClick={handleClearSemester}
                className="text-[11.5px] text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 px-2 py-1 rounded transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                تفريغ
              </button>
            )}
            <button
              type="button"
              aria-label="إغلاق القائمة"
              onClick={() => setShowMobilePlannedSheet(false)}
              className="p-1.5 text-[var(--text-2)] hover:text-[var(--text)] cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="p-4 overflow-y-auto divide-y divide-[var(--line)] custom-scrollbar flex-1">
          {isTranscriptSemester && activeTranscriptRecord ? (
            activeTranscriptRecord.courses.map((tc) => (
              <div
                key={tc.code}
                className="py-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  <span className="text-[14px] font-semibold text-[var(--text)] block truncate">
                    {tc.name}
                  </span>
                  <div className="text-[11px] text-[var(--text-2)] tabular-nums flex items-center gap-2 mt-0.5">
                    <span dir="ltr" className="font-mono">
                      {tc.code}
                    </span>
                    <span>•</span>
                    <span>{tc.credits} س</span>
                    <span>•</span>
                    {activeTranscriptRecord.isCurrentOrInProgress ? (
                      <span className="text-blue-700 dark:text-blue-300 font-medium inline-flex items-center gap-0.5">
                        <Clock size={11} />
                        قيد الدراسة
                      </span>
                    ) : (
                      <span className="text-emerald-700 dark:text-emerald-300 font-medium inline-flex items-center gap-0.5">
                        <CheckCircle2 size={11} />
                        معتمد بالسجل
                      </span>
                    )}
                  </div>
                </div>
                <div className="shrink-0 text-left">
                  {tc.grade !== null &&
                  typeof tc.grade === "number" &&
                  tc.grade >= 0 ? (
                    <span
                      className={cn(
                        "text-[14px] font-bold tabular-nums privacy-sensitive",
                        tc.grade >= 60
                          ? "text-emerald-700 dark:text-emerald-300"
                          : "text-amber-700 dark:text-amber-300",
                      )}
                    >
                      {tc.grade}
                    </span>
                  ) : (
                    <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20">
                      {tc.grade === -1 ? "معفى" : tc.status || "ناجح"}
                    </span>
                  )}
                </div>
              </div>
            ))
          ) : currentSemesterPlannedIds.length === 0 ? (
            <div className="py-8 text-center text-[13px] text-[var(--text-2)]">
              لم تُضف أي مواد لهذا الفصل بعد.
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
                  className="py-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[14px] font-medium text-[var(--text)] truncate">
                        {c.name}
                      </span>
                      {bInfo && bInfo.isBottleneck && (
                        <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20">
                          ⚡ {bInfo.badgeLabel}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--text-2)] tabular-nums flex items-center flex-wrap gap-2 mt-0.5">
                      <span dir="ltr" className="font-mono">
                        {c.id}
                      </span>
                      <span>•</span>
                      <span>{c.credits} س</span>

                      {seasonInfo.isMismatch && (
                        <span className="text-amber-800 dark:text-amber-300 font-medium">
                          {seasonInfo.label}
                        </span>
                      )}

                      {!prereqStatus.ok && (
                        <span className="text-rose-700 dark:text-rose-300 font-medium">
                          {prereqStatus.creditThresholdViolated
                            ? `يتطلب ${prereqStatus.minCreditsRequired} س`
                            : `متطلب: ${prereqStatus.missingPrereqNames.join("، ")}`}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isLocked || currentSemesterIndex === 0}
                      aria-label={`نقل ${c.name} للفصل السابق`}
                      onClick={() => {
                        if (isLocked) return;
                        triggerHaptic("selection");
                        handleMoveCourseSemester(c.id, -1);
                      }}
                      className="w-9 h-9 flex items-center justify-center rounded-xl bg-[var(--sunken)]/60 text-[var(--text)] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                      title={isLocked ? "الفصل مقفل" : "نقل للفصل السابق"}
                    >
                      <ChevronRight size={16} />
                    </button>
                    <button
                      type="button"
                      disabled={
                        isLocked ||
                        currentSemesterIndex === SEMESTERS.length - 1
                      }
                      aria-label={`نقل ${c.name} للفصل التالي`}
                      onClick={() => {
                        if (isLocked) return;
                        triggerHaptic("selection");
                        handleMoveCourseSemester(c.id, 1);
                      }}
                      className="w-9 h-9 flex items-center justify-center rounded-xl bg-[var(--sunken)]/60 text-[var(--text)] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                      title={isLocked ? "الفصل مقفل" : "نقل للفصل التالي"}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <button
                      type="button"
                      disabled={isLocked}
                      aria-label={`حذف ${c.name} من الخطة`}
                      onClick={() => {
                        if (isLocked) return;
                        triggerHaptic("warning");
                        handleRemoveCourse(c.id);
                      }}
                      className="w-9 h-9 flex items-center justify-center text-rose-700 dark:text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 rounded-xl cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                      title={isLocked ? "الفصل مقفل ومحمي" : "إزالة"}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </BaseModal>
    </>
  );
};
