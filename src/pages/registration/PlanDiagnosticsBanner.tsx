import React from "react";
import { AlertTriangle, Award, ShieldAlert } from "lucide-react";
import type { PlanDiagnostic } from "../../core/semesterRegistration";
import { cn } from "../../utils";

export interface PlanDiagnosticsBannerProps {
  allDiagnostics: PlanDiagnostic[];
  isHonorStudent: boolean;
  isSummerSemester: boolean;
  totalCredits: number;
  studentGPA: number;
  hasAcademicWarning: boolean;
}

export const PlanDiagnosticsBanner: React.FC<PlanDiagnosticsBannerProps> = ({
  allDiagnostics,
  isHonorStudent,
  isSummerSemester,
  totalCredits,
  studentGPA,
  hasAcademicWarning,
}) => (
  <>
    {allDiagnostics.length > 0 && (
      <div className="space-y-2">
        {allDiagnostics.map((diag, idx) => (
          <div
            key={idx}
            className={cn(
              "p-3.5 rounded-[8px] border flex items-start gap-3 text-xs leading-relaxed",
              diag.type === "error"
                ? "bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300"
                : diag.type === "warning"
                  ? "bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300"
                  : "bg-[var(--accent-soft)] border-[var(--line-control)] text-[var(--accent)]",
            )}
          >
            {diag.type === "error" ? (
              <ShieldAlert
                size={18}
                className="shrink-0 mt-0.5 text-red-700 dark:text-red-400"
                aria-hidden="true"
              />
            ) : (
              <AlertTriangle
                size={18}
                className="shrink-0 mt-0.5 text-amber-700 dark:text-amber-400"
                aria-hidden="true"
              />
            )}
            <div className="space-y-0.5 flex-1">
              <p className="font-bold text-sm">{diag.title}</p>
              <p>{diag.detail}</p>
              {diag.suggestedAction && (
                <p className="font-semibold text-[11px] underline pt-1">
                  الحل المقترح: {diag.suggestedAction}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    )}

    {isHonorStudent && !isSummerSemester && totalCredits < 15 && (
      <div className="p-4 rounded-3xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3 text-xs text-amber-800 dark:text-amber-200">
        <Award
          size={18}
          className="text-amber-700 dark:text-amber-400 shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div className="space-y-1">
          <span className="font-bold text-sm block">
            تنبيه منحة التفوق الأكاديمي (معدلك: {studentGPA.toFixed(1)}%)
          </span>
          <p className="leading-relaxed text-xs text-amber-800 dark:text-amber-300">
            أنظمة جامعة فلسطين التقنية - خضوري تشترط تسجيل{" "}
            <strong>15 ساعة معتمدة كحد أدنى</strong> في الفصل العادي لتكون مؤهلاً
            لمنحة التفوق الفصلي (إعفاء 50% أو 100% من الرسوم). خطتك الحالية
            تحتوي على <strong>{totalCredits} ساعة فقط</strong>.
          </p>
        </div>
      </div>
    )}

    {(hasAcademicWarning || (studentGPA > 0 && studentGPA < 60)) &&
      !isSummerSemester && (
        <div
          className={cn(
            "p-4 rounded-3xl border flex items-start gap-3 text-xs",
            totalCredits > 14
              ? "bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200"
              : "bg-blue-500/10 border-blue-500/30 text-blue-800 dark:text-blue-200",
          )}
        >
          <ShieldAlert
            size={18}
            className={cn(
              "shrink-0 mt-0.5",
              totalCredits > 14
                ? "text-rose-700 dark:text-rose-400"
                : "text-blue-700 dark:text-blue-400",
            )}
            aria-hidden="true"
          />
          <div className="space-y-1">
            <span className="font-bold text-sm block">
              توجيه أكاديمي: الحد الأقصى للتسجيل للطلبة تحت الإنذار (14 ساعة)
            </span>
            <p className="leading-relaxed text-xs">
              {totalCredits > 14
                ? `لقد تجاوزت الحد الأقصى للتسجيل تحت الإنذار (${totalCredits} ساعة من أصل 14). يلزم تخفيض الساعات لتتمكن من اعتماد التسجيل في البوابة.`
                : "أنت تحت الإنذار الأكاديمي (معدلك أقل من 60%). ركز على تسجيل وإعادة المساقات الراسبة ذات الساعات الأعلى لرفع معدلك التراكمي في أسرع وقت."}
            </p>
          </div>
        </div>
      )}
  </>
);
