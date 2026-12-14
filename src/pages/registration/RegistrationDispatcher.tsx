import React, { useId } from "react";
import { Clock, FileCheck2, Play, RefreshCw, Zap } from "lucide-react";
import { cn } from "../../utils";
import { triggerHaptic } from "../../utils/haptics";

export interface RegistrationDispatcherProps {
  itemsCount: number;
  isLiveMode: boolean;
  isExecuting: boolean;
  isTestingRequest: boolean;
  isScheduled: boolean;
  scheduledTime: string;
  countdownText: string;
  autoFallback: boolean;
  onSetAutoFallback: (val: boolean) => void;
  onSetScheduledTime: (val: string) => void;
  onStartSchedule: () => void;
  onCancelSchedule: () => void;
  onExecuteNow: () => void;
  onTestRequest: () => void;
}

export const RegistrationDispatcher: React.FC<RegistrationDispatcherProps> = ({
  itemsCount,
  isLiveMode,
  isExecuting,
  isTestingRequest,
  isScheduled,
  scheduledTime,
  countdownText,
  autoFallback,
  onSetAutoFallback,
  onSetScheduledTime,
  onStartSchedule,
  onCancelSchedule,
  onExecuteNow,
  onTestRequest,
}) => {
  const scheduledTimeInputId = useId();
  const autoFallbackCheckboxId = useId();

  return (
    <div className="p-5 sm:p-6 rounded-[8px] bg-[var(--surface)] border border-[var(--line)] space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-bold text-base sm:text-lg text-[var(--text)]">
            تسجيل المواد في البوابة
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-2)] leading-relaxed">
            تسجيل مواد خطتك مباشرة وحجز مقاعدها في البوابة الجامعية فور فتح
            التسجيل.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => {
              triggerHaptic("selection");
              onTestRequest();
            }}
            disabled={isTestingRequest || itemsCount === 0}
            className="w-full sm:w-auto justify-center px-4 py-2.5 min-h-[44px] rounded-[var(--r-surface)] font-bold text-xs bg-[var(--surface)] hover:bg-[var(--sunken)] active:scale-95 text-[var(--text)] border border-[var(--line-control)] transition-all cursor-pointer flex items-center gap-2 disabled:opacity-50"
          >
            {isTestingRequest ? (
              <RefreshCw
                size={14}
                className="animate-spin"
                aria-hidden="true"
              />
            ) : (
              <FileCheck2
                size={14}
                className="text-emerald-700 dark:text-emerald-400"
                aria-hidden="true"
              />
            )}
            <span>فحص المواد والشعب</span>
          </button>

          {!isScheduled ? (
            <div className="flex items-center gap-1.5 bg-[var(--surface)] border border-[var(--line-control)] rounded-[var(--r-surface)] p-1">
              <label htmlFor={scheduledTimeInputId} className="sr-only">
                وقت فتح بوابة التسجيل للإرسال المجدول
              </label>
              <input
                id={scheduledTimeInputId}
                type="time"
                step="1"
                value={scheduledTime.slice(0, 5)}
                onChange={(e) => onSetScheduledTime(`${e.target.value}:00`)}
                className="bg-transparent text-xs font-mono px-2 py-1 text-[var(--text)] focus:outline-none"
                title="وقت فتح بوابة التسجيل"
              />
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  onStartSchedule();
                }}
                disabled={itemsCount === 0}
                className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/20 transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                title="بدء العد التنازلي للإرسال التلقائي فور فتح البوابة"
              >
                <Clock size={13} aria-hidden="true" />
                <span>جدولة</span>
              </button>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => {
              triggerHaptic("selection");
              onExecuteNow();
            }}
            disabled={isExecuting || itemsCount === 0}
            className={cn(
              "w-full sm:w-auto justify-center px-5 py-2.5 min-h-[44px] rounded-[var(--r-surface)] font-bold text-xs sm:text-sm hover:opacity-95 active:scale-95 transition-all cursor-pointer disabled:opacity-50 flex items-center gap-2",
              isLiveMode
                ? "bg-rose-600 hover:bg-rose-700 text-white"
                : "bg-[var(--accent)] text-[var(--text-on-accent)]",
            )}
          >
            {isExecuting ? (
              <>
                <RefreshCw
                  size={15}
                  className="animate-spin"
                  aria-hidden="true"
                />
                <span>
                  {isLiveMode
                    ? "جاري الاتصال والتسجيل في Edugate..."
                    : "جاري اعتماد وتثبيت الخطة..."}
                </span>
              </>
            ) : (
              <>
                {isLiveMode ? (
                  <Zap
                    size={15}
                    className="text-amber-200"
                    aria-hidden="true"
                  />
                ) : (
                  <Play size={15} aria-hidden="true" />
                )}
                <span>
                  {isLiveMode
                    ? "إرسال وتسجيل المواد رسمياً في Edugate"
                    : "اعتماد وتثبيت الخطة في الجدول"}
                </span>
              </>
            )}
          </button>
        </div>
      </div>

      {isScheduled && (
        <div
          role="status"
          aria-live="polite"
          className="p-3.5 rounded-[var(--r-surface)] bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold">
            <Clock
              size={16}
              className="animate-spin text-amber-700 dark:text-amber-400 shrink-0"
              aria-hidden="true"
            />
            <span>
              مؤقت الإرسال التلقائي نشط: سيتم إرسال الخطة تلقائياً عند الساعة{" "}
              {scheduledTime}
            </span>
            <span className="font-mono text-sm px-2 py-0.5 rounded bg-amber-500/20 text-amber-900 dark:text-amber-200">
              متبقي {countdownText || "--:--:--"}
            </span>
          </div>
          <button
            type="button"
            onClick={onCancelSchedule}
            className="px-3 py-1 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-900 dark:text-amber-200 font-bold cursor-pointer transition-colors"
          >
            إلغاء المؤقت
          </button>
        </div>
      )}

      <div className="pt-3 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-3 text-xs">
        <label
          htmlFor={autoFallbackCheckboxId}
          className="flex items-center gap-2 cursor-pointer font-medium text-[var(--text)]"
        >
          <input
            id={autoFallbackCheckboxId}
            type="checkbox"
            checked={autoFallback}
            onChange={(e) => onSetAutoFallback(e.target.checked)}
            className="rounded w-4 h-4 accent-[var(--accent)]"
          />
          <span>
            التسجيل في الشعبة الاحتياطية أو البديلة تلقائياً في حال امتلاء الشعبة
            الأساسية
          </span>
        </label>
      </div>
    </div>
  );
};
