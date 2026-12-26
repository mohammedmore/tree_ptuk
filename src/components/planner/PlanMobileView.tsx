import React, { useState, useEffect, useMemo, useRef } from "react";
import { ChevronDown, Check, Calendar, Search } from "lucide-react";
import { extractPrerequisiteIds } from "../../core/courseProgress";
import type { Course } from "../../data";
import { cn } from "../../utils";
import { triggerHaptic } from "../../utils/haptics";

interface PlanMobileViewProps {
  columnHeaders: Array<{
    column: number;
    title: string;
    totalCredits: number;
    courseCount: number;
  }>;
  coursesByColumn: Record<number, Course[]>;
  courses: Course[];
  completedCourses: Set<string>;
  plannedCourses: Record<string, string>;
  availableCoursesSet: Set<string>;
  filteredCourseIds?: Set<string> | null;
  searchQuery?: string;
  onSearchQueryChange: (query: string) => void;
  onSelectCourse: (course: Course) => void;
  onToggleComplete: (courseId: string) => void;
  onPlanCourse?: (courseId: string) => void;
}

export const PlanMobileView: React.FC<PlanMobileViewProps> = ({
  columnHeaders,
  coursesByColumn,
  courses: allCourses,
  completedCourses,
  plannedCourses,
  availableCoursesSet,
  filteredCourseIds,
  searchQuery = "",
  onSearchQueryChange,
  onSelectCourse,
  onToggleComplete,
  onPlanCourse,
}) => {
  // First column open by default
  const [openSections, setOpenSections] = useState<Record<number, boolean>>(
    () => ({
      0: true,
    }),
  );
  const [mobileView, setMobileView] = useState<"semesters" | "courses">(
    "semesters",
  );

  // Long-press timer ref for tactile inspection (Item 104)
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleTouchStart = (course: Course) => {
    longPressTimerRef.current = setTimeout(() => {
      triggerHaptic("selection");
      onSelectCourse(course);
    }, 500);
  };

  const handleTouchEndOrCancel = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  // Auto-expand sections with search matches or active filters (debounced 150ms to prevent mobile input jank)
  useEffect(() => {
    if (!(
      (searchQuery && searchQuery.trim().length > 0) ||
      filteredCourseIds
    )) {
      return;
    }
    const timer = setTimeout(() => {
      const autoOpen: Record<number, boolean> = {};
      columnHeaders.forEach((h) => {
        const cList = coursesByColumn[h.column] || [];
        const hasMatch = filteredCourseIds
          ? cList.some((c) => filteredCourseIds.has(c.id))
          : cList.some(
              (c) =>
                c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                c.id.includes(searchQuery),
            );
        if (hasMatch) autoOpen[h.column] = true;
      });
      setOpenSections(autoOpen);
    }, 150);

    return () => clearTimeout(timer);
  }, [searchQuery, filteredCourseIds, columnHeaders, coursesByColumn]);

  const toggleSection = (colIdx: number) => {
    triggerHaptic("light");
    setOpenSections((prev) => ({
      ...prev,
      [colIdx]: !prev[colIdx],
    }));
  };

  const allExpanded = useMemo(() => {
    return (
      columnHeaders.length > 0 &&
      columnHeaders.every((h) => !!openSections[h.column])
    );
  }, [columnHeaders, openSections]);

  const handleToggleExpandAll = () => {
    triggerHaptic("selection");
    const nextState = !allExpanded;
    const updated: Record<number, boolean> = {};
    columnHeaders.forEach((h) => {
      updated[h.column] = nextState;
    });
    setOpenSections(updated);
  };

  const totalMatchingCourses = useMemo(() => {
    let count = 0;
    columnHeaders.forEach((h) => {
      const courses = coursesByColumn[h.column] || [];
      const visible = filteredCourseIds
        ? courses.filter((c) => filteredCourseIds.has(c.id))
        : courses;
      count += visible.length;
    });
    return count;
  }, [columnHeaders, coursesByColumn, filteredCourseIds]);
  const coursesById = useMemo(
    () => new Map(allCourses.map((course) => [course.id, course])),
    [allCourses],
  );
  const directDependentsById = useMemo(() => {
    const dependents = new Map<string, Course[]>();
    allCourses.forEach((course) => {
      const seenPrereqs = new Set<string>();
      course.prerequisites.forEach((prereqRule) => {
        for (const prerequisiteId of extractPrerequisiteIds(prereqRule)) {
          if (seenPrereqs.has(prerequisiteId)) continue;
          seenPrereqs.add(prerequisiteId);
          const directCourses = dependents.get(prerequisiteId) || [];
          dependents.set(prerequisiteId, [...directCourses, course]);
        }
      });
    });
    return dependents;
  }, [allCourses]);
  const visibleCourses = useMemo(
    () =>
      allCourses
        .filter(
          (course) => !filteredCourseIds || filteredCourseIds.has(course.id),
        )
        .sort(
          (a, b) =>
            a.name.localeCompare(b.name, "ar") || a.id.localeCompare(b.id),
        ),
    [allCourses, filteredCourseIds],
  );

  return (
    <div
      dir="rtl"
      className="w-full space-y-2.5 p-3 pb-24 bg-[var(--bg-canvas)]"
    >
      <div
        className="grid grid-cols-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5"
        role="tablist"
        aria-label="طريقة عرض الخطة"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobileView === "semesters"}
          onClick={() => setMobileView("semesters")}
          className={cn(
            "flex min-h-9 items-center justify-center rounded text-xs font-medium transition-colors cursor-pointer",
            mobileView === "semesters"
              ? "bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-[var(--shadow-card)]"
              : "text-[var(--text-secondary)]",
          )}
        >
          حسب الفصول
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileView === "courses"}
          onClick={() => setMobileView("courses")}
          className={cn(
            "flex min-h-9 items-center justify-center rounded text-xs font-medium transition-colors cursor-pointer",
            mobileView === "courses"
              ? "bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-[var(--shadow-card)]"
              : "text-[var(--text-secondary)]",
          )}
        >
          كل المساقات
        </button>
      </div>

      {mobileView === "courses" && (
        <label htmlFor="mobile-plan-course-search" className="relative block">
          <Search
            size={15}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-subtle)]"
            aria-hidden="true"
          />
          <input
            id="mobile-plan-course-search"
            type="search"
            value={searchQuery}
            onChange={(event) => onSearchQueryChange(event.target.value)}
            placeholder="ابحث باسم المساق أو رقمه"
            aria-label="بحث في جميع المساقات"
            className="h-10 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] pr-9 pl-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
          />
        </label>
      )}

      <div className="flex items-center justify-between px-1 py-0.5 text-xs text-[var(--text-secondary)] tabular-nums">
        <span>
          {mobileView === "courses"
            ? `المساقات: ${visibleCourses.length}`
            : filteredCourseIds
              ? `نتائج البحث: ${totalMatchingCourses} مادة`
              : `إجمالي الفصول: ${columnHeaders.length}`}
        </span>
        {mobileView === "semesters" && (
          <button
            type="button"
            onClick={handleToggleExpandAll}
            className="font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
          >
            {allExpanded ? "طي جميع الفصول" : "فتح جميع الفصول"}
          </button>
        )}
      </div>

      {mobileView === "courses" && visibleCourses.length === 0 && (
        <div className="py-10 px-4 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-center space-y-1.5">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            لا توجد مساقات مطابقة
          </p>
          <p className="text-xs text-[var(--text-subtle)]">
            جرّب تغيير البحث أو الفلاتر المحددة
          </p>
        </div>
      )}

      {(mobileView === "courses" ? [null] : columnHeaders).map((header) => {
        if (mobileView === "courses") {
          return (
            <section
              key="course-directory"
              aria-label="جميع مساقات الخطة"
              className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]"
            >
              {visibleCourses.map((course) =>
                renderCourseRow(course, "course-directory"),
              )}
            </section>
          );
        }
        if (!header) return null;
        const rawCourses = coursesByColumn[header.column] || [];
        const courses = filteredCourseIds
          ? rawCourses.filter((c) => filteredCourseIds.has(c.id))
          : rawCourses;

        // If search or filter is active and this column has 0 matching courses, hide it
        if (filteredCourseIds && courses.length === 0) {
          return null;
        }

        const isOpen = !!openSections[header.column];
        const completedCount = courses.filter((c) =>
          completedCourses.has(c.id),
        ).length;
        const totalCreditsInCol = courses.reduce(
          (sum, c) => sum + (c.credits || 0),
          0,
        );

        return (
          <div
            key={header.column}
            className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] overflow-hidden shadow-[var(--shadow-card)]"
          >
            <button
              type="button"
              id={`semester-header-${header.column}`}
              aria-expanded={isOpen}
              aria-controls={`semester-panel-${header.column}`}
              onClick={() => toggleSection(header.column)}
              className="w-full px-3.5 py-3 flex items-center justify-between text-right bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer select-none"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[13.5px] font-semibold text-[var(--text-primary)] truncate">
                    {header.title.replace(" - ", " · ")}
                  </span>
                  {completedCount === courses.length && courses.length > 0 && (
                    <span className="text-[11px] font-medium text-[var(--status-completed)]">
                      مكتمل
                    </span>
                  )}
                </div>
                <span className="text-[12px] text-[var(--text-subtle)] tabular-nums block">
                  {totalCreditsInCol} س · {completedCount}/{courses.length}{" "}
                  منجزة
                </span>
              </div>
              <ChevronDown
                size={16}
                aria-hidden="true"
                className={cn(
                  "text-[var(--text-subtle)] shrink-0 transition-transform",
                  isOpen && "rotate-180",
                )}
              />
            </button>

            {isOpen && (
              <div
                id={`semester-panel-${header.column}`}
                role="region"
                aria-labelledby={`semester-header-${header.column}`}
                className="border-t border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]"
              >
                {courses.map((c) =>
                  renderCourseRow(c, `semester-${header.column}`),
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  function renderCourseRow(c: Course, keyPrefix: string): React.ReactNode {
    const isCompleted = completedCourses.has(c.id);
    const isPlanned = Boolean(plannedCourses[c.id]);
    const isAvailable = availableCoursesSet.has(c.id);
    const isLocked = !isCompleted && !isAvailable;
    const directPrerequisites = Array.from(
      new Set(
        c.prerequisites.flatMap((rule) => extractPrerequisiteIds(rule)),
      ),
    )
      .map((courseId) => coursesById.get(courseId))
      .filter((course): course is Course => Boolean(course));
    const directDependents = directDependentsById.get(c.id) || [];

    const barColor = isCompleted
      ? "bg-[var(--status-completed)]"
      : isLocked
        ? "bg-[var(--status-locked)]"
        : "bg-[var(--status-available)]";

    return (
      <article
        key={`${keyPrefix}-${c.id}`}
        data-course-id={c.id}
        className={cn(
          "relative flex items-center justify-between p-3.5 bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] transition-colors duration-150",
          isLocked && "opacity-[0.75]",
        )}
      >
        <div
          aria-hidden="true"
          className={cn("absolute right-0 top-0 bottom-0 w-[3px]", barColor)}
        />

        <div className="flex-1 pr-2.5 pl-3 space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={cn(
                "text-[13.5px] font-semibold leading-snug",
                isLocked
                  ? "text-[var(--text-secondary)]"
                  : "text-[var(--text-primary)]",
              )}
            >
              {c.name}
            </span>
            {isPlanned && !isCompleted && (
              <span className="text-[10.5px] font-medium text-[var(--status-available)]">
                مخطط
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[11.5px] text-[var(--text-subtle)] tabular-nums">
            <bdi>{c.id}</bdi>
            <span aria-hidden="true">·</span>
            <span className="text-[var(--text-secondary)]">{c.credits} س</span>
            {c.category && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-[130px]">{c.category}</span>
              </>
            )}
          </div>
          <div className="mt-2 grid gap-1.5">
            <details className="group text-[11px]">
              <summary className="min-h-8 flex cursor-pointer list-none items-center justify-between gap-1 rounded-md bg-[var(--bg-subtle)] px-2.5 font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                المتطلبات المباشرة ({directPrerequisites.length})
                <ChevronDown
                  size={13}
                  aria-hidden="true"
                  className="shrink-0 transition-transform group-open:rotate-180"
                />
              </summary>
              <div className="grid gap-1 px-2 pt-1.5">
                {directPrerequisites.length > 0 ? (
                  directPrerequisites.map((related) =>
                    renderRelatedCourse(related),
                  )
                ) : (
                  <span className="text-[var(--text-subtle)]">
                    لا يوجد متطلب سابق
                  </span>
                )}
              </div>
            </details>
            <details className="group text-[11px]">
              <summary className="min-h-8 flex cursor-pointer list-none items-center justify-between gap-1 rounded-md bg-[var(--bg-subtle)] px-2.5 font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                تفتح مباشرة ({directDependents.length})
                <ChevronDown
                  size={13}
                  aria-hidden="true"
                  className="shrink-0 transition-transform group-open:rotate-180"
                />
              </summary>
              <div className="grid gap-1 px-2 pt-1.5">
                {directDependents.length > 0 ? (
                  directDependents.map((related) =>
                    renderRelatedCourse(related),
                  )
                ) : (
                  <span className="text-[var(--text-subtle)]">
                    لا تفتح مساقات مباشرة
                  </span>
                )}
              </div>
            </details>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-center gap-1">
          <button
            type="button"
            onClick={() => onSelectCourse(c)}
            onTouchStart={() => handleTouchStart(c)}
            onTouchEnd={handleTouchEndOrCancel}
            onTouchMove={handleTouchEndOrCancel}
            onTouchCancel={handleTouchEndOrCancel}
            aria-label={`عرض تفاصيل مادة ${c.name}`}
            className="min-h-9 text-[11px] font-semibold text-[var(--accent-primary)] cursor-pointer"
          >
            التفاصيل
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            {onPlanCourse && !isCompleted && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerHaptic("selection");
                  onPlanCourse(c.id);
                }}
                title={isPlanned ? "إلغاء تخطيط المادة" : "تخطيط المادة"}
                aria-label={
                  isPlanned ? `إلغاء تخطيط ${c.name}` : `تخطيط ${c.name}`
                }
                className={cn(
                  "w-11 h-11 min-w-[44px] min-h-[44px] rounded-md border text-xs flex items-center justify-center transition-colors cursor-pointer",
                  isPlanned
                    ? "bg-[var(--bg-subtle)] text-[var(--status-available)] border-[var(--status-available)]"
                    : "bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                )}
              >
                <Calendar size={15} />
              </button>
            )}

            <button
              type="button"
              disabled={isLocked}
              onClick={(e) => {
                e.stopPropagation();
                if (!isLocked) {
                  triggerHaptic("selection");
                  onToggleComplete(c.id);
                }
              }}
              aria-label={
                isCompleted ? `إلغاء إنجاز ${c.name}` : `تحديد ${c.name} كمنجزة`
              }
              className={cn(
                "w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 rounded-md border flex items-center justify-center transition-colors cursor-pointer",
                isCompleted
                  ? "bg-[var(--status-completed)] text-[var(--accent-contrast)] border-[var(--status-completed)]"
                  : isLocked
                    ? "bg-[var(--bg-subtle)] border-[var(--border-subtle)] opacity-40 cursor-not-allowed"
                    : "bg-[var(--bg-surface)] border-[var(--border-strong)] hover:border-[var(--status-completed)]",
              )}
            >
              {isCompleted && <Check size={17} strokeWidth={2.5} />}
            </button>
          </div>
        </div>
      </article>
    );
  }

  function renderRelatedCourse(course: Course): React.ReactNode {
    return (
      <button
        key={course.id}
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onSelectCourse(course);
        }}
        className="min-h-9 rounded-md px-1 text-right text-[var(--text)] hover:bg-[var(--sunken)] hover:text-[var(--accent)]"
      >
        {course.name}
        <bdi className="mr-1 font-mono text-[var(--text-2)]">{course.id}</bdi>
      </button>
    );
  }
};
