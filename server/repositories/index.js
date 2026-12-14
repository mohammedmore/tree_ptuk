import { createRequire } from "node:module";
import {
  configureSqlite,
  getActiveSqliteConfig,
  getSqliteDb,
  closeSqlite,
} from "../sqliteDb.js";
import { CourseRepository } from "./CourseRepository.js";
import { MajorRepository } from "./MajorRepository.js";
import { StudentRepository } from "./StudentRepository.js";
import { SecurityStateRepository } from "./SecurityStateRepository.js";
import { TrackedSeatRepository } from "./TrackedSeatRepository.js";
import { CalendarAndSyncRepository } from "./CalendarAndSyncRepository.js";
import { SupabaseSyncAdapter } from "./SupabaseSyncAdapter.js";

export {
  CourseRepository,
  MajorRepository,
  StudentRepository,
  SecurityStateRepository,
  TrackedSeatRepository,
  CalendarAndSyncRepository,
  SupabaseSyncAdapter,
};

const require = createRequire(import.meta.url);

let storeState = {
  initialized: false,
  sqlitePath: null,
  repositories: null,
  supabaseAdapter: null,
};
const inFlightInitPromises = new Map();

function buildContainer(vault, options = {}, config) {
  const supabaseAdapter = new SupabaseSyncAdapter({
    supabaseClient: options.supabaseClient,
    url: options.url,
    serviceRoleKey: options.serviceRoleKey,
  });
  const majorRepository = new MajorRepository();
  const calendarSyncRepository = new CalendarAndSyncRepository();
  const courseRepository = new CourseRepository({
    majorRepository,
    supabaseAdapter,
    calendarSyncRepository,
  });
  const studentRepository = new StudentRepository({
    encryptPayload: vault.encryptPayload,
    decryptPayload: vault.decryptPayload,
  });
  const securityStateRepository = new SecurityStateRepository();
  const trackedSeatRepository = new TrackedSeatRepository();

  storeState = {
    initialized: true,
    sqlitePath: config.sqlitePath,
    supabaseAdapter,
    repositories: {
      courseRepository,
      majorRepository,
      studentRepository,
      securityStateRepository,
      trackedSeatRepository,
      calendarSyncRepository,
      supabaseAdapter,
    },
  };

  return { migrated: false };
}

/**
 * Explicitly and idempotently initializes SQLite WAL, repositories, and optional Supabase adapter.
 * Safe to call repeatedly with different `dataDir`/`sqlitePath` in isolated tests.
 */
export async function initDatabaseStore(options = {}) {
  const hasExplicitPath =
    options.dataDir !== undefined || options.sqlitePath !== undefined;
  const config = hasExplicitPath
    ? configureSqlite({
        dataDir: options.dataDir,
        sqlitePath: options.sqlitePath,
        force: Boolean(options.force),
      })
    : options.force
      ? configureSqlite({ force: true })
      : getActiveSqliteConfig();

  if (options.force || storeState.sqlitePath !== config.sqlitePath) {
    storeState.initialized = false;
  }

  if (
    !options.force &&
    options.supabaseClient === undefined &&
    inFlightInitPromises.has(config.sqlitePath)
  ) {
    return inFlightInitPromises.get(config.sqlitePath);
  }

  if (
    storeState.initialized &&
    storeState.sqlitePath === config.sqlitePath &&
    !options.force &&
    options.supabaseClient === undefined
  ) {
    return {
      initialized: true,
      sqlitePath: config.sqlitePath,
      migrated: false,
    };
  }

  const initPromise = (async () => {
    getSqliteDb();
    const vault = await import("../services/securityVault.js");
    const { migrated } = buildContainer(vault, options, config);

    return {
      initialized: true,
      sqlitePath: config.sqlitePath,
      migrated,
    };
  })();

  inFlightInitPromises.set(config.sqlitePath, initPromise);
  try {
    return await initPromise;
  } finally {
    if (inFlightInitPromises.get(config.sqlitePath) === initPromise) {
      inFlightInitPromises.delete(config.sqlitePath);
    }
  }
}

/**
 * Lazy synchronous fallback initializer invoked only on first repository/db call
 * when an external caller did not explicitly await `initDatabaseStore()`.
 * Never executes at module import time.
 */
export function ensureStoreInitializedSync() {
  const config = getActiveSqliteConfig();
  if (storeState.initialized && storeState.sqlitePath === config.sqlitePath) {
    return storeState;
  }

  getSqliteDb();
  const vault = require("../services/securityVault.js");
  buildContainer(vault, {}, config);
  return storeState;
}

/**
 * Cleanly closes SQLite WAL and resets repository container state.
 */
export function closeDatabaseStore() {
  inFlightInitPromises.clear();
  closeSqlite();
  storeState = {
    initialized: false,
    sqlitePath: null,
    repositories: null,
    supabaseAdapter: null,
  };
}

export function getRepositories() {
  ensureStoreInitializedSync();
  return storeState.repositories;
}

export function getSupabaseAdapter() {
  ensureStoreInitializedSync();
  return storeState.supabaseAdapter;
}
