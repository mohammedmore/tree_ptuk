import { create } from "zustand";
import type { ScheduleEntry } from "../data";
import type { SharedScheduleSnapshot } from "../core/sharedSchedules";

export interface LoadedScheduleState {
  schedule: SharedScheduleSnapshot;
  code: string;
  viewCountWarning?: string;
}

export interface UndoPlanSnapshot {
  completedCourses: Set<string>;
  plannedCourses: Record<string, string>;
  weeklySchedule: Record<string, Record<string, ScheduleEntry>>;
  courseGrades: Record<string, number>;
  failedCourseIds: string[];
}

const SIDEBAR_STORAGE_KEY = "planner_sidebar_collapsed";

function readInitialSidebarCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage?.getItem(SIDEBAR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

export interface UIState {
  // Modal visibility
  isExportModalOpen: boolean;
  isWeeklyScheduleModalOpen: boolean;
  isAddCourseModalOpen: boolean;
  isRecordsModalOpen: boolean;
  isCalendarModalOpen: boolean;
  isCommandPaletteOpen: boolean;
  isSystemHealthModalOpen: boolean;
  isAdvisorModalOpen: boolean;
  isThemeStudioOpen: boolean;
  showResetConfirm: boolean;
  showMajorSelector: boolean;
  showSupportModal: boolean;
  isShareScheduleOpen: boolean;
  isLoadScheduleOpen: boolean;
  loadedSchedule: LoadedScheduleState | null;

  // Comparison drawer & selected course state
  isComparisonOpen: boolean;
  comparisonCourseId: string | null;
  selectedCourseId: string | null;

  // Tools menu, sidebar, guest banner & mobile drawer
  isToolsMenuOpen: boolean;
  isSidebarCollapsed: boolean;
  isMobileSidebarOpen: boolean;
  isGuestBannerDismissed: boolean;

  // Toast, storage warning, undo & share state
  toastMessage: string | null;
  storageWarning: string | null;
  undoSnapshot: UndoPlanSnapshot | null;
  shareCode: string | null;
  isSharing: boolean;
  shareError: string | null;
  isLoadScheduleLoading: boolean;
  loadScheduleError: string | null;

  // Actions
  setExportModalOpen: (open: boolean) => void;
  setWeeklyScheduleModalOpen: (open: boolean) => void;
  setAddCourseModalOpen: (open: boolean) => void;
  setRecordsModalOpen: (open: boolean) => void;
  setCalendarModalOpen: (open: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setSystemHealthModalOpen: (open: boolean) => void;
  setAdvisorModalOpen: (open: boolean) => void;
  setThemeStudioOpen: (open: boolean) => void;
  setShowResetConfirm: (open: boolean) => void;
  setShowMajorSelector: (open: boolean) => void;
  setShowSupportModal: (open: boolean) => void;
  setShareScheduleOpen: (open: boolean) => void;
  setLoadScheduleOpen: (open: boolean) => void;
  setLoadedSchedule: (loaded: LoadedScheduleState | null) => void;
  setComparisonOpen: (open: boolean, courseId?: string | null) => void;
  setSelectedCourseId: (courseId: string | null) => void;
  setToolsMenuOpen: (open: boolean) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebarCollapsed: () => void;
  setMobileSidebarOpen: (open: boolean) => void;
  setGuestBannerDismissed: (dismissed: boolean) => void;
  showToast: (message: string, durationMs?: number) => void;
  clearToast: () => void;
  setStorageWarning: (message: string | null) => void;
  setUndoSnapshot: (snapshot: UndoPlanSnapshot | null) => void;
  setShareState: (patch: {
    shareCode?: string | null;
    isSharing?: boolean;
    shareError?: string | null;
  }) => void;
  setLoadScheduleState: (patch: {
    isLoadScheduleLoading?: boolean;
    loadScheduleError?: string | null;
  }) => void;
  closeAllModals: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  isExportModalOpen: false,
  isWeeklyScheduleModalOpen: false,
  isAddCourseModalOpen: false,
  isRecordsModalOpen: false,
  isCalendarModalOpen: false,
  isCommandPaletteOpen: false,
  isSystemHealthModalOpen: false,
  isAdvisorModalOpen: false,
  isThemeStudioOpen: false,
  showResetConfirm: false,
  showMajorSelector: false,
  showSupportModal: false,
  isShareScheduleOpen: false,
  isLoadScheduleOpen: false,
  loadedSchedule: null,
  isComparisonOpen: false,
  comparisonCourseId: null,
  selectedCourseId: null,
  isToolsMenuOpen: false,
  isSidebarCollapsed: readInitialSidebarCollapsed(),
  isMobileSidebarOpen: false,
  isGuestBannerDismissed: false,
  toastMessage: null,
  storageWarning: null,
  undoSnapshot: null,
  shareCode: null,
  isSharing: false,
  shareError: null,
  isLoadScheduleLoading: false,
  loadScheduleError: null,

  setExportModalOpen: (open) => set({ isExportModalOpen: open }),
  setWeeklyScheduleModalOpen: (open) =>
    set({ isWeeklyScheduleModalOpen: open }),
  setAddCourseModalOpen: (open) => set({ isAddCourseModalOpen: open }),
  setRecordsModalOpen: (open) => set({ isRecordsModalOpen: open }),
  setCalendarModalOpen: (open) => set({ isCalendarModalOpen: open }),
  setCommandPaletteOpen: (open) => set({ isCommandPaletteOpen: open }),
  setSystemHealthModalOpen: (open) => set({ isSystemHealthModalOpen: open }),
  setAdvisorModalOpen: (open) => set({ isAdvisorModalOpen: open }),
  setThemeStudioOpen: (open) => set({ isThemeStudioOpen: open }),
  setShowResetConfirm: (open) => set({ showResetConfirm: open }),
  setShowMajorSelector: (open) => set({ showMajorSelector: open }),
  setShowSupportModal: (open) => set({ showSupportModal: open }),
  setShareScheduleOpen: (open) => set({ isShareScheduleOpen: open }),
  setLoadScheduleOpen: (open) => set({ isLoadScheduleOpen: open }),
  setLoadedSchedule: (loaded) => set({ loadedSchedule: loaded }),
  setComparisonOpen: (open, courseId = null) =>
    set({ isComparisonOpen: open, comparisonCourseId: courseId }),
  setSelectedCourseId: (selectedCourseId) => set({ selectedCourseId }),
  setToolsMenuOpen: (open) => set({ isToolsMenuOpen: open }),

  setSidebarCollapsed: (collapsed) => {
    if (typeof window !== "undefined") {
      try {
        window.localStorage?.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
      } catch {
        // Ignore storage error
      }
    }
    set({ isSidebarCollapsed: collapsed });
  },

  toggleSidebarCollapsed: () =>
    set((state) => {
      const next = !state.isSidebarCollapsed;
      if (typeof window !== "undefined") {
        try {
          window.localStorage?.setItem(SIDEBAR_STORAGE_KEY, String(next));
        } catch {
          // Ignore storage error
        }
      }
      return { isSidebarCollapsed: next };
    }),

  setMobileSidebarOpen: (isMobileSidebarOpen) => set({ isMobileSidebarOpen }),
  setGuestBannerDismissed: (isGuestBannerDismissed) =>
    set({ isGuestBannerDismissed }),

  showToast: (message, durationMs = 3000) => {
    if (toastTimer !== null) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    set({ toastMessage: message });
    if (durationMs > 0) {
      toastTimer = setTimeout(() => {
        toastTimer = null;
        set({ toastMessage: null });
      }, durationMs);
    }
  },

  clearToast: () => {
    if (toastTimer !== null) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    set({ toastMessage: null });
  },

  setStorageWarning: (storageWarning) => set({ storageWarning }),
  setUndoSnapshot: (undoSnapshot) => set({ undoSnapshot }),

  setShareState: (patch) =>
    set((state) => ({
      shareCode:
        patch.shareCode !== undefined ? patch.shareCode : state.shareCode,
      isSharing:
        patch.isSharing !== undefined ? patch.isSharing : state.isSharing,
      shareError:
        patch.shareError !== undefined ? patch.shareError : state.shareError,
    })),

  setLoadScheduleState: (patch) =>
    set((state) => ({
      isLoadScheduleLoading:
        patch.isLoadScheduleLoading !== undefined
          ? patch.isLoadScheduleLoading
          : state.isLoadScheduleLoading,
      loadScheduleError:
        patch.loadScheduleError !== undefined
          ? patch.loadScheduleError
          : state.loadScheduleError,
    })),

  closeAllModals: () =>
    set({
      isExportModalOpen: false,
      isWeeklyScheduleModalOpen: false,
      isAddCourseModalOpen: false,
      isRecordsModalOpen: false,
      isCalendarModalOpen: false,
      isCommandPaletteOpen: false,
      isSystemHealthModalOpen: false,
      isAdvisorModalOpen: false,
      isThemeStudioOpen: false,
      showResetConfirm: false,
      showMajorSelector: false,
      showSupportModal: false,
      isShareScheduleOpen: false,
      isLoadScheduleOpen: false,
      loadedSchedule: null,
      isComparisonOpen: false,
      isToolsMenuOpen: false,
      isMobileSidebarOpen: false,
    }),
}));
