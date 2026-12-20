export const IDEMPOTENCY_TTL_MS: number;

export function clearRegistrationIdempotencyStore(): void;

export function getScopedIdempotencyKey(
  studentId: string | number,
  key: string,
  options?: { isAuthenticated?: boolean },
): string;

export function getIdempotencyEntry(scopedKey: string): any;

export function acquireIdempotencyLock(
  scopedKey: string,
):
  | { status: "acquired" }
  | { status: "completed"; data: any }
  | { status: "in_progress"; startedAt: number };

export function completeIdempotencyLock(scopedKey: string, data: any): void;

export function releaseIdempotencyLock(scopedKey: string): void;
