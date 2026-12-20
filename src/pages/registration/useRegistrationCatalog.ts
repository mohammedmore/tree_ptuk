import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import type { Course } from "../../data";
import { fetchCourses, isOfflineCatalog } from "../../services/courseService";
import { loadCatalogFromIndexedDB } from "../../services/catalogDb";
import type { CatalogCourse } from "../../services/scheduleSolver";
import { type RegistrationCourse } from "./registrationHelpers";
import { mergeCatalogIntoCourses } from "./catalogMergeHelpers";

export interface UseRegistrationCatalogResult {
  mergedCourses: RegistrationCourse[];
  catalogCoursesMap: Map<string, RegistrationCourse>;
  isCatalogLoading: boolean;
  catalogError: string | null;
  isOfflineCatalogData: boolean;
  refreshCatalog: () => Promise<void>;
}

export function useRegistrationCatalog(
  planCourses: (Course | RegistrationCourse)[],
  selectedSemester: string,
): UseRegistrationCatalogResult {
  const [catalogCourses, setCatalogCourses] = useState<CatalogCourse[]>([]);
  const [isCatalogLoading, setIsCatalogLoading] = useState<boolean>(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [isOfflineCatalogData, setIsOfflineCatalogData] =
    useState<boolean>(false);
  const hasLoadedOnceRef = useRef(false);
  const requestIdRef = useRef(0);

  const hydrateCatalog = useCallback(async (forceNetworkRefresh = false) => {
    const reqId = ++requestIdRef.current;
    setIsCatalogLoading(true);
    setCatalogError(null);

    try {
      // Fast optimistic hydration from IndexedDB if available while network settles
      const idbCourses = await loadCatalogFromIndexedDB().catch(() => null);
      if (
        reqId === requestIdRef.current &&
        Array.isArray(idbCourses) &&
        idbCourses.length > 0
      ) {
        setCatalogCourses(idbCourses);
      }

      const fetched = await fetchCourses(forceNetworkRefresh);
      if (reqId !== requestIdRef.current) return;

      if (Array.isArray(fetched) && fetched.length > 0) {
        setCatalogCourses(fetched);
      }
      setIsOfflineCatalogData(isOfflineCatalog());
      setCatalogError(null);
    } catch (err: unknown) {
      if (reqId !== requestIdRef.current) return;
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "تعذر تحميل جدول الشعب من الخادم. يرجى المحاولة مرة أخرى.";
      setCatalogError(msg);
    } finally {
      if (reqId === requestIdRef.current) {
        setIsCatalogLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const shouldForceRefresh = hasLoadedOnceRef.current;
    hasLoadedOnceRef.current = true;
    void hydrateCatalog(shouldForceRefresh);
  }, [selectedSemester, hydrateCatalog]);

  const refreshCatalog = useCallback(async () => {
    await hydrateCatalog(true);
  }, [hydrateCatalog]);

  const { mergedCourses, catalogCoursesMap } = useMemo(
    () => mergeCatalogIntoCourses(planCourses, catalogCourses),
    [planCourses, catalogCourses],
  );

  return {
    mergedCourses,
    catalogCoursesMap,
    isCatalogLoading,
    catalogError,
    isOfflineCatalogData,
    refreshCatalog,
  };
}
