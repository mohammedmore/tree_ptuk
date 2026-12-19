import React from "react";
import { Calculator } from "lucide-react";
import type { Course } from "../../data";
import { BaseModal } from "../../components/common/BaseModal";

interface GpaImpactModalProps {
  course: Course | null;
  onClose: () => void;
  currentComputedGpa: number;
  gradedAttemptedCredits: number;
  customGrade: number;
  onChangeCustomGrade: (grade: number) => void;
  calculateImpact: (
    courseCredits: number,
    expectedGrade: number,
    courseId?: string,
  ) => { newGpa: number; diff: number };
}

export const GpaImpactModal: React.FC<GpaImpactModalProps> = ({
  course,
  onClose,
  currentComputedGpa,
  gradedAttemptedCredits,
  customGrade,
  onChangeCustomGrade,
  calculateImpact,
}) => {
  return (
    <BaseModal
      isOpen={Boolean(course)}
      onClose={onClose}
      dir="rtl"
      maxWidth="max-w-md"
      title={
        course ? (
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[8px] bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <Calculator size={16} aria-hidden="true" />
            </div>
            <div>
              <span className="text-[15px] font-bold text-[var(--text)] block">
                حاسبة أثر المادة على المعدل
              </span>
              <span className="text-[12px] text-[var(--text-2)] font-mono font-normal block">
                {course.name} ({course.credits} ساعات معتمدة)
              </span>
            </div>
          </div>
        ) : undefined
      }
    >
      {course && (
        <>
          <div className="p-5 space-y-4 text-xs">
            <div className="p-3 bg-[var(--sunken)] rounded-[8px] border border-[var(--line)] flex items-center justify-between">
              <div>
                <span className="text-[11px] text-[var(--text-2)] block">
                  معدلك التراكمي الحالي
                </span>
                <span className="text-base font-extrabold text-[var(--text)] font-mono">
                  {currentComputedGpa.toFixed(1)}%
                </span>
              </div>
              <div className="text-left">
                <span className="text-[11px] text-[var(--text-2)] block">
                  الساعات المقطوعة المحتسبة بالمعدل
                </span>
                <span className="text-base font-extrabold text-[var(--text)] font-mono">
                  {gradedAttemptedCredits} ساعة
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <span className="font-bold text-[var(--text)] block text-[13px]">
                التوقعات السريعة للمعدل التراكمي الجديد:
              </span>
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  {
                    grade: 95,
                    label: "علامة 95 (امتياز)",
                    boxClass:
                      "border-[var(--accent)]/30 bg-[var(--accent-soft)]",
                    textClass: "text-[var(--accent)]",
                  },
                  {
                    grade: 85,
                    label: "علامة 85 (جيد جداً)",
                    boxClass: "border-[var(--line)] bg-[var(--sunken)]",
                    textClass: "text-[var(--text)]",
                  },
                  {
                    grade: 75,
                    label: "علامة 75 (جيد)",
                    boxClass: "border-[var(--warn)]/30 bg-[var(--warn-soft)]",
                    textClass: "text-[var(--warn)]",
                  },
                ].map((preset) => {
                  const { newGpa, diff } = calculateImpact(
                    course.credits,
                    preset.grade,
                    course.id,
                  );
                  return (
                    <div
                      key={preset.grade}
                      className={`p-2.5 rounded-[8px] border ${preset.boxClass}`}
                    >
                      <span
                        className={`text-[10px] font-bold block ${preset.textClass}`}
                      >
                        {preset.label}
                      </span>
                      <span
                        className={`text-sm font-black font-mono ${preset.textClass}`}
                      >
                        {newGpa}%
                      </span>
                      <span
                        className={`text-[10px] font-mono font-bold block ${preset.textClass}`}
                      >
                        {diff >= 0 ? `+${diff}` : diff}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="p-3.5 bg-[var(--surface)] border border-[var(--line)] rounded-[8px] space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="courses-gpa-impact-slider"
                  className="font-bold text-[var(--text)]"
                >
                  جرّب علامة متوقعة أخرى:
                </label>
                <span className="font-black text-[var(--accent)] text-sm font-mono">
                  {customGrade}%
                </span>
              </div>
              <input
                id="courses-gpa-impact-slider"
                type="range"
                min="50"
                max="100"
                value={customGrade}
                onChange={(e) =>
                  onChangeCustomGrade(parseInt(e.target.value, 10))
                }
                className="w-full accent-[var(--accent)] cursor-pointer"
              />
              {(() => {
                const { newGpa, diff } = calculateImpact(
                  course.credits,
                  customGrade,
                  course.id,
                );
                return (
                  <div className="pt-2 border-t border-[var(--line)] flex items-center justify-between text-xs">
                    <span className="text-[var(--text-2)]">
                      المعدل التراكمي المتوقع:
                    </span>
                    <span className="font-bold text-[var(--text)] font-mono">
                      {newGpa}%{" "}
                      <span
                        className={
                          diff >= 0
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-rose-700 dark:text-rose-400"
                        }
                      >
                        ({diff >= 0 ? `+${diff}` : diff})
                      </span>
                    </span>
                  </div>
                );
              })()}
            </div>
          </div>

          <div className="px-5 py-3 border-t border-[var(--line)] bg-[var(--sunken)] flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-[var(--r-control)] text-xs font-bold bg-[var(--accent)] text-[var(--text-on-accent)] cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        </>
      )}
    </BaseModal>
  );
};
