import React from "react";
import {
  CalendarRange,
  Check,
  CheckCircle2,
  Clock,
  GraduationCap,
} from "lucide-react";
import { cn } from "../../utils";
import { getNextPlanningSemester } from "../../utils/semesterUtils";
import type { TranscriptSemesterRecord } from "./types";

interface TranscriptSemesterViewProps {
  activeTranscriptRecord: TranscriptSemesterRecord;
  activeSemester: string;
  upcomingPlanningSemester: string;
  setCurrentPlanningSemester: (sem: string | null) => void;
  onOpenRecordsModal?: () => void;
  showToast: (msg: string) => void;
}

export const TranscriptSemesterView: React.FC<TranscriptSemesterViewProps> = ({
  activeTranscriptRecord,
  activeSemester,
  upcomingPlanningSemester,
  setCurrentPlanningSemester,
  onOpenRecordsModal,
  showToast,
}) => {
  const targetSem =
    upcomingPlanningSemester !== activeSemester
      ? upcomingPlanningSemester
      : getNextPlanningSemester(activeSemester);

  return (
    <div className="flex-1 flex flex-col md:flex-row divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-[var(--line)] overflow-hidden min-h-0">
      {/* Column 1 Overview */}
      <section className="flex-1 md:w-[50%] flex flex-col bg-[var(--bg)] p-4 sm:p-6 overflow-y-auto custom-scrollbar">
        <div className="max-w-lg mx-auto w-full space-y-5 my-auto py-2">
          <div
            className={cn(
              "p-6 rounded-[var(--r-surface)] bg-[var(--surface)] relative overflow-hidden border",
              activeTranscriptRecord.isCurrentOrInProgress
                ? "border-blue-500/30"
                : "border-emerald-500/30",
            )}
          >
            <div
              className={cn(
                "absolute top-0 right-0 left-0 h-1.5",
                activeTranscriptRecord.isCurrentOrInProgress
                  ? "bg-blue-600"
                  : "bg-emerald-600",
              )}
            />

            <div className="flex items-start gap-3.5">
              <div
                className={cn(
                  "w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border",
                  activeTranscriptRecord.isCurrentOrInProgress
                    ? "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20"
                    : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
                )}
              >
                {activeTranscriptRecord.isCurrentOrInProgress ? (
                  <Clock size={24} />
                ) : (
                  <CheckCircle2 size={24} />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={cn(
                      "text-[12px] font-bold px-2.5 py-0.5 rounded-full border shrink-0 whitespace-nowrap inline-flex items-center gap-1.5",
                      activeTranscriptRecord.isCurrentOrInProgress
                        ? "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20"
                        : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
                    )}
                  >
                    {activeTranscriptRecord.isCurrentOrInProgress ? (
                      <Clock size={12} className="shrink-0" />
                    ) : (
                      <CheckCircle2 size={12} className="shrink-0" />
                    )}
                    <span>
                      {activeTranscriptRecord.isCurrentOrInProgress
                        ? "الفصل الحالي (قيد الدراسة)"
                        : "معتمد بالسجل الأكاديمي"}
                    </span>
                  </span>
                  <span className="text-[12px] text-[var(--text-2)]">
                    بوابة خضوري Edugate
                  </span>
                </div>
                <h2 className="text-[19px] font-bold text-[var(--text)] mt-1.5 font-['Noto_Naskh_Arabic',serif]">
                  {activeTranscriptRecord.originalTitle}
                </h2>
                <p className="text-[13px] text-[var(--text-2)] mt-1 leading-relaxed">
                  {activeTranscriptRecord.isCurrentOrInProgress
                    ? "هذا الفصل مسجل حالياً في جدولك وقيد الدراسة. المساقات مستخرجة مباشرة من بوابتك وساعاته معتمدة بانتظار رصد الدرجات النهائية لاحتسابها في المعدل التراكمي."
                    : "هذا الفصل مسجل ومعتمد رسمياً في سجلك الجامعي. المساقات والعلامات المعروضة مستخرجة مباشرة من كشف العلامات الإلكتروني."}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 mt-5 pt-5 border-t border-[var(--line)] text-center">
              <div className="p-2.5 rounded-xl bg-[var(--sunken)]/60">
                <div className="text-[11px] text-[var(--text-2)] mb-0.5">
                  المساقات
                </div>
                <div className="text-[16px] font-bold text-[var(--text)] tabular-nums">
                  {activeTranscriptRecord.courses.length}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[var(--sunken)]/60">
                <div className="text-[11px] text-[var(--text-2)] mb-0.5">
                  {activeTranscriptRecord.isCurrentOrInProgress
                    ? "الساعات المسجلة"
                    : "الساعات المحتسبة"}
                </div>
                <div
                  className={cn(
                    "text-[16px] font-bold tabular-nums",
                    activeTranscriptRecord.isCurrentOrInProgress
                      ? "text-blue-700 dark:text-blue-300"
                      : "text-emerald-700 dark:text-emerald-300",
                  )}
                >
                  {activeTranscriptRecord.isCurrentOrInProgress
                    ? `${activeTranscriptRecord.registeredCredits || activeTranscriptRecord.totalCredits} س`
                    : `${activeTranscriptRecord.passedCredits} س`}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[var(--sunken)]/60">
                <div className="text-[11px] text-[var(--text-2)] mb-0.5">
                  {activeTranscriptRecord.isCurrentOrInProgress
                    ? "حالة الرصد"
                    : "معدل الفصل"}
                </div>
                <div className="text-[15px] font-bold text-[var(--text)] tabular-nums">
                  {activeTranscriptRecord.isCurrentOrInProgress
                    ? "قيد الدراسة"
                    : activeTranscriptRecord.gpa !== null
                      ? `${activeTranscriptRecord.gpa.toFixed(1)}%`
                      : "محتسب"}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => {
                setCurrentPlanningSemester(targetSem);
                showToast(`تم الانتقال إلى فصل التخطيط (${targetSem})`);
              }}
              className="w-full py-3 px-4 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] rounded-[var(--r-control)] font-semibold text-[14px] flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <CalendarRange size={16} />
              <span>الانتقال للتخطيط: {targetSem}</span>
            </button>

            {onOpenRecordsModal && (
              <button
                type="button"
                onClick={onOpenRecordsModal}
                className="w-full py-2.5 px-4 bg-[var(--surface)] hover:bg-[var(--sunken)] border border-[var(--line-control)] text-[var(--text)] rounded-[var(--r-control)] font-medium text-[13px] flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <GraduationCap size={16} className="text-[var(--accent)]" />
                <span>عرض السجل الأكاديمي والمالي الشامل</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Column 2 List */}
      <section className="flex-1 md:w-[50%] flex flex-col bg-[var(--surface)] min-h-0 overflow-hidden">
        <div className="p-4 border-b border-[var(--line)] flex items-center justify-between shrink-0 bg-[var(--sunken)]/40">
          <div className="flex items-center gap-2">
            <h2 className="text-[16px] font-bold text-[var(--text)]">
              مساقات السجل الأكاديمي
            </h2>
            <span
              className={cn(
                "text-[11px] font-semibold px-2 py-0.5 rounded-full border",
                activeTranscriptRecord.isCurrentOrInProgress
                  ? "text-blue-700 dark:text-blue-300 bg-blue-500/10 border-blue-500/20"
                  : "text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/20",
              )}
            >
              {activeTranscriptRecord.courses.length}{" "}
              {activeTranscriptRecord.isCurrentOrInProgress
                ? "مساقات مسجلة"
                : "مساقات معتمدة"}
            </span>
          </div>
          <span className="text-[12px] text-[var(--text-2)] tabular-nums">
            إجمالي {activeTranscriptRecord.totalCredits} ساعة
          </span>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--line)] custom-scrollbar min-h-0">
          {activeTranscriptRecord.courses.map((sc) => (
            <div
              key={sc.code}
              className="p-3.5 px-4 flex items-center justify-between hover:bg-[var(--sunken)]/40 transition-colors gap-3"
            >
              <div className="flex flex-col justify-center min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[14px] font-semibold text-[var(--text)]">
                    {sc.name}
                  </span>
                  {sc.isPassed && (
                    <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 inline-flex items-center gap-0.5">
                      <Check size={10} />
                      {sc.status || "ناجح"}
                    </span>
                  )}
                  {sc.isFailed && (
                    <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20">
                      {sc.status || "راسب"}
                    </span>
                  )}
                  {sc.isRegistered && (
                    <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20">
                      {sc.status || "مسجل حالياً"}
                    </span>
                  )}
                </div>

                <div className="text-[12px] text-[var(--text-2)] tabular-nums flex items-center gap-2 mt-1">
                  <span dir="ltr" className="font-mono text-[11px]">
                    {sc.code}
                  </span>
                  <span>•</span>
                  <span>{sc.credits} س.م</span>
                  <span>•</span>
                  {activeTranscriptRecord.isCurrentOrInProgress ? (
                    <span className="text-blue-700 dark:text-blue-300 inline-flex items-center gap-0.5 text-[11px]">
                      <Clock size={11} />
                      قيد الدراسة حالياً
                    </span>
                  ) : (
                    <span className="text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-0.5 text-[11px]">
                      <CheckCircle2 size={11} />
                      معتمد في كشف العلامات
                    </span>
                  )}
                </div>
              </div>

              <div className="shrink-0 text-left">
                {sc.grade !== null &&
                typeof sc.grade === "number" &&
                sc.grade >= 0 ? (
                  <div className="flex flex-col items-end">
                    <span
                      className={cn(
                        "text-[16px] font-black tabular-nums privacy-sensitive",
                        sc.grade >= 60
                          ? "text-emerald-700 dark:text-emerald-300"
                          : "text-amber-700 dark:text-amber-300",
                      )}
                    >
                      {sc.grade}
                    </span>
                    <span className="text-[10.5px] text-[var(--text-2)]">
                      علامة رسمية
                    </span>
                  </div>
                ) : (
                  <span
                    className={cn(
                      "text-[12px] font-bold px-2 py-1 rounded border",
                      activeTranscriptRecord.isCurrentOrInProgress
                        ? "text-blue-700 dark:text-blue-300 bg-blue-500/10 border-blue-500/20"
                        : "text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/20",
                    )}
                  >
                    {activeTranscriptRecord.isCurrentOrInProgress
                      ? "قيد الدراسة"
                      : sc.grade === -1
                        ? "معفى"
                        : sc.status || "محتسب"}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="p-4 border-t border-[var(--line)] bg-[var(--sunken)]/60 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="text-[12px] text-[var(--text-2)] flex items-center gap-1.5">
            <CheckCircle2
              size={13}
              className="text-emerald-700 dark:text-emerald-300 shrink-0"
            />
            <span>بيانات رسمية مستخرجة من بوابة خضوري الإلكترونية</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setCurrentPlanningSemester(upcomingPlanningSemester);
              showToast(
                `تم الانتقال إلى فصل التخطيط (${upcomingPlanningSemester})`,
              );
            }}
            className="px-4 py-2 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] rounded-[var(--r-control)] font-semibold text-[13px] flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <CalendarRange size={14} />
            <span>تخطيط {upcomingPlanningSemester}</span>
          </button>
        </div>
      </section>
    </div>
  );
};
