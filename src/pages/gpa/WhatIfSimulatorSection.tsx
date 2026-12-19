import React from "react";
import { Plus, Trash2, RotateCcw, TrendingUp } from "lucide-react";
import type { Course } from "../../data";
import { isRemedialCourse } from "../../core/courseProgress";
import { cn } from "../../utils";

interface WhatIfSimulatorSectionProps {
  whatIfCourses: Course[];
  whatIfGrades: Record<string, number>;
  existingCourses: Course[];
  courseGrades: Record<string, number>;
  failedCourseIds: ReadonlySet<string>;
  onOpenAddPicker: () => void;
  onResetWhatIf: () => void;
  onGradeChange: (courseId: string, value: string) => void;
  onRemoveWhatIfCourse: (courseId: string) => void;
}

export const WhatIfSimulatorSection: React.FC<WhatIfSimulatorSectionProps> = ({
  whatIfCourses,
  whatIfGrades,
  existingCourses,
  courseGrades,
  failedCourseIds,
  onOpenAddPicker,
  onResetWhatIf,
  onGradeChange,
  onRemoveWhatIfCourse,
}) => {
  return (
    <section className="space-y-3" aria-labelledby="projected-gpa-title">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line-control)] pb-2.5">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[var(--accent)]/10 text-[var(--accent)] flex items-center justify-center">
            <TrendingUp size={16} aria-hidden="true" />
          </div>
          <div>
            <h2
              id="projected-gpa-title"
              className="text-[16px] font-semibold text-[var(--text)] m-0"
            >
              المعدل المتوقع
            </h2>
            <p className="text-[12px] text-[var(--text-2)] m-0">
              أضف مواد تنوي تسجيلها أو إعادتها وجرّب درجاتك المتوقعة لمعرفة
              تأثيرها على معدلك التراكمي
            </p>
          </div>
        </div>

        <div className="relative flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenAddPicker}
            className="h-[var(--control-h)] px-3 text-[13px] bg-[var(--surface)] hover:bg-[var(--sunken)] border border-[var(--accent)] rounded-[var(--r-control)] text-[var(--accent)] font-bold flex items-center gap-1.5 cursor-pointer shadow-sm transition-colors"
          >
            <Plus size={15} aria-hidden="true" />
            <span>إضافة مادة للتوقع</span>
          </button>

          {whatIfCourses.length > 0 && (
            <button
              type="button"
              onClick={onResetWhatIf}
              className="h-[var(--control-h)] px-3 text-[13px] text-[var(--danger)] hover:bg-[var(--danger-soft)]/20 rounded-[var(--r-control)] border border-[var(--line-control)] flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              title="إزالة جميع المواد المتوقعة"
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>إعادة ضبط</span>
            </button>
          )}
        </div>
      </div>

      <div className="border border-[var(--accent)]/30 rounded-[var(--r-control)] overflow-hidden bg-[var(--surface)] shadow-sm">
        {whatIfCourses.length === 0 ? (
          <div className="p-8 text-center bg-[var(--surface)]">
            <p className="text-[14px] text-[var(--text-2)] m-0 font-medium">
              لم تقم بإضافة مواد للتوقع بعد.
            </p>
            <p className="text-[12px] text-[var(--text-2)] mt-1 mb-0">
              اختر مادة من القائمة أعلاه لإضافتها واختبار تأثير علامتها
              المتوقعة.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse text-[12px] sm:text-[14px]">
              <thead className="bg-[var(--sunken)] border-b border-[var(--line-control)] text-[11px] sm:text-[12px] font-medium text-[var(--text-2)]">
                <tr>
                  <th scope="col" className="p-2 sm:p-3 font-semibold">
                    المادة المتوقعة
                  </th>
                  <th
                    scope="col"
                    className="p-2 sm:p-3 font-semibold text-center w-10 sm:w-20"
                  >
                    <span className="hidden sm:inline">الساعات</span>
                    <span className="sm:hidden">س.م</span>
                  </th>
                  <th
                    scope="col"
                    className="p-2 sm:p-3 font-semibold text-center w-14 sm:w-32"
                  >
                    <span className="hidden sm:inline">
                      العلامة المتوقعة (0-100)
                    </span>
                    <span className="sm:hidden">المتوقع</span>
                  </th>
                  <th
                    scope="col"
                    className="p-2 sm:p-3 font-semibold text-end w-12 sm:w-28"
                  >
                    <span className="hidden sm:inline">النقاط</span>
                    <span className="sm:hidden">نقاط</span>
                  </th>
                  <th
                    scope="col"
                    className="p-2 sm:p-3 font-semibold text-center w-10 sm:w-16"
                  >
                    إزالة
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {whatIfCourses.map((c) => {
                  const grade = whatIfGrades[c.id] ?? 75;
                  const isRemedial = isRemedialCourse(c);
                  const points = isRemedial ? 0 : grade * c.credits;
                  const isRetake = existingCourses.some((ex) => ex.id === c.id);

                  return (
                    <tr
                      key={c.id}
                      className="hover:bg-[var(--accent)]/5 transition-colors"
                    >
                      <td className="p-2 sm:p-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-[var(--text)] block text-[12px] sm:text-[13px] leading-tight">
                            {c.name}
                          </span>
                          {isRetake ? (
                            <span className="px-1.5 py-0.5 text-[9px] sm:text-[10px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/25 rounded">
                              إعادة مساق (السابقة:{" "}
                              {courseGrades[c.id] ??
                                (failedCourseIds.has(c.id) ? "راسب" : "-")}
                              )
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 text-[9px] sm:text-[10px] font-bold bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20 rounded">
                              مساق جديد
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] sm:text-[12px] text-[var(--text-2)] tabular-nums block font-mono">
                          {c.id}
                        </span>
                      </td>
                      <td className="p-2 sm:p-3 text-center tabular-nums font-semibold text-[var(--text-2)] text-[12px] sm:text-[13px]">
                        <span dir="ltr">{c.credits}</span>
                      </td>
                      <td className="p-2 sm:p-3 text-center">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          placeholder="75"
                          value={grade !== undefined ? grade : ""}
                          onChange={(e) => onGradeChange(c.id, e.target.value)}
                          className="h-[28px] w-[42px] sm:h-[34px] sm:w-[72px] mx-auto px-0.5 sm:px-2 text-center rounded-[var(--r-control)] bg-[var(--surface)] text-[var(--text)] text-[12px] sm:text-[14px] font-bold border-2 border-[var(--accent)] focus:outline-none tabular-nums shadow-sm"
                          aria-label={`العلامة المتوقعة لمادة ${c.name}`}
                        />
                        <div className="flex items-center justify-center gap-1 mt-1">
                          {[60, 70, 80, 90].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() =>
                                onGradeChange(c.id, String(preset))
                              }
                              className={cn(
                                "px-1 py-0.2 sm:px-1.5 sm:py-0.5 text-[8.5px] sm:text-[9.5px] rounded font-bold cursor-pointer transition-colors tabular-nums",
                                grade === preset
                                  ? "bg-[var(--accent)] text-[var(--text-on-accent)] shadow-xs"
                                  : "bg-[var(--sunken)] text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--line-control)]",
                              )}
                              title={`تعيين العلامة إلى ${preset}`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="p-2 sm:p-3 text-end tabular-nums text-[11px] sm:text-[13px] font-medium text-[var(--text)]">
                        {isRemedial ? (
                          <span className="text-[var(--text-2)]">لا تدخل</span>
                        ) : (
                          <span dir="ltr">
                            {points.toFixed(0)}{" "}
                            <span className="hidden sm:inline">نقطة</span>
                          </span>
                        )}
                      </td>
                      <td className="p-2 sm:p-3 text-center">
                        <button
                          type="button"
                          onClick={() => onRemoveWhatIfCourse(c.id)}
                          aria-label={`إزالة ${c.name} من التوقع`}
                          className="p-1 sm:p-1.5 text-[var(--danger)] hover:bg-[var(--danger-soft)]/20 rounded-md transition-colors cursor-pointer"
                          title="إزالة المادة من التوقع"
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};
