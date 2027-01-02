/**
 * Direct Read-Only Supabase Catalog & Sync Metadata Client.
 * Enables Vercel/static deployments to load live course sections and the exact
 * last-updated timestamp directly from Supabase (protected by read-only RLS)
 * without requiring a separate Express backend server.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeDayKey } from "./scheduleSolver";

const PAGE_SIZE = 1000;

interface SupabaseCourseRow {
  code: string;
  name: string;
  type?: string | null;
}

interface SupabaseSectionRow {
  id: number | string;
  course_code: string;
  sec_number: string;
  instructor?: string | null;
  room?: string | null;
  building?: string | null;
  status?: string | null;
}

interface SupabaseSectionBlockRow {
  section_id: number | string;
  day: string;
  start_hour: number | string;
  end_hour: number | string;
  raw_time?: string | null;
}

interface SupabaseCatalogMetadataRow {
  id: number;
  last_synced_at: string;
  total_courses?: number | null;
  total_sections?: number | null;
  total_blocks?: number | null;
  semester_label?: string | null;
}

export interface SupabaseCatalogSyncMetadata {
  success: boolean;
  lastSyncTime: string | null;
  lastSyncStatus: "idle" | "running" | "success" | "error";
  totalCourses: number;
  totalSections: number;
  totalBlocks: number;
  semesterLabel?: string | null;
}

function getSupabaseEnv(): { url: string; anonKey: string } | null {
  const env =
    typeof import.meta !== "undefined" && import.meta.env
      ? (import.meta.env as Record<string, string | undefined>)
      : undefined;
  const proc =
    typeof globalThis !== "undefined" && "process" in globalThis
      ? (globalThis.process?.env as Record<string, string | undefined>)
      : undefined;

  const url = (
    env?.VITE_SUPABASE_URL ??
    env?.NEXT_PUBLIC_SUPABASE_URL ??
    proc?.VITE_SUPABASE_URL ??
    proc?.NEXT_PUBLIC_SUPABASE_URL ??
    ""
  ).trim();

  const anonKey = (
    env?.VITE_SUPABASE_ANON_KEY ??
    env?.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    env?.SUPABASE_PUBLISHABLE_KEY ??
    proc?.VITE_SUPABASE_ANON_KEY ??
    proc?.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    ""
  ).trim();

  if (
    !url ||
    !anonKey ||
    url.includes("YOUR_PROJECT") ||
    anonKey === "YOUR_SUPABASE_ANON_KEY"
  ) {
    return null;
  }

  return { url, anonKey };
}

export function isSupabaseCatalogConfigured(): boolean {
  return getSupabaseEnv() !== null;
}

let cachedClientPromise: Promise<SupabaseClient | null> | null = null;

async function getReadOnlySupabaseClient(): Promise<SupabaseClient | null> {
  const config = getSupabaseEnv();
  if (!config) return null;
  if (!cachedClientPromise) {
    cachedClientPromise = import("@supabase/supabase-js")
      .then(({ createClient }) =>
        createClient(config.url, config.anonKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        }),
      )
      .catch(() => null);
  }
  return cachedClientPromise;
}

async function fetchAllRows<T>(
  supabase: SupabaseClient,
  table: string,
  columns: string,
): Promise<T[]> {
  const all: T[] = [];
  let from = 0;

  while (true) {
    const to = from + PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .range(from, to);

    if (error) {
      throw new Error(`Supabase ${table} query failed: ${error.message}`);
    }

    const batch = Array.isArray(data) ? (data as T[]) : [];
    all.push(...batch);
    if (batch.length < PAGE_SIZE) {
      break;
    }
    from += PAGE_SIZE;
  }

  return all;
}

/**
 * Fetches the full courses + sections + schedule blocks catalog directly from Supabase.
 * Returns null if Supabase is not configured or empty.
 */
export async function fetchCatalogFromSupabase(): Promise<
  Array<{
    id: string;
    code: string;
    name: string;
    type: string;
    category: string;
    sections: Array<{
      sec: string;
      instructor?: string;
      room?: string;
      building?: string;
      status?: string;
      blocks: Array<{
        days: string[];
        start: number;
        end: number;
        rawTime?: string;
        isOnline?: boolean;
      }>;
    }>;
  }> | null
> {
  const supabase = await getReadOnlySupabaseClient();
  if (!supabase) return null;

  const [courseRows, sectionRows, blockRows] = await Promise.all([
    fetchAllRows<SupabaseCourseRow>(supabase, "courses", "code,name,type"),
    fetchAllRows<SupabaseSectionRow>(
      supabase,
      "sections",
      "id,course_code,sec_number,instructor,room,building,status",
    ),
    fetchAllRows<SupabaseSectionBlockRow>(
      supabase,
      "section_blocks",
      "section_id,day,start_hour,end_hour,raw_time",
    ),
  ]);

  if (courseRows.length === 0) return null;

  // Group blocks by section_id, merging identical time slots into multi-day blocks
  const blocksBySectionId = new Map<
    string,
    Array<{
      days: string[];
      start: number;
      end: number;
      rawTime?: string;
      isOnline?: boolean;
    }>
  >();

  for (const row of blockRows) {
    const secKey = String(row.section_id);
    const start = Number(row.start_hour);
    const end = Number(row.end_hour);
    const isOnlineZero = start === 0 && end === 0;
    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      (!isOnlineZero && end <= start)
    ) {
      continue;
    }

    const dayKey = normalizeDayKey(String(row.day || "")) || String(row.day || "").trim();
    if (!dayKey) continue;

    let list = blocksBySectionId.get(secKey);
    if (!list) {
      list = [];
      blocksBySectionId.set(secKey, list);
    }

    const existing = list.find(
      (b) =>
        b.start === start &&
        b.end === end &&
        (b.rawTime || "") === (row.raw_time || ""),
    );
    if (existing) {
      if (!existing.days.includes(dayKey)) {
        existing.days.push(dayKey);
      }
    } else {
      list.push({
        days: [dayKey],
        start,
        end,
        ...(row.raw_time ? { rawTime: row.raw_time } : {}),
        ...(isOnlineZero ? { isOnline: true } : {}),
      });
    }
  }

  // Group sections by course_code
  const sectionsByCourseCode = new Map<
    string,
    Array<{
      sec: string;
      instructor?: string;
      room?: string;
      building?: string;
      status?: string;
      blocks: Array<{
        days: string[];
        start: number;
        end: number;
        rawTime?: string;
        isOnline?: boolean;
      }>;
    }>
  >();

  for (const sec of sectionRows) {
    const code = String(sec.course_code || "").trim();
    const secNum = String(sec.sec_number || "").trim();
    if (!code || !secNum) continue;

    let list = sectionsByCourseCode.get(code);
    if (!list) {
      list = [];
      sectionsByCourseCode.set(code, list);
    }

    list.push({
      sec: secNum,
      ...(sec.instructor ? { instructor: sec.instructor } : {}),
      ...(sec.room ? { room: sec.room } : {}),
      ...(sec.building ? { building: sec.building } : {}),
      ...(sec.status ? { status: sec.status } : {}),
      blocks: blocksBySectionId.get(String(sec.id)) || [],
    });
  }

  return courseRows
    .map((c) => {
      const code = String(c.code || "").trim();
      const name = String(c.name || "").trim();
      if (!code || !name) return null;
      const type = String(c.type || "عام").trim() || "عام";
      return {
        id: code,
        code,
        name,
        type,
        category: type,
        sections: sectionsByCourseCode.get(code) || [],
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
}

/**
 * Fetches the last catalog sync timestamp and counts directly from Supabase catalog_metadata.
 */
export async function fetchCatalogSyncMetadataFromSupabase(): Promise<SupabaseCatalogSyncMetadata | null> {
  const supabase = await getReadOnlySupabaseClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("catalog_metadata")
    .select("id,last_synced_at,total_courses,total_sections,total_blocks,semester_label")
    .eq("id", 1)
    .maybeSingle<SupabaseCatalogMetadataRow>();

  if (error || !data || !data.last_synced_at) {
    return null;
  }

  return {
    success: true,
    lastSyncTime: data.last_synced_at,
    lastSyncStatus: "success",
    totalCourses: Number(data.total_courses) || 0,
    totalSections: Number(data.total_sections) || 0,
    totalBlocks: Number(data.total_blocks) || 0,
    semesterLabel: data.semester_label ?? null,
  };
}
