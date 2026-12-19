import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  initDatabaseStore,
  upsertCatalogCourses,
  updateSyncStatus,
  saveAcademicCalendar,
} from "./db.js";
import { AUTHENTIC_FALLBACK_CALENDAR } from "./services/scrapers/academicCalendarScraper.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Extract courses from src/data.ts using regex to avoid TypeScript compilation issues
function extractCoursesFromDataTs() {
  const dataTsPath = join(__dirname, "..", "src", "data.ts");
  const content = readFileSync(dataTsPath, "utf8");

  const coursesMatch = content.match(
    /export const courses:\s*Course\[\]\s*=\s*\[([\s\S]*?)\];/,
  );
  if (!coursesMatch) {
    throw new Error("Could not find 'export const courses' in src/data.ts");
  }

  const rawCoursesBlock = coursesMatch[1];
  const courseRegex =
    /\{[\s\S]*?id:\s*"([^"]+)"[\s\S]*?name:\s*"([^"]+)"[\s\S]*?prerequisites:\s*(\[[^\]]*\])[\s\S]*?credits:\s*(\d+)[\s\S]*?category:\s*"([^"]+)"([\s\S]*?)\}/g;

  const courses = [];
  let match;

  while ((match = courseRegex.exec(rawCoursesBlock)) !== null) {
    const [, id, name, prereqsRaw, credits, category, rest] = match;

    let prerequisites = [];
    try {
      prerequisites = JSON.parse(prereqsRaw.replace(/'/g, '"'));
    } catch {
      prerequisites = (prereqsRaw.match(/"([^"]+)"/g) || []).map((s) =>
        s.replace(/"/g, ""),
      );
    }

    const coPrereqsMatch = rest.match(/coPrerequisites:\s*(\[[^\]]*\])/);
    let coPrerequisites = [];
    if (coPrereqsMatch) {
      try {
        coPrerequisites = JSON.parse(coPrereqsMatch[1].replace(/'/g, '"'));
      } catch {
        coPrerequisites = (coPrereqsMatch[1].match(/"([^"]+)"/g) || []).map(
          (s) => s.replace(/"/g, ""),
        );
      }
    }

    const seasonalMatch = rest.match(/seasonal:\s*"([^"]+)"/);
    const seasonal = seasonalMatch ? seasonalMatch[1] : undefined;

    const minCreditsMatch = rest.match(/minCredits:\s*(\d+)/);
    const minCredits = minCreditsMatch ? Number(minCreditsMatch[1]) : undefined;

    courses.push({
      id,
      code: id,
      name,
      prerequisites,
      coPrerequisites,
      credits: Number(credits),
      category,
      seasonal,
      minCredits,
    });
  }

  return courses;
}

// Extract recommended semesters and common names from constants.ts
function extractConstants() {
  const constPath = join(__dirname, "..", "src", "constants.ts");
  const content = readFileSync(constPath, "utf8");

  const commonNames = {};
  const commonNamesMatch = content.match(
    /export const courseCommonNames:\s*Record<string, string>\s*=\s*\{([\s\S]*?)\};/,
  );
  if (commonNamesMatch) {
    const lines = commonNamesMatch[1].split("\n");
    for (const line of lines) {
      const m = line.match(/"([^"]+)":\s*"([^"]+)"/);
      if (m) commonNames[m[1]] = m[2];
    }
  }

  const recommendedSemesters = {};
  const recMatch = content.match(
    /export const courseRecommendedSemesters:\s*Record<string, string>\s*=\s*\{([\s\S]*?)\};/,
  );
  if (recMatch) {
    const lines = recMatch[1].split("\n");
    for (const line of lines) {
      const m = line.match(/"([^"]+)":\s*"([^"]+)"/);
      if (m) recommendedSemesters[m[1]] = m[2];
    }
  }

  return { commonNames, recommendedSemesters };
}

export async function seedDatabase() {
  console.log("🌱 Seeding database from curricula and constants...");
  await initDatabaseStore();
  const cseCourses = extractCoursesFromDataTs();
  const { commonNames, recommendedSemesters } = extractConstants();

  const enrichedCseCourses = cseCourses.map((c) => ({
    ...c,
    commonName: commonNames[c.id] || null,
    recommendedSemester:
      recommendedSemesters[c.id] || "السنة الأولى - الفصل الأول",
    sections: [], // Real sections must only be synced from live PTUK schedule scraper
  }));

  // Upsert all CSE courses into catalog
  const catalogResult = await upsertCatalogCourses(
    enrichedCseCourses.map((c) => ({
      code: c.id,
      name: c.name,
      type: c.category,
      sections: c.sections,
    })),
  );

  // Update sync status with accurate persisted totals
  updateSyncStatus({
    lastSyncTime: new Date().toISOString(),
    lastSyncStatus: "success",
    totalCourses: catalogResult.totalCourses,
    totalSections:
      catalogResult.totalSections ?? catalogResult.insertedSections,
    totalBlocks: catalogResult.totalBlocks ?? 0,
    durationSeconds: 1.2,
  });

  // Seed official PTUK Academic Calendar
  saveAcademicCalendar(structuredClone(AUTHENTIC_FALLBACK_CALENDAR));

  console.log(
    `✅ Seeded ${catalogResult.totalCourses} courses into SQLite catalog and initialized academic calendar.`,
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  seedDatabase().catch((err) => {
    console.error("❌ Seeding failed:", err);
    process.exit(1);
  });
}
