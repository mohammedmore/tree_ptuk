export const KNOWN_DAYS: string[];
export const DAY_NAMES_MAP: Record<string, string>;
export const REVERSE_DAY_MAP: Record<string, string>;

export function normalizeDayKey(value: unknown): string | null;
export function parseTimeToMinutes(timeVal: unknown): number | null;
export function minutesToTimeString(minutes: number): string;
