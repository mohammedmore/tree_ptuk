import React from "react";
import { ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import CourseNode from "../../components/planner/CourseNode";
import ListView from "../../components/planner/ListView";
import type { CoursePath } from "../../components/planner/ListViewCourseCard";
import { PlanMobileView } from "../../components/planner/PlanMobileView";
import type { Course } from "../../data";
import type { MobileSemestersData } from "./types";

const ColumnHeaderComponent = React.memo(({ data }: NodeProps) => {
  return (
    <div
      dir="rtl"
      className="w-[200px] pb-2 text-right border-b border-[var(--line-control)] bg-transparent select-none pointer-events-none"
    >
      <span className="text-[14px] font-semibold text-[var(--text)] block truncate">
        {data.title as string}
      </span>
      <span className="text-[12px] text-[var(--text-2)] tabular-nums block mt-0.5">
        {data.totalCredits as number} ساعات • {data.courseCount as number} مواد
      </span>
    </div>
  );
});

const nodeTypes = {
  courseNode: CourseNode,
  columnHeader: ColumnHeaderComponent,
};

interface PlanCanvasProps {
  isMobile: boolean;
  viewMode: "map" | "list";
  mobileSemestersData: MobileSemestersData;
  completedCourses: Set<string>;
  plannedCourses: Record<string, string>;
  availableCoursesSet: Set<string>;
  availableCoursesList: Course[];
  filteredCourseIds: Set<string> | null;
  searchQuery: string;
  onSelectCourseId: (id: string | null) => void;
  onToggleComplete: (id: string) => void;
  onPlanCourse: (id: string) => void;
  courses: Course[];
  listGroupBy: "category" | "semester";
  setListGroupBy: React.Dispatch<React.SetStateAction<"category" | "semester">>;
  pinnedCourseId: string | null;
  setPinnedCourseId: React.Dispatch<React.SetStateAction<string | null>>;
  pinnedPath: CoursePath | null;
  selectedElectives: Record<string, string>;
  setSelectedElectives?: React.Dispatch<
    React.SetStateAction<Record<string, string>>
  >;
  completedCreditsPerCategory: Record<string, number>;
  onNavigateToSemesterPlanning: () => void;
  effectiveCategoryRequirements: Record<string, number>;
  totalDegreeCredits: number;
  activeMajorId?: string;
  clearAllFilters: () => void;
  canvasNodes: Node[];
  canvasEdges: Edge[];
  totalColumns: number;
  onNodeClick: (_: React.MouseEvent, node: Node) => void;
  onNodeMouseEnter: (_: React.MouseEvent, node: Node) => void;
  onNodeMouseLeave: (_: React.MouseEvent, node: Node) => void;
  onPaneClick: () => void;
}

export const PlanCanvas: React.FC<PlanCanvasProps> = ({
  isMobile,
  viewMode,
  mobileSemestersData,
  completedCourses,
  plannedCourses,
  availableCoursesSet,
  availableCoursesList,
  filteredCourseIds,
  searchQuery,
  onSelectCourseId,
  onToggleComplete,
  onPlanCourse,
  courses,
  listGroupBy,
  setListGroupBy,
  pinnedCourseId,
  setPinnedCourseId,
  pinnedPath,
  selectedElectives,
  setSelectedElectives,
  completedCreditsPerCategory,
  onNavigateToSemesterPlanning,
  effectiveCategoryRequirements,
  totalDegreeCredits,
  activeMajorId,
  clearAllFilters,
  canvasNodes,
  canvasEdges,
  totalColumns,
  onNodeClick,
  onNodeMouseEnter,
  onNodeMouseLeave,
  onPaneClick,
}) => {
  if (isMobile) {
    return (
      <div className="flex-1 overflow-y-auto min-h-0">
        <PlanMobileView
          columnHeaders={mobileSemestersData.columnHeaders}
          coursesByColumn={mobileSemestersData.coursesByColumn}
          completedCourses={completedCourses}
          plannedCourses={plannedCourses}
          availableCoursesSet={availableCoursesSet}
          filteredCourseIds={filteredCourseIds}
          searchQuery={searchQuery}
          onSelectCourse={(c) => onSelectCourseId(c.id)}
          onToggleComplete={onToggleComplete}
          onPlanCourse={onPlanCourse}
        />
      </div>
    );
  }

  if (viewMode === "list") {
    return (
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 min-h-0">
        <ListView
          activeCourses={courses.filter(
            (c) => !filteredCourseIds || filteredCourseIds.has(c.id),
          )}
          listGroupBy={listGroupBy}
          setListGroupBy={setListGroupBy}
          completedCourses={completedCourses}
          availableCourses={availableCoursesList}
          plannedCourses={plannedCourses}
          pinnedCourseId={pinnedCourseId}
          setPinnedCourseId={setPinnedCourseId}
          pinnedPath={pinnedPath}
          searchQuery={searchQuery}
          toggleCourseCompletion={onToggleComplete}
          onOpenDetails={(id) => onSelectCourseId(id)}
          selectedElectives={selectedElectives}
          setSelectedElectives={setSelectedElectives || (() => {})}
          completedCreditsPerCategory={completedCreditsPerCategory}
          courses={courses}
          setPlanningCourseId={() => {}}
          setIsPlannerOpen={() => onNavigateToSemesterPlanning()}
          categoryRequirements={effectiveCategoryRequirements}
          totalDegreeCredits={totalDegreeCredits}
          activeMajorId={activeMajorId}
        />
      </div>
    );
  }

  return (
    <div className="flex-1 h-full min-h-[420px] relative bg-[var(--bg)]">
      {filteredCourseIds && filteredCourseIds.size === 0 && (
        <div className="absolute inset-x-0 top-1/4 z-20 mx-auto max-w-sm p-6 rounded-[var(--r-surface)] bg-[var(--surface)] border border-[var(--line)] text-center space-y-2.5 pointer-events-auto">
          <p className="text-[14.5px] font-bold text-[var(--text)] m-0">
            لا توجد مواد مطابقة للبحث أو التصفية الحالية
          </p>
          <p className="text-[12px] text-[var(--text-2)] leading-relaxed m-0">
            جرب تعديل كلمة البحث أو إعادة تعيين الفلاتر المحددة
          </p>
          <button
            type="button"
            onClick={clearAllFilters}
            className="mt-2 px-4 py-1.5 text-[12.5px] font-semibold bg-[var(--accent)] text-[var(--text-on-accent)] rounded-[var(--r-control)] hover:opacity-90 cursor-pointer"
          >
            إلغاء جميع الفلاتر
          </button>
        </div>
      )}
      <ReactFlow
        fitView
        nodes={canvasNodes}
        edges={canvasEdges}
        nodeTypes={nodeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        onlyRenderVisibleElements={true}
        minZoom={0.3}
        maxZoom={2}
        translateExtent={[
          [-400, -200],
          [Math.max(3500, totalColumns * 320 + 400), 2500],
        ]}
        preventScrolling={true}
        fitViewOptions={{ minZoom: 0.5, maxZoom: 1.05, padding: 0.15 }}
        onNodeClick={onNodeClick}
        onNodeMouseEnter={onNodeMouseEnter}
        onNodeMouseLeave={onNodeMouseLeave}
        onPaneClick={onPaneClick}
        className="bg-[var(--bg)]"
        proOptions={{ hideAttribution: true }}
      />
    </div>
  );
};
