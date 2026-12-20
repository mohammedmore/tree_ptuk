import React from "react";
import { Calendar, LayoutGrid, ArrowLeftRight } from "lucide-react";
import { UI_COPY } from "../../constants/uiCopy";
import type { ScheduleEntry } from "../../data";
import type { MultiBlockScheduleEntry } from "../../core/sectionSwap";
import { BaseModal } from "../../components/common/BaseModal";

interface SectionDetailsModalProps {
  details: {
    courseName: string;
    courseId: string;
    entry: ScheduleEntry;
  } | null;
  onClose: () => void;
  onOpenDoctorSchedule: (doctorName: string) => void;
  onOpenSolver: () => void;
  onRemoveCourse: (courseId: string) => void;
  onOpenSwapModal: (target: {
    courseId: string;
    courseName: string;
    currentSection: string;
  }) => void;
}

export const SectionDetailsModal: React.FC<SectionDetailsModalProps> = ({
  details,
  onClose,
  onOpenDoctorSchedule,
  onOpenSolver,
  onRemoveCourse,
  onOpenSwapModal,
}) => {
  const multi = details?.entry as MultiBlockScheduleEntry | undefined;
  const blocks =
    Array.isArray(multi?.blocks) && multi.blocks.length > 0
      ? multi.blocks
      : null;

  return (
    <BaseModal
      isOpen={Boolean(details)}
      onClose={onClose}
      dir="rtl"
      maxWidth="max-w-md"
      ariaLabel="تفاصيل المحاضرة والشعبة"
      title={
        details ? (
          <div>
            <span className="text-[18px] font-semibold text-[var(--text)] block">
              {details.courseName}
            </span>
            <span className="text-[13px] text-[var(--text-2)] tabular-nums font-normal block">
              {details.courseId}
            </span>
          </div>
        ) : undefined
      }
    >
      {details && (
        <div className="p-5 space-y-4">
          <div className="space-y-2 text-[14px]">
            <div className="flex justify-between">
              <span className="text-[var(--text-2)]">الشعبة:</span>
              <span className="font-medium tabular-nums">
                {details.entry.section || "—"}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-[var(--text-2)]">المحاضر:</span>
              <div className="flex items-center gap-1.5">
                <span className="font-medium">
                  {details.entry.instructor || "غير محدد"}
                </span>
                {details.entry.instructor &&
                  details.entry.instructor !== "غير محدد" && (
                    <button
                      type="button"
                      onClick={() => {
                        const doc = details.entry.instructor!;
                        onClose();
                        onOpenDoctorSchedule(doc);
                      }}
                      className="text-[11px] text-indigo-700 dark:text-indigo-300 hover:underline flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-500/10 cursor-pointer transition-colors"
                      title="عرض جدول هذا الدكتور الأسبوعي"
                    >
                      <Calendar size={11} aria-hidden="true" />
                      <span>جدول الدكتور</span>
                    </button>
                  )}
              </div>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-2)]">القاعة:</span>
              <span className="font-medium">
                {details.entry.room || details.entry.location || "—"}
              </span>
            </div>
            {blocks ? (
              <div className="flex justify-between items-start gap-2">
                <span className="text-[var(--text-2)] shrink-0">الأوقات:</span>
                <div className="space-y-1 text-left">
                  {blocks.map((b, idx) => (
                    <div
                      key={idx}
                      className="text-[12.5px] font-medium tabular-nums"
                    >
                      <span>{(b.days || []).join("، ")}</span>{" "}
                      <span dir="ltr">
                        ({b.startTime ?? b.start} - {b.endTime ?? b.end})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex justify-between">
                <span className="text-[var(--text-2)]">التوقيت:</span>
                <span dir="ltr" className="font-medium tabular-nums">
                  {details.entry.startTime} - {details.entry.endTime}
                </span>
              </div>
            )}
          </div>

          <div className="pt-2 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSolver();
              }}
              className="w-full min-h-[var(--control-h)] px-4 bg-[var(--accent)] text-[var(--text-on-accent)] hover:opacity-90 font-medium text-[14px] rounded-[var(--r-control)] transition-opacity cursor-pointer flex items-center justify-center gap-2"
            >
              <LayoutGrid size={16} aria-hidden="true" />
              <span>{UI_COPY.changeSectionViaGenerator}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onRemoveCourse(details.courseId);
                onClose();
              }}
              className="w-full min-h-[var(--control-h)] px-4 text-[var(--danger)] hover:bg-[var(--danger-soft)] font-medium text-[14px] rounded-[var(--r-control)] border border-[var(--line-control)] transition-colors cursor-pointer"
            >
              إزالة من الجدول
            </button>
            <button
              type="button"
              onClick={() => {
                const cId = details.courseId;
                const cName = details.courseName;
                const cSec = String(details.entry.section || "");
                onClose();
                onOpenSwapModal({
                  courseId: cId,
                  courseName: cName,
                  currentSection: cSec,
                });
              }}
              className="w-full min-h-[var(--control-h)] px-4 bg-[var(--sunken)] hover:bg-[var(--line-control)]/30 text-[var(--text)] font-semibold text-[13.5px] rounded-[var(--r-control)] border border-[var(--line-control)] transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <ArrowLeftRight
                size={15}
                aria-hidden="true"
                className="text-indigo-700 dark:text-indigo-400"
              />
              <span>استبدال الشعبة (شعب بديلة خالية من التعارض)</span>
            </button>
          </div>
        </div>
      )}
    </BaseModal>
  );
};
