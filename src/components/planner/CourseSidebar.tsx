import React, { useEffect, useRef, useState, useMemo } from "react";
import { X, Pin, Check, Flame, Share2 } from "lucide-react";
import type { Course } from "../../data";
import { UI_COPY } from "../../constants/uiCopy";
import { getCourseDetails } from "../../core/courseExplanations";
import { cn, getCourseDeliveryType } from "../../utils";
import { getCachedStudentProfile } from "../../services/studentService";
import { CoursePersonalNotes } from "./CoursePersonalNotes";

interface CourseSidebarProps {
  course: Course | null;
  isOpen: boolean;
  onClose: () => void;
  isCompleted: boolean;
  isPlanned: boolean;
  isAvailable: boolean;
  isPinned?: boolean;
  onTogglePin?: (courseId: string) => void;
  onToggleComplete: (courseId: string) => void;
  onPlanCourse: (courseId: string) => void;
  onSelectCourse: (courseId: string) => void;
  onViewSections?: (courseId: string) => void;
  allCoursesMap: Map<string, Course>;
  unlockedCourses: string[];
  matchingCriticalPaths?: Array<{ id: string; name: string; length: number }>;
}

export const CourseSidebar: React.FC<CourseSidebarProps> = ({
  course,
  isOpen,
  onClose,
  isCompleted,
  isPlanned,
  isPinned,
  onTogglePin,
  onToggleComplete,
  onPlanCourse,
  onSelectCourse,
  onViewSections,
  allCoursesMap,
  unlockedCourses,
  matchingCriticalPaths = [],
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const [copiedShare, setCopiedShare] = useState(false);

  const isDrawerActive = isOpen && Boolean(course);
  const cachedStudent = isOpen ? getCachedStudentProfile() : null;
  const deliveryBadge = useMemo(
    () => (course ? getCourseDeliveryType(course.name) : null),
    [course],
  );
  const courseDetail = useMemo(
    () =>
      course
        ? getCourseDetails(
            course,
            Array.from(allCoursesMap.values()),
            isCompleted ? new Set([course.id]) : new Set(),
          )
        : null,
    [course, allCoursesMap, isCompleted],
  );

  useEffect(() => {
    if (!isDrawerActive || typeof document === "undefined") return;
    const previouslyFocused = document.activeElement;
    (closeBtnRef.current ?? dialogRef.current)?.focus();

    return () => {
      if (
        previouslyFocused instanceof HTMLElement &&
        previouslyFocused.isConnected
      ) {
        previouslyFocused.focus();
      }
    };
  }, [isDrawerActive]);

  useEffect(() => {
    if (!isDrawerActive || typeof document === "undefined") return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key !== "Tab") return;
      const dialog = dialogRef.current;
      if (!dialog) return;

      const focusableElements = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.getClientRects().length > 0);

      if (focusableElements.length === 0) {
        e.preventDefault();
        dialog.focus();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      if (!firstElement || !lastElement) {
        e.preventDefault();
        dialog.focus();
        return;
      }

      if (
        e.shiftKey &&
        (document.activeElement === firstElement ||
          !dialog.contains(document.activeElement))
      ) {
        e.preventDefault();
        lastElement.focus();
      } else if (
        !e.shiftKey &&
        (document.activeElement === lastElement ||
          !dialog.contains(document.activeElement))
      ) {
        e.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isDrawerActive, onClose]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [course?.id]);

  if (!isOpen || !course) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-[var(--scrim)]/60 md:hidden"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        ref={dialogRef}
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-label={`تفاصيل مادة ${course.name}`}
        tabIndex={-1}
        className={cn(
          "bg-[var(--surface)] border-r border-[var(--line)] flex flex-col z-50 transition-all duration-[var(--dur-2)]",
          "md:w-[360px] md:h-full md:overflow-y-auto md:static",
          "max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[85vh] max-md:rounded-t-3xl max-md:border-t max-md:border-r-0 max-md:overflow-hidden",
        )}
      >
        <div className="w-10 h-1 bg-[var(--line-control)] rounded-full mx-auto mt-2.5 mb-0.5 md:hidden" />

        <div className="p-4 border-b border-[var(--line)] flex items-start justify-between gap-3">
          <h2 className="text-[20px] font-semibold text-[var(--text)] leading-snug m-0">
            {course.name}
          </h2>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined") {
                  const shareUrl = `${window.location.origin}${window.location.pathname}#/plan?course=${encodeURIComponent(course.id)}`;
                  navigator.clipboard?.writeText(shareUrl);
                  setCopiedShare(true);
                  setTimeout(() => setCopiedShare(false), 2000);
                }
              }}
              aria-label="نسخ رابط المساق"
              title={copiedShare ? "تم نسخ الرابط!" : "نسخ رابط المساق"}
              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[var(--r-control)] text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer"
            >
              {copiedShare ? (
                <Check
                  size={16}
                  className="text-emerald-700 dark:text-emerald-300"
                />
              ) : (
                <Share2 size={16} />
              )}
            </button>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="إغلاق التفاصيل"
              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[var(--r-control)] text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="p-4 space-y-3 text-[15px] border-b border-[var(--line)]">
          <div className="flex justify-between items-center">
            <span className="text-[13px] text-[var(--text-2)]">الرمز</span>
            <span className="tabular-nums font-medium text-[var(--text)]">
              {course.id}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-[13px] text-[var(--text-2)]">الساعات</span>
            <span className="tabular-nums font-medium text-[var(--text)]">
              {course.credits} ساعات
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-[13px] text-[var(--text-2)]">التصنيف</span>
            <span className="text-[var(--text)]">
              {course.category || "متطلب تخصص"}
            </span>
          </div>
          {deliveryBadge && (
            <div className="flex justify-between items-center">
              <span className="text-[13px] text-[var(--text-2)]">
                طبيعة المساق
              </span>
              <span
                className={cn(
                  "px-2 py-0.5 rounded-md text-xs font-bold border",
                  deliveryBadge.badgeClass,
                )}
              >
                {deliveryBadge.label}
              </span>
            </div>
          )}
          {course.seasonal && (
            <div className="flex justify-between items-center">
              <span className="text-[13px] text-[var(--text-2)]">
                موسم الطرح
              </span>
              <span className="text-[13px] font-medium text-[var(--accent)]">
                {course.seasonal === "first"
                  ? "الفصل الأول (خريف)"
                  : course.seasonal === "second"
                    ? "الفصل الثاني (ربيع)"
                    : course.seasonal === "summer"
                      ? "الفصل الصيفي"
                      : "كلا الفصلين الأول والثاني"}
              </span>
            </div>
          )}
          {course.minCredits && course.minCredits > 0 ? (
            <div className="flex justify-between items-center">
              <span className="text-[13px] text-[var(--text-2)]">
                الحد الأدنى للساعات
              </span>
              <span className="tabular-nums font-medium text-amber-700 dark:text-amber-300">
                {course.minCredits} ساعة منجزة
              </span>
            </div>
          ) : null}
        </div>

        <div ref={scrollRef} className="p-4 space-y-4 flex-1 overflow-y-auto">
          <div>
            <h3 className="text-[13px] font-medium text-[var(--text-2)] mb-1.5">
              وصف المساق
            </h3>
            <p className="text-[13px] text-[var(--text-2)] leading-relaxed m-0">
              {courseDetail?.description ?? UI_COPY.noOfficialDescription}
            </p>
          </div>

          {matchingCriticalPaths.length > 0 && (
            <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-[var(--r-control)] space-y-1.5 text-[12px]">
              <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
                <Flame
                  size={15}
                  className="fill-current text-amber-700 dark:text-amber-300 shrink-0"
                />
                <span>مساق يقع في المسار الحرج للتخرج</span>
              </div>
              <p className="text-[11.5px] text-amber-900 dark:text-amber-200 leading-relaxed m-0">
                يقع هذا المساق ضمن {matchingCriticalPaths.length} مسار(ات) تخرج
                رئيسية:
              </p>
              <ul className="list-disc list-inside space-y-0.5 text-[11px] text-amber-950 dark:text-amber-100">
                {matchingCriticalPaths.map((p) => (
                  <li key={p.id}>
                    <strong>{p.name}</strong> (سلسلة من {p.length} فصول متتالية)
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-amber-800 dark:text-amber-300 font-semibold m-0 pt-0.5">
                تنبيه: الرسوب أو التأخر في تسجيل هذا المساق يؤخر موعد التخرج
                بمقدار فصل دراسي كامل على الأقل.
              </p>
            </div>
          )}

          <div>
            <h3 className="text-[13px] font-medium text-[var(--text-2)] mb-2">
              المتطلبات السابقة
            </h3>
            {course.prerequisites && course.prerequisites.length > 0 ? (
              <ul className="space-y-1.5 p-0 m-0 list-none">
                {course.prerequisites.map((prereqId) => {
                  const prereq = allCoursesMap.get(prereqId);
                  return (
                    <li key={prereqId}>
                      <button
                        type="button"
                        onClick={() => onSelectCourse(prereqId)}
                        className="text-right text-[15px] text-[var(--text)] hover:text-[var(--accent)] hover:underline transition-colors cursor-pointer"
                      >
                        {prereq ? prereq.name : prereqId}{" "}
                        <span className="text-[13px] text-[var(--text-2)] tabular-nums">
                          ({prereqId})
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-[13px] text-[var(--text-2)] m-0">
                لا متطلب سابق لهذه المادة.
              </p>
            )}
          </div>

          <div>
            <h3 className="text-[13px] font-medium text-[var(--text-2)] mb-2">
              تفتح المواد التالية
            </h3>
            {unlockedCourses.length > 0 ? (
              <ul className="space-y-1.5 p-0 m-0 list-none">
                {unlockedCourses.map((depId) => {
                  const dep = allCoursesMap.get(depId);
                  return (
                    <li key={depId}>
                      <button
                        type="button"
                        onClick={() => onSelectCourse(depId)}
                        className="text-right text-[15px] text-[var(--text)] hover:text-[var(--accent)] hover:underline transition-colors cursor-pointer"
                      >
                        {dep ? dep.name : depId}{" "}
                        <span className="text-[13px] text-[var(--text-2)] tabular-nums">
                          ({depId})
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-[13px] text-[var(--text-2)] m-0">
                لا توجد مواد تعتمد عليها مباشرة.
              </p>
            )}
          </div>

          <CoursePersonalNotes
            courseId={course.id}
            isOpen={isOpen}
            cachedStudent={cachedStudent}
          />
        </div>

        <div className="p-4 max-md:pb-12 border-t border-[var(--line)] space-y-2 shrink-0 bg-[var(--surface)]">
          <button
            type="button"
            onClick={() => onToggleComplete(course.id)}
            className="w-full min-h-[var(--control-h)] px-4 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-medium text-[15px] rounded-[var(--r-control)] transition-colors cursor-pointer flex items-center justify-center"
          >
            {isCompleted ? "إلغاء الإنجاز" : "تمت دراستها"}
          </button>

          {!isCompleted && (
            <button
              type="button"
              onClick={() => onPlanCourse(course.id)}
              className="w-full min-h-[var(--control-h)] px-4 text-[var(--text-2)] hover:text-[var(--text)] hover:underline text-[15px] transition-colors cursor-pointer flex items-center justify-center"
            >
              {isPlanned ? "إزالة من مواد الفصل" : "إضافة للفصل"}
            </button>
          )}

          {onTogglePin && (
            <button
              type="button"
              onClick={() => onTogglePin(course.id)}
              className="w-full min-h-[var(--control-h)] px-4 text-[var(--text-2)] hover:text-[var(--text)] text-[14px] transition-colors cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Pin
                size={15}
                className={isPinned ? "text-[var(--accent)] fill-current" : ""}
              />
              <span>
                {isPinned ? "إلغاء تثبيت المسار" : "تثبيت كامل المسار"}
              </span>
            </button>
          )}

          {onViewSections && (
            <button
              type="button"
              onClick={() => onViewSections(course.id)}
              className="w-full min-h-[var(--control-h)] px-4 text-[var(--text-2)] hover:text-[var(--text)] text-[13px] transition-colors cursor-pointer flex items-center justify-center"
            >
              عرض الشعب والمواعيد
            </button>
          )}
        </div>
      </aside>
    </>
  );
};
