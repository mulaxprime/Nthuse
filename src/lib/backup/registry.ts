import type { EmbeddedFont } from '../fonts/embeddedFonts';

export type BackupWorkspace = 'word' | 'spreadsheet' | 'database';
export type WordBackupSnapshot = {
  id: string;
  name: string;
  values: Record<string, string>;
  fonts: EmbeddedFont[];
};

const flushers = new Map<BackupWorkspace, () => Promise<void>>();
let wordSnapshot: (() => Promise<WordBackupSnapshot>) | undefined;
const pendingFlushers = new Set<Promise<void>>();
const detachedFailures = new Map<BackupWorkspace, Error>();

export function registerBackupFlusher(workspace: BackupWorkspace, flush: () => Promise<void> | void): () => void {
  const flushAsync = async () => { await flush(); };
  flushers.set(workspace, flushAsync);
  return () => {
    if (flushers.get(workspace) !== flushAsync) return;
    flushers.delete(workspace);
    const pending = flushAsync();
    pendingFlushers.add(pending);
    void pending.catch((error: unknown) => {
      detachedFailures.set(workspace, error instanceof Error ? error : new Error('Pending workspace changes could not be saved.'));
    }).finally(() => pendingFlushers.delete(pending));
  };
}

export function registerWordBackupSnapshot(provider: () => Promise<WordBackupSnapshot>): () => void {
  wordSnapshot = provider;
  return () => {
    if (wordSnapshot === provider) wordSnapshot = undefined;
  };
}

export async function flushOpenWorkspaces(onProgress: (message: string) => void): Promise<void> {
  if (detachedFailures.size) {
    const [workspace, error] = detachedFailures.entries().next().value as [BackupWorkspace, Error];
    detachedFailures.delete(workspace);
    throw error;
  }
  await Promise.all(pendingFlushers);
  for (const [workspace, flush] of flushers) {
    onProgress(`Saving pending ${workspace} changes…`);
    await flush();
  }
  if (detachedFailures.size) {
    const [workspace, error] = detachedFailures.entries().next().value as [BackupWorkspace, Error];
    detachedFailures.delete(workspace);
    throw error;
  }
}

export async function currentWordBackupSnapshot(): Promise<WordBackupSnapshot | undefined> {
  return wordSnapshot?.();
}

export function notifyBackupRestored(): void {
  window.dispatchEvent(new Event('nthuse-backup-restored'));
}
