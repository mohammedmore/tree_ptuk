import {
  normalizeDayKey,
  parseTimeToMinutes,
  type CanonicalDay,
} from "../../core/scheduleTimeParser";
import { CampusTransitPolicy } from "./CampusTransitPolicy";
import type { CatalogSection, ScheduleBlock } from "./types";

export interface NormalizedBlock {
  days: CanonicalDay[];
  startMin: number;
  endMin: number;
  isOnline: boolean;
  isValid: boolean;
}

export type OnlineCheckInput = {
  sec?: string;
  room?: string;
  instructor?: string;
  rawTime?: string;
  isOnline?: boolean;
  start?: number;
  end?: number;
  days?: string[];
};

export function normalizeArabicSolverText(text: unknown): string {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ـ/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export class ConflictDetector {
  constructor(
    private readonly transitPolicy: CampusTransitPolicy = new CampusTransitPolicy(),
  ) {}

  public isOnlineComponent(sectionOrBlock?: OnlineCheckInput): boolean {
    if (!sectionOrBlock) return false;
    if (sectionOrBlock.isOnline === true) return true;

    const room = (sectionOrBlock.room ?? "").trim();
    const isVirtualRoom =
      ["1000", "2050", "5000", "10000", "11111"].includes(room) ||
      room.includes("5000") ||
      room.includes("10000");
    if (isVirtualRoom) {
      return true;
    }

    if (typeof sectionOrBlock.start === "number") {
      if (
        (sectionOrBlock.start >= 16 && sectionOrBlock.start <= 24) ||
        sectionOrBlock.start >= 16 * 60
      ) {
        return true;
      }
    }

    const combined = normalizeArabicSolverText(
      `${sectionOrBlock.sec ?? ""} ${sectionOrBlock.room ?? ""} ${sectionOrBlock.instructor ?? ""} ${sectionOrBlock.rawTime ?? ""}`,
    );
    if (
      combined.includes("الكتروني") ||
      combined.includes("online") ||
      combined.includes("عن بعد") ||
      combined.includes("moodle") ||
      combined.includes("مسجل")
    ) {
      return true;
    }

    if (sectionOrBlock.start === 0 && sectionOrBlock.end === 0) {
      return true;
    }

    return false;
  }

  public isTbaSection(section?: CatalogSection): boolean {
    if (!section) return false;
    const rawTime = normalizeArabicSolverText(section.rawTime || "");
    const room = normalizeArabicSolverText(section.room || "");
    if (
      rawTime.includes("tba") ||
      rawTime.includes("لم يحدد") ||
      rawTime.includes("غير محدد") ||
      room.includes("tba") ||
      room.includes("لم يحدد")
    ) {
      return true;
    }
    const blocks = Array.isArray(section.blocks) ? section.blocks : [];
    if (blocks.length === 0) return true;
    return blocks.every(
      (b) =>
        (!b.days || b.days.length === 0) &&
        parseTimeToMinutes(b.start) === null,
    );
  }

  public normalizeBlock(block: ScheduleBlock): NormalizedBlock {
    const isOnline = this.isOnlineComponent(block);
    const days = Array.isArray(block.days)
      ? (block.days.map(normalizeDayKey).filter(Boolean) as CanonicalDay[])
      : [];
    const startMin = parseTimeToMinutes(block.start);
    const endMin = parseTimeToMinutes(block.end);
    const isValid =
      isOnline ||
      (startMin !== null &&
        endMin !== null &&
        endMin > startMin &&
        days.length > 0);

    return {
      days,
      startMin: startMin ?? 0,
      endMin: endMin ?? 0,
      isOnline,
      isValid,
    };
  }

  public normalizeSectionBlocks(section?: CatalogSection): NormalizedBlock[] {
    if (!section || !Array.isArray(section.blocks)) return [];
    return section.blocks.map((b) => this.normalizeBlock(b));
  }

  public hasConflict(
    schedule: Array<{ section: CatalogSection } | CatalogSection>,
    newSection: CatalogSection,
  ): boolean {
    if (!Array.isArray(schedule) || !newSection) return true;

    const rawCandidateBlocks = Array.isArray(newSection.blocks)
      ? newSection.blocks
      : [];
    if (
      rawCandidateBlocks.length === 0 ||
      this.isOnlineComponent(newSection) ||
      this.isTbaSection(newSection)
    ) {
      return false;
    }

    const candidateBlocks = this.normalizeSectionBlocks(newSection);

    // 1. Validate candidate blocks and detect self-conflicts within newSection
    for (let i = 0; i < candidateBlocks.length; i++) {
      const b1 = candidateBlocks[i];
      if (!b1 || !b1.isValid) return true;
      if (b1.isOnline) continue;

      for (let j = i + 1; j < candidateBlocks.length; j++) {
        const b2 = candidateBlocks[j];
        if (!b2 || !b2.isValid) return true;
        if (b2.isOnline) continue;

        const sharedDay = b1.days.some((d) => b2.days.includes(d));
        if (sharedDay && b1.startMin < b2.endMin && b2.startMin < b1.endMin) {
          return true;
        }
      }
    }

    // 2. Check conflicts (overlap + campus transit buffer) against assigned sections
    for (const selected of schedule) {
      const assignedSection =
        selected && "section" in selected ? selected.section : selected;
      if (
        !assignedSection ||
        this.isOnlineComponent(assignedSection) ||
        this.isTbaSection(assignedSection)
      ) {
        continue;
      }

      const rawAssignedBlocks = Array.isArray(assignedSection.blocks)
        ? assignedSection.blocks
        : [];
      if (rawAssignedBlocks.length === 0) continue;

      const assignedBlocks = this.normalizeSectionBlocks(assignedSection);
      for (const assignedBlock of assignedBlocks) {
        if (!assignedBlock.isValid) return true;
        if (assignedBlock.isOnline) continue;

        for (const candidateBlock of candidateBlocks) {
          if (candidateBlock.isOnline) continue;

          const sharedDay = assignedBlock.days.some((day) =>
            candidateBlock.days.includes(day),
          );
          if (!sharedDay) continue;

          if (
            assignedBlock.startMin < candidateBlock.endMin &&
            candidateBlock.startMin < assignedBlock.endMin
          ) {
            return true;
          }

          if (
            this.transitPolicy.hasTransitConflict(
              assignedSection,
              {
                startMin: assignedBlock.startMin,
                endMin: assignedBlock.endMin,
              },
              newSection,
              {
                startMin: candidateBlock.startMin,
                endMin: candidateBlock.endMin,
              },
            )
          ) {
            return true;
          }
        }
      }
    }

    return false;
  }

  public hasTransitOnlyConflict(
    sectionA: CatalogSection,
    sectionB: CatalogSection,
  ): boolean {
    if (
      this.isOnlineComponent(sectionA) ||
      this.isOnlineComponent(sectionB) ||
      this.isTbaSection(sectionA) ||
      this.isTbaSection(sectionB)
    ) {
      return false;
    }

    const blocksA = this.normalizeSectionBlocks(sectionA);
    const blocksB = this.normalizeSectionBlocks(sectionB);
    let hasTransitIssue = false;

    for (const bA of blocksA) {
      if (!bA.isValid || bA.isOnline) continue;
      for (const bB of blocksB) {
        if (!bB.isValid || bB.isOnline) continue;
        if (!bA.days.some((d) => bB.days.includes(d))) continue;

        if (bA.startMin < bB.endMin && bB.startMin < bA.endMin) {
          return false;
        }
        if (
          this.transitPolicy.hasTransitConflict(
            sectionA,
            { startMin: bA.startMin, endMin: bA.endMin },
            sectionB,
            { startMin: bB.startMin, endMin: bB.endMin },
          )
        ) {
          hasTransitIssue = true;
        }
      }
    }

    return hasTransitIssue;
  }
}
