import React from "react";
import { Flame, GraduationCap, Pin, X } from "lucide-react";
import type { AdvisoryPlanResult } from "../../core/advisoryPlan";
import type { CriticalPathResult, LayoutMode } from "../../core/graphLayout";
import type { Course } from "../../data";
import { cn } from "../../utils";
import { UI_COPY } from "../../constants/uiCopy";

interface PlanFilterBarProps {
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

export const PlanFilterBar: React.FC<PlanFilterBarProps> = ({
  statusFilter,
  setStatusFilter,
  availableCount,
  completedCount,
  totalCoursesCount,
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
  hasActiveFilters,
  filteredCount,
  clearAllFilters,
  pinnedCourseId,
  coursesById,
}) => {
  const maxDegreeYear = advisoryPlan.maxYears;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
        <div className="flex items-center gap-3 text-[13px] font-medium overflow-x-auto pb-1 no-scrollbar flex-nowrap shrink-0">
          {(
            [
              { key: "all", label: "الكل" },
              { key: "available", label: `المتاحة (${availableCount})` },
              { key: "completed", label: `المنجزة (${completedCount})` },
              {
                key: "remaining",
                label: `المتبقية (${Math.max(0, totalCoursesCount - completedCount)})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={cn(
                "pb-0.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap",
                statusFilter === tab.key
                  ? "border-[var(--accent)] text-[var(--text)] font-semibold"
                  : "border-transparent text-[var(--text-2)] hover:text-[var(--text)]",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden md:flex items-center gap-2">
            {criticalPathResult.paths.length > 0 && (
              <button
                type="button"
                aria-pressed={Boolean(activeCriticalPathId)}
                onClick={() => {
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
                }}
                className={cn(
                  "h-8 px-2.5 text-[12px] rounded-[var(--r-control)] border flex items-center gap-1.5 transition-colors cursor-pointer",
                  activeCriticalPathId
                    ? "bg-amber-500/15 border-amber-500 text-amber-800 dark:text-amber-300 font-semibold"
                    : "border-[var(--line-control)] bg-[var(--surface)] text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)]",
                )}
                title={`عرض وتحديد المسارات الحرجة المؤدية للتخرج (${criticalPathResult.paths.length} مسارات)`}
              >
                <Flame
                  size={13}
                  className={cn(
                    "text-amber-700 dark:text-amber-300",
                    activeCriticalPathId && "fill-current",
                  )}
                />
                <span>المسارات الحرجة ({criticalPathResult.paths.length})</span>
              </button>
            )}

            <button
              type="button"
              aria-pressed={showGrades}
              onClick={() => setShowGrades((prev) => !prev)}
              className={cn(
                "h-8 px-2.5 text-[12px] rounded-[var(--r-control)] border flex items-center gap-1.5 transition-colors cursor-pointer",
                showGrades
                  ? "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)] font-semibold"
                  : "border-[var(--line-control)] bg-[var(--surface)] text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)]",
              )}
              title="عرض علامات المواد المنجزة على الخريطة"
            >
              <GraduationCap size={13} />
              <span>الدرجات</span>
            </button>

            <div className="flex items-center border border-[var(--line-control)] rounded-[var(--r-control)] bg-[var(--surface)] overflow-hidden text-[12px] h-8">
              <button
                type="button"
                onClick={() => setLayoutMode("prerequisite")}
                className={cn(
                  "px-2.5 h-full transition-colors cursor-pointer flex items-center",
                  layoutMode === "prerequisite"
                    ? "bg-[var(--accent)] text-[var(--text-on-accent)] font-medium"
                    : "text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)]",
                )}
                title="ترتيب الأعمدة حسب عمق سلاسل المتطلبات"
              >
                سلاسل المتطلبات
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode("catalog")}
                className={cn(
                  "px-2.5 h-full transition-colors cursor-pointer flex items-center gap-1.5",
                  layoutMode === "catalog"
                    ? "bg-[var(--accent)] text-[var(--text-on-accent)] font-medium"
                    : "text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)]",
                )}
                title={
                  advisoryPlan.isAutoGenerated
                    ? "خطة استرشادية ديناميكية موزعة آلياً وفق قيود شجرة المتطلبات والأحمال الفصيلة"
                    : "توزيع المواد حسب فصول الخطة الدراسية الرسمية"
                }
              >
                <span>{UI_COPY.planPageTitle}</span>
                {advisoryPlan.isAutoGenerated && (
                  <span
                    className={cn(
                      "text-[10px] px-1.5 py-0.5 rounded font-medium border",
                      layoutMode === "catalog"
                        ? "bg-[var(--surface)] text-[var(--text)] border-[var(--line-control)]"
                        : "bg-[var(--sunken)] text-[var(--text)] border-[var(--line)]",
                    )}
                  >
                    مولّدة
                  </span>
                )}
              </button>
            </div>
          </div>

          <div className="hidden sm:contents">
            <select
              aria-label="تصفية حسب السنة الدراسية"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="h-8 px-2 text-[12px] bg-[var(--surface)] border border-[var(--line-control)] rounded-[var(--r-control)] text-[var(--text)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] cursor-pointer hidden sm:block"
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
              className="h-8 px-2 text-[12px] bg-[var(--surface)] border border-[var(--line-control)] rounded-[var(--r-control)] text-[var(--text)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] cursor-pointer max-w-[160px] truncate hidden sm:block"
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
              onChange={(e) =>
                setSeasonFilter(
                  e.target.value as "all" | "first" | "second" | "summer",
                )
              }
              className="h-8 px-2 text-[12px] bg-[var(--surface)] border border-[var(--line-control)] rounded-[var(--r-control)] text-[var(--text)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] cursor-pointer hidden sm:block"
              title="تصفية حسب موسم الطرح (فصل أول / ثاني / صيفي)"
            >
              <option value="all">جميع الفصول المطروحة</option>
              <option value="first">فصل أول (خريف)</option>
              <option value="second">فصل ثاني (ربيع)</option>
              <option value="summer">فصل صيفي</option>
            </select>
          </div>

          {hasActiveFilters && (
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11.5px] text-[var(--text-2)] tabular-nums">
                ({filteredCount} مادة)
              </span>
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-[12px] text-[var(--accent)] hover:underline cursor-pointer font-medium"
              >
                إلغاء التصفية
              </button>
            </div>
          )}
        </div>
      </div>

      <details className="sm:hidden rounded-[var(--r-control)] border border-[var(--line)] bg-[var(--surface)]">
        <summary className="cursor-pointer px-3 py-2 text-[12px] font-semibold text-[var(--text-2)]">
          فلاتر إضافية
          {hasActiveFilters && (
            <span className="mr-1 text-[var(--accent)]">
              ({filteredCount} مساق)
            </span>
          )}
        </summary>
        <div className="grid grid-cols-1 gap-2 border-t border-[var(--line)] p-2">
          <select
            aria-label="تصفية حسب السنة الدراسية"
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="h-9 w-full px-2 text-[12px] bg-[var(--surface)] border border-[var(--line-control)] rounded-[var(--r-control)] text-[var(--text)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] cursor-pointer"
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
            className="h-9 w-full px-2 text-[12px] bg-[var(--surface)] border border-[var(--line-control)] rounded-[var(--r-control)] text-[var(--text)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] cursor-pointer"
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
            onChange={(e) =>
              setSeasonFilter(
                e.target.value as "all" | "first" | "second" | "summer",
              )
            }
            className="h-9 w-full px-2 text-[12px] bg-[var(--surface)] border border-[var(--line-control)] rounded-[var(--r-control)] text-[var(--text)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] cursor-pointer"
          >
            <option value="all">جميع الفصول المطروحة</option>
            <option value="first">فصل أول (خريف)</option>
            <option value="second">فصل ثاني (ربيع)</option>
            <option value="summer">فصل صيفي</option>
          </select>
        </div>
      </details>

      {activeCriticalPathId && (
        <div className="flex items-center gap-2 p-2 bg-amber-500/10 border border-amber-500/30 rounded-[var(--r-control)] text-[12px] overflow-x-auto no-scrollbar">
          <span className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1 shrink-0">
            <Flame size={14} className="fill-current" />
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
              "px-2.5 py-1 rounded-md text-[11.5px] font-semibold whitespace-nowrap transition-colors cursor-pointer border",
              activeCriticalPathId === "all"
                ? "bg-amber-700 text-white border-amber-800"
                : "bg-[var(--surface)] text-[var(--text-2)] border-[var(--line-control)] hover:bg-[var(--sunken)]",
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
                "px-2.5 py-1 rounded-md text-[11.5px] font-semibold whitespace-nowrap transition-colors cursor-pointer border flex items-center gap-1",
                activeCriticalPathId === p.id
                  ? "bg-amber-700 text-white border-amber-800"
                  : "bg-[var(--surface)] text-[var(--text-2)] border-[var(--line-control)] hover:bg-[var(--sunken)]",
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
            className="text-[11.5px] text-amber-800 dark:text-amber-300 hover:underline mr-auto shrink-0 flex items-center gap-0.5 cursor-pointer font-medium"
          >
            <X size={12} />
            <span>إلغاء التمييز</span>
          </button>
        </div>
      )}

      {pinnedCourseId && (
        <div className="flex items-center justify-between px-3 py-1.5 bg-[var(--accent-soft)] border border-[var(--accent)] rounded-[var(--r-control)] text-[13px] text-[var(--text)]">
          <div className="flex items-center gap-2">
            <Pin size={14} className="text-[var(--accent)] fill-current" />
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
            className="text-[12px] text-[var(--accent)] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <X size={13} />
            <span>إلغاء التثبيت</span>
          </button>
        </div>
      )}
    </>
  );
};
