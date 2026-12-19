import { createClient } from "@supabase/supabase-js";
import {
  ALLOWED_COURSE_FIELDS,
  normalizeCourseQueryLimit,
  projectCourseFields,
} from "../sqliteDb.js";

const SECTION_SELECT = `
  id,
  sec_number,
  instructor,
  room,
  building,
  status,
  section_blocks (
    day,
    start_hour,
    end_hour,
    raw_time
  )
`.trim();

function escapePostgrestIlike(term) {
  const stripped = String(term)
    .trim()
    .replace(/^[,()\s]+|[,()\s]+$/g, "");
  if (!stripped) return "";
  return stripped.replace(/[\\%_]/g, "\\$&").replace(/[,()]+\s*/g, "%");
}

function formatSupabaseCourseRow(course, includeSections = true) {
  const formatted = {};
  if (course.code !== undefined) formatted.code = course.code;
  if (course.name !== undefined) formatted.name = course.name;
  if (course.type !== undefined) formatted.type = course.type;

  if (includeSections) {
    formatted.sections = (course.sections || []).map((sec) => {
      const secBlocks = new Map();
      (sec.section_blocks || []).forEach((b) => {
        const k = `${b.start_hour}-${b.end_hour}`;
        if (!secBlocks.has(k)) {
          secBlocks.set(k, {
            days: [],
            start: Number(b.start_hour),
            end: Number(b.end_hour),
            rawTime: b.raw_time,
          });
        }
        secBlocks.get(k).days.push(b.day);
      });
      return {
        sec: sec.sec_number,
        instructor: sec.instructor,
        room: sec.room,
        building: sec.building,
        status: sec.status,
        blocks: Array.from(secBlocks.values()),
      };
    });
  }

  return formatted;
}

export class SupabaseSyncAdapter {
  constructor(options = {}) {
    if (options.supabaseClient !== undefined) {
      this.client = options.supabaseClient;
    } else {
      const hasExplicitUrl =
        typeof options.url === "string" && options.url.trim().length > 0;
      const isTestBlocked =
        process.env.NODE_ENV === "test" &&
        !hasExplicitUrl &&
        process.env.ALLOW_REMOTE_SUPABASE_IN_TEST !== "true";
      if (isTestBlocked) {
        this.client = null;
        return;
      }

      const url = options.url ?? process.env.SUPABASE_URL?.trim();
      const key =
        options.serviceRoleKey ?? process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
      if (url && key) {
        try {
          this.client = createClient(url, key);
        } catch (err) {
          console.warn("⚠️ Could not initialize Supabase client:", err.message);
          this.client = null;
        }
      } else {
        this.client = null;
      }
    }
  }

  isConfigured() {
    return Boolean(this.client);
  }

  getClient() {
    return this.client;
  }

  /**
   * Fetches courses from Supabase applying codes, majorCourseCodes, search, limit, offset, and whitelisted fields.
   * Returns null if Supabase is unconfigured or the query fails (signaling fallback to SQLite).
   * Returns [] faithfully if Supabase succeeds with 0 matching rows.
   */
  async fetchCourses(filter = {}) {
    if (!this.client) return null;

    const {
      codes,
      majorCourseCodes,
      search,
      limit = 500,
      offset = 0,
      fields,
    } = filter;

    const safeLimit = normalizeCourseQueryLimit(limit, 10000, 500);
    if (safeLimit === 0) {
      return [];
    }

    let effectiveCodes = null;
    if (Array.isArray(codes)) {
      effectiveCodes = codes.map((c) => String(c).trim()).filter(Boolean);
      if (effectiveCodes.length === 0) {
        return [];
      }
    }

    if (Array.isArray(majorCourseCodes)) {
      const majorSet = new Set(
        majorCourseCodes.map((c) => String(c).trim()).filter(Boolean),
      );
      if (majorSet.size === 0) {
        return [];
      }
      if (effectiveCodes && effectiveCodes.length > 0) {
        effectiveCodes = effectiveCodes.filter((c) => majorSet.has(c));
        if (effectiveCodes.length === 0) {
          return [];
        }
      } else {
        effectiveCodes = Array.from(majorSet);
      }
    }

    const rawSearch =
      search !== undefined && search !== null ? String(search).trim() : "";
    const escapedSearch = rawSearch ? escapePostgrestIlike(rawSearch) : "";
    if (rawSearch && !escapedSearch) {
      return [];
    }

    const hasFieldsFilter = Array.isArray(fields) && fields.length > 0;
    const whitelistedFields = hasFieldsFilter
      ? fields
          .map((f) => String(f).trim())
          .filter((f) => ALLOWED_COURSE_FIELDS.has(f))
      : null;

    let selectClause;
    let includeSections = true;
    if (hasFieldsFilter) {
      const dbColumns = ["code", "name", "type"].filter((col) =>
        whitelistedFields.includes(col),
      );
      includeSections = whitelistedFields.includes("sections");
      if (dbColumns.length === 0) {
        dbColumns.push("code");
      }
      selectClause = includeSections
        ? `${dbColumns.join(", ")}, sections ( ${SECTION_SELECT} )`
        : dbColumns.join(", ");
    } else {
      selectClause = `code, name, type, sections ( ${SECTION_SELECT} )`;
    }

    try {
      let query = this.client.from("courses").select(selectClause);

      if (effectiveCodes && effectiveCodes.length > 0) {
        query = query.in("code", effectiveCodes);
      }

      if (escapedSearch) {
        query = query.or(
          `code.ilike.%${escapedSearch}%,name.ilike.%${escapedSearch}%`,
        );
      }

      const parsedOffset = Number(offset);
      const safeOffset =
        Number.isFinite(parsedOffset) && parsedOffset > 0
          ? Math.floor(parsedOffset)
          : 0;
      query = query
        .order("code", { ascending: true })
        .range(safeOffset, safeOffset + safeLimit - 1);

      const { data, error } = await query;
      if (error || !Array.isArray(data)) {
        if (error) {
          console.warn(
            "⚠️ Supabase query failed, serving from resilient local store:",
            error.message,
          );
        }
        return null;
      }

      if (data.length === 0) {
        return [];
      }

      const formatted = data.map((course) =>
        formatSupabaseCourseRow(course, includeSections),
      );

      if (hasFieldsFilter) {
        if (whitelistedFields.length === 0) {
          return formatted.map(() => ({}));
        }
        return formatted.map((course) =>
          projectCourseFields(course, whitelistedFields),
        );
      }

      return formatted;
    } catch (err) {
      console.warn(
        "⚠️ Supabase query failed, serving from resilient local store:",
        err.message,
      );
      return null;
    }
  }

  /**
   * Batch upserts catalog courses, sections, and blocks to Supabase with atomic RPC + retry fallback.
   * Also deletes stale sections for courses synced explicitly with sections: [].
   */
  async batchUpsertCatalog(catalog, batchSize = 500) {
    if (!this.client) {
      return { success: false, message: "Supabase client not configured." };
    }

    if (!Array.isArray(catalog) || catalog.length === 0) {
      return { success: false, message: "No courses to upsert." };
    }

    const chunk = (items, size) =>
      Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
        items.slice(i * size, (i + 1) * size),
      );

    const runWithRetry = async (label, op, maxRetries = 3) => {
      let lastErr;
      for (let attempt = 0; attempt < maxRetries; attempt += 1) {
        try {
          const res = await op();
          if (res?.error) {
            const err = new Error(res.error.message || `${label} failed`);
            err.status = res.error.status;
            throw err;
          }
          return res?.data;
        } catch (err) {
          lastErr = err;
          if (attempt < maxRetries - 1) {
            await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
          }
        }
      }
      throw lastErr;
    };

    const cleanupEmptySectionCourses = async (courseCodes) => {
      for (const codeBatch of chunk(courseCodes, batchSize)) {
        await runWithRetry("Deleting stale empty sections", () =>
          this.client.from("sections").delete().in("course_code", codeBatch),
        );
      }
    };

    const validCatalog = catalog.filter((c) => c && c.code);
    const emptySectionCourseCodes = validCatalog
      .filter((c) => Array.isArray(c.sections) && c.sections.length === 0)
      .map((c) => String(c.code).trim());

    const coursesData = validCatalog.map(({ code, name, type }) => ({
      code,
      name,
      type,
    }));

    const sectionsData = validCatalog.flatMap((course) =>
      (course.sections || []).map((section) => ({
        course_code: course.code,
        sec_number: section.sec,
        instructor: section.instructor,
        room: section.room,
        building: section.building,
        status: section.status,
      })),
    );

    const sectionScheduleData = validCatalog.flatMap((course) =>
      (course.sections || []).map((section) => ({
        course_code: course.code,
        sec_number: section.sec,
        blocks: (section.blocks || []).flatMap((block) =>
          (block.days || []).map((day) => ({
            day,
            start_hour: block.start,
            end_hour: block.end,
            raw_time: block.rawTime,
          })),
        ),
      })),
    );

    console.log(
      `☁️ Starting Supabase batch upsert: ${coursesData.length} courses, ${sectionsData.length} sections...`,
    );

    try {
      const flatBlocks = sectionScheduleData.flatMap((section) =>
        section.blocks.map((b) => ({
          course_code: section.course_code,
          sec_number: section.sec_number,
          ...b,
        })),
      );

      const { data: rpcData, error: rpcError } = await this.client.rpc(
        "sync_catalog_atomic",
        {
          p_courses: coursesData,
          p_sections: sectionsData,
          p_blocks: flatBlocks,
        },
      );

      if (!rpcError && rpcData?.success) {
        if (emptySectionCourseCodes.length > 0) {
          await cleanupEmptySectionCourses(emptySectionCourseCodes);
        }
        console.log("✅ Atomic RPC sync completed successfully:", rpcData);
        return {
          success: true,
          coursesCount: coursesData.length,
          sectionsCount: sectionsData.length,
          blocksCount: flatBlocks.length,
        };
      }
    } catch (rpcErr) {
      console.warn(
        "⚠️ Atomic RPC not available or failed, falling back to batch operations:",
        rpcErr.message,
      );
    }

    for (const batch of chunk(coursesData, batchSize)) {
      await runWithRetry("Upserting courses", () =>
        this.client.from("courses").upsert(batch, { onConflict: "code" }),
      );
    }

    if (emptySectionCourseCodes.length > 0) {
      await cleanupEmptySectionCourses(emptySectionCourseCodes);
    }

    const sectionRows = [];
    for (const batch of chunk(sectionsData, batchSize)) {
      const data = await runWithRetry("Upserting sections", () =>
        this.client
          .from("sections")
          .upsert(batch, { onConflict: "course_code,sec_number" })
          .select("id,course_code,sec_number"),
      );
      if (Array.isArray(data)) {
        sectionRows.push(...data);
      }
    }

    let insertedBlocksCount = 0;
    if (sectionRows.length > 0) {
      const sectionIdsByKey = new Map(
        sectionRows.map((s) => [`${s.course_code}\u0000${s.sec_number}`, s.id]),
      );

      const sectionIds = sectionRows.map((s) => s.id);
      for (const idBatch of chunk(sectionIds, batchSize)) {
        await runWithRetry("Deleting old section blocks", () =>
          this.client.from("section_blocks").delete().in("section_id", idBatch),
        );
      }

      const sectionBlocksData = sectionScheduleData.flatMap((section) => {
        const sectionId = sectionIdsByKey.get(
          `${section.course_code}\u0000${section.sec_number}`,
        );
        if (!sectionId) return [];
        return section.blocks.map((block) => ({
          section_id: sectionId,
          ...block,
        }));
      });

      for (const batch of chunk(sectionBlocksData, batchSize)) {
        await runWithRetry("Upserting section blocks", () =>
          this.client.from("section_blocks").upsert(batch),
        );
      }
      insertedBlocksCount = sectionBlocksData.length;
    }

    console.log(
      `✅ Supabase batch upsert completed: ${coursesData.length} courses, ${sectionsData.length} sections, ${insertedBlocksCount} blocks.`,
    );

    return {
      success: true,
      coursesCount: coursesData.length,
      sectionsCount: sectionsData.length,
      blocksCount: insertedBlocksCount,
    };
  }

  /**
   * Prunes expired shared schedules in Supabase.
   */
  async pruneExpiredSharedSchedules(nowIso = new Date().toISOString()) {
    if (!this.client) return 0;
    try {
      const { count, error } = await this.client
        .from("shared_schedules")
        .delete({ count: "exact" })
        .lt("expires_at", nowIso);

      if (!error && typeof count === "number") {
        return count;
      }
      return 0;
    } catch (err) {
      console.warn("⚠️ Pruning expired shared schedules error:", err.message);
      return 0;
    }
  }
}
