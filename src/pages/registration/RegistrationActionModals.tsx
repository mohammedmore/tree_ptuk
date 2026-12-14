import React, { useEffect, useId, useRef } from "react";
import {
  CalendarRange,
  Check,
  CheckCircle2,
  ListPlus,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Zap,
} from "lucide-react";
import type { PlanKey } from "../../core/semesterRegistration";
import { BaseModal } from "../../components/common/BaseModal";
import type { RegistrationCourse } from "./registrationHelpers";

export interface CompatibleElectivesModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: PlanKey;
  compatibleElectives: Array<{
    course: RegistrationCourse;
    compatibleSection: string;
    timeText: string;
  }>;
  onAddElective: (course: RegistrationCourse, section: string) => void;
}

export const CompatibleElectivesModal: React.FC<
  CompatibleElectivesModalProps
> = ({ isOpen, onClose, activeTab, compatibleElectives, onAddElective }) => (
  <BaseModal
    isOpen={isOpen}
    onClose={onClose}
    maxWidth="max-w-lg"
    dir="rtl"
    title={
      <span className="flex items-center gap-2 text-base font-bold text-[var(--text)]">
        <ListPlus
          size={18}
          className="text-amber-700 dark:text-amber-400"
          aria-hidden="true"
        />
        <span>مواد حرة واختيارية متوافقة دون تعارض</span>
      </span>
    }
    bodyClassName="p-4 sm:p-5 space-y-3 overflow-y-auto flex-1 text-xs custom-scrollbar"
  >
    <p className="text-[var(--text-2)] leading-relaxed">
      هذه المواد لم تدرسها بعد ولديها شعب متوافقة تماماً مع أوقات فراغ خطتك
      الحالية ({activeTab}):
    </p>

    {compatibleElectives.length === 0 ? (
      <div className="py-8 text-center text-xs text-[var(--text-2)]">
        لم يتم العثور على مواد اختيارية تطابق أوقات فراغ هذا الجدول حالياً.
      </div>
    ) : (
      <div className="divide-y divide-[var(--line)] border border-[var(--line)] rounded-[var(--r-surface)] overflow-hidden bg-[var(--surface)]">
        {compatibleElectives.map((item) => (
          <div
            key={item.course.id}
            className="p-3.5 flex items-center justify-between gap-3 hover:bg-[var(--sunken)]/30 transition-colors"
          >
            <div className="space-y-0.5">
              <span className="font-bold text-[var(--text)] block">
                {item.course.name}
              </span>
              <div className="text-[11px] text-[var(--text-2)]">
                شعبة {item.compatibleSection} • {item.timeText} •{" "}
                {item.course.credits} ساعات
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onAddElective(item.course, item.compatibleSection);
                onClose();
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[var(--accent)] text-[var(--text-on-accent)] hover:opacity-90 cursor-pointer flex items-center gap-1"
            >
              <Plus size={13} aria-hidden="true" />
              <span>إضافة للخطة</span>
            </button>
          </div>
        ))}
      </div>
    )}
  </BaseModal>
);

export interface ResetPlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  planTitle: string;
  selectedSemester: string;
  onRestoreRecommended: () => void;
  onRestoreSnapshot: () => void;
  onClearPlan: () => void;
}

export const ResetPlanModal: React.FC<ResetPlanModalProps> = ({
  isOpen,
  onClose,
  planTitle,
  selectedSemester,
  onRestoreRecommended,
  onRestoreSnapshot,
  onClearPlan,
}) => (
  <BaseModal
    isOpen={isOpen}
    onClose={onClose}
    maxWidth="max-w-md"
    dir="rtl"
    title={
      <span className="flex items-center gap-2 text-base font-bold text-[var(--text)]">
        <RotateCcw
          size={18}
          className="text-amber-700 dark:text-amber-400"
          aria-hidden="true"
        />
        <span>إعادة ضبط {planTitle}</span>
      </span>
    }
    bodyClassName="p-5 space-y-4 overflow-y-auto flex-1 custom-scrollbar"
  >
    <p className="text-xs text-[var(--text-2)] leading-relaxed">
      اختر نوع إعادة الضبط الذي ترغب بتطبيقه على هذه الخطة:
    </p>

    <div className="space-y-2.5">
      <button
        type="button"
        onClick={onRestoreRecommended}
        className="w-full p-3.5 rounded-[8px] border border-[var(--line)] hover:border-[var(--line-control)] bg-[var(--surface)] hover:bg-[var(--sunken)] text-right transition-all cursor-pointer flex items-start gap-3"
      >
        <CalendarRange
          size={18}
          className="text-[var(--text-2)] shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div>
          <span className="font-bold text-xs sm:text-sm text-[var(--text)] block">
            استعادة الخطة النموذجية لهذا الفصل
          </span>
          <span className="text-[11px] text-[var(--text-2)]">
            إدراج مواد الخطة النموذجية المطروحة لفصل ({selectedSemester})
            تلقائياً.
          </span>
        </div>
      </button>

      <button
        type="button"
        onClick={onRestoreSnapshot}
        className="w-full p-3.5 rounded-[var(--r-surface)] border border-[var(--line)] hover:border-emerald-600 bg-[var(--surface)] hover:bg-emerald-500/5 text-right transition-all cursor-pointer flex items-start gap-3"
      >
        <CheckCircle2
          size={18}
          className="text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div>
          <span className="font-bold text-xs sm:text-sm text-[var(--text)] block">
            استعادة آخر نسخة احتياطية محفوظة
          </span>
          <span className="text-[11px] text-[var(--text-2)]">
            استرجاع حالة الخطط من آخر نسخة محفوظة محلياً قبل التعديل أو الحذف.
          </span>
        </div>
      </button>

      <button
        type="button"
        onClick={onClearPlan}
        className="w-full p-3.5 rounded-[var(--r-surface)] border border-[var(--line)] hover:border-rose-600 bg-[var(--surface)] hover:bg-rose-500/5 text-right transition-all cursor-pointer flex items-start gap-3"
      >
        <Trash2
          size={18}
          className="text-rose-700 dark:text-rose-400 shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div>
          <span className="font-bold text-xs sm:text-sm text-[var(--text)] block">
            تفريغ كافة المواد (0 مواد)
          </span>
          <span className="text-[11px] text-[var(--text-2)]">
            مسح جميع المساقات في هذه الخطة للبدء من جديد.
          </span>
        </div>
      </button>
    </div>

    <div className="pt-2 flex justify-end">
      <button
        type="button"
        onClick={onClose}
        className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--sunken)] text-[var(--text-2)] hover:text-[var(--text)] cursor-pointer"
      >
        إلغاء
      </button>
    </div>
  </BaseModal>
);

export interface RenamePlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  planTitle: string;
  tempPlanTitle: string;
  onChangeTempTitle: (val: string) => void;
  onSave: () => void;
}

export const RenamePlanModal: React.FC<RenamePlanModalProps> = ({
  isOpen,
  onClose,
  planTitle,
  tempPlanTitle,
  onChangeTempTitle,
  onSave,
}) => {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [isOpen]);

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="max-w-sm"
      dir="rtl"
      title={
        <span className="flex items-center gap-2 text-base font-bold text-[var(--text)]">
          <Pencil
            size={18}
            className="text-[var(--text-2)]"
            aria-hidden="true"
          />
          <span>تخصيص اسم {planTitle}</span>
        </span>
      }
      bodyClassName="p-5 space-y-4 overflow-y-auto flex-1 custom-scrollbar"
    >
      <div className="space-y-1.5">
        <label
          htmlFor={inputId}
          className="text-xs text-[var(--text-2)] font-semibold block"
        >
          اكتب اسماً مخصصاً للخطة:
        </label>
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          value={tempPlanTitle}
          onChange={(e) => onChangeTempTitle(e.target.value)}
          placeholder="مثال: خطة الدوام الخفيف أو خطة تجنب الخميس"
          className="w-full h-10 px-3 rounded-xl bg-[var(--sunken)] border border-[var(--line-control)] text-[var(--text)] text-xs focus:outline-none focus:border-[var(--accent)] font-semibold"
        />
      </div>

      <div className="flex items-center justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--sunken)] text-[var(--text-2)] cursor-pointer"
        >
          إلغاء
        </button>
        <button
          type="button"
          onClick={onSave}
          className="px-4 py-2 rounded-xl text-xs font-bold bg-[var(--accent)] text-[var(--text-on-accent)] hover:opacity-90 cursor-pointer"
        >
          حفظ التسمية
        </button>
      </div>
    </BaseModal>
  );
};

export interface LiveAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentId: string;
  livePassword: string;
  onChangePassword: (val: string) => void;
  onConfirm: () => void;
}

export const LiveAuthModal: React.FC<LiveAuthModalProps> = ({
  isOpen,
  onClose,
  studentId,
  livePassword,
  onChangePassword,
  onConfirm,
}) => {
  const studentIdInputId = useId();
  const passwordInputId = useId();
  const passwordInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      requestAnimationFrame(() => passwordInputRef.current?.focus());
    }
  }, [isOpen]);

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="max-w-md"
      dir="rtl"
      title={
        <span className="flex items-center gap-2 text-base font-bold text-[var(--text)]">
          <Zap
            size={18}
            className="text-rose-700 dark:text-rose-400"
            aria-hidden="true"
          />
          <span>مصادقة التسجيل الإلكتروني الرسمي</span>
        </span>
      }
      bodyClassName="p-5 space-y-4 overflow-y-auto flex-1 custom-scrollbar"
    >
      <div className="p-3 rounded-[var(--r-surface)] bg-rose-500/10 border border-rose-500/25 text-xs text-[var(--text-2)] leading-relaxed space-y-1">
        <span className="font-bold text-rose-700 dark:text-rose-300 block">
          تأكيد الاتصال برابط بوابة خضوري:
          https://edugate.ptuk.edu.ps/student/onlineRegistration
        </span>
        <p>
          سيتم استخدام كلمة المرور في جلسة مشفرة ومؤقتة لإرسال طلبات إضافة الشُعب
          مباشرة إلى بوابة Edugate. لا يتم تخزين كلمة المرور في أي قاعدة بيانات.
        </p>
      </div>

      <div className="space-y-3 text-xs">
        <div className="space-y-1">
          <label
            htmlFor={studentIdInputId}
            className="text-[var(--text-2)] font-semibold block"
          >
            الرقم الجامعي:
          </label>
          <input
            id={studentIdInputId}
            type="text"
            value={studentId}
            disabled
            className="w-full h-10 px-3 rounded-xl bg-[var(--sunken)] border border-[var(--line-control)] text-[var(--text)] font-mono text-xs opacity-75 cursor-not-allowed"
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor={passwordInputId}
            className="text-[var(--text-2)] font-semibold block"
          >
            كلمة مرور بوابة Edugate:
          </label>
          <input
            ref={passwordInputRef}
            id={passwordInputId}
            type="password"
            value={livePassword}
            onChange={(e) => onChangePassword(e.target.value)}
            placeholder="أدخل كلمة المرور الخاصة ببوابة الجامعة"
            className="w-full h-10 px-3 rounded-xl bg-[var(--sunken)] border border-[var(--line-control)] text-[var(--text)] text-xs focus:outline-none focus:border-rose-500 font-mono"
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--line)]">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--sunken)] text-[var(--text-2)] hover:text-[var(--text)] cursor-pointer"
        >
          إلغاء
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer flex items-center gap-1.5"
        >
          <Check size={14} aria-hidden="true" />
          <span>تأكيد واعتماد الجلسة</span>
        </button>
      </div>
    </BaseModal>
  );
};
