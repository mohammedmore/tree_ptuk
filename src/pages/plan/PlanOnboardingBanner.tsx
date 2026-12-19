import React from "react";
import { GraduationCap, RefreshCw, X } from "lucide-react";

interface PlanOnboardingBannerProps {
  onSyncFromPortal: () => void;
  onDismiss: () => void;
}

export const PlanOnboardingBanner: React.FC<PlanOnboardingBannerProps> = ({
  onSyncFromPortal,
  onDismiss,
}) => {
  return (
    <aside
      aria-label="مزامنة الحساب"
      className="bg-[var(--accent-soft)] border-b border-[var(--accent)]/30 px-4 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[12.5px] text-[var(--text)] shrink-0"
    >
      <div className="flex items-center gap-2.5">
        <GraduationCap size={18} className="text-[var(--accent)] shrink-0" />
        <div>
          <p className="font-bold text-[13px] leading-tight m-0">
            هل أنت طالب في جامعة خضوري؟
          </p>
          <p className="text-[12px] text-[var(--text-2)] m-0 leading-tight">
            استورد سجلك الأكاديمي لتحديد المواد المنجزة وفتح المسارات المتاحة
            بضغطة زر واحدة.
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 self-start sm:self-auto">
        <button
          type="button"
          onClick={onSyncFromPortal}
          className="px-3.5 py-1.5 bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold rounded-[var(--r-control)] hover:opacity-90 transition-opacity cursor-pointer text-[12px] whitespace-nowrap flex items-center gap-1.5"
        >
          <RefreshCw size={13} />
          <span>مزامنة بورتال خضوري الآن</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="إغلاق التنبيه"
          title="إغلاق التنبيه"
          className="p-1.5 rounded-[var(--r-control)] text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer"
        >
          <X size={15} />
        </button>
      </div>
    </aside>
  );
};
