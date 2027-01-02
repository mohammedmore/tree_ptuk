import React, { useEffect, useRef } from "react";
import { Menu, MoreHorizontal, Palette, Search } from "lucide-react";
import { FEATURE_FLAGS } from "../../constants/featureFlags";
import type { AppRoute } from "../../router";
import { useUIStore } from "../../stores/useUIStore";
import { cn } from "../../utils";
import { SIDEBAR_NAV_ITEMS } from "./AppSidebar";

export interface AppHeaderProps {
  currentRoute: AppRoute;
  language: "ar" | "en";
  syncTimeText: string;
  isAdmin: boolean;
  hasCurrentStudent: boolean;
  studentName?: string;
  isPrivacyMasked: boolean;
  themeMode: string;
  onLogin: () => void;
  onOpenRecords: () => void;
  onOpenCalendar: () => void;
  onOpenThemeStudio: () => void;
  onToggleLanguage: () => void;
  onCycleTheme: () => void;
  onTogglePrivacyMask: () => void;
  onOpenMobileSidebar: () => void;
  onOpenCommandPalette: () => void;
  onOpenSystemHealth: () => void;
  onOpenAddCourse: () => void;
  onOpenShare: () => void;
  onOpenLoadSchedule: () => void;
  onOpenExport: () => void;
  onTriggerImportCsv: () => void;
  onExportCsv: () => void;
  onOpenComparison: () => void;
  onOpenSupport: () => void;
  onOpenResetConfirm: () => void;
  onLogout: () => void;
  showAppToast: (message: string) => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  currentRoute,
  language,
  syncTimeText,
  isAdmin,
  hasCurrentStudent,
  studentName,
  isPrivacyMasked,
  themeMode,
  onLogin,
  onOpenRecords,
  onOpenCalendar,
  onOpenThemeStudio,
  onToggleLanguage,
  onCycleTheme,
  onTogglePrivacyMask,
  onOpenMobileSidebar,
  onOpenCommandPalette,
  onOpenSystemHealth,
  onOpenAddCourse,
  onOpenShare,
  onOpenLoadSchedule,
  onOpenExport,
  onTriggerImportCsv,
  onExportCsv,
  onOpenComparison,
  onOpenSupport,
  onOpenResetConfirm,
  onLogout,
  showAppToast,
}) => {
  const isToolsMenuOpen = useUIStore((s) => s.isToolsMenuOpen);
  const setIsToolsMenuOpen = useUIStore((s) => s.setToolsMenuOpen);
  const toolsMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        toolsMenuRef.current &&
        !toolsMenuRef.current.contains(e.target as Node)
      ) {
        setIsToolsMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsToolsMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [setIsToolsMenuOpen]);

  const isAr = language === "ar";
  const activeNav = SIDEBAR_NAV_ITEMS.find(
    (item) => item.route === currentRoute,
  );
  const routeTitle = activeNav
    ? isAr
      ? activeNav.labelAr
      : activeNav.labelEn
    : currentRoute === "login"
      ? isAr
        ? "استيراد السجل الأكاديمي"
        : "Import Academic Record"
      : isAr
        ? "بوابة التخطيط الأكاديمي"
        : "PTUK Academic Planner";
  const routeDescription = activeNav
    ? isAr
      ? activeNav.descriptionAr
      : activeNav.descriptionEn
    : null;
  const ActiveIcon = activeNav?.icon;
  const studentLabel = studentName ?? (isAr ? "حسابي" : "Account");
  const themeLabel =
    themeMode === "dark"
      ? isAr
        ? "داكن"
        : "Dark"
      : themeMode === "light"
        ? isAr
          ? "فاتح"
          : "Light"
        : isAr
          ? "حسب النظام"
          : "System";

  const isOnline = typeof navigator !== "undefined" ? navigator.onLine : true;

  const onSyncInfo = () => {
    if (isAdmin) {
      onOpenSystemHealth();
      return;
    }
    showAppToast(
      isOnline
        ? `${isAr ? "حالة الاتصال: متصل • آخر تحديث لقواعد البيانات:" : "Status: Online • Last updated:"} ${syncTimeText}`
        : isAr
          ? "أنت تعمل حالياً في وضع عدم الاتصال (Offline)."
          : "You are currently working in offline mode.",
    );
  };

  const closeAnd = (fn: () => void) => () => {
    setIsToolsMenuOpen(false);
    fn();
  };

  const menuItemClass =
    "w-full h-8 px-3.5 text-start text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors flex items-center justify-between gap-2 cursor-pointer";

  return (
    <header className="h-[46px] bg-[var(--bg-surface)]/95 backdrop-blur-md border-b border-[var(--border-subtle)] sticky top-0 z-[var(--z-sticky)] px-3 sm:px-5 flex items-center justify-between gap-3 select-none shrink-0">
      <div className="flex items-center gap-2.5 min-w-0 h-full">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label={
            isAr ? "فتح القائمة الجانبية للتنقل" : "Open navigation sidebar"
          }
          className="md:hidden p-1.5 -ms-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] rounded-md transition-colors cursor-pointer"
        >
          <Menu size={18} />
        </button>

        <a
          href="#/plan"
          className="md:hidden text-[14px] font-bold text-[var(--text-primary)] whitespace-nowrap shrink-0"
        >
          {isAr ? "خطتي · خضوري" : "PTUK Planner"}
        </a>

        {/* Desktop Contextual Route Breadcrumb (single source of truth is AppSidebar) */}
        <div className="hidden md:flex items-center gap-2.5 min-w-0">
          {ActiveIcon && (
            <span className="w-7 h-7 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <ActiveIcon size={15} aria-hidden="true" />
            </span>
          )}
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-[14px] font-bold text-[var(--text-primary)] truncate">
              {routeTitle}
            </span>
            {routeDescription && (
              <span className="hidden lg:inline text-[12px] text-[var(--text-muted)] truncate">
                · {routeDescription}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="flex items-center gap-2 h-8 px-2.5 text-[12.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-subtle)]/70 hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer whitespace-nowrap"
          title={isAr ? "لوحة الأوامر السريعة" : "Quick Command Palette"}
          aria-label={isAr ? "بحث" : "Search"}
        >
          <Search size={14} className="shrink-0" />
          <span className="hidden sm:inline">
            {isAr ? "بحث سريع..." : "Quick search..."}
          </span>
          <kbd className="hidden lg:inline-block kbd-desktop-only px-1.5 py-0.5 text-[10px] font-mono tabular-nums text-[var(--text-muted)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded">
            Ctrl K
          </kbd>
        </button>

        {/* 1-Click Theme & Color Studio Trigger */}
        <button
          type="button"
          onClick={onOpenThemeStudio}
          className="flex items-center gap-1.5 h-8 px-2 sm:px-2.5 text-[12.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer whitespace-nowrap"
          title={
            isAr
              ? "استوديو الألوان — خصّص جميع ألوان الموقع"
              : "Theme Studio — Customize all colors"
          }
          aria-label={isAr ? "استوديو الألوان" : "Theme Studio"}
        >
          <Palette size={14} className="text-[var(--accent)] shrink-0" />
          <span className="hidden lg:inline">
            {isAr ? "الألوان" : "Colors"}
          </span>
          <span
            aria-hidden="true"
            className="w-2.5 h-2.5 rounded-full bg-[var(--accent)] border border-[var(--border-strong)] shrink-0"
          />
        </button>

        {hasCurrentStudent ? (
          <button
            type="button"
            onClick={onOpenRecords}
            className={cn(
              "hidden sm:flex items-center h-8 px-2.5 max-w-[160px] text-[12.5px] font-semibold text-[var(--text-primary)] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer truncate",
              isPrivacyMasked && "blur-xs select-none",
            )}
            title={studentLabel}
          >
            <span className="truncate">{studentLabel}</span>
          </button>
        ) : FEATURE_FLAGS.edugateImportEnabled ? (
          <button
            type="button"
            onClick={onLogin}
            className="h-8 px-3 text-[12.5px] font-semibold rounded-lg bg-[var(--accent-primary)] text-[var(--accent-primary-text)] hover:bg-[var(--accent-primary-hover)] transition-colors cursor-pointer whitespace-nowrap"
          >
            {isAr ? "استيراد من Edugate" : "Import Edugate"}
          </button>
        ) : null}

        <div className="relative" ref={toolsMenuRef}>
          <button
            type="button"
            onClick={() => setIsToolsMenuOpen(!isToolsMenuOpen)}
            aria-label={
              isAr ? "قائمة الخيارات والأدوات" : "Tools and options menu"
            }
            title={isAr ? "قائمة الأدوات والإعدادات" : "Tools and options"}
            aria-expanded={isToolsMenuOpen}
            className="w-8 h-8 flex items-center justify-center rounded-md text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
          >
            <MoreHorizontal size={18} />
          </button>

          {isToolsMenuOpen && (
            <div
              role="menu"
              className="absolute end-0 top-full mt-1.5 w-64 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg shadow-[var(--shadow-pop)] py-1 z-[var(--z-menu)] divide-y divide-[var(--border-subtle)] text-start"
            >
              <div className="py-1">
                <button
                  type="button"
                  onClick={() => {
                    onCycleTheme();
                  }}
                  className={menuItemClass}
                >
                  <span>{isAr ? "المظهر" : "Theme"}</span>
                  <span className="text-[12px] text-[var(--text-muted)]">
                    {themeLabel}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onTogglePrivacyMask}
                  className={menuItemClass}
                  aria-pressed={isPrivacyMasked}
                >
                  <span>
                    {isAr ? "إخفاء البيانات الشخصية" : "Privacy mask"}
                  </span>
                  <span className="text-[12px] text-[var(--text-muted)]">
                    {isPrivacyMasked
                      ? isAr
                        ? "مفعّل"
                        : "On"
                      : isAr
                        ? "متوقف"
                        : "Off"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={closeAnd(onToggleLanguage)}
                  className={menuItemClass}
                >
                  <span>{isAr ? "اللغة" : "Language"}</span>
                  <span className="text-[12px] text-[var(--text-muted)]">
                    {isAr ? "English" : "العربية"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={closeAnd(onOpenThemeStudio)}
                  className={menuItemClass}
                >
                  <span>{isAr ? "استوديو الألوان" : "Theme studio"}</span>
                </button>
                <button
                  type="button"
                  onClick={closeAnd(onOpenCalendar)}
                  className={menuItemClass}
                >
                  <span>
                    {isAr ? "التقويم الأكاديمي" : "Academic calendar"}
                  </span>
                </button>
              </div>

              <div className="py-1">
                <button
                  type="button"
                  onClick={closeAnd(onOpenAddCourse)}
                  className={menuItemClass}
                >
                  <span>
                    {isAr
                      ? "إضافة مادة خاصة / معادلة"
                      : "Add Custom / Transferred Course"}
                  </span>
                </button>
              </div>

              <div className="py-1">
                <button
                  type="button"
                  onClick={closeAnd(onOpenShare)}
                  className={menuItemClass}
                >
                  <span>
                    {isAr
                      ? "مشاركة الجدول / رمز QR"
                      : "Share Schedule / QR Code"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={closeAnd(onOpenLoadSchedule)}
                  className={menuItemClass}
                >
                  <span>
                    {isAr
                      ? "استرجاع جدول سحابي برمز"
                      : "Load Cloud Schedule by Code"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={closeAnd(onOpenExport)}
                  className={menuItemClass}
                >
                  <span>
                    {isAr
                      ? "تصدير الخطة (PDF / صور)"
                      : "Export Plan (PDF / Images)"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={closeAnd(onTriggerImportCsv)}
                  className={menuItemClass}
                >
                  <span>
                    {isAr ? "استيراد خطة من CSV" : "Import Plan from CSV"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={closeAnd(onExportCsv)}
                  className={menuItemClass}
                >
                  <span>
                    {isAr ? "تصدير الخطة إلى CSV" : "Export Plan to CSV"}
                  </span>
                </button>
              </div>

              <div className="py-1">
                <button
                  type="button"
                  onClick={closeAnd(onOpenComparison)}
                  className={menuItemClass}
                >
                  <span>
                    {isAr
                      ? "مقارنة المساقات الاختيارية"
                      : "Compare Elective Courses"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    window.print();
                  }}
                  className={menuItemClass}
                >
                  <span>
                    {isAr
                      ? "طباعة الخطة الورقية (A4)"
                      : "Print Academic Plan (A4)"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={closeAnd(onOpenSupport)}
                  className={menuItemClass}
                >
                  <span>
                    {isAr ? "الدعم والملاحظات" : "Support & Feedback"}
                  </span>
                </button>
              </div>

              <div className="py-1">
                <button
                  type="button"
                  onClick={closeAnd(onSyncInfo)}
                  className={menuItemClass}
                >
                  <span>{isAr ? "آخر مزامنة" : "Last sync"}</span>
                  <span className="text-[12px] text-[var(--text-muted)] tabular-nums">
                    {isOnline ? syncTimeText : isAr ? "غير متصل" : "Offline"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={closeAnd(onOpenResetConfirm)}
                  className="w-full h-8 px-3.5 text-start text-[13px] text-[var(--status-danger)] hover:bg-[var(--danger-soft)] transition-colors flex items-center justify-between cursor-pointer font-medium"
                >
                  <span>
                    {isAr ? "إعادة ضبط الخطة" : "Reset Academic Plan"}
                  </span>
                </button>

                {hasCurrentStudent && (
                  <button
                    type="button"
                    onClick={closeAnd(onLogout)}
                    className="w-full h-8 px-3.5 text-start text-[13px] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] transition-colors flex items-center justify-between cursor-pointer"
                  >
                    <span>{isAr ? "تسجيل الخروج" : "Sign Out"}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default AppHeader;
