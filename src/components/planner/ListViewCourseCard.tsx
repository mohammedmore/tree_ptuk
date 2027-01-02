import React from "react";
import { Pin, CalendarDays, Check } from "lucide-react";
import { cn } from "../../utils";
import {
  courseCommonNames,
  SEMESTERS,
  type ElectiveSlotDef,
} from "../../constants";
import type { Course } from "../../data";
import {
  extractPrerequisiteIds,
  isPrerequisiteSatisfied,
  type CriticalPathAnalysis,
} from "../../core/courseProgress";

export interface CoursePath {
  ancestors: Set<string>;
  descendants: Set<string>;
  allPathNodeIds: Set<string>;
}

interface ListViewCourseCardProps {
  course: Course;
  slotLabel?: string;
  slotId?: string;
  electiveDefs: Record<string, ElectiveSlotDef>;
  courses: Course[];
  completedCourses: ReadonlySet<string>;
  plannedCourses: Record<string, string>;
  availableCourseIds: ReadonlySet<string>;
  criticalPathInfo: CriticalPathAnalysis;
  pinnedCourseId: string | null;
  setPinnedCourseId: React.Dispatch<React.SetStateAction<string | null>>;
  pinnedPath: CoursePath | null;
  hoveredCourseId?: string | null;
  setHoveredCourseId?: React.Dispatch<React.SetStateAction<string | null>>;
  hoveredPath?: CoursePath | null;
  selectedElectives: Record<string, string>;
  setSelectedElectives: React.Dispatch<
    React.SetStateAction<Record<string, string>>
  >;
  toggleCourseCompletion: (courseId: string) => void;
  onOpenDetails: (courseId: string) => void;
  setPlanningCourseId: React.Dispatch<React.SetStateAction<string | null>>;
  setIsPlannerOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export const ListViewCourseCard: React.FC<ListViewCourseCardProps> = ({
  course,
  slotLabel,
  slotId,
  electiveDefs,
  courses,
  completedCourses,
  plannedCourses,
  availableCourseIds,
  criticalPathInfo,
  pinnedCourseId,
  setPinnedCourseId,
  pinnedPath,
  hoveredCourseId,
  setHoveredCourseId,
  hoveredPath,
  selectedElectives,
  setSelectedElectives,
  toggleCourseCompletion,
  onOpenDetails,
  setPlanningCourseId,
  setIsPlannerOpen,
}) => {
  const isComp = completedCourses.has(course.id);
  const isPlanned = Boolean(plannedCourses[course.id]);
  const isAvail = availableCourseIds.has(course.id);
  const isLocked = !isComp && !isAvail;
  const isCritical =
    !isComp &&
    Boolean(
      criticalPathInfo.criticalCourseIds?.has(course.id) ||
      criticalPathInfo.courseIds?.has(course.id),
    );

  const plannedSem = plannedCourses[course.id];
  const plannedSemIdx = plannedSem ? SEMESTERS.indexOf(plannedSem) : -1;
  const hasPlannedConflict =
    Boolean(plannedSem) &&
    course.prerequisites.some((prereqRule) => {
      if (isPrerequisiteSatisfied(prereqRule, completedCourses)) return false;
      const alternatives = extractPrerequisiteIds(prereqRule);
      if (alternatives.length === 0) return false;
      return !alternatives.some((altId) => {
        if (completedCourses.has(altId)) return true;
        const pSem = plannedCourses[altId];
        if (!pSem) return false;
        return SEMESTERS.indexOf(pSem) < plannedSemIdx;
      });
    });

  const isPinned = pinnedCourseId === course.id;
  const isPinnedPathNode = pinnedPath?.allPathNodeIds.has(course.id) || false;
  const isHoveredPathNode = hoveredPath?.allPathNodeIds.has(course.id) || false;
  const isHovered = hoveredCourseId === course.id;

  const statusBar = isComp
    ? "bg-[var(--status-completed)]"
    : isLocked
      ? "bg-[var(--status-locked)]"
      : "bg-[var(--status-available)]";

  let cardBorder =
    "border-[var(--border-subtle)] hover:border-[var(--border-strong)]";
  let cardOpacity = isLocked ? 0.75 : 1;

  const activePath = pinnedCourseId ? pinnedPath : hoveredPath;
  if (activePath) {
    const isActivePathNode = activePath.allPathNodeIds.has(course.id);
    if (isPinned || (!pinnedCourseId && isHovered)) {
      cardBorder =
        "border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)] z-[2]";
      cardOpacity = 1;
    } else if (activePath.ancestors.has(course.id)) {
      cardBorder = "border-blue-500 ring-1 ring-blue-500/50";
      cardOpacity = 1;
    } else if (activePath.descendants.has(course.id)) {
      cardBorder = "border-emerald-500 ring-1 ring-emerald-500/50";
      cardOpacity = 1;
    } else if (isActivePathNode) {
      cardBorder = "border-[var(--status-critical)]";
      cardOpacity = 1;
    } else {
      cardOpacity = 0.35;
    }
  }

  const slotDef = slotId ? electiveDefs[slotId] : undefined;

  return (
    <div
      data-course-id={course.id}
      role="button"
      tabIndex={0}
      onMouseEnter={() => setHoveredCourseId?.(course.id)}
      onMouseLeave={() =>
        setHoveredCourseId?.((current) =>
          current === course.id ? null : current,
        )
      }
      onFocus={() => setHoveredCourseId?.(course.id)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setHoveredCourseId?.((current) =>
            current === course.id ? null : current,
          );
        }
      }}
      onClick={() => onOpenDetails(course.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpenDetails(course.id);
        }
      }}
      aria-label={`تفاصيل مساق ${course.name}`}
      className={cn(
        "course-list-card cv-auto group relative overflow-hidden bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] pt-2.5 pr-3.5 pb-2.5 pl-3 rounded-lg border shadow-[var(--shadow-card)] transition-colors duration-150 flex flex-col gap-2 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]",
        cardBorder,
      )}
      style={{ opacity: cardOpacity }}
    >
      <div
        aria-hidden="true"
        className={cn("absolute right-0 top-0 bottom-0 w-[3px]", statusBar)}
      />

      {slotId && slotDef && (
        <div className="flex flex-col gap-1">
          {slotLabel && (
            <span className="text-[10.5px] font-medium text-[var(--text-subtle)]">
              {slotLabel}
            </span>
          )}
          <select
            value={selectedElectives[slotId] || course.id || ""}
            aria-label={`اختيار مادة ${slotDef.label}`}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            onChange={(e) =>
              setSelectedElectives((prev) => ({
                ...prev,
                [slotId]: e.target.value,
              }))
            }
            className="h-7 px-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--text-primary)] cursor-pointer outline-none focus:border-[var(--border-strong)]"
          >
            {courses
              .filter(
                (c: Course) =>
                  c.category === slotDef.category &&
                  (!slotDef.electiveGroup ||
                    c.electiveGroup === slotDef.electiveGroup),
              )
              .map((opt: Course) => (
                <option
                  key={opt.id}
                  value={opt.id}
                  className="text-[var(--text-primary)] bg-[var(--bg-surface)]"
                >
                  {opt.name}
                </option>
              ))}
          </select>
        </div>
      )}

      <div className="flex items-start justify-between gap-2">
        <h4
          title={course.name}
          className={cn(
            "text-[13.5px] font-semibold leading-snug line-clamp-2 m-0",
            isLocked
              ? "text-[var(--text-secondary)]"
              : "text-[var(--text-primary)]",
          )}
        >
          {course.name}
        </h4>
        {isCritical && (
          <span
            className="shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded bg-[var(--warn-soft)] text-[var(--warn)]"
            title="مساق في المسار الحرج المؤدي للتخرج"
          >
            حرج
          </span>
        )}
      </div>

      {hasPlannedConflict && (
        <div className="text-[11px] font-medium text-[var(--danger)] bg-[var(--danger-soft)] px-2 py-1 rounded-md">
          تنبيه: يجب جدولة المتطلبات السابقة في فصول تسبق هذا الفصل.
        </div>
      )}

      <div className="flex items-center justify-between gap-2 min-h-[22px]">
        <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-subtle)] tabular-nums min-w-0">
          <bdi className="truncate">{course.id}</bdi>
          <span aria-hidden="true">·</span>
          <span className="shrink-0 text-[var(--text-secondary)]">
            {course.credits} س
          </span>
          {courseCommonNames[course.id] && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate">{courseCommonNames[course.id]}</span>
            </>
          )}
          {isPlanned && !isComp && (
            <>
              <span aria-hidden="true">·</span>
              <span className="shrink-0 font-medium text-[var(--status-available)]">
                مخطط
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPinnedCourseId(isPinned ? null : course.id);
            }}
            aria-label={
              isPinned
                ? `إلغاء تثبيت ${course.name}`
                : `تثبيت مسار ${course.name}`
            }
            aria-pressed={isPinned}
            title="تثبيت المسار"
            className={cn(
              "w-6 h-6 rounded-md flex items-center justify-center cursor-pointer transition-colors",
              isPinned
                ? "text-[var(--accent-primary)] bg-[var(--accent-soft)]"
                : (pinnedCourseId ? isPinnedPathNode : isHoveredPathNode)
                  ? "text-[var(--warn)] bg-[var(--warn-soft)]"
                  : "text-[var(--text-subtle)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]",
            )}
          >
            <Pin size={12} className={cn(isPinned && "fill-current")} />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPlanningCourseId(course.id);
              setIsPlannerOpen(true);
            }}
            aria-label={`تخطيط ${course.name}`}
            title="تخطيط في فصل دراسي"
            className={cn(
              "w-6 h-6 rounded-md flex items-center justify-center cursor-pointer transition-colors",
              isPlanned
                ? "text-[var(--status-available)] bg-[var(--bg-subtle)]"
                : "text-[var(--text-subtle)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]",
            )}
          >
            <CalendarDays size={12} />
          </button>

          <button
            type="button"
            disabled={isLocked}
            onClick={(e) => {
              e.stopPropagation();
              toggleCourseCompletion(course.id);
            }}
            aria-label={
              isComp
                ? `إلغاء إنجاز ${course.name}`
                : `تحديد ${course.name} كمنجزة`
            }
            title={isComp ? "إلغاء الإنجاز" : "تحديد كمنجزة"}
            className={cn(
              "w-6 h-6 rounded-md flex items-center justify-center cursor-pointer transition-colors",
              isComp
                ? "text-[var(--status-completed)] hover:bg-[var(--bg-hover)]"
                : isLocked
                  ? "opacity-35 cursor-not-allowed text-[var(--text-subtle)]"
                  : "border border-[var(--border-strong)] text-transparent hover:text-[var(--status-completed)] hover:border-[var(--status-completed)]",
            )}
          >
            <Check size={13} strokeWidth={2.5} />
          </button>
        </div>
      </div>
    </div>
  );
};
