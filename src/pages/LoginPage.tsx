import React, { useState, useRef } from "react";
import {
  AlertCircle,
  ClipboardPaste,
  Compass,
  ExternalLink,
  FileUp,
  KeyRound,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { formatUserError, FormattedError } from "../utils/errorHandler";
import {
  importStudentFromPaste,
  StudentSyncProfile,
} from "../services/studentService";
import { playSyncSound } from "../utils/syncAudio";
import { triggerHaptic } from "../utils/haptics";
import { RetrieveScheduleForm } from "./login/RetrieveScheduleForm";

export interface LoginPageProps {
  onLoginSuccess: (profile: StudentSyncProfile) => void;
  onContinueAsGuest: () => void;
  onRetrieveCode: (code: string) => Promise<void>;
}

/**
 * Strips heavy non-academic markup (<script>, <style>, <svg>, comments) from
 * saved Edugate HTML files before uploading so even large pages stay compact.
 */
function compactUploadedHtml(raw: string): string {
  if (!/<(?:!doctype|html|head|body|table)\b/i.test(raw.slice(0, 4000))) {
    return raw;
  }
  return raw
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, "")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, "");
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onLoginSuccess,
  onContinueAsGuest,
  onRetrieveCode,
}) => {
  const [pastedContent, setPastedContent] = useState("");
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [inputError, setInputError] = useState("");
  const [pageError, setPageError] = useState<FormattedError | null>(null);

  const [showRetrieveInline, setShowRetrieveInline] = useState(false);
  const [retrieveCode, setRetrieveCode] = useState("");
  const [retrieveError, setRetrieveError] = useState("");
  const [isRetrieving, setIsRetrieving] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const retrieveInputRef = useRef<HTMLInputElement>(null);

  const handlePasteFromClipboard = async () => {
    setInputError("");
    setPageError(null);
    try {
      const clipText = await navigator.clipboard?.readText();
      if (!clipText || !clipText.trim()) {
        setInputError("الحافظة فارغة. انسخ صفحة السجل أو الخطة من Edugate أولاً.");
        textareaRef.current?.focus();
        return;
      }
      setPastedContent(clipText);
      setUploadedFileName(null);
      triggerHaptic("selection");
    } catch {
      setInputError("اضغط داخل المربع ثم اختر «لصق» (أو Ctrl+V).");
      textareaRef.current?.focus();
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setInputError("");
    setPageError(null);

    if (file.size > 5 * 1024 * 1024) {
      setInputError("حجم الملف يتجاوز 5 ميغابايت.");
      e.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const raw = typeof event.target?.result === "string" ? event.target.result : "";
      const compacted = compactUploadedHtml(raw).trim();
      if (compacted.length < 10) {
        setInputError("الملف فارغ أو لا يحتوي بيانات قابلة للقراءة.");
        return;
      }
      setPastedContent(compacted);
      setUploadedFileName(file.name);
      triggerHaptic("selection");
    };
    reader.onerror = () => {
      setInputError("تعذرت قراءة الملف المحدد.");
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInputError("");
    setPageError(null);

    const trimmed = pastedContent.trim();
    if (trimmed.length < 10) {
      setInputError(
        "انسخ صفحة السجل الأكاديمي أو الخطة الدراسية من Edugate والصقها هنا أولاً.",
      );
      textareaRef.current?.focus();
      return;
    }

    setIsImporting(true);
    try {
      const profile = await importStudentFromPaste(trimmed);
      playSyncSound("complete");
      triggerHaptic("success");
      onLoginSuccess(profile);
    } catch (err: unknown) {
      setPageError(formatUserError(err));
    } finally {
      setIsImporting(false);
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
      className="w-full min-h-[calc(100dvh-46px)] bg-[var(--bg)] text-[var(--text)] flex items-start justify-center px-4 py-8 sm:py-12"
    >
      <div className="w-full max-w-[520px] text-right flex flex-col gap-5">
        {/* Editorial Hero Header */}
        <header className="space-y-2.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--line)] text-[11.5px] font-semibold">
            <ShieldCheck size={14} aria-hidden="true" />
            <span>خصوصية كاملة · بدون كلمة مرور · يعمل على الجوال والكمبيوتر</span>
          </div>
          <h1 className="text-[24px] sm:text-[28px] font-bold font-title text-[var(--text)] tracking-tight m-0 leading-snug">
            استيراد سجلك وخطتك الأكاديمية
          </h1>
          <p className="text-[14px] text-[var(--text-2)] m-0 leading-relaxed">
            انسخ صفحة سجلك أو خطتك من بوابة Edugate لإنشاء خريطة تخرجك التفاعلية
            وجداولك الفصلية خلال ثوانٍ.
          </p>
        </header>

        <div aria-live="polite">
          {pageError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger)]/30 border-r-[3px] border-r-[var(--danger)] text-[var(--text)] text-[13px] leading-relaxed"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  size={16}
                  className="text-[var(--danger)] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <p className="m-0 font-medium">{pageError.message}</p>
              </div>
            </div>
          )}
        </div>

        {!showRetrieveInline ? (
          <form
            data-feature-tour="login-form"
            onSubmit={handleImportSubmit}
            noValidate
            className="rounded-2xl bg-[var(--surface)] border border-[var(--line)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-5"
          >
            {/* Step 1: Open Edugate */}
            <div className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="w-6 h-6 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums"
              >
                1
              </span>
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[14px] font-bold text-[var(--text)]">
                    انسخ صفحتك من بوابة خضوري
                  </span>
                  <a
                    href="https://edugate.ptuk.edu.ps/faces/ui/login.xhtml"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--sunken)] hover:bg-[var(--line)] border border-[var(--line)] text-[12px] font-semibold text-[var(--accent)] no-underline transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:outline-offset-2"
                  >
                    <span>فتح Edugate</span>
                    <ExternalLink size={13} aria-hidden="true" />
                  </a>
                </div>
                <p className="m-0 text-[12.5px] text-[var(--text-2)] leading-relaxed">
                  سجّل دخولك وافتح{" "}
                  <strong className="text-[var(--text)]">السجل الأكاديمي</strong>{" "}
                  أو{" "}
                  <strong className="text-[var(--text)]">الخطة الدراسية</strong>
                  ، ثم اختر{" "}
                  <strong className="text-[var(--text)]">
                    تحديد الكل ← نسخ
                  </strong>
                  .
                </p>
              </div>
            </div>

            <div className="h-px bg-[var(--line)]" />

            {/* Step 2: Paste or Upload */}
            <div className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="w-6 h-6 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums"
              >
                2
              </span>
              <div className="flex-1 min-w-0 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label
                    htmlFor="edugate-paste-input"
                    className="text-[14px] font-bold text-[var(--text)]"
                  >
                    الصق النص أو ارفع الملف هنا
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handlePasteFromClipboard}
                      disabled={isImporting}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--sunken)] hover:bg-[var(--line)] border border-[var(--line)] text-[12px] font-semibold text-[var(--text)] cursor-pointer transition-colors disabled:opacity-50"
                    >
                      <ClipboardPaste size={13} aria-hidden="true" />
                      <span>لصق من الحافظة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isImporting}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--surface)] hover:bg-[var(--sunken)] border border-[var(--line)] text-[12px] font-medium text-[var(--text-2)] hover:text-[var(--text)] cursor-pointer transition-colors disabled:opacity-50"
                    >
                      <FileUp size={13} aria-hidden="true" />
                      <span>ملف HTML</span>
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      name="edugateFile"
                      accept=".html,.htm,.txt,text/html,text/plain"
                      onChange={handleFileUpload}
                      className="hidden"
                      aria-label="رفع صفحة Edugate محفوظة"
                    />
                  </div>
                </div>

                <textarea
                  ref={textareaRef}
                  id="edugate-paste-input"
                  name="edugatePaste"
                  rows={5}
                  value={pastedContent}
                  onChange={(e) => {
                    setPastedContent(e.target.value);
                    setUploadedFileName(null);
                    if (inputError) setInputError("");
                    if (pageError) setPageError(null);
                  }}
                  disabled={isImporting}
                  spellCheck={false}
                  aria-invalid={Boolean(inputError)}
                  aria-describedby={inputError ? "paste-error" : undefined}
                  placeholder="الصق النص المنسوخ من صفحة السجل الأكاديمي أو الخطة الدراسية هنا..."
                  className="w-full p-3 rounded-xl bg-[var(--bg)] text-[var(--text)] text-[13.5px] leading-relaxed border border-[var(--line-control)] box-border resize-y transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:outline-offset-1 placeholder:text-[var(--text-3)]"
                />

                {uploadedFileName && (
                  <p className="m-0 text-[12px] text-[var(--accent)] font-semibold flex items-center gap-1.5">
                    <FileUp size={13} aria-hidden="true" />
                    <span>تم تحميل الملف: {uploadedFileName}</span>
                  </p>
                )}

                {inputError && (
                  <p
                    id="paste-error"
                    role="alert"
                    className="m-0 text-[12.5px] text-[var(--danger)] font-medium flex items-center gap-1.5"
                  >
                    <AlertCircle size={14} aria-hidden="true" />
                    <span>{inputError}</span>
                  </p>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={isImporting}
              aria-busy={isImporting}
              className="w-full h-11 px-4 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-bold text-[14.5px] rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.99]"
            >
              {isImporting ? (
                <>
                  <Loader2
                    size={17}
                    className="animate-spin"
                    aria-hidden="true"
                  />
                  <span>جاري تحليل واستيراد السجل والخطة...</span>
                </>
              ) : (
                <span>استيراد السجل وبناء الخطة</span>
              )}
            </button>
          </form>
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

        {/* Secondary Action Cards */}
        {!showRetrieveInline && (
          <div data-feature-tour="login-options" className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onContinueAsGuest}
                className="flex items-center gap-3 p-3.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--sunken)] hover:border-[var(--line-control)] text-start transition-colors cursor-pointer"
              >
                <span className="w-9 h-9 rounded-lg bg-[var(--sunken)] text-[var(--text-2)] flex items-center justify-center shrink-0">
                  <Compass size={17} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-bold text-[var(--text)]">
                    تصفح كضيف
                  </span>
                  <span className="block text-[11.5px] text-[var(--text-3)] truncate">
                    استكشف الخطط بدون استيراد
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowRetrieveInline(true);
                  setPageError(null);
                  setRetrieveError("");
                }}
                className="flex items-center gap-3 p-3.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--sunken)] hover:border-[var(--line-control)] text-start transition-colors cursor-pointer"
              >
                <span className="w-9 h-9 rounded-lg bg-[var(--sunken)] text-[var(--text-2)] flex items-center justify-center shrink-0">
                  <KeyRound size={17} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-bold text-[var(--text)]">
                    استرجاع جدول برمز
                  </span>
                  <span className="block text-[11.5px] text-[var(--text-3)] truncate">
                    افتح خطة أو جدول مشارك
                  </span>
                </span>
              </button>
            </div>

            <div className="flex items-center justify-center">
              <a
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[12px] text-[var(--text-3)] hover:text-[var(--text-2)] no-underline hover:underline"
              >
                سياسة الخصوصية وحماية البيانات
              </a>
            </div>
          </div>
        )}
      </div>
    </main>
  );
};

export default LoginPage;
