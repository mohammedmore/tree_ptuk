import { create } from "zustand";
import { apiClient } from "../services/apiClient";
import {
  clearAllStudentStorageKeys,
  getCachedStudentProfile,
  getStudentSessionToken,
  persistStudentSessionToken,
  STORAGE_STUDENT_KEY,
  type StudentSyncProfile,
} from "../services/studentService";
import { useAcademicStore } from "./useAcademicStore";
import { useScheduleStore } from "./useScheduleStore";

export interface AuthState {
  currentStudent: StudentSyncProfile | null;
  token: string | null;
  isAuthenticated: boolean;
  isSyncing: boolean;
  authError: string | null;

  // Actions
  setIsSyncing: (isSyncing: boolean) => void;
  setAuthError: (error: string | null) => void;
  setCurrentStudent: (profile: StudentSyncProfile | null) => void;
  loginWithProfile: (
    profile: StudentSyncProfile,
    token?: string | null,
  ) => void;
  hydrateFromStorage: () => void;
  logout: (options?: { callApi?: boolean }) => Promise<void>;
}

function readInitialAuthState() {
  const currentStudent = getCachedStudentProfile();
  const token = getStudentSessionToken();
  return {
    currentStudent,
    token,
    isAuthenticated: Boolean(currentStudent),
    isSyncing: false,
    authError: null as string | null,
  };
}

export const useAuthStore = create<AuthState>((set, get) => ({
  ...readInitialAuthState(),

  setIsSyncing: (isSyncing) => set({ isSyncing }),

  setAuthError: (authError) => set({ authError }),

  setCurrentStudent: (profile) => {
    if (profile && typeof window !== "undefined" && window.localStorage) {
      try {
        window.localStorage.setItem(
          STORAGE_STUDENT_KEY,
          JSON.stringify(profile),
        );
      } catch {
        // Ignore storage quota errors
      }
    }
    useAcademicStore.getState().setStudentProfile(profile);
    const token = getStudentSessionToken();
    set({
      currentStudent: profile,
      token,
      isAuthenticated: Boolean(profile),
    });
  },

  loginWithProfile: (profile, explicitToken) => {
    if (typeof window !== "undefined") {
      try {
        window.localStorage?.setItem(
          STORAGE_STUDENT_KEY,
          JSON.stringify(profile),
        );
      } catch {
        // Ignore storage quota errors
      }
      if (explicitToken !== undefined) {
        persistStudentSessionToken(explicitToken);
      }
    }

    const resolvedToken =
      explicitToken !== undefined ? explicitToken : getStudentSessionToken();

    useAcademicStore.getState().syncFromStudentProfile(profile);

    set({
      currentStudent: profile,
      token: resolvedToken || null,
      isAuthenticated: true,
      isSyncing: false,
      authError: null,
    });
  },

  hydrateFromStorage: () => {
    set(readInitialAuthState());
  },

  logout: async (options = {}) => {
    const existingToken = get().token || getStudentSessionToken();

    // Synchronously clear all student-specific storage keys (preserving ptuk_major_plan_* catalogs)
    clearAllStudentStorageKeys();

    // Synchronously reset academic and schedule Zustand stores
    useAcademicStore.getState().resetForLogout();
    useScheduleStore.getState().clearAllScheduleState();

    set({
      currentStudent: null,
      token: null,
      isAuthenticated: false,
      isSyncing: false,
      authError: null,
    });

    if (options.callApi !== false && existingToken) {
      try {
        await apiClient.post("/api/student/logout", undefined, {
          headers: {
            Authorization: `Bearer ${existingToken}`,
          },
          skipAuth: true,
          timeoutMs: 5000,
        });
      } catch {
        // Ignore network errors during logout cleanup
      }
    }
  },
}));
