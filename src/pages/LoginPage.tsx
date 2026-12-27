import React, { useState, useRef } from "react";
import {
  AlertCircle,
  ClipboardPaste,
  ExternalLink,
  FileUp,
  Loader2,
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
      className="w-full min-h-[calc(100vh-52px)] bg-[var(--bg)] text-[var(--text)] flex justify-center px-4 pt-[var(--s-8)] pb-12"
    >
      <div className="w-full max-w-[440px] text-right flex flex-col">
        <div className="mb-[var(--s-5)]">
          <h1 className="text-[var(--fs-xl)] font-title text-[var(--text)] m-0">
            استيراد سجلك وخطتك
          </h1>
          <p className="text-[14px] text-[var(--text-2)] mt-1 mb-0">
            بدون كلمة مرور أو تثبيت أي برامج — يعمل على الجوال والكمبيوتر
          </p>
        </div>

        <div aria-live="polite">
          {pageError && (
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
            className="rounded-[var(--r-surface)] bg-[var(--surface)] border border-[var(--line)] p-4 sm:p-5 space-y-4"
          >
            {/* Step 1: Open Edugate */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13.5px] font-semibold text-[var(--text)]">
                  1. انسخ صفحتك من بوابة خضوري
                </span>
                <a
                  href="https://edugate.ptuk.edu.ps/faces/ui/login.xhtml"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--r-control)] bg-[var(--sunken)] hover:bg-[var(--line)] border border-[var(--line-control)] text-[12.5px] font-medium text-[var(--accent)] no-underline transition-colors shrink-0"
                >
                  <span>فتح Edugate</span>
                  <ExternalLink size={13} aria-hidden="true" />
                </a>
              </div>
              <p className="m-0 text-[12.5px] text-[var(--text-2)] leading-relaxed">
                سجّل دخولك وافتح{" "}
                <strong className="text-[var(--text)]">السجل الأكاديمي</strong>{" "}
                أو <strong className="text-[var(--text)]">الخطة الدراسية</strong>،
                ثم اضغط <strong>تحديد الكل ← نسخ</strong>.
              </p>
            </div>

            <div className="h-px bg-[var(--line)]" />

            {/* Step 2: Paste or Upload */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label
                  htmlFor="edugate-paste-input"
                  className="text-[13.5px] font-semibold text-[var(--text)]"
                >
                  2. الصق النص هنا
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handlePasteFromClipboard}
                    disabled={isImporting}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--r-control)] bg-[var(--sunken)] hover:bg-[var(--line)] border border-[var(--line-control)] text-[12px] font-medium text-[var(--text)] cursor-pointer transition-colors disabled:opacity-50"
                  >
                    <ClipboardPaste size={13} aria-hidden="true" />
                    <span>لصق</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isImporting}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--r-control)] bg-[var(--sunken)] hover:bg-[var(--line)] border border-[var(--line-control)] text-[12px] font-medium text-[var(--text-2)] hover:text-[var(--text)] cursor-pointer transition-colors disabled:opacity-50"
                  >
                    <FileUp size={13} aria-hidden="true" />
                    <span>ملف HTML</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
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
                rows={5}
                value={pastedContent}
                onChange={(e) => {
                  setPastedContent(e.target.value);
                  setUploadedFileName(null);
                  if (inputError) setInputError("");
                  if (pageError) setPageError(null);
                }}
                disabled={isImporting}
                aria-invalid={Boolean(inputError)}
                aria-describedby={inputError ? "paste-error" : undefined}
                placeholder="الصق النص المنسوخ من Edugate هنا..."
                className="w-full p-3 rounded-[var(--r-control)] bg-[var(--bg)] text-[var(--text)] text-[13.5px] leading-relaxed border border-[var(--line-control)] box-border resize-y focus:outline-none focus:ring-2 focus:ring-[var(--accent)] placeholder:text-[var(--text-3)]"
              />

              {uploadedFileName && (
                <p className="m-0 text-[12px] text-[var(--accent)] font-medium">
                  تم تحميل الملف: {uploadedFileName}
                </p>
              )}

              {inputError && (
                <p
                  id="paste-error"
                  role="alert"
                  className="m-0 text-[12.5px] text-[var(--danger)] font-medium"
                >
                  {inputError}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isImporting}
              aria-busy={isImporting}
              className="w-full h-[var(--control-h)] px-4 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-[15px] rounded-[var(--r-control)] transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isImporting ? (
                <>
                  <Loader2 size={17} className="animate-spin" aria-hidden="true" />
                  <span>جاري استيراد السجل والخطة...</span>
                </>
              ) : (
                <span>استيراد السجل والخطة</span>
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

        {!showRetrieveInline && (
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
