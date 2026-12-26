import React, { useMemo, useCallback, useEffect, useRef } from "react";
import { useReactFlow, type Node, type Edge } from "@xyflow/react";
import type { Course } from "../../data";
import { extractPrerequisiteIds } from "../../core/courseProgress";
import type { AdvisoryPlanResult } from "../../core/advisoryPlan";
import {
  computeGraphLayout,
  NODE_HEIGHT,
  type LayoutResult,
  type LayoutMode,
  type CriticalPathResult,
} from "../../core/graphLayout";
import type { PlannerNodeActions } from "../../components/planner/PlannerNodeActionsContext";
import {
  buildCanvasEdges,
  buildCanvasNodes,
  computeCourseDependencies,
  resolveActivePathFocusId,
} from "./planHelpers";

interface UsePlanGraphParams {
  courses: Course[];
  coursesById: Map<string, Course>;
  courseDependentsMap: Map<string, string[]>;
  completedCourses: Set<string>;
  plannedCourses: Record<string, string>;
  availableCoursesSet: Set<string>;
  selectedCourseId: string | null;
  setSelectedCourseId: React.Dispatch<React.SetStateAction<string | null>>;
  pinnedCourseId: string | null;
  setPinnedCourseId: React.Dispatch<React.SetStateAction<string | null>>;
  hoveredCourseId: string | null;
  setHoveredCourseId: React.Dispatch<React.SetStateAction<string | null>>;
  filteredCourseIds: Set<string> | null;
  courseGrades: Record<string, number>;
  showGrades: boolean;
  layoutMode: LayoutMode;
  viewMode: "map" | "list";
  activeMajorName: string;
  advisoryPlan: AdvisoryPlanResult;
  criticalPathResult: CriticalPathResult;
  activeCriticalPathId: string | "all" | null;
  setActiveCriticalPathId: React.Dispatch<
    React.SetStateAction<string | "all" | null>
  >;
  onToggleComplete: (courseId: string) => void;
}

export function usePlanGraph(params: UsePlanGraphParams) {
  const {
    courses,
    coursesById,
    courseDependentsMap,
    completedCourses,
    plannedCourses,
    availableCoursesSet,
    selectedCourseId,
    setSelectedCourseId,
    pinnedCourseId,
    setPinnedCourseId,
    hoveredCourseId,
    setHoveredCourseId,
    filteredCourseIds,
    courseGrades,
    showGrades,
    layoutMode,
    viewMode,
    activeMajorName,
    advisoryPlan,
    criticalPathResult,
    activeCriticalPathId,
    setActiveCriticalPathId,
    onToggleComplete,
  } = params;

  const { fitView, getViewport, setViewport } = useReactFlow();
  const hoverTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) {
        window.clearTimeout(hoverTimeoutRef.current);
        hoverTimeoutRef.current = null;
      }
    };
  }, []);

  const activeFocusId = resolveActivePathFocusId(
    pinnedCourseId,
    hoveredCourseId,
  );

  const activePathDetails = useMemo(() => {
    if (!activeFocusId) return null;
    const { ancestors, descendants, allPathCourseIds } =
      computeCourseDependencies(
        activeFocusId,
        coursesById,
        courseDependentsMap,
      );
    return {
      focusId: activeFocusId,
      ancestors,
      descendants,
      allPathCourseIds,
      isPinned: activeFocusId === pinnedCourseId,
    };
  }, [activeFocusId, coursesById, courseDependentsMap, pinnedCourseId]);

  const hoveredPath = useMemo(() => {
    if (!hoveredCourseId || activePathDetails?.focusId !== hoveredCourseId) {
      return null;
    }
    return {
      ancestors: activePathDetails.ancestors,
      descendants: activePathDetails.descendants,
      allPathNodeIds: activePathDetails.allPathCourseIds,
    };
  }, [hoveredCourseId, activePathDetails]);

  const pinnedPath = useMemo(() => {
    if (!pinnedCourseId) return null;
    if (activePathDetails && activePathDetails.focusId === pinnedCourseId) {
      return {
        ancestors: activePathDetails.ancestors,
        descendants: activePathDetails.descendants,
        allPathNodeIds: activePathDetails.allPathCourseIds,
      };
    }
    const { ancestors, descendants, allPathCourseIds } =
      computeCourseDependencies(
        pinnedCourseId,
        coursesById,
        courseDependentsMap,
      );
    return { ancestors, descendants, allPathNodeIds: allPathCourseIds };
  }, [pinnedCourseId, coursesById, courseDependentsMap, activePathDetails]);

  const courseSemesterMap = useMemo(
    () => (layoutMode === "catalog" ? advisoryPlan.courseColumnMap : {}),
    [layoutMode, advisoryPlan],
  );

  const courseCriticalPathsCount = useMemo(() => {
    const counts = new Map<string, number>();
    criticalPathResult.paths.forEach((p) => {
      p.courseIds.forEach((cId) => counts.set(cId, (counts.get(cId) || 0) + 1));
    });
    return counts;
  }, [criticalPathResult]);

  const activeCriticalCourses = useMemo(() => {
    if (!activeCriticalPathId) return null;
    if (activeCriticalPathId === "all") return criticalPathResult.courseIds;
    const path = criticalPathResult.paths.find(
      (p) => p.id === activeCriticalPathId,
    );
    return path ? new Set(path.courseIds) : null;
  }, [activeCriticalPathId, criticalPathResult]);

  const activeCriticalEdges = useMemo(() => {
    if (!activeCriticalPathId) return null;
    if (activeCriticalPathId === "all") return criticalPathResult.edgeIds;
    const path = criticalPathResult.paths.find(
      (p) => p.id === activeCriticalPathId,
    );
    return path ? new Set(path.edgeIds) : null;
  }, [activeCriticalPathId, criticalPathResult]);

  const baseLayout: LayoutResult = useMemo(() => {
    const rawNodes: Node[] = courses.map((c) => ({
      id: c.id,
      type: "courseNode",
      position: { x: 0, y: 0 },
      data: {
        id: c.id,
        label: c.name,
        credits: c.credits,
        category: c.category,
      },
    }));
    const rawEdges: Edge[] = [];
    const seenEdgeIds = new Set<string>();
    courses.forEach((c) => {
      c.prerequisites?.forEach((prereqRule) => {
        for (const pId of extractPrerequisiteIds(prereqRule)) {
          const edgeId = `e-${pId}-${c.id}`;
          if (coursesById.has(pId) && !seenEdgeIds.has(edgeId)) {
            seenEdgeIds.add(edgeId);
            rawEdges.push({
              id: edgeId,
              source: pId,
              target: c.id,
              type: "smoothstep",
            });
          }
        }
      });
      c.coPrerequisites?.forEach((coId) => {
        const edgeId = `coreq-${coId}-${c.id}`;
        if (coursesById.has(coId) && !seenEdgeIds.has(edgeId)) {
          seenEdgeIds.add(edgeId);
          rawEdges.push({
            id: edgeId,
            source: coId,
            target: c.id,
            type: "smoothstep",
            data: { isCoRequisite: true },
          });
        }
      });
    });
    return computeGraphLayout({
      nodes: rawNodes,
      edges: rawEdges,
      courseSemesterMap,
      layoutMode,
    });
  }, [courses, coursesById, courseSemesterMap, layoutMode]);

  const maxNodeY = useMemo(
    () =>
      baseLayout.nodes.reduce(
        (maxY, n) => Math.max(maxY, n.position.y + NODE_HEIGHT),
        0,
      ),
    [baseLayout.nodes],
  );

  const initialFitDone = useRef(false);
  const prevLayoutModeRef = useRef(layoutMode);
  const prevMajorRef = useRef(activeMajorName);
  const prevViewModeRef = useRef(viewMode);

  useEffect(() => {
    if (baseLayout.nodes.length === 0) return;
    const fitToStart = (duration = 0) => {
      const isSmall = typeof window !== "undefined" && window.innerWidth < 1024;
      const isMedium =
        typeof window !== "undefined" && window.innerWidth < 1440;
      const maxCol = isSmall ? 1 : isMedium ? 2 : 3;
      const startNodes = baseLayout.nodes.filter(
        (n) => ((n.data?.column as number) ?? 0) <= maxCol,
      );
      fitView(
        startNodes.length > 0
          ? {
              nodes: startNodes,
              padding: 0.18,
              minZoom: 0.5,
              maxZoom: 1.0,
              duration,
            }
          : { padding: 0.15, minZoom: 0.45, maxZoom: 1.0, duration },
      );
      requestAnimationFrame(() => {
        const vp = getViewport();
        if (vp.y < 20) {
          setViewport(
            { x: vp.x, y: 24, zoom: vp.zoom },
            { duration: duration > 0 ? 150 : 0 },
          );
        }
      });
    };
    if (!initialFitDone.current) {
      initialFitDone.current = true;
      requestAnimationFrame(() => fitToStart(0));
      return;
    }
    if (
      prevLayoutModeRef.current !== layoutMode ||
      prevMajorRef.current !== activeMajorName ||
      prevViewModeRef.current !== viewMode
    ) {
      prevLayoutModeRef.current = layoutMode;
      prevMajorRef.current = activeMajorName;
      prevViewModeRef.current = viewMode;
      if (viewMode === "map") requestAnimationFrame(() => fitToStart(200));
    }
  }, [
    baseLayout,
    fitView,
    getViewport,
    setViewport,
    layoutMode,
    activeMajorName,
    viewMode,
  ]);

  const deepLinkedCourseRef = useRef<string | null>(null);
  useEffect(() => {
    const parseUrlCourse = () => {
      if (typeof window === "undefined") return null;
      const urlParam = new URLSearchParams(window.location.search).get(
        "course",
      );
      if (urlParam) return urlParam;
      const qIdx = window.location.hash.indexOf("?");
      if (qIdx !== -1) {
        return new URLSearchParams(window.location.hash.slice(qIdx)).get(
          "course",
        );
      }
      return null;
    };
    const focusTarget = (targetId: string | null) => {
      if (
        targetId &&
        coursesById.has(targetId) &&
        deepLinkedCourseRef.current !== targetId
      ) {
        deepLinkedCourseRef.current = targetId;
        setSelectedCourseId(targetId);
        const node = baseLayout.nodes.find((n) => n.id === targetId);
        if (node) {
          requestAnimationFrame(() =>
            fitView({ nodes: [node], duration: 400, padding: 0.5 }),
          );
        }
      }
    };
    focusTarget(parseUrlCourse());
    const handleHash = () => focusTarget(parseUrlCourse());
    window.addEventListener("hashchange", handleHash);
    return () => window.removeEventListener("hashchange", handleHash);
  }, [baseLayout.nodes, coursesById, fitView, setSelectedCourseId]);

  const handleTogglePin = useCallback(
    (courseId: string) => {
      if (hoverTimeoutRef.current) {
        window.clearTimeout(hoverTimeoutRef.current);
        hoverTimeoutRef.current = null;
      }
      setHoveredCourseId(null);
      setPinnedCourseId((prev) => {
        const next = prev === courseId ? null : courseId;
        if (next) setActiveCriticalPathId(null);
        return next;
      });
    },
    [setPinnedCourseId, setHoveredCourseId, setActiveCriticalPathId],
  );

  const handleNodeMouseEnter = useCallback(
    (_: React.MouseEvent, node: Node) => {
      if (
        typeof window !== "undefined" &&
        window.matchMedia("(pointer: coarse)").matches
      )
        return;
      if (node.type === "columnHeader" || node.id.startsWith("header-")) return;
      if (hoverTimeoutRef.current) {
        window.clearTimeout(hoverTimeoutRef.current);
        hoverTimeoutRef.current = null;
      }
      setHoveredCourseId(node.id);
    },
    [setHoveredCourseId],
  );

  const handleNodeMouseLeave = useCallback(
    (_: React.MouseEvent, node: Node) => {
      if (
        typeof window !== "undefined" &&
        window.matchMedia("(pointer: coarse)").matches
      )
        return;
      if (node.type === "columnHeader" || node.id.startsWith("header-")) return;
      if (hoverTimeoutRef.current) window.clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = window.setTimeout(() => {
        setHoveredCourseId((prev) => (prev === node.id ? null : prev));
      }, 60);
    },
    [setHoveredCourseId],
  );

  const handleCourseFocus = useCallback(
    (courseId: string | null) => setHoveredCourseId(courseId),
    [setHoveredCourseId],
  );

  const handleNavigateCourse = useCallback(
    (
      courseId: string,
      direction: "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight",
    ) => {
      const current = baseLayout.nodes.find((node) => node.id === courseId);
      if (!current) return;

      const candidates = baseLayout.nodes
        .filter((node) => node.id !== courseId)
        .map((node) => {
          const dx = node.position.x - current.position.x;
          const dy = node.position.y - current.position.y;
          const primary =
            direction === "ArrowRight"
              ? dx
              : direction === "ArrowLeft"
                ? -dx
                : direction === "ArrowDown"
                  ? dy
                  : -dy;
          const cross = Math.abs(
            direction === "ArrowRight" || direction === "ArrowLeft" ? dy : dx,
          );
          return { node, primary, cross };
        })
        .filter(({ primary }) => primary > 0)
        .sort((a, b) => a.primary + a.cross * 2 - (b.primary + b.cross * 2));
      const next = candidates[0]?.node;
      if (!next) return;

      document
        .querySelectorAll<HTMLElement>("[data-course-id]")
        .forEach((element) => {
          if (element.dataset.courseId === next.id) {
            element.focus({ preventScroll: true });
          }
        });
      fitView({ nodes: [next], duration: 250, padding: 0.55 });
    },
    [baseLayout.nodes, fitView],
  );

  const handleSelectCourseDetails = useCallback(
    (id: string) => setSelectedCourseId(id),
    [setSelectedCourseId],
  );

  const handleFocusCourse = useCallback(
    (id: string) => {
      const node = baseLayout.nodes.find((candidate) => candidate.id === id);
      if (!node) return;
      setSelectedCourseId(id);
      fitView({ nodes: [node], duration: 350, padding: 0.55 });
    },
    [baseLayout.nodes, fitView, setSelectedCourseId],
  );

  const handleNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      if (node.type === "columnHeader" || node.id.startsWith("header-")) return;
      setSelectedCourseId(node.id);
    },
    [setSelectedCourseId],
  );

  const handleFitPlan = useCallback(() => {
    fitView({
      padding: 0.12,
      minZoom: 0.3,
      maxZoom: 0.8,
      duration: 350,
    });
  }, [fitView]);

  const plannerActions = useMemo<PlannerNodeActions>(
    () => ({
      onToggleComplete,
      onSelectDetails: handleSelectCourseDetails,
      onTogglePin: handleTogglePin,
      onNavigateCourse: handleNavigateCourse,
      onFocusCourse: handleCourseFocus,
    }),
    [
      onToggleComplete,
      handleSelectCourseDetails,
      handleTogglePin,
      handleNavigateCourse,
      handleCourseFocus,
    ],
  );

  const canvasNodes = useMemo(
    () =>
      buildCanvasNodes({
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
      }),
    [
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
    ],
  );

  const canvasEdges = useMemo(
    () =>
      buildCanvasEdges({
        edges: baseLayout.edges,
        activePathDetails,
        activeCriticalEdges,
        activeCriticalCourses,
      }),
    [
      baseLayout.edges,
      activePathDetails,
      activeCriticalEdges,
      activeCriticalCourses,
    ],
  );

  return {
    totalColumns: baseLayout.totalColumns,
    maxNodeY,
    pinnedPath,
    hoveredPath,
    handleTogglePin,
    handleNodeMouseEnter,
    handleNodeMouseLeave,
    handleNodeClick,
    handleFocusCourse,
    handleFitPlan,
    plannerActions,
    canvasNodes,
    canvasEdges,
  };
}
