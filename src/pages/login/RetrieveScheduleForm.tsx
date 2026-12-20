import React from "react";
import { cn } from "../../utils";

interface RetrieveScheduleFormProps {
  retrieveInputRef: React.RefObject<HTMLInputElement | null>;
  retrieveCode: string;
  setRetrieveCode: (val: string) => void;
  retrieveError: string;
  setRetrieveError: (val: string) => void;
  isRetrieving: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onBack: () => void;
}

export const RetrieveScheduleForm: React.FC<RetrieveScheduleFormProps> = ({
  retrieveInputRef,
  retrieveCode,
  setRetrieveCode,
  retrieveError,
  setRetrieveError,
  isRetrieving,
  onSubmit,
  onBack,
}) => {
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-[var(--s-4)]">
      <div>
        <label
          htmlFor="retrieve-code-input"
          className="block text-[13px] font-medium text-[var(--text-2)] mb-1.5"
        >
          الرمز السري للخطة المسترجعة
        </label>
        <input
          ref={retrieveInputRef}
          id="retrieve-code-input"
          type="text"
          dir="ltr"
          placeholder="ABCD-1234"
          aria-invalid={Boolean(retrieveError)}
          aria-describedby={retrieveError ? "retrieve-code-error" : undefined}
          value={retrieveCode}
          onChange={(e) => {
            setRetrieveCode(e.target.value);
            if (retrieveError) setRetrieveError("");
          }}
          disabled={isRetrieving}
          className={cn(
            "w-full h-[var(--control-h)] px-3 rounded-[var(--r-control)] bg-[var(--surface)] text-[var(--text)] text-[15px] border box-border focus:outline-none focus:ring-2 focus:ring-[var(--accent)] uppercase font-mono tracking-wider",
            retrieveError
              ? "border-[var(--danger)]"
              : "border-[var(--line-control)]",
          )}
        />
        {retrieveError && (
          <p
            id="retrieve-code-error"
            role="alert"
            className="mt-1 text-[13px] text-[var(--danger)] m-0 font-medium"
          >
            {retrieveError}
          </p>
        )}
      </div>
      <button
        type="submit"
        disabled={isRetrieving || !retrieveCode.trim()}
        aria-busy={isRetrieving}
        className="w-full h-[var(--control-h)] px-4 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-medium text-[15px] rounded-[var(--r-control)] transition-colors cursor-pointer flex items-center justify-center disabled:opacity-60"
      >
        {isRetrieving ? "جارٍ الاسترجاع …" : "استرجاع الخطة"}
      </button>
      <button
        type="button"
        onClick={onBack}
        className="w-full text-center text-[13px] text-[var(--text-2)] hover:text-[var(--text)] hover:underline p-1 bg-transparent border-0 cursor-pointer"
      >
        إلغاء والعودة لبيانات الدخول
      </button>
    </form>
  );
};
