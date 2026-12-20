export const STORAGE_STUDENT_TOKEN_KEY = "ptuk_student_token";

export interface ApiErrorOptions {
  status: number;
  code: string;
  message: string;
  details?: unknown;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(options: ApiErrorOptions) {
    super(options.message);
    this.name = "ApiError";
    this.status = options.status;
    this.code = options.code;
    this.details = options.details;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

/**
 * Resolves the canonical base API URL across browser (relative proxy) and Node SSR/test environments.
 */
export function getBaseApiUrl(): string {
  const env =
    typeof import.meta !== "undefined" && import.meta.env
      ? import.meta.env
      : undefined;
  const proc = typeof process !== "undefined" ? process.env : undefined;
  const envBase = env?.VITE_API_BASE_URL || proc?.VITE_API_BASE_URL || "";

  if (typeof window !== "undefined") {
    if (
      envBase &&
      !envBase.includes("localhost:3001") &&
      !envBase.includes("127.0.0.1:3001")
    ) {
      return envBase.replace(/\/+$/, "");
    }
    return "";
  }

  if (envBase) {
    return envBase.replace(/\/+$/, "");
  }
  return "http://localhost:3001";
}

/**
 * Reads the student JWT strictly from sessionStorage.
 * If a legacy token is still present in localStorage, migrates it to sessionStorage
 * (when missing there) and deletes the legacy localStorage entry.
 */
export function readStudentSessionToken(): string | null {
  if (typeof window === "undefined") return null;

  let sessionToken: string | null = null;
  try {
    sessionToken =
      window.sessionStorage?.getItem(STORAGE_STUDENT_TOKEN_KEY) || null;
  } catch {
    sessionToken = null;
  }

  try {
    const legacyToken =
      window.localStorage?.getItem(STORAGE_STUDENT_TOKEN_KEY) || null;
    if (legacyToken) {
      if (!sessionToken && window.sessionStorage) {
        window.sessionStorage.setItem(STORAGE_STUDENT_TOKEN_KEY, legacyToken);
        sessionToken = legacyToken;
      }
      window.localStorage.removeItem(STORAGE_STUDENT_TOKEN_KEY);
    }
  } catch {
    // Ignore storage access errors
  }

  return sessionToken;
}

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  headers?: Record<string, string>;
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
  skipAuth?: boolean;
}

export interface ApiClientConfig {
  baseUrl?: string;
  defaultTimeoutMs?: number;
  tokenProvider?: () => string | null;
}

function getApiErrorMessage(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return undefined;
  }

  const body = payload as Record<string, unknown>;
  const nestedError =
    body.error && typeof body.error === "object" && !Array.isArray(body.error)
      ? (body.error as Record<string, unknown>)
      : undefined;
  const candidates = [
    typeof body.error === "string" ? body.error : undefined,
    nestedError?.message,
    nestedError?.error,
    nestedError?.detail,
    body.message,
    body.detail,
  ];

  return candidates.find(
    (candidate): candidate is string =>
      typeof candidate === "string" && candidate.trim().length > 0,
  );
}

function getApiErrorCode(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return undefined;
  }

  const body = payload as Record<string, unknown>;
  const nestedError =
    body.error && typeof body.error === "object" && !Array.isArray(body.error)
      ? (body.error as Record<string, unknown>)
      : undefined;
  const code = body.code ?? nestedError?.code;
  return typeof code === "string" ? code : undefined;
}

export class ApiClient {
  private readonly explicitBaseUrl?: string;
  private readonly defaultTimeoutMs: number;
  private readonly tokenProvider: () => string | null;

  constructor(config: ApiClientConfig = {}) {
    this.explicitBaseUrl = config.baseUrl;
    this.defaultTimeoutMs = config.defaultTimeoutMs ?? 15000;
    this.tokenProvider = config.tokenProvider ?? readStudentSessionToken;
  }

  public resolveUrl(path: string): string {
    if (/^https?:\/\//i.test(path)) {
      return path;
    }
    const base =
      this.explicitBaseUrl !== undefined
        ? this.explicitBaseUrl.replace(/\/+$/, "")
        : getBaseApiUrl();
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    return `${base}${normalizedPath}`;
  }

  public async request<T>(
    path: string,
    options: ApiRequestOptions = {},
  ): Promise<T> {
    const {
      method = "GET",
      headers: customHeaders = {},
      body,
      signal,
      timeoutMs = this.defaultTimeoutMs,
      skipAuth = false,
    } = options;

    const url = this.resolveUrl(path);
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...customHeaders,
    };

    let serializedBody: BodyInit | undefined;
    if (body !== undefined) {
      if (
        typeof body === "string" ||
        (typeof FormData !== "undefined" && body instanceof FormData)
      ) {
        serializedBody = body as BodyInit;
      } else {
        if (!headers["Content-Type"] && !headers["content-type"]) {
          headers["Content-Type"] = "application/json";
        }
        serializedBody = JSON.stringify(body);
      }
    }

    if (!skipAuth && !headers["Authorization"] && !headers["authorization"]) {
      const token = this.tokenProvider();
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
    }

    const controller = new AbortController();
    let timedOut = false;
    let callerAborted = false;

    const onCallerAbort = () => {
      callerAborted = true;
      controller.abort();
    };

    if (signal) {
      if (signal.aborted) {
        const abortErr = new Error("Aborted");
        abortErr.name = "AbortError";
        throw abortErr;
      }
      signal.addEventListener("abort", onCallerAbort, { once: true });
    }

    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true;
            controller.abort();
          }, timeoutMs)
        : null;

    try {
      const response = await fetch(url, {
        method,
        headers,
        body: serializedBody,
        signal: controller.signal,
      });

      const rawText = await response.text().catch(() => "");
      let parsed: any = null;
      if (rawText) {
        try {
          parsed = JSON.parse(rawText);
        } catch {
          parsed = rawText;
        }
      }

      if (!response.ok) {
        const message =
          getApiErrorMessage(parsed) || `HTTP ${response.status}`;
        const code = getApiErrorCode(parsed) || `HTTP_${response.status}`;
        throw new ApiError({
          status: response.status,
          code,
          message,
          details: parsed,
        });
      }

      return parsed as T;
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        throw err;
      }
      if (callerAborted) {
        const abortErr = new Error("Aborted");
        abortErr.name = "AbortError";
        throw abortErr;
      }
      if (timedOut || (err instanceof Error && err.name === "AbortError")) {
        throw new ApiError({
          status: 408,
          code: "REQUEST_TIMEOUT",
          message: "انتهت مهلة الاتصال بالخادم.",
        });
      }
      throw new ApiError({
        status: 0,
        code: "NETWORK_ERROR",
        message:
          err instanceof Error && err.message
            ? err.message
            : "تعذر الاتصال بالخادم.",
      });
    } finally {
      if (timer !== null) {
        clearTimeout(timer);
      }
      if (signal) {
        signal.removeEventListener("abort", onCallerAbort);
      }
    }
  }

  public get<T>(
    path: string,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ): Promise<T> {
    return this.request<T>(path, { ...options, method: "GET" });
  }

  public post<T>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ): Promise<T> {
    return this.request<T>(path, { ...options, method: "POST", body });
  }

  public put<T>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ): Promise<T> {
    return this.request<T>(path, { ...options, method: "PUT", body });
  }

  public delete<T>(
    path: string,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ): Promise<T> {
    return this.request<T>(path, { ...options, method: "DELETE" });
  }
}

export const apiClient = new ApiClient();
