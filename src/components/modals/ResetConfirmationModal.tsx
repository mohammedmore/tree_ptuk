import React from "react";
import { BaseModal } from "../common/BaseModal";

interface ResetConfirmationModalProps {
  showResetConfirm: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export const ResetConfirmationModal: React.FC<ResetConfirmationModalProps> = ({
  showResetConfirm,
  onClose,
  onConfirm,
}) => {
  return (
    <BaseModal
      isOpen={showResetConfirm}
      onClose={onClose}
      title="إعادة ضبط الخطة"
      maxWidth="max-w-[420px]"
      dir="rtl"
    >
      <div className="p-5 sm:p-6">
        <p className="text-[15px] text-[var(--text-2)] leading-normal mb-6">
          ستُحذف جميع المواد المنجزة، والمواد المخطط لها، والعلامات المتوقعة،
          والجدول الأسبوعي. لا يمكن التراجع عن هذا الإجراء.
        </p>
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[var(--control-h)] px-4 bg-transparent border border-[var(--line-control)] text-[var(--text)] rounded-[var(--r-control)] font-medium text-[15px] hover:bg-[var(--sunken)] transition-colors cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className="min-h-[var(--control-h)] px-4 bg-[var(--danger)] hover:opacity-90 text-[var(--text-on-accent)] rounded-[var(--r-control)] font-medium text-[15px] transition-colors cursor-pointer"
          >
            إعادة الضبط
          </button>
        </div>
      </div>
    </BaseModal>
  );
};

export default ResetConfirmationModal;
