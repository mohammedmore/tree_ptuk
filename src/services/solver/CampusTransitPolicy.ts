import type { CatalogSection } from "./types";

export const CAMPUS_TRANSIT_MINUTES = 120;

function normalizeCampusText(text: unknown): string {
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

function makePairKey(campusA: string, campusB: string): string {
  return campusA < campusB
    ? `${campusA}::${campusB}`
    : `${campusB}::${campusA}`;
}

export class CampusTransitPolicy {
  private readonly defaultInterCampusMinutes: number;
  private readonly matrix: Map<string, number>;

  constructor(
    defaultInterCampusMinutes = CAMPUS_TRANSIT_MINUTES,
    customPairs?: Array<[string, string, number]>,
  ) {
    this.defaultInterCampusMinutes = Math.max(0, defaultInterCampusMinutes);
    this.matrix = new Map<string, number>([
      [makePairKey("arroub", "tulkarm"), CAMPUS_TRANSIT_MINUTES],
      [makePairKey("arroub", "ramallah"), CAMPUS_TRANSIT_MINUTES],
      [makePairKey("ramallah", "tulkarm"), CAMPUS_TRANSIT_MINUTES],
    ]);

    if (Array.isArray(customPairs)) {
      for (const [rawA, rawB, minutes] of customPairs) {
        const cA = this.normalizeCampus(rawA);
        const cB = this.normalizeCampus(rawB);
        if (cA && cB && cA !== cB) {
          this.matrix.set(makePairKey(cA, cB), Math.max(0, minutes));
        }
      }
    }
  }

  public normalizeCampus(rawCampus?: string | null): string | null {
    const clean = normalizeCampusText(rawCampus);
    if (
      !clean ||
      clean === "--" ||
      clean === "-" ||
      clean === "tba" ||
      clean === "غير محدد" ||
      clean === "لم يحدد"
    ) {
      return null;
    }

    if (clean.includes("عروب") || clean.includes("arroub")) {
      return "arroub";
    }
    if (
      clean.includes("طولكرم") ||
      clean.includes("tulkarm") ||
      clean.includes("المقر الرئيسي") ||
      clean.includes("الفرع الرئيسي")
    ) {
      return "tulkarm";
    }
    if (clean.includes("رام الله") || clean.includes("ramallah")) {
      return "ramallah";
    }

    return clean;
  }

  public extractCampus(
    section?: Pick<CatalogSection, "campus" | "building" | "room">,
  ): string | null {
    if (!section) return null;
    const explicit = this.normalizeCampus(section.campus);
    if (explicit) return explicit;

    const hint = normalizeCampusText(
      `${section.building ?? ""} ${section.room ?? ""}`,
    );
    if (!hint) return null;
    if (hint.includes("عروب") || hint.includes("arroub")) return "arroub";
    if (hint.includes("رام الله") || hint.includes("ramallah"))
      return "ramallah";
    if (hint.includes("طولكرم") || hint.includes("tulkarm")) return "tulkarm";
    return null;
  }

  public getRequiredTransitMinutes(
    sectionA?: Pick<CatalogSection, "campus" | "building" | "room">,
    sectionB?: Pick<CatalogSection, "campus" | "building" | "room">,
  ): number {
    const campusA = this.extractCampus(sectionA);
    const campusB = this.extractCampus(sectionB);
    if (!campusA || !campusB || campusA === campusB) {
      return 0;
    }
    const pairKey = makePairKey(campusA, campusB);
    return this.matrix.get(pairKey) ?? this.defaultInterCampusMinutes;
  }

  public hasTransitConflict(
    sectionA: Pick<CatalogSection, "campus" | "building" | "room">,
    blockA: { startMin: number; endMin: number },
    sectionB: Pick<CatalogSection, "campus" | "building" | "room">,
    blockB: { startMin: number; endMin: number },
  ): boolean {
    const requiredMinutes = this.getRequiredTransitMinutes(sectionA, sectionB);
    if (requiredMinutes <= 0) return false;

    const gapMinutes =
      blockA.endMin <= blockB.startMin
        ? blockB.startMin - blockA.endMin
        : blockB.endMin <= blockA.startMin
          ? blockA.startMin - blockB.endMin
          : -1;

    return gapMinutes < requiredMinutes;
  }
}
