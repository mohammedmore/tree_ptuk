import React from "react";
import type { ScheduleEntry } from "../../data";
import type { UnscheduledOnlineItem } from "./scheduleUtils";

interface OnlineCoursesPanelProps {
  items: UnscheduledOnlineItem[];
  onSelectEntry: (details: {
    courseName: string;
    courseId: string;
    entry: ScheduleEntry;
  }) => void;
}

export const OnlineCoursesPanel: React.FC<OnlineCoursesPanelProps> = ({
  items,
  onSelectEntry,
}) => {
  if (items.length === 0) return null;

  return (
    <div className="mx-4 sm:mx-6 mb-6 bg-[var(--surface)] border border-[var(--line)] rounded-[var(--r-surface)] p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
          <h3 className="text-[14px] font-bold text-[var(--text)] m-0">
            المحاضرات الإلكترونية والمسجلة (بدون تعارض قاعات وجاهية)
          </h3>
        </div>
        <span className="text-[11.5px] font-mono text-[var(--text-2)] tabular-nums">
          {items.length} مواد
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
        {items.map((item) => (
          <button
            key={item.rawCourseId}
            type="button"
            data-course-id={item.courseId}
            data-section={item.entry.section}
            aria-label={`${item.courseName} شعبة ${item.entry.section || ""}`}
            onClick={() =>
              onSelectEntry({
                courseName: item.courseName,
                courseId: item.courseId,
                entry: item.entry,
              })
            }
            className="text-right p-3 rounded-[var(--r-control)] bg-[var(--sunken)]/50 border border-[var(--line-control)] hover:border-[var(--accent)] transition-all cursor-pointer flex flex-col justify-between space-y-2 group"
          >
            <div className="w-full">
              <div className="flex items-center justify-between gap-1">
                <span className="font-bold text-[13px] text-[var(--text)] truncate group-hover:text-[var(--accent)] transition-colors">
                  {item.courseName}
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--line)] text-[var(--text-2)] font-semibold shrink-0">
                  شعبة {item.entry.section || "—"}
                </span>
              </div>
              <span className="text-[11px] font-mono text-[var(--text-2)] block mt-0.5">
                {item.courseId}
              </span>
            </div>

            <div className="w-full flex items-center justify-between text-[11px] text-[var(--text-2)] border-t border-[var(--line)]/60 pt-2">
              <span className="truncate max-w-[60%]">
                د. {item.entry.instructor || "غير محدد"}
              </span>
              <span className="text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                {item.entry.room
                  ? `قاعة ${item.entry.room} (عن بعد)`
                  : "تعليم إلكتروني"}
              </span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
