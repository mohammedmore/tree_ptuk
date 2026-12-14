import React from "react";
import { Calendar, Check, GraduationCap, Layers, Plus } from "lucide-react";
import { cn } from "../../../utils";
import { triggerHaptic } from "../../../utils/haptics";
import { getYearFromId } from "../../../constants";
import type { EligibleCourseGroup, EligibleCourseItem } from "./types";

interface EligibleCoursesPanelProps {
  selectedCourseCodes: string[];
  eligibleMajorCourses: EligibleCourseItem[];
  groupedEligibleCourses: EligibleCourseGroup[];
  eligibleGroupBy: "year" | "category";
  setEligibleGroupBy: (mode: "year" | "category") => void;
  onToggleCourse: (courseId: string) => void;
  onAddAllEligible: () => void;
  onAddGroupCourses: (groupCourses: EligibleCourseItem[]) => void;
}

export const EligibleCoursesPanel: React.FC<EligibleCoursesPanelProps> = ({
  selectedCourseCodes,
  eligibleMajorCourses,
  groupedEligibleCourses,
  eligibleGroupBy,
  setEligibleGroupBy,
  onToggleCourse,
  onAddAllEligible,
  onAddGroupCourses,
}) => {
  const remainingCount = eligibleMajorCourses.filter(
    (c) => !selectedCourseCodes.includes(c.id),
  ).length;

  return (
    <div className="mt-3 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-[var(--r-surface)] bg-[var(--surface)] border border-[var(--line)] shadow-2xs">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] shrink-0">
            <GraduationCap size={18} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-xs sm:text-[13px] font-bold text-[var(--text)]">
                المساقات المتاحة لتسجيلك (مفتوحة لتخصصك)
              </h4>
              <span className="text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-bold">
                {eligibleMajorCourses.length} مادة مفتوحة
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-2)] mt-0.5">
              شعبها مطروحة حالياً في جدول الجامعة ومستوفية لجميع المتطلبات
              السابقة
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 bg-[var(--sunken)] p-1 rounded-xl border border-[var(--line-control)] shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setEligibleGroupBy("year");
              triggerHaptic("selection");
            }}
            className={cn(
              "px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5",
              eligibleGroupBy === "year"
                ? "bg-[var(--surface)] text-[var(--accent)] shadow-xs"
                : "text-[var(--text-2)] hover:text-[var(--text)]",
            )}
            title="عرض المساقات مقسمة حسب السنة الدراسية"
          >
            <Calendar size={13} />
            <span>حسب السنة</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEligibleGroupBy("category");
              triggerHaptic("selection");
            }}
            className={cn(
              "px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5",
              eligibleGroupBy === "category"
                ? "bg-[var(--surface)] text-[var(--accent)] shadow-xs"
                : "text-[var(--text-2)] hover:text-[var(--text)]",
            )}
            title="عرض المساقات مقسمة حسب تصنيف الخطة الدراسية"
          >
            <Layers size={13} />
            <span>حسب التصنيف</span>
          </button>
        </div>
      </div>

      {eligibleMajorCourses.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
          <span className="text-[11px] text-[var(--text-2)]">
            انقر على أي مساق لإضافته للجدول، أو أضف الكل دفعة واحدة:
          </span>
          {remainingCount > 0 ? (
            <button
              type="button"
              onClick={onAddAllEligible}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] hover:bg-[var(--accent)] hover:text-[var(--text-on-accent)] text-[var(--accent)] font-bold text-[11px] transition-all cursor-pointer"
              title="إضافة جميع المساقات المفتوحة للجدول"
            >
              <Plus size={13} />
              <span>إضافة كل المساقات ({remainingCount})</span>
            </button>
          ) : (
            <span className="text-[11px] text-[var(--accent)] font-bold flex items-center gap-1">
              <Check size={13} />
              <span>تمت إضافة جميع المساقات المفتوحة</span>
            </span>
          )}
        </div>
      )}

      {groupedEligibleCourses.length === 0 ? (
        <div className="p-4 rounded-xl border border-dashed border-[var(--line-control)] bg-[var(--surface)] text-center space-y-1">
          <p className="text-xs font-bold text-[var(--text-2)]">
            لا توجد مساقات إضافية مفتوحة للتسجيل حالياً.
          </p>
          <p className="text-[11px] text-[var(--text-2)]">
            قد تكون أنجزت كافة المواد أو لم تُطرح شعب لها في جدول الجامعة الحالي.
            يمكنك البحث عن مواد أخرى بالاسم أو الرمز أعلاه.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {groupedEligibleCourses.map((group) => {
            const unselectedCount = group.courses.filter(
              (c) => !selectedCourseCodes.includes(c.id),
            ).length;

            return (
              <div
                key={group.id}
                className={cn(
                  "p-3 rounded-[var(--r-surface)] border space-y-2.5 transition-all",
                  group.id === "retake-priority"
                    ? "bg-amber-500/5 dark:bg-amber-950/20 border-amber-500/40 shadow-xs"
                    : "bg-[var(--surface)] border-[var(--line)]",
                )}
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--line)]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={cn(
                        "w-2 h-2 rounded-full shrink-0",
                        group.id === "retake-priority"
                          ? "bg-amber-500"
                          : "bg-[var(--accent)]",
                      )}
                    />
                    <h5 className="font-bold text-xs sm:text-[13px] text-[var(--text)] truncate">
                      {group.title}
                    </h5>
                    {group.id === "retake-priority" && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300 font-bold shrink-0">
                        أولوية رفع المعدل
                      </span>
                    )}
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--sunken)] text-[var(--text-2)] font-mono font-bold shrink-0">
                      {group.courses.length} مواد
                    </span>
                  </div>

                  {unselectedCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => onAddGroupCourses(group.courses)}
                      className="text-[11px] font-bold text-[var(--accent)] hover:underline cursor-pointer flex items-center gap-1 shrink-0"
                      title={`إضافة كافة مواد ${group.title}`}
                    >
                      <Plus size={12} />
                      <span>إضافة المجموعة ({unselectedCount})</span>
                    </button>
                  ) : (
                    <span className="text-[10px] text-[var(--accent)] font-semibold flex items-center gap-0.5 shrink-0">
                      <Check size={11} />
                      <span>مضافة بالكامل</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {group.courses.map((course) => {
                    const isSelected = selectedCourseCodes.includes(course.id);
                    const secondaryLabel =
                      eligibleGroupBy === "year"
                        ? course.category
                        : course.recommendedSemester?.split(" - ")[0] ||
                          "السنة " + getYearFromId(course.id);

                    return (
                      <div
                        key={course.id}
                        role="button"
                        tabIndex={0}
                        data-course-id={course.id}
                        aria-label={`${course.name} (${course.id})، ${isSelected ? "مضافة حالياً، انقر للإزالة" : "غير مضافة، انقر للإضافة"}`}
                        onClick={() => onToggleCourse(course.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onToggleCourse(course.id);
                          }
                        }}
                        className={cn(
                          "p-3 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-2 text-right select-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
                          isSelected
                            ? "border-[var(--accent)] bg-[var(--accent-soft)]/40 shadow-xs ring-1 ring-[var(--accent)]"
                            : "border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--sunken)]",
                        )}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-1.5 leading-snug">
                            <h5 className="font-bold text-xs text-[var(--text)] line-clamp-1">
                              {course.name}
                            </h5>
                            <span
                              className={cn(
                                "px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 flex items-center gap-0.5",
                                isSelected
                                  ? "bg-[var(--accent)] text-[var(--text-on-accent)]"
                                  : "bg-[var(--sunken)] text-[var(--text-2)] border border-[var(--line)]",
                              )}
                            >
                              {isSelected ? (
                                <>
                                  <Check size={11} />
                                  <span>مضافة</span>
                                </>
                              ) : (
                                <>
                                  <Plus size={11} />
                                  <span>إضافة</span>
                                </>
                              )}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 text-[11px] text-[var(--text-2)] font-mono mt-1">
                            <span>{course.id}</span>
                            <span>•</span>
                            <span>{course.credits} ساعات</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-1 pt-1.5 border-t border-[var(--line)]/60 text-[10px]">
                          <span className="font-bold text-[var(--accent)] flex items-center gap-1">
                            <Layers size={11} />
                            <span>{course.sectionsCount} شعبة متاحة</span>
                          </span>
                          <span className="text-[var(--text-2)] truncate max-w-[50%]">
                            {secondaryLabel}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
