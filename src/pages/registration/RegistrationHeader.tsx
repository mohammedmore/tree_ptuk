import React from "react";
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  Gauge,
  RefreshCw,
  Redo2,
  Undo2,
  Wallet,
  WifiOff,
  AlertTriangle,
} from "lucide-react";
import {
  PrewarmStatusCard,
  type PortalStatusInfo,
} from "../../components/registration";
import type { PrewarmResult } from "../../services/registrationService";
import { UI_COPY } from "../../constants/uiCopy";
import { formatDisplayBalance } from "./registrationHelpers";

export interface RegistrationHeaderProps {
  isAdmin?: boolean;
  isOnline: boolean;
  isCatalogLoading: boolean;
  catalogError: string | null;
  isOfflineCatalogData: boolean;
  onRefreshCatalog: () => void;
  onOpenCalendarModal?: () => void;
  onOpenTuitionModal: () => void;
  financialBalance: string | undefined;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  showAdvancedSettings: boolean;
  onToggleAdvancedSettings: () => void;
  prewarmStatus: PrewarmResult | null;
  isLiveMode: boolean;
  onToggleMode: (live: boolean) => void;
  livePassword: string;
  onOpenAuthModal: () => void;
  isCheckingPortal: boolean;
  portalStatus: PortalStatusInfo | null;
  onCheckPortalStatus: () => void;
  isLiteMode: boolean;
  showDevLog: boolean;
  onToggleDevLog: () => void;
  auditLogCount: number;
}

export const RegistrationHeader: React.FC<RegistrationHeaderProps> = ({
  isAdmin = false,
  isOnline,
  isCatalogLoading,
  catalogError,
  isOfflineCatalogData,
  onRefreshCatalog,
  onOpenCalendarModal,
  onOpenTuitionModal,
  financialBalance,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  showAdvancedSettings,
  onToggleAdvancedSettings,
  prewarmStatus,
  isLiveMode,
  onToggleMode,
  livePassword,
  onOpenAuthModal,
  isCheckingPortal,
  portalStatus,
  onCheckPortalStatus,
  isLiteMode,
  showDevLog,
  onToggleDevLog,
  auditLogCount,
}) => {
  const showDiagnosticsPanel = Boolean(
    isAdmin || (typeof import.meta !== "undefined" && import.meta.env?.DEV),
  );
  const isPortalReachable =
    isOnline && (portalStatus ? portalStatus.isOpen : true);

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--line)]">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold font-title text-[var(--text)]">
            تسجيل المواد
          </h1>
          <p className="text-xs text-[var(--text-2)] mt-0.5">
            {UI_COPY.registrationSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isOnline && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25">
              <WifiOff
                size={13}
                className="text-rose-700 dark:text-rose-400"
                aria-hidden="true"
              />
              <span>غير متصل (الخطة محفوظة محلياً)</span>
            </div>
          )}

          {isCatalogLoading && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--sunken)] text-[var(--text-2)] border border-[var(--line)]"
            >
              <RefreshCw
                size={13}
                className="animate-spin"
                aria-hidden="true"
              />
              <span>جاري تحديث جدول الشعب...</span>
            </div>
          )}

          {onOpenCalendarModal && (
            <button
              type="button"
              onClick={onOpenCalendarModal}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[var(--surface)] hover:bg-[var(--sunken)] border border-[var(--line)] text-xs text-[var(--text)] font-medium transition-colors cursor-pointer"
              title="مواعيد التسجيل والسحب والإضافة والتقويم الأكاديمي"
            >
              <Calendar
                size={14}
                className="text-[var(--text-2)] shrink-0"
                aria-hidden="true"
              />
              <span>مواعيد التسجيل والتقويم</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenTuitionModal}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--surface)] hover:bg-[var(--sunken)] border border-[var(--line-control)] text-xs text-[var(--text-2)] hover:text-[var(--text)] transition-colors cursor-pointer"
            title="عرض تفاصيل الرسوم والساعات"
          >
            <Wallet
              size={14}
              className="text-emerald-700 dark:text-emerald-400 shrink-0"
              aria-hidden="true"
            />
            <span>الرصيد:</span>
            <span className="font-bold text-[var(--text)] tabular-nums privacy-sensitive">
              {formatDisplayBalance(financialBalance)}
            </span>
          </button>

          <div className="flex items-center bg-[var(--surface)] p-0.5 rounded-xl border border-[var(--line-control)]">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              aria-label="تراجع عن آخر تعديل"
              className="p-1.5 rounded-lg hover:bg-[var(--sunken)] disabled:opacity-25 disabled:cursor-not-allowed transition-colors text-[var(--text-2)] cursor-pointer"
              title="تراجع (Ctrl+Z)"
            >
              <Undo2 size={13} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              aria-label="إعادة آخر تعديل"
              className="p-1.5 rounded-lg hover:bg-[var(--sunken)] disabled:opacity-25 disabled:cursor-not-allowed transition-colors text-[var(--text-2)] cursor-pointer"
              title="إعادة (Ctrl+Y)"
            >
              <Redo2 size={13} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {catalogError && (
        <div
          role="alert"
          className="p-3 rounded-[var(--r-surface)] bg-rose-500/10 border border-rose-500/25 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle size={16} className="shrink-0" aria-hidden="true" />
            <span>تعذر مزامنة جدول الشعب المباشر: {catalogError}</span>
          </div>
          <button
            type="button"
            onClick={onRefreshCatalog}
            className="px-3 py-1 rounded-[var(--r-control)] bg-rose-600 text-white font-bold text-xs hover:bg-rose-700 cursor-pointer shrink-0"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {!catalogError && isOfflineCatalogData && !isCatalogLoading && (
        <div className="p-2.5 rounded-[var(--r-surface)] bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between gap-3">
          <span>
            يتم عرض بيانات الشعب من النسخة المخزنة محلياً. يمكنك تحديثها عند توفر
            اتصال مستقر.
          </span>
          <button
            type="button"
            onClick={onRefreshCatalog}
            className="px-2.5 py-1 rounded-[var(--r-control)] border border-amber-600/40 font-bold text-[11px] hover:bg-amber-500/10 cursor-pointer shrink-0"
          >
            تحديث الشعب
          </button>
        </div>
      )}

      {showDiagnosticsPanel ? (
        <div className="rounded-[var(--r-surface)] border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
          <button
            type="button"
            onClick={onToggleAdvancedSettings}
            aria-expanded={showAdvancedSettings}
            className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)]/50 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <Gauge
                size={15}
                className="text-[var(--accent)]"
                aria-hidden="true"
              />
              <span>إعدادات متقدمة وتشخيص الاتصال بالبوابة</span>
              {prewarmStatus && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--sunken)] text-[var(--text-2)] tabular-nums">
                  {prewarmStatus.pingMs}ms
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[var(--text-2)]">
              <span className="text-[11px]">
                {showAdvancedSettings ? "إخفاء" : "عرض"}
              </span>
              {showAdvancedSettings ? (
                <ChevronUp size={14} aria-hidden="true" />
              ) : (
                <ChevronDown size={14} aria-hidden="true" />
              )}
            </div>
          </button>

          {showAdvancedSettings && (
            <div className="p-4 border-t border-[var(--line)] space-y-3.5 bg-[var(--sunken)]/30">
              <PrewarmStatusCard
                isLiveMode={isLiveMode}
                onToggleMode={onToggleMode}
                livePassword={livePassword}
                onOpenAuthModal={onOpenAuthModal}
                isCheckingPortal={isCheckingPortal}
                portalStatus={portalStatus}
                onCheckPortalStatus={onCheckPortalStatus}
                isOnline={isOnline}
                isSlowNetwork={isLiteMode}
                networkRtt={prewarmStatus?.pingMs}
              />
              <div className="flex items-center justify-between pt-1 text-xs">
                <span className="text-[var(--text-2)]">
                  سجل التدقيق الفني والعمليات المباشرة:
                </span>
                <button
                  type="button"
                  onClick={onToggleDevLog}
                  className="text-[var(--accent)] hover:underline cursor-pointer font-medium"
                >
                  {showDevLog
                    ? "إخفاء السجل الفني"
                    : `عرض السجل الفني (${auditLogCount})`}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-2 py-2 border-b border-[var(--line)] text-xs text-[var(--text-2)]"
        >
          <div className="flex items-center gap-2">
            <span
              className={
                isPortalReachable
                  ? "w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400 shrink-0"
                  : "w-2 h-2 rounded-full bg-amber-600 dark:bg-amber-400 shrink-0"
              }
              aria-hidden="true"
            />
            <span className="font-medium text-[var(--text)]">
              {isPortalReachable ? "البوابة متاحة" : "البوابة غير متاحة"}
            </span>
          </div>
          <button
            type="button"
            onClick={onCheckPortalStatus}
            disabled={isCheckingPortal}
            className="text-[11.5px] text-[var(--accent)] hover:underline cursor-pointer disabled:opacity-50"
          >
            {isCheckingPortal ? "جاري الفحص..." : "فحص الحالة"}
          </button>
        </div>
      )}
    </>
  );
};
