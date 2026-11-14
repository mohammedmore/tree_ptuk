/**
 * Offline Mutation Queue
 * Stores pending mutations (plan saves, shared schedule snapshots) when network is offline,
 * and automatically drains & synchronizes them when connectivity is restored.
 */

export interface QueuedMutation {
  id: string;
  type: "SAVE_PLAN" | "SHARE_SCHEDULE" | "UPDATE_DRAFT";
  payload: any;
  timestamp: number;
  retryCount: number;
}

const QUEUE_STORAGE_KEY = "ptuk_offline_mutation_queue_v1";
let activeDrainPromise: Promise<number> | null = null;

function isValidQueuedMutation(item: unknown): item is QueuedMutation {
  return (
    typeof item === "object" &&
    item !== null &&
    !Array.isArray(item) &&
    typeof (item as QueuedMutation).id === "string" &&
    typeof (item as QueuedMutation).type === "string" &&
    typeof (item as QueuedMutation).retryCount === "number"
  );
}

export function getOfflineQueue(): QueuedMutation[] {
  if (typeof window === "undefined" || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidQueuedMutation);
  } catch {
    return [];
  }
}

export function saveOfflineQueue(queue: QueuedMutation[]): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    window.localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue));
  } catch (err) {
    console.warn("Could not persist offline mutation queue:", err);
  }
}

export function enqueueMutation(
  type: QueuedMutation["type"],
  payload: any,
): void {
  const queue = getOfflineQueue();
  const item: QueuedMutation = {
    id: `mut_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    type,
    payload,
    timestamp: Date.now(),
    retryCount: 0,
  };
  queue.push(item);
  saveOfflineQueue(queue);
}

async function runDrain(
  handler: (item: QueuedMutation) => Promise<boolean>,
): Promise<number> {
  const snapshot = getOfflineQueue();
  if (snapshot.length === 0) return 0;

  const snapshotIds = new Set(snapshot.map((i) => i.id));
  const remaining: QueuedMutation[] = [];
  let successful = 0;

  for (const item of snapshot) {
    try {
      const ok = await handler(item);
      if (ok) {
        successful++;
      } else {
        const nextRetry = item.retryCount + 1;
        if (nextRetry < 5) {
          remaining.push({ ...item, retryCount: nextRetry });
        }
      }
    } catch {
      const nextRetry = item.retryCount + 1;
      if (nextRetry < 5) {
        remaining.push({ ...item, retryCount: nextRetry });
      }
    }
  }

  // Merge any concurrent mutations enqueued while handler awaited
  const latestQueue = getOfflineQueue();
  const concurrentAdditions = latestQueue.filter(
    (item) => !snapshotIds.has(item.id),
  );
  saveOfflineQueue([...remaining, ...concurrentAdditions]);
  return successful;
}

export async function drainOfflineQueue(
  handler: (item: QueuedMutation) => Promise<boolean>,
): Promise<number> {
  if (activeDrainPromise) {
    return activeDrainPromise;
  }
  activeDrainPromise = runDrain(handler).finally(() => {
    activeDrainPromise = null;
  });
  return activeDrainPromise;
}
