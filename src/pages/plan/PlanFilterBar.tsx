import React, { useEffect, useRef, useState } from "react";
import { Pin, SlidersHorizontal, X } from "lucide-react";
import type { AdvisoryPlanResult } from "../../core/advisoryPlan";
import type { CriticalPathResult, LayoutMode } from "../../core/graphLayout";
import type { Course } from "../../data";
import { cn } from "../../utils";

type StatusFilter = "all" | "available" | "completed" | "remaining";
type SeasonFilter = "all" | "first" | "second" | "summer";

const SEASON_LABELS: Record<SeasonFilter, string> = {
  all: "جميع الفصول المطروحة",
  first: "فصل أول (خريف)",
  second: "فصل ثاني (ربيع)",
  summer: "فصل صيفي",
};

const YEAR_LABELS: Record<string, string> = {
  "1": "السنة الأولى",
  "2": "السنة الثانية",
  "3": "السنة الثالثة",
  "4": "السنة الرابعة",
  "5": "السنة الخامسة",
};

interface PlanStatusTabsProps {
  statusFilter: StatusFilter;
  setStatusFilter: (s: StatusFilter) => void;
  availableCount: number;
  completedCount: number;
  totalCoursesCount: number;
}

export const PlanStatusTabs: React.FC<PlanStatusTabsProps> = ({
  statusFilter,
  setStatusFilter,
  availableCount,
  completedCount,
  totalCoursesCount,
}) => {
  const tabs: { key: StatusFilter; label: string; count?: number }[] = [
    { key: "all", label: "الكل" },
    { key: "available", label: "المتاحة", count: availableCount },
    { key: "completed", label: "المنجزة", count: completedCount },
    {
      key: "remaining",
      label: "المتبقية",
      count: Math.max(0, totalCoursesCount - completedCount),
    },
  ];

  return (
    <div
      role="tablist"
      aria-label="تصفية حسب الحالة"
      className="flex items-stretch gap-4 h-full overflow-x-auto no-scrollbar"
    >
      {tabs.map((tab) => {
        const active = statusFilter === tab.key;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setStatusFilter(tab.key)}
            className={cn(
              "relative flex items-center gap-1 text-[13px] whitespace-nowrap transition-colors cursor-pointer",
              active
                ? "text-[var(--text-primary)] font-semibold after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[var(--accent-primary)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
            )}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

interface PlanFiltersPopoverProps {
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
  seasonFilter: SeasonFilter;
  setSeasonFilter: (s: SeasonFilter) => void;
  activeFilterCount: number;
}

const selectClass =
  "h-8 w-full px-2 text-[12.5px] bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-md text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)] cursor-pointer";

const ToggleRow: React.FC<{
  label: string;
  pressed: boolean;
  onClick: () => void;
  title?: string;
}> = ({ label, pressed, onClick, title }) => (
  <button
    type="button"
    role="switch"
    aria-checked={pressed}
    onClick={onClick}
    title={title}
    className="w-full h-8 flex items-center justify-between text-[13px] text-[var(--text-primary)] cursor-pointer"
  >
    <span>{label}</span>
    <span
      aria-hidden="true"
      className={cn(
        "relative w-8 h-[18px] rounded-full transition-colors",
        pressed ? "bg-[var(--accent-primary)]" : "bg-[var(--border-strong)]",
      )}
    >
      <span
        className={cn(
          "absolute top-[2px] w-[14px] h-[14px] rounded-full bg-white transition-all",
          pressed ? "end-[2px]" : "end-[16px]",
        )}
      />
    </span>
  </button>
);

export const PlanFiltersPopover: React.FC<PlanFiltersPopoverProps> = ({
  criticalPathResult,
  activeCriticalPathId,
  setActiveCriticalPathId,
  setPinnedCourseId,
  setA11yMessage,
  showGrades,
  setShowGrades,
  layoutMode,
  setLayoutMode,
  advisoryPlan,
  yearFilter,
  setYearFilter,
  categoryFilter,
  setCategoryFilter,
  categories,
  seasonFilter,
  setSeasonFilter,
  activeFilterCount,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const maxDegreeYear = advisoryPlan.maxYears;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const toggleCritical = () => {
    if (activeCriticalPathId) {
      setActiveCriticalPathId(null);
      setA11yMessage("تم إلغاء تحديد المسارات الحرجة");
    } else {
      setPinnedCourseId(null);
      setActiveCriticalPathId("all");
      setA11yMessage(
        `تم تمييز ${criticalPathResult.paths.length} مسارات تخرج حرجة تضم ${criticalPathResult.courseIds.size} مساقاً`,
      );
    }
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="h-8 px-2.5 text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-strong)] rounded-md bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer flex items-center gap-1.5"
      >
        <SlidersHorizontal size={14} className="shrink-0" />
        <span>تصفية وعرض</span>
        {activeFilterCount > 0 && (
          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--accent-primary)] text-[var(--accent-primary-text)] text-[11px] leading-[18px] text-center tabular-nums">
            {activeFilterCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute end-0 top-full mt-1.5 w-72 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg shadow-[var(--shadow-pop)] z-50 p-3 space-y-3 text-start">
          <div className="space-y-2">
            <select
              aria-label="تصفية حسب السنة الدراسية"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className={selectClass}
            >
              <option value="all">جميع السنوات</option>
              <option value="1">السنة الأولى</option>
              <option value="2">السنة الثانية</option>
              {maxDegreeYear >= 3 && <option value="3">السنة الثالثة</option>}
              {maxDegreeYear >= 4 && <option value="4">السنة الرابعة</option>}
              {maxDegreeYear >= 5 && <option value="5">السنة الخامسة</option>}
            </select>
            <select
              aria-label="تصفية حسب التصنيف"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className={selectClass}
            >
              <option value="all">جميع المتطلبات</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <select
              aria-label="تصفية حسب موسم الطرح"
              value={seasonFilter}
              onChange={(e) => setSeasonFilter(e.target.value as SeasonFilter)}
              className={selectClass}
              title="تصفية حسب موسم الطرح (فصل أول / ثاني / صيفي)"
            >
              {(Object.keys(SEASON_LABELS) as SeasonFilter[]).map((key) => (
                <option key={key} value={key}>
                  {SEASON_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          <div className="pt-2 border-t border-[var(--border-subtle)]">
            {criticalPathResult.paths.length > 0 && (
              <ToggleRow
                label={`المسارات الحرجة (${criticalPathResult.paths.length})`}
                pressed={Boolean(activeCriticalPathId)}
                onClick={toggleCritical}
                title="عرض وتحديد المسارات الحرجة المؤدية للتخرج"
              />
            )}
            <ToggleRow
              label="إظهار الدرجات"
              pressed={showGrades}
              onClick={() => setShowGrades((prev) => !prev)}
              title="عرض علامات المواد المنجزة على الخريطة"
            />
          </div>

          <div className="pt-2 border-t border-[var(--border-subtle)] grid grid-cols-2 gap-0.5 p-0.5 rounded-md bg-[var(--bg-subtle)]">
            <button
              type="button"
              aria-pressed={layoutMode === "prerequisite"}
              onClick={() => setLayoutMode("prerequisite")}
              title="ترتيب الأعمدة حسب عمق سلاسل المتطلبات"
              className={cn(
                "h-7 rounded text-[12.5px] transition-colors cursor-pointer",
                layoutMode === "prerequisite"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-[var(--shadow-card)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
              )}
            >
              سلاسل المتطلبات
            </button>
            <button
              type="button"
              aria-pressed={layoutMode === "catalog"}
              onClick={() => setLayoutMode("catalog")}
              title={
                advisoryPlan.isAutoGenerated
                  ? "خطة استرشادية ديناميكية موزعة آلياً وفق قيود شجرة المتطلبات والأحمال الفصلية"
                  : "توزيع المواد حسب فصول الخطة الدراسية الرسمية"
              }
              className={cn(
                "h-7 rounded text-[12.5px] transition-colors cursor-pointer",
                layoutMode === "catalog"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-[var(--shadow-card)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
              )}
            >
              الخطة الاسترشادية
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface PlanActiveBarsProps {
  criticalPathResult: CriticalPathResult;
  activeCriticalPathId: string | "all" | null;
  setActiveCriticalPathId: (id: string | "all" | null) => void;
  setPinnedCourseId: (id: string | null) => void;
  setA11yMessage: (msg: string) => void;
  yearFilter: string;
  setYearFilter: (y: string) => void;
  categoryFilter: string;
  setCategoryFilter: (cat: string) => void;
  seasonFilter: SeasonFilter;
  setSeasonFilter: (s: SeasonFilter) => void;
  hasActiveFilters: boolean;
  filteredCount: number;
  clearAllFilters: () => void;
  pinnedCourseId: string | null;
  coursesById: Map<string, Course>;
}

const Chip: React.FC<{ label: string; onRemove: () => void }> = ({
  label,
  onRemove,
}) => (
  <span className="inline-flex items-center gap-1 h-6 ps-2 pe-1 rounded-md bg-[var(--bg-subtle)] text-[12px] text-[var(--text-primary)]">
    <span>{label}</span>
    <button
      type="button"
      onClick={onRemove}
      aria-label={`إزالة ${label}`}
      className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
    >
      <X size={11} />
    </button>
  </span>
);

export const PlanActiveBars: React.FC<PlanActiveBarsProps> = ({
  criticalPathResult,
  activeCriticalPathId,
  setActiveCriticalPathId,
  setPinnedCourseId,
  setA11yMessage,
  yearFilter,
  setYearFilter,
  categoryFilter,
  setCategoryFilter,
  seasonFilter,
  setSeasonFilter,
  hasActiveFilters,
  filteredCount,
  clearAllFilters,
  pinnedCourseId,
  coursesById,
}) => {
  const showChips = hasActiveFilters;
  const hasAny = showChips || activeCriticalPathId || pinnedCourseId;
  if (!hasAny) return null;

  return (
    <div className="px-4 sm:px-6 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-2">
      {showChips && (
        <div className="flex flex-wrap items-center gap-1.5">
          {yearFilter !== "all" && (
            <Chip
              label={YEAR_LABELS[yearFilter] ?? yearFilter}
              onRemove={() => setYearFilter("all")}
            />
          )}
          {categoryFilter !== "all" && (
            <Chip
              label={categoryFilter}
              onRemove={() => setCategoryFilter("all")}
            />
          )}
          {seasonFilter !== "all" && (
            <Chip
              label={SEASON_LABELS[seasonFilter]}
              onRemove={() => setSeasonFilter("all")}
            />
          )}
          <span className="text-[11.5px] text-[var(--text-muted)] tabular-nums">
            {filteredCount} مادة
          </span>
          <button
            type="button"
            onClick={clearAllFilters}
            className="text-[12px] text-[var(--accent-primary)] hover:underline cursor-pointer font-medium"
          >
            إلغاء التصفية
          </button>
        </div>
      )}

      {activeCriticalPathId && (
        <div className="flex items-center gap-2 text-[12px] overflow-x-auto no-scrollbar">
          <span className="font-semibold text-[var(--status-critical)] shrink-0">
            سلاسل التخرج الحرجة ({criticalPathResult.paths.length}):
          </span>
          <button
            type="button"
            onClick={() => {
              setPinnedCourseId(null);
              setActiveCriticalPathId("all");
              setA11yMessage("عرض كافة المسارات الحرجة");
            }}
            className={cn(
              "px-2 py-0.5 rounded-md text-[11.5px] whitespace-nowrap transition-colors cursor-pointer",
              activeCriticalPathId === "all"
                ? "bg-[var(--status-critical)] text-white font-semibold"
                : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]",
            )}
          >
            كافة المسارات ({criticalPathResult.courseIds.size} مادة)
          </button>
          {criticalPathResult.paths.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setPinnedCourseId(null);
                setActiveCriticalPathId(p.id);
                setA11yMessage(`عرض ${p.name} بطول ${p.length} فصول`);
              }}
              className={cn(
                "px-2 py-0.5 rounded-md text-[11.5px] whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1",
                activeCriticalPathId === p.id
                  ? "bg-[var(--status-critical)] text-white font-semibold"
                  : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]",
              )}
            >
              <span>
                المسار {idx + 1}: {p.name}
              </span>
              <span className="text-[10.5px] opacity-90 tabular-nums">
                ({p.length} فصول)
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setActiveCriticalPathId(null);
              setA11yMessage("تم إغلاق عرض المسارات الحرجة");
            }}
            className="text-[11.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] ms-auto shrink-0 flex items-center gap-0.5 cursor-pointer font-medium"
          >
            <X size={12} />
            <span>إلغاء التمييز</span>
          </button>
        </div>
      )}

      {pinnedCourseId && (
        <div className="flex items-center justify-between text-[12.5px] text-[var(--text-primary)]">
          <div className="flex items-center gap-2">
            <Pin
              size={13}
              className="text-[var(--accent-primary)] fill-current"
            />
            <span>
              مسار مثبت:{" "}
              <strong>
                {coursesById.get(pinnedCourseId)?.name || pinnedCourseId}
              </strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setPinnedCourseId(null)}
            className="text-[12px] text-[var(--accent-primary)] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <X size={13} />
            <span>إلغاء التثبيت</span>
          </button>
        </div>
      )}
    </div>
  );
};
