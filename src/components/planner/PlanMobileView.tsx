import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  ChevronDown,
  ChevronUp,
  Check,
  Lock,
  Calendar,
  Layers,
  Circle,
  Search,
  CalendarDays,
  ListFilter,
} from "lucide-react";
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
      course.prerequisites.forEach((prerequisiteId) => {
        const directCourses = dependents.get(prerequisiteId) || [];
        dependents.set(prerequisiteId, [...directCourses, course]);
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
    <div dir="rtl" className="w-full space-y-3 p-3.5 pb-24">
      <div
        className="grid grid-cols-2 rounded-xl border border-[var(--line-control)] bg-[var(--sunken)] p-1"
        role="tablist"
        aria-label="طريقة عرض الخطة"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobileView === "semesters"}
          onClick={() => setMobileView("semesters")}
          className={cn(
            "flex min-h-10 items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer",
            mobileView === "semesters"
              ? "bg-[var(--surface)] text-[var(--text)] shadow-sm"
              : "text-[var(--text-2)]",
          )}
        >
          <CalendarDays size={14} />
          حسب الفصول
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileView === "courses"}
          onClick={() => setMobileView("courses")}
          className={cn(
            "flex min-h-10 items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer",
            mobileView === "courses"
              ? "bg-[var(--surface)] text-[var(--text)] shadow-sm"
              : "text-[var(--text-2)]",
          )}
        >
          <ListFilter size={14} />
          كل المساقات
        </button>
      </div>

      {mobileView === "courses" && (
        <label className="relative block">
          <Search
            size={15}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-2)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => onSearchQueryChange(event.target.value)}
            placeholder="ابحث باسم المساق أو رقمه"
            aria-label="بحث في جميع المساقات"
            className="h-11 w-full rounded-xl border border-[var(--line-control)] bg-[var(--surface)] pr-9 pl-3 text-sm text-[var(--text)] placeholder:text-[var(--text-2)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
        </label>
      )}

      <div className="flex items-center justify-between px-1 py-0.5 text-xs text-[var(--text-2)]">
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
            className="flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline cursor-pointer"
          >
            <Layers size={13} />
            <span>{allExpanded ? "طي جميع الفصول" : "فتح جميع الفصول"}</span>
          </button>
        )}
      </div>

      {mobileView === "courses" && visibleCourses.length === 0 && (
        <div className="py-12 px-4 rounded-[var(--r-surface)] bg-[var(--surface)] border border-[var(--line)] text-center space-y-2">
          <p className="text-sm font-semibold text-[var(--text)]">
            لا توجد مساقات مطابقة
          </p>
          <p className="text-xs text-[var(--text-2)]">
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
              className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] divide-y divide-[var(--line)]"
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
            className="border border-[var(--line)] rounded-[var(--r-surface)] bg-[var(--surface)] overflow-hidden shadow-2xs"
          >
            {/* Header Accordion Button */}
            <button
              type="button"
              id={`semester-header-${header.column}`}
              aria-expanded={isOpen}
              aria-controls={`semester-panel-${header.column}`}
              onClick={() => toggleSection(header.column)}
              className="w-full p-3.5 flex items-center justify-between text-right bg-[var(--surface)] hover:bg-[var(--sunken)] transition-colors cursor-pointer select-none"
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-[14px] font-bold text-[var(--text)] block">
                    {header.title}
                  </span>
                  {completedCount === courses.length && courses.length > 0 && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold">
                      مكتمل
                    </span>
                  )}
                </div>
                <span className="text-[12px] text-[var(--text-2)] tabular-nums block">
                  {totalCreditsInCol} ساعات • {completedCount}/{courses.length}{" "}
                  مواد منجزة
                </span>
              </div>
              <div className="text-[var(--text-2)] p-1">
                {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </div>
            </button>

            {/* Courses List */}
            {isOpen && (
              <div
                id={`semester-panel-${header.column}`}
                role="region"
                aria-labelledby={`semester-header-${header.column}`}
                className="border-t border-[var(--line)] divide-y divide-[var(--line)]"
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
    const directPrerequisites = c.prerequisites
      .map((courseId) => coursesById.get(courseId))
      .filter((course): course is Course => Boolean(course));
    const directDependents = directDependentsById.get(c.id) || [];

    let barColor = "bg-[var(--line-control)]";
    if (isCompleted) {
      barColor = "bg-emerald-500";
    } else if (isPlanned) {
      barColor = "bg-[var(--accent)]";
    } else if (isLocked) {
      barColor = "bg-transparent";
    }

    return (
      <article
        key={`${keyPrefix}-${c.id}`}
        data-course-id={c.id}
        className={cn(
          "relative flex items-center justify-between p-3.5 transition-colors duration-150",
          isCompleted
            ? "bg-emerald-500/5"
            : isPlanned
              ? "bg-[var(--accent-soft)]"
              : "bg-[var(--surface)] hover:bg-[var(--sunken)]",
        )}
      >
        {/* Leading edge strip */}
        <div
          className={cn("absolute right-0 top-0 bottom-0 w-[3.5px]", barColor)}
        />

        <div className="flex-1 pr-2.5 pl-3 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={cn(
                "text-[14px] font-semibold leading-snug",
                isLocked ? "text-[var(--text-2)]" : "text-[var(--text)]",
              )}
            >
              {c.name}
            </span>
            {isCompleted ? (
              <span className="text-[10px] px-1.5 py-0.5 rounded-md font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 flex items-center gap-0.5">
                <Check size={9} strokeWidth={3} />
                منجزة
              </span>
            ) : isPlanned ? (
              <span className="text-[10px] px-1.5 py-0.5 rounded-md font-bold bg-sky-500/15 text-sky-800 dark:text-sky-200 border border-sky-500/25 flex items-center gap-0.5">
                <Circle
                  size={8}
                  strokeWidth={2.5}
                  className="fill-current text-sky-700 dark:text-sky-300"
                />
                مخططة
              </span>
            ) : (
              <span className="text-[10px] px-1.5 py-0.5 rounded-md font-medium text-[var(--text-2)] bg-[var(--sunken)] border border-[var(--line-control)] flex items-center gap-0.5">
                <Circle size={7} strokeWidth={2.5} />
                متبقية
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-[12px] text-[var(--text-2)] tabular-nums">
            {isLocked && (
              <Lock size={12} className="shrink-0 text-[var(--text-2)]" />
            )}
            <bdi className="font-mono">{c.id}</bdi>
            <span>•</span>
            <span>{c.credits} ساعات</span>
            {c.category && (
              <>
                <span>•</span>
                <span className="truncate max-w-[120px]">{c.category}</span>
              </>
            )}
          </div>
          <div className="mt-2 grid gap-1.5">
            <details className="group text-[10.5px]">
              <summary className="min-h-8 flex cursor-pointer list-none items-center justify-between gap-1 rounded-lg bg-blue-500/10 px-2 font-semibold text-blue-700 dark:text-blue-300">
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
                  <span>لا يوجد متطلب سابق</span>
                )}
              </div>
            </details>
            <details className="group text-[10.5px]">
              <summary className="min-h-8 flex cursor-pointer list-none items-center justify-between gap-1 rounded-lg bg-emerald-500/10 px-2 font-semibold text-emerald-700 dark:text-emerald-300">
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
                  <span>لا تفتح مساقات مباشرة</span>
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
            className="min-h-10 text-[10px] font-semibold text-[var(--accent)]"
          >
            التفاصيل
          </button>
          {/* Trailing Controls: Quick Plan & Checkbox (44x44px touch targets) */}
          <div className="flex items-center gap-2 shrink-0">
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
                  "w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl border text-xs flex items-center justify-center transition-colors cursor-pointer active:scale-90",
                  isPlanned
                    ? "bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)]"
                    : "bg-[var(--surface)] border-[var(--line-control)] text-[var(--text-2)] hover:text-[var(--text)]",
                )}
              >
                <Calendar size={16} />
              </button>
            )}

            {/* Completion Checkbox */}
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
                "w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 rounded-xl flex items-center justify-center transition-all cursor-pointer active:scale-90",
                isCompleted
                  ? "bg-emerald-600 text-white border border-emerald-600 shadow-2xs"
                  : isLocked
                    ? "bg-[var(--sunken)] border border-[var(--line)] opacity-40 cursor-not-allowed"
                    : "bg-[var(--surface)] border border-[var(--line-control)] hover:border-[var(--accent)]",
              )}
            >
              {isCompleted && <Check size={18} strokeWidth={2.5} />}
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
