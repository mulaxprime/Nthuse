<script lang="ts">
  import { onMount } from 'svelte';

  let target: HTMLDivElement;
  let loadError = '';
  let ready = false;

  onMount(() => {
    let dispose: (() => void) | undefined;
    let alive = true;
    void import('../spreadsheet/WorkbookWorkspace')
      .then(({ mountSpreadsheet }) => {
        if (alive) {
          dispose = mountSpreadsheet(target);
          ready = true;
        }
      })
      .catch((error: unknown) => {
        loadError = error instanceof Error ? error.message : 'The spreadsheet editor could not be loaded.';
      });
    return () => {
      alive = false;
      dispose?.();
    };
  });
</script>

<div class="spreadsheet-host">
  <div class="react-target" bind:this={target}></div>
  {#if loadError}
    <div class="load-error" role="alert">
      <strong>Spreadsheet could not be loaded.</strong>
      <span>{loadError}</span>
    </div>
  {:else if !ready}
    <div class="loading" role="status">Loading spreadsheet workspace…</div>
  {/if}
</div>

<style>
  .spreadsheet-host { position: relative; width: 100%; height: 100%; min-height: 0; }
  .react-target { width: 100%; height: 100%; min-height: 0; }
  .loading, .load-error { position: absolute; inset: 0; display: grid; place-content: center; gap: 8px; color: #536673; text-align: center; background: #fff; }
  .load-error { color: #8b2f2f; }
</style>
