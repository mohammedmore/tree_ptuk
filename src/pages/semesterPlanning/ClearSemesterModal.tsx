import React from "react";
import { Trash2 } from "lucide-react";
import { BaseModal } from "../../components/common/BaseModal";

interface ClearSemesterModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeSemester: string;
  onConfirmClear: () => void;
}

export const ClearSemesterModal: React.FC<ClearSemesterModalProps> = ({
  isOpen,
  onClose,
  activeSemester,
  onConfirmClear,
}) => {
  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="max-w-sm"
      dir="rtl"
      hideCloseButton
      ariaLabel="تفريغ مساقات الفصل"
      bodyClassName="p-5 space-y-4"
    >
      <div className="flex items-center gap-2.5 text-rose-700 dark:text-rose-300">
        <div className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/20 shrink-0">
          <Trash2 size={20} aria-hidden="true" />
        </div>
        <h2 className="font-bold text-[16px] text-[var(--text)] m-0">
          تفريغ مساقات الفصل
        </h2>
      </div>
      <p className="text-[13px] text-[var(--text-2)] leading-relaxed m-0">
        هل أنت متأكد من رغبتك في تفريغ مواد فصل (
        <span className="font-semibold text-[var(--text)]">
          {activeSemester}
        </span>
        )؟ سيتم حذف جميع المساقات المخططة في هذا الفصل.
      </p>
      <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--line)]">
        <button
          type="button"
          onClick={onClose}
          className="px-3.5 py-2 text-[13px] font-medium rounded-[var(--r-control)] border border-[var(--line-control)] text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--sunken)] transition-colors cursor-pointer"
        >
          إلغاء
        </button>
        <button
          type="button"
          onClick={onConfirmClear}
          className="px-4 py-2 text-[13px] font-semibold rounded-[var(--r-control)] bg-rose-700 hover:bg-rose-800 text-white transition-colors cursor-pointer"
        >
          تأكيد التفريغ
        </button>
      </div>
    </BaseModal>
  );
};
