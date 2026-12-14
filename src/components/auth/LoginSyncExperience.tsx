import React, { useState, useEffect, useRef } from "react";
import SyncPipelineRadar, {
  SYNC_PIPELINE_STEPS,
  type SyncStageId,
} from "./SyncPipelineRadar";
import { UI_COPY } from "../../constants/uiCopy";
import { CheckCircle2, ArrowLeft, Gamepad2, Loader2 } from "lucide-react";

const CampusRunnerGame = React.lazy(() => import("./CampusRunnerGame"));

interface LoginSyncExperienceProps {
  studentId: string;
  stage?: SyncStageId;
  isSuccess?: boolean;
  errorMessage?: string | null;
  onCancel?: () => void;
  onRetry?: () => void;
  onProceedToPlanner?: () => void;
}

const STAGE_INDEX_MAP: Record<SyncStageId, number> = {
  verify: 0,
  record: 1,
  plan: 2,
  ready: 3,
};

export const LoginSyncExperience: React.FC<LoginSyncExperienceProps> = ({
  studentId: _studentId,
  stage = "verify",
  isSuccess = false,
  errorMessage = null,
  onCancel,
  onRetry,
  onProceedToPlanner,
}) => {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [showGame, setShowGame] = useState(false);
  const [hasInteractedWithGame, setHasInteractedWithGame] = useState(false);
  const [showSuccessNotice, setShowSuccessNotice] = useState(false);
  const [modalCountdown, setModalCountdown] = useState(3);
  const autoRedirectTriggeredRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const handleUserPlayed = () => {
    setHasInteractedWithGame(true);
  };

  // If student did not open/play the optional waiting game, enter immediately upon completion.
  useEffect(() => {
    if (
      isSuccess &&
      !hasInteractedWithGame &&
      !showGame &&
      onProceedToPlanner &&
      !autoRedirectTriggeredRef.current
    ) {
      autoRedirectTriggeredRef.current = true;
      onProceedToPlanner();
    }
  }, [isSuccess, hasInteractedWithGame, showGame, onProceedToPlanner]);

  useEffect(() => {
    if (isSuccess && (hasInteractedWithGame || showGame)) {
      setShowSuccessNotice(true);
      setModalCountdown(3);
    }
  }, [isSuccess, hasInteractedWithGame, showGame]);

  useEffect(() => {
    if (!showSuccessNotice || !onProceedToPlanner) return;
    if (modalCountdown <= 0) {
      onProceedToPlanner();
      return;
    }
    const timer = setTimeout(() => {
      setModalCountdown((prev) => prev - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [showSuccessNotice, modalCountdown, onProceedToPlanner]);

  // Elapsed seconds timer (stops on success or error)
  useEffect(() => {
    if (isSuccess || errorMessage) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }
    timerRef.current = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isSuccess, errorMessage]);

  const activeStepIndex = isSuccess
    ? SYNC_PIPELINE_STEPS.length - 1
    : (STAGE_INDEX_MAP[stage] ?? 0);

  const statusMessage = isSuccess
    ? UI_COPY.syncDone
    : errorMessage
      ? errorMessage
      : elapsedSeconds >= 20
        ? "بوابة الجامعة تستغرق وقتاً إضافياً للاستجابة؛ نواصل جلب سجلك الأكاديمي..."
        : (SYNC_PIPELINE_STEPS[activeStepIndex]?.shortDesc ??
          "جاري الاتصال ببوابة خضوري (Edugate)...");

  return (
    <div
      dir="rtl"
      className="w-full flex-1 flex flex-col justify-start gap-3 select-none relative"
      role="region"
      aria-label="حالة مزامنة الحساب الأكاديمي"
    >
      <SyncPipelineRadar
        elapsedSeconds={elapsedSeconds}
        activeStepIndex={activeStepIndex}
        statusMessage={statusMessage}
        isSuccess={isSuccess}
        errorMessage={errorMessage}
        onCancel={onCancel}
        onRetry={onRetry}
        onProceedToPlanner={onProceedToPlanner}
      />

      {showSuccessNotice && (
        <section
          role="status"
          aria-live="polite"
          className="w-full p-3.5 sm:p-4 rounded-[var(--r-surface)] bg-[var(--surface)] border border-[var(--accent)] shrink-0"
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-[var(--r-control)] bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <CheckCircle2 size={20} />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm sm:text-base font-bold text-[var(--text)] m-0">
                {UI_COPY.syncDone}
              </h2>
              <p className="text-xs sm:text-[13px] text-[var(--text-2)] leading-relaxed mt-1 mb-0">
                اكتمل التحقق من المواد المجتازة والمعدل والخطة الدراسية. يمكنك
                الانتقال للمخطط الآن.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onProceedToPlanner}
                  className="h-9 px-3.5 rounded-[var(--r-control)] bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <span>الانتقال إلى المخطط</span>
                  <ArrowLeft size={15} />
                </button>
                <span className="text-[11px] text-[var(--text-3)] tabular-nums">
                  انتقال تلقائي خلال {modalCountdown} ثوانٍ
                </span>
                {showGame && (
                  <button
                    type="button"
                    onClick={() => setShowSuccessNotice(false)}
                    className="mr-auto px-2 py-1 text-[11px] text-[var(--text-2)] hover:text-[var(--text)] rounded-[var(--r-control)] cursor-pointer"
                  >
                    متابعة اللعب
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {!errorMessage && (
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowGame((prev) => !prev)}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--r-control)] border border-[var(--line-control)] bg-[var(--surface)] hover:bg-[var(--sunken)] text-xs font-medium text-[var(--text-2)] hover:text-[var(--text)] transition-colors cursor-pointer"
          >
            <Gamepad2 size={14} aria-hidden="true" />
            <span>
              {showGame ? UI_COPY.hideWaitingGame : UI_COPY.playWhileWaiting}
            </span>
          </button>

          {isSuccess && onProceedToPlanner && !showSuccessNotice && (
            <button
              type="button"
              onClick={onProceedToPlanner}
              className="mr-auto h-9 px-4 rounded-[var(--r-control)] bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <span>الانتقال إلى المخطط</span>
              <ArrowLeft size={14} />
            </button>
          )}
        </div>
      )}

      {showGame && (
        <div className="hidden md:flex w-full flex-1 min-h-[180px] flex-col justify-end overflow-hidden">
          <React.Suspense
            fallback={
              <div className="w-full h-[180px] rounded-[var(--r-surface)] border border-[var(--line)] bg-[var(--surface)] flex items-center justify-center gap-2 text-xs text-[var(--text-2)]">
                <Loader2 size={15} className="animate-spin" />
                <span>جاري تحميل لعبة الانتظار...</span>
              </div>
            }
          >
            <CampusRunnerGame
              isSuccess={isSuccess}
              onProceedToPlanner={onProceedToPlanner}
              onUserPlayed={handleUserPlayed}
            />
          </React.Suspense>
        </div>
      )}
    </div>
  );
};

export default LoginSyncExperience;
