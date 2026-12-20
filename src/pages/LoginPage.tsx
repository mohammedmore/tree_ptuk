import React, { useState, useRef } from "react";
import { AlertCircle, Lock, FlaskConical } from "lucide-react";
import { formatUserError, FormattedError } from "../utils/errorHandler";
import {
  syncStudentProfile,
  StudentSyncProfile,
} from "../services/studentService";
import { cn } from "../utils";
import LoginSyncExperience from "../components/auth/LoginSyncExperience";
import type { SyncStageId } from "../components/auth/SyncPipelineRadar";
import { playSyncSound } from "../utils/syncAudio";
import { triggerHaptic } from "../utils/haptics";
import { RetrieveScheduleForm } from "./login/RetrieveScheduleForm";

export interface LoginPageProps {
  onLoginSuccess: (profile: StudentSyncProfile) => void;
  onContinueAsGuest: () => void;
  onRetrieveCode: (code: string) => Promise<void>;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onLoginSuccess,
  onContinueAsGuest,
  onRetrieveCode,
}) => {
  const [username, setUsername] = useState(() => {
    try {
      return (
        (typeof window !== "undefined" &&
          window.localStorage?.getItem("ptuk_remembered_student_id")) ||
        ""
      );
    } catch {
      return "";
    }
  });
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [demoMode, setDemoMode] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [syncStage, setSyncStage] = useState<SyncStageId>("verify");
  const [isSuccess, setIsSuccess] = useState(false);
  const [profileReady, setProfileReady] = useState<StudentSyncProfile | null>(
    null,
  );
  const profileReadyRef = useRef<StudentSyncProfile | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const usernameInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const retrieveInputRef = useRef<HTMLInputElement>(null);

  const [usernameError, setUsernameError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [retrieveError, setRetrieveError] = useState("");
  const [pageError, setPageError] = useState<FormattedError | null>(null);

  const [showRetrieveInline, setShowRetrieveInline] = useState(false);
  const [retrieveCode, setRetrieveCode] = useState("");
  const [isRetrieving, setIsRetrieving] = useState(false);

  const handleCancelSync = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsLoading(false);
    setSyncStage("verify");
    setIsSuccess(false);
    setProfileReady(null);
    profileReadyRef.current = null;
  };

  const handleProceedToPlanner = () => {
    const profile = profileReadyRef.current || profileReady;
    if (profile) {
      onLoginSuccess(profile);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setUsernameError("");
    setPasswordError("");
    setPageError(null);

    const cleanUser = username.trim();
    if (!cleanUser) {
      setUsernameError("أدخل اسم المستخدم أو الرقم الجامعي.");
      usernameInputRef.current?.focus();
      return;
    }
    if (!demoMode && !password) {
      setPasswordError("أدخل كلمة المرور للدخول الحي عبر بوابة Edugate.");
      passwordInputRef.current?.focus();
      return;
    }

    const startTime = Date.now();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsLoading(true);
    setSyncStage("verify");
    setIsSuccess(false);
    setProfileReady(null);

    try {
      try {
        if (typeof window !== "undefined" && window.localStorage) {
          if (rememberMe) {
            localStorage.setItem("ptuk_remembered_student_id", cleanUser);
          } else {
            localStorage.removeItem("ptuk_remembered_student_id");
          }
        }
      } catch {
        // Ignore storage write issues
      }

      setSyncStage("record");
      const profile = await syncStudentProfile(
        cleanUser,
        demoMode ? password || "demo" : password,
        demoMode,
        controller.signal,
      );

      setSyncStage("plan");
      if (profile.fromCache || demoMode || Date.now() - startTime < 800) {
        setSyncStage("ready");
        onLoginSuccess(profile);
        return;
      }

      profileReadyRef.current = profile;
      setProfileReady(profile);
      setSyncStage("ready");
      setIsSuccess(true);
      playSyncSound("complete");
      triggerHaptic("success");
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }
      setPageError(formatUserError(err));
      setIsLoading(false);
      setIsSuccess(false);
      setProfileReady(null);
    } finally {
      abortControllerRef.current = null;
    }
  };

  const handleRetrieveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = retrieveCode.trim();
    if (!cleanCode) {
      setRetrieveError("يرجى إدخال رمز المشاركة لاسترجاع الخطة.");
      retrieveInputRef.current?.focus();
      return;
    }

    setRetrieveError("");
    setIsRetrieving(true);
    setPageError(null);
    try {
      await onRetrieveCode(cleanCode);
    } catch (err) {
      setPageError(formatUserError(err));
    } finally {
      setIsRetrieving(false);
    }
  };

  return (
    <main
      dir="rtl"
      className={cn(
        "w-full bg-[var(--bg)] text-[var(--text)] transition-all",
        isLoading
          ? "min-h-[calc(100vh-52px)] md:h-[calc(100vh-52px)] md:max-h-[calc(100vh-52px)] overflow-hidden flex flex-col items-center justify-center md:justify-between px-2 sm:px-6 pt-2 pb-2 md:pb-0"
          : "min-h-[calc(100vh-52px)] flex justify-center px-4 pt-[var(--s-8)] pb-12",
      )}
    >
      <div
        className={cn(
          "w-full text-right transition-all flex flex-col",
          isLoading
            ? "max-w-4xl flex-1 md:h-full justify-center md:justify-between overflow-hidden"
            : "max-w-[420px]",
        )}
      >
        {isLoading ? (
          <div className="mb-1.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-bold text-[var(--text)] m-0">
                بوابة التخطيط الأكاديمي
              </h1>
              <span className="text-xs text-[var(--text-2)] hidden sm:inline">
                • جامعة فلسطين التقنية - خضوري
              </span>
            </div>
            <span className="text-[11px] font-mono text-[var(--text-2)] bg-[var(--surface)] px-2 py-0.5 rounded border border-[var(--line)]">
              {username.trim()}
            </span>
          </div>
        ) : (
          <div className="mb-[var(--s-6)]">
            <h1 className="text-[var(--fs-xl)] font-title text-[var(--text)] m-0">
              بوابة التخطيط الأكاديمي
            </h1>
            <p className="text-[15px] text-[var(--text-2)] mt-1 mb-0">
              جامعة فلسطين التقنية - خضوري
            </p>
          </div>
        )}

        <div aria-live="polite">
          {pageError && !isLoading && (
            <div
              role="alert"
              className="mb-[var(--s-5)] p-3 rounded-[var(--r-control)] bg-[var(--danger-soft)] border-r-[3px] border-[var(--danger)] text-[var(--text)] text-[13px] leading-relaxed"
            >
              <div className="flex items-start gap-2">
                <AlertCircle
                  size={16}
                  className="text-[var(--danger)] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <p className="m-0 font-medium">{pageError.message}</p>
                  {pageError.canRetry && (
                    <button
                      type="button"
                      onClick={(e) => handleLogin(e)}
                      className="mt-2 text-[13px] font-medium text-[var(--text)] underline cursor-pointer p-0 bg-transparent border-0"
                    >
                      إعادة المحاولة
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {isLoading ? (
          <LoginSyncExperience
            studentId={username.trim()}
            stage={syncStage}
            isSuccess={isSuccess}
            onCancel={handleCancelSync}
            onProceedToPlanner={handleProceedToPlanner}
          />
        ) : !showRetrieveInline ? (
          <>
            <div
              className={cn(
                "mb-3.5 p-3 rounded-[var(--r-control)] border text-[12.5px] flex items-start gap-2.5",
                demoMode
                  ? "bg-amber-500/10 border-amber-500/30 text-[var(--text)]"
                  : "bg-[var(--sunken)] border-[var(--line-control)] text-[var(--text-2)]",
              )}
            >
              {demoMode ? (
                <FlaskConical
                  size={16}
                  className="text-amber-800 dark:text-amber-300 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              ) : (
                <Lock
                  size={16}
                  className="text-emerald-700 dark:text-emerald-300 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}
              <p className="m-0 leading-relaxed text-[12.5px]">
                {demoMode
                  ? "الوضع التجريبي مفعّل: سيتم إنشاء ملف طالب تجريبي محاكي للتجربة السريعة دون الاتصال ببوابة الجامعة (Edugate)."
                  : "المزامنة الحية مع Edugate: بيانات الدخول مشفرة وتُعالج مباشرة مع بوابة الجامعة دون تخزين كلمة مرورك على أي خادم."}
              </p>
            </div>

            <form
              data-feature-tour="login-form"
              onSubmit={handleLogin}
              noValidate
              className="space-y-[var(--s-4)]"
            >
              <div>
                <label
                  htmlFor="username-input"
                  className="block text-[13px] font-medium text-[var(--text-2)] mb-1.5"
                >
                  اسم المستخدم أو الرقم الجامعي
                </label>
                <input
                  ref={usernameInputRef}
                  id="username-input"
                  type="text"
                  autoComplete="username"
                  dir="ltr"
                  aria-invalid={Boolean(usernameError)}
                  aria-describedby={
                    usernameError ? "username-error" : undefined
                  }
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (usernameError) setUsernameError("");
                  }}
                  disabled={isLoading}
                  className={cn(
                    "w-full h-[var(--control-h)] px-3 rounded-[var(--r-control)] bg-[var(--surface)] text-[var(--text)] text-[15px] border box-border focus:outline-none focus:ring-2 focus:ring-[var(--accent)]",
                    usernameError
                      ? "border-[var(--danger)]"
                      : "border-[var(--line-control)]",
                  )}
                />
                {usernameError && (
                  <p
                    id="username-error"
                    role="alert"
                    className="mt-1 text-[13px] text-[var(--danger)] m-0 font-medium"
                  >
                    {usernameError}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="password-input"
                  className="block text-[13px] font-medium text-[var(--text-2)] mb-1.5"
                >
                  {demoMode
                    ? "كلمة المرور (اختياري في الوضع التجريبي)"
                    : "كلمة مرور بوابة Edugate"}
                </label>
                <div className="relative">
                  <input
                    ref={passwordInputRef}
                    id="password-input"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    dir="ltr"
                    aria-invalid={Boolean(passwordError)}
                    aria-describedby={
                      passwordError ? "password-error" : undefined
                    }
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (passwordError) setPasswordError("");
                    }}
                    disabled={isLoading}
                    className={cn(
                      "w-full h-[var(--control-h)] pr-3 pl-16 rounded-[var(--r-control)] bg-[var(--surface)] text-[var(--text)] text-[15px] border box-border focus:outline-none focus:ring-2 focus:ring-[var(--accent)]",
                      passwordError
                        ? "border-[var(--danger)]"
                        : "border-[var(--line-control)]",
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"
                    }
                    aria-pressed={showPassword}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[13px] text-[var(--text-2)] hover:text-[var(--text)] px-1 py-0.5 cursor-pointer bg-transparent border-0"
                  >
                    {showPassword ? "إخفاء" : "إظهار"}
                  </button>
                </div>
                {passwordError && (
                  <p
                    id="password-error"
                    role="alert"
                    className="mt-1 text-[13px] text-[var(--danger)] m-0 font-medium"
                  >
                    {passwordError}
                  </p>
                )}
              </div>

              <div
                data-feature-tour="login-options"
                className="flex flex-wrap items-center justify-between gap-2 pt-1"
              >
                <div className="flex items-center gap-2">
                  <input
                    id="remember-me"
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded-[4px] border-[var(--line-control)] text-[var(--accent)] accent-[var(--accent)] cursor-pointer"
                  />
                  <label
                    htmlFor="remember-me"
                    className="text-[13px] text-[var(--text-2)] cursor-pointer select-none"
                  >
                    تذكر الحساب
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    id="demo-mode-toggle"
                    type="checkbox"
                    checked={demoMode}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setDemoMode(next);
                      if (next && passwordError) setPasswordError("");
                    }}
                    className="w-4 h-4 rounded-[4px] border-[var(--line-control)] text-[var(--accent)] accent-[var(--accent)] cursor-pointer"
                  />
                  <label
                    htmlFor="demo-mode-toggle"
                    className="text-[13px] text-[var(--text-2)] cursor-pointer select-none"
                  >
                    الوضع التجريبي (Demo)
                  </label>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                aria-busy={isLoading}
                className="w-full h-[var(--control-h)] px-4 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-medium text-[15px] rounded-[var(--r-control)] transition-colors cursor-pointer flex items-center justify-center mt-2 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {demoMode ? "دخول بالوضع التجريبي" : "دخول وجلب السجل"}
              </button>
            </form>
          </>
        ) : (
          <RetrieveScheduleForm
            retrieveInputRef={retrieveInputRef}
            retrieveCode={retrieveCode}
            setRetrieveCode={setRetrieveCode}
            retrieveError={retrieveError}
            setRetrieveError={setRetrieveError}
            isRetrieving={isRetrieving}
            onSubmit={handleRetrieveSubmit}
            onBack={() => {
              setShowRetrieveInline(false);
              setPageError(null);
              setRetrieveError("");
            }}
          />
        )}

        {!showRetrieveInline && !isLoading && (
          <div className="mt-[var(--s-5)] flex items-center justify-start gap-[var(--s-5)] text-[15px]">
            <button
              type="button"
              onClick={onContinueAsGuest}
              className="text-[var(--text-2)] hover:text-[var(--text)] hover:underline p-0 bg-transparent border-0 cursor-pointer"
            >
              تصفح كضيف
            </button>
            <button
              type="button"
              onClick={() => {
                setShowRetrieveInline(true);
                setPageError(null);
                setRetrieveError("");
              }}
              className="text-[var(--text-2)] hover:text-[var(--text)] hover:underline p-0 bg-transparent border-0 cursor-pointer"
            >
              استرجاع جدول برمز
            </button>
          </div>
        )}
      </div>
    </main>
  );
};

export default LoginPage;
