import React from "react";
import { ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import { Maximize2, PinOff } from "lucide-react";
import CourseNode from "../../components/planner/CourseNode";
import ListView from "../../components/planner/ListView";
import type { CoursePath } from "../../components/planner/ListViewCourseCard";
import { PlanMobileView } from "../../components/planner/PlanMobileView";
import { extractPrerequisiteIds } from "../../core/courseProgress";
import type { Course } from "../../data";
import type { MobileSemestersData } from "./types";

const ColumnHeaderComponent = React.memo(({ data }: NodeProps) => {
  return (
    <div
      dir="rtl"
      className="w-[220px] flex items-baseline justify-between gap-2 px-0.5 pb-1.5 border-b border-[var(--border-subtle)] bg-transparent select-none pointer-events-none"
    >
      <span className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
        {(data.title as string).replace(" - ", " · ")}
      </span>
      <span className="text-[12px] text-[var(--text-subtle)] tabular-nums shrink-0">
        {data.totalCredits as number} س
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
  onSearchQueryChange: (query: string) => void;
  onSelectCourseId: (id: string | null) => void;
  onFocusCourse: (id: string) => void;
  onToggleComplete: (id: string) => void;
  onPlanCourse: (id: string) => void;
  courses: Course[];
  listGroupBy: "category" | "semester";
  setListGroupBy: React.Dispatch<React.SetStateAction<"category" | "semester">>;
  pinnedCourseId: string | null;
  setPinnedCourseId: React.Dispatch<React.SetStateAction<string | null>>;
  pinnedPath: CoursePath | null;
  hoveredCourseId: string | null;
  setHoveredCourseId: React.Dispatch<React.SetStateAction<string | null>>;
  hoveredPath: CoursePath | null;
  onFitPlan: () => void;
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
  maxNodeY?: number;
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
  onSearchQueryChange,
  onSelectCourseId,
  onFocusCourse,
  onToggleComplete,
  onPlanCourse,
  courses,
  listGroupBy,
  setListGroupBy,
  pinnedCourseId,
  setPinnedCourseId,
  pinnedPath,
  hoveredCourseId,
  setHoveredCourseId,
  hoveredPath,
  onFitPlan,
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
  maxNodeY = 0,
  onNodeClick,
  onNodeMouseEnter,
  onNodeMouseLeave,
  onPaneClick,
}) => {
  const pathFocusId = pinnedCourseId || hoveredCourseId;
  const pathFocusName = pathFocusId
    ? courses.find((course) => course.id === pathFocusId)?.name || pathFocusId
    : null;
  const pathFocusCourse = pathFocusId
    ? courses.find((course) => course.id === pathFocusId) || null
    : null;
  const directPrerequisites = pathFocusCourse
    ? Array.from(
        new Set(
          pathFocusCourse.prerequisites.flatMap((rule) =>
            extractPrerequisiteIds(rule),
          ),
        ),
      )
        .map((id) => courses.find((course) => course.id === id))
        .filter((course): course is Course => Boolean(course))
    : [];
  const directDependents = pathFocusId
    ? courses.filter((course) =>
        course.prerequisites.some((rule) =>
          extractPrerequisiteIds(rule).includes(pathFocusId),
        ),
      )
    : [];

  if (isMobile) {
    return (
      <div className="flex-1 overflow-y-auto min-h-0">
        <PlanMobileView
          columnHeaders={mobileSemestersData.columnHeaders}
          coursesByColumn={mobileSemestersData.coursesByColumn}
          courses={courses}
          completedCourses={completedCourses}
          plannedCourses={plannedCourses}
          availableCoursesSet={availableCoursesSet}
          filteredCourseIds={filteredCourseIds}
          searchQuery={searchQuery}
          onSearchQueryChange={onSearchQueryChange}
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
          hoveredCourseId={hoveredCourseId}
          setHoveredCourseId={setHoveredCourseId}
          hoveredPath={hoveredPath}
          searchQuery={searchQuery}
          toggleCourseCompletion={onToggleComplete}
          onOpenDetails={(id) => onSelectCourseId(id)}
          selectedElectives={selectedElectives}
          setSelectedElectives={setSelectedElectives || (() => {})}
          completedCreditsPerCategory={completedCreditsPerCategory}
          courses={courses}
          setPlanningCourseId={(value) => {
            const nextId = typeof value === "function" ? value(null) : value;
            if (nextId) onPlanCourse(nextId);
          }}
          setIsPlannerOpen={() => onNavigateToSemesterPlanning()}
          categoryRequirements={effectiveCategoryRequirements}
          totalDegreeCredits={totalDegreeCredits}
          activeMajorId={activeMajorId}
        />
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label="خريطة الخطة الأكاديمية"
      className="flex-1 h-full min-h-[420px] relative bg-[var(--bg)]"
    >
      <aside
        dir="rtl"
        aria-label="دليل مسارات المتطلبات"
        className="absolute left-3 bottom-3 z-10 w-[min(290px,calc(100%-1.5rem))] pointer-events-none"
      >
        <div className="pointer-events-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-pop)]">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="m-0 truncate text-xs font-bold text-[var(--text)]">
                {pinnedCourseId
                  ? `مسار مثبت: ${pathFocusName}`
                  : hoveredCourseId
                    ? `معاينة: ${pathFocusName}`
                    : "مرّر على مساق لمعاينة مساره"}
              </p>
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-[var(--text-2)]">
                <span className="inline-flex items-center gap-1">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-blue-500"
                  />
                  المتطلبات السابقة
                </span>
                <span className="inline-flex items-center gap-1">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-emerald-500"
                  />
                  المساقات التي يفتحها
                </span>
              </div>
              <p className="m-0 mt-2 text-[10px] text-[var(--text-2)]">
                التنقل بين المساقات: الأسهم • التفاصيل: Enter • الإجراءات: Tab
              </p>
              {pathFocusCourse && (
                <div
                  aria-live="polite"
                  className="mt-2 grid max-h-28 grid-cols-1 gap-1 overflow-y-auto border-t border-[var(--line)] pt-2 text-[10.5px] leading-relaxed"
                >
                  <div className="grid gap-1">
                    <strong className="text-blue-700 dark:text-blue-300">
                      المتطلبات المباشرة ({directPrerequisites.length})
                    </strong>
                    {directPrerequisites.length > 0 ? (
                      directPrerequisites.map((course) => (
                        <button
                          key={course.id}
                          type="button"
                          onClick={() => onFocusCourse(course.id)}
                          className="min-h-8 rounded px-1 text-right text-[var(--text)] hover:bg-[var(--sunken)] hover:text-[var(--accent)]"
                        >
                          {course.name} <bdi>({course.id})</bdi>
                        </button>
                      ))
                    ) : (
                      <span>لا يوجد</span>
                    )}
                  </div>
                  <div className="grid gap-1">
                    <strong className="text-emerald-700 dark:text-emerald-300">
                      تفتح مباشرة ({directDependents.length})
                    </strong>
                    {directDependents.length > 0 ? (
                      directDependents.map((course) => (
                        <button
                          key={course.id}
                          type="button"
                          onClick={() => onFocusCourse(course.id)}
                          className="min-h-8 rounded px-1 text-right text-[var(--text)] hover:bg-[var(--sunken)] hover:text-[var(--accent)]"
                        >
                          {course.name} <bdi>({course.id})</bdi>
                        </button>
                      ))
                    ) : (
                      <span>لا يوجد</span>
                    )}
                  </div>
                </div>
              )}
            </div>
            {pinnedCourseId && (
              <button
                type="button"
                onClick={() => {
                  setPinnedCourseId(null);
                  setHoveredCourseId(null);
                }}
                aria-label="إلغاء تثبيت المسار"
                title="إلغاء تثبيت المسار"
                className="min-h-8 min-w-8 shrink-0 rounded-lg border border-[var(--line-control)] text-[var(--accent)] hover:bg-[var(--sunken)] flex items-center justify-center cursor-pointer"
              >
                <PinOff size={14} />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onFitPlan}
            className="mt-2 inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[var(--line-control)] bg-[var(--sunken)] px-2.5 text-[11px] font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
            title="إظهار الخطة كاملة"
          >
            <Maximize2 size={13} />
            إظهار الخطة كاملة
          </button>
        </div>
      </aside>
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
          [
            Math.max(3500, totalColumns * 320 + 400),
            Math.max(2500, maxNodeY + 500),
          ],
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
