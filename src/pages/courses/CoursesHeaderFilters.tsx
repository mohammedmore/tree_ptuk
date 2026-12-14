import React from "react";
import {
  Search,
  ChevronDown,
  Bell,
  X,
  LayoutGrid,
  List,
  BookOpen,
} from "lucide-react";
import { isOfflineCatalog } from "../../services/courseService";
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
  totalEquivalentCredits: number;
  viewMode: "flat" | "grouped";
  onChangeViewMode: (mode: "flat" | "grouped") => void;
  activeMajorName: string;
  onSelectMajor?: () => void;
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
  totalEquivalentCredits,
  viewMode,
  onChangeViewMode,
  activeMajorName,
  onSelectMajor,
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
  return (
    <>
      <header className="px-4 sm:px-6 py-4 border-b border-[var(--line)] bg-[var(--bg)] shrink-0 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-[26px] font-semibold text-[var(--text)] font-['Noto_Naskh_Arabic',serif] leading-tight">
              دليل المواد
            </h1>
            <p className="text-[13px] text-[var(--text-2)] mt-0.5 flex items-center gap-2 flex-wrap">
              <span>آخر تحديث للشعب: {syncTimeText}</span>
              {totalEquivalentCredits > 0 && (
                <span className="text-[11px] px-2 py-0.5 rounded-[6px] bg-[var(--sunken)] border border-[var(--line)] text-[var(--text-2)] font-bold">
                  الساعات المعادلة: {totalEquivalentCredits} ساعة
                </span>
              )}
              {isOfflineCatalog() && (
                <span
                  className="text-[11px] px-2 py-0.5 rounded-[6px] bg-[var(--sunken)] border border-[var(--line-control)] text-[var(--text-2)] font-semibold flex items-center gap-1.5"
                  title="البيانات معروضة من التخزين المحلي والذاكرة المؤقتة لعدم توفر اتصال مباشر بالخادم"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-600 dark:bg-slate-400 shrink-0" />
                  <span>نسخة محفوظة محلياً (Offline)</span>
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="flex items-center p-0.5 rounded-[8px] border border-[var(--line-control)] bg-[var(--surface)] text-xs">
              <button
                type="button"
                onClick={() => onChangeViewMode("flat")}
                aria-pressed={viewMode === "flat"}
                className={cn(
                  "px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 cursor-pointer",
                  viewMode === "flat"
                    ? "bg-[var(--accent)] text-[var(--text-on-accent)] shadow-2xs"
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
                  "px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 cursor-pointer",
                  viewMode === "grouped"
                    ? "bg-[var(--accent)] text-[var(--text-on-accent)] shadow-2xs"
                    : "text-[var(--text-2)] hover:text-[var(--text)]",
                )}
                title="تجميع المواد حسب السنوات والفصول الدراسية"
              >
                <LayoutGrid size={13} aria-hidden="true" />
                <span>حسب السنوات</span>
              </button>
            </div>

            {onSelectMajor && (
              <button
                type="button"
                onClick={onSelectMajor}
                className="min-h-[var(--control-h)] px-3 text-[13px] text-[var(--text-2)] hover:text-[var(--text)] border border-[var(--line-control)] rounded-[var(--r-control)] bg-[var(--surface)] hover:bg-[var(--sunken)] transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <span>التخصص: {activeMajorName}</span>
                <ChevronDown
                  size={14}
                  className="text-[var(--text-2)]"
                  aria-hidden="true"
                />
              </button>
            )}

            <div className="relative">
              <Search
                size={16}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-2)] pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="بحث بالمادة، الرمز، الدكتور، القاعة"
                value={searchQuery}
                onChange={(e) => onChangeSearchQuery(e.target.value)}
                placeholder="بحث بالمادة، الرمز، الدكتور، القاعة..."
                className="w-48 sm:w-64 h-[var(--control-h)] pr-9 pl-8 text-[13px] bg-[var(--surface)] border border-[var(--line-control)] rounded-[var(--r-control)] text-[var(--text)] placeholder:text-[var(--text-2)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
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
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--line)] mt-3">
          <div className="flex items-center gap-4 text-[13px] font-medium overflow-x-auto pb-1 sm:pb-0">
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
                onClick={() => onChangeStatusFilter(tab.id)}
                className={cn(
                  "pb-1 border-b-2 transition-colors cursor-pointer shrink-0",
                  statusFilter === tab.id
                    ? "border-[var(--accent)] text-[var(--text)] font-semibold"
                    : "border-transparent text-[var(--text-2)] hover:text-[var(--text)]",
                )}
              >
                {tab.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => onChangeStatusFilter("tracked")}
              className={cn(
                "pb-1 border-b-2 transition-colors cursor-pointer flex items-center gap-1 shrink-0",
                statusFilter === "tracked"
                  ? "border-amber-700 dark:border-amber-400 text-amber-800 dark:text-amber-300 font-semibold"
                  : "border-transparent text-[var(--text-2)] hover:text-[var(--text)]",
              )}
            >
              <Bell
                size={13}
                aria-hidden="true"
                className={
                  trackedCount > 0
                    ? "fill-amber-600 text-amber-700 dark:fill-amber-400 dark:text-amber-400"
                    : ""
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
              className="h-[var(--control-h)] px-2.5 text-xs font-semibold rounded-[var(--r-control)] border border-[var(--line-control)] bg-[var(--surface)] text-[var(--text-2)] hover:text-[var(--text)] cursor-pointer focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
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
              className="h-[var(--control-h)] px-3 text-[13px] bg-[var(--surface)] border border-[var(--line-control)] rounded-[var(--r-control)] text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] cursor-pointer"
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
        <div className="px-4 sm:px-6 py-2.5 bg-[var(--surface)] border-b border-[var(--line)] flex flex-wrap items-center gap-2 sm:gap-3 text-xs">
          <span className="font-bold text-[var(--text)] flex items-center gap-1 shrink-0">
            <BookOpen
              size={13}
              aria-hidden="true"
              className="text-amber-700 dark:text-amber-400"
            />
            <span>مساقات التخصص والجامعة الاختيارية:</span>
          </span>
          {electiveBuckets.map((b) => (
            <span
              key={b.category}
              className={cn(
                "px-2.5 py-1 rounded-lg border font-medium flex items-center gap-1.5",
                b.isFulfilled
                  ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/30"
                  : "bg-[var(--sunken)] text-[var(--text-2)] border-[var(--line-control)]",
              )}
            >
              <span>{b.category}:</span>
              <span className="font-bold">
                أنجزت {b.completedCoursesCount}/{b.totalCoursesCount} مساقات (
                {b.completedCredits}/{b.requiredCredits} س)
              </span>
            </span>
          ))}
        </div>
      )}
    </>
  );
};
