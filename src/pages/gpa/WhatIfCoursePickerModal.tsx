import React, { useEffect, useRef } from "react";
import { Search, X } from "lucide-react";
import type { Course } from "../../data";
import { BaseModal } from "../../components/common/BaseModal";

interface WhatIfCoursePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  searchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  groupedCourses: Array<[string, Course[]]>;
  completedCourses: ReadonlySet<string>;
  failedCourseIds: ReadonlySet<string>;
  courseGrades: Record<string, number>;
  onSelectCourse: (courseId: string, defaultGrade: number) => void;
}

export const WhatIfCoursePickerModal: React.FC<
  WhatIfCoursePickerModalProps
> = ({
  isOpen,
  onClose,
  searchQuery,
  onChangeSearchQuery,
  groupedCourses,
  completedCourses,
  failedCourseIds,
  courseGrades,
  onSelectCourse,
}) => {
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [isOpen]);

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      dir="rtl"
      maxWidth="max-w-[480px]"
      title="اختر مادة لإضافتها للتوقع"
      bodyClassName="flex flex-col flex-1 min-h-0 overflow-hidden"
    >
      <div className="shrink-0 p-3 sm:p-3.5 border-b border-[var(--line-control)] bg-[var(--sunken)]">
        <div className="relative">
          <Search
            size={15}
            aria-hidden="true"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-2)] pointer-events-none"
          />
          <input
            ref={searchInputRef}
            type="text"
            aria-label="ابحث باسم المادة أو رقمها لإضافتها للتوقع"
            value={searchQuery}
            onChange={(e) => onChangeSearchQuery(e.target.value)}
            placeholder="ابحث باسم المادة أو رقمها..."
            className="w-full h-9 pr-8 pl-8 rounded-lg bg-[var(--surface)] border border-[var(--line-control)] text-[16px] sm:text-xs text-[var(--text)] placeholder:text-[var(--text-2)] placeholder:text-xs outline-none focus:border-[var(--accent)]"
            autoComplete="off"
            spellCheck={false}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onChangeSearchQuery("")}
              aria-label="مسح البحث"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-2)] hover:text-[var(--text)] cursor-pointer text-xs"
            >
              <X size={13} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 max-h-[60vh] overflow-y-auto p-2 space-y-3 overscroll-contain">
        {groupedCourses.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--text-2)]">
            {searchQuery
              ? "لا توجد مواد مطابقة للبحث."
              : "تمت إضافة جميع المواد المتاحة للتوقع."}
          </div>
        ) : (
          groupedCourses.map(([categoryName, catCourses]) => (
            <div key={categoryName} className="space-y-1">
              <div className="px-2 py-1 text-[11px] font-bold text-[var(--text-2)] bg-[var(--sunken)] rounded-md flex items-center justify-between sticky top-0 z-10 backdrop-blur-md">
                <span>{categoryName}</span>
                <span className="text-[10px] text-[var(--text-2)] tabular-nums">
                  {catCourses.length}
                </span>
              </div>
              <div className="space-y-0.5">
                {catCourses.map((c) => {
                  const grade = courseGrades[c.id];
                  const isFailed =
                    failedCourseIds.has(c.id) ||
                    (typeof grade === "number" && grade >= 0 && grade < 50);
                  const isCompletedGraded =
                    completedCourses.has(c.id) && !isFailed;
                  const isRetakeCandidate =
                    isFailed ||
                    isCompletedGraded ||
                    (typeof grade === "number" && grade >= 0);

                  const suggestedGrade = isRetakeCandidate
                    ? Math.min(
                        95,
                        Math.max(
                          75,
                          (typeof grade === "number" && grade >= 0
                            ? grade
                            : 40) + 20,
                        ),
                      )
                    : 75;

                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        onSelectCourse(c.id, suggestedGrade);
                        onClose();
                      }}
                      className="w-full px-2.5 py-2 rounded-lg text-right flex items-center justify-between gap-2 hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] group transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[12px] font-semibold text-[var(--text)] group-hover:text-[var(--accent)] truncate">
                            {c.name}
                          </span>
                          {isFailed ? (
                            <span className="px-1.5 py-0.2 text-[9.5px] font-bold rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/25 shrink-0">
                              إعادة مساق (راسب
                              {typeof grade === "number" && grade >= 0
                                ? ` · ${grade}`
                                : ""}
                              )
                            </span>
                          ) : isRetakeCandidate ? (
                            <span className="px-1.5 py-0.2 text-[9.5px] font-bold rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/25 shrink-0">
                              إعادة مساق (الحالية:{" "}
                              {typeof grade === "number" && grade >= 0
                                ? grade
                                : "منجز"}
                              )
                            </span>
                          ) : null}
                        </div>
                        <span className="text-[10px] text-[var(--text-2)] font-mono tabular-nums block">
                          {c.id}
                        </span>
                      </div>
                      <span className="text-[11px] font-bold text-[var(--text-2)] shrink-0 bg-[var(--sunken)] px-1.5 py-0.5 rounded">
                        {c.credits} س
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </BaseModal>
  );
};
