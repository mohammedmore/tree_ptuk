import React, { useEffect, useCallback, useRef } from "react";
import {
  Zap,
  Calendar,
  BookOpen,
  Clock,
  Lock,
  GraduationCap,
  X,
  Search,
  Download,
  Palette,
  Languages,
  Eye,
  EyeOff,
  PanelLeftClose,
  PanelLeftOpen,
  type LucideIcon,
} from "lucide-react";
import { cn } from "../../utils";
import { FEATURE_FLAGS } from "../../constants/featureFlags";
import { UI_COPY } from "../../constants/uiCopy";
import type { AppRoute } from "../../router";
import type { StudentSyncProfile } from "../../types";
import type { SupportedLanguage } from "../../i18n";

/**
 * Storage key for persisting sidebar collapse state across user sessions
 */
export const SIDEBAR_STORAGE_KEY = "planner_sidebar_collapsed";

/**
 * Reads the persisted sidebar collapse state from localStorage safely
 */
export function readSidebarCollapsedState(storage?: Storage): boolean {
  try {
    const s =
      storage ??
      (typeof window !== "undefined" ? window.localStorage : undefined);
    if (!s) return false;
    return s.getItem(SIDEBAR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

/**
 * Writes the sidebar collapse state to localStorage safely
 */
export function writeSidebarCollapsedState(
  collapsed: boolean,
  storage?: Storage,
): void {
  try {
    const s =
      storage ??
      (typeof window !== "undefined" ? window.localStorage : undefined);
    if (!s) return;
    s.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
  } catch {
    // Graceful no-op for storage quotas or private browsing restrictions
  }
}

/**
 * Validates whether a keydown event corresponds to the Alt+B / Option+B sidebar toggle shortcut.
 * Ignores keystrokes triggered inside text fields and inputs.
 */
export function isSidebarToggleShortcut(e: {
  altKey?: boolean;
  key?: string;
  code?: string;
  target?: { tagName?: string } | null;
}): boolean {
  if (!e.altKey) return false;
  const targetTag = e.target?.tagName?.toUpperCase();
  if (
    targetTag === "INPUT" ||
    targetTag === "TEXTAREA" ||
    targetTag === "SELECT"
  ) {
    return false;
  }
  const code = e.code;
  const key = e.key ? e.key.toLowerCase() : "";
  return code === "KeyB" || key === "b" || key === "لا";
}

/**
 * Navigation item definition for the 6 primary academic views
 */
export interface SidebarNavItem {
  route: AppRoute;
  href: string;
  labelAr: string;
  labelEn: string;
  icon: LucideIcon;
  descriptionAr: string;
  descriptionEn: string;
}

/**
 * The 5 canonical navigation routes of PTUK Academic Planner
 */
export const SIDEBAR_NAV_ITEMS: SidebarNavItem[] = [
  {
    route: "plan",
    href: "#/plan",
    labelAr: UI_COPY.planPageTitle,
    labelEn: UI_COPY.planPageTitleEn,
    icon: Zap,
    descriptionAr: UI_COPY.planPageDescription,
    descriptionEn: "Complete curriculum roadmap",
  },
  {
    route: "semester-planning",
    href: "#/semester-planning",
    labelAr: "تخطيط الفصل",
    labelEn: "Semester Planning",
    icon: Calendar,
    descriptionAr: "التخطيط الفصلي المقترح",
    descriptionEn: "Interactive semester course planning",
  },
  {
    route: "courses",
    href: "#/courses",
    labelAr: "المواد",
    labelEn: "Courses",
    icon: BookOpen,
    descriptionAr: "دليل مساقات التخصص",
    descriptionEn: "Course catalog and prerequisites",
  },
  {
    route: "schedule",
    href: "#/schedule",
    labelAr: "الجدول الأسبوعي",
    labelEn: "Weekly Schedule",
    icon: Clock,
    descriptionAr: "الجدول الأسبوعي التفاعلي",
    descriptionEn: "Interactive weekly timetable",
  },
  {
    route: "gpa",
    href: "#/gpa",
    labelAr: "المعدل والدرجات",
    labelEn: "GPA Calculator",
    icon: GraduationCap,
    descriptionAr: "المعدل والدرجات التراكمية",
    descriptionEn: "Cumulative GPA simulator",
  },
];

export interface AppSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  currentRoute: AppRoute | string;
  onNavigate: (route: AppRoute) => void;

  // Student & Academic Profile
  currentStudent?: Partial<StudentSyncProfile> | null;
  activeMajorName?: string;
  onSelectMajor?: () => void;
  onOpenMajorSelector?: () => void;
  syncTimeText?: string;
  isOnline?: boolean;
  isSyncing?: boolean;
  onOpenRecords?: () => void;
  onOpenRecordsModal?: () => void;

  // Secondary Tools
  onOpenCalendar?: () => void;
  onOpenCalendarModal?: () => void;
  onOpenExport?: () => void;
  onOpenExportModal?: () => void;
  onOpenCommandPalette: () => void;

  // Footer Actions
  onOpenThemeStudio: () => void;
  language: SupportedLanguage | "ar" | "en";
  onToggleLanguage: () => void;
  isPrivacyMasked: boolean;
  onTogglePrivacyMask: () => void;
  themeMode?: string;
  onCycleTheme?: () => void;
  isAdmin?: boolean;
}

/**
 * Editorial Academic Collapsible Sidebar & Mobile Drawer Component
 */
export const AppSidebar: React.FC<AppSidebarProps> = ({
  collapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
  currentRoute,
  onNavigate,
  currentStudent,
  activeMajorName = "الخطة الدراسية الجامعية",
  onSelectMajor,
  onOpenMajorSelector,
  syncTimeText = "الآن",
  isOnline = true,
  isSyncing: _isSyncing = false,
  onOpenRecords,
  onOpenRecordsModal,
  onOpenCalendar,
  onOpenCalendarModal,
  onOpenExport,
  onOpenExportModal,
  onOpenCommandPalette,
  onOpenThemeStudio,
  language,
  onToggleLanguage,
  isPrivacyMasked,
  onTogglePrivacyMask,
  themeMode: _themeMode,
  onCycleTheme: _onCycleTheme,
  isAdmin: _isAdmin = false,
}) => {
  const isAr = language === "ar";
  const handleSelectMajor = onOpenMajorSelector ?? onSelectMajor;
  const handleOpenRecords = onOpenRecordsModal ?? onOpenRecords;
  const handleOpenCalendar = onOpenCalendarModal ?? onOpenCalendar;
  const handleOpenExport = onOpenExportModal ?? onOpenExport;
  const mobileDrawerRef = useRef<HTMLDivElement>(null);
  const mobileCloseBtnRef = useRef<HTMLButtonElement>(null);

  // Initial focus + focus restoration for mobile drawer
  useEffect(() => {
    if (!isMobileOpen || typeof document === "undefined") return;
    const previouslyFocused = document.activeElement;
    (mobileCloseBtnRef.current ?? mobileDrawerRef.current)?.focus();

    return () => {
      if (
        previouslyFocused instanceof HTMLElement &&
        previouslyFocused.isConnected
      ) {
        previouslyFocused.focus();
      }
    };
  }, [isMobileOpen]);

  // Trap Tab/Shift+Tab focus and handle Escape inside open mobile drawer
  useEffect(() => {
    if (!isMobileOpen || typeof document === "undefined") return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseMobile();
        return;
      }

      if (e.key !== "Tab") return;
      const drawer = mobileDrawerRef.current;
      if (!drawer) return;

      const focusableElements = Array.from(
        drawer.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.getClientRects().length > 0);

      if (focusableElements.length === 0) {
        e.preventDefault();
        drawer.focus();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      if (!firstElement || !lastElement) {
        e.preventDefault();
        drawer.focus();
        return;
      }

      if (
        e.shiftKey &&
        (document.activeElement === firstElement ||
          !drawer.contains(document.activeElement))
      ) {
        e.preventDefault();
        lastElement.focus();
      } else if (
        !e.shiftKey &&
        (document.activeElement === lastElement ||
          !drawer.contains(document.activeElement))
      ) {
        e.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isMobileOpen, onCloseMobile]);

  const handleNavClick = useCallback(
    (route: AppRoute) => {
      onNavigate(route);
      if (isMobileOpen) {
        onCloseMobile();
      }
    },
    [onNavigate, isMobileOpen, onCloseMobile],
  );

  return (
    <>
      {/* =========================================================================
          1. Desktop Sidebar (>= 768px): Collapsible (260px expanded, 68px collapsed)
         ========================================================================= */}
      <aside
        className={cn(
          "hidden flex-col fixed top-0 bottom-0 start-0 z-[var(--z-sidebar)] bg-[var(--surface)] border-inline-end border-[var(--line)] overflow-hidden transition-[width] duration-200 ease select-none",
          collapsed ? "w-[68px]" : "w-[260px]",
        )}
        aria-label={isAr ? "القائمة الجانبية للتنقل" : "Sidebar Navigation"}
      >
        {/* Top Header Strip: Academic Insignia + Collapse Toggle (stacked cleanly when collapsed) */}
        <div
          className={cn(
            "h-[var(--topbar-h)] border-b border-[var(--line)] flex items-center shrink-0",
            collapsed ? "px-2 justify-center" : "px-3 justify-between gap-2",
          )}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-[var(--r-control)] bg-[var(--accent)] text-[var(--text-on-accent)] flex items-center justify-center font-bold font-['Noto_Naskh_Arabic',serif] text-sm shrink-0 shadow-2xs"
              title="جامعة فلسطين التقنية - خضوري"
            >
              خ
            </div>
            {!collapsed && (
              <div className="flex flex-col min-w-0 leading-tight">
                <span className="font-bold text-[14px] text-[var(--text)] font-['Noto_Naskh_Arabic',serif] truncate">
                  {isAr ? "بوابة خضوري" : "PTUK Planner"}
                </span>
                <span className="text-[10px] text-[var(--text-2)] truncate">
                  {isAr ? "التخطيط الأكاديمي" : "Academic Planning"}
                </span>
              </div>
            )}
          </div>

          {!collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-expanded="true"
              aria-label={
                isAr
                  ? "طي القائمة الجانبية (Alt+B)"
                  : "Collapse sidebar (Alt+B)"
              }
              title={isAr ? "طي القائمة (Alt+B)" : "Collapse sidebar (Alt+B)"}
              className="w-8 h-8 flex items-center justify-center rounded-[var(--r-control)] text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer shrink-0"
            >
              <PanelLeftClose size={16} />
            </button>
          )}
        </div>

        {/* Dedicated centered Expand Toggle row when collapsed to prevent overlap with brand badge */}
        {collapsed && (
          <div className="px-1.5 py-1.5 border-b border-[var(--line)]/60 flex items-center justify-center shrink-0">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-expanded="false"
              aria-label={
                isAr
                  ? "توسيع القائمة الجانبية (Alt+B)"
                  : "Expand sidebar (Alt+B)"
              }
              title={isAr ? "توسيع القائمة (Alt+B)" : "Expand sidebar (Alt+B)"}
              className="w-9 h-8 flex items-center justify-center rounded-[var(--r-control)] text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer shrink-0"
            >
              <PanelLeftOpen size={16} />
            </button>
          </div>
        )}

        {/* Scrollable Middle Container: Student Profile Card + Navigation + Secondary Tools */}
        <div
          className={cn(
            "flex-1 flex flex-col overflow-y-auto overflow-x-hidden min-h-0 [scrollbar-width:thin]",
            collapsed ? "px-1 py-2 gap-2" : "p-2 gap-3",
          )}
        >
          {/* Student Profile & Academic Context Card */}
          <div
            className={cn(
              "rounded-[var(--r-surface)] border border-[var(--line-control)] bg-[var(--sunken)] transition-all",
              collapsed ? "p-1 flex flex-col items-center" : "p-2.5",
            )}
          >
            {collapsed ? (
              <button
                type="button"
                onClick={
                  currentStudent
                    ? handleOpenRecords
                    : FEATURE_FLAGS.edugateImportEnabled
                      ? () => onNavigate("login")
                      : handleSelectMajor
                }
                title={
                  currentStudent
                    ? `${currentStudent.studentName || currentStudent.studentId} • ${activeMajorName}`
                    : FEATURE_FLAGS.edugateImportEnabled
                      ? isAr
                        ? "استيراد من Edugate"
                        : "Import from Edugate"
                      : activeMajorName
                }
                className="w-9 h-9 rounded-[var(--r-control)] flex items-center justify-center text-[var(--accent)] hover:bg-[var(--surface)] transition-colors cursor-pointer relative"
              >
                <GraduationCap size={18} />
                <span
                  className={cn(
                    "absolute bottom-1 end-1 w-2 h-2 rounded-full ring-2 ring-[var(--surface)]",
                    isOnline ? "bg-emerald-500" : "bg-amber-500",
                  )}
                />
              </button>
            ) : (
              <div className="flex flex-col gap-1.5 min-w-0">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <GraduationCap
                      size={15}
                      className="text-[var(--accent)] shrink-0"
                    />
                    <span
                      className={cn(
                        "text-[13px] font-semibold text-[var(--text)] truncate transition-all duration-200",
                        isPrivacyMasked && "blur-xs select-none opacity-80",
                      )}
                    >
                      {currentStudent
                        ? currentStudent.studentName || currentStudent.studentId
                        : isAr
                          ? "طالب زائر"
                          : "Guest Student"}
                    </span>
                  </div>
                  <div
                    className="flex items-center gap-1 shrink-0"
                    title={
                      isOnline
                        ? `${isAr ? "متصل" : "Online"} • ${syncTimeText}`
                        : isAr
                          ? "غير متصل"
                          : "Offline"
                    }
                  >
                    <span
                      className={cn(
                        "w-2 h-2 rounded-full",
                        isOnline ? "bg-emerald-500" : "bg-amber-500",
                      )}
                    />
                    <span className="text-[10px] text-[var(--text-2)] tabular-nums">
                      {syncTimeText}
                    </span>
                  </div>
                </div>

                {/* Major Selector Trigger */}
                <button
                  type="button"
                  onClick={handleSelectMajor}
                  className="w-full text-start text-[11px] text-[var(--text-2)] hover:text-[var(--text)] hover:underline truncate cursor-pointer transition-colors"
                  title={activeMajorName}
                >
                  {activeMajorName}
                </button>

                {/* Logged in action or visitor login */}
                {currentStudent ? (
                  <button
                    type="button"
                    onClick={handleOpenRecords}
                    className="w-full mt-0.5 text-start text-[10px] text-[var(--accent)] hover:underline cursor-pointer font-medium"
                  >
                    {isAr ? "عرض السجل الأكاديمي" : "View Academic Records"}
                  </button>
                ) : FEATURE_FLAGS.edugateImportEnabled ? (
                  <button
                    type="button"
                    onClick={() => onNavigate("login")}
                    className="w-full mt-0.5 text-start text-[10px] text-[var(--accent)] hover:underline cursor-pointer font-medium"
                  >
                    {isAr
                      ? "استيراد السجل من Edugate"
                      : "Import from Edugate"}
                  </button>
                ) : null}
              </div>
            )}
          </div>

          {/* Primary Navigation Links (6 Routes) */}
          <nav
            aria-label={isAr ? "روابط التنقل الرئيسية" : "Main Navigation"}
            className="flex flex-col gap-1"
          >
            {SIDEBAR_NAV_ITEMS.map((item) => {
              const isLocked = item.route === "gpa" && FEATURE_FLAGS.gpaLocked;
              const isActive = !isLocked && currentRoute === item.route;
              const Icon = item.icon;
              const label = isAr ? item.labelAr : item.labelEn;
              const description = isAr
                ? item.descriptionAr
                : item.descriptionEn;

              if (isLocked) {
                return (
                  <button
                    key={item.route}
                    type="button"
                    disabled
                    aria-disabled="true"
                    title={
                      isAr
                        ? "قسم المعدل والعلامات مغلق حالياً"
                        : "GPA & Grades is currently locked"
                    }
                    aria-label={
                      isAr ? `${label} (مغلق حالياً)` : `${label} (locked)`
                    }
                    className={cn(
                      "flex items-center rounded-[var(--r-control)] text-[13px] relative text-[var(--text-3)] opacity-55 cursor-not-allowed",
                      collapsed
                        ? "h-9 w-9 mx-auto justify-center"
                        : "h-9 px-2.5 gap-2.5",
                    )}
                  >
                    <Icon size={17} className="shrink-0" />
                    {!collapsed && (
                      <>
                        <span className="truncate flex-1 text-start">
                          {label}
                        </span>
                        <Lock
                          size={13}
                          className="shrink-0"
                          aria-hidden="true"
                        />
                      </>
                    )}
                  </button>
                );
              }

              return (
                <a
                  key={item.route}
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavClick(item.route);
                  }}
                  title={collapsed ? `${label} — ${description}` : description}
                  aria-label={label}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "flex items-center rounded-[var(--r-control)] transition-all no-underline cursor-pointer text-[13px] relative group",
                    collapsed
                      ? "h-9 w-9 mx-auto justify-center"
                      : "h-9 px-2.5 gap-2.5",
                    isActive
                      ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold shadow-2xs"
                      : "text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)]",
                  )}
                >
                  {/* Subtle active indicator strip on start edge */}
                  {isActive && (
                    <span className="absolute start-0 inset-y-1.5 w-[3px] bg-[var(--accent)] rounded-e-full" />
                  )}

                  <Icon
                    size={17}
                    className={cn(
                      "shrink-0 transition-transform",
                      isActive
                        ? "text-[var(--accent)]"
                        : "text-[var(--text-2)] group-hover:text-[var(--text)]",
                    )}
                  />

                  {!collapsed && <span className="truncate">{label}</span>}
                </a>
              );
            })}
          </nav>

          {/* Secondary Tools Section */}
          <div className="pt-2 mt-auto border-t border-[var(--line)] flex flex-col gap-1">
            {/* Quick Command Palette */}
            <button
              type="button"
              onClick={onOpenCommandPalette}
              title={isAr ? "لوحة الأوامر السريعة" : "Quick Command Palette"}
              aria-label={isAr ? "لوحة الأوامر السريعة" : "Command Palette"}
              className={cn(
                "flex items-center rounded-[var(--r-control)] text-[12px] text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer",
                collapsed
                  ? "h-9 w-9 mx-auto justify-center"
                  : "h-8 px-2.5 gap-2 justify-between",
              )}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Search size={15} className="shrink-0" />
                {!collapsed && (
                  <span className="truncate">
                    {isAr ? "لوحة الأوامر" : "Commands"}
                  </span>
                )}
              </div>
              {!collapsed && (
                <kbd className="kbd-desktop-only px-1.5 py-0.5 text-[10px] font-mono bg-[var(--surface)] border border-[var(--line-control)] rounded-[var(--r-control)] text-[var(--text-2)]">
                  Ctrl+K
                </kbd>
              )}
            </button>

            {/* Academic Calendar */}
            <button
              type="button"
              onClick={handleOpenCalendar}
              title={
                isAr
                  ? "التقويم الأكاديمي المعتمد"
                  : "Official Academic Calendar"
              }
              aria-label={isAr ? "التقويم الأكاديمي" : "Academic Calendar"}
              className={cn(
                "flex items-center rounded-[var(--r-control)] text-[12px] text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer",
                collapsed
                  ? "h-9 w-9 mx-auto justify-center"
                  : "h-8 px-2.5 gap-2",
              )}
            >
              <Calendar size={15} className="shrink-0 text-indigo-500" />
              {!collapsed && (
                <span className="truncate">
                  {isAr ? "التقويم الأكاديمي" : "Academic Calendar"}
                </span>
              )}
            </button>

            {/* Export Plan & Schedule */}
            <button
              type="button"
              onClick={handleOpenExport}
              title={
                isAr
                  ? "تصدير الخطة كملف PDF أو صورة"
                  : "Export Study Plan or Schedule"
              }
              aria-label={isAr ? "تصدير الخطة" : "Export Plan"}
              className={cn(
                "flex items-center rounded-[var(--r-control)] text-[12px] text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer",
                collapsed
                  ? "h-9 w-9 mx-auto justify-center"
                  : "h-8 px-2.5 gap-2",
              )}
            >
              <Download size={15} className="shrink-0" />
              {!collapsed && (
                <span className="truncate">
                  {isAr ? "تصدير الخطة" : "Export Plan"}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Footer Actions: Theme Studio, Language Switcher, Privacy Mask (stacked vertically when collapsed) */}
        <div
          className={cn(
            "border-t border-[var(--line)] flex items-center shrink-0 bg-[var(--sunken)]/40",
            collapsed
              ? "flex-col justify-center py-2 px-1 gap-1.5"
              : "flex-row justify-around p-2 gap-1",
          )}
        >
          {/* Theme Studio Modal Trigger */}
          <button
            type="button"
            onClick={onOpenThemeStudio}
            aria-label={
              isAr
                ? "استوديو تخصيص الثيمات والألوان"
                : "Theme Studio & Color Customizer"
            }
            title={
              isAr
                ? "استوديو تخصيص الثيمات وعجلة الألوان"
                : "Theme Studio & Color Customizer"
            }
            className={cn(
              "h-8 flex items-center justify-center rounded-[var(--r-control)] text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--surface)] transition-all cursor-pointer shrink-0",
              collapsed ? "w-9" : "w-8",
            )}
          >
            <Palette size={16} className="text-[var(--accent)]" />
          </button>

          {/* Language Switcher (Disabled until full EN dictionary & RTL/LTR parity across all pages — SPEC §6) */}
          <button
            type="button"
            disabled
            aria-disabled="true"
            onClick={onToggleLanguage}
            aria-label={
              isAr
                ? "الواجهة باللغة العربية حالياً — دعم الإنجليزية قيد التطوير"
                : "Arabic UI active — full English translation in progress"
            }
            title="الواجهة متوفرة حالياً باللغة العربية فقط (قيد الإعداد للإنجليزية)"
            className={cn(
              "h-8 flex items-center justify-center rounded-[var(--r-control)] text-[11px] font-bold text-[var(--text-2)] opacity-60 cursor-not-allowed border border-[var(--line-control)]/50 shrink-0",
              collapsed ? "w-9 px-0" : "px-2 gap-1",
            )}
          >
            <Languages size={14} className="shrink-0" />
            {!collapsed && <span>{isAr ? "AR" : "عربي"}</span>}
          </button>

          {/* Privacy Screen Mask */}
          <button
            type="button"
            onClick={onTogglePrivacyMask}
            aria-label={
              isPrivacyMasked
                ? isAr
                  ? "إيقاف وضع الخصوصية"
                  : "Disable privacy mask"
                : isAr
                  ? "تفعيل وضع الخصوصية"
                  : "Enable privacy mask"
            }
            title={
              isPrivacyMasked
                ? isAr
                  ? "وضع الخصوصية مفعل (العلامات مموهة)"
                  : "Privacy mask is ON"
                : isAr
                  ? "تفعيل وضع الخصوصية للأماكن العامة"
                  : "Enable privacy screen mask"
            }
            className={cn(
              "h-8 flex items-center justify-center rounded-[var(--r-control)] transition-all cursor-pointer shrink-0",
              collapsed ? "w-9" : "w-8",
              isPrivacyMasked
                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 shadow-2xs"
                : "text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--surface)]",
            )}
          >
            {isPrivacyMasked ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
      </aside>

      {/* =========================================================================
          2. Mobile Responsive Drawer (< 768px): Unmounted when closed for A11y
         ========================================================================= */}
      {isMobileOpen && (
        <>
          <div
            className="fixed inset-0 bg-[var(--scrim)] z-[calc(var(--z-sidebar)-1)] md:hidden transition-opacity duration-200"
            onClick={onCloseMobile}
            aria-hidden="true"
          />

          <div
            ref={mobileDrawerRef}
            role="dialog"
            aria-modal="true"
            aria-label={
              isAr ? "القائمة الجانبية للهاتف" : "Mobile Navigation Drawer"
            }
            tabIndex={-1}
            className={cn(
              "fixed top-0 bottom-0 start-0 z-[var(--z-sidebar)] w-[280px] max-w-[85vw] bg-[var(--surface)] border-inline-end border-[var(--line)] shadow-[var(--shadow-pop)] flex flex-col md:hidden transition-transform duration-200 ease translate-x-0",
            )}
          >
            {/* Mobile Header: Brand + Close Button */}
            <div className="h-[var(--topbar-h)] px-4 border-b border-[var(--line)] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-[var(--r-control)] bg-[var(--accent)] text-[var(--text-on-accent)] flex items-center justify-center font-bold font-['Noto_Naskh_Arabic',serif] text-sm">
                  خ
                </div>
                <div className="flex flex-col leading-tight">
                  <span className="font-bold text-[14px] text-[var(--text)] font-['Noto_Naskh_Arabic',serif]">
                    {isAr ? "بوابة خضوري" : "PTUK Planner"}
                  </span>
                  <span className="text-[10px] text-[var(--text-2)]">
                    {isAr ? "التخطيط الأكاديمي" : "Academic Planning"}
                  </span>
                </div>
              </div>

              <button
                ref={mobileCloseBtnRef}
                type="button"
                onClick={onCloseMobile}
                aria-label={isAr ? "إغلاق القائمة الجانبية" : "Close sidebar"}
                className="w-8 h-8 flex items-center justify-center rounded-[var(--r-control)] text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Mobile Drawer Scrollable Area */}
            <div className="flex-1 flex flex-col overflow-y-auto p-3 gap-3 min-h-0">
              {/* Mobile Student Profile Card */}
              <div className="p-3 rounded-[var(--r-surface)] border border-[var(--line-control)] bg-[var(--sunken)] flex flex-col gap-2">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <GraduationCap
                      size={16}
                      className="text-[var(--accent)] shrink-0"
                    />
                    <span
                      className={cn(
                        "text-[13px] font-semibold text-[var(--text)] truncate",
                        isPrivacyMasked && "blur-xs select-none opacity-80",
                      )}
                    >
                      {currentStudent
                        ? currentStudent.studentName || currentStudent.studentId
                        : isAr
                          ? "طالب زائر"
                          : "Guest Student"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className={cn(
                        "w-2 h-2 rounded-full",
                        isOnline ? "bg-emerald-500" : "bg-amber-500",
                      )}
                    />
                    <span className="text-[10px] text-[var(--text-2)] tabular-nums">
                      {syncTimeText}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onCloseMobile();
                    handleSelectMajor?.();
                  }}
                  className="w-full text-start text-[11px] text-[var(--text-2)] hover:text-[var(--text)] hover:underline truncate cursor-pointer"
                >
                  {activeMajorName}
                </button>

                {currentStudent ? (
                  <button
                    type="button"
                    onClick={() => {
                      onCloseMobile();
                      handleOpenRecords?.();
                    }}
                    className="w-full text-start text-[11px] text-[var(--accent)] hover:underline font-medium cursor-pointer"
                  >
                    {isAr
                      ? "عرض السجل الأكاديمي والمالي"
                      : "View Academic Records"}
                  </button>
                ) : FEATURE_FLAGS.edugateImportEnabled ? (
                  <button
                    type="button"
                    onClick={() => {
                      onCloseMobile();
                      onNavigate("login");
                    }}
                    className="w-full text-start text-[11px] text-[var(--accent)] hover:underline font-medium cursor-pointer"
                  >
                    {isAr ? "استيراد السجل من Edugate" : "Import from Edugate"}
                  </button>
                ) : null}
              </div>

              {/* Navigation Links in Mobile Drawer */}
              <nav
                aria-label={isAr ? "روابط الهاتف" : "Mobile Links"}
                className="flex flex-col gap-1"
              >
                {SIDEBAR_NAV_ITEMS.map((item) => {
                  const isLocked =
                    item.route === "gpa" && FEATURE_FLAGS.gpaLocked;
                  const isActive = !isLocked && currentRoute === item.route;
                  const Icon = item.icon;
                  const label = isAr ? item.labelAr : item.labelEn;

                  if (isLocked) {
                    return (
                      <button
                        key={item.route}
                        type="button"
                        disabled
                        aria-disabled="true"
                        aria-label={
                          isAr ? `${label} (مغلق حالياً)` : `${label} (locked)`
                        }
                        className="flex items-center gap-3 h-10 px-3 rounded-[var(--r-control)] text-[14px] text-[var(--text-3)] opacity-55 cursor-not-allowed"
                      >
                        <Icon size={18} className="shrink-0" />
                        <span className="truncate flex-1 text-start">
                          {label}
                        </span>
                        <Lock
                          size={14}
                          className="shrink-0"
                          aria-hidden="true"
                        />
                      </button>
                    );
                  }

                  return (
                    <a
                      key={item.route}
                      href={item.href}
                      onClick={(e) => {
                        e.preventDefault();
                        handleNavClick(item.route);
                      }}
                      aria-label={label}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-3 h-10 px-3 rounded-[var(--r-control)] transition-all no-underline cursor-pointer text-[14px]",
                        isActive
                          ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold border-s-2 border-[var(--accent)]"
                          : "text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)]",
                      )}
                    >
                      <Icon size={18} className="shrink-0" />
                      <span className="truncate">{label}</span>
                    </a>
                  );
                })}
              </nav>

              {/* Secondary Mobile Actions */}
              <div className="pt-2 mt-auto border-t border-[var(--line)] flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onCloseMobile();
                    onOpenCommandPalette();
                  }}
                  className="flex items-center gap-3 h-9 px-3 rounded-[var(--r-control)] text-[13px] text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] cursor-pointer"
                >
                  <Search size={16} />
                  <span>{isAr ? "لوحة الأوامر" : "Command Palette"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onCloseMobile();
                    handleOpenCalendar?.();
                  }}
                  className="flex items-center gap-3 h-9 px-3 rounded-[var(--r-control)] text-[13px] text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] cursor-pointer"
                >
                  <Calendar size={16} className="text-indigo-500" />
                  <span>
                    {isAr ? "التقويم الأكاديمي" : "Academic Calendar"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onCloseMobile();
                    handleOpenExport?.();
                  }}
                  className="flex items-center gap-3 h-9 px-3 rounded-[var(--r-control)] text-[13px] text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] cursor-pointer"
                >
                  <Download size={16} />
                  <span>{isAr ? "تصدير الخطة" : "Export Plan"}</span>
                </button>
              </div>
            </div>

            {/* Mobile Drawer Footer Actions */}
            <div className="p-3 border-t border-[var(--line)] flex items-center justify-between shrink-0 bg-[var(--sunken)]/40">
              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  onOpenThemeStudio();
                }}
                className="flex items-center gap-2 h-9 px-3 rounded-[var(--r-control)] text-[12px] font-medium text-[var(--text)] hover:bg-[var(--surface)] border border-[var(--line-control)] cursor-pointer"
              >
                <Palette size={16} className="text-[var(--accent)]" />
                <span>{isAr ? "استوديو الثيمات" : "Theme Studio"}</span>
              </button>

              <div className="flex items-center gap-1.5">
                {/* Language Switcher (Disabled until full EN dictionary & RTL/LTR parity across all pages — SPEC §6) */}
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  onClick={onToggleLanguage}
                  title="الواجهة متوفرة حالياً باللغة العربية فقط (قيد الإعداد للإنجليزية)"
                  className="h-9 px-2.5 flex items-center gap-1 rounded-[var(--r-control)] text-xs font-bold text-[var(--text-2)] opacity-60 border border-[var(--line-control)]/50 cursor-not-allowed"
                >
                  <Languages size={14} className="text-[var(--accent)]" />
                  <span>{isAr ? "AR" : "عربي"}</span>
                </button>

                <button
                  type="button"
                  onClick={onTogglePrivacyMask}
                  aria-label={
                    isPrivacyMasked
                      ? isAr
                        ? "إيقاف وضع الخصوصية"
                        : "Disable privacy mask"
                      : isAr
                        ? "تفعيل وضع الخصوصية"
                        : "Enable privacy mask"
                  }
                  className={cn(
                    "w-9 h-9 flex items-center justify-center rounded-[var(--r-control)] cursor-pointer border",
                    isPrivacyMasked
                      ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30"
                      : "text-[var(--text)] hover:bg-[var(--surface)] border-[var(--line-control)]",
                  )}
                >
                  {isPrivacyMasked ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
};
