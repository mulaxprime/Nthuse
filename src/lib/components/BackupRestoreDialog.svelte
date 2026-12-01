<script lang="ts">
  type SaveFileHandle = { createWritable: () => Promise<WritableStream<Uint8Array>> };
  type SaveFilePickerWindow = Window & {
    showSaveFilePicker?: (options: {
      suggestedName: string;
      types: Array<{ description: string; accept: Record<string, string[]> }>;
    }) => Promise<SaveFileHandle>;
  };

  let busy = $state(false);
  let progress = $state('');
  let errorMessage = $state('');
  let successMessage = $state('');
  let fallbackBytes = 0;
  let fallbackChunks: Uint8Array<ArrayBuffer>[] = [];

  let { close }: { close: () => void } = $props();

  function setProgress(message: string) {
    progress = message;
  }

  async function downloadBackup() {
    if (busy) return;
    busy = true;
    progress = 'Preparing your backup…';
    errorMessage = '';
    successMessage = '';
    let writer: WritableStreamDefaultWriter<Uint8Array> | undefined;
    try {
      const { createBackup, MAX_BACKUP_MEMORY_DOWNLOAD_BYTES } = await import('../backup/archive');
      const pickerWindow = window as SaveFilePickerWindow;
      const handle = pickerWindow.showSaveFilePicker
        ? await pickerWindow.showSaveFilePicker({
          suggestedName: `nthuse-backup-${new Date().toISOString().slice(0, 10)}.zip`,
          types: [{ description: 'Nthuse backup', accept: { 'application/zip': ['.zip'] } }],
        })
        : undefined;
      if (handle) {
        writer = (await handle.createWritable()).getWriter();
        await createBackup((chunk) => writer!.write(new Uint8Array(chunk)), setProgress);
        await writer.close();
        writer = undefined;
        successMessage = 'Backup created and saved.';
      } else {
        await createBackup(async (chunk) => {
          fallbackBytes += chunk.byteLength;
          if (fallbackBytes > MAX_BACKUP_MEMORY_DOWNLOAD_BYTES) {
            throw new Error('This browser cannot save a backup larger than 64 MB without loading it into memory. Try a browser with streamed file saving.');
          }
          fallbackChunks.push(new Uint8Array(chunk));
        }, setProgress);
        const blob = new Blob(fallbackChunks, { type: 'application/zip' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `nthuse-backup-${new Date().toISOString().slice(0, 10)}.zip`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
        successMessage = 'Backup download started.';
      }
    } catch (error) {
      if (writer) {
        try { await writer.abort(error); } catch { /* Preserve the original backup error. */ }
      }
      if (error instanceof DOMException && error.name === 'AbortError') return;
      errorMessage = error instanceof Error ? error.message : 'The backup could not be created.';
    } finally {
      writer = undefined;
      fallbackBytes = 0;
      fallbackChunks = [];
      busy = false;
      progress = '';
    }
  }

  async function restoreSelected(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || busy) return;
    busy = true;
    progress = 'Checking the backup file…';
    errorMessage = '';
    successMessage = '';
    try {
      const { restoreBackup } = await import('../backup/archive');
      const restored = await restoreBackup(file, setProgress);
      successMessage = `Restored ${restored.word} Word document${restored.word === 1 ? '' : 's'}, ${restored.spreadsheet} spreadsheet${restored.spreadsheet === 1 ? '' : 's'}, and ${restored.database} database${restored.database === 1 ? '' : 's'}. Existing work was kept.`;
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : 'The backup could not be restored.';
    } finally {
      input.value = '';
      busy = false;
      progress = '';
    }
  }
</script>

<div class="backup-backdrop">
  <dialog open class="backup-dialog" aria-modal="true" aria-labelledby="backup-title">
    <header class="dialog-header">
      <div>
        <p class="eyebrow">On this device</p>
        <h2 id="backup-title">Backup &amp; Restore</h2>
      </div>
      <button class="close-button" type="button" aria-label="Close" onclick={close} disabled={busy}>×</button>
    </header>

    <p class="intro">Save your Word documents, spreadsheets and databases in one backup file. Restoring adds copies and keeps your existing work.</p>

    <div class="actions">
      <button class="primary-button" type="button" onclick={downloadBackup} disabled={busy}>
        Create backup
      </button>
      <label class="secondary-button" class:disabled={busy}>
        Restore from backup
        <input type="file" accept=".zip,application/zip" onchange={restoreSelected} disabled={busy} />
      </label>
    </div>

    {#if busy && progress}
      <p class="status" role="status" aria-live="polite">{progress}</p>
    {/if}
    {#if errorMessage}
      <p class="message error" role="alert">{errorMessage}</p>
    {/if}
    {#if successMessage}
      <p class="message success" role="status">{successMessage}</p>
    {/if}

    <p class="limitation">Word recovery snapshots and broken-load recovery copies are not included. Keep your backup file somewhere separate from this device.</p>
  </dialog>
</div>

<style>
  .backup-backdrop {
    position: fixed;
    z-index: 10000;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 16px;
    background: rgb(15 30 39 / 58%);
  }

  .backup-dialog {
    display: grid;
    gap: 18px;
    width: min(100%, 520px);
    max-height: min(90dvh, 760px);
    margin: 0;
    overflow-y: auto;
    padding: clamp(20px, 5vw, 30px);
    border: 1px solid #d5e0e5;
    border-radius: 18px;
    background: #fff;
    box-shadow: 0 24px 80px rgb(0 0 0 / 28%);
    color: #233843;
  }

  .dialog-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
  .eyebrow { margin: 0 0 5px; color: #547487; font-size: 0.75rem; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; }
  h2 { margin: 0; color: #1d3440; font-size: clamp(1.35rem, 5vw, 1.7rem); }
  .close-button { width: 40px; height: 40px; flex: 0 0 40px; border: 0; border-radius: 10px; background: #edf3f5; color: #294654; cursor: pointer; font-size: 1.6rem; line-height: 1; }
  .intro { margin: 0; color: #526875; line-height: 1.55; }
  .actions { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .primary-button, .secondary-button { display: flex; min-height: 48px; align-items: center; justify-content: center; padding: 10px 14px; border: 1px solid #315d73; border-radius: 10px; cursor: pointer; font: inherit; font-weight: 700; text-align: center; }
  .primary-button { background: #315d73; color: #fff; }
  .secondary-button { position: relative; overflow: hidden; background: #fff; color: #315d73; }
  .secondary-button input { position: absolute; width: 1px; height: 1px; opacity: 0; }
  .primary-button:disabled, .secondary-button.disabled { cursor: wait; opacity: 0.55; }
  .status, .message { margin: 0; padding: 12px 14px; border-radius: 10px; font-size: 0.92rem; line-height: 1.45; }
  .status { background: #edf4f6; color: #315d73; }
  .message.error { background: #fff0ef; color: #8a302b; }
  .message.success { background: #edf8ef; color: #28603a; }
  .limitation { margin: 0; color: #687b85; font-size: 0.82rem; line-height: 1.45; }

  @media (max-width: 420px) {
    .backup-dialog { gap: 15px; border-radius: 14px; }
    .actions { grid-template-columns: 1fr; }
  }
</style>
