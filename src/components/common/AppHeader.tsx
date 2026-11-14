import React, { useEffect, useRef } from "react";
import {
  Download,
  FileSpreadsheet,
  GraduationCap,
  LogOut,
  Menu,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Share2,
  Sliders,
  Upload,
} from "lucide-react";
import type { AppRoute } from "../../router";
import { useUIStore } from "../../stores/useUIStore";
import { SyncStatusPill } from "./SyncStatusPill";

export interface AppHeaderProps {
  currentRoute: AppRoute;
  language: "ar" | "en";
  activeMajorName: string;
  syncTimeText: string;
  isAdmin: boolean;
  hasCurrentStudent: boolean;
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

const ROUTE_TITLES: Record<AppRoute, { ar: string; en: string }> = {
  plan: { ar: "الخطة الاسترشادية", en: "Curriculum Plan" },
  "semester-planning": { ar: "تخطيط الفصل", en: "Semester Planning" },
  courses: { ar: "دليل المساقات", en: "Course Catalog" },
  schedule: { ar: "الجدول الأسبوعي", en: "Weekly Schedule" },
  registration: { ar: "تسجيل الفصل", en: "Online Registration" },
  gpa: { ar: "المعدل والدرجات", en: "GPA Calculator" },
  login: { ar: "تسجيل الدخول", en: "Student Portal Login" },
  calendar: { ar: "التقويم الأكاديمي", en: "Academic Calendar" },
};

export const AppHeader: React.FC<AppHeaderProps> = ({
  currentRoute,
  language,
  activeMajorName,
  syncTimeText,
  isAdmin,
  hasCurrentStudent,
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
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [setIsToolsMenuOpen]);

  const routeLabel =
    ROUTE_TITLES[currentRoute]?.[language] ??
    (language === "ar" ? "بوابة التخطيط" : "Planner");

  return (
    <header className="h-[46px] bg-[var(--bg)] border-b border-[var(--line)] sticky top-0 z-[var(--z-sticky)] px-3 sm:px-4 flex items-center justify-between overflow-x-clip select-none shrink-0">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label={
            language === "ar"
              ? "فتح القائمة الجانبية للتنقل"
              : "Open navigation sidebar"
          }
          className="md:hidden p-1.5 -ms-1 text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] rounded-[var(--r-control)] transition-colors cursor-pointer"
        >
          <Menu size={18} />
        </button>

        <div className="flex items-center gap-1.5 text-[13px] sm:text-[14px] truncate">
          <span className="text-[var(--text-2)] font-medium hidden sm:inline">
            {language === "ar" ? "بوابة خضوري" : "PTUK"}
          </span>
          <span className="text-[var(--text-3)] hidden sm:inline">/</span>
          <span className="font-semibold text-[var(--text)] font-['Noto_Naskh_Arabic',serif] truncate">
            {routeLabel}
          </span>

          {activeMajorName && (
            <span className="hidden lg:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--sunken)] text-[var(--text-2)] border border-[var(--line-control)] truncate max-w-[200px]">
              {activeMajorName}
            </span>
          )}
        </div>

        <a
          href="#/registration"
          className="sr-only focus:not-sr-only text-[12px] text-[var(--accent)]"
        >
          {language === "ar" ? "تسجيل الفصل" : "Online Registration"}
        </a>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="flex items-center gap-1.5 h-8 px-2 sm:px-2.5 text-[12px] sm:text-[13px] text-[var(--text-2)] hover:text-[var(--text)] border border-[var(--line-control)] rounded-[var(--r-control)] bg-[var(--surface)] hover:bg-[var(--sunken)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title={
            language === "ar"
              ? "لوحة الأوامر السريعة (Ctrl+K)"
              : "Quick Command Palette (Ctrl+K)"
          }
        >
          <Search size={14} className="shrink-0" />
          <span className="hidden sm:inline whitespace-nowrap">
            {language === "ar" ? "أوامر" : "Commands"}
          </span>
          <kbd className="hidden md:inline-block px-1 py-0.2 rounded text-[10px] font-mono bg-[var(--sunken)] border border-[var(--line-control)] whitespace-nowrap">
            Ctrl+K
          </kbd>
        </button>

        <div className="hidden lg:flex items-center shrink-0">
          <SyncStatusPill
            isOnline={
              typeof navigator !== "undefined" ? navigator.onLine : true
            }
            lastSyncText={syncTimeText}
            onClick={() => {
              if (isAdmin) {
                onOpenSystemHealth();
              } else {
                const online =
                  typeof navigator !== "undefined" ? navigator.onLine : true;
                showAppToast(
                  online
                    ? `${language === "ar" ? "حالة الاتصال: متصل • آخر تحديث لقواعد البيانات:" : "Status: Online • Last updated:"} ${syncTimeText}`
                    : language === "ar"
                      ? "أنت تعمل حالياً في وضع عدم الاتصال (Offline)."
                      : "You are currently working in offline mode.",
                );
              }
            }}
          />
        </div>

        <div className="relative" ref={toolsMenuRef}>
          <button
            type="button"
            onClick={() => setIsToolsMenuOpen(!isToolsMenuOpen)}
            aria-label={
              language === "ar"
                ? "قائمة الخيارات والأدوات"
                : "Tools and options menu"
            }
            title={
              language === "ar"
                ? "قائمة الأدوات والإعدادات"
                : "Tools and options"
            }
            aria-expanded={isToolsMenuOpen}
            className="w-8 h-8 flex items-center justify-center rounded-[var(--r-control)] text-[var(--text)] hover:bg-[var(--sunken)] active:scale-95 transition-all cursor-pointer"
          >
            <MoreHorizontal size={18} />
          </button>

          {isToolsMenuOpen && (
            <div
              role="menu"
              className="absolute end-0 top-full mt-1.5 w-60 bg-[var(--surface)] border border-[var(--line)] rounded-[var(--r-surface)] shadow-[var(--shadow-pop)] py-1 z-[var(--z-menu)] animate-in fade-in duration-100 divide-y divide-[var(--line)] text-start"
            >
              <div className="py-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    onOpenMajorSelector();
                  }}
                  className="w-full h-8 px-3.5 text-start text-[13px] text-[var(--text)] hover:bg-[var(--sunken)] transition-colors flex items-center justify-between cursor-pointer"
                >
                  <span>
                    {language === "ar"
                      ? `تغيير التخصص (${activeMajorName})`
                      : `Change Major (${activeMajorName})`}
                  </span>
                  <GraduationCap size={15} className="text-[var(--text-3)]" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    onOpenAddCourse();
                  }}
                  className="w-full h-8 px-3.5 text-start text-[13px] text-[var(--text)] hover:bg-[var(--sunken)] transition-colors flex items-center justify-between cursor-pointer"
                >
                  <span>
                    {language === "ar"
                      ? "إضافة مادة خاصة / معادلة"
                      : "Add Custom / Transferred Course"}
                  </span>
                  <Plus size={14} className="text-[var(--text-3)]" />
                </button>
              </div>

              <div className="py-1">
                <button
                  type="button"
                  onClick={onOpenShare}
                  className="w-full h-8 px-3.5 text-start text-[13px] text-[var(--text)] hover:bg-[var(--sunken)] transition-colors flex items-center justify-between cursor-pointer"
                >
                  <span>
                    {language === "ar"
                      ? "مشاركة الجدول / رمز QR"
                      : "Share Schedule / QR Code"}
                  </span>
                  <Share2 size={14} className="text-[var(--text-3)]" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    onOpenLoadSchedule();
                  }}
                  className="w-full h-8 px-3.5 text-start text-[13px] text-[var(--text)] hover:bg-[var(--sunken)] transition-colors flex items-center justify-between cursor-pointer"
                >
                  <span>
                    {language === "ar"
                      ? "استرجاع جدول سحابي برمز"
                      : "Load Cloud Schedule by Code"}
                  </span>
                  <Download size={14} className="text-[var(--text-3)]" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    onOpenExport();
                  }}
                  className="w-full h-8 px-3.5 text-start text-[13px] text-[var(--text)] hover:bg-[var(--sunken)] transition-colors flex items-center justify-between cursor-pointer"
                >
                  <span>
                    {language === "ar"
                      ? "تصدير الخطة (PDF / صور)"
                      : "Export Plan (PDF / Images)"}
                  </span>
                  <Download size={14} className="text-[var(--text-3)]" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    onTriggerImportCsv();
                  }}
                  className="w-full h-8 px-3.5 text-start text-[13px] text-[var(--text)] hover:bg-[var(--sunken)] transition-colors flex items-center justify-between cursor-pointer"
                >
                  <span>
                    {language === "ar"
                      ? "استيراد خطة من CSV"
                      : "Import Plan from CSV"}
                  </span>
                  <Upload size={14} className="text-[var(--text-3)]" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    onExportCsv();
                  }}
                  className="w-full h-8 px-3.5 text-start text-[13px] text-[var(--text)] hover:bg-[var(--sunken)] transition-colors flex items-center justify-between cursor-pointer"
                >
                  <span>
                    {language === "ar"
                      ? "تصدير الخطة إلى CSV"
                      : "Export Plan to CSV"}
                  </span>
                  <FileSpreadsheet size={14} className="text-[var(--text-3)]" />
                </button>
              </div>

              <div className="py-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    onOpenComparison();
                  }}
                  className="w-full h-8 px-3.5 text-start text-[13px] text-[var(--text)] hover:bg-[var(--sunken)] transition-colors flex items-center justify-between cursor-pointer"
                >
                  <span>
                    {language === "ar"
                      ? "مقارنة المساقات الاختيارية"
                      : "Compare Elective Courses"}
                  </span>
                  <Sliders size={14} className="text-[var(--text-3)]" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    window.print();
                  }}
                  className="w-full h-8 px-3.5 text-start text-[13px] text-[var(--text)] hover:bg-[var(--sunken)] transition-colors flex items-center justify-between cursor-pointer"
                >
                  <span>
                    {language === "ar"
                      ? "طباعة الخطة الورقية (A4)"
                      : "Print Academic Plan (A4)"}
                  </span>
                  <Printer size={14} className="text-[var(--text-3)]" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    onOpenSupport();
                  }}
                  className="w-full h-8 px-3.5 text-start text-[13px] text-[var(--text)] hover:bg-[var(--sunken)] transition-colors flex items-center justify-between cursor-pointer"
                >
                  <span>
                    {language === "ar"
                      ? "الدعم والملاحظات"
                      : "Support & Feedback"}
                  </span>
                  <MessageCircle size={14} className="text-[var(--text-3)]" />
                </button>
              </div>

              <div className="py-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    onOpenResetConfirm();
                  }}
                  className="w-full h-8 px-3.5 text-start text-[13px] text-[var(--danger)] hover:bg-[var(--danger-soft)] transition-colors flex items-center justify-between cursor-pointer font-medium"
                >
                  <span>
                    {language === "ar"
                      ? "إعادة ضبط الخطة"
                      : "Reset Academic Plan"}
                  </span>
                  <RotateCcw size={14} />
                </button>

                {hasCurrentStudent && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsToolsMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full h-8 px-3.5 text-start text-[13px] text-[var(--text-2)] hover:bg-[var(--sunken)] transition-colors flex items-center justify-between cursor-pointer"
                  >
                    <span>
                      {language === "ar" ? "تسجيل الخروج" : "Sign Out"}
                    </span>
                    <LogOut size={14} />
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
