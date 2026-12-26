import React, { useEffect, useRef } from "react";
import { CheckCircle2, ChevronDown, Lock, MoreHorizontal } from "lucide-react";
import type { AdvisoryPlanResult } from "../../core/advisoryPlan";
import type {
  AcademicStandingInfo,
  YearProgressSummary,
} from "../../core/courseProgress";
import type { CriticalPathResult, LayoutMode } from "../../core/graphLayout";
import type { Course } from "../../data";
import { cn } from "../../utils";
import { PlanCategoryBreakdown } from "./PlanCategoryBreakdown";
import {
  PlanActiveBars,
  PlanFiltersPopover,
  PlanStatusTabs,
} from "./PlanFilterBar";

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
    estimatedSemestersNeeded,
    showCategoryBreakdown,
    setShowCategoryBreakdown,
    activeMajorName,
    onSelectMajor,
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

  const detailsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showCategoryBreakdown) return;
    const onDown = (e: MouseEvent) => {
      if (
        detailsRef.current &&
        !detailsRef.current.contains(e.target as Node)
      ) {
        setShowCategoryBreakdown(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowCategoryBreakdown(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [showCategoryBreakdown, setShowCategoryBreakdown]);

  const activeFilterCount =
    (props.yearFilter !== "all" ? 1 : 0) +
    (props.categoryFilter !== "all" ? 1 : 0) +
    (props.seasonFilter !== "all" ? 1 : 0) +
    (props.activeCriticalPathId ? 1 : 0);

  const menuItem =
    "w-full px-3.5 h-8 text-start hover:bg-[var(--bg-subtle)] flex items-center cursor-pointer text-[var(--text-primary)]";

  const eligibilityClass = (ok: boolean) =>
    cn(
      "inline-flex items-center gap-1 text-[12px] font-medium",
      ok ? "text-[var(--status-completed)]" : "text-[var(--text-secondary)]",
    );

  return (
    <header className="bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] shrink-0">
      <div className="min-h-[var(--toolbar-h)] px-4 sm:px-6 flex flex-wrap items-center gap-x-5 gap-y-1 py-1 md:py-0 md:h-[var(--toolbar-h)]">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={onSelectMajor}
            className="h-8 px-2.5 text-[13px] font-medium text-[var(--text-primary)] border border-[var(--border-strong)] rounded-md bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer flex items-center gap-1.5 max-w-[200px]"
          >
            <span className="truncate">
              {activeMajorName && activeMajorName !== "تخصص الطالب"
                ? activeMajorName
                : "اختر التخصص"}
            </span>
            <ChevronDown
              size={13}
              className="text-[var(--text-muted)] shrink-0"
            />
          </button>

          <div
            className="relative flex items-center gap-2 text-[12.5px] text-[var(--text-secondary)] whitespace-nowrap"
            ref={detailsRef}
          >
            <span className="tabular-nums privacy-sensitive">
              {earnedCredits} / {totalDegreeCredits} س ·{" "}
              <span dir="ltr">{progressPercent}%</span>
              {estimatedSemestersNeeded > 0 &&
                ` · ~${estimatedSemestersNeeded} فصول`}
            </span>
            <span
              aria-hidden="true"
              className="w-16 h-[3px] rounded-full bg-[var(--border-subtle)] overflow-hidden"
            >
              <span
                className="block h-full bg-[var(--accent-primary)]"
                style={{ width: `${progressPercent}%` }}
              />
            </span>
            <button
              type="button"
              aria-expanded={showCategoryBreakdown}
              onClick={() => setShowCategoryBreakdown((prev) => !prev)}
              className="text-[12.5px] text-[var(--accent-primary)] hover:underline cursor-pointer"
            >
              التفاصيل
            </button>

            {showCategoryBreakdown && (
              <div className="absolute start-0 top-full mt-1.5 w-[min(560px,90vw)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg shadow-[var(--shadow-pop)] z-50 p-4 space-y-3 text-start whitespace-normal">
                <section
                  aria-label="أهلية التدريب الميداني ومشروع التخرج"
                  className="flex flex-wrap items-center gap-x-4 gap-y-1"
                >
                  <span
                    className={eligibilityClass(
                      standingInfo.canRegisterFieldTraining,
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
                    className={eligibilityClass(
                      standingInfo.canRegisterGradProject,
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
                </section>
                <PlanCategoryBreakdown
                  totalDegreeCredits={totalDegreeCredits}
                  yearlyProgress={yearlyProgress}
                  effectiveCategoryRequirements={effectiveCategoryRequirements}
                  completedCreditsPerCategory={completedCreditsPerCategory}
                />
              </div>
            )}
          </div>
        </div>

        <div className="flex-1 min-w-0 self-stretch flex justify-center">
          <PlanStatusTabs
            statusFilter={props.statusFilter}
            setStatusFilter={props.setStatusFilter}
            availableCount={props.availableCount}
            completedCount={props.completedCount}
            totalCoursesCount={props.totalCoursesCount}
          />
        </div>

        <div className="flex items-center gap-2 ms-auto">
          <div
            role="group"
            aria-label="طريقة العرض"
            className="hidden md:grid grid-cols-2 gap-0.5 p-0.5 rounded-md bg-[var(--bg-subtle)]"
          >
            {(
              [
                { key: "map", label: "خريطة" },
                { key: "list", label: "قائمة" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                aria-pressed={viewMode === opt.key}
                onClick={() => setViewMode(opt.key)}
                className={cn(
                  "h-7 px-3 rounded text-[12.5px] transition-colors cursor-pointer",
                  viewMode === opt.key
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-[var(--shadow-card)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <PlanFiltersPopover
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
            activeFilterCount={activeFilterCount}
          />

          <div className="relative shrink-0" ref={optionsMenuRef}>
            <button
              type="button"
              aria-expanded={isOptionsMenuOpen}
              aria-label="خيارات الخطة"
              title="خيارات الخطة"
              onClick={() => setIsOptionsMenuOpen((prev) => !prev)}
              className="w-8 h-8 flex items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
            >
              <MoreHorizontal size={17} />
            </button>

            {isOptionsMenuOpen && (
              <div className="absolute end-0 top-full mt-1.5 w-56 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg shadow-[var(--shadow-pop)] z-50 py-1 text-[13px]">
                <button
                  type="button"
                  onClick={() => {
                    setIsOptionsMenuOpen(false);
                    onOpenTransferModal();
                  }}
                  className={menuItem}
                >
                  محاكاة تحويل التخصص
                </button>

                {onAddCourse && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsOptionsMenuOpen(false);
                      onAddCourse();
                    }}
                    className={menuItem}
                  >
                    إضافة مادة حرة / معادلة
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setIsOptionsMenuOpen(false);
                    onOpenExportModal();
                  }}
                  className={menuItem}
                >
                  تصدير الخطة (PDF / صورة)
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsOptionsMenuOpen(false);
                    onSharePlanUrl();
                  }}
                  className={menuItem}
                >
                  مشاركة رابط الخطة
                </button>

                <div className="my-1 border-t border-[var(--border-subtle)]" />

                <button
                  type="button"
                  onClick={() => {
                    setIsOptionsMenuOpen(false);
                    onSyncFromPortal();
                  }}
                  className={cn(menuItem, "text-[var(--text-secondary)]")}
                >
                  مزامنة بورتال خضوري
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {progressPercent >= 100 && (
        <div className="mx-4 sm:mx-6 mb-2 p-3 bg-[var(--bg-subtle)] rounded-lg flex flex-wrap items-center justify-between gap-3 text-[var(--text-primary)]">
          <div>
            <div className="text-[13.5px] font-semibold">
              مبارك! لقد استوفيت كافة متطلبات التخرج (100%)
            </div>
            <p className="text-[12px] text-[var(--text-secondary)] mt-0.5 m-0 tabular-nums">
              أتممت {earnedCredits} من أصل {totalDegreeCredits} ساعة معتمدة
              بنجاح. يمكنك الآن تصدير تقرير التخرج الشامل.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenExportModal}
            className="px-3.5 h-8 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-text)] text-[12.5px] font-semibold rounded-md transition-colors cursor-pointer"
          >
            تصدير تقرير التخرج
          </button>
        </div>
      )}

      <PlanActiveBars
        criticalPathResult={props.criticalPathResult}
        activeCriticalPathId={props.activeCriticalPathId}
        setActiveCriticalPathId={props.setActiveCriticalPathId}
        setPinnedCourseId={props.setPinnedCourseId}
        setA11yMessage={props.setA11yMessage}
        yearFilter={props.yearFilter}
        setYearFilter={props.setYearFilter}
        categoryFilter={props.categoryFilter}
        setCategoryFilter={props.setCategoryFilter}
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
