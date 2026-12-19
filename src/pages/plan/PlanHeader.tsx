import React from "react";
import {
  ArrowLeftRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  GraduationCap,
  LayoutList,
  Lock,
  Map as MapIcon,
  Plus,
  RefreshCw,
  Search,
  Share2,
} from "lucide-react";
import { isCseMajor } from "../../constants";
import { UI_COPY } from "../../constants/uiCopy";
import type { AdvisoryPlanResult } from "../../core/advisoryPlan";
import type {
  AcademicStandingInfo,
  YearProgressSummary,
} from "../../core/courseProgress";
import type { CriticalPathResult, LayoutMode } from "../../core/graphLayout";
import type { Course } from "../../data";
import { cn } from "../../utils";
import { PlanCategoryBreakdown } from "./PlanCategoryBreakdown";
import { PlanFilterBar } from "./PlanFilterBar";

interface PlanHeaderProps {
  viewMode: "map" | "list";
  setViewMode: (mode: "map" | "list") => void;
  earnedCredits: number;
  totalDegreeCredits: number;
  progressPercent: number;
  remainingCredits: number;
  estimatedSemestersNeeded: number;
  showCategoryBreakdown: boolean;
  setShowCategoryBreakdown: React.Dispatch<React.SetStateAction<boolean>>;
  activeMajorName: string;
  activeMajorId?: string;
  onSelectMajor: () => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  optionsMenuRef: React.RefObject<HTMLDivElement | null>;
  isOptionsMenuOpen: boolean;
  setIsOptionsMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  onOpenTransferModal: () => void;
  onAddCourse?: () => void;
  onOpenExportModal: () => void;
  onSharePlanUrl: () => void;
  onSyncFromPortal: () => void;
  yearlyProgress: YearProgressSummary[];
  effectiveCategoryRequirements: Record<string, number>;
  completedCreditsPerCategory: Record<string, number>;
  standingInfo: AcademicStandingInfo;
  capstoneThreshold: number;
  fieldTrainingThreshold: number;
  statusFilter: "all" | "available" | "completed" | "remaining";
  setStatusFilter: (s: "all" | "available" | "completed" | "remaining") => void;
  availableCount: number;
  completedCount: number;
  totalCoursesCount: number;
  criticalPathResult: CriticalPathResult;
  activeCriticalPathId: string | "all" | null;
  setActiveCriticalPathId: (id: string | "all" | null) => void;
  setPinnedCourseId: (id: string | null) => void;
  setA11yMessage: (msg: string) => void;
  showGrades: boolean;
  setShowGrades: React.Dispatch<React.SetStateAction<boolean>>;
  layoutMode: LayoutMode;
  setLayoutMode: (mode: LayoutMode) => void;
  advisoryPlan: AdvisoryPlanResult;
  yearFilter: string;
  setYearFilter: (y: string) => void;
  categoryFilter: string;
  setCategoryFilter: (cat: string) => void;
  categories: string[];
  seasonFilter: "all" | "first" | "second" | "summer";
  setSeasonFilter: (s: "all" | "first" | "second" | "summer") => void;
  hasActiveFilters: boolean;
  filteredCount: number;
  clearAllFilters: () => void;
  pinnedCourseId: string | null;
  coursesById: Map<string, Course>;
}

export const PlanHeader: React.FC<PlanHeaderProps> = (props) => {
  const {
    viewMode,
    setViewMode,
    earnedCredits,
    totalDegreeCredits,
    progressPercent,
    remainingCredits,
    estimatedSemestersNeeded,
    showCategoryBreakdown,
    setShowCategoryBreakdown,
    activeMajorName,
    activeMajorId,
    onSelectMajor,
    searchInputRef,
    searchQuery,
    setSearchQuery,
    optionsMenuRef,
    isOptionsMenuOpen,
    setIsOptionsMenuOpen,
    onOpenTransferModal,
    onAddCourse,
    onOpenExportModal,
    onSharePlanUrl,
    onSyncFromPortal,
    yearlyProgress,
    effectiveCategoryRequirements,
    completedCreditsPerCategory,
    standingInfo,
    capstoneThreshold,
    fieldTrainingThreshold,
  } = props;

  return (
    <header className="px-4 sm:px-6 py-3 border-b border-[var(--line)] bg-[var(--bg)] shrink-0 space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-[24px] sm:text-[26px] font-semibold text-[var(--text)] font-['Noto_Naskh_Arabic',serif] leading-tight m-0">
              {UI_COPY.planPageTitle}
            </h1>

            <div className="hidden md:flex items-center border border-[var(--line-control)] rounded-[var(--r-control)] overflow-hidden bg-[var(--surface)]">
              <button
                type="button"
                aria-pressed={viewMode === "map"}
                onClick={() => setViewMode("map")}
                className={cn(
                  "px-3 py-1 text-[13px] font-medium transition-colors cursor-pointer flex items-center gap-1",
                  viewMode === "map"
                    ? "bg-[var(--accent)] text-[var(--text-on-accent)]"
                    : "text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)]",
                )}
              >
                <MapIcon size={14} />
                <span>الخريطة</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "list"}
                onClick={() => setViewMode("list")}
                className={cn(
                  "px-3 py-1 text-[13px] font-medium transition-colors cursor-pointer flex items-center gap-1",
                  viewMode === "list"
                    ? "bg-[var(--accent)] text-[var(--text-on-accent)]"
                    : "text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)]",
                )}
              >
                <LayoutList size={14} />
                <span>القوائم</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[var(--text-2)] mt-1">
            <span>
              الإنجاز:{" "}
              <span className="privacy-sensitive font-semibold text-[var(--text)]">
                {earnedCredits} من {totalDegreeCredits} س
              </span>
            </span>
            <span
              dir="ltr"
              className="tabular-nums font-semibold text-[var(--text)] privacy-sensitive"
            >
              ({progressPercent}%)
            </span>
            <span>•</span>
            <span>
              المتبقي:{" "}
              <strong className="text-[var(--text)] privacy-sensitive">
                {remainingCredits} س
              </strong>
            </span>
            <span>•</span>
            <span className="text-[var(--accent)] font-medium privacy-sensitive">
              التخرج التقديري:{" "}
              {estimatedSemestersNeeded > 0
                ? `خلال ${estimatedSemestersNeeded} فصول`
                : "مستوفي الساعات!"}
            </span>
            <button
              type="button"
              aria-expanded={showCategoryBreakdown}
              onClick={() => setShowCategoryBreakdown((prev) => !prev)}
              className="text-[12px] text-[var(--accent)] hover:underline mr-1 cursor-pointer flex items-center gap-0.5"
            >
              <span>تفاصيل المتطلبات</span>
              {showCategoryBreakdown ? (
                <ChevronUp size={13} />
              ) : (
                <ChevronDown size={13} />
              )}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5 w-full sm:w-auto justify-between sm:justify-end">
          <button
            type="button"
            onClick={onSelectMajor}
            className="min-h-[var(--control-h)] px-2.5 sm:px-3 text-[12px] sm:text-[13px] text-[var(--text-2)] hover:text-[var(--text)] border border-[var(--line-control)] rounded-[var(--r-control)] bg-[var(--surface)] hover:bg-[var(--sunken)] transition-colors cursor-pointer flex items-center gap-1 max-w-[140px] sm:max-w-none"
          >
            <span className="truncate">
              التخصص:{" "}
              {activeMajorName ||
                (isCseMajor(activeMajorId)
                  ? "هندسة أنظمة الحاسوب"
                  : "تخصص الطالب")}
            </span>
            <ChevronDown size={13} className="text-[var(--text-2)] shrink-0" />
          </button>

          <div className="relative flex-1 sm:flex-initial">
            <Search
              size={14}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-2)] pointer-events-none"
            />
            <label htmlFor="plan-course-search" className="sr-only">
              بحث في المساقات
            </label>
            <input
              id="plan-course-search"
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={UI_COPY.searchCoursePlaceholder}
              className="w-full sm:w-48 h-[var(--control-h)] pr-7 pl-2.5 md:pl-14 text-[12.5px] bg-[var(--surface)] border border-[var(--line-control)] rounded-[var(--r-control)] text-[var(--text)] placeholder:text-[var(--text-2)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] transition-all"
            />
            <kbd
              aria-hidden="true"
              className="hidden md:inline-flex kbd-desktop-only items-center pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 px-1 py-0.5 rounded text-[10px] font-mono bg-[var(--sunken)] border border-[var(--line-control)] text-[var(--text-2)]"
            >
              Ctrl+K
            </kbd>
          </div>

          <div className="relative shrink-0" ref={optionsMenuRef}>
            <button
              type="button"
              aria-expanded={isOptionsMenuOpen}
              onClick={() => setIsOptionsMenuOpen((prev) => !prev)}
              className="min-h-[var(--control-h)] px-2.5 sm:px-3 text-[12px] sm:text-[13px] text-[var(--text-2)] hover:text-[var(--text)] border border-[var(--line-control)] rounded-[var(--r-control)] bg-[var(--surface)] hover:bg-[var(--sunken)] transition-colors cursor-pointer flex items-center gap-1"
            >
              <span>خيارات</span>
              <ChevronDown
                size={13}
                className={cn(
                  "transition-transform duration-150",
                  isOptionsMenuOpen && "rotate-180",
                )}
              />
            </button>

            {isOptionsMenuOpen && (
              <div className="absolute left-0 top-full mt-1.5 w-56 bg-[var(--surface)] border border-[var(--line)] rounded-[var(--r-control)] z-50 py-1.5 text-[12.5px]">
                <button
                  type="button"
                  onClick={() => {
                    setIsOptionsMenuOpen(false);
                    onOpenTransferModal();
                  }}
                  className="w-full px-3.5 py-2 text-right hover:bg-[var(--sunken)] flex items-center gap-2.5 cursor-pointer text-[var(--text)]"
                >
                  <ArrowLeftRight
                    size={15}
                    className="text-[var(--accent)] shrink-0"
                  />
                  <span>محاكاة تحويل التخصص</span>
                </button>

                {onAddCourse && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsOptionsMenuOpen(false);
                      onAddCourse();
                    }}
                    className="w-full px-3.5 py-2 text-right hover:bg-[var(--sunken)] flex items-center gap-2.5 cursor-pointer text-[var(--text)]"
                  >
                    <Plus size={15} className="text-[var(--accent)] shrink-0" />
                    <span>إضافة مادة حرة / معادلة</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setIsOptionsMenuOpen(false);
                    onOpenExportModal();
                  }}
                  className="w-full px-3.5 py-2 text-right hover:bg-[var(--sunken)] flex items-center gap-2.5 cursor-pointer text-[var(--text)]"
                >
                  <Download
                    size={15}
                    className="text-[var(--accent)] shrink-0"
                  />
                  <span>تصدير الخطة (PDF / صورة)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsOptionsMenuOpen(false);
                    onSharePlanUrl();
                  }}
                  className="w-full px-3.5 py-2 text-right hover:bg-[var(--sunken)] flex items-center gap-2.5 cursor-pointer text-[var(--text)]"
                >
                  <Share2 size={15} className="text-[var(--accent)] shrink-0" />
                  <span>مشاركة رابط الخطة</span>
                </button>

                <div className="my-1 border-t border-[var(--line)]" />

                <button
                  type="button"
                  onClick={() => {
                    setIsOptionsMenuOpen(false);
                    onSyncFromPortal();
                  }}
                  className="w-full px-3.5 py-2 text-right hover:bg-[var(--sunken)] flex items-center gap-2.5 cursor-pointer text-[var(--text-2)] hover:text-[var(--text)]"
                >
                  <RefreshCw size={15} className="shrink-0" />
                  <span>مزامنة بورتال خضوري</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="w-full h-[2px] bg-[var(--line)] overflow-hidden">
        <div
          className="h-full bg-[var(--accent)] transition-all duration-[var(--dur-2)]"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* P1.3: Senior Capstone & Field Training Eligibility Rule Strip */}
      <section
        aria-label="أهلية التدريب الميداني ومشروع التخرج"
        className="pt-2.5 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-[12px]"
      >
        <h2 className="font-title text-[14px] font-semibold text-[var(--text)] flex items-center gap-1.5 m-0">
          <GraduationCap size={15} className="text-[var(--accent)] shrink-0" />
          <span className="tabular-nums">
            أهلية متطلبات التخرج ({totalDegreeCredits} س)
          </span>
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border font-semibold text-[11.5px]",
              standingInfo.canRegisterFieldTraining
                ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/30"
                : "bg-[var(--sunken)] text-[var(--text-2)] border-[var(--line-control)]",
            )}
          >
            {standingInfo.canRegisterFieldTraining ? (
              <CheckCircle2 size={12} className="shrink-0" />
            ) : (
              <Lock size={11} className="shrink-0" />
            )}
            <span>
              التدريب الميداني ({fieldTrainingThreshold} س):{" "}
              {standingInfo.canRegisterFieldTraining
                ? "مؤهل للتسجيل"
                : `متبقي ${standingInfo.creditsToFieldTraining} س`}
            </span>
          </span>

          <span
            className={cn(
              "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border font-semibold text-[11.5px]",
              standingInfo.canRegisterGradProject
                ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/30"
                : "bg-[var(--sunken)] text-[var(--text-2)] border-[var(--line-control)]",
            )}
          >
            {standingInfo.canRegisterGradProject ? (
              <CheckCircle2 size={12} className="shrink-0" />
            ) : (
              <Lock size={11} className="shrink-0" />
            )}
            <span>
              مشروع التخرج ({capstoneThreshold} س):{" "}
              {standingInfo.canRegisterGradProject
                ? "مؤهل للتسجيل"
                : `متبقي ${standingInfo.creditsToGradProject} س`}
            </span>
          </span>
        </div>
      </section>

      {progressPercent >= 100 && (
        <div className="p-3.5 bg-[var(--surface)] border border-[var(--line)] rounded-[8px] flex flex-wrap items-center justify-between gap-3 text-[var(--text)]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-[8px] bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <GraduationCap size={18} />
            </div>
            <div>
              <div className="text-[13.5px] font-bold text-[var(--text)]">
                مبارك! لقد استوفيت كافة متطلبات التخرج (100%)
              </div>
              <p className="text-[12px] text-[var(--text-2)] mt-0.5 m-0">
                أتممت {earnedCredits} من أصل {totalDegreeCredits} ساعة معتمدة
                بنجاح. يمكنك الآن تصدير تقرير التخرج الشامل.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenExportModal}
            className="px-3.5 py-1.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-[12.5px] font-semibold rounded-[8px] flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Download size={14} />
            <span>تصدير تقرير التخرج</span>
          </button>
        </div>
      )}

      {showCategoryBreakdown && (
        <PlanCategoryBreakdown
          totalDegreeCredits={totalDegreeCredits}
          yearlyProgress={yearlyProgress}
          effectiveCategoryRequirements={effectiveCategoryRequirements}
          completedCreditsPerCategory={completedCreditsPerCategory}
        />
      )}

      <PlanFilterBar
        statusFilter={props.statusFilter}
        setStatusFilter={props.setStatusFilter}
        availableCount={props.availableCount}
        completedCount={props.completedCount}
        totalCoursesCount={props.totalCoursesCount}
        criticalPathResult={props.criticalPathResult}
        activeCriticalPathId={props.activeCriticalPathId}
        setActiveCriticalPathId={props.setActiveCriticalPathId}
        setPinnedCourseId={props.setPinnedCourseId}
        setA11yMessage={props.setA11yMessage}
        showGrades={props.showGrades}
        setShowGrades={props.setShowGrades}
        layoutMode={props.layoutMode}
        setLayoutMode={props.setLayoutMode}
        advisoryPlan={props.advisoryPlan}
        yearFilter={props.yearFilter}
        setYearFilter={props.setYearFilter}
        categoryFilter={props.categoryFilter}
        setCategoryFilter={props.setCategoryFilter}
        categories={props.categories}
        seasonFilter={props.seasonFilter}
        setSeasonFilter={props.setSeasonFilter}
        hasActiveFilters={props.hasActiveFilters}
        filteredCount={props.filteredCount}
        clearAllFilters={props.clearAllFilters}
        pinnedCourseId={props.pinnedCourseId}
        coursesById={props.coursesById}
      />
    </header>
  );
};
