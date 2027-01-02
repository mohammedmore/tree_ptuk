import React from "react";
import { Target, TrendingUp, AlertTriangle, ShieldAlert } from "lucide-react";
import type {
  TargetGPAResult,
  RetakeRecommendation,
} from "../../core/courseProgress";
import type { ProbationRecoveryAnalysis } from "./gpaUtils";
import { cn } from "../../utils";

interface GpaToolsAndSummaryProps {
  probationRecoveryAnalysis: ProbationRecoveryAnalysis;
  probationPlannedCredits: number;
  onChangeProbationCredits: (credits: number) => void;
  retakeRecommendations: RetakeRecommendation[];
  onAddWhatIfCourse: (courseId: string, defaultGrade?: number) => void;
  targetGPAInput: string;
  onChangeTargetGPAInput: (val: string) => void;
  onBlurTargetGPAInput: () => void;
  targetAnalysis: TargetGPAResult;
  remainingCredits: number;
  gradedCredits: number;
  cumulativeGPA: number;
  projectedGPA: number;
  earnedCredits: number;
  projectedCredits: number;
  effectiveTotalCredits: number;
}

export const GpaToolsAndSummary: React.FC<GpaToolsAndSummaryProps> = ({
  probationRecoveryAnalysis,
  probationPlannedCredits,
  onChangeProbationCredits,
  retakeRecommendations,
  onAddWhatIfCourse,
  targetGPAInput,
  onChangeTargetGPAInput,
  onBlurTargetGPAInput,
  targetAnalysis,
  remainingCredits,
  gradedCredits,
  cumulativeGPA,
  projectedGPA,
  earnedCredits,
  projectedCredits,
  effectiveTotalCredits,
}) => {
  const projectedDeltaCredits = projectedCredits - earnedCredits;

  return (
    <>
      {/* Smart Tools: Probation Recovery + Target GPA Calculator + Retake Optimizer */}
      <div className="grid grid-cols-1 md:grid-cols-2 items-start gap-4">
        {probationRecoveryAnalysis.isUnderWarning && (
          <div className="col-span-1 md:col-span-2 p-4 rounded-[var(--r-control)] bg-rose-500/5 border border-rose-500/30 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-500/20 pb-2.5">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-md bg-rose-500/15 text-rose-700 dark:text-rose-300">
                  <ShieldAlert size={18} aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--text)] m-0">
                    حاسبة النجاة من الإنذار الأكاديمي (الخطة الفصلية المباشرة)
                  </h3>
                  <p className="text-[11px] text-[var(--text-2)] m-0">
                    حساب واقعي للمعدل الفصلي المطلوب في ساعاتك المسجلة القادمة
                    لعبور 60.00% وإلغاء الإنذار
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 bg-[var(--sunken)] p-1 rounded-xl border border-[var(--line-control)] text-xs">
                <span className="text-[11px] text-[var(--text-2)] px-1 font-medium">
                  الساعات المسجلة:
                </span>
                {[12, 13, 14].map((hours) => (
                  <button
                    key={hours}
                    type="button"
                    aria-pressed={probationPlannedCredits === hours}
                    onClick={() => onChangeProbationCredits(hours)}
                    className={cn(
                      "px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer",
                      probationPlannedCredits === hours
                        ? "bg-rose-700 text-white shadow-2xs"
                        : "text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--line-control)]",
                    )}
                  >
                    {hours} س
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--line)] space-y-1">
                <span className="text-[var(--text-2)] block text-[11px]">
                  المعدل الفصلي المطلوب في ({probationPlannedCredits} ساعة):
                </span>
                <span
                  className={cn(
                    "text-xl font-bold tabular-nums block",
                    !probationRecoveryAnalysis.isPossible
                      ? "text-rose-700 dark:text-rose-300"
                      : probationRecoveryAnalysis.requiredSemesterGPA > 75
                        ? "text-amber-800 dark:text-amber-300"
                        : "text-emerald-700 dark:text-emerald-300",
                  )}
                  dir="ltr"
                >
                  {probationRecoveryAnalysis.requiredSemesterGPA}%
                </span>
                <span className="text-[10px] text-[var(--text-2)]">
                  للخروج إلى 60.00% تراكمي
                </span>
              </div>

              <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--line)] space-y-1">
                <span className="text-[var(--text-2)] block text-[11px]">
                  درجة الصعوبة الأكاديمية:
                </span>
                <span
                  className={cn(
                    "inline-block px-2 py-0.5 rounded-md font-bold text-xs mt-1 border",
                    !probationRecoveryAnalysis.isPossible
                      ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
                      : probationRecoveryAnalysis.difficulty === "easy"
                        ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30"
                        : "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30",
                  )}
                >
                  {probationRecoveryAnalysis.difficultyLabel}
                </span>
                <p className="text-[10px] text-[var(--text-2)] pt-1 m-0">
                  {probationRecoveryAnalysis.isPossible
                    ? "متاح التحقيق خلال هذا الفصل بانتظام."
                    : "يلزم استبدال المواد الراسبة بدلاً من مواد جديدة فقط."}
                </p>
              </div>

              <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--line)] space-y-1">
                <span className="text-[var(--text-2)] block text-[11px]">
                  خطة النجاة والإنقاذ السريع:
                </span>
                <p className="text-[11px] text-[var(--text-2)] leading-relaxed m-0">
                  {probationRecoveryAnalysis.isPossible ? (
                    <>
                      تحقيق{" "}
                      <strong>
                        {probationRecoveryAnalysis.requiredSemesterGPA}%
                      </strong>{" "}
                      في مواد الفصل الجديد يرفع معدلك فوق 60%.
                    </>
                  ) : (
                    <strong className="text-rose-700 dark:text-rose-300">
                      إعادة المساقات الراسبة ترفع المعدل أسرع بكثير دون زيادة
                      ساعات المقام!
                    </strong>
                  )}
                </p>
                {retakeRecommendations.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const top = retakeRecommendations[0];
                      if (top) onAddWhatIfCourse(top.course.id, 75);
                    }}
                    className="text-[11px] font-bold text-rose-700 dark:text-rose-300 hover:underline pt-1 block cursor-pointer"
                  >
                    + تجربة إعادة أفضل مادة (
                    {retakeRecommendations[0]?.course.name})
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Target GPA Simulator */}
        <div className="self-start h-fit p-3 rounded-[var(--r-control)] bg-[var(--surface)] border border-[var(--line)] shadow-sm space-y-2">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-md bg-[var(--accent)]/10 text-[var(--accent)]">
                <Target size={16} aria-hidden="true" />
              </div>
              <h3 className="text-[13px] font-bold text-[var(--text)] m-0">
                محاكي المعدل المستهدف
              </h3>
            </div>
            <p className="text-[11px] text-[var(--text-2)] m-0">
              حدد المعدل الذي تطمح إليه، وسيحسب النظام أقل معدل تحتاجه في
              الساعات المتبقية ({remainingCredits} س):
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="target-gpa-input"
                className="text-[11px] text-[var(--text-2)] font-medium"
              >
                المعدل المستهدف
              </label>
              <input
                id="target-gpa-input"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={targetGPAInput}
                onChange={(event) =>
                  onChangeTargetGPAInput(event.currentTarget.value)
                }
                onBlur={onBlurTargetGPAInput}
                className="h-7 w-20 px-2 text-center text-[12px] font-bold tabular-nums rounded-[var(--r-control)] bg-[var(--surface)] border border-[var(--line-control)] text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                aria-label="المعدل المستهدف عند التخرج من 60 إلى 95"
              />
            </div>

            <div className="p-1.5 rounded-lg bg-[var(--sunken)] flex items-center justify-between gap-2 text-[11px]">
              <div>
                <span className="text-[var(--text-2)] block text-[10px]">
                  المعدل المطلوب في الساعات المتبقية:
                </span>
                <span
                  className={`text-[14px] font-bold tabular-nums ${
                    !targetAnalysis.isPossible
                      ? "text-rose-700 dark:text-rose-300"
                      : targetAnalysis.requiredRemainingGPA > 80
                        ? "text-amber-800 dark:text-amber-300"
                        : "text-emerald-700 dark:text-emerald-300"
                  }`}
                  dir="ltr"
                >
                  {targetAnalysis.requiredRemainingGPA}%
                </span>
              </div>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                  !targetAnalysis.isPossible
                    ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20"
                    : targetAnalysis.difficulty === "easy"
                      ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20"
                      : "bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/20"
                }`}
              >
                {targetAnalysis.difficultyLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Retake Optimizer */}
        <div className="p-4 rounded-[var(--r-control)] bg-[var(--surface)] border border-[var(--line)] shadow-sm space-y-2.5 flex flex-col justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                  <TrendingUp size={16} aria-hidden="true" />
                </div>
                <h3 className="text-[14px] font-bold text-[var(--text)] m-0">
                  محلل أفضل المواد للإعادة
                </h3>
              </div>
              {retakeRecommendations.length > 0 && (
                <span className="text-[11px] font-semibold text-[var(--text-2)] bg-[var(--sunken)] px-2 py-0.5 rounded-full">
                  {retakeRecommendations.length} مقترحة
                </span>
              )}
            </div>
            <p className="text-[12px] text-[var(--text-2)] m-0">
              المساقات الأكاديمية التي تمنح معدلك التراكمي أكبر قفزة ممكنة عند
              إعادتها (إعادة مادة 3 س بدرجة 75 بدلاً من 45 يرفع معدلك التراكمي
              بمقدار +{((30 * 3) / Math.max(gradedCredits, 1)).toFixed(1)}% دون
              زيادة ساعات المقام):
            </p>
          </div>

          {retakeRecommendations.length === 0 ? (
            <div className="p-4 text-center text-[12px] text-[var(--text-2)] bg-[var(--sunken)] rounded-lg">
              لا توجد مواد مقترحة للإعادة حالياً تحقق زيادة في المعدل تفوق 0.1%
              (درجاتك مرتفعة أو فارق التحسين أقل من 0.1%).
            </div>
          ) : (
            <div className="space-y-1.5">
              <div
                aria-label="قائمة المواد المقترحة للإعادة"
                className="max-h-[160px] sm:max-h-[220px] overflow-y-auto space-y-1.5 pr-1 pl-0.5 overscroll-contain"
              >
                {retakeRecommendations.map((rec) => (
                  <button
                    key={rec.course.id}
                    type="button"
                    onClick={() => onAddWhatIfCourse(rec.course.id, 85)}
                    className="w-full text-right p-2 sm:p-2.5 rounded-xl bg-[var(--sunken)] hover:bg-[var(--accent-soft)] hover:border-[var(--accent)] border border-transparent flex items-center justify-between gap-2 text-[12px] cursor-pointer transition-all group shadow-2xs"
                    title="انقر لتجربة إعادة هذه المادة بعلامة 85 في التوقع"
                  >
                    <div>
                      <span className="font-bold text-[var(--text)] group-hover:text-[var(--accent)] block text-[12px] sm:text-[13px] transition-colors leading-tight">
                        {rec.course.name}
                      </span>
                      <span className="text-[var(--text-2)] text-[10px] sm:text-[11px]">
                        علامتك الحالية: {rec.currentGrade} | ساعاتها:{" "}
                        {rec.course.credits}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-lg font-bold text-[10px] sm:text-[11px] bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20 group-hover:bg-emerald-700 group-hover:text-white transition-colors">
                        +{rec.potentialGpaBoost}% قفزة
                      </span>
                    </div>
                  </button>
                ))}
              </div>
              {retakeRecommendations.length > 3 && (
                <p className="text-[10px] sm:text-[11px] text-[var(--text-2)] text-center m-0 pt-1 border-t border-[var(--line-control)]">
                  مرّر لأسفل داخل القائمة لعرض بقية المواد
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* GPA Summary Cards */}
      <div
        aria-label="ملخص المعدلات"
        className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4"
      >
        <article className="min-w-0 p-5 bg-[var(--surface)] border border-[var(--line)] rounded-2xl shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-bold text-[var(--text-2)]">
              المعدل التراكمي الفعلي
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--sunken)] border border-[var(--line)] text-[11px] text-[var(--text-2)] font-semibold">
              السجل الحالي
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-3.5">
            <span className="text-[var(--fs-figure)] font-bold text-[var(--text)] tabular-nums leading-none privacy-sensitive tracking-tight">
              <span dir="ltr">
                {cumulativeGPA > 0 ? `${cumulativeGPA.toFixed(2)}%` : "0.00%"}
              </span>
            </span>
          </div>
          <div
            className="mt-4 w-full bg-[var(--sunken)] border border-[var(--line)] h-2 rounded-full overflow-hidden"
            role="progressbar"
            aria-label="نسبة المعدل التراكمي الفعلي"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.min(100, Math.max(0, cumulativeGPA))}
          >
            <div
              className="bg-[var(--accent)] h-full rounded-full transition-[width] duration-300"
              style={{ width: `${Math.min(100, Math.max(0, cumulativeGPA))}%` }}
            />
          </div>
          <p className="text-[12.5px] text-[var(--text-2)] tabular-nums mt-2.5 m-0">
            <strong className="text-[var(--text)]">{earnedCredits}</strong> من
            أصل {effectiveTotalCredits} ساعة منجزة ({remainingCredits} ساعة
            متبقية)
          </p>
        </article>

        <article className="min-w-0 p-5 bg-[var(--surface)] border border-[var(--line)] rounded-2xl shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-bold text-[var(--text-2)]">
              المعدل المتوقع
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] border border-[var(--accent)]/25 text-[11px] text-[var(--accent)] font-semibold">
              حسب محاكي «ماذا لو»
            </span>
          </div>
          <div className="flex items-baseline gap-2.5 mt-3.5 flex-wrap">
            <span className="text-[var(--fs-figure)] font-bold text-[var(--accent)] tabular-nums leading-none privacy-sensitive tracking-tight">
              <span dir="ltr">
                {projectedGPA > 0 ? `${projectedGPA.toFixed(2)}%` : "0.00%"}
              </span>
            </span>
            {cumulativeGPA > 0 &&
              projectedGPA > 0 &&
              Math.abs(projectedGPA - cumulativeGPA) >= 0.01 && (
                <span
                  dir="ltr"
                  className={cn(
                    "text-[12px] font-bold px-2 py-0.5 rounded-full tabular-nums border",
                    projectedGPA >= cumulativeGPA
                      ? "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/25"
                      : "bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger)]/25",
                  )}
                >
                  {projectedGPA >= cumulativeGPA ? "+" : ""}
                  {(projectedGPA - cumulativeGPA).toFixed(2)}%
                </span>
              )}
          </div>
          <div
            className="mt-4 w-full bg-[var(--sunken)] border border-[var(--line)] h-2 rounded-full overflow-hidden"
            role="progressbar"
            aria-label="نسبة المعدل المتوقع"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.min(100, Math.max(0, projectedGPA))}
          >
            <div
              className="bg-[var(--accent)] h-full rounded-full transition-[width] duration-300"
              style={{
                width: `${Math.min(100, Math.max(0, projectedGPA))}%`,
              }}
            />
          </div>
          <p className="text-[12.5px] text-[var(--text-2)] tabular-nums mt-2.5 m-0">
            <strong className="text-[var(--text)]">{projectedCredits}</strong>{" "}
            ساعة محتسبة إجمالاً
            {projectedDeltaCredits > 0
              ? ` (+${projectedDeltaCredits} ساعة متوقعة)`
              : ""}
          </p>
          {cumulativeGPA >= 85 && projectedGPA < 85 && projectedGPA > 0 && (
            <div className="mt-3 text-[11.5px] font-semibold text-[var(--danger)] bg-[var(--danger-soft)] border border-[var(--danger)]/30 px-3 py-1.5 rounded-xl flex items-center gap-1.5">
              <AlertTriangle
                size={13}
                className="shrink-0"
                aria-hidden="true"
              />
              <span>
                تحذير: المواد التجريبية تخفض المعدل المتوقع عن عتبة منحة التفوق
                (85%).
              </span>
            </div>
          )}
          {cumulativeGPA > 0 && cumulativeGPA < 85 && projectedGPA >= 85 && (
            <div className="mt-3 text-[11.5px] font-semibold text-[var(--accent)] bg-[var(--accent-soft)] border border-[var(--accent)]/30 px-3 py-1.5 rounded-xl flex items-center gap-1.5">
              <TrendingUp size={13} className="shrink-0" aria-hidden="true" />
              <span>
                سيناريو ممتاز: هذه الدرجات تؤهلك للحصول على منحة التفوق
                الأكاديمي (85%+).
              </span>
            </div>
          )}
        </article>
      </div>
    </>
  );
};
