import { MarkerType, type Edge, type Node } from "@xyflow/react";
import { getRecommendedSemesterOfCourse } from "../../constants";
import {
  getMajorElectiveSlots,
  SEMESTER_INDEX_MAP,
  type AdvisoryPlanResult,
} from "../../core/advisoryPlan";
import { extractPrerequisiteIds } from "../../core/courseProgress";
import type { CriticalPathResult, LayoutResult } from "../../core/graphLayout";
import type { Course } from "../../data";
import type { CourseNodeData } from "../../components/planner/CourseNode";
import type { ActivePathDetails, MobileSemestersData } from "./types";

export function resolveActivePathFocusId(
  pinnedCourseId: string | null,
  hoveredCourseId: string | null,
): string | null {
  return pinnedCourseId || hoveredCourseId;
}

export function computeCourseDependencies(
  focusId: string,
  coursesById: Map<string, Course>,
  courseDependentsMap: Map<string, string[]>,
) {
  const ancestors = new Set<string>();
  const descendants = new Set<string>();

  const queueUp = [focusId];
  while (queueUp.length > 0) {
    const curId = queueUp.shift();
    if (!curId) continue;
    const cur = coursesById.get(curId);
    if (cur?.prerequisites) {
      for (const prereqRule of cur.prerequisites) {
        for (const p of extractPrerequisiteIds(prereqRule)) {
          if (!ancestors.has(p) && p !== focusId) {
            ancestors.add(p);
            queueUp.push(p);
          }
        }
      }
    }
    if (cur?.coPrerequisites) {
      for (const cp of cur.coPrerequisites) {
        if (!ancestors.has(cp) && cp !== focusId) {
          ancestors.add(cp);
          queueUp.push(cp);
        }
      }
    }
  }

  const queueDown = [focusId];
  while (queueDown.length > 0) {
    const curId = queueDown.shift();
    if (!curId) continue;
    const deps = courseDependentsMap.get(curId) || [];
    for (const d of deps) {
      if (!descendants.has(d) && d !== focusId) {
        descendants.add(d);
        queueDown.push(d);
      }
    }
  }

  const allPathCourseIds = new Set<string>([
    focusId,
    ...Array.from(ancestors),
    ...Array.from(descendants),
  ]);

  return { ancestors, descendants, allPathCourseIds };
}

export function buildMobileSemestersData(params: {
  planCourses: Course[];
  completedCourses: Set<string>;
  plannedCourses: Record<string, string>;
  selectedElectives: Record<string, string>;
  advisoryPlan: AdvisoryPlanResult;
  activeMajorId?: string;
  totalDegreeCredits: number;
}): MobileSemestersData {
  const {
    planCourses,
    completedCourses,
    plannedCourses,
    selectedElectives,
    advisoryPlan,
    activeMajorId,
    totalDegreeCredits,
  } = params;

  const { electiveDefs, semesterSlots } = getMajorElectiveSlots(
    activeMajorId,
    totalDegreeCredits,
  );
  const hasExplicitElectiveSlots = Object.keys(electiveDefs).length > 0;

  const coursesMap: Record<number, Course[]> = {};
  for (let i = 0; i < advisoryPlan.maxRegularSemesters; i++) {
    coursesMap[i] = [];
  }

  const activeElectiveIds = new Set<string>();
  if (hasExplicitElectiveSlots) {
    if (selectedElectives) {
      Object.values(selectedElectives).forEach((id) =>
        activeElectiveIds.add(id),
      );
    }
    Object.values(electiveDefs).forEach((slot) => {
      if (!selectedElectives?.[slot.id]) {
        activeElectiveIds.add(slot.defaultCourseId);
      }
    });
  }

  planCourses.forEach((c) => {
    const isElective =
      c.category?.includes("اختياري") ||
      (c as { type?: string }).type?.includes("اختياري");

    if (
      hasExplicitElectiveSlots &&
      isElective &&
      !completedCourses.has(c.id) &&
      !plannedCourses[c.id] &&
      !activeElectiveIds.has(c.id)
    ) {
      return;
    }

    let colIdx = advisoryPlan.courseColumnMap[c.id];
    if (typeof colIdx !== "number" || colIdx < 0) {
      let sem = getRecommendedSemesterOfCourse(
        c,
        activeMajorId,
        advisoryPlan.maxYears,
      );
      if (isElective && (!sem || typeof SEMESTER_INDEX_MAP[sem] !== "number")) {
        for (const [semName, slotIds] of Object.entries(semesterSlots)) {
          if (
            slotIds.some((sId) => {
              const def = electiveDefs[sId];
              return (
                def &&
                (selectedElectives?.[sId] === c.id ||
                  (!selectedElectives?.[sId] && def.defaultCourseId === c.id))
              );
            })
          ) {
            sem = semName;
            break;
          }
        }
      }
      colIdx = SEMESTER_INDEX_MAP[sem] ?? 0;
    }

    colIdx = Math.min(
      advisoryPlan.maxRegularSemesters - 1,
      Math.max(0, colIdx),
    );
    const colBucket = coursesMap[colIdx] ?? [];
    coursesMap[colIdx] = colBucket;
    colBucket.push(c);
  });

  const headers = advisoryPlan.allowedSemesterNames
    .map((title, idx) => {
      const cList = coursesMap[idx] || [];
      const totalCr = cList.reduce((sum, c) => sum + (c.credits || 0), 0);
      return {
        column: idx,
        title,
        totalCredits: totalCr,
        courseCount: cList.length,
      };
    })
    .filter((h) => h.courseCount > 0);

  return { coursesByColumn: coursesMap, columnHeaders: headers };
}

export function buildCanvasNodes(params: {
  baseLayout: LayoutResult;
  coursesById: Map<string, Course>;
  completedCourses: Set<string>;
  plannedCourses: Record<string, string>;
  availableCoursesSet: Set<string>;
  selectedCourseId: string | null;
  pinnedCourseId: string | null;
  activePathDetails: ActivePathDetails | null;
  filteredCourseIds: Set<string> | null;
  courseGrades: Record<string, number>;
  showGrades: boolean;
  criticalPathResult: CriticalPathResult;
  activeCriticalCourses: Set<string> | null;
  courseCriticalPathsCount: Map<string, number>;
}): Node[] {
  const {
    baseLayout,
    coursesById,
    completedCourses,
    plannedCourses,
    availableCoursesSet,
    selectedCourseId,
    pinnedCourseId,
    activePathDetails,
    filteredCourseIds,
    courseGrades,
    showGrades,
    criticalPathResult,
    activeCriticalCourses,
    courseCriticalPathsCount,
  } = params;

  const headerNodes: Node[] = baseLayout.columnHeaders.map((col) => ({
    id: `header-col-${col.column}`,
    type: "columnHeader",
    position: { x: col.x, y: 0 },
    draggable: false,
    selectable: false,
    data: {
      title: col.title,
      totalCredits: col.totalCredits,
      courseCount: col.courseCount,
    },
  }));

  const courseNodes: Node<CourseNodeData>[] = baseLayout.nodes.map(
    (baseNode) => {
      const cId = baseNode.id;
      const c = coursesById.get(cId);
      const isCompleted = completedCourses.has(cId);
      const isPlanned = Boolean(plannedCourses[cId]);
      const isAvailable = availableCoursesSet.has(cId);
      const isSelected = selectedCourseId === cId;
      const isPinned = pinnedCourseId === cId;

      const isPathActive = Boolean(activePathDetails);
      const isFocusNode = activePathDetails?.focusId === cId;
      const isPrereqNode = Boolean(activePathDetails?.ancestors.has(cId));
      const isDepNode = Boolean(activePathDetails?.descendants.has(cId));
      const isInPath = isFocusNode || isPrereqNode || isDepNode;
      const isElective = Boolean(c?.category?.includes("اختياري"));
      const isCriticalDimmed = activeCriticalCourses
        ? !activeCriticalCourses.has(cId)
        : false;
      const isDimmed =
        isCriticalDimmed ||
        (isPathActive && !isInPath) ||
        Boolean(filteredCourseIds && !filteredCourseIds.has(cId));

      return {
        ...baseNode,
        type: "courseNode",
        draggable: false,
        data: {
          id: cId,
          label: c?.name || cId,
          credits: c?.credits || 0,
          isCompleted,
          isPlanned,
          isAvailable,
          isSelected: isSelected && !pinnedCourseId,
          isPinned,
          isFocused: isFocusNode,
          isPrerequisite: isPrereqNode,
          isDependent: isDepNode,
          isInPath,
          isElective,
          isCriticalPath: criticalPathResult.courseIds.has(cId),
          isInActiveCriticalPath: Boolean(activeCriticalCourses?.has(cId)),
          criticalPathsCount: courseCriticalPathsCount.get(cId) || 0,
          grade: courseGrades[cId],
          showGrades,
          minCredits: c?.minCredits,
          hasCoRequisite: Boolean(
            c?.coPrerequisites && c.coPrerequisites.length > 0,
          ),
          offeringSeason: c?.seasonal,
          isDimmed,
        },
      };
    },
  );

  return [...headerNodes, ...courseNodes];
}

export function buildCanvasEdges(params: {
  edges: Edge[];
  activePathDetails: ActivePathDetails | null;
  activeCriticalEdges: Set<string> | null;
  activeCriticalCourses: Set<string> | null;
}): Edge[] {
  const {
    edges,
    activePathDetails,
    activeCriticalEdges,
    activeCriticalCourses,
  } = params;

  return edges.map((baseEdge) => {
    const isCoReq = Boolean(
      (baseEdge.data as Record<string, unknown> | undefined)?.isCoRequisite,
    );
    const isCriticalEdge = Boolean(activeCriticalEdges?.has(baseEdge.id));

    if (isCriticalEdge) {
      return {
        ...baseEdge,
        style: {
          stroke: "#f59e0b",
          strokeWidth: 2.8,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: "#f59e0b",
          width: 15,
          height: 15,
        },
        animated: true,
        zIndex: 35,
      };
    }

    const isUpstream =
      activePathDetails &&
      (baseEdge.target === activePathDetails.focusId ||
        activePathDetails.ancestors.has(baseEdge.target));

    const isDownstream =
      activePathDetails &&
      (baseEdge.source === activePathDetails.focusId ||
        activePathDetails.descendants.has(baseEdge.source));

    if (isUpstream) {
      return {
        ...baseEdge,
        style: {
          stroke: "#3b82f6",
          strokeWidth: 2.5,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: "#3b82f6",
          width: 14,
          height: 14,
        },
        animated: true,
        zIndex: 25,
      };
    }

    if (isDownstream) {
      return {
        ...baseEdge,
        style: {
          stroke: "#10b981",
          strokeWidth: 2.5,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: "#10b981",
          width: 14,
          height: 14,
        },
        animated: true,
        zIndex: 25,
      };
    }

    if (isCoReq) {
      return {
        ...baseEdge,
        style: {
          stroke: "var(--border-strong)",
          strokeWidth: 1.25,
          strokeDasharray: "4 4",
          opacity: activePathDetails || activeCriticalCourses ? 0.2 : 0.8,
        },
        animated: false,
        zIndex: 5,
      };
    }

    return {
      ...baseEdge,
      style: {
        stroke: "var(--edge-default)",
        strokeWidth: 1.25,
        opacity: activePathDetails || activeCriticalCourses ? 0.15 : 1,
      },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: "var(--edge-default)",
        width: 10,
        height: 10,
      },
      animated: false,
      zIndex: 0,
    };
  });
}
