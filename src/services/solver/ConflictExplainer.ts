import {
  normalizeDayKey,
  parseTimeToMinutes,
} from "../../core/scheduleTimeParser";
import { CAMPUS_TRANSIT_MINUTES } from "./CampusTransitPolicy";
import { ConflictDetector } from "./ConflictDetector";
import type {
  CatalogCourse,
  CatalogScheduleFilters,
  CatalogSection,
  ConflictAutoFix,
  ConflictExplanation,
} from "./types";

const DEFAULT_COMMUTER_EARLIEST_MIN = 9 * 60; // 09:00
const DEFAULT_COMMUTER_LATEST_MIN = 15 * 60 + 30; // 15:30

function sectionKey(section?: CatalogSection): string {
  return String(section?.sec ?? "").trim();
}

export class ConflictExplainer {
  constructor(
    private readonly detector: ConflictDetector = new ConflictDetector(),
  ) {}

  private isSectionOutsideWindow(
    section: CatalogSection,
    earliestMin: number | null,
    latestMin: number | null,
  ): boolean {
    if (
      this.detector.isOnlineComponent(section) ||
      this.detector.isTbaSection(section)
    ) {
      return false;
    }
    const blocks = this.detector.normalizeSectionBlocks(section);
    return blocks.some((b) => {
      if (b.isOnline || !b.isValid) return false;
      if (earliestMin !== null && b.startMin < earliestMin) return true;
      if (latestMin !== null && b.endMin > latestMin) return true;
      return false;
    });
  }

  public explain(
    courses: CatalogCourse[] = [],
    filters: CatalogScheduleFilters = {},
  ): ConflictExplanation {
    if (!Array.isArray(courses) || courses.length === 0) {
      return { hasConflict: false, summary: "", details: [], autoFixes: [] };
    }

    const offDays = new Set(
      (filters.freeDays ?? []).map(normalizeDayKey).filter(Boolean) as string[],
    );
    const excludedSections = new Map<string, Set<string>>(
      Object.entries(filters.excludedSections ?? {}).map(
        ([courseCode, sections]) => [
          courseCode,
          new Set((sections ?? []).map(String)),
        ],
      ),
    );
    const commuterExcludedSections = new Map<string, Set<string>>(
      Object.entries(filters.commuterExcludedSections ?? {}).map(
        ([courseCode, sections]) => [
          courseCode,
          new Set((sections ?? []).map(String)),
        ],
      ),
    );
    const pinnedSections = new Map<string, string>(
      Object.entries(filters.pinnedSections ?? {}).map(
        ([courseCode, section]) => [courseCode, String(section)],
      ),
    );

    const hasExplicitCommuterRange = Boolean(
      filters.commuterTimeRange?.earliest || filters.commuterTimeRange?.latest,
    );
    const earliestCommuterMin = filters.commuterTimeRange?.earliest
      ? parseTimeToMinutes(filters.commuterTimeRange.earliest)
      : null;
    const latestCommuterMin = filters.commuterTimeRange?.latest
      ? parseTimeToMinutes(filters.commuterTimeRange.latest)
      : null;

    const details: string[] = [];
    const autoFixes: ConflictAutoFix[] = [];
    const eligibleSectionsByCourse = new Map<
      string,
      {
        course: CatalogCourse;
        available: CatalogSection[];
        name: string;
        code: string;
      }
    >();

    for (const course of courses) {
      const code = String(course.code ?? course.id ?? "");
      const name = String(course.name ?? code);
      const rawSections = Array.isArray(course.sections) ? course.sections : [];

      // Zero-section courses pass through in the CSP solver and do not block scheduling
      if (rawSections.length === 0) {
        continue;
      }

      const pinned = pinnedSections.get(code);
      const exclusions = excludedSections.get(code) ?? new Set<string>();
      const explicitCommuterExclusions =
        commuterExcludedSections.get(code) ?? new Set<string>();

      let prunedByCommuterRangeCount = 0;

      const available = rawSections.filter((section) => {
        const secKey = sectionKey(section);
        if (exclusions.has(secKey) || explicitCommuterExclusions.has(secKey)) {
          return false;
        }
        if (pinned && secKey !== pinned) return false;

        if (filters.genderPreference && filters.genderPreference !== "all") {
          const secGender = section.gender || "";
          if (
            filters.genderPreference === "male" &&
            (secGender.includes("طالبات") || secGender.includes("إناث"))
          ) {
            return false;
          }
          if (
            filters.genderPreference === "female" &&
            (secGender.includes("طلاب") || secGender.includes("ذكور"))
          ) {
            return false;
          }
        }

        const isOnline = this.detector.isOnlineComponent(section);
        const isTba = this.detector.isTbaSection(section);

        if (
          offDays.size > 0 &&
          !isOnline &&
          !isTba &&
          (section.blocks ?? []).some((block) =>
            (block.days ?? [])
              .map(normalizeDayKey)
              .some((day) => day && offDays.has(day)),
          )
        ) {
          return false;
        }

        if (
          hasExplicitCommuterRange &&
          this.isSectionOutsideWindow(
            section,
            earliestCommuterMin,
            latestCommuterMin,
          )
        ) {
          prunedByCommuterRangeCount += 1;
          return false;
        }

        return true;
      });

      if (available.length === 0) {
        if (pinned) {
          details.push(
            `الشعبة المثبتة للمادة "${name}" (شعبة ${pinned}) تتعارض مع فلاتر الأيام أو مستبعدة.`,
          );
          autoFixes.push({
            type: "unpin_section",
            courseCode: code,
            label: `إلغاء تثبيت شعبة "${name}"`,
          });
        } else if (offDays.size > 0) {
          details.push(
            `جميع شعب المادة "${name}" تتعارض مع أيام العطلة المحددة.`,
          );
          if (!autoFixes.some((f) => f.type === "clear_free_days")) {
            autoFixes.push({
              type: "clear_free_days",
              label: "إلغاء أيام العطلة المحددة",
            });
          }
        } else if (
          explicitCommuterExclusions.size > 0 ||
          prunedByCommuterRangeCount > 0
        ) {
          details.push(
            `تم استبعاد جميع شعب المادة "${name}" بسبب قيود أوقات الدوام (فلاتر الوقت للمواصلات).`,
          );
          if (!autoFixes.some((f) => f.type === "clear_commuter_filter")) {
            autoFixes.push({
              type: "clear_commuter_filter",
              courseCode: code,
              label: `تعديل فلاتر أوقات الدوام لمادة "${name}"`,
            });
          }
        } else if (exclusions.size > 0) {
          // Compatibility check for legacy callers (e.g., regressionRemediation 10.1) that fold commuter-filtered sections directly into excludedSections
          const excludedList = rawSections.filter((s) =>
            exclusions.has(sectionKey(s)),
          );
          const allOutsideDefaultCommuterWindow =
            excludedList.length > 0 &&
            excludedList.every((s) =>
              this.isSectionOutsideWindow(
                s,
                DEFAULT_COMMUTER_EARLIEST_MIN,
                DEFAULT_COMMUTER_LATEST_MIN,
              ),
            );

          if (allOutsideDefaultCommuterWindow) {
            details.push(
              `تم استبعاد جميع شعب المادة "${name}" بسبب قيود أوقات الدوام (فلاتر الوقت للرحلة/المواصلات).`,
            );
            if (!autoFixes.some((f) => f.type === "clear_commuter_filter")) {
              autoFixes.push({
                type: "clear_commuter_filter",
                courseCode: code,
                label: `تعديل فلاتر أوقات الدوام لمادة "${name}"`,
              });
            }
          } else {
            details.push(`تم استبعاد جميع شعب المادة "${name}" يدوياً.`);
            autoFixes.push({
              type: "clear_exclusions",
              courseCode: code,
              label: `إلغاء استبعاد شعب "${name}"`,
            });
          }
        } else {
          details.push(`لا تتوفر أي شعب مناسبة للمادة "${name}".`);
          autoFixes.push({
            type: "remove_course",
            courseCode: code,
            label: `إزالة مادة "${name}"`,
          });
        }
      } else {
        eligibleSectionsByCourse.set(code, { course, available, name, code });
      }
    }

    // Pairwise conflicts check (including inter-campus transit buffer diagnostics)
    const validCourses = Array.from(eligibleSectionsByCourse.values());
    for (let i = 0; i < validCourses.length; i++) {
      for (let j = i + 1; j < validCourses.length; j++) {
        const c1 = validCourses[i];
        const c2 = validCourses[j];
        if (!c1 || !c2) continue;

        let allConflict = true;
        let allTransitOnly = true;

        for (const s1 of c1.available) {
          for (const s2 of c2.available) {
            if (!this.detector.hasConflict([{ section: s1 }], s2)) {
              allConflict = false;
              allTransitOnly = false;
              break;
            }
            if (!this.detector.hasTransitOnlyConflict(s1, s2)) {
              allTransitOnly = false;
            }
          }
          if (!allConflict) break;
        }

        if (allConflict) {
          if (allTransitOnly) {
            details.push(
              `تعارض تنقل بين الحرمين بين "${c1.name}" و "${c2.name}" (يتطلب فارق ${CAMPUS_TRANSIT_MINUTES} دقيقة على الأقل للتنقل بين الفروع).`,
            );
          } else {
            details.push(
              `تعارض كامل في المواعيد بين "${c1.name}" و "${c2.name}" (جميع الشعب المتاحة متداخلة).`,
            );
          }

          if (
            !autoFixes.some(
              (f) => f.type === "remove_course" && f.courseCode === c2.code,
            )
          ) {
            autoFixes.push({
              type: "remove_course",
              courseCode: c2.code,
              label: `استبعاد "${c2.name}" لحل التعارض`,
            });
          }
        }
      }
    }

    if (details.length === 0 && validCourses.length > 0) {
      if (filters.maxGap !== null && filters.maxGap !== undefined) {
        details.push(
          `شرط أقصى فراغ بين المحاضرات (${filters.maxGap} ساعة) يمنع اكتمال أي جدول.`,
        );
        autoFixes.push({
          type: "remove_max_gap",
          label: "إلغاء شرط أقصى فراغ",
        });
      } else {
        details.push(
          "يوجد تداخل بين مواعيد بعض المواد المختارة يمنع تكوين جدول موحد.",
        );
        const last = courses[courses.length - 1];
        if (last) {
          const lastCode = String(last.code ?? last.id ?? "");
          const lastName = String(last.name ?? lastCode);
          autoFixes.push({
            type: "remove_course",
            courseCode: lastCode,
            label: `إزالة مادة "${lastName}"`,
          });
        }
      }
    }

    return {
      hasConflict: details.length > 0,
      summary:
        details.length > 0
          ? "تعذر تكوين جدول بسبب وجود تعارضات في الأوقات أو قيود الفلترة"
          : "",
      details,
      autoFixes,
    };
  }
}
