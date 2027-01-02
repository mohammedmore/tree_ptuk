import React from "react";
import {
  Search,
  Bell,
  X,
  LayoutGrid,
  List,
  BookOpen,
  Clock,
  AlertTriangle,
} from "lucide-react";
import { isOfflineCatalog } from "../../services/courseService";
import { getCatalogFreshnessInfo } from "../../services/syncService";
import { cn } from "../../utils";
import { DoctorFilterCombobox } from "./DoctorFilterCombobox";

export type CoursesStatusFilter =
  "all" | "available" | "completed" | "remaining" | "tracked";

export interface ElectiveBucketSummary {
  category: string;
  requiredCredits: number;
  completedCredits: number;
  completedCoursesCount: number;
  totalCoursesCount: number;
  isFulfilled: boolean;
}

interface CoursesHeaderFiltersProps {
  syncTimeText: string;
  syncLastUpdatedAt?: string | null;
  totalEquivalentCredits: number;
  viewMode: "flat" | "grouped";
  onChangeViewMode: (mode: "flat" | "grouped") => void;
  searchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  statusFilter: CoursesStatusFilter;
  onChangeStatusFilter: (f: CoursesStatusFilter) => void;
  totalCoursesCount: number;
  availableCount: number;
  completedCount: number;
  remainingCount: number;
  trackedCount: number;
  seasonalFilter: string;
  onChangeSeasonalFilter: (f: string) => void;
  allInstructors: string[];
  doctorCourseCountMap: Record<string, number>;
  selectedInstructor: string;
  onSelectInstructor: (inst: string) => void;
  onOpenDoctorSchedule: (docName: string) => void;
  categories: string[];
  categoryFilter: string;
  onChangeCategoryFilter: (cat: string) => void;
  electiveBuckets: ElectiveBucketSummary[];
}

export const CoursesHeaderFilters: React.FC<CoursesHeaderFiltersProps> = ({
  syncTimeText,
  syncLastUpdatedAt = null,
  totalEquivalentCredits,
  viewMode,
  onChangeViewMode,
  searchQuery,
  onChangeSearchQuery,
  statusFilter,
  onChangeStatusFilter,
  totalCoursesCount,
  availableCount,
  completedCount,
  remainingCount,
  trackedCount,
  seasonalFilter,
  onChangeSeasonalFilter,
  allInstructors,
  doctorCourseCountMap,
  selectedInstructor,
  onSelectInstructor,
  onOpenDoctorSchedule,
  categories,
  categoryFilter,
  onChangeCategoryFilter,
  electiveBuckets,
}) => {
  const freshness = getCatalogFreshnessInfo(syncLastUpdatedAt);
  const displaySyncText = freshness.hasSynced
    ? freshness.relativeText
    : syncTimeText;

  return (
    <>
      <header className="px-4 sm:px-6 py-3.5 border-b border-[var(--line)] bg-[var(--surface)] shrink-0 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-[20px] sm:text-[22px] font-bold text-[var(--text)] font-['Noto_Naskh_Arabic',serif] leading-tight m-0">
              دليل المواد
            </h1>
            <div className="text-[12px] text-[var(--text-3)] mt-1.5 mb-0 flex items-center gap-2 flex-wrap">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold border",
                  freshness.isStale
                    ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30"
                    : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
                )}
                title={
                  freshness.absoluteText
                    ? `تاريخ آخر تحديث للشعب: ${freshness.absoluteText}`
                    : "يتم تحديث الشعب دورياً من قبل إدارة المخطط"
                }
              >
                {freshness.isStale ? (
                  <AlertTriangle size={12} className="shrink-0" aria-hidden="true" />
                ) : (
                  <Clock size={12} className="shrink-0" aria-hidden="true" />
                )}
                <span>آخر تحديث للشعب: {displaySyncText}</span>
              </span>
              {freshness.isStale && freshness.hasSynced && (
                <span className="text-[11px] text-amber-700 dark:text-amber-300">
                  قد تختلف حالة بعض الشعب في بوابة الجامعة حالياً
                </span>
              )}
              {totalEquivalentCredits > 0 && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--sunken)] border border-[var(--line)] text-[var(--text-2)] font-semibold tabular-nums">
                  الساعات المعادلة: {totalEquivalentCredits} س
                </span>
              )}
              {isOfflineCatalog() && (
                <span
                  className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--sunken)] border border-[var(--line)] text-[var(--text-2)] font-semibold flex items-center gap-1.5"
                  title="البيانات معروضة من التخزين المحلي والذاكرة المؤقتة لعدم توفر اتصال مباشر بالخادم"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--text-3)] shrink-0" />
                  <span>نسخة محفوظة محلياً (Offline)</span>
                </span>
              )}
            </div>
          </div>

          <search className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="طريقة عرض المواد"
              className="flex items-center p-0.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-xs"
            >
              <button
                type="button"
                onClick={() => onChangeViewMode("flat")}
                aria-pressed={viewMode === "flat"}
                className={cn(
                  "px-3 py-1.5 rounded-md font-semibold transition-colors flex items-center gap-1.5 cursor-pointer",
                  viewMode === "flat"
                    ? "bg-[var(--accent)] text-[var(--text-on-accent)] shadow-[var(--shadow-card)]"
                    : "text-[var(--text-2)] hover:text-[var(--text)]",
                )}
                title="عرض جميع المواد في جدول شامل"
              >
                <List size={13} aria-hidden="true" />
                <span>جدول شامل</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeViewMode("grouped")}
                aria-pressed={viewMode === "grouped"}
                className={cn(
                  "px-3 py-1.5 rounded-md font-semibold transition-colors flex items-center gap-1.5 cursor-pointer",
                  viewMode === "grouped"
                    ? "bg-[var(--accent)] text-[var(--text-on-accent)] shadow-[var(--shadow-card)]"
                    : "text-[var(--text-2)] hover:text-[var(--text)]",
                )}
                title="تجميع المواد حسب السنوات والفصول الدراسية"
              >
                <LayoutGrid size={13} aria-hidden="true" />
                <span>حسب السنوات</span>
              </button>
            </div>

            <div className="relative">
              <Search
                size={15}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-3)] pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                name="courseSearch"
                spellCheck={false}
                aria-label="بحث بالمادة، الرمز، الدكتور، القاعة"
                value={searchQuery}
                onChange={(e) => onChangeSearchQuery(e.target.value)}
                placeholder="بحث بالمادة، الرمز، الدكتور، القاعة..."
                className="w-48 sm:w-64 h-9 pr-9 pl-8 text-[13px] bg-[var(--bg)] border border-[var(--line-control)] rounded-lg text-[var(--text)] placeholder:text-[var(--text-3)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onChangeSearchQuery("")}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-2)] hover:text-[var(--text)] p-0.5 rounded-full cursor-pointer"
                  title="مسح البحث"
                  aria-label="مسح البحث"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          </search>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[var(--line)] mt-3">
          <div
            role="group"
            aria-label="تصفية حالة المواد"
            className="flex items-center gap-3.5 text-[13px] font-medium overflow-x-auto pb-1 sm:pb-0 snap-x snap-proximity [scrollbar-width:none]"
          >
            {(
              [
                { id: "all", label: `الكل (${totalCoursesCount})` },
                { id: "available", label: `المتاحة (${availableCount})` },
                { id: "completed", label: `المنجزة (${completedCount})` },
                { id: "remaining", label: `المتبقية (${remainingCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={statusFilter === tab.id}
                onClick={() => onChangeStatusFilter(tab.id)}
                className={cn(
                  "snap-start pb-1.5 border-b-2 transition-colors cursor-pointer shrink-0 tabular-nums",
                  statusFilter === tab.id
                    ? "border-[var(--accent)] text-[var(--text)] font-bold"
                    : "border-transparent text-[var(--text-2)] hover:text-[var(--text)]",
                )}
              >
                {tab.label}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={statusFilter === "tracked"}
              onClick={() => onChangeStatusFilter("tracked")}
              className={cn(
                "snap-start pb-1.5 border-b-2 transition-colors cursor-pointer flex items-center gap-1 shrink-0 tabular-nums",
                statusFilter === "tracked"
                  ? "border-[var(--warn)] text-[var(--warn)] font-bold"
                  : "border-transparent text-[var(--text-2)] hover:text-[var(--text)]",
              )}
            >
              <Bell
                size={13}
                aria-hidden="true"
                className={
                  trackedCount > 0 ? "fill-current text-[var(--warn)]" : ""
                }
              />
              <span>المتتبعة ({trackedCount})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="تصفية حسب موسم طرح المساق"
              value={seasonalFilter}
              onChange={(e) => onChangeSeasonalFilter(e.target.value)}
              className="h-9 px-2.5 text-xs font-semibold rounded-lg border border-[var(--line-control)] bg-[var(--bg)] text-[var(--text-2)] hover:text-[var(--text)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
              title="تصفية حسب موسم طرح المساق"
            >
              <option value="all">كل الفصول والمواسم</option>
              <option value="seasonal-only">مساقات موسمية فقط</option>
              <option value="first">فصل أول (خريف)</option>
              <option value="second">فصل ثاني (ربيع)</option>
              <option value="summer">فصل صيفي</option>
            </select>

            <DoctorFilterCombobox
              allInstructors={allInstructors}
              doctorCourseCountMap={doctorCourseCountMap}
              selectedInstructor={selectedInstructor}
              onSelectInstructor={onSelectInstructor}
              onOpenDoctorSchedule={onOpenDoctorSchedule}
            />

            <select
              aria-label="تصفية حسب تصنيف المساق"
              value={categoryFilter}
              onChange={(e) => onChangeCategoryFilter(e.target.value)}
              className="h-9 px-3 text-[13px] bg-[var(--bg)] border border-[var(--line-control)] rounded-lg text-[var(--text)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] cursor-pointer"
            >
              <option value="all">جميع التصنيفات</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      {electiveBuckets.length > 0 && (
        <div className="px-4 sm:px-6 py-2.5 bg-[var(--sunken)]/50 border-b border-[var(--line)] flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-[var(--text)] flex items-center gap-1.5 shrink-0">
            <BookOpen
              size={13}
              aria-hidden="true"
              className="text-[var(--accent)]"
            />
            <span>المساقات الاختيارية:</span>
          </span>
          {electiveBuckets.map((b) => (
            <span
              key={b.category}
              className={cn(
                "px-2.5 py-1 rounded-full border font-medium flex items-center gap-1.5 tabular-nums",
                b.isFulfilled
                  ? "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/30"
                  : "bg-[var(--surface)] text-[var(--text-2)] border-[var(--line)]",
              )}
            >
              <span>{b.category}:</span>
              <span className="font-bold">
                {b.completedCoursesCount}/{b.totalCoursesCount} ({b.completedCredits}/
                {b.requiredCredits} س)
              </span>
            </span>
          ))}
        </div>
      )}
    </>
  );
};
