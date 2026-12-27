import React from "react";
import { RotateCcw, BookOpen, Check, Info, Pencil } from "lucide-react";
import type { Course } from "../../data";
import { isRemedialCourse } from "../../core/courseProgress";
import { cn } from "../../utils";

interface OfficialRecordTableProps {
  existingCourses: Course[];
  courseGrades: Record<string, number>;
  failedCourseIds: ReadonlySet<string>;
  isEditingOfficialRecord: boolean;
  onToggleEditOfficialRecord: () => void;
  onRestoreOriginalGrades: () => void;
  resetFeedback: string | null;
  onGradeChange: (courseId: string, value: string) => void;
  onSimulateRetake: (courseId: string, suggestedGrade: number) => void;
  earnedCredits: number;
  effectiveTotalCredits: number;
  cumulativeGPA: number;
}

export const OfficialRecordTable: React.FC<OfficialRecordTableProps> = ({
  existingCourses,
  courseGrades,
  failedCourseIds,
  isEditingOfficialRecord,
  onToggleEditOfficialRecord,
  onRestoreOriginalGrades,
  resetFeedback,
  onGradeChange,
  onSimulateRetake,
  earnedCredits,
  effectiveTotalCredits,
  cumulativeGPA,
}) => {
  return (
    <section className="space-y-3 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line-control)] pb-2.5">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[var(--sunken)] text-[var(--text-2)] flex items-center justify-center">
            <BookOpen size={16} aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--text)] m-0">
              مواد السجل الأكاديمي والدرجات المرصودة ({existingCourses.length})
            </h2>
            <p className="text-[12px] text-[var(--text-2)] m-0">
              المساقات المجتازة والمسجلة من موقع الجامعة، مع إمكانية تعديل
              العلامة رقمياً
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {resetFeedback && (
            <span
              role="status"
              aria-live="polite"
              className="text-[11px] sm:text-[12px] font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1 animate-in fade-in"
            >
              <Check
                size={14}
                className="text-emerald-700 dark:text-emerald-400 shrink-0"
                aria-hidden="true"
              />
              <span>{resetFeedback}</span>
            </span>
          )}

          <button
            type="button"
            aria-pressed={isEditingOfficialRecord}
            onClick={onToggleEditOfficialRecord}
            className={cn(
              "h-[var(--control-h)] px-3 text-[12px] sm:text-[13px] border rounded-[var(--r-control)] font-medium flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors shrink-0",
              isEditingOfficialRecord
                ? "bg-amber-500/15 border-amber-500 text-amber-800 dark:text-amber-300"
                : "bg-[var(--surface)] hover:bg-[var(--sunken)] border-[var(--line-control)] text-[var(--text-2)] hover:text-[var(--text)]",
            )}
            title="تعديل درجات السجل يدوياً لحسابات خاصة أو قفل السجل للقراءة الرسمية"
          >
            <Pencil size={13} aria-hidden="true" />
            <span>
              {isEditingOfficialRecord
                ? "قفل السجل الرسمي"
                : "تعديل يدوي للسجل"}
            </span>
          </button>

          <button
            type="button"
            onClick={onRestoreOriginalGrades}
            className="h-[var(--control-h)] px-3 text-[12px] sm:text-[13px] bg-[var(--surface)] hover:bg-[var(--sunken)] border border-[var(--line-control)] hover:border-[var(--accent)] text-[var(--text-2)] hover:text-[var(--text)] rounded-[var(--r-control)] font-medium flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors shrink-0"
            title="إعادة درجات المساقات إلى درجاتها الأصلية المسحوبة من موقع الجامعة"
          >
            <RotateCcw
              size={13}
              aria-hidden="true"
              className={
                resetFeedback ? "animate-spin text-[var(--accent)]" : ""
              }
            />
            <span>إعادة العلامات للأصل</span>
          </button>
        </div>
      </div>

      {isEditingOfficialRecord && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
          <Info
            size={16}
            className="text-amber-700 dark:text-amber-400 shrink-0"
            aria-hidden="true"
          />
          <span>
            وضع التعديل اليدوي مفعل: تعديل العلامات هنا يغير السجل المحلي فقط.
            لمحاكاة درجاتك المستقبلية دون تعديل سجلك الفعلي، استخدم جدول "المعدل
            المتوقع" أعلاه.
          </span>
        </div>
      )}

      <div className="border border-[var(--line)] rounded-[var(--r-control)] overflow-hidden bg-[var(--surface)] shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse text-[12px] sm:text-[14px]">
            <thead className="bg-[var(--sunken)] border-b border-[var(--line-control)] text-[11px] sm:text-[12px] font-medium text-[var(--text-2)]">
              <tr>
                <th scope="col" className="p-2 sm:p-3 font-semibold">
                  المادة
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
                    العلامة الفعلية (0-100)
                  </span>
                  <span className="sm:hidden">العلامة</span>
                </th>
                <th
                  scope="col"
                  className="p-2 sm:p-3 font-semibold text-end w-12 sm:w-28"
                >
                  <span className="hidden sm:inline">النقاط</span>
                  <span className="sm:hidden">نقاط</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {existingCourses.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="p-6 sm:p-8 text-center text-[var(--text-2)] text-[12px] sm:text-[13px]"
                  >
                    لم يتم استيراد درجات أو مواد مجتازة بعد. استورد سجلك من
                    بوابة خضوري (Edugate) بالنسخ واللصق لعرض علاماتك تلقائياً.
                  </td>
                </tr>
              ) : (
                existingCourses.map((c) => {
                  const currentGrade = courseGrades[c.id];
                  const isRemedial = isRemedialCourse(c);
                  const isTransfer = currentGrade === -1;
                  const isFailed =
                    !isTransfer &&
                    (failedCourseIds.has(c.id) ||
                      (typeof currentGrade === "number" &&
                        currentGrade >= 0 &&
                        currentGrade < 50));

                  return (
                    <tr
                      key={c.id}
                      className="hover:bg-[var(--sunken)] transition-colors"
                    >
                      <td className="p-2 sm:p-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-[var(--text)] block text-[12px] sm:text-[13px] leading-tight">
                            {c.name}
                          </span>
                          {isFailed && (
                            <span className="px-1.5 py-0.5 text-[9px] sm:text-[10px] font-bold bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20 rounded">
                              راسب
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
                        {isTransfer ? (
                          <span className="inline-block px-2 py-1 text-[11px] sm:text-[12px] font-bold bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20 rounded-[var(--r-control)]">
                            ناجح
                          </span>
                        ) : isEditingOfficialRecord ? (
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={1}
                            placeholder="-"
                            value={
                              currentGrade !== undefined &&
                              currentGrade !== null
                                ? currentGrade
                                : ""
                            }
                            onChange={(e) =>
                              onGradeChange(c.id, e.target.value)
                            }
                            className={cn(
                              "h-[28px] w-[42px] sm:h-[32px] sm:w-[72px] mx-auto px-0.5 sm:px-2 text-center rounded-[var(--r-control)] bg-[var(--surface)] text-[var(--text)] text-[12px] sm:text-[14px] font-semibold border transition-all privacy-sensitive",
                              isFailed
                                ? "border-rose-500 text-rose-700 dark:text-rose-300"
                                : "border-[var(--line-control)]",
                              "focus:border-[var(--accent)] focus:outline-none tabular-nums shadow-sm",
                            )}
                            aria-label={`درجة مادة ${c.name}`}
                          />
                        ) : (
                          <div className="flex items-center justify-center gap-1.5 flex-wrap">
                            <span
                              className={cn(
                                "inline-block min-w-[36px] px-2 py-0.5 rounded-lg text-xs sm:text-sm font-bold tabular-nums border privacy-sensitive",
                                isFailed
                                  ? "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300"
                                  : typeof currentGrade === "number" &&
                                      currentGrade >= 85
                                    ? "bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300"
                                    : "bg-[var(--sunken)] border-[var(--line-control)] text-[var(--text)]",
                              )}
                            >
                              {typeof currentGrade === "number"
                                ? currentGrade
                                : "-"}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const target = Math.min(
                                  95,
                                  Math.max(75, (currentGrade || 40) + 20),
                                );
                                onSimulateRetake(c.id, target);
                              }}
                              className="px-2 py-1 rounded-lg text-[10px] sm:text-[11px] font-semibold bg-[var(--accent)]/10 text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition-all cursor-pointer shrink-0"
                              title="إضافة المادة للتوقع لمحاكاة أثر إعادتها على المعدل التراكمي دون تعديل السجل"
                            >
                              محاكاة الإعادة
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="p-2 sm:p-3 text-end tabular-nums text-[11px] sm:text-[13px] text-[var(--text-2)]">
                        {isRemedial ? (
                          <>
                            <span className="hidden sm:inline">
                              لا تدخل في المعدل
                            </span>
                            <span className="sm:hidden text-[10px]">
                              مستثنى
                            </span>
                          </>
                        ) : isTransfer ? (
                          <span className="text-[11px] text-emerald-800 dark:text-emerald-300 font-semibold">
                            غير نقطي
                          </span>
                        ) : typeof currentGrade === "number" &&
                          currentGrade > 0 ? (
                          <span
                            className="font-medium text-[var(--text)] privacy-sensitive"
                            dir="ltr"
                          >
                            {(currentGrade * c.credits).toFixed(0)}{" "}
                            <span className="hidden sm:inline">نقطة</span>
                          </span>
                        ) : (
                          "-"
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="p-3.5 border-t border-[var(--line)] bg-[var(--surface)] flex flex-wrap items-center justify-between gap-2 text-[13px] text-[var(--text-2)] tabular-nums">
          <span>
            الساعات المنجزة الفعلية:{" "}
            <strong className="font-semibold text-[var(--text)]">
              {earnedCredits}
            </strong>{" "}
            من أصل {effectiveTotalCredits} ساعة
          </span>
          <span>
            المعدل التراكمي الفعلي:{" "}
            <strong
              className="font-semibold text-[var(--text)] privacy-sensitive"
              dir="ltr"
            >
              {cumulativeGPA > 0 ? `${cumulativeGPA.toFixed(2)}%` : "0.00%"}
            </strong>
          </span>
        </div>
      </div>
    </section>
  );
};
