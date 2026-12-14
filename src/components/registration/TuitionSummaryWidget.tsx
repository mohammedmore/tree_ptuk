import React, { useId } from "react";
import { Calculator } from "lucide-react";
import type {
  TuitionConfig,
  TuitionCalculationResult,
} from "../../core/semesterRegistration";
import { TuitionCalculator } from "../../core/tuitionCalculator";
import { BaseModal } from "../common/BaseModal";

export interface TuitionSummaryWidgetProps {
  isOpen: boolean;
  onClose: () => void;
  planTitle: string;
  totalCredits: number;
  detailedTuition: TuitionCalculationResult;
  studentBalance: number | string | null | undefined;
  tuitionConfig: TuitionConfig;
  setTuitionConfig: React.Dispatch<React.SetStateAction<TuitionConfig>>;
  onOpenModal?: () => void;
  formatDisplayBalance: (val: any) => string;
}

export function parseTuitionNumericInput(
  raw: string,
  fallback: number,
  min = 0,
): number {
  if (raw.trim() === "") return 0;
  const val = Number(raw);
  return Number.isFinite(val) && val >= min ? val : fallback;
}

export const TuitionSummaryWidget: React.FC<TuitionSummaryWidgetProps> = ({
  isOpen,
  onClose,
  planTitle,
  totalCredits,
  detailedTuition,
  studentBalance,
  tuitionConfig,
  setTuitionConfig,
  formatDisplayBalance,
}) => {
  const hourlyRateInputId = useId();
  const fixedFeesInputId = useId();

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="max-w-lg"
      dir="rtl"
      title={
        <span className="flex items-center gap-2 text-base font-bold text-[var(--text)]">
          <Calculator
            size={18}
            className="text-emerald-700 dark:text-emerald-400"
            aria-hidden="true"
          />
          <span>حاسبة الرسوم المتوقعة للفصل</span>
        </span>
      }
      bodyClassName="p-5 space-y-4 overflow-y-auto flex-1 custom-scrollbar"
    >
      <div className="p-3.5 rounded-[var(--r-surface)] bg-[var(--sunken)]/50 border border-[var(--line)] space-y-2 text-xs">
        <div className="flex justify-between items-center">
          <span className="text-[var(--text-2)]">
            الساعات المعتمدة في {planTitle}:
          </span>
          <span className="font-bold text-sm text-[var(--text)]">
            {totalCredits} ساعة
          </span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-[var(--text-2)]">
            تكلفة الساعات ({totalCredits} × {detailedTuition.hourlyRate} د.أ):
          </span>
          <span className="font-bold text-sm text-[var(--text)]">
            {detailedTuition.creditsCostJOD} دينار (~
            {detailedTuition.creditsCostILS} شيكل)
          </span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-[var(--text-2)]">
            رسوم التسجيل والخدمات الثابتة:
          </span>
          <span className="font-bold text-sm text-[var(--text)]">
            {detailedTuition.fixedFees} دينار (~
            {Math.round(
              detailedTuition.fixedFees * tuitionConfig.exchangeRate,
            )}{" "}
            شيكل)
          </span>
        </div>
        <div className="border-t border-[var(--line)] pt-2 flex justify-between items-center text-sm">
          <span className="font-bold text-[var(--text)]">
            إجمالي الرسوم المقدرة:
          </span>
          <span className="font-bold text-base text-emerald-700 dark:text-emerald-400">
            {detailedTuition.totalJOD} دينار أردني ({detailedTuition.totalILS}{" "}
            شيكل)
          </span>
        </div>
      </div>

      {/* Comparison with student balance */}
      <div className="p-3 rounded-[var(--r-surface)] bg-indigo-500/5 border border-indigo-500/20 text-xs space-y-1">
        <div className="flex justify-between">
          <span className="text-[var(--text-2)]">
            رصيدك المالي المتاح في حسابك الجامعي:
          </span>
          <span className="font-mono font-bold text-[var(--text)] privacy-sensitive">
            {formatDisplayBalance(studentBalance)}
          </span>
        </div>
        <p className="text-[11px] text-[var(--text-2)] leading-relaxed">
          يُنصح بسداد الرسوم عبر القنوات المعتمدة قبل موعد فتح التسجيل بوقت كافٍ
          لضمان تغطية الرصيد وتفادي رفض المواد.
        </p>
      </div>

      {/* Config Inputs */}
      <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
        <div className="space-y-1">
          <label
            htmlFor={hourlyRateInputId}
            className="text-[var(--text-2)] font-semibold block"
          >
            سعر الساعة المعتمدة (دينار):
          </label>
          <input
            id={hourlyRateInputId}
            type="number"
            min={0}
            max={150}
            value={tuitionConfig.hourlyRate}
            onChange={(e) => {
              const nextVal = parseTuitionNumericInput(
                e.target.value,
                TuitionCalculator.DEFAULT_DETAILED_HOURLY_RATE,
                0,
              );
              setTuitionConfig((p) => ({
                ...p,
                hourlyRate: nextVal,
              }));
            }}
            className="w-full h-9 px-3 rounded-xl bg-[var(--sunken)] border border-[var(--line-control)] text-[var(--text)] font-mono text-xs focus:outline-none focus:border-[var(--accent)]"
          />
        </div>
        <div className="space-y-1">
          <label
            htmlFor={fixedFeesInputId}
            className="text-[var(--text-2)] font-semibold block"
          >
            الرسوم الثابتة للفصل (دينار):
          </label>
          <input
            id={fixedFeesInputId}
            type="number"
            min={0}
            max={200}
            value={tuitionConfig.fixedFees}
            onChange={(e) => {
              const nextVal = parseTuitionNumericInput(
                e.target.value,
                TuitionCalculator.OFFICIAL_FIXED_TOTAL_JOD,
                0,
              );
              setTuitionConfig((p) => ({
                ...p,
                fixedFees: nextVal,
              }));
            }}
            className="w-full h-9 px-3 rounded-xl bg-[var(--sunken)] border border-[var(--line-control)] text-[var(--text)] font-mono text-xs focus:outline-none focus:border-[var(--accent)]"
          />
        </div>
      </div>

      <div className="pt-2 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-xl text-xs font-bold bg-[var(--accent)] text-[var(--text-on-accent)] hover:opacity-90 cursor-pointer"
        >
          إغلاق
        </button>
      </div>
    </BaseModal>
  );
};
