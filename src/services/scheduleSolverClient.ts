import {
  generateAllSchedules,
  explainScheduleConflicts,
  type CatalogCourse,
  type CatalogScheduleFilters,
  type GeneratedScheduleCourse,
  type ConflictExplanation,
} from "./scheduleSolver";
import type {
  SolverWorkerRequest,
  SolverWorkerResponse,
} from "../workers/scheduleSolver.worker";

interface PendingResolver<T = unknown> {
  worker: Worker;
  resolve: (val: T) => void;
  reject: (err: unknown) => void;
  fallbackFn: () => T;
  timer?: ReturnType<typeof setTimeout>;
}

export class ScheduleWorkerPool {
  private workers: Worker[] = [];
  private poolSize: number;
  private currentWorkerIndex = 0;
  private pendingResolvers = new Map<string, PendingResolver<any>>();

  constructor(poolSize = 2) {
    if (typeof navigator !== "undefined" && navigator.hardwareConcurrency) {
      this.poolSize = Math.max(
        1,
        Math.min(poolSize, Math.floor(navigator.hardwareConcurrency / 2)),
      );
    } else {
      this.poolSize = poolSize;
    }
  }

  private evictAndRecoverWorker(worker: Worker, reason: string): void {
    const idx = this.workers.indexOf(worker);
    if (idx !== -1) {
      this.workers.splice(idx, 1);
      if (this.workers.length > 0) {
        this.currentWorkerIndex = this.currentWorkerIndex % this.workers.length;
      } else {
        this.currentWorkerIndex = 0;
      }
    }

    try {
      worker.terminate();
    } catch {
      // Ignore worker termination errors
    }

    const entriesToRecover: Array<[string, PendingResolver<any>]> = [];
    for (const [id, entry] of this.pendingResolvers.entries()) {
      if (entry.worker === worker) {
        entriesToRecover.push([id, entry]);
      }
    }

    for (const [id, entry] of entriesToRecover) {
      this.pendingResolvers.delete(id);
      if (entry.timer) clearTimeout(entry.timer);
      try {
        entry.resolve(entry.fallbackFn());
      } catch (fallbackErr) {
        console.warn(
          `[ScheduleWorkerPool] Fallback failed after ${reason}:`,
          fallbackErr,
        );
        entry.reject(fallbackErr);
      }
    }
  }

  private initWorker(): Worker | null {
    if (typeof window === "undefined" || typeof Worker === "undefined") {
      return null;
    }

    try {
      const worker = new Worker(
        new URL("../workers/scheduleSolver.worker.ts", import.meta.url),
        { type: "module" },
      );

      worker.onmessage = (event: MessageEvent<SolverWorkerResponse>) => {
        const data = event?.data;
        if (!data || typeof data.id !== "string") return;
        const { id, type, result, error } = data;
        const entry = this.pendingResolvers.get(id);
        if (!entry) return;

        if (entry.timer) clearTimeout(entry.timer);
        this.pendingResolvers.delete(id);
        if (type === "ERROR") {
          entry.reject(new Error(error || "Worker schedule generation error"));
        } else {
          entry.resolve(result);
        }
      };

      worker.onerror = (err) => {
        console.warn(
          "Schedule worker encountered an error, evicting & falling back:",
          err,
        );
        this.evictAndRecoverWorker(worker, "onerror");
      };

      worker.onmessageerror = (err) => {
        console.warn(
          "Schedule worker message deserialization failed, evicting & falling back:",
          err,
        );
        this.evictAndRecoverWorker(worker, "onmessageerror");
      };

      return worker;
    } catch (e) {
      console.warn("Unable to initialize schedule solver Web Worker:", e);
      return null;
    }
  }

  private getNextWorker(): Worker | null {
    if (typeof window === "undefined" || typeof Worker === "undefined") {
      return null;
    }

    if (this.workers.length < this.poolSize) {
      const newWorker = this.initWorker();
      if (newWorker) {
        this.workers.push(newWorker);
      }
    }

    if (this.workers.length === 0) return null;

    const worker = this.workers[this.currentWorkerIndex % this.workers.length];
    this.currentWorkerIndex =
      (this.currentWorkerIndex + 1) % this.workers.length;
    return worker ?? null;
  }

  public execute<T>(
    requestType: "GENERATE_SCHEDULES" | "EXPLAIN_CONFLICTS",
    courses: CatalogCourse[],
    filters: CatalogScheduleFilters = {},
    fallbackFn: () => T,
  ): Promise<T> {
    const worker = this.getNextWorker();
    if (!worker) {
      return Promise.resolve(fallbackFn());
    }

    const id = `req_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pendingResolvers.has(id)) {
          console.warn(
            `Schedule worker request ${id} timed out; evicting worker and falling back.`,
          );
          this.evictAndRecoverWorker(worker, "timeout");
        }
      }, 15000);

      this.pendingResolvers.set(id, {
        worker,
        resolve,
        reject,
        fallbackFn,
        timer,
      });

      const request: SolverWorkerRequest = {
        id,
        type: requestType,
        courses,
        filters,
      };

      try {
        worker.postMessage(request);
      } catch (err) {
        console.warn(
          "Worker postMessage failed, evicting & falling back:",
          err,
        );
        this.evictAndRecoverWorker(worker, "postMessage_error");
      }
    });
  }

  public terminate() {
    for (const [id, entry] of this.pendingResolvers.entries()) {
      if (entry.timer) clearTimeout(entry.timer);
      entry.reject(new Error("Solver worker pool terminated"));
      this.pendingResolvers.delete(id);
    }
    for (const w of this.workers) {
      try {
        w.terminate();
      } catch {
        // ignore termination error
      }
    }
    this.workers = [];
    this.currentWorkerIndex = 0;
  }
}

const solverPool = new ScheduleWorkerPool(2);

/**
 * Asynchronously generates valid, conflict-free schedules using worker pool.
 */
export async function generateSchedulesAsync(
  courses: CatalogCourse[],
  filters: CatalogScheduleFilters = {},
): Promise<GeneratedScheduleCourse[][]> {
  return solverPool.execute("GENERATE_SCHEDULES", courses, filters, () =>
    generateAllSchedules(courses, filters),
  );
}

/**
 * Asynchronously detects and explains conflicts using worker pool.
 */
export async function explainConflictsAsync(
  courses: CatalogCourse[],
  filters: CatalogScheduleFilters = {},
): Promise<ConflictExplanation | null> {
  return solverPool.execute("EXPLAIN_CONFLICTS", courses, filters, () =>
    explainScheduleConflicts(courses, filters),
  );
}
