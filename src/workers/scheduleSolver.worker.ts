/**
 * Web Worker for PTUK Schedule Solver.
 * Executes combinatorial schedule generation and conflict analysis in the background
 * to prevent main thread freezing and maintain 60 FPS UI responsiveness.
 */

import {
  generateAllSchedules,
  explainScheduleConflicts,
  type CatalogCourse,
  type CatalogScheduleFilters,
} from "../services/scheduleSolver";

export interface SolverWorkerRequest {
  id: string;
  type: "GENERATE_SCHEDULES" | "EXPLAIN_CONFLICTS";
  courses: CatalogCourse[];
  filters: CatalogScheduleFilters;
}

export interface SolverWorkerResponse {
  id: string;
  type: "SCHEDULES_GENERATED" | "CONFLICTS_EXPLAINED" | "ERROR";
  result?: unknown;
  error?: string;
}

self.onmessage = (event: MessageEvent<SolverWorkerRequest>) => {
  const payload = event?.data;
  const id = typeof payload?.id === "string" ? payload.id : "unknown";

  try {
    if (!payload || typeof payload !== "object") {
      throw new Error("Invalid worker request payload");
    }

    const { type, courses, filters } = payload;

    if (type === "GENERATE_SCHEDULES") {
      const schedules = generateAllSchedules(courses, filters);
      const response: SolverWorkerResponse = {
        id,
        type: "SCHEDULES_GENERATED",
        result: schedules,
      };
      self.postMessage(response);
    } else if (type === "EXPLAIN_CONFLICTS") {
      const explanation = explainScheduleConflicts(courses, filters);
      const response: SolverWorkerResponse = {
        id,
        type: "CONFLICTS_EXPLAINED",
        result: explanation,
      };
      self.postMessage(response);
    } else {
      const response: SolverWorkerResponse = {
        id,
        type: "ERROR",
        error: `Unsupported solver worker message type: ${String(type)}`,
      };
      self.postMessage(response);
    }
  } catch (err) {
    const response: SolverWorkerResponse = {
      id,
      type: "ERROR",
      error: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(response);
  }
};
