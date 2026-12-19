import React from "react";
import {
  BookOpen,
  Award,
  AlertTriangle,
  GraduationCap,
  Eye,
  EyeOff,
  X,
  ChevronDown,
  ChevronUp,
  HelpCircle,
} from "lucide-react";
import type { AcademicStandingInfo } from "../../core/courseProgress";
import type { DistinctionInfo } from "./gpaUtils";
import { cn } from "../../utils";

interface GpaHeaderAndStandingProps {
  activeMajorName?: string;
  onSelectMajor?: () => void;
  showGradingGuide: boolean;
  onToggleGradingGuide: () => void;
  isPrivacyMasked: boolean;
  onTogglePrivacyMask: () => void;
  standingInfo: AcademicStandingInfo;
  distinctionInfo: DistinctionInfo;
}

export const GpaHeaderAndStanding: React.FC<GpaHeaderAndStandingProps> = ({
  activeMajorName,
  onSelectMajor,
  showGradingGuide,
  onToggleGradingGuide,
  isPrivacyMasked,
  onTogglePrivacyMask,
  standingInfo,
  distinctionInfo,
}) => {
  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--line)] pb-4">
        <div>
          <h1 className="text-[var(--fs-xl)] font-title text-[var(--text)] m-0">
            المعدل والدرجات
          </h1>
          {activeMajorName && (
            <p className="text-[13px] text-[var(--text-2)] mt-1 mb-0">
              {onSelectMajor ? (
                <button
                  type="button"
                  onClick={onSelectMajor}
                  className="p-0 bg-transparent border-0 text-[var(--text-2)] hover:text-[var(--text)] hover:underline cursor-pointer"
                >
                  التخصص: {activeMajorName}
                </button>
              ) : (
                `التخصص: ${activeMajorName}`
              )}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            aria-expanded={showGradingGuide}
            onClick={onToggleGradingGuide}
            className={cn(
              "px-3 py-1.5 rounded-[var(--r-control)] border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all",
              showGradingGuide
                ? "bg-[var(--accent)]/15 border-[var(--accent)] text-[var(--accent)]"
                : "border-[var(--line-control)] bg-[var(--surface)] text-[var(--text-2)] hover:bg-[var(--sunken)]",
            )}
            title="عرض دليل احتساب المعدلات ونظام الدرجات المئوي لجامعة خضوري"
          >
            <HelpCircle size={14} aria-hidden="true" />
            <span>دليل نظام الدرجات (خضوري)</span>
            {showGradingGuide ? (
              <ChevronUp size={13} aria-hidden="true" />
            ) : (
              <ChevronDown size={13} aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onTogglePrivacyMask}
            aria-pressed={isPrivacyMasked}
            aria-label={
              isPrivacyMasked
                ? "إظهار المعدل والدرجات"
                : "إخفاء وتمويه المعدل والدرجات"
            }
            className={cn(
              "px-3 py-1.5 rounded-[var(--r-control)] border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all self-start sm:self-auto",
              isPrivacyMasked
                ? "bg-amber-500/10 border-amber-500/40 text-amber-800 dark:text-amber-300"
                : "border-[var(--line-control)] bg-[var(--surface)] text-[var(--text-2)] hover:bg-[var(--sunken)]",
            )}
            title="وضع الخصوصية: إخفاء وتمويه المعدل والدرجات عند التواجد في الأماكن العامة"
          >
            {isPrivacyMasked ? (
              <EyeOff size={14} aria-hidden="true" />
            ) : (
              <Eye size={14} aria-hidden="true" />
            )}
            <span>
              {isPrivacyMasked ? "إلغاء تمويه الدرجات" : "وضع الخصوصية (تمويه)"}
            </span>
          </button>
        </div>
      </div>

      {showGradingGuide && (
        <section
          aria-label="دليل نظام الدرجات والمعدلات في جامعة خضوري"
          className="p-4 sm:p-5 rounded-[var(--r-surface)] bg-[var(--surface)] border border-[var(--accent)]/30 shadow-sm space-y-3 animate-in fade-in duration-150"
        >
          <div className="flex items-center justify-between pb-2 border-b border-[var(--line)]">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[var(--accent)]/10 text-[var(--accent)] flex items-center justify-center">
                <BookOpen size={16} aria-hidden="true" />
              </div>
              <h2 className="text-sm sm:text-base font-bold text-[var(--text)] m-0">
                دليل نظام الدرجات والمعدلات - جامعة فلسطين التقنية (خضوري)
              </h2>
            </div>
            <button
              type="button"
              onClick={onToggleGradingGuide}
              aria-label="إغلاق دليل نظام الدرجات"
              className="p-1 rounded-lg text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-[8px] bg-[var(--sunken)] border border-[var(--line)] space-y-1">
              <span className="font-bold text-[var(--text)] block text-[13px]">
                سلم الدرجات والنجاح
              </span>
              <p className="text-[var(--text-2)] leading-relaxed m-0">
                • العلامات من <strong>0 إلى 100%</strong>.<br />• علامة النجاح
                في أي مساق: <strong>50%</strong>.<br />• العلامة الأقل من 50 تُعد
                رسوباً وتدخل في المعدل حتى إعادتها.
              </p>
            </div>

            <div className="p-3 rounded-[8px] bg-[var(--sunken)] border border-[var(--line)] space-y-1">
              <span className="font-bold text-[var(--text)] block text-[13px]">
                عتبة الأمان والإنذار
              </span>
              <p className="text-[var(--text-2)] leading-relaxed m-0">
                • الحد الأدنى للمعدل التراكمي للسلامة والتخرج:{" "}
                <strong>60.00%</strong>.<br />• هبوط التراكمي دون 60% يضع الطالب
                تحت <strong>الإنذار الأكاديمي</strong> ويقيد الساعات بـ 14 ساعة
                كحد أقصى.
              </p>
            </div>

            <div className="p-3 rounded-[8px] bg-[var(--sunken)] border border-[var(--line)] space-y-1">
              <span className="font-bold text-[var(--text)] block text-[13px]">
                إعادة المساقات والاستدراك
              </span>
              <p className="text-[var(--text-2)] leading-relaxed m-0">
                • إعادة مساق يستبدل العلامة السابقة في بسط المعدل مباشرة دون
                مضاعفة الساعات.
                <br />• المواد الاستدراكية (إنجليزي):{" "}
                <strong>ناجح/راسب (Pass/Fail)</strong> لا تدخل في احتساب المعدل
                التراكمي.
              </p>
            </div>

            <div className="p-3 rounded-[8px] bg-[var(--sunken)] border border-[var(--line)] space-y-1">
              <span className="font-bold text-[var(--text)] block text-[13px]">
                المنح ومراتب الشرف
              </span>
              <p className="text-[var(--text-2)] leading-relaxed m-0">
                • منحة التفوق: <strong>85% (نصف منحة)</strong> و{" "}
                <strong>90% (منحة كاملة)</strong> بشرط تسجيل 15 ساعة فصلياً.
                <br />• مراتب الشرف عند التخرج:{" "}
                <strong>الأولى (&gt;= 90%)</strong> و{" "}
                <strong>الثانية (&gt;= 85%)</strong> بشرط عدم الرسوب في أي مساق.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Academic Standing & Senior Readiness Banner */}
      <div
        className={`p-4 rounded-[8px] border flex flex-wrap items-center justify-between gap-3 ${
          standingInfo.isWarning
            ? "bg-[var(--danger-soft)] border-[var(--danger)]/30 text-[var(--danger)]"
            : standingInfo.isWarningZone
              ? "bg-[var(--warn-soft)] border-[var(--warn)]/30 text-[var(--warn)]"
              : "bg-[var(--surface)] border-[var(--line)] text-[var(--text)]"
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-[8px] bg-[var(--surface)] border border-[var(--line)]">
            {standingInfo.isWarning ? (
              <AlertTriangle
                size={20}
                className="text-[var(--danger)]"
                aria-hidden="true"
              />
            ) : standingInfo.isHonor ? (
              <Award
                size={20}
                className="text-[var(--warn)]"
                aria-hidden="true"
              />
            ) : (
              <GraduationCap
                size={20}
                className="text-[var(--accent)]"
                aria-hidden="true"
              />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-[14px]">
                الحالة الأكاديمية: {standingInfo.standingText}
              </span>
              {standingInfo.isHonor && (
                <span className="px-2 py-0.5 text-[11px] font-bold bg-[var(--warn-soft)] text-[var(--warn)] rounded-[6px]">
                  شرف أكاديمي
                </span>
              )}
              {standingInfo.scholarshipTier !== "none" && (
                <span
                  className={cn(
                    "px-2 py-0.5 text-[11px] font-bold rounded-[6px] border",
                    standingInfo.scholarshipTier === "full"
                      ? "bg-[var(--warn-soft)] text-[var(--warn)] border-[var(--warn)]/30"
                      : standingInfo.scholarshipTier === "partial"
                        ? "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/30"
                        : "bg-[var(--sunken)] text-[var(--text-2)] border-[var(--line)]",
                  )}
                  title="متابعة استمرار شروط منحة التفوق الأكاديمي"
                >
                  {standingInfo.scholarshipLabel}
                </span>
              )}
              {distinctionInfo.isFirstClass && (
                <span className="px-2.5 py-0.5 text-[11px] font-bold bg-[var(--warn-soft)] text-[var(--warn)] border border-[var(--warn)]/40 rounded-[6px] flex items-center gap-1">
                  <Award
                    size={12}
                    className="text-[var(--warn)]"
                    aria-hidden="true"
                  />
                  <span>مرتبة الشرف الأولى (تراكمي 90%+ وسجل ناصع)</span>
                </span>
              )}
              {distinctionInfo.isSecondClass && (
                <span className="px-2.5 py-0.5 text-[11px] font-bold bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/30 rounded-[6px] flex items-center gap-1">
                  <Award
                    size={12}
                    className="text-[var(--accent)]"
                    aria-hidden="true"
                  />
                  <span>مرتبة الشرف الثانية (تراكمي 85%+ وسجل ناصع)</span>
                </span>
              )}
              {distinctionInfo.isHonorGPAWithoutHonorsStatus && (
                <span
                  className="px-2 py-0.5 text-[11px] font-medium bg-[var(--warn-soft)] text-[var(--warn)] border border-[var(--warn)]/25 rounded-[6px]"
                  title="وفقاً للمادة 32 من تعليمات الجامعة، لا تمنح مرتبة الشرف لمن رسب في أي مساق خلال دراسته"
                >
                  معدل امتياز (لا تنطبق مرتبة الشرف لسابقة رسوب)
                </span>
              )}
            </div>
            <p className="text-[12px] mt-0.5 mb-0">
              {standingInfo.isWarning
                ? "تنبيه: معدلك التراكمي أقل من 60%. احرص على رفع علاماتك لتجنب صدور إنذار أكاديمي."
                : standingInfo.isWarningZone
                  ? "تنبيه حذر: معدلك التراكمي قريب من حد الإنذار (60%). استغل أدوات التوقع أدناه لتحسينه."
                  : "سجلك الأكاديمي ضمن النطاق الآمن. استمر في التميز الدراسي!"}
              {distinctionInfo.minSemesterGPAFor85 !== null && (
                <span className="inline-block mr-2 font-semibold text-emerald-700 dark:text-emerald-300">
                  • هامش الأمان: أقل معدل فصلي في 15 ساعة للحفاظ على تفوقك فوق
                  85% هو {distinctionInfo.minSemesterGPAFor85}%
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="text-end text-[12px] tabular-nums space-y-1">
          <span className="block font-medium">
            مشروع التخرج:{" "}
            {standingInfo.canRegisterGradProject ? (
              <strong className="text-emerald-700 dark:text-emerald-300 font-bold">
                متاح للتسجيل
              </strong>
            ) : (
              <span className="text-[var(--text-2)]">
                متبقي {standingInfo.creditsToGradProject} ساعة لفتحه
              </span>
            )}
          </span>
          <span className="block font-medium">
            التدريب الميداني:{" "}
            {standingInfo.canRegisterFieldTraining ? (
              <strong className="text-emerald-700 dark:text-emerald-300 font-bold">
                متاح للتسجيل
              </strong>
            ) : (
              <span className="text-[var(--text-2)]">
                متبقي {standingInfo.creditsToFieldTraining} ساعة لفتحه
              </span>
            )}
          </span>
        </div>
      </div>
    </>
  );
};
