import React, { useId } from "react";
import { Radio, RefreshCw, Trash2, Wifi, WifiOff, Zap } from "lucide-react";
import { cn } from "../../utils";
import type { SeatWatcherItem } from "../../core/semesterRegistration";
import { BaseModal } from "../common/BaseModal";

export interface SeatWatcherPanelProps {
  isOpen: boolean;
  onClose: () => void;
  seatWatchList: SeatWatcherItem[];
  isCheckingSeats: boolean;
  onCheckWatchedSeats: () => void;
  onRemoveWatchedSection: (courseId: string, section: string) => void;
  isStreamConnected?: boolean;
  streamErrorCount?: number;
  onReconnectStream?: () => void;
  lastStatusAnnouncement?: string;
  autoSnipeEnabled?: boolean;
  onToggleAutoSnipe?: (enabled: boolean) => void;
}

export function formatSeatAvailabilityLabel(item: SeatWatcherItem): string {
  const hasCounts =
    typeof item.registered === "number" &&
    Number.isFinite(item.registered) &&
    typeof item.capacity === "number" &&
    Number.isFinite(item.capacity);

  if (item.isAvailable) {
    if (typeof item.available === "number" && Number.isFinite(item.available)) {
      return `شاغر (${item.available} مقعد!)`;
    }
    return "شاغر (متاح)";
  }

  return hasCounts
    ? `ممتلئة (${item.registered}/${item.capacity})`
    : "ممتلئة (غير محدد)";
}

export const SeatWatcherPanel: React.FC<SeatWatcherPanelProps> = ({
  isOpen,
  onClose,
  seatWatchList,
  isCheckingSeats,
  onCheckWatchedSeats,
  onRemoveWatchedSection,
  isStreamConnected = false,
  streamErrorCount = 0,
  onReconnectStream,
  lastStatusAnnouncement,
  autoSnipeEnabled = false,
  onToggleAutoSnipe,
}) => {
  const autoSnipeId = useId();
  const openCount = seatWatchList.filter((i) => i.isAvailable).length;

  const liveMessage =
    lastStatusAnnouncement ||
    (isCheckingSeats
      ? "جاري فحص توفر المقاعد عبر خادم الجامعة..."
      : openCount > 0
        ? `تنبيه: يوجد ${openCount} شعبة متاحة الآن للتسجيل.`
        : seatWatchList.length > 0
          ? `تتم مراقبة ${seatWatchList.length} شعب حالياً.`
          : "قائمة مراقبة المقاعد فارغة.");

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="max-w-2xl"
      dir="rtl"
      title={
        <div className="flex items-center gap-2.5">
          <Radio
            size={20}
            className="text-amber-700 dark:text-amber-400"
            aria-hidden="true"
          />
          <div>
            <span className="font-bold text-base text-[var(--text)] block">
              مراقبة المقاعد الشاغرة (Seat Watcher)
            </span>
            <p className="text-xs font-normal text-[var(--text-2)]">
              متابعة الشعب الممتلئة والتنبيه فور شغر مقعد لحجزه فوراً
            </p>
          </div>
        </div>
      }
      bodyClassName="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1 custom-scrollbar"
    >
      {/* Polite Live Region for screen reader seat availability announcements */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="p-2.5 rounded-[var(--r-surface)] bg-[var(--sunken)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-xs"
      >
        <div className="flex items-center gap-2 text-[var(--text)]">
          {isStreamConnected ? (
            <Wifi
              size={14}
              className="text-emerald-700 dark:text-emerald-400 shrink-0"
              aria-hidden="true"
            />
          ) : (
            <WifiOff
              size={14}
              className="text-slate-600 dark:text-slate-300 shrink-0"
              aria-hidden="true"
            />
          )}
          <span>{liveMessage}</span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={cn(
              "px-2 py-0.5 rounded-full text-[11px] font-bold border",
              isStreamConnected
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                : "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/25",
            )}
          >
            {isStreamConnected
              ? "بث مباشر متصل (SSE)"
              : streamErrorCount > 0
                ? "البث متوقف مؤقتاً"
                : "فحص عند الطلب"}
          </span>
          {!isStreamConnected && onReconnectStream && (
            <button
              type="button"
              onClick={onReconnectStream}
              className="text-[11px] font-bold text-[var(--accent)] hover:underline cursor-pointer"
            >
              إعادة الاتصال
            </button>
          )}
        </div>
      </div>

      {onToggleAutoSnipe && (
        <div className="flex items-center justify-between p-3 rounded-[var(--r-surface)] bg-[var(--surface)] border border-[var(--line)] text-xs">
          <label
            htmlFor={autoSnipeId}
            className="flex items-center gap-2 cursor-pointer font-semibold text-[var(--text)]"
          >
            <input
              id={autoSnipeId}
              type="checkbox"
              checked={autoSnipeEnabled}
              onChange={(e) => onToggleAutoSnipe(e.target.checked)}
              className="rounded w-4 h-4 accent-[var(--accent)]"
            />
            <Zap
              size={14}
              className="text-amber-700 dark:text-amber-400 shrink-0"
              aria-hidden="true"
            />
            <span>
              تفعيل القناص التلقائي: إرسال التسجيل فوراً عند شغر مقعد أثناء الفحص
            </span>
          </label>
        </div>
      )}

      <div className="flex items-center justify-between">
        <span className="text-xs text-[var(--text-2)] font-medium">
          قائمة الشعب قيد المراقبة ({seatWatchList.length}):
        </span>
        <button
          type="button"
          onClick={onCheckWatchedSeats}
          disabled={isCheckingSeats || seatWatchList.length === 0}
          className="px-3 py-1.5 rounded-xl bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-bold flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw
            size={13}
            className={isCheckingSeats ? "animate-spin" : ""}
            aria-hidden="true"
          />
          <span>تحديث وفحص المقاعد الآن</span>
        </button>
      </div>

      {seatWatchList.length === 0 ? (
        <div className="py-12 text-center text-xs text-[var(--text-2)] border-2 border-dashed border-[var(--line)] rounded-3xl">
          لم تقم بإضافة أي شعبة للمراقبة بعد. اضغط أيقونة الرادار بجانب أي شعبة
          في خطتك لإدراجها هنا.
        </div>
      ) : (
        <div className="divide-y divide-[var(--line)] border border-[var(--line)] rounded-3xl overflow-hidden bg-[var(--surface)]">
          {seatWatchList.map((item) => (
            <div
              key={`${item.courseId}-${item.section}`}
              className="p-3.5 flex items-center justify-between gap-3 text-xs"
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[var(--text)]">
                    {item.courseName}
                  </span>
                  <span className="font-semibold text-indigo-700 dark:text-indigo-300 font-mono">
                    شعبة {item.section}
                  </span>
                </div>
                <div className="text-[11px] text-[var(--text-2)]">
                  {item.instructor && `المدرس: ${item.instructor} • `}
                  {item.lastChecked && `آخر فحص: ${item.lastChecked}`}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span
                  className={cn(
                    "px-2.5 py-0.5 rounded-full text-[11px] font-bold border",
                    item.isAvailable
                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                      : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25",
                  )}
                >
                  {formatSeatAvailabilityLabel(item)}
                </span>

                <button
                  type="button"
                  onClick={() =>
                    onRemoveWatchedSection(item.courseId, item.section)
                  }
                  aria-label={`حذف ${item.courseName} شعبة ${item.section} من المراقبة`}
                  className="p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-500/10 rounded-xl transition-colors cursor-pointer"
                  title="حذف من المراقبة"
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </BaseModal>
  );
};
