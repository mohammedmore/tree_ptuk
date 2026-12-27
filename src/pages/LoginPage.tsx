import React, { useState, useRef } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
} from "lucide-react";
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

type SyncTab = "extension" | "direct";

export const LoginPage: React.FC<LoginPageProps> = ({
  onLoginSuccess,
  onContinueAsGuest,
  onRetrieveCode,
}) => {
  const [activeTab, setActiveTab] = useState<SyncTab>("extension");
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
  const [copiedExtUrl, setCopiedExtUrl] = useState(false);

  const handleCopyExtensionsUrl = async () => {
    try {
      await navigator.clipboard?.writeText("chrome://extensions");
      setCopiedExtUrl(true);
      window.setTimeout(() => setCopiedExtUrl(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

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
    if (!password) {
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
        password,
        false,
        controller.signal,
      );

      setSyncStage("plan");
      if (profile.fromCache || Date.now() - startTime < 800) {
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
          <div className="mb-[var(--s-5)]">
            <h1 className="text-[var(--fs-xl)] font-title text-[var(--text)] m-0">
              مزامنة حسابك
            </h1>
            <p className="text-[14.5px] text-[var(--text-2)] mt-1 mb-0">
              جامعة فلسطين التقنية - خضوري
            </p>
          </div>
        )}

        <div aria-live="polite">
          {pageError && !isLoading && (
            <div
              role="alert"
              className="mb-[var(--s-4)] p-3 rounded-[var(--r-control)] bg-[var(--danger-soft)] border-r-[3px] border-[var(--danger)] text-[var(--text)] text-[13px] leading-relaxed"
            >
              <div className="flex items-start gap-2">
                <AlertCircle
                  size={16}
                  className="text-[var(--danger)] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <p className="m-0 font-medium">{pageError.message}</p>
                  {pageError.canRetry ? (
                    <button
                      type="button"
                      onClick={(e) => handleLogin(e)}
                      className="mt-2 text-[13px] font-medium text-[var(--text)] underline cursor-pointer p-0 bg-transparent border-0"
                    >
                      إعادة المحاولة
                    </button>
                  ) : (
                    activeTab === "direct" && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab("extension");
                          setPageError(null);
                        }}
                        className="mt-2 text-[13px] font-medium text-[var(--accent)] underline cursor-pointer p-0 bg-transparent border-0"
                      >
                        الانتقال إلى إضافة المتصفح ←
                      </button>
                    )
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
          <div
            data-feature-tour="login-form"
            className="rounded-[var(--r-surface)] bg-[var(--surface)] border border-[var(--line)] p-4 sm:p-5 space-y-4"
          >
            {/* Clean 2-tab switcher */}
            <div
              role="tablist"
              aria-label="طريقة المزامنة"
              className="grid grid-cols-2 gap-1 p-1 rounded-[var(--r-control)] bg-[var(--sunken)] border border-[var(--line)]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "extension"}
                onClick={() => {
                  setActiveTab("extension");
                  setPageError(null);
                }}
                className={cn(
                  "h-9 rounded-[calc(var(--r-control)-2px)] text-[13px] font-semibold transition-colors cursor-pointer border-0",
                  activeTab === "extension"
                    ? "bg-[var(--surface)] text-[var(--text)] shadow-2xs"
                    : "bg-transparent text-[var(--text-2)] hover:text-[var(--text)]",
                )}
              >
                إضافة المتصفح
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "direct"}
                onClick={() => {
                  setActiveTab("direct");
                  setPageError(null);
                }}
                className={cn(
                  "h-9 rounded-[calc(var(--r-control)-2px)] text-[13px] font-semibold transition-colors cursor-pointer border-0",
                  activeTab === "direct"
                    ? "bg-[var(--surface)] text-[var(--text)] shadow-2xs"
                    : "bg-transparent text-[var(--text-2)] hover:text-[var(--text)]",
                )}
              >
                الدخول المباشر
              </button>
            </div>

            {activeTab === "extension" ? (
              <div role="tabpanel" className="space-y-3.5">
                <p className="m-0 text-[13.5px] text-[var(--text-2)] leading-relaxed">
                  سجّل دخولك في بوابة <strong className="text-[var(--text)]">Edugate</strong> من
                  متصفحك، ثم اضغط زر المزامنة في الإضافة — بدون إدخال كلمة مرورك هنا.
                </p>

                <div className="space-y-2.5">
                  <a
                    href="/ptuk-edugate-extension.zip"
                    download="ptuk-edugate-extension.zip"
                    className="w-full h-[var(--control-h)] px-4 rounded-[var(--r-control)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-[14.5px] transition-colors flex items-center justify-center gap-2 no-underline"
                  >
                    <Download size={16} aria-hidden="true" />
                    <span>تحميل الإضافة (Chrome / Edge)</span>
                  </a>

                  <a
                    href="https://edugate.ptuk.edu.ps/faces/ui/login.xhtml"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full h-[var(--control-h)] px-4 rounded-[var(--r-control)] bg-[var(--sunken)] hover:bg-[var(--line)] text-[var(--text)] border border-[var(--line-control)] font-medium text-[14px] transition-colors flex items-center justify-center gap-2 no-underline"
                  >
                    <span>فتح بوابة Edugate</span>
                    <ExternalLink size={15} aria-hidden="true" />
                  </a>
                </div>

                <details className="group rounded-[var(--r-control)] bg-[var(--sunken)] border border-[var(--line)] px-3 py-2.5">
                  <summary className="list-none flex items-center justify-between text-[13px] font-medium text-[var(--text-2)] hover:text-[var(--text)] cursor-pointer select-none">
                    <span>طريقة التثبيت (3 خطوات)</span>
                    <ChevronDown
                      size={15}
                      className="transition-transform group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <ol className="m-0 mt-2.5 pr-4 space-y-1.5 text-[12.5px] text-[var(--text-2)] leading-relaxed border-t border-[var(--line)] pt-2.5">
                    <li>فك الضغط عن ملف الإضافة الذي حملته.</li>
                    <li>
                      افتح{" "}
                      <button
                        type="button"
                        onClick={handleCopyExtensionsUrl}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--line-control)] text-[11.5px] font-mono text-[var(--text)] cursor-pointer align-middle"
                        title="نسخ الرابط"
                      >
                        <span dir="ltr">chrome://extensions</span>
                        {copiedExtUrl ? (
                          <Check size={11} className="text-[var(--accent)]" />
                        ) : (
                          <Copy size={11} className="opacity-70" />
                        )}
                      </button>{" "}
                      ← فعّل <strong>وضع المطور</strong> ← <strong>Load unpacked</strong>.
                    </li>
                    <li>
                      افتح Edugate وسجّل دخولك ← اضغط أيقونة الإضافة ←{" "}
                      <strong>مزامنة</strong>.
                    </li>
                  </ol>
                </details>
              </div>
            ) : (
              <form
                role="tabpanel"
                onSubmit={handleLogin}
                noValidate
                className="space-y-3.5"
              >
                <div>
                  <label
                    htmlFor="username-input"
                    className="block text-[13px] font-medium text-[var(--text-2)] mb-1.5"
                  >
                    الرقم الجامعي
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
                      "w-full h-[var(--control-h)] px-3 rounded-[var(--r-control)] bg-[var(--bg)] text-[var(--text)] text-[15px] border box-border focus:outline-none focus:ring-2 focus:ring-[var(--accent)]",
                      usernameError
                        ? "border-[var(--danger)]"
                        : "border-[var(--line-control)]",
                    )}
                  />
                  {usernameError && (
                    <p
                      id="username-error"
                      role="alert"
                      className="mt-1 text-[12.5px] text-[var(--danger)] m-0 font-medium"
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
                    كلمة مرور Edugate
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
                        "w-full h-[var(--control-h)] pr-3 pl-16 rounded-[var(--r-control)] bg-[var(--bg)] text-[var(--text)] text-[15px] border box-border focus:outline-none focus:ring-2 focus:ring-[var(--accent)]",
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
                      className="mt-1 text-[12.5px] text-[var(--danger)] m-0 font-medium"
                    >
                      {passwordError}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-0.5">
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

                <button
                  type="submit"
                  disabled={isLoading}
                  aria-busy={isLoading}
                  className="w-full h-[var(--control-h)] px-4 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-[14.5px] rounded-[var(--r-control)] transition-colors cursor-pointer flex items-center justify-center disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  دخول وجلب السجل
                </button>
              </form>
            )}
          </div>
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
          <div
            data-feature-tour="login-options"
            className="mt-[var(--s-5)] flex items-center justify-between text-[13.5px]"
          >
            <div className="flex items-center gap-4">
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
            <a
              href="/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[12.5px] text-[var(--text-3)] hover:text-[var(--text-2)] no-underline hover:underline"
            >
              الخصوصية
            </a>
          </div>
        )}
      </div>
    </main>
  );
};

export default LoginPage;
