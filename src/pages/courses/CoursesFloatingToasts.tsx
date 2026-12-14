import React from "react";
import { X, Trash2, CheckCircle2, ExternalLink } from "lucide-react";
import type { Course } from "../../data";
import type { AppRoute } from "../../router";
import { CoursePeekCard } from "../../components/common/CoursePeekCard";

interface CoursesFloatingToastsProps {
  plannedNotice: {
    courseId: string;
    courseName: string;
    semester: string;
    isAdded: boolean;
  } | null;
  onDismissPlannedNotice: () => void;
  swapNotice: { message: string; type: "success" | "error" } | null;
  onDismissSwapNotice: () => void;
  onNavigate?: (route: AppRoute) => void;
  hoveredPeek: { course: Course; targetRect: DOMRect } | null;
  onPeekMouseEnter: () => void;
  onPeekMouseLeave: () => void;
  completedCourses: ReadonlySet<string>;
  plannedCourses: Record<string, string>;
  courseGrades?: Record<string, number>;
  courses: readonly Course[];
  currentDegreeCredits: number;
}

export const CoursesFloatingToasts: React.FC<CoursesFloatingToastsProps> = ({
  plannedNotice,
  onDismissPlannedNotice,
  swapNotice,
  onDismissSwapNotice,
  onNavigate,
  hoveredPeek,
  onPeekMouseEnter,
  onPeekMouseLeave,
  completedCourses,
  plannedCourses,
  courseGrades,
  courses,
  currentDegreeCredits,
}) => {
  return (
    <>
      {plannedNotice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 right-4 left-4 sm:right-6 sm:left-auto sm:max-w-md z-50 p-4 rounded-[var(--r-surface)] bg-[var(--surface)] border border-[var(--line-control)] shadow-2xl text-xs space-y-2.5 animate-in slide-in-from-bottom-5 duration-200 no-print"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              {plannedNotice.isAdded ? (
                <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <CheckCircle2 size={18} aria-hidden="true" />
                </div>
              ) : (
                <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-800 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Trash2 size={18} aria-hidden="true" />
                </div>
              )}
              <div>
                <span className="font-extrabold text-[13px] text-[var(--text)] block">
                  {plannedNotice.isAdded
                    ? "تمت إضافة المادة إلى الخطة والجدول"
                    : "تمت إزالة المادة من الخطة"}
                </span>
                <span className="text-[11px] text-[var(--text-2)] font-mono">
                  {plannedNotice.courseName}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismissPlannedNotice}
              aria-label="إغلاق الإشعار"
              className="text-[var(--text-2)] hover:text-[var(--text)] p-1 rounded cursor-pointer"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>

          {plannedNotice.isAdded && (
            <div className="space-y-2 pt-1 border-t border-[var(--line)]">
              <p className="text-[11px] text-[var(--text-2)] leading-relaxed m-0">
                أُضيفت المادة إلى{" "}
                <span className="font-bold text-[var(--text)] font-sans">
                  «{plannedNotice.semester}»
                </span>
                . يمكنك الآن رؤيتها في الخطة الأكاديمية أو توليد واختيار شعبها
                في الجدول الأسبوعي.
              </p>
              {onNavigate && (
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate("schedule");
                      onDismissPlannedNotice();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--text-on-accent)] font-bold text-[11px] flex items-center gap-1 cursor-pointer hover:opacity-90 shadow-2xs"
                  >
                    <span>الذهاب للجدول الأسبوعي</span>
                    <ExternalLink size={11} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate("plan");
                      onDismissPlannedNotice();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[var(--sunken)] border border-[var(--line-control)] text-[var(--text)] font-bold text-[11px] flex items-center gap-1 cursor-pointer hover:bg-[var(--line-control)]"
                  >
                    <span>عرض في الخطة</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {swapNotice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 right-4 left-4 sm:right-6 sm:left-auto sm:max-w-md z-50 p-4 rounded-[var(--r-surface)] bg-emerald-950/95 border border-emerald-500/40 text-emerald-100 shadow-2xl text-xs space-y-2 animate-in slide-in-from-bottom-5 duration-200 no-print"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2
                size={16}
                className="text-emerald-400 shrink-0"
                aria-hidden="true"
              />
              <span className="font-bold text-xs">{swapNotice.message}</span>
            </div>
            <button
              type="button"
              onClick={onDismissSwapNotice}
              aria-label="إغلاق إشعار التبديل"
              className="p-1 text-emerald-300 hover:text-white rounded cursor-pointer"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
          {onNavigate && (
            <div className="pt-1 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  onNavigate("schedule");
                  onDismissSwapNotice();
                }}
                className="px-2.5 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
              >
                <span>معاينة في الجدول الأسبوعي</span>
                <ExternalLink size={10} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}

      {hoveredPeek && (
        <div
          style={{
            position: "fixed",
            top: Math.min(
              hoveredPeek.targetRect.bottom + 6,
              window.innerHeight - 260,
            ),
            left: Math.max(
              12,
              Math.min(hoveredPeek.targetRect.left, window.innerWidth - 300),
            ),
            zIndex: 9999,
          }}
          onMouseEnter={onPeekMouseEnter}
          onMouseLeave={onPeekMouseLeave}
        >
          <CoursePeekCard
            course={hoveredPeek.course}
            isCompleted={completedCourses.has(hoveredPeek.course.id)}
            isPlanned={Boolean(plannedCourses[hoveredPeek.course.id])}
            isEquivalent={
              completedCourses.has(hoveredPeek.course.id) &&
              courseGrades?.[hoveredPeek.course.id] === -1
            }
            prerequisiteNames={Object.fromEntries(
              courses.map((c) => [c.id, c.name]),
            )}
            currentDegreeCredits={currentDegreeCredits}
          />
        </div>
      )}
    </>
  );
};
