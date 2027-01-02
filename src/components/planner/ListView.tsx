import React, { memo, useMemo, useState, useRef, useEffect } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "../../utils";
import {
  computeDynamicAdvisoryPlan,
  getMajorElectiveSlots,
} from "../../core/advisoryPlan";
import { Course } from "../../data";
import { computeCriticalPath as computeGraphCriticalPath } from "../../core/graphLayout";
import { ListViewCourseCard, type CoursePath } from "./ListViewCourseCard";
import {
  buildCategoryItems,
  buildListViewCategories,
  type ListGroupBy,
} from "./listViewHelpers";

interface ListViewProps {
  activeCourses: Course[];
  listGroupBy: ListGroupBy;
  setListGroupBy: React.Dispatch<React.SetStateAction<ListGroupBy>>;
  completedCourses: ReadonlySet<string>;
  availableCourses: Course[];
  plannedCourses: Record<string, string>;
  pinnedCourseId: string | null;
  setPinnedCourseId: React.Dispatch<React.SetStateAction<string | null>>;
  pinnedPath: CoursePath | null;
  searchQuery: string;
  toggleCourseCompletion: (courseId: string) => void;
  onOpenDetails: (courseId: string) => void;
  selectedElectives: Record<string, string>;
  setSelectedElectives: React.Dispatch<
    React.SetStateAction<Record<string, string>>
  >;
  completedCreditsPerCategory: Record<string, number>;
  courses: Course[];
  setPlanningCourseId: React.Dispatch<React.SetStateAction<string | null>>;
  setIsPlannerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  hoveredCourseId?: string | null;
  setHoveredCourseId?: React.Dispatch<React.SetStateAction<string | null>>;
  hoveredPath?: CoursePath | null;
  categoryRequirements?: Record<string, number>;
  totalDegreeCredits?: number;
  activeMajorId?: string;
}

function ListView({
  activeCourses,
  listGroupBy,
  setListGroupBy,
  completedCourses,
  availableCourses,
  plannedCourses,
  pinnedCourseId,
  setPinnedCourseId,
  pinnedPath,
  hoveredCourseId,
  setHoveredCourseId,
  searchQuery,
  toggleCourseCompletion,
  onOpenDetails,
  selectedElectives,
  setSelectedElectives,
  completedCreditsPerCategory,
  courses = [],
  setPlanningCourseId,
  setIsPlannerOpen,
  hoveredPath,
  categoryRequirements,
  totalDegreeCredits,
  activeMajorId,
}: ListViewProps) {
  const [hideCompletedInList, setHideCompletedInList] = useState(false);
  const [expandedCategories, setExpandedCategories] = useState<
    Record<string, boolean>
  >({});

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const handleScroll = () => {
      const isHorizontal =
        el.scrollWidth > el.clientWidth && window.innerWidth >= 640;
      const scrollVal = isHorizontal ? Math.abs(el.scrollLeft) : el.scrollTop;
      const maxScroll = isHorizontal
        ? el.scrollWidth - el.clientWidth
        : el.scrollHeight - el.clientHeight;
      setScrollProgress(
        maxScroll > 0
          ? Math.min(100, Math.max(0, (scrollVal / maxScroll) * 100))
          : 0,
      );
    };
    el.addEventListener("scroll", handleScroll, { passive: true });
    return () => el.removeEventListener("scroll", handleScroll);
  }, []);

  const advisoryPlan = useMemo(
    () =>
      computeDynamicAdvisoryPlan(courses, {
        totalCredits: totalDegreeCredits,
        majorId: activeMajorId,
      }),
    [courses, totalDegreeCredits, activeMajorId],
  );

  const { electiveDefs, semesterSlots } = useMemo(
    () => getMajorElectiveSlots(activeMajorId, totalDegreeCredits),
    [activeMajorId, totalDegreeCredits],
  );

  const categories = useMemo(
    () =>
      buildListViewCategories({
        listGroupBy,
        categoryRequirements,
        courses,
        allowedSemesterNames: advisoryPlan.allowedSemesterNames,
      }),
    [
      listGroupBy,
      categoryRequirements,
      courses,
      advisoryPlan.allowedSemesterNames,
    ],
  );

  const coursesById = useMemo(
    () => new Map(courses.map((course) => [course.id, course])),
    [courses],
  );
  const availableCourseIds = useMemo(
    () => new Set(availableCourses.map((course) => course.id)),
    [availableCourses],
  );
  const criticalPathInfo = useMemo(() => {
    const result = computeGraphCriticalPath(courses);
    return {
      maxChainLength: result.maxChainLength,
      criticalCourseIds: result.courseIds,
      courseIds: result.courseIds,
      longestChain: result.orderedCourseIds,
    };
  }, [courses]);

  return (
    <div
      className="flex-1 min-h-0 min-w-0 overflow-hidden bg-[var(--bg-canvas)] flex flex-col"
      dir="rtl"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div
          role="group"
          aria-label="تجميع القائمة"
          className="inline-grid grid-cols-2 gap-0.5 p-0.5 rounded-md bg-[var(--bg-subtle)] border border-[var(--border-subtle)]"
        >
          <button
            type="button"
            aria-pressed={listGroupBy === "semester"}
            onClick={() => setListGroupBy("semester")}
            className={cn(
              "h-7 px-3 text-[12.5px] rounded transition-colors cursor-pointer",
              listGroupBy === "semester"
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-[var(--shadow-card)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
            )}
          >
            حسب الفصل
          </button>
          <button
            type="button"
            aria-pressed={listGroupBy === "category"}
            onClick={() => setListGroupBy("category")}
            className={cn(
              "h-7 px-3 text-[12.5px] rounded transition-colors cursor-pointer",
              listGroupBy === "category"
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-[var(--shadow-card)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
            )}
          >
            حسب التصنيف
          </button>
        </div>
        <label
          htmlFor="list-view-hide-completed"
          className="flex items-center gap-2 cursor-pointer group shrink-0 select-none"
        >
          <input
            id="list-view-hide-completed"
            type="checkbox"
            checked={hideCompletedInList}
            onChange={(e) => setHideCompletedInList(e.target.checked)}
            className="w-4 h-4 rounded accent-[var(--accent-primary)] border-[var(--border-strong)] cursor-pointer"
          />
          <span className="text-[12.5px] text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition-colors">
            إخفاء المواد المنجزة
          </span>
        </label>
      </div>

      {scrollProgress > 0 && (
        <div className="w-full h-[2px] bg-[var(--border-subtle)] overflow-hidden shrink-0 mb-2">
          <div
            className="h-full bg-[var(--accent-primary)] transition-[width] duration-75"
            style={{ width: `${scrollProgress}%` }}
          />
        </div>
      )}

      <div
        ref={scrollContainerRef}
        className="flex-1 min-h-0 min-w-0 flex flex-col sm:flex-row gap-4 overflow-y-auto sm:overflow-x-auto pb-4 items-start scrollbar-thin"
      >
        {categories.map((cat) => {
          const { itemsList, totalCr, doneCr } = buildCategoryItems({
            cat,
            activeCourses,
            courses,
            coursesById,
            advisoryPlan,
            activeMajorId,
            semesterSlots,
            electiveDefs,
            selectedElectives,
            completedCourses,
            completedCreditsPerCategory,
            hideCompletedInList,
            searchQuery,
          });

          const isColumnDone = doneCr >= totalCr && totalCr > 0;
          const isExpanded = expandedCategories[cat.key] ?? true;

          return (
            <div
              key={cat.key}
              className="w-full sm:w-[252px] shrink-0 flex flex-col cv-auto"
            >
              <div
                role="button"
                tabIndex={0}
                aria-expanded={isExpanded}
                aria-controls={`category-content-${cat.key}`}
                aria-label={`${isExpanded ? "طي" : "توسيع"} فئة ${cat.label}`}
                className="pb-2 mb-2.5 border-b border-[var(--border-subtle)] cursor-pointer sm:cursor-default"
                onClick={() =>
                  setExpandedCategories((prev) => ({
                    ...prev,
                    [cat.key]: !isExpanded,
                  }))
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setExpandedCategories((previous) => ({
                      ...previous,
                      [cat.key]: !isExpanded,
                    }));
                  }
                }}
              >
                <div className="flex justify-between items-baseline gap-2 mb-1.5">
                  <h3 className="text-[13px] font-semibold text-[var(--text-primary)] truncate m-0">
                    {cat.label.replace(" - ", " · ")}
                  </h3>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={cn(
                        "text-[11.5px] tabular-nums",
                        isColumnDone
                          ? "font-semibold text-[var(--status-completed)]"
                          : "text-[var(--text-subtle)]",
                      )}
                    >
                      {doneCr} / {totalCr} س
                    </span>
                    <ChevronDown
                      size={14}
                      aria-hidden="true"
                      className={cn(
                        "sm:hidden text-[var(--text-subtle)] transition-transform",
                        isExpanded && "rotate-180",
                      )}
                    />
                  </div>
                </div>
                <div
                  role="progressbar"
                  aria-label={`إنجاز ${cat.label}`}
                  aria-valuemin={0}
                  aria-valuemax={totalCr}
                  aria-valuenow={Math.min(totalCr, Math.max(0, doneCr))}
                  className="h-1 bg-[var(--bg-hover)] rounded-sm overflow-hidden"
                >
                  <div
                    className={cn(
                      "h-full transition-[width] duration-300",
                      isColumnDone
                        ? "bg-[var(--status-completed)]"
                        : "bg-[var(--accent-primary)]",
                    )}
                    style={{
                      width: `${Math.min(100, Math.max(0, (doneCr / (totalCr || 1)) * 100))}%`,
                    }}
                  />
                </div>
              </div>

              <div
                id={`category-content-${cat.key}`}
                className={cn(
                  "flex flex-col gap-2.5",
                  !isExpanded && "hidden sm:flex",
                )}
              >
                {itemsList.map((item) => {
                  if (item.type === "course") {
                    return (
                      <ListViewCourseCard
                        key={item.course.id}
                        course={item.course}
                        electiveDefs={electiveDefs}
                        courses={courses}
                        completedCourses={completedCourses}
                        plannedCourses={plannedCourses}
                        availableCourseIds={availableCourseIds}
                        criticalPathInfo={criticalPathInfo}
                        pinnedCourseId={pinnedCourseId}
                        setPinnedCourseId={setPinnedCourseId}
                        pinnedPath={pinnedPath}
                        hoveredCourseId={hoveredCourseId}
                        setHoveredCourseId={setHoveredCourseId}
                        hoveredPath={hoveredPath}
                        selectedElectives={selectedElectives}
                        setSelectedElectives={setSelectedElectives}
                        toggleCourseCompletion={toggleCourseCompletion}
                        onOpenDetails={onOpenDetails}
                        setPlanningCourseId={setPlanningCourseId}
                        setIsPlannerOpen={setIsPlannerOpen}
                      />
                    );
                  }

                  const selectedCourseId = selectedElectives[item.slotId];
                  const slotDef = electiveDefs[item.slotId];
                  const matchingCourses = courses.filter(
                    (c) =>
                      c.category === slotDef?.category &&
                      (!slotDef?.electiveGroup ||
                        c.electiveGroup === slotDef.electiveGroup),
                  );
                  const course = selectedCourseId
                    ? coursesById.get(selectedCourseId)
                    : slotDef
                      ? coursesById.get(slotDef.defaultCourseId) ||
                        matchingCourses[0]
                      : undefined;
                  if (course && slotDef) {
                    return (
                      <ListViewCourseCard
                        key={item.slotId}
                        course={course}
                        slotLabel={slotDef.label}
                        slotId={item.slotId}
                        electiveDefs={electiveDefs}
                        courses={courses}
                        completedCourses={completedCourses}
                        plannedCourses={plannedCourses}
                        availableCourseIds={availableCourseIds}
                        criticalPathInfo={criticalPathInfo}
                        pinnedCourseId={pinnedCourseId}
                        setPinnedCourseId={setPinnedCourseId}
                        pinnedPath={pinnedPath}
                        hoveredCourseId={hoveredCourseId}
                        setHoveredCourseId={setHoveredCourseId}
                        hoveredPath={hoveredPath}
                        selectedElectives={selectedElectives}
                        setSelectedElectives={setSelectedElectives}
                        toggleCourseCompletion={toggleCourseCompletion}
                        onOpenDetails={onOpenDetails}
                        setPlanningCourseId={setPlanningCourseId}
                        setIsPlannerOpen={setIsPlannerOpen}
                      />
                    );
                  }
                  return null;
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default memo(ListView);
