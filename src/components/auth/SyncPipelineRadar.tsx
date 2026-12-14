import React from "react";
import { CheckCircle2, Loader2, Clock, AlertCircle, X } from "lucide-react";

export type SyncStageId = "verify" | "record" | "plan" | "ready";

export interface SyncStep {
  id: SyncStageId;
  order: number;
  title: string;
  shortDesc: string;
}

export const SYNC_PIPELINE_STEPS: SyncStep[] = [
  {
    id: "verify",
    order: 1,
    title: "التحقق من الحساب",
    shortDesc: "الاتصال والتحقق من هوية الحساب",
  },
  {
    id: "record",
    order: 2,
    title: "قراءة السجل الأكاديمي",
    shortDesc: "جلب السجل والعلامات والساعات",
  },
  {
    id: "plan",
    order: 3,
    title: "مطابقة الخطة الدراسية",
    shortDesc: "مطابقة السجل بخطة التخصص",
  },
  {
    id: "ready",
    order: 4,
    title: "جاهز",
    shortDesc: "السجل والخطة جاهزان",
  },
];

interface SyncPipelineRadarProps {
  elapsedSeconds: number;
  activeStepIndex: number;
  statusMessage: string;
  isSuccess?: boolean;
  errorMessage?: string | null;
  onCancel?: () => void;
  onRetry?: () => void;
  onProceedToPlanner?: () => void;
}

export const SyncPipelineRadar: React.FC<SyncPipelineRadarProps> = ({
  elapsedSeconds,
  activeStepIndex,
  statusMessage,
  isSuccess = false,
  errorMessage = null,
  onCancel,
  onRetry,
}) => {
  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const s = secs % 60;
    return `${mins.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  return (
    <div
      className="w-full rounded-[var(--r-surface)] bg-[var(--surface)] border border-[var(--line)] p-4 sm:p-5 text-right select-none space-y-4 shrink-0"
      role="region"
      aria-label="خطوات مزامنة بيانات الطالب"
    >
      {/* Header row: Status, Elapsed time, Cancel */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
        <div className="flex items-center gap-2 min-w-0">
          {errorMessage ? (
            <AlertCircle
              size={16}
              className="text-[var(--danger)] shrink-0"
              aria-hidden="true"
            />
          ) : isSuccess ? (
            <CheckCircle2
              size={16}
              className="text-[var(--accent)] shrink-0"
              aria-hidden="true"
            />
          ) : (
            <Loader2
              size={16}
              className="text-[var(--accent)] animate-spin shrink-0"
              aria-hidden="true"
            />
          )}
          <span className="truncate text-[13px] sm:text-sm font-semibold text-[var(--text)]">
            {errorMessage || statusMessage}
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1 text-xs text-[var(--text-2)] tabular-nums">
            <Clock
              size={12}
              className="text-[var(--text-3)]"
              aria-hidden="true"
            />
            <span>{formatTime(elapsedSeconds)}</span>
          </div>
          {onCancel && !isSuccess && (
            <button
              type="button"
              onClick={onCancel}
              title="إلغاء المزامنة والعودة"
              className="text-xs text-[var(--text-2)] hover:text-[var(--danger)] px-1.5 py-0.5 rounded-[var(--r-control)] hover:bg-[var(--sunken)] cursor-pointer flex items-center gap-1 transition-colors"
            >
              <X size={12} aria-hidden="true" />
              <span>إلغاء</span>
            </button>
          )}
        </div>
      </div>

      {/* Real-stage vertical checklist */}
      <ol className="space-y-2.5 list-none m-0 p-0">
        {SYNC_PIPELINE_STEPS.map((step, idx) => {
          const isDone = isSuccess || (!errorMessage && idx < activeStepIndex);
          const isCurrent =
            !isSuccess && !errorMessage && idx === activeStepIndex;
          const isFailed = Boolean(errorMessage) && idx === activeStepIndex;

          return (
            <li
              key={step.id}
              className={`flex items-start gap-3 py-2 px-3 rounded-[var(--r-control)] border transition-colors ${
                isFailed
                  ? "bg-[var(--danger-soft)] border-[var(--danger)]/40 text-[var(--text)]"
                  : isCurrent
                    ? "bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--text)]"
                    : isDone
                      ? "bg-[var(--surface)] border-[var(--line)] text-[var(--text)]"
                      : "bg-[var(--bg)] border-transparent text-[var(--text-3)]"
              }`}
            >
              <span className="mt-0.5 shrink-0">
                {isFailed ? (
                  <AlertCircle
                    size={15}
                    className="text-[var(--danger)]"
                    aria-hidden="true"
                  />
                ) : isDone ? (
                  <CheckCircle2
                    size={15}
                    className="text-[var(--accent)]"
                    aria-hidden="true"
                  />
                ) : isCurrent ? (
                  <Loader2
                    size={15}
                    className="text-[var(--accent)] animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <span className="w-[15px] h-[15px] rounded-full border border-[var(--line-control)] text-[10px] tabular-nums inline-flex items-center justify-center text-[var(--text-3)]">
                    {step.order}
                  </span>
                )}
              </span>

              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-semibold leading-snug">
                  {step.title}
                </div>
                <p className="text-[11.5px] text-[var(--text-2)] m-0 mt-0.5 leading-relaxed">
                  {step.shortDesc}
                </p>
              </div>
            </li>
          );
        })}
      </ol>

      {errorMessage && onRetry && (
        <div className="pt-2 border-t border-[var(--line)] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onRetry}
            className="px-3.5 py-1.5 rounded-[var(--r-control)] bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-semibold hover:bg-[var(--accent-hover)] cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      )}
    </div>
  );
};

export default SyncPipelineRadar;
