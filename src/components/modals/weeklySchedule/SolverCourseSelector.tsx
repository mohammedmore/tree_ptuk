import React from "react";
import {
  AlertTriangle,
  BookOpen,
  ChevronUp,
  Plus,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import type { Course } from "../../../data";
import type { CatalogCourse } from "../../../services/scheduleSolver";
import {
  formatArabicSyncTime,
  type SyncStatus,
} from "../../../services/syncService";
import { cn } from "../../../utils";
import { triggerHaptic } from "../../../utils/haptics";
import {
  getCoursePalette,
  type EligibleCourseGroup,
  type EligibleCourseItem,
} from "./types";
import { CourseSearchPanel } from "./CourseSearchPanel";

interface SolverCourseSelectorProps {
  syncInfo: SyncStatus | null;
  isSyncRefreshing: boolean;
  onManualSync: () => void;
  selectedCourseCodes: string[];
  selectedCourses: CatalogCourse[];
  availableCourses: CatalogCourse[];
  coursesById: Map<string, Course>;
  semesterCourses: Course[];
  selectedTotalCredits: number;
  isProbation: boolean;
  isAddCourseOpen: boolean;
  setIsAddCourseOpen: React.Dispatch<React.SetStateAction<boolean>>;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  debouncedQuery: string;
  isCourseLoading: boolean;
  isSearching: boolean;
  isOffline: boolean;
  courseLoadError: string | null;
  searchError: string | null;
  courseSearchResults: CatalogCourse[];
  onRetryLoadCourses: () => void;
  eligibleMajorCourses: EligibleCourseItem[];
  groupedEligibleCourses: EligibleCourseGroup[];
  eligibleGroupBy: "year" | "category";
  setEligibleGroupBy: (mode: "year" | "category") => void;
  onToggleCourse: (courseId: string) => void;
  onAddCourse: (courseId: string) => void;
  onAddAllEligible: () => void;
  onAddGroupCourses: (groupCourses: EligibleCourseItem[]) => void;
}

export const SolverCourseSelector: React.FC<SolverCourseSelectorProps> = ({
  syncInfo,
  isSyncRefreshing,
  onManualSync,
  selectedCourseCodes,
  selectedCourses,
  availableCourses,
  coursesById,
  semesterCourses,
  selectedTotalCredits,
  isProbation,
  isAddCourseOpen,
  setIsAddCourseOpen,
  searchQuery,
  setSearchQuery,
  debouncedQuery,
  isCourseLoading,
  isSearching,
  isOffline,
  courseLoadError,
  searchError,
  courseSearchResults,
  onRetryLoadCourses,
  eligibleMajorCourses,
  groupedEligibleCourses,
  eligibleGroupBy,
  setEligibleGroupBy,
  onToggleCourse,
  onAddCourse,
  onAddAllEligible,
  onAddGroupCourses,
}) => {
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--surface)] p-2.5 text-xs border border-[var(--line)] shadow-xs">
        <div className="flex items-center gap-2 text-[var(--text)]">
          <span className="flex h-2.5 w-2.5 rounded-full bg-[var(--accent)] animate-pulse" />
          <span className="font-bold">آخر تحديث للشعب من الجامعة:</span>
          <span className="text-[var(--accent)] font-bold">
            {syncInfo?.lastSyncTime
              ? formatArabicSyncTime(syncInfo.lastSyncTime)
              : syncInfo?.lastSyncStatus === "error"
                ? "غير متصل"
                : "اليوم"}
          </span>
          {syncInfo?.totalSections ? (
            <span className="text-[var(--text-2)] text-[11px] hidden sm:inline">
              ({syncInfo.totalCourses} مساق • {syncInfo.totalSections} شعبة)
            </span>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onManualSync}
          disabled={isSyncRefreshing}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] text-[11px] font-bold text-[var(--accent)] hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw
            size={12}
            className={isSyncRefreshing ? "animate-spin" : ""}
          />
          <span>
            {isSyncRefreshing ? "جاري التحديث..." : "تحديث فوري للشعب"}
          </span>
        </button>
      </div>

      {/* Header with Title and Add Course Button */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--line)] shadow-xs">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] shrink-0">
            <BookOpen size={16} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-xs sm:text-sm font-bold text-[var(--text)]">
                المساقات المختارة لتوليد الجدول ({selectedCourseCodes.length})
              </h3>
              {selectedCourseCodes.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-mono font-bold">
                    {selectedCourseCodes.length} مواد
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--sunken)] text-[var(--text)] font-bold border border-[var(--line)]">
                    إجمالي الساعات المختارة: {selectedTotalCredits} ساعة
                  </span>
                  {isProbation && selectedTotalCredits > 14 ? (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-500/15 text-red-700 dark:text-red-300 font-bold border border-red-500/30 flex items-center gap-1">
                      <AlertTriangle size={11} />
                      <span>تحت الإنذار (تجاوز 14 س)</span>
                    </span>
                  ) : selectedTotalCredits >= 19 &&
                    selectedTotalCredits <= 21 ? (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 font-bold border border-amber-500/30 flex items-center gap-1">
                      <Sparkles size={11} />
                      <span>حمولة تفوق/تخرج (19-21 س)</span>
                    </span>
                  ) : selectedTotalCredits > 21 ? (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-500/15 text-red-700 dark:text-red-300 font-bold border border-red-500/30">
                      تجاوز الحد الأقصى (&gt; 21 س)
                    </span>
                  ) : selectedTotalCredits >= 12 &&
                    selectedTotalCredits <= 18 ? (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-500/30">
                      حمولة اعتيادية (12-18 س)
                    </span>
                  ) : selectedTotalCredits > 0 ? (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--sunken)] text-[var(--text-2)] font-bold border border-[var(--line)]">
                      أقل من الحد الأدنى (&lt; 12 س)
                    </span>
                  ) : null}
                </div>
              )}
            </div>
            <p className="text-[11px] text-[var(--text-2)]">
              {selectedCourseCodes.length > 0
                ? "المساقات المعتمدة لتوليد ومحاكاة الجدول الأسبوعي بدون تعارض (كل مساق بلونه الخاص)"
                : "لم تختر أي مساقات بعد. انقر على زر إضافة مساق لتحديد موادك المفتوحة."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setIsAddCourseOpen((prev) => !prev);
              triggerHaptic("selection");
            }}
            className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-xs shrink-0 bg-[var(--accent)] text-[var(--text-on-accent)] hover:opacity-90"
            title={
              isAddCourseOpen
                ? "إغلاق قائمة المساقات والعودة للجدول"
                : "فتح قائمة البحث واختيار المساقات"
            }
          >
            {isAddCourseOpen ? (
              <>
                <ChevronUp size={15} />
                <span>إغلاق القائمة (عرض الجدول)</span>
              </>
            ) : (
              <>
                <Plus size={15} />
                <span>إضافة مساق</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Selected Courses Chips */}
      {selectedCourseCodes.length > 0 ? (
        <div
          className="mt-2.5 flex flex-wrap items-center gap-1.5"
          aria-label="المساقات المختارة"
        >
          {selectedCourseCodes.map((code, idx) => {
            const course =
              selectedCourses.find((item) => item.id === code) ??
              availableCourses.find((item) => item.id === code);
            const planCourse = coursesById.get(code);
            const displayName = course?.name ?? planCourse?.name ?? code;
            const secCount = course?.sections?.length ?? 0;
            const palette = getCoursePalette(code, idx);
            return (
              <div
                key={code}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all shadow-2xs group",
                  palette.bg,
                  palette.border,
                  palette.text,
                )}
                title={`${displayName} (${code}) · ${secCount > 0 ? `${secCount} شعبة` : "بدون أوقات/تزامن"}`}
              >
                <span
                  className={cn(
                    "w-2 h-2 rounded-full shrink-0 shadow-2xs",
                    palette.dot,
                  )}
                />
                <span className="truncate max-w-[150px] sm:max-w-[200px]">
                  {displayName}
                </span>
                <span className="text-[10px] font-mono opacity-80 shrink-0">
                  ({code})
                </span>
                {secCount === 0 && (
                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-black/10 dark:bg-white/10 font-semibold">
                    غير متزامن
                  </span>
                )}
                <button
                  type="button"
                  aria-label={`حذف ${displayName} من المساقات المختارة`}
                  onClick={() => onToggleCourse(code)}
                  className="h-4 w-4 rounded-full hover:bg-black/15 dark:hover:bg-white/25 cursor-pointer text-xs font-bold flex items-center justify-center shrink-0 transition-colors mr-0.5"
                  title="إزالة هذا المساق من التوليد"
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="mt-2.5 p-3 rounded-xl border border-dashed border-[var(--line-control)] bg-[var(--surface)] text-center text-xs text-[var(--text-2)] font-bold">
          لم تختر أي مساقات بعد. ابحث عن مساق أدناه أو اختر من المواد المفتوحة
          لتخصصك للبدء.
        </div>
      )}

      {/* Academic Probation Warning Banner */}
      {isProbation && selectedTotalCredits > 14 && (
        <div
          role="alert"
          className="mt-2.5 flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300 font-bold shadow-xs animate-in fade-in duration-200"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-black text-red-800 dark:text-red-200">
              تنبيه: الحد الأقصى للتسجيل تحت الإنذار الأكاديمي هو 14 ساعة معتمدة
              لمنع إلغاء الجدول
            </p>
            <p className="text-[11px] font-normal text-red-700/90 dark:text-red-300/90 leading-relaxed">
              بموجب تعليمات جامعة فلسطين التقنية - خضوري، لا يُسمح للطلبة تحت
              الإنذار الأكاديمي أو بمعدل تراكمي أقل من 60% بتسجيل أكثر من 14
              ساعة معتمدة. يرجى إلغاء بعض المواد لتجنب إلغاء التسجيل من عمادة
              القبول والتسجيل.
            </p>
          </div>
        </div>
      )}

      {/* Collapsible Add Courses Section */}
      {isAddCourseOpen && (
        <CourseSearchPanel
          selectedCourseCodes={selectedCourseCodes}
          coursesById={coursesById}
          semesterCourses={semesterCourses}
          setIsAddCourseOpen={setIsAddCourseOpen}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          debouncedQuery={debouncedQuery}
          isCourseLoading={isCourseLoading}
          isSearching={isSearching}
          isOffline={isOffline}
          courseLoadError={courseLoadError}
          searchError={searchError}
          courseSearchResults={courseSearchResults}
          onRetryLoadCourses={onRetryLoadCourses}
          eligibleMajorCourses={eligibleMajorCourses}
          groupedEligibleCourses={groupedEligibleCourses}
          eligibleGroupBy={eligibleGroupBy}
          setEligibleGroupBy={setEligibleGroupBy}
          onToggleCourse={onToggleCourse}
          onAddCourse={onAddCourse}
          onAddAllEligible={onAddAllEligible}
          onAddGroupCourses={onAddGroupCourses}
        />
      )}
    </>
  );
};
