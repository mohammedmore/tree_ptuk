import React from "react";
import {
  Pin,
  Trash2,
  CalendarDays,
  Lock,
  CircleCheckBig,
  Info,
  Check,
  Circle,
  X as XIcon,
  Flame,
} from "lucide-react";
import { cn } from "../../utils";
import { courseCommonNames, SEMESTERS } from "../../constants";
import type { Course } from "../../data";
import type { CriticalPathAnalysis } from "../../core/courseProgress";

export interface CoursePath {
  ancestors: Set<string>;
  descendants: Set<string>;
  allPathNodeIds: Set<string>;
}

interface ListViewCourseCardProps {
  course: Course;
  slotLabel?: string;
  slotId?: string;
  electiveDefs: Record<
    string,
    { id: string; category: string; label: string; defaultCourseId: string }
  >;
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
  const isCritical =
    !isComp &&
    Boolean(
      criticalPathInfo.criticalCourseIds?.has(course.id) ||
      criticalPathInfo.courseIds?.has(course.id),
    );
  const prerequisitesCompleted = course.prerequisites.every((prereq) =>
    completedCourses.has(prereq),
  );

  const plannedSem = plannedCourses[course.id];
  const hasPlannedConflict =
    Boolean(plannedSem) &&
    course.prerequisites.some((pId) => {
      if (completedCourses.has(pId)) return false;
      const pSem = plannedCourses[pId];
      if (!pSem || !plannedSem) return true;
      return SEMESTERS.indexOf(pSem) >= SEMESTERS.indexOf(plannedSem);
    });

  const isPinned = pinnedCourseId === course.id;
  const isPinnedPathNode = pinnedPath?.allPathNodeIds.has(course.id) || false;
  const isHoveredPathNode = hoveredPath?.allPathNodeIds.has(course.id) || false;
  const isHovered = hoveredCourseId === course.id;

  let statusBadgeColor =
    "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700";
  let statusText = "مغلقة";
  let statusIcon = (
    <XIcon size={11} className="text-slate-600 dark:text-slate-300" />
  );
  let cardBorder = "border-[var(--line-control)] hover:border-[var(--text-2)]";
  let cardOpacity = 1;

  if (isComp) {
    statusBadgeColor =
      "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/40";
    statusText = "منجز";
    statusIcon = (
      <Check
        size={11}
        strokeWidth={2.8}
        className="text-emerald-700 dark:text-emerald-300"
      />
    );
    cardBorder =
      "border-emerald-300 bg-emerald-50/20 dark:bg-slate-900 dark:border-emerald-900/60";
  } else if (isPlanned) {
    statusBadgeColor = hasPlannedConflict
      ? "bg-red-50 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900/40"
      : "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/40 dark:text-sky-200 dark:border-sky-800/60";
    statusText = hasPlannedConflict
      ? "خطأ في الترتيب"
      : `مخطط (${plannedCourses[course.id]})`;
    statusIcon = (
      <Circle
        size={9}
        strokeWidth={2.5}
        className="fill-current text-sky-700 dark:text-sky-300"
      />
    );
    cardBorder =
      "border-sky-300 bg-sky-50/20 dark:bg-slate-900 dark:border-sky-900/60";
  } else if (isAvail) {
    statusBadgeColor =
      "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800/60";
    statusText = "متاح للتسجيل";
    statusIcon = (
      <Circle
        size={8}
        className="fill-current text-emerald-700 dark:text-emerald-300"
      />
    );
    cardBorder =
      "border-slate-300 bg-[var(--surface)] dark:border-slate-700 hover:border-slate-500";
  } else if (!prerequisitesCompleted) {
    statusText = "المتطلبات غير مكتملة";
    statusIcon = (
      <Lock size={10} className="text-slate-600 dark:text-slate-300" />
    );
  }

  const activePath = pinnedCourseId ? pinnedPath : hoveredPath;
  if (activePath) {
    const isActivePathNode = activePath.allPathNodeIds.has(course.id);
    if (isPinned || (!pinnedCourseId && isHovered)) {
      cardBorder =
        "border-amber-500 bg-amber-50/25 ring-2 ring-amber-500 z-[2]";
    } else if (activePath.ancestors.has(course.id)) {
      cardBorder = "border-blue-500 bg-blue-50/15 ring-1 ring-blue-400";
    } else if (activePath.descendants.has(course.id)) {
      cardBorder =
        "border-emerald-500 bg-emerald-50/15 ring-1 ring-emerald-400";
    } else if (isActivePathNode) {
      cardBorder = "border-amber-300 bg-amber-50/10 ring-1 ring-amber-200";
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
        "course-list-card cv-auto bg-[var(--surface)] text-[var(--text)] p-3 rounded-xl border transition-all duration-200 flex flex-col gap-2 relative group cursor-pointer",
        cardBorder,
      )}
      style={{ opacity: cardOpacity }}
    >
      <div className="flex justify-between items-center text-[10.5px] font-bold">
        {slotLabel ? (
          <span className="text-[var(--accent)] bg-[var(--accent-soft)] px-1.5 py-0.5 rounded border border-[var(--accent)]/30 font-black uppercase">
            {slotLabel}
          </span>
        ) : (
          <span className="text-[var(--accent)] font-mono">{course.id}</span>
        )}
        <span className="text-[var(--text-2)] bg-[var(--sunken)] px-1.5 py-0.5 rounded border border-[var(--line-control)] shrink-0">
          {course.credits} س
        </span>
      </div>

      {slotId && slotDef && (
        <div className="flex flex-col gap-1 bg-[var(--sunken)] border border-[var(--line-control)] p-2 rounded-lg">
          <select
            value={selectedElectives[slotId] || course.id || ""}
            aria-label={`اختيار مادة ${slotDef.label}`}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) =>
              setSelectedElectives((prev) => ({
                ...prev,
                [slotId]: e.target.value,
              }))
            }
            className="bg-transparent text-[11px] font-black text-[var(--text)] cursor-pointer outline-none"
          >
            {courses
              .filter((c: Course) => c.category === slotDef.category)
              .map((opt: Course) => (
                <option
                  key={opt.id}
                  value={opt.id}
                  className="text-[var(--text)] bg-[var(--surface)]"
                >
                  {opt.name}
                </option>
              ))}
          </select>
        </div>
      )}

      <h4 className="text-[12.5px] font-extrabold text-[var(--text)] leading-snug flex flex-wrap items-center gap-1 m-0">
        <span>{course.name}</span>
        {courseCommonNames[course.id] && (
          <span className="text-[9.5px] font-black text-blue-700 bg-blue-50 dark:bg-blue-900/30 dark:text-blue-300 px-1.5 py-0.5 rounded border border-blue-200 dark:border-blue-800 shrink-0">
            {courseCommonNames[course.id]}
          </span>
        )}
        {isCritical && (
          <span
            className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9.5px] font-black rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/25 shrink-0"
            title="مسار حرج: تأخير هذه المادة يؤخر سلسلة مواد متتالية حتى مشروع التخرج"
          >
            <Flame size={10} className="fill-current shrink-0" />
            <span>عنق زجاجة</span>
          </span>
        )}
      </h4>

      {hasPlannedConflict && (
        <div className="text-[10px] font-bold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 p-1.5 rounded-lg border border-red-200 dark:border-red-900/40">
          تنبيه: يجب جدولة المتطلبات السابقة في فصول تسبق هذا الفصل.
        </div>
      )}

      <div className="flex justify-between items-center pt-2 border-t border-[var(--line)] mt-1 gap-1.5">
        <span
          className={cn(
            "text-[10px] font-bold px-2 py-0.5 rounded border flex items-center gap-1 min-w-0",
            statusBadgeColor,
          )}
        >
          {statusIcon}
          <span className="truncate">{statusText}</span>
        </span>

        <div className="flex gap-1 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetails(course.id);
            }}
            aria-label={`عرض تفاصيل ${course.name}`}
            className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-1.5 sm:p-1 rounded border transition-colors bg-[var(--sunken)] text-[var(--text-2)] border-[var(--line-control)] hover:text-[var(--accent)] cursor-pointer"
            title="عرض التفاصيل"
          >
            <Info size={11} />
          </button>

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
            className={cn(
              "min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-1.5 sm:p-1 rounded border transition-colors cursor-pointer",
              isPinned
                ? "bg-amber-600 text-white border-amber-700"
                : pinnedCourseId
                  ? isPinnedPathNode
                    ? "bg-amber-50 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800"
                    : "bg-[var(--sunken)] text-[var(--text-2)] border-[var(--line-control)] hover:text-[var(--text)]"
                  : isHoveredPathNode
                    ? "bg-amber-50 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800"
                    : "bg-[var(--sunken)] text-[var(--text-2)] border-[var(--line-control)] hover:text-[var(--text)]",
            )}
            title="تثبيت المسار"
          >
            <Pin
              size={11}
              className={cn("transform rotate-25", isPinned && "rotate-0")}
            />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleCourseCompletion(course.id);
            }}
            aria-label={
              isComp
                ? `إلغاء إنجاز ${course.name}`
                : `تحديد ${course.name} كمنجزة`
            }
            className={cn(
              "min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-1.5 sm:p-1 rounded border transition-colors cursor-pointer",
              isComp
                ? "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300 border-red-200 dark:border-red-900"
                : isAvail
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                  : "opacity-40 cursor-not-allowed bg-[var(--sunken)] text-[var(--text-2)] border-[var(--line)]",
            )}
            disabled={!isComp && !isAvail}
          >
            {isComp ? <Trash2 size={11} /> : <CircleCheckBig size={11} />}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPlanningCourseId(course.id);
              setIsPlannerOpen(true);
            }}
            aria-label={`تخطيط ${course.name}`}
            className={cn(
              "min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-1.5 sm:p-1 rounded border transition-colors cursor-pointer",
              isPlanned
                ? "bg-orange-50 text-orange-800 dark:bg-orange-900/30 dark:text-orange-200 border-orange-200 dark:border-orange-800"
                : "bg-[var(--sunken)] text-[var(--text-2)] border-[var(--line-control)] hover:text-[var(--text)]",
            )}
          >
            <CalendarDays size={11} />
          </button>
        </div>
      </div>
    </div>
  );
};
