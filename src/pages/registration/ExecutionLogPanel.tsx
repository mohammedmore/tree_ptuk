import React from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Printer,
  RefreshCw,
} from "lucide-react";
import type { RegistrationExecutionSummary } from "../../core/semesterRegistration";
import { cn } from "../../utils";
import type { AuditLogEntry } from "./registrationHelpers";

export interface ExecutionLogPanelProps {
  executionSummary: RegistrationExecutionSummary | null;
  auditLog: AuditLogEntry[];
  showDevLog: boolean;
  onClearAuditLog: () => void;
  onNavigateToSchedule?: () => void;
}

export const ExecutionLogPanel: React.FC<ExecutionLogPanelProps> = ({
  executionSummary,
  auditLog,
  showDevLog,
  onClearAuditLog,
  onNavigateToSchedule,
}) => {
  return (
    <>
      {executionSummary && (
        <div
          role="region"
          aria-live="polite"
          aria-label="تقرير محاولة التسجيل الأخيرة"
          className="space-y-4"
        >
          <div className="flex items-center justify-between text-xs sm:text-sm">
            <span className="font-bold text-[var(--text)]">
              تقرير محاولة التسجيل الأخيرة:
            </span>
            <span className="text-[var(--text-2)] tabular-nums">
              زمن المعالجة الإجمالي: {executionSummary.durationMs}ms
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
            <div className="p-4 rounded-[var(--r-surface)] bg-emerald-500/10 border border-emerald-500/25">
              <span className="text-xs text-emerald-700 dark:text-emerald-300 block font-semibold">
                تم حجز المقاعد وتثبيتها
              </span>
              <span className="font-bold text-2xl text-emerald-700 dark:text-emerald-400 tabular-nums mt-1 block">
                {executionSummary.registeredCount}
              </span>
            </div>

            <div className="p-4 rounded-[var(--r-surface)] bg-amber-500/10 border border-amber-500/25">
              <span className="text-xs text-amber-800 dark:text-amber-300 block font-semibold">
                شعب ممتلئة وتم تفعيل بدائلها
              </span>
              <span className="font-bold text-2xl text-amber-800 dark:text-amber-400 tabular-nums mt-1 block">
                {
                  executionSummary.items.filter(
                    (i) => i.fallbackUsed && i.status === "registered",
                  ).length
                }
              </span>
            </div>

            <div className="p-4 rounded-[var(--r-surface)] bg-rose-500/10 border border-rose-500/25">
              <span className="text-xs text-rose-700 dark:text-rose-300 block font-semibold">
                مساقات تعذر تسجيلها
              </span>
              <span className="font-bold text-2xl text-rose-700 dark:text-rose-400 tabular-nums mt-1 block">
                {executionSummary.failedCount}
              </span>
            </div>
          </div>

          <div className="border border-[var(--line)] rounded-[var(--r-surface)] overflow-hidden bg-[var(--surface)] divide-y divide-[var(--line)]">
            {executionSummary.items.map((res, idx) => {
              const isSuccess = res.status === "registered";
              const isFallback = isSuccess && Boolean(res.fallbackUsed);

              return (
                <div
                  key={`${res.courseId}-${idx}`}
                  className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    {isFallback ? (
                      <RefreshCw
                        size={16}
                        className="text-amber-700 dark:text-amber-400 shrink-0"
                        aria-hidden="true"
                      />
                    ) : isSuccess ? (
                      <CheckCircle2
                        size={16}
                        className="text-emerald-700 dark:text-emerald-400 shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <AlertCircle
                        size={16}
                        className="text-rose-700 dark:text-rose-400 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[var(--text)]">
                          {res.courseName}
                        </span>
                        <span className="font-mono text-[var(--text-2)] text-[11px]">
                          ({res.courseId})
                        </span>
                        <span className="font-semibold text-[var(--text-2)]">
                          شعبة {res.effectiveSection}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--text-2)] mt-0.5">
                        {res.message}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    <span
                      className={cn(
                        "px-2.5 py-1 rounded-full text-[11px] font-bold border",
                        isFallback
                          ? "bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25"
                          : isSuccess
                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                            : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25",
                      )}
                    >
                      {isFallback
                        ? `تم تسجيل البديل (خطة ${res.effectivePlan})`
                        : isSuccess
                          ? "مسجلة بنجاح"
                          : "تعذر التسجيل"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 rounded-[var(--r-control)] bg-[var(--surface)] hover:bg-[var(--sunken)] border border-[var(--line-control)] text-xs font-semibold text-[var(--text-2)] flex items-center gap-1.5 cursor-pointer"
            >
              <Printer size={14} aria-hidden="true" />
              <span>طباعة إشعار التسجيل المعتمد</span>
            </button>

            {executionSummary.registeredCount > 0 && onNavigateToSchedule && (
              <button
                type="button"
                onClick={onNavigateToSchedule}
                className="px-4 py-2.5 rounded-[var(--r-control)] bg-[var(--accent)] text-[var(--text-on-accent)] font-bold text-xs flex items-center gap-2 hover:opacity-90 transition-all cursor-pointer"
              >
                <span>معاينة جدولك المسجل في صفحة الجدول الأسبوعي</span>
                <ArrowRight
                  size={14}
                  className="rotate-180"
                  aria-hidden="true"
                />
              </button>
            )}
          </div>
        </div>
      )}

      {auditLog.length > 0 && showDevLog && (
        <div className="p-4 rounded-[var(--r-surface)] bg-[var(--surface)] border border-[var(--line)] space-y-2 text-xs">
          <div className="flex items-center justify-between text-[var(--text-2)] font-semibold pb-1 border-b border-[var(--line)]">
            <span>سجل الأحداث والتدقيق الفني:</span>
            <button
              type="button"
              onClick={onClearAuditLog}
              className="text-[11px] text-[var(--text-2)] hover:text-rose-700 dark:hover:text-rose-400 cursor-pointer"
            >
              مسح السجل
            </button>
          </div>
          <div className="space-y-1.5 max-h-36 overflow-y-auto font-mono text-[11px]">
            {auditLog.map((log) => (
              <div key={log.id} className="flex items-center gap-2">
                <span className="text-[var(--text-2)]">[{log.time}]</span>
                <span
                  className={cn(
                    log.type === "success"
                      ? "text-emerald-700 dark:text-emerald-400 font-semibold"
                      : log.type === "warning"
                        ? "text-amber-800 dark:text-amber-400"
                        : log.type === "error"
                          ? "text-rose-700 dark:text-rose-400 font-semibold"
                          : "text-[var(--text)]",
                  )}
                >
                  {log.message}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
};
