import React from "react";
import {
  Lock,
  Bell,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Clock,
  Layers,
  Calendar,
  User,
  MapPin,
  ArrowLeftRight,
  Users,
} from "lucide-react";
import type { Course, ScheduleEntry } from "../../data";
import {
  isSectionClosed,
  getSectionCapacityDetails,
} from "../../core/seatTracker";
import type { CatalogSection } from "../../services/scheduleSolver";
import { analyzeSectionSwap } from "../../core/sectionSwap";
import { cn } from "../../utils";

interface CourseExpandedDrawerProps {
  course: Course;
  coursesById: Map<string, Course>;
  completedCourses: ReadonlySet<string>;
  availableCoursesSet: ReadonlySet<string>;
  plannedSemester?: string;
  isCompleted: boolean;
  isPlanned: boolean;
  sections: CatalogSection[];
  unlockedCourses: Course[];
  activeSemesterSchedule: Record<string, ScheduleEntry>;
  activePlanningSem: string;
  isSpecificSectionTracked: (
    courseCode: string,
    sec: string | number,
  ) => boolean;
  onOpenTrackingModal: (c: Course) => void;
  onOpenDoctorSchedule: (docName: string) => void;
  onSwapSection: (
    courseId: string,
    courseName: string,
    sec: CatalogSection,
  ) => void;
  onToggleSpecificSection: (c: Course, sec: CatalogSection) => void;
  onTogglePlanWithNotice: (c: Course) => void;
}

export const CourseExpandedDrawer: React.FC<CourseExpandedDrawerProps> = ({
  course: c,
  coursesById,
  completedCourses,
  availableCoursesSet,
  plannedSemester,
  isCompleted,
  isPlanned,
  sections,
  unlockedCourses,
  activeSemesterSchedule,
  activePlanningSem,
  isSpecificSectionTracked,
  onOpenTrackingModal,
  onOpenDoctorSchedule,
  onSwapSection,
  onToggleSpecificSection,
  onTogglePlanWithNotice,
}) => {
  return (
    <tr className="bg-[var(--sunken)]/60 border-b border-[var(--line-control)]">
      <td colSpan={8} className="p-4 sm:p-5">
        <div className="space-y-4 max-w-5xl mx-auto animate-in fade-in duration-200">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line-control)] pb-3">
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-[var(--text)]">
                تفاصيل مساق: {c.name} ({c.id})
              </span>
              <span className="text-xs text-[var(--text-2)]">
                · {c.credits} ساعات معتمدة
              </span>
              {isPlanned && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--accent)]/15 text-[var(--accent)]">
                  مضاف في خطة {plannedSemester || "الفصل الحالي"}
                </span>
              )}
            </div>

            {c.seasonal && (
              <div className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/25 flex items-center gap-1.5">
                <AlertCircle
                  size={14}
                  aria-hidden="true"
                  className="text-amber-700 dark:text-amber-400"
                />
                <span>
                  تنبيه مساق موسمي: يطرح في{" "}
                  {c.seasonal === "first"
                    ? "الفصل الأول فقط"
                    : "الفصل الثاني فقط"}
                  ، تأجيله قد يؤخر خطة التخرج!
                </span>
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h4 className="text-xs font-bold text-[var(--text)] flex items-center gap-1.5 m-0">
                <Clock
                  size={14}
                  className="text-[var(--accent)]"
                  aria-hidden="true"
                />
                <span>
                  الشعب المطروحة للفصل الحالي ({sections.length} شعبة):
                </span>
              </h4>
              {sections.length > 0 && (
                <button
                  type="button"
                  onClick={() => onOpenTrackingModal(c)}
                  className="text-[11px] font-bold text-amber-800 dark:text-amber-300 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Bell size={12} aria-hidden="true" />
                  <span>تتبع المقاعد المغلقة</span>
                </button>
              )}
            </div>

            {sections.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {sections.map((sec) => {
                  const isClosed = isSectionClosed(sec.status);
                  const isTracked = isSpecificSectionTracked(c.id, sec.sec);
                  const capInfo = getSectionCapacityDetails(sec, c.id);
                  const daysText = sec.blocks
                    ?.map((b) => `${b.rawTime || ""}`)
                    .filter(Boolean)
                    .join(" | ");

                  const swapAnalysis = analyzeSectionSwap(
                    c.id,
                    sec,
                    activeSemesterSchedule,
                    coursesById,
                  );

                  const hasKnownCapacity =
                    typeof capInfo.registered === "number" &&
                    Number.isFinite(capInfo.registered) &&
                    typeof capInfo.capacity === "number" &&
                    Number.isFinite(capInfo.capacity) &&
                    capInfo.capacity > 0;

                  return (
                    <div
                      key={sec.sec}
                      className={cn(
                        "p-3 rounded-xl border transition-all text-xs flex flex-col justify-between gap-2",
                        isTracked
                          ? "border-amber-500/40 bg-amber-500/10 dark:bg-amber-950/20"
                          : isClosed
                            ? "border-[var(--line-control)] bg-[var(--surface)]"
                            : "border-emerald-500/30 bg-emerald-500/5 dark:bg-emerald-950/15",
                      )}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <span className="font-extrabold text-[13px] text-[var(--text)] font-mono">
                              شعبة {sec.sec}
                            </span>
                            <span
                              className={cn(
                                "text-[10px] px-1.5 py-0.5 rounded font-mono font-bold flex items-center gap-1 border",
                                isClosed
                                  ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20"
                                  : "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/20",
                              )}
                              title={
                                hasKnownCapacity
                                  ? `العدد الحالي: ${capInfo.registered} / السعة: ${capInfo.capacity} طالب`
                                  : capInfo.label
                              }
                            >
                              <Users size={10} aria-hidden="true" />
                              <span>
                                {hasKnownCapacity
                                  ? `${capInfo.registered}/${capInfo.capacity} طالب`
                                  : isClosed
                                    ? "مغلقة (غير محدد)"
                                    : "غير محدد"}
                              </span>
                            </span>
                          </div>
                          {isClosed ? (
                            <span className="text-[10px] px-2 py-0.5 rounded-[6px] font-bold bg-[var(--danger-soft)] text-[var(--danger)] border border-[var(--danger)]/25 flex items-center gap-1">
                              <Lock size={10} aria-hidden="true" />
                              <span>مغلقة</span>
                            </span>
                          ) : (
                            <span className="text-[10px] px-2 py-0.5 rounded-[6px] font-bold bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/25 flex items-center gap-1">
                              <CheckCircle2 size={10} aria-hidden="true" />
                              <span>مفتوحة</span>
                            </span>
                          )}
                        </div>

                        <div className="space-y-1 text-[11px] text-[var(--text-2)]">
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 truncate">
                              <User
                                size={13}
                                aria-hidden="true"
                                className="text-[var(--text-2)] shrink-0"
                              />
                              <span className="truncate">
                                الدكتور: {sec.instructor || "غير محدد"}
                              </span>
                            </div>
                            {sec.instructor &&
                              sec.instructor !== "غير محدد" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenDoctorSchedule(sec.instructor!)
                                  }
                                  className="text-[10px] text-[var(--accent)] hover:underline flex items-center gap-0.5 shrink-0 px-1.5 py-0.5 rounded-[6px] bg-[var(--accent-soft)] cursor-pointer transition-colors"
                                  title={`عرض جدول د. ${sec.instructor} الأسبوعي`}
                                >
                                  <Calendar size={10} aria-hidden="true" />
                                  <span>جدوله</span>
                                </button>
                              )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <MapPin
                              size={13}
                              aria-hidden="true"
                              className="text-[var(--text-2)] shrink-0"
                            />
                            <span className="truncate">
                              القاعة: {sec.room || "غير محددة"}{" "}
                              {sec.building ? `(${sec.building})` : ""}
                            </span>
                          </div>
                          {daysText && (
                            <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-2)] font-mono">
                              <Clock
                                size={12}
                                className="shrink-0"
                                aria-hidden="true"
                              />
                              <span>{daysText}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-[var(--line)] space-y-2">
                        {swapAnalysis.isAlreadyEnrolledInCourse &&
                          (swapAnalysis.isSameSection ? (
                            <div className="w-full text-center py-1 rounded-[6px] bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/20 font-bold text-[10px]">
                              شعبتك المسجلة حالياً بالجدول
                            </div>
                          ) : swapAnalysis.canSwap ? (
                            <button
                              type="button"
                              onClick={() => onSwapSection(c.id, c.name, sec)}
                              className="w-full py-1.5 rounded-[8px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                              title={`تبديل شعبتك الحالية (شعبة ${swapAnalysis.currentSectionNumber}) بهذه الشعبة دون أي تعارض في ${activePlanningSem}`}
                            >
                              <ArrowLeftRight size={12} aria-hidden="true" />
                              <span>تبديل فوري متوافق (بدون تعارض)</span>
                            </button>
                          ) : (
                            <div
                              className="w-full px-2 py-1 rounded-md bg-rose-500/10 border border-rose-500/25 text-rose-700 dark:text-rose-300 font-semibold text-[10px] flex items-center justify-center gap-1 text-center"
                              title={`التبديل يتعارض مع: ${swapAnalysis.conflictingCourseName} (${swapAnalysis.conflictingTime})`}
                            >
                              <AlertTriangle
                                size={11}
                                aria-hidden="true"
                                className="text-rose-700 dark:text-rose-400 shrink-0"
                              />
                              <span className="truncate">
                                يتعارض مع {swapAnalysis.conflictingCourseName}
                              </span>
                            </div>
                          ))}

                        <div className="flex items-center justify-between">
                          {isClosed ? (
                            <button
                              type="button"
                              onClick={() => onToggleSpecificSection(c, sec)}
                              className={cn(
                                "px-2.5 py-1 rounded-lg font-bold text-[11px] transition-colors flex items-center gap-1 cursor-pointer",
                                isTracked
                                  ? "bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40"
                                  : "bg-amber-700 hover:bg-amber-800 text-white",
                              )}
                            >
                              <Bell
                                size={11}
                                aria-hidden="true"
                                className={isTracked ? "fill-amber-600" : ""}
                              />
                              <span>
                                {isTracked ? "قيد المراقبة" : "تتبع الشعبة"}
                              </span>
                            </button>
                          ) : (
                            <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                              جاهزة للتسجيل المباشر
                            </span>
                          )}

                          {!isCompleted && (
                            <button
                              type="button"
                              onClick={() => onTogglePlanWithNotice(c)}
                              className={cn(
                                "text-[11px] font-bold cursor-pointer hover:underline",
                                isPlanned
                                  ? "text-rose-700 dark:text-rose-300"
                                  : "text-[var(--accent)]",
                              )}
                            >
                              {isPlanned ? "إزالة من الخطة" : "+ إضافة للخطة"}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-3.5 rounded-xl border border-dashed border-[var(--line-control)] bg-[var(--surface)] text-center text-xs text-[var(--text-2)]">
                لا تتوفر شعب معلنة لهذا المساق حالياً في جدول الكتالوج.
              </div>
            )}
          </div>

          {unlockedCourses.length > 0 && (
            <div className="pt-2 border-t border-[var(--line-control)]">
              <h4 className="text-xs font-bold text-[var(--text)] mb-2 flex items-center gap-1.5 m-0">
                <Layers
                  size={14}
                  aria-hidden="true"
                  className="text-[var(--accent)]"
                />
                <span>
                  المساقات اللاحقة التي تعتمد على هذا المساق (
                  {unlockedCourses.length}):
                </span>
              </h4>
              <div className="flex flex-wrap gap-2">
                {unlockedCourses.map((u) => {
                  const uCompleted = completedCourses.has(u.id);
                  const uAvailable = availableCoursesSet.has(u.id);

                  return (
                    <div
                      key={u.id}
                      className={cn(
                        "px-2.5 py-1.5 rounded-[8px] border text-xs font-medium flex items-center gap-2",
                        uCompleted
                          ? "bg-[var(--accent-soft)] border-[var(--accent)]/30 text-[var(--accent)]"
                          : uAvailable
                            ? "bg-[var(--surface)] border-[var(--line-control)] text-[var(--text)]"
                            : "bg-[var(--surface)] border-[var(--line)] text-[var(--text-2)]",
                      )}
                    >
                      <span className="font-bold">{u.name}</span>
                      <span className="text-[10px] font-mono">({u.id})</span>
                      {uCompleted ? (
                        <span className="text-[10px] text-[var(--accent)] font-bold">
                          منجزة
                        </span>
                      ) : uAvailable ? (
                        <span className="text-[10px] text-[var(--text)] font-bold">
                          متاحة للتسجيل
                        </span>
                      ) : (
                        <span className="text-[10px] text-[var(--text-2)]">
                          تنتظر متطلبات أخرى
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </td>
    </tr>
  );
};
