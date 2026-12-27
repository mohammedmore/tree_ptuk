import React, { useEffect, useState } from "react";
import {
  Check,
  Edit2,
  ExternalLink,
  FolderOpen,
  Lock,
  MessageSquare,
  Star,
  Trash2,
} from "lucide-react";
import { cn } from "../../utils";
import type { StudentSyncProfile } from "../../services/studentService";
import {
  COURSE_NOTES_SCOPE_DESCRIPTION,
  COURSE_NOTES_SCOPE_TITLE,
  addVerifiedCourseReview,
  deleteCourseReview,
  getCourseDriveLink,
  getCourseRatingSummary,
  getCourseReviews,
  isValidSafeDriveUrl,
  setCourseDriveLink,
  type CourseReview,
} from "../../services/courseCommunityService";

interface CoursePersonalNotesProps {
  courseId: string;
  isOpen: boolean;
  cachedStudent: StudentSyncProfile | null;
}

export const CoursePersonalNotes: React.FC<CoursePersonalNotesProps> = ({
  courseId,
  isOpen,
  cachedStudent,
}) => {
  const [driveUrl, setDriveUrl] = useState<string | null>(null);
  const [isEditingDrive, setIsEditingDrive] = useState(false);
  const [customDriveInput, setCustomDriveInput] = useState("");
  const [driveError, setDriveError] = useState<string | null>(null);
  const [reviews, setReviews] = useState<CourseReview[]>([]);
  const [ratingSummary, setRatingSummary] = useState({
    averageRating: 0,
    totalReviews: 0,
    difficultyCounts: { easy: 0, medium: 0, hard: 0 },
  });

  const [newRating, setNewRating] = useState(5);
  const [newDifficulty, setNewDifficulty] = useState<
    "easy" | "medium" | "hard"
  >("medium");
  const [newComment, setNewComment] = useState("");
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewSuccess, setReviewSuccess] = useState<string | null>(null);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  const isVerifiedStudent = Boolean(cachedStudent?.studentId);
  const safeDriveUrl = (() => {
    if (!driveUrl || !isValidSafeDriveUrl(driveUrl)) return null;
    try {
      const parsed = new URL(driveUrl);
      return parsed.protocol === "https:" ? parsed.href : null;
    } catch {
      return null;
    }
  })();

  useEffect(() => {
    const link = getCourseDriveLink(courseId);
    setDriveUrl(link);
    setCustomDriveInput(link || "");
    setIsEditingDrive(false);
    setReviews(getCourseReviews(courseId));
    setRatingSummary(getCourseRatingSummary(courseId));
    setReviewError(null);
    setReviewSuccess(null);
    setDriveError(null);
  }, [courseId, isOpen]);

  const handleSaveDriveLink = (e: React.FormEvent) => {
    e.preventDefault();
    setDriveError(null);
    const result = setCourseDriveLink(courseId, customDriveInput);
    if (!result.success) {
      setDriveError(result.message || "الرابط غير صالح.");
      return;
    }
    setDriveUrl(customDriveInput.trim() || null);
    setIsEditingDrive(false);
  };

  const handleAddReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cachedStudent?.studentId) {
      setReviewError(
        "حفظ الملاحظات والتقييمات الشخصية متاح فقط بعد مزامنة حسابك الجامعي من Edugate.",
      );
      return;
    }

    setIsSubmittingReview(true);
    setReviewError(null);
    setReviewSuccess(null);

    const result = addVerifiedCourseReview({
      courseId,
      studentId: cachedStudent.studentId,
      studentName: cachedStudent.studentName,
      rating: newRating,
      difficulty: newDifficulty,
      comment: newComment,
    });

    setIsSubmittingReview(false);
    if (result.success) {
      setReviewSuccess(result.message);
      setNewComment("");
      setReviews(getCourseReviews(courseId));
      setRatingSummary(getCourseRatingSummary(courseId));
      setTimeout(() => setReviewSuccess(null), 3500);
    } else {
      setReviewError(result.message);
    }
  };

  const handleDeleteNote = (reviewId: string) => {
    if (!cachedStudent?.studentId) return;
    if (deleteCourseReview(reviewId, cachedStudent.studentId)) {
      setReviews(getCourseReviews(courseId));
      setRatingSummary(getCourseRatingSummary(courseId));
      setReviewSuccess("تم حذف الملاحظة الشخصية.");
      setTimeout(() => setReviewSuccess(null), 2500);
    }
  };

  return (
    <>
      <div className="p-3 bg-[var(--sunken)] border border-[var(--line-control)] rounded-[var(--r-control)] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[var(--text)]">
            <FolderOpen
              size={16}
              className="text-amber-700 dark:text-amber-300 shrink-0"
            />
            <span>روابطي الدراسية الشخصية (Drive)</span>
          </div>
          <button
            type="button"
            onClick={() => setIsEditingDrive((prev) => !prev)}
            className="text-[11.5px] text-[var(--accent)] hover:underline flex items-center gap-1 cursor-pointer font-medium"
            title="تعديل رابط مجلدي الشخصي"
          >
            <Edit2 size={11} />
            <span>{driveUrl ? "تعديل" : "إضافة رابط"}</span>
          </button>
        </div>

        {isEditingDrive ? (
          <form onSubmit={handleSaveDriveLink} className="space-y-2">
            <label
              htmlFor={`drive-link-input-${courseId}`}
              className="block text-[11px] font-medium text-[var(--text-2)]"
            >
              رابط مجلد Google Drive الشخصي:
            </label>
            <input
              id={`drive-link-input-${courseId}`}
              type="url"
              maxLength={256}
              value={customDriveInput}
              onChange={(e) => {
                setCustomDriveInput(e.target.value);
                if (driveError) setDriveError(null);
              }}
              placeholder="https://drive.google.com/..."
              className="w-full h-8 px-2.5 text-[12px] bg-[var(--surface)] border border-[var(--line-control)] rounded-[var(--r-control)] text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
            {driveError && (
              <div
                role="alert"
                className="text-[11px] text-rose-700 dark:text-rose-300 font-medium"
              >
                {driveError}
              </div>
            )}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditingDrive(false)}
                className="px-2.5 py-1 text-[11px] text-[var(--text-2)] hover:text-[var(--text)] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-3 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--text-on-accent)] rounded-[var(--r-control)] hover:opacity-90 cursor-pointer"
              >
                حفظ محلياً
              </button>
            </div>
          </form>
        ) : safeDriveUrl ? (
          <a
            href={safeDriveUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between w-full p-2 bg-[var(--surface)] hover:bg-[var(--line-control)]/30 border border-[var(--line-control)] rounded-[var(--r-control)] text-[12px] text-[var(--text)] font-medium transition-colors no-underline group"
          >
            <span className="truncate">فتح مجلد ملخصاتي الشخصي</span>
            <ExternalLink
              size={13}
              className="text-[var(--text-2)] group-hover:text-[var(--accent)] shrink-0"
            />
          </a>
        ) : (
          <p className="text-[11.5px] text-[var(--text-2)] m-0 leading-relaxed">
            لم تضف رابط درايف شخصي بعد. يُحفظ الرابط محلياً على هذا الجهاز فقط
            للوصول السريع إلى ملفاتك.
          </p>
        )}
      </div>

      <div className="space-y-3 pt-1 border-t border-[var(--line)]">
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <MessageSquare size={15} className="text-[var(--accent)]" />
              <h3 className="text-[13.5px] font-semibold text-[var(--text)] m-0">
                {COURSE_NOTES_SCOPE_TITLE}
              </h3>
            </div>
            {ratingSummary.totalReviews > 0 && (
              <div className="flex items-center gap-1 text-[12px] font-bold text-[var(--text)]">
                <Star
                  size={13}
                  className="text-amber-600 dark:text-amber-400 fill-amber-500"
                />
                <span>{ratingSummary.averageRating}</span>
                <span className="text-[10.5px] text-[var(--text-2)] font-normal">
                  ({ratingSummary.totalReviews})
                </span>
              </div>
            )}
          </div>
          <p className="text-[11px] text-[var(--text-2)] m-0 leading-relaxed">
            {COURSE_NOTES_SCOPE_DESCRIPTION}
          </p>
        </div>

        {isVerifiedStudent ? (
          <form
            onSubmit={handleAddReview}
            className="p-3 bg-[var(--surface)] border border-[var(--line-control)] rounded-[var(--r-control)] space-y-2.5"
          >
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="text-[var(--text-2)] font-medium">
                دفتر{" "}
                <strong className="privacy-sensitive text-[var(--text)]">
                  {cachedStudent?.studentName || cachedStudent?.studentId}
                </strong>{" "}
                (محلي)
              </span>
              <div
                className="flex items-center gap-0.5"
                role="group"
                aria-label="تقييم الصعوبة بالنجوم"
              >
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setNewRating(star)}
                    aria-label={`تقييم ${star} من 5`}
                    aria-pressed={star <= newRating}
                    className="cursor-pointer p-0.5"
                  >
                    <Star
                      size={14}
                      className={
                        star <= newRating
                          ? "text-amber-600 dark:text-amber-400 fill-amber-500"
                          : "text-slate-500 dark:text-slate-400"
                      }
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[var(--text-2)]">
                تقييمي للمساق:
              </span>
              {(["easy", "medium", "hard"] as const).map((diff) => (
                <button
                  key={diff}
                  type="button"
                  aria-pressed={newDifficulty === diff}
                  onClick={() => setNewDifficulty(diff)}
                  className={cn(
                    "px-2 py-0.5 text-[10.5px] font-semibold rounded cursor-pointer transition-colors border",
                    newDifficulty === diff
                      ? diff === "easy"
                        ? "bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800"
                        : diff === "medium"
                          ? "bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800"
                          : "bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800"
                      : "bg-transparent text-[var(--text-2)] border-[var(--line)] hover:bg-[var(--sunken)]",
                  )}
                >
                  {diff === "easy"
                    ? "سهل"
                    : diff === "medium"
                      ? "متوسط"
                      : "صعب"}
                </button>
              ))}
            </div>

            <label htmlFor={`personal-note-${courseId}`} className="sr-only">
              ملاحظاتك الشخصية للمساق
            </label>
            <textarea
              id={`personal-note-${courseId}`}
              maxLength={500}
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="اكتب ملاحظاتك وخلاصة دراستك الشخصية لهذا المساق..."
              rows={2}
              className="w-full p-2 text-[12px] bg-[var(--sunken)] border border-[var(--line-control)] rounded-[var(--r-control)] text-[var(--text)] placeholder:text-[var(--text-2)] outline-none focus:border-[var(--accent)] resize-none"
            />

            <div aria-live="polite">
              {reviewError && (
                <div
                  role="alert"
                  className="text-[11px] text-rose-700 dark:text-rose-300 font-medium"
                >
                  {reviewError}
                </div>
              )}
              {reviewSuccess && (
                <div className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium flex items-center gap-1">
                  <Check size={12} />
                  <span>{reviewSuccess}</span>
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSubmittingReview || !newComment.trim()}
                className="px-3 py-1.5 text-[11px] font-semibold bg-[var(--accent)] text-[var(--text-on-accent)] rounded-[var(--r-control)] hover:opacity-90 disabled:opacity-40 cursor-pointer"
              >
                حفظ الملاحظة الشخصية
              </button>
            </div>
          </form>
        ) : (
          <div className="p-2.5 bg-[var(--sunken)] border border-[var(--line-control)] rounded-[var(--r-control)] flex items-center gap-2 text-[11.5px] text-[var(--text-2)]">
            <Lock
              size={13}
              className="shrink-0 text-amber-700 dark:text-amber-300"
            />
            <span>
              حفظ الملاحظات الشخصية متاح محلياً لحسابك بعد مزامنة سجلك الجامعي من
              Edugate.
            </span>
          </div>
        )}

        {reviews.length > 0 ? (
          <div className="space-y-2 max-h-[180px] overflow-y-auto">
            {reviews.map((rev) => (
              <div
                key={rev.id}
                className="p-2.5 bg-[var(--surface)] border border-[var(--line-control)] rounded-[var(--r-control)] space-y-1 text-[12px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text)] truncate">
                    {rev.studentName || "ملاحظتي المحفوظة"}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className="flex text-amber-600 dark:text-amber-400"
                      aria-label={`التقييم ${rev.rating} من 5`}
                    >
                      {Array.from({ length: 5 }, (_, index) => (
                        <Star
                          key={index}
                          size={11}
                          className={index < rev.rating ? "fill-current" : ""}
                          aria-hidden="true"
                        />
                      ))}
                    </span>
                    <span
                      className={cn(
                        "text-[10px] px-1.5 py-0.5 rounded font-bold",
                        rev.difficulty === "easy"
                          ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                          : rev.difficulty === "medium"
                            ? "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                            : "bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200",
                      )}
                    >
                      {rev.difficulty === "easy"
                        ? "سهل"
                        : rev.difficulty === "medium"
                          ? "متوسط"
                          : "صعب"}
                    </span>
                    {cachedStudent?.studentId &&
                      rev.studentId === cachedStudent.studentId && (
                        <button
                          type="button"
                          onClick={() => handleDeleteNote(rev.id)}
                          aria-label="حذف الملاحظة"
                          title="حذف الملاحظة"
                          className="p-1 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 rounded cursor-pointer"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                  </div>
                </div>
                <p className="text-[11.5px] text-[var(--text-2)] m-0 leading-relaxed">
                  {rev.comment}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[11.5px] text-[var(--text-2)] text-center py-1">
            لا توجد ملاحظات شخصية محفوظة لهذه المادة بعد.
          </p>
        )}
      </div>
    </>
  );
};
