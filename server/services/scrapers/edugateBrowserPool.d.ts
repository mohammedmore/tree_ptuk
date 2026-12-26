export class EdugateBrowserPool {
  constructor(options?: {
    launcher?: { launch: (...args: any[]) => Promise<any> } | null;
    idleTimeoutMs?: number;
    defaultTimeoutMs?: number;
    maxConcurrentContexts?: number;
    acquireQueueTimeoutMs?: number;
  });

  acquireBrowser(options?: { headless?: boolean }): Promise<any>;

  acquireContext(options?: {
    headless?: boolean;
    timeoutMs?: number;
    blockMedia?: boolean;
  }): Promise<{ browser: any; context: any; page: any }>;

  releaseContext(context: any): Promise<void>;

  withContext<T>(
    fn: (
      page: any,
      handle: { browser: any; context: any; page: any },
    ) => Promise<T>,
    options?: {
      headless?: boolean;
      timeoutMs?: number;
      blockMedia?: boolean;
    },
  ): Promise<T>;

  withStudentLock<T>(
    studentId: string | number,
    fn: () => Promise<T>,
  ): Promise<T>;

  withStudentContext<T>(
    studentId: string | number,
    fn: (
      page: any,
      handle: { browser: any; context: any; page: any },
    ) => Promise<T>,
    options?: {
      headless?: boolean;
      timeoutMs?: number;
      blockMedia?: boolean;
    },
  ): Promise<T>;

  closeAll(): Promise<void>;

  getStats(): {
    hasBrowser: boolean;
    isConnected: boolean;
    activeContexts: number;
    maxConcurrentContexts: number;
    queuedRequests: number;
    pendingStudentLocks: number;
  };
}

export const edugateBrowserPool: EdugateBrowserPool;

export function closeSharedBrowser(): Promise<void>;
