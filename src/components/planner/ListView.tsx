import React, { memo, useMemo, useState, useRef, useEffect } from "react";
import { ChevronDown, ChevronRight, LayoutList } from "lucide-react";
import { cn } from "../../utils";
import {
  computeDynamicAdvisoryPlan,
  getMajorElectiveSlots,
} from "../../core/advisoryPlan";
import { Course } from "../../data";
import { computeCriticalPath } from "../../core/courseProgress";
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
  const criticalPathInfo = useMemo(
    () => computeCriticalPath(courses),
    [courses],
  );

  return (
    <div
      className="flex-1 min-h-0 min-w-0 overflow-hidden bg-[var(--bg)] p-2 sm:p-5 flex flex-col"
      dir="rtl"
    >
      <div className="mb-3 sm:mb-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2 sm:gap-4 bg-[var(--surface)] p-2.5 sm:p-3 rounded-xl border border-[var(--line)] shrink-0">
        <div className="flex items-center gap-2">
          <LayoutList size={17} className="text-[var(--text-2)]" />
          <span className="text-xs font-bold text-[var(--text)]">
            فرز وتصفح المواد:
          </span>
        </div>
        <div className="flex bg-[var(--sunken)] p-0.5 rounded-lg border border-[var(--line-control)]">
          <button
            type="button"
            aria-pressed={listGroupBy === "category"}
            onClick={() => setListGroupBy("category")}
            className={cn(
              "px-3.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer",
              listGroupBy === "category"
                ? "bg-[var(--surface)] text-[var(--text)] border border-[var(--line)]"
                : "text-[var(--text-2)] hover:text-[var(--text)]",
            )}
          >
            حسب التصنيف
          </button>
          <button
            type="button"
            aria-pressed={listGroupBy === "semester"}
            onClick={() => setListGroupBy("semester")}
            className={cn(
              "px-3.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer",
              listGroupBy === "semester"
                ? "bg-[var(--surface)] text-[var(--text)] border border-[var(--line)]"
                : "text-[var(--text-2)] hover:text-[var(--text)]",
            )}
          >
            حسب الفصل
          </button>
        </div>
        <div className="h-5 w-px bg-[var(--line)] hidden lg:block" />
        <label
          htmlFor="list-view-hide-completed"
          className="flex items-center gap-2 cursor-pointer group shrink-0"
        >
          <input
            id="list-view-hide-completed"
            type="checkbox"
            checked={hideCompletedInList}
            onChange={(e) => setHideCompletedInList(e.target.checked)}
            className="w-4 h-4 rounded text-[var(--accent)] border-[var(--line-control)] focus:ring-[var(--accent)] cursor-pointer"
          />
          <span className="text-xs font-semibold text-[var(--text-2)] group-hover:text-[var(--text)] transition-colors">
            إخفاء المواد المنجزة
          </span>
        </label>
      </div>

      <div className="w-full h-[2.5px] bg-[var(--line)]/50 overflow-hidden shrink-0 rounded-full mb-1">
        <div
          className="h-full bg-[var(--accent)] transition-all duration-75 ease-out rounded-full"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      <div
        ref={scrollContainerRef}
        className="flex-1 min-h-0 min-w-0 flex flex-col sm:flex-row gap-3 sm:gap-5 overflow-y-auto sm:overflow-x-auto pb-4 items-start scrollbar-thin"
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
              className="w-full max-w-full sm:w-72 sm:max-w-75 shrink-0 bg-[var(--surface)] border border-[var(--line)] rounded-xl flex flex-col overflow-hidden cv-auto"
            >
              <div
                role="button"
                tabIndex={0}
                aria-expanded={isExpanded}
                aria-controls={`category-content-${cat.key}`}
                aria-label={`${isExpanded ? "طي" : "توسيع"} فئة ${cat.label}`}
                className="p-3.5 bg-[var(--sunken)] border-b border-[var(--line)] cursor-pointer sm:cursor-default"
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
                <div className="flex justify-between items-center mb-2">
                  <h3 className="text-xs font-bold text-[var(--text)] truncate pr-2 m-0">
                    {cat.label}
                  </h3>
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "text-[10.5px] font-bold px-2 py-0.5 rounded-md border",
                        isColumnDone
                          ? "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/30"
                          : "bg-[var(--surface)] text-[var(--text-2)] border-[var(--line-control)]",
                      )}
                    >
                      {doneCr} / {totalCr} س
                    </span>
                    <span className="sm:hidden text-[var(--text-2)]">
                      {isExpanded ? (
                        <ChevronDown size={14} aria-hidden="true" />
                      ) : (
                        <ChevronRight size={14} aria-hidden="true" />
                      )}
                    </span>
                  </div>
                </div>
                <div
                  role="progressbar"
                  aria-label={`إنجاز ${cat.label}`}
                  aria-valuemin={0}
                  aria-valuemax={totalCr}
                  aria-valuenow={Math.min(totalCr, Math.max(0, doneCr))}
                  className="h-1 bg-[var(--line-control)] rounded-full overflow-hidden"
                >
                  <div
                    className={cn(
                      "h-full transition-all duration-500",
                      isColumnDone ? "bg-emerald-600" : "bg-[var(--accent)]",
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
                  "flex-1 overflow-y-auto p-3 flex flex-col gap-3 scrollbar-thin",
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
                    (c) => c.category === slotDef?.category,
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
