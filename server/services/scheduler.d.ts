export function runSyncCycle(options?: any): Promise<any>;
export function runDatabaseMaintenance(): Promise<{
  success: boolean;
  prunedSharedSchedules: number;
}>;
export function runDatabaseBackup(options?: {
  backupDir?: string;
  maxBackups?: number;
}): Promise<{
  success: boolean;
  backupPath?: string;
  prunedCount?: number;
  totalBackups?: number;
  error?: string;
}>;
export function startScheduler(): void;
export function stopScheduler(): void;
