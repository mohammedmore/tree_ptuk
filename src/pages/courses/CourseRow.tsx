import React from "react";
import {
  ChevronDown,
  ChevronUp,
  Check,
  Lock,
  Bell,
  Layers,
  Snowflake,
  Sun,
  GraduationCap,
} from "lucide-react";
import type { Course, ScheduleEntry } from "../../data";
import {
  extractPrerequisiteIds,
  formatPrerequisiteRule,
  isCourseAvailable as defaultIsCourseAvailable,
  isPrerequisiteSatisfied,
} from "../../core/courseProgress";
import type { TrackedSeat } from "../../core/seatTracker";
import type {
  CatalogCourse,
  CatalogSection,
} from "../../services/scheduleSolver";
import { cn } from "../../utils";
import { CourseExpandedDrawer } from "./CourseExpandedDrawer";
import { CourseStatusCell, CourseActionsCell } from "./CourseStatusAndActions";

interface CourseRowProps {
  course: Course;
  courses: readonly Course[];
  coursesById: Map<string, Course>;
  completedCourses: ReadonlySet<string>;
  plannedCourses: Record<string, string>;
  courseGrades?: Record<string, number>;
  fulfilledCategoryCourseIds: ReadonlySet<string>;
  availableCoursesSet: ReadonlySet<string>;
  currentDegreeCredits: number;
  expandedCourseId: string | null;
  onToggleExpand: (courseId: string) => void;
  statusFilter: string;
  trackedList: TrackedSeat[];
  trackedMap: Record<string, boolean>;
  catalogMap: Record<string, CatalogCourse>;
  unlockedCourses: Course[];
  activeSemesterSchedule: Record<string, ScheduleEntry>;
  activePlanningSem: string;
  onToggleComplete: (courseId: string) => void;
  onToggleEquivalent?: (courseId: string) => void;
  onShowPeek: (c: Course, targetEl: HTMLElement) => void;
  onHidePeek: () => void;
  onOpenGpaModal: (c: Course) => void;
  onOpenTrackingModal: (c: Course) => void;
  onTogglePlanWithNotice: (c: Course) => void;
  onOpenDoctorSchedule: (docName: string) => void;
  onSwapSection: (
    courseId: string,
    courseName: string,
    sec: CatalogSection,
  ) => void;
  onToggleSpecificSection: (c: Course, sec: CatalogSection) => void;
  isSpecificSectionTracked: (
    courseCode: string,
    sec: string | number,
  ) => boolean;
}

export const CourseRow: React.FC<CourseRowProps> = ({
  course: c,
  courses,
  coursesById,
  completedCourses,
  plannedCourses,
  courseGrades,
  fulfilledCategoryCourseIds,
  availableCoursesSet,
  currentDegreeCredits,
  expandedCourseId,
  onToggleExpand,
  statusFilter,
  trackedList,
  trackedMap,
  catalogMap,
  unlockedCourses,
  activeSemesterSchedule,
  activePlanningSem,
  onToggleComplete,
  onToggleEquivalent,
  onShowPeek,
  onHidePeek,
  onOpenGpaModal,
  onOpenTrackingModal,
  onTogglePlanWithNotice,
  onOpenDoctorSchedule,
  onSwapSection,
  onToggleSpecificSection,
  isSpecificSectionTracked,
}) => {
  const isCompleted = completedCourses.has(c.id);
  const isPlanned = Boolean(plannedCourses[c.id]);
  const isEquivalent = isCompleted && courseGrades?.[c.id] === -1;
  const prereqsAndCreditsMet = defaultIsCourseAvailable(
    c,
    completedCourses,
    courses,
  );
  const isCategoryFulfilled =
    !isCompleted && fulfilledCategoryCourseIds.has(c.id);
  const isLocked = !isCompleted && !prereqsAndCreditsMet;
  const isExpanded = expandedCourseId === c.id;

  const missingPrereqs = (c.prerequisites || []).filter(
    (p) => !isPrerequisiteSatisfied(p, completedCourses),
  );
  const missingMinCredits =
    Boolean(c.minCredits) && currentDegreeCredits < (c.minCredits ?? 0);
  const lockExplanation = missingMinCredits
    ? `تتطلب إنجاز ${c.minCredits} س معتمدة (أنجزت ${currentDegreeCredits}/${c.minCredits})`
    : missingPrereqs.length > 0
      ? `بانتظار متطلب: ${missingPrereqs.map((p) => formatPrerequisiteRule(p, (id) => coursesById.get(id)?.name || id)).join("، ")}`
      : "مقفلة بانتظار متطلب";

  const courseTrackedItems = trackedList.filter((s) => s.courseCode === c.id);
  const hasAllTracked = courseTrackedItems.some((s) => s.sec === "all");
  const sections = catalogMap[c.id]?.sections || [];

  const barColor = isEquivalent
    ? "bg-[var(--line-control)]"
    : isCompleted || isPlanned
      ? "bg-[var(--accent)]"
      : isLocked
        ? "bg-transparent"
        : "bg-[var(--line-control)]";

  return (
    <React.Fragment>
      <tr
        className={cn(
          "h-12 transition-colors relative hover:bg-[var(--sunken)] cv-auto",
          isEquivalent && "bg-[var(--sunken)]",
          !isEquivalent && isCompleted && "bg-[var(--accent-soft)]",
          courseTrackedItems.length > 0 && "bg-amber-500/[0.02]",
          isExpanded && "bg-[var(--sunken)]/70",
        )}
      >
        <td className="py-2 px-3 text-center relative">
          <span
            className={cn(
              "absolute right-0 top-0 bottom-0 w-1 rounded-l-xs",
              barColor,
            )}
          />
          <button
            type="button"
            onClick={() => onToggleComplete(c.id)}
            className={cn(
              "w-4 h-4 rounded-[6px] border flex items-center justify-center transition-colors cursor-pointer mx-auto",
              isEquivalent
                ? "bg-[var(--sunken)] border-[var(--line-control)] text-[var(--text)]"
                : isCompleted
                  ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--text-on-accent)]"
                  : "border-[var(--line-control)] bg-[var(--surface)] hover:border-[var(--text-2)]",
            )}
            title={
              isEquivalent
                ? "مساق معادل (انقر لإلغاء الإنجاز)"
                : isCompleted
                  ? "تحديد كغير منجزة"
                  : "تحديد كمنجزة"
            }
            aria-label={
              isEquivalent
                ? `إلغاء إنجاز المساق المعادل ${c.name}`
                : isCompleted
                  ? `تحديد ${c.name} كغير منجزة`
                  : `تحديد ${c.name} كمنجزة`
            }
          >
            {(isCompleted || isEquivalent) && (
              <Check size={11} strokeWidth={3} aria-hidden="true" />
            )}
          </button>
        </td>

        <td className="py-2 px-4 text-[13px] font-mono text-[var(--text-2)]">
          <span dir="ltr">{c.id}</span>
        </td>

        <td className="py-2.5 px-4 text-[14px] font-medium text-[var(--text)]">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              aria-expanded={isExpanded}
              onClick={() => onToggleExpand(c.id)}
              onMouseEnter={(e) => onShowPeek(c, e.currentTarget)}
              onMouseLeave={onHidePeek}
              className="font-bold hover:text-[var(--accent)] transition-colors text-right flex items-center gap-1.5 cursor-pointer"
              title="انقر لتوسيع تفاصيل الشعب والمساقات اللاحقة (أو مرر للمعاينة السريعة)"
            >
              <span>{c.name}</span>
              {isExpanded ? (
                <ChevronUp
                  size={15}
                  className="text-[var(--accent)]"
                  aria-hidden="true"
                />
              ) : (
                <ChevronDown
                  size={15}
                  className="text-[var(--text-2)]"
                  aria-hidden="true"
                />
              )}
            </button>

            {c.minCredits !== undefined && c.minCredits > 0 && (
              <span
                className={cn(
                  "text-[10px] px-2 py-0.5 rounded-[6px] font-bold inline-flex items-center gap-1",
                  currentDegreeCredits >= c.minCredits
                    ? "bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/20"
                    : "bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/20",
                )}
              >
                <GraduationCap size={11} aria-hidden="true" />
                <span>
                  تتطلب {c.minCredits} س ({currentDegreeCredits}/{c.minCredits})
                </span>
              </span>
            )}

            {c.seasonal && (
              <span className="text-[10px] px-2 py-0.5 rounded-[6px] font-bold inline-flex items-center gap-1 bg-[var(--sunken)] text-[var(--text-2)] border border-[var(--line)]">
                {c.seasonal === "first" ? (
                  <>
                    <Snowflake size={10} aria-hidden="true" />
                    <span>فصل أول فقط</span>
                  </>
                ) : c.seasonal === "second" ? (
                  <>
                    <Sun size={10} aria-hidden="true" />
                    <span>فصل ثاني فقط</span>
                  </>
                ) : (
                  <span>كلا الفصلين</span>
                )}
              </span>
            )}

            {unlockedCourses.length > 0 && (
              <button
                type="button"
                onClick={() => onToggleExpand(c.id)}
                className="text-[10px] px-1.5 py-0.5 rounded-[6px] bg-[var(--sunken)] text-[var(--text-2)] border border-[var(--line)] font-semibold inline-flex items-center gap-1 hover:border-[var(--line-control)] transition-colors cursor-pointer"
                title={`هذه المادة تفتح ${unlockedCourses.length} مساقات لاحقة`}
              >
                <Layers size={10} aria-hidden="true" />
                <span>تفتح ({unlockedCourses.length})</span>
              </button>
            )}
          </div>

          {courseTrackedItems.length > 0 && (
            <div className="mt-1.5">
              {hasAllTracked ? (
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] text-[11px] font-bold bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/20">
                  <Bell
                    size={11}
                    className="text-[var(--accent)]"
                    aria-hidden="true"
                  />
                  <span>تتبع عام: جميع الشعب المغلقة للمادة</span>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 dark:text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded-md">
                    <Bell
                      size={11}
                      aria-hidden="true"
                      className="fill-amber-600 text-amber-700 dark:fill-amber-400 dark:text-amber-400"
                    />
                    <span>
                      تتبع شعب محددة ({courseTrackedItems.length} مغلقة):
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {courseTrackedItems.map((item) => (
                      <span
                        key={item.sec}
                        className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 font-mono"
                      >
                        <span>شعبة {item.sec}</span>
                        {item.room && item.room !== "غير محددة" && (
                          <span>• {item.room}</span>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </td>

        <td className="py-2 px-4 text-[13px] text-center tabular-nums text-[var(--text-2)] font-semibold">
          {c.credits}
        </td>

        <td className="py-2 px-4 text-[13px] text-[var(--text-2)]">
          <div>{c.category || "متطلب تخصص"}</div>
          {c.electiveGroup && (
            <div className="text-[11px] text-[var(--text-3)] mt-0.5">
              {c.electiveGroup}
            </div>
          )}
        </td>

        <td className="py-2 px-4 text-[13px] text-[var(--text-2)]">
          {(c.prerequisites && c.prerequisites.length > 0) ||
          (c.coPrerequisites && c.coPrerequisites.length > 0) ? (
            <div className="flex flex-wrap items-center gap-1">
              {(c.prerequisites || []).map((prereqRule) => {
                const alternatives = extractPrerequisiteIds(prereqRule);
                return (
                  <span
                    key={prereqRule}
                    className="inline-flex flex-wrap items-center gap-1"
                  >
                    {alternatives.map((pId, idx) => {
                      const pCourse = coursesById.get(pId);
                      const isPrereqPassed = completedCourses.has(pId);
                      const isPrereqEq =
                        isPrereqPassed && courseGrades?.[pId] === -1;
                      return (
                        <React.Fragment key={pId}>
                          {idx > 0 && (
                            <span className="text-[10px] font-bold text-[var(--accent)] px-0.5">
                              أو
                            </span>
                          )}
                          <button
                            type="button"
                            onMouseEnter={(e) =>
                              onShowPeek(
                                pCourse || {
                                  id: pId,
                                  name: pId,
                                  credits: 3,
                                  category: "",
                                  prerequisites: [],
                                },
                                e.currentTarget,
                              )
                            }
                            onMouseLeave={onHidePeek}
                            className={cn(
                              "inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[6px] text-[11px] font-medium border transition-colors cursor-pointer",
                              isPrereqEq
                                ? "bg-[var(--sunken)] text-[var(--text-2)] border-[var(--line-control)]"
                                : isPrereqPassed
                                  ? "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/30"
                                  : "bg-[var(--sunken)] text-[var(--text-2)] border-[var(--line-control)] hover:border-[var(--text)]",
                            )}
                            title={pCourse?.name || pId}
                          >
                            {isPrereqEq ? (
                              <GraduationCap size={11} aria-hidden="true" />
                            ) : isPrereqPassed ? (
                              <Check size={11} aria-hidden="true" />
                            ) : (
                              <Lock size={11} aria-hidden="true" />
                            )}
                            <span>{pCourse ? pCourse.name : pId}</span>
                          </button>
                        </React.Fragment>
                      );
                    })}
                  </span>
                );
              })}
              {(c.coPrerequisites || []).map((coId) => {
                const coCourse = coursesById.get(coId);
                const isCoPassed = completedCourses.has(coId);
                return (
                  <button
                    key={`co-${coId}`}
                    type="button"
                    onMouseEnter={(e) =>
                      onShowPeek(
                        coCourse || {
                          id: coId,
                          name: coId,
                          credits: 3,
                          category: "",
                          prerequisites: [],
                        },
                        e.currentTarget,
                      )
                    }
                    onMouseLeave={onHidePeek}
                    className={cn(
                      "inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[6px] text-[11px] font-medium border border-dashed transition-colors cursor-pointer",
                      isCoPassed
                        ? "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/40"
                        : "bg-[var(--sunken)] text-[var(--text-2)] border-[var(--line-control)] hover:border-[var(--text)]",
                    )}
                    title={`متطلب متزامن: ${coCourse?.name || coId}`}
                  >
                    <span>{coCourse ? coCourse.name : coId}</span>
                    <span className="text-[10px] opacity-80">(متزامن)</span>
                  </button>
                );
              })}
            </div>
          ) : (
            "—"
          )}
        </td>

        <CourseStatusCell
          course={c}
          statusFilter={statusFilter}
          isEquivalent={isEquivalent}
          isCompleted={isCompleted}
          isPlanned={isPlanned}
          isLocked={isLocked}
          isCategoryFulfilled={isCategoryFulfilled}
          plannedSemester={plannedCourses[c.id]}
          lockExplanation={lockExplanation}
          courseTrackedItems={courseTrackedItems}
          hasAllTracked={hasAllTracked}
        />

        <CourseActionsCell
          course={c}
          isEquivalent={isEquivalent}
          isCompleted={isCompleted}
          isPlanned={isPlanned}
          courseTrackedItems={courseTrackedItems}
          hasAllTracked={hasAllTracked}
          isCourseTracked={Boolean(trackedMap[c.id])}
          onToggleComplete={onToggleComplete}
          onToggleEquivalent={onToggleEquivalent}
          onOpenGpaModal={onOpenGpaModal}
          onOpenTrackingModal={onOpenTrackingModal}
          onTogglePlanWithNotice={onTogglePlanWithNotice}
        />
      </tr>

      {isExpanded && (
        <CourseExpandedDrawer
          course={c}
          coursesById={coursesById}
          completedCourses={completedCourses}
          availableCoursesSet={availableCoursesSet}
          plannedSemester={plannedCourses[c.id]}
          isCompleted={isCompleted}
          isPlanned={isPlanned}
          sections={sections}
          unlockedCourses={unlockedCourses}
          activeSemesterSchedule={activeSemesterSchedule}
          activePlanningSem={activePlanningSem}
          isSpecificSectionTracked={isSpecificSectionTracked}
          onOpenTrackingModal={onOpenTrackingModal}
          onOpenDoctorSchedule={onOpenDoctorSchedule}
          onSwapSection={onSwapSection}
          onToggleSpecificSection={onToggleSpecificSection}
          onTogglePlanWithNotice={onTogglePlanWithNotice}
        />
      )}
    </React.Fragment>
  );
};
