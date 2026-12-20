import React, { useRef } from "react";
import { GitFork } from "lucide-react";
import { BaseModal } from "../common/BaseModal";

export interface ScenarioSaveModalProps {
  isOpen: boolean;
  onClose: () => void;
  scenarioName: string;
  setScenarioName: (name: string) => void;
  onConfirmSave: () => void;
}

export const ScenarioSaveModal: React.FC<ScenarioSaveModalProps> = ({
  isOpen,
  onClose,
  scenarioName,
  setScenarioName,
  onConfirmSave,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="max-w-sm"
      dir="rtl"
      ariaLabel="حفظ كسيناريو جديد"
      initialFocusRef={inputRef}
      hideCloseButton
      bodyClassName="p-5 space-y-4"
    >
      <div className="flex items-center gap-2.5 text-[var(--accent)]">
        <div className="p-2 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/30 shrink-0">
          <GitFork size={20} aria-hidden="true" />
        </div>
        <div>
          <h2 className="font-bold text-[16px] text-[var(--text)] m-0">
            حفظ كسيناريو جديد
          </h2>
          <p className="text-[12px] text-[var(--text-2)] m-0">
            إنشاء مسار خطة بديلة للرجوع إليه لاحقاً
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="scenario-name-input"
          className="block text-[12px] font-medium text-[var(--text-2)]"
        >
          اسم السيناريو:
        </label>
        <input
          ref={inputRef}
          id="scenario-name-input"
          type="text"
          value={scenarioName}
          onChange={(e) => setScenarioName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onConfirmSave();
            }
          }}
          placeholder="مثلاً: خطة 4 سنوات مع صيفي"
          className="w-full h-[38px] px-3 text-[13px] bg-[var(--bg)] border border-[var(--line-control)] rounded-[var(--r-control)] text-[var(--text)] placeholder:text-[var(--text-2)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
        />
      </div>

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
          disabled={!scenarioName.trim()}
          onClick={onConfirmSave}
          className="px-4 py-2 text-[13px] font-semibold rounded-[var(--r-control)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] transition-colors cursor-pointer disabled:opacity-50"
        >
          حفظ السيناريو
        </button>
      </div>
    </BaseModal>
  );
};
