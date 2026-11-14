export class EdugateSession {
  headless: boolean;
  timeoutMs: number;
  usePool: boolean;
  isolatedBrowser: boolean;
  launcher: any;
  blockMedia: boolean;
  browser: any;
  context: any;
  page: any;

  constructor(options?: {
    headless?: boolean;
    timeoutMs?: number;
    usePool?: boolean;
    isolatedBrowser?: boolean;
    launcher?: any;
    blockMedia?: boolean;
  });

  open(): Promise<this>;
  close(): Promise<void>;
}

export function withSession<T>(
  fn: (page: any, session: EdugateSession) => Promise<T>,
  options?: Record<string, any>,
): Promise<T>;

export function waitForPrimeFacesIdle(
  page: any,
  timeout?: number,
): Promise<void>;
