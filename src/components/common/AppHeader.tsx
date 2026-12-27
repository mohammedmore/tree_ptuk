import React, { useEffect, useRef } from "react";
import { Lock, Menu, MoreHorizontal, Search } from "lucide-react";
import { FEATURE_FLAGS } from "../../constants/featureFlags";
import type { AppRoute } from "../../router";
import { useUIStore } from "../../stores/useUIStore";
import { cn } from "../../utils";
import { SIDEBAR_NAV_ITEMS } from "./AppSidebar";

export interface AppHeaderProps {
  currentRoute: AppRoute;
  language: "ar" | "en";
  activeMajorName: string;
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
  onOpenMajorSelector: () => void;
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
  activeMajorName,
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
  onOpenMajorSelector,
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
  const navLinks = SIDEBAR_NAV_ITEMS;
  const studentLabel = studentName ?? (isAr ? "حسابي" : "Account");
  const displayMajorName =
    activeMajorName && activeMajorName !== "تخصص الطالب"
      ? activeMajorName
      : isAr
        ? "اختر التخصص"
        : "Select Major";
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
    <header className="h-[var(--topbar-h)] bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] sticky top-0 z-[var(--z-sticky)] px-3 sm:px-5 flex items-center justify-between gap-4 select-none shrink-0">
      <div className="flex items-center gap-3 lg:gap-6 min-w-0 h-full">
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
          className="text-[15px] font-semibold text-[var(--text-primary)] whitespace-nowrap shrink-0"
        >
          {isAr ? "خطتي · خضوري" : "PTUK Planner"}
        </a>

        <nav
          aria-label={isAr ? "التنقل الرئيسي" : "Primary navigation"}
          className="hidden md:flex items-stretch gap-4 lg:gap-5 h-full min-w-0 overflow-x-auto [scrollbar-width:none]"
        >
          {navLinks.map((item) => {
            const isLocked = item.route === "gpa" && FEATURE_FLAGS.gpaLocked;
            const active = !isLocked && item.route === currentRoute;
            const navLabel =
              item.route === "plan"
                ? isAr
                  ? "الخطة"
                  : "Plan"
                : isAr
                  ? item.labelAr
                  : item.labelEn;
            if (isLocked) {
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() =>
                    showAppToast(
                      isAr
                        ? "قسم المعدل والعلامات مغلق حالياً."
                        : "GPA & Grades is currently locked.",
                    )
                  }
                  aria-disabled="true"
                  title={
                    isAr
                      ? "قسم المعدل والعلامات مغلق حالياً"
                      : "GPA & Grades is currently locked"
                  }
                  className="relative flex items-center gap-1 text-[13px] lg:text-[14px] whitespace-nowrap text-[var(--text-muted)] opacity-60 cursor-not-allowed"
                >
                  <Lock size={13} className="shrink-0" aria-hidden="true" />
                  <span>{navLabel}</span>
                </button>
              );
            }
            return (
              <a
                key={item.route}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex items-center text-[13px] lg:text-[14px] whitespace-nowrap transition-colors",
                  active
                    ? "text-[var(--text-primary)] font-semibold after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[var(--accent-primary)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                )}
              >
                {navLabel}
              </a>
            );
          })}
        </nav>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="flex items-center gap-2 h-8 px-2.5 text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-md bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer whitespace-nowrap"
          title={isAr ? "لوحة الأوامر السريعة" : "Quick Command Palette"}
          aria-label={isAr ? "بحث" : "Search"}
        >
          <Search size={14} className="shrink-0" />
          <span className="hidden sm:inline">
            {isAr ? "بحث..." : "Search..."}
          </span>
          <kbd className="hidden md:inline-block kbd-desktop-only text-[10px] font-mono tabular-nums text-[var(--text-muted)]">
            Ctrl K
          </kbd>
        </button>

        {hasCurrentStudent ? (
          <button
            type="button"
            onClick={onOpenRecords}
            className={cn(
              "hidden sm:flex items-center h-8 px-2.5 max-w-[160px] text-[13px] font-medium text-[var(--text-primary)] rounded-md hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer truncate",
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
            className="h-8 px-3 text-[13px] font-semibold rounded-md bg-[var(--accent-primary)] text-[var(--accent-primary-text)] hover:bg-[var(--accent-primary-hover)] transition-colors cursor-pointer whitespace-nowrap"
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
                  onClick={closeAnd(onOpenMajorSelector)}
                  className={menuItemClass}
                >
                  <span className="truncate">
                    {isAr
                      ? `تغيير التخصص (${displayMajorName})`
                      : `Change Major (${displayMajorName})`}
                  </span>
                </button>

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
