import React from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Lock,
  Plus,
  Search,
  Snowflake,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import type { Course } from "../../data";
import { cn } from "../../utils";
import {
  classifyCourseReadiness,
  type BottleneckInfo,
} from "../../utils/planningEnhancements";
import type { CoursePrereqStatus, CourseSeasonInfo } from "./types";

interface AvailableCoursesPanelProps {
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  hourFilter: number | null;
  setHourFilter: (h: number | null) => void;
  availableCoursesCount: number;
  groupedAvailable: Record<string, Course[]>;
  collapsedCategories: Record<string, boolean>;
  setCollapsedCategories: React.Dispatch<
    React.SetStateAction<Record<string, boolean>>
  >;
  areAllOpen: boolean;
  handleToggleAllCategories: () => void;
  effectiveCategoryRequirements: Record<string, number>;
  categoryProgress: Record<string, number>;
  activeSemester: string;
  currentSemesterPlannedIds: string[];
  plannedCourses: Record<string, string>;
  lockedSemesters: Set<string>;
  completedCourses: Set<string>;
  allPrev: Set<string>;
  bottleneckMap: Map<string, BottleneckInfo>;
  checkCourseSeasonality: (c: Course, sem: string) => CourseSeasonInfo;
  checkCoursePrerequisites: (c: Course, sem: string) => CoursePrereqStatus;
  handleAddCourse: (courseId: string) => void;
  handleRemoveCourse: (courseId: string) => void;
}

export const AvailableCoursesPanel: React.FC<AvailableCoursesPanelProps> = ({
  searchQuery,
  setSearchQuery,
  hourFilter,
  setHourFilter,
  availableCoursesCount,
  groupedAvailable,
  collapsedCategories,
  setCollapsedCategories,
  areAllOpen,
  handleToggleAllCategories,
  effectiveCategoryRequirements,
  categoryProgress,
  activeSemester,
  currentSemesterPlannedIds,
  plannedCourses,
  lockedSemesters,
  completedCourses,
  allPrev,
  bottleneckMap,
  checkCourseSeasonality,
  checkCoursePrerequisites,
  handleAddCourse,
  handleRemoveCourse,
}) => {
  const isActiveSemesterLocked = lockedSemesters.has(activeSemester);

  return (
    <section className="flex-1 md:w-[60%] flex flex-col bg-[var(--bg)] min-h-0 overflow-hidden">
      <div className="p-3 sm:p-4 border-b border-[var(--line)] space-y-2.5 bg-[var(--bg)] shrink-0">
        <div className="relative">
          <Search
            size={15}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-2)] pointer-events-none"
          />
          <label htmlFor="semester-available-search" className="sr-only">
            ابحث باسم المادة أو رقم المساق
          </label>
          <input
            id="semester-available-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث باسم المادة أو رقم المساق..."
            className="w-full h-[36px] sm:h-[var(--control-h)] pr-9 pl-9 text-[13px] bg-[var(--surface)] border border-[var(--line-control)] rounded-[var(--r-control)] text-[var(--text)] placeholder:text-[var(--text-2)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="مسح البحث"
              onClick={() => setSearchQuery("")}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-2)] hover:text-[var(--text)] p-0.5 cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 overflow-x-auto pb-0.5">
          <div className="flex items-center gap-3 text-[12px] sm:text-[13px] font-medium shrink-0">
            <button
              type="button"
              onClick={() => setHourFilter(null)}
              className={cn(
                "pb-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap",
                hourFilter === null
                  ? "border-[var(--accent)] text-[var(--text)] font-semibold"
                  : "border-transparent text-[var(--text-2)] hover:text-[var(--text)]",
              )}
            >
              الكل ({availableCoursesCount})
            </button>
            <button
              type="button"
              onClick={() => setHourFilter(3)}
              className={cn(
                "pb-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap",
                hourFilter === 3
                  ? "border-[var(--accent)] text-[var(--text)] font-semibold"
                  : "border-transparent text-[var(--text-2)] hover:text-[var(--text)]",
              )}
            >
              3 ساعات
            </button>
            <button
              type="button"
              onClick={() => setHourFilter(1)}
              className={cn(
                "pb-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap",
                hourFilter === 1
                  ? "border-[var(--accent)] text-[var(--text)] font-semibold"
                  : "border-transparent text-[var(--text-2)] hover:text-[var(--text)]",
              )}
            >
              مختبرات (1 س)
            </button>
          </div>

          <button
            type="button"
            onClick={handleToggleAllCategories}
            className="text-[12px] text-[var(--text-2)] hover:text-[var(--text)] hover:underline cursor-pointer shrink-0"
          >
            {areAllOpen ? "طي الكل" : "فتح الكل"}
          </button>
        </div>

        {isActiveSemesterLocked && (
          <div className="px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[12px] flex items-center gap-2 font-medium">
            <Lock size={13} className="shrink-0" />
            <span>
              الفصل ({activeSemester}) مقفل حالياً — لا يمكن الإضافة أو الحذف حتى
              فتح القفل.
            </span>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-[var(--line)] custom-scrollbar pb-36 md:pb-6 min-h-0">
        {Object.keys(groupedAvailable).length === 0 ? (
          <div className="p-8 text-center text-[14px] text-[var(--text-2)]">
            لم يتم العثور على مواد متاحة تطابق خيارات البحث الحالية.
          </div>
        ) : (
          Object.entries(groupedAvailable).map(([category, catCourses]) => {
            const isCollapsed = Boolean(collapsedCategories[category]);
            const requiredCredits =
              effectiveCategoryRequirements[category] || 0;
            const earnedInCat = categoryProgress[category] || 0;
            const catPercent =
              requiredCredits > 0
                ? Math.min(
                    100,
                    Math.round((earnedInCat / requiredCredits) * 100),
                  )
                : 0;

            return (
              <div key={category} className="bg-[var(--bg)]">
                <button
                  type="button"
                  aria-expanded={!isCollapsed}
                  onClick={() =>
                    setCollapsedCategories((prev) => ({
                      ...prev,
                      [category]: !prev[category],
                    }))
                  }
                  className="w-full px-3.5 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between text-right bg-[var(--surface)] hover:bg-[var(--sunken)] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isCollapsed ? (
                      <ChevronDown
                        size={16}
                        className="text-[var(--text-2)] shrink-0"
                      />
                    ) : (
                      <ChevronUp
                        size={16}
                        className="text-[var(--text-2)] shrink-0"
                      />
                    )}
                    <span className="text-[14px] sm:text-[15px] font-semibold text-[var(--text)] truncate">
                      {category} ({catCourses.length})
                    </span>
                  </div>
                  <span className="text-[12px] sm:text-[13px] text-[var(--text-2)] tabular-nums shrink-0">
                    {earnedInCat} من {requiredCredits} س ({catPercent}%)
                  </span>
                </button>

                <div className="w-full h-[2px] bg-[var(--line)]">
                  <div
                    className="h-full bg-[var(--accent)] transition-all duration-300"
                    style={{ width: `${catPercent}%` }}
                  />
                </div>

                {!isCollapsed && (
                  <div className="divide-y divide-[var(--line)] bg-[var(--bg)]">
                    {catCourses.map((c) => {
                      const isAlreadyPlannedInThisSem =
                        currentSemesterPlannedIds.includes(c.id);
                      const plannedElsewhereSem = plannedCourses[c.id];
                      const isPlannedElsewhere =
                        Boolean(plannedElsewhereSem) &&
                        plannedElsewhereSem !== activeSemester;
                      const isSourceLocked = Boolean(
                        plannedElsewhereSem &&
                        lockedSemesters.has(plannedElsewhereSem),
                      );

                      const seasonInfo = checkCourseSeasonality(
                        c,
                        activeSemester,
                      );
                      const prereqStatus = checkCoursePrerequisites(
                        c,
                        activeSemester,
                      );
                      const bInfo = bottleneckMap.get(c.id);
                      const rStatus = classifyCourseReadiness(
                        c,
                        completedCourses,
                        allPrev,
                      );

                      const isActionDisabled =
                        isActiveSemesterLocked ||
                        (isPlannedElsewhere && isSourceLocked);

                      return (
                        <div
                          key={c.id}
                          className={cn(
                            "min-h-[52px] px-3.5 sm:px-4 py-2.5 flex items-center justify-between gap-2 hover:bg-[var(--sunken)] transition-colors",
                            isAlreadyPlannedInThisSem &&
                              "bg-[var(--accent-soft)]/20",
                          )}
                        >
                          <div className="flex flex-col justify-center min-w-0 pr-1 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[14px] sm:text-[15px] font-medium text-[var(--text)] truncate">
                                {c.name}
                              </span>
                              {bInfo && bInfo.isBottleneck && (
                                <span
                                  className={cn(
                                    "text-[9.5px] font-bold px-1.5 py-0.5 rounded inline-flex items-center gap-0.5",
                                    bInfo.colorClass ||
                                      "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20",
                                  )}
                                  title={`مسار ${bInfo.trackName}: متطلب لـ ${bInfo.dependentCount} مساقات لاحقة (عمق ${bInfo.depth})`}
                                >
                                  ⚡ {bInfo.badgeLabel}
                                </span>
                              )}
                              {rStatus === "in_progress_prereq" && (
                                <span className="text-[9.5px] font-medium px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/20">
                                  قيد المتطلب
                                </span>
                              )}
                              {rStatus === "locked" && (
                                <span className="text-[9.5px] font-medium px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20">
                                  مقفلة
                                </span>
                              )}
                              {isAlreadyPlannedInThisSem && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 inline-flex items-center gap-0.5">
                                  <Check size={10} />
                                  مضاف للفصل
                                </span>
                              )}
                              {isPlannedElsewhere && (
                                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/20 inline-flex items-center gap-1">
                                  {isSourceLocked && <Lock size={9} />}
                                  <span>مخطط في {plannedElsewhereSem}</span>
                                </span>
                              )}
                            </div>

                            <div className="text-[11.5px] sm:text-[12px] text-[var(--text-2)] tabular-nums flex items-center flex-wrap gap-2 mt-0.5">
                              <span dir="ltr" className="font-mono">
                                {c.id}
                              </span>
                              <span>•</span>
                              <span>{c.credits} س</span>

                              {seasonInfo.label && (
                                <>
                                  <span>•</span>
                                  <span
                                    className={cn(
                                      "inline-flex items-center gap-1",
                                      seasonInfo.isMismatch
                                        ? "text-amber-700 dark:text-amber-300 font-semibold"
                                        : "text-[var(--text-2)]",
                                    )}
                                  >
                                    {seasonInfo.label.includes("أول") ? (
                                      <Snowflake size={11} />
                                    ) : (
                                      <Sun size={11} />
                                    )}
                                    {seasonInfo.label}
                                  </span>
                                </>
                              )}

                              {!prereqStatus.ok && (
                                <span className="text-rose-700 dark:text-rose-300 inline-flex items-center gap-0.5 font-medium">
                                  <AlertTriangle size={11} />
                                  {prereqStatus.creditThresholdViolated
                                    ? `يشترط ${prereqStatus.minCreditsRequired} س`
                                    : `متطلب: ${prereqStatus.missingPrereqNames.join("، ")}`}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="shrink-0 flex items-center gap-1">
                            {isAlreadyPlannedInThisSem ? (
                              <button
                                type="button"
                                disabled={isActiveSemesterLocked}
                                aria-label={`حذف ${c.name} من ${activeSemester}`}
                                onClick={() => handleRemoveCourse(c.id)}
                                className="text-[12px] sm:text-[13px] font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 border border-rose-500/25 rounded-[var(--r-control)] px-2.5 py-1 transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                <Trash2 size={13} />
                                <span>إزالة</span>
                              </button>
                            ) : isPlannedElsewhere ? (
                              <button
                                type="button"
                                disabled={isActionDisabled}
                                title={
                                  isSourceLocked
                                    ? `الفصل (${plannedElsewhereSem}) مقفل حالياً`
                                    : isActiveSemesterLocked
                                      ? `الفصل (${activeSemester}) مقفل حالياً`
                                      : `نقل من ${plannedElsewhereSem}`
                                }
                                onClick={() => handleAddCourse(c.id)}
                                className="text-[12px] sm:text-[13px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] border border-[var(--accent)]/30 rounded-[var(--r-control)] px-2.5 py-1 transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                <span>نقل هنا</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isActiveSemesterLocked}
                                onClick={() => handleAddCourse(c.id)}
                                className="text-[12px] sm:text-[13px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] border border-[var(--accent)]/30 rounded-[var(--r-control)] px-2.5 py-1 transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                <Plus size={13} />
                                <span>إضافة</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
