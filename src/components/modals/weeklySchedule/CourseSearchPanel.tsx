import React from "react";
import { AlertTriangle, Check, Plus } from "lucide-react";
import type { Course } from "../../../data";
import type { CatalogCourse } from "../../../services/scheduleSolver";
import { triggerHaptic } from "../../../utils/haptics";
import type { EligibleCourseGroup, EligibleCourseItem } from "./types";
import { EligibleCoursesPanel } from "./EligibleCoursesPanel";

interface CourseSearchPanelProps {
  selectedCourseCodes: string[];
  coursesById: Map<string, Course>;
  semesterCourses: Course[];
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

export const CourseSearchPanel: React.FC<CourseSearchPanelProps> = ({
  selectedCourseCodes,
  coursesById,
  semesterCourses,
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
    <div className="mt-3 pt-3 border-t border-[var(--line)] space-y-3 animate-in fade-in duration-200">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-black text-[var(--text)] flex items-center gap-1.5">
          <Plus size={14} className="text-[var(--accent)]" />
          <span>ابحث عن مساق أو اختر من المواد المفتوحة لتخصصك</span>
        </h3>
        <button
          type="button"
          onClick={() => {
            setIsAddCourseOpen(false);
            triggerHaptic("selection");
          }}
          className="text-xs px-2.5 py-1 rounded-lg bg-[var(--accent)] text-[var(--text-on-accent)] font-bold hover:opacity-90 cursor-pointer flex items-center gap-1 shadow-2xs"
        >
          <Check size={13} />
          <span>تم (الانتقال للجدول)</span>
        </button>
      </div>

      <label htmlFor="weekly-course-search" className="sr-only">
        البحث باسم المساق أو رمزه
      </label>
      <input
        id="weekly-course-search"
        type="search"
        role="searchbox"
        aria-controls="weekly-course-search-results"
        aria-busy={
          isCourseLoading ||
          isSearching ||
          Boolean(searchQuery.trim() && debouncedQuery !== searchQuery)
        }
        autoComplete="off"
        value={searchQuery}
        onChange={(event) => setSearchQuery(event.target.value)}
        placeholder="اكتب اسم المساق أو رمزه..."
        disabled={isCourseLoading || Boolean(courseLoadError)}
        className="w-full rounded-xl border border-[var(--line-control)] bg-[var(--surface)] text-[var(--text)] px-3 py-2.5 text-sm font-bold outline-none transition-colors focus:border-[var(--accent)]"
      />

      {isCourseLoading && (
        <p
          role="status"
          className="mt-2 text-xs font-bold text-[var(--text-2)]"
        >
          جارٍ تحميل المساقات...
        </p>
      )}

      {isOffline && (
        <div
          role="status"
          className="mt-2 flex items-center justify-between rounded-xl border border-[var(--warn)]/40 bg-[var(--warn-soft)] p-2.5 text-xs text-[var(--warn)]"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--warn)]" />
            <span className="font-bold">
              تعذر الاتصال بخادم المساقات. يتم استخدام البيانات المخزنة محلياً في
              وضع عدم الاتصال.
            </span>
          </div>
          <button
            type="button"
            onClick={onRetryLoadCourses}
            className="font-black text-[var(--warn)] underline hover:opacity-80 cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {courseLoadError && (
        <div role="alert" className="mt-2 flex items-center gap-3 text-xs">
          <p className="font-bold text-[var(--danger)]">{courseLoadError}</p>
          <button
            type="button"
            onClick={onRetryLoadCourses}
            className="min-h-10 rounded-lg px-3 font-black text-[var(--accent)] underline cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {searchError && (
        <p role="alert" className="mt-2 text-xs font-bold text-[var(--danger)]">
          {searchError}
        </p>
      )}

      {(isSearching ||
        (searchQuery.trim() && debouncedQuery !== searchQuery)) && (
        <p
          role="status"
          className="mt-2 text-xs font-bold text-[var(--text-2)]"
        >
          جارٍ البحث...
        </p>
      )}

      {!isCourseLoading &&
        !courseLoadError &&
        searchQuery.trim() &&
        debouncedQuery === searchQuery &&
        !isSearching &&
        !searchError &&
        courseSearchResults.length === 0 && (
          <p className="mt-2 text-xs font-bold text-[var(--text-2)]">
            لا توجد مساقات مطابقة متاحة للاختيار.
          </p>
        )}

      {searchQuery.trim() && courseSearchResults.length > 0 && (
        <div className="mt-2 space-y-1.5">
          <div className="text-[11px] font-bold text-[var(--text-2)]">
            نتائج البحث ({courseSearchResults.length} مساق):
          </div>
          <ul
            id="weekly-course-search-results"
            aria-label="نتائج البحث عن المساقات"
            className="grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            {courseSearchResults.map((course) => {
              const isMajorCourse = coursesById.has(course.id);
              const isPlannedInSemester = semesterCourses.some(
                (planned) => planned.id === course.id,
              );
              const isAlreadySelected = selectedCourseCodes.includes(course.id);

              return (
                <li key={course.id}>
                  <button
                    type="button"
                    onClick={() => onAddCourse(course.id)}
                    className="min-h-12 w-full rounded-xl bg-[var(--surface)] border border-[var(--line)] p-3 text-right text-xs transition-colors hover:bg-[var(--sunken)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)] cursor-pointer flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span className="block font-black text-[var(--text)] truncate">
                        {course.name}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-2)] mt-0.5">
                        <span className="font-mono">{course.id}</span>
                        <span>•</span>
                        <span className="text-[var(--accent)] font-semibold">
                          {course.sections?.length ?? 0} شعبة
                        </span>
                        {isPlannedInSemester && (
                          <span className="px-1.5 py-0.2 rounded bg-[var(--accent-soft)] text-[var(--accent)] text-[10px] font-bold">
                            ضمن خطة الفصل
                          </span>
                        )}
                        {!isPlannedInSemester && isMajorCourse && (
                          <span className="px-1.5 py-0.2 rounded bg-[var(--sunken)] text-[var(--text-2)] text-[10px] font-semibold border border-[var(--line)]">
                            من خطة تخصصك
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="shrink-0 px-2 py-1 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] font-bold text-[11px]">
                      {isAlreadySelected ? "✓ مضافة" : "+ إضافة"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {!searchQuery.trim() && (
        <EligibleCoursesPanel
          selectedCourseCodes={selectedCourseCodes}
          eligibleMajorCourses={eligibleMajorCourses}
          groupedEligibleCourses={groupedEligibleCourses}
          eligibleGroupBy={eligibleGroupBy}
          setEligibleGroupBy={setEligibleGroupBy}
          onToggleCourse={onToggleCourse}
          onAddAllEligible={onAddAllEligible}
          onAddGroupCourses={onAddGroupCourses}
        />
      )}
    </div>
  );
};
