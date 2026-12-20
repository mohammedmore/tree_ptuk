import {
  normalizeCourseQueryLimit,
  sqliteUpsertCoursesBatch,
  sqliteGetCourses,
  sqliteGetCourseTotals,
} from "../sqliteDb.js";

export class CourseRepository {
  constructor({
    majorRepository,
    supabaseAdapter,
    calendarSyncRepository,
  } = {}) {
    this.majorRepository = majorRepository || null;
    this.supabaseAdapter = supabaseAdapter || null;
    this.calendarSyncRepository = calendarSyncRepository || null;
  }

  /**
   * Queries courses across Supabase (if configured) or SQLite with consistent
   * codes, majorId, search, limit, offset, and whitelisted fields filtering.
   */
  async getCourses(filter = {}) {
    const { codes, search, majorId, limit = 500, offset = 0, fields } = filter;

    if (normalizeCourseQueryLimit(limit, 50000, 500) === 0) {
      return [];
    }

    let effectiveCodes = null;
    if (Array.isArray(codes)) {
      effectiveCodes = codes.map((c) => String(c).trim()).filter(Boolean);
      if (effectiveCodes.length === 0) {
        return [];
      }
    }

    let majorCourseCodes = null;
    if (majorId) {
      const major = this.majorRepository
        ? this.majorRepository.getMajorById(majorId)
        : null;
      if (
        !major ||
        !Array.isArray(major.courses) ||
        major.courses.length === 0
      ) {
        return [];
      }
      majorCourseCodes = major.courses
        .map((c) => String(c.id || c.code || "").trim())
        .filter(Boolean);
      if (majorCourseCodes.length === 0) {
        return [];
      }
      const majorSet = new Set(majorCourseCodes);
      if (effectiveCodes && effectiveCodes.length > 0) {
        effectiveCodes = effectiveCodes.filter((c) => majorSet.has(c));
        if (effectiveCodes.length === 0) {
          return [];
        }
      } else {
        effectiveCodes = majorCourseCodes;
      }
    }

    if (this.supabaseAdapter?.isConfigured()) {
      const remoteCourses = await this.supabaseAdapter.fetchCourses({
        codes: effectiveCodes,
        majorCourseCodes: majorCourseCodes || undefined,
        search,
        limit,
        offset,
        fields,
      });

      if (Array.isArray(remoteCourses)) {
        // Cache full course objects locally only when not field-projected
        if ((!fields || fields.length === 0) && remoteCourses.length > 0) {
          try {
            sqliteUpsertCoursesBatch(remoteCourses);
          } catch {
            // Non-fatal local cache refresh failure
          }
        }
        return remoteCourses;
      }
    }

    return sqliteGetCourses({
      codes: effectiveCodes || undefined,
      search,
      fields,
      limit,
      offset,
    });
  }

  /**
   * Returns a single course by normalized code.
   */
  async getCourseByCode(code) {
    if (!code) return null;
    const norm = String(code).trim();
    if (!norm) return null;

    const localRows = sqliteGetCourses({ codes: [norm], limit: 1, offset: 0 });
    if (localRows.length > 0) {
      return localRows[0];
    }

    const remoteRows = await this.getCourses({ codes: [norm], limit: 1 });
    return remoteRows[0] || null;
  }

  /**
   * Upserts catalog courses atomically into SQLite and updates persisted full-catalog totals.
   * Passing `sections: []` deletes existing sections for that course; omitting `sections` preserves them.
   */
  async upsertCatalogCourses(catalog) {
    if (!Array.isArray(catalog)) {
      return {
        insertedCourses: 0,
        insertedSections: 0,
        insertedBlocks: 0,
        totalCourses: 0,
        totalSections: 0,
        totalBlocks: 0,
      };
    }

    const validItems = catalog.filter((item) => item && item.code);
    let insertedSections = 0;
    let insertedBlocks = 0;

    for (const item of validItems) {
      if (Array.isArray(item.sections)) {
        insertedSections += item.sections.length;
        for (const sec of item.sections) {
          if (Array.isArray(sec?.blocks)) {
            insertedBlocks += sec.blocks.length;
          }
        }
      }
    }

    sqliteUpsertCoursesBatch(validItems);

    const totals = sqliteGetCourseTotals();
    if (this.calendarSyncRepository) {
      this.calendarSyncRepository.updateSyncStatus({
        totalCourses: totals.totalCourses,
        totalSections: totals.totalSections,
        totalBlocks: totals.totalBlocks,
      });
    }

    return {
      insertedCourses: validItems.length,
      insertedSections,
      insertedBlocks,
      totalCourses: totals.totalCourses,
      totalSections: totals.totalSections,
      totalBlocks: totals.totalBlocks,
    };
  }
}
