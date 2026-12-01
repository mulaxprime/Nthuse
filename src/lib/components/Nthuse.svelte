<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { embedded } from '../embed/mode';
  import BackupRestoreDialog from './BackupRestoreDialog.svelte';
  import LegalLinks from './LegalLinks.svelte';
  import LegalPage from './LegalPage.svelte';

  type Workspace = 'word' | 'spreadsheet' | 'database';
  type LegalPageName = 'terms' | 'privacy' | 'acceptable-use' | 'ai-data';
  type Route = Workspace | LegalPageName | 'home';

  let route = $state<Route>('home');
  let workspaceComponent = $state<any>(null);
  let loading = $state(false);
  let loadError = $state('');
  let backupDialogOpen = $state(false);
  let recoveryState = $state<'checking' | 'ready' | 'failed'>('checking');
  let recoveryError = $state('');
  let recoveryNotice = $state('');
  let loadToken = 0;

  function routeFromHash(): Route {
    if (embedded) return 'word';
    const path = window.location.hash.replace(/^#\/?/, '').split('/')[0];
    return path === 'word' || path === 'spreadsheet' || path === 'database'
      || path === 'terms' || path === 'privacy' || path === 'acceptable-use' || path === 'ai-data'
      ? path
      : 'home';
  }

  function isLegalPage(value: Route): value is LegalPageName {
    return value === 'terms' || value === 'privacy' || value === 'acceptable-use' || value === 'ai-data';
  }

  async function syncRoute() {
    if (recoveryState !== 'ready') return;
    const token = ++loadToken;
    const next = routeFromHash();
    route = next;
    loadError = '';
    workspaceComponent = null;
    loading = false;
    if (next === 'home') return;
    if (isLegalPage(next)) {
      await tick();
      if (token === loadToken) document.getElementById('legal-title')?.focus();
      return;
    }

    loading = true;
    try {
      const module = next === 'word'
        ? await import('../../App.svelte')
        : next === 'spreadsheet'
          ? await import('./SpreadsheetWorkspace.svelte')
          : await import('./DatabaseWorkspace.svelte');
      if (token === loadToken) workspaceComponent = module.default;
    } catch (error) {
      if (token === loadToken) loadError = error instanceof Error ? error.message : 'The workspace could not be loaded.';
    } finally {
      if (token === loadToken) loading = false;
    }
  }

  function openWorkspace(workspace: Workspace) {
    window.location.hash = `/${workspace}`;
  }

  function goHome() {
    window.location.hash = '/';
  }

  async function recoverBeforeWorkspace() {
    recoveryState = 'checking';
    recoveryError = '';
    recoveryNotice = '';
    try {
      const { recoverInterruptedRestore } = await import('../backup/archive');
      recoveryNotice = await recoverInterruptedRestore() ?? '';
      recoveryState = 'ready';
      await syncRoute();
    } catch (error) {
      recoveryState = 'failed';
      recoveryError = error instanceof Error ? error.message : 'Interrupted restore recovery failed.';
    }
  }

  onMount(() => {
    window.addEventListener('hashchange', syncRoute);
    void recoverBeforeWorkspace();
    return () => window.removeEventListener('hashchange', syncRoute);
  });
</script>

<div class="nthuse-shell">
  {#if recoveryState !== 'ready'}
    <main class="recovery-screen" aria-live="polite">
      <div class="recovery-card">
        <div class="brand-mark" aria-hidden="true">N</div>
        <h1>{recoveryState === 'checking' ? 'Checking saved work' : 'Could not recover saved work'}</h1>
        {#if recoveryState === 'checking'}
          <p role="status">Checking for an interrupted restore before opening a workspace…</p>
        {:else}
          <p class="recovery-error" role="alert">{recoveryError}</p>
          <button type="button" class="primary-button" onclick={() => void recoverBeforeWorkspace()}>Retry recovery</button>
        {/if}
      </div>
    </main>
  {:else if route === 'home'}
    <main class="home-screen">
      <div class="home-content">
        <div class="brand-mark" aria-hidden="true">N</div>
        <p class="eyebrow">BGCSE Computer Studies</p>
        <h1>Welcome to Nthuse</h1>
        <p class="intro">Choose a workspace to get started.</p>

        <div class="workspace-choices" aria-label="Choose a workspace">
          <button class="workspace-card" onclick={() => openWorkspace('word')}>
            <span class="card-icon" aria-hidden="true">W</span>
            <span class="card-copy">
              <strong>Nthuse Word</strong>
              <span>Write and format documents</span>
            </span>
            <span class="card-arrow" aria-hidden="true">→</span>
          </button>
          <button class="workspace-card" onclick={() => openWorkspace('spreadsheet')}>
            <span class="card-icon spreadsheet-icon" aria-hidden="true">▦</span>
            <span class="card-copy">
              <strong>Nthuse Spreadsheet</strong>
              <span>Work with cells, formulas and tables</span>
            </span>
            <span class="card-arrow" aria-hidden="true">→</span>
          </button>
          <button class="workspace-card" onclick={() => openWorkspace('database')}>
            <span class="card-icon database-icon" aria-hidden="true">▤</span>
            <span class="card-copy">
              <strong>Nthuse Database</strong>
              <span>Build tables, relationships and queries</span>
            </span>
            <span class="card-arrow" aria-hidden="true">→</span>
          </button>
        </div>
        <p class="offline-note">Workspaces use browser storage, which can be cleared or unavailable. Export important work. AI requests send selected context to the endpoint you configure.</p>
        <button class="backup-button" type="button" onclick={() => { backupDialogOpen = true; }}>Backup &amp; Restore</button>
        <LegalLinks />
      </div>
    </main>
  {:else if isLegalPage(route)}
    <LegalPage page={route} />
  {:else}
    <header class="workspace-bar">
      <a class="brand-link" href="#/" onclick={goHome} aria-label="Return to Nthuse home">
        <span class="brand-mark small" aria-hidden="true">N</span>
        <span>Nthuse</span>
      </a>
      <span class="workspace-name">{route === 'word' ? 'Nthuse Word' : route === 'spreadsheet' ? 'Nthuse Spreadsheet' : 'Nthuse Database'}</span>
      <button class="backup-button" type="button" onclick={() => { backupDialogOpen = true; }}>Backup &amp; Restore</button>
      <LegalLinks mode="menu" />
      <button class="switch-button" onclick={goHome}>Workspaces</button>
    </header>
    <div class="workspace-stage">
      {#if loading}
        <div class="workspace-message" role="status">Loading {route} workspace…</div>
      {:else if loadError}
        <div class="workspace-message error-message" role="alert">
          <p>That workspace could not be loaded.</p>
          <button onclick={goHome}>Return to workspaces</button>
        </div>
      {:else if workspaceComponent}
        {@const ActiveWorkspace = workspaceComponent}
        <ActiveWorkspace />
      {/if}
    </div>
  {/if}
  {#if recoveryNotice && recoveryState === 'ready' && (route === 'home' || isLegalPage(route) || (!loading && workspaceComponent))}
    <aside class="recovery-notice" role="status" aria-live="polite">{recoveryNotice}</aside>
  {/if}
  {#if backupDialogOpen}
    <BackupRestoreDialog close={() => { backupDialogOpen = false; }} />
  {/if}
</div>

<style>
  .nthuse-shell {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    min-height: 0;
    color: #1f2937;
    background: #f3f6f8;
    font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  }

  .home-screen {
    display: grid;
    flex: 1;
    place-items: center;
    min-height: 0;
    padding: clamp(24px, 6vw, 72px) 20px;
    background: radial-gradient(ellipse at 50% 0%, #e1edf3 0, #f3f6f8 58%);
  }

  .recovery-screen {
    display: grid;
    flex: 1;
    place-items: center;
    min-height: 0;
    padding: 24px;
  }

  .recovery-card {
    display: grid;
    justify-items: center;
    gap: 16px;
    width: min(100%, 520px);
    padding: 28px;
    border: 1px solid #d7e0e5;
    border-radius: 16px;
    background: #fff;
    text-align: center;
    box-shadow: 0 8px 28px #1e3a4a12;
  }

  .recovery-card .brand-mark { margin-bottom: 0; }
  .recovery-card h1 { font-size: clamp(1.5rem, 6vw, 2rem); }
  .recovery-card p { margin: 0; color: #536673; line-height: 1.5; }
  .recovery-card .recovery-error { color: #8b2f2f; }
  .recovery-card .primary-button { min-height: 42px; padding: 8px 18px; border: 0; border-radius: 9px; background: #315d73; color: #fff; cursor: pointer; font: inherit; font-weight: 650; }
  .recovery-notice { position: fixed; z-index: 9999; inset: 12px 12px auto; width: fit-content; max-width: min(680px, calc(100vw - 24px)); margin-inline: auto; padding: 12px 16px; border: 1px solid #a7d2af; border-radius: 10px; background: #edf8ef; color: #245c34; box-shadow: 0 8px 24px #172d3a24; line-height: 1.45; }

  .home-content {
    width: min(100%, 680px);
    text-align: center;
  }

  .brand-mark {
    display: grid;
    width: 58px;
    height: 58px;
    margin: 0 auto 24px;
    place-items: center;
    border-radius: 18px;
    background: #315d73;
    color: #fff;
    font-size: 30px;
    font-weight: 750;
    box-shadow: 0 8px 22px #315d7330;
  }

  .eyebrow {
    margin: 0 0 8px;
    color: #52748b;
    font-size: 0.76rem;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }

  h1 {
    margin: 0;
    color: #172d3a;
    font-size: clamp(2rem, 7vw, 3.1rem);
    letter-spacing: -0.045em;
  }

  .intro {
    margin: 12px 0 32px;
    color: #536673;
    font-size: 1.05rem;
  }

  .workspace-choices {
    display: grid;
    gap: 14px;
    text-align: left;
  }

  .workspace-card {
    display: grid;
    grid-template-columns: 52px minmax(0, 1fr) 24px;
    align-items: center;
    gap: 15px;
    min-height: 92px;
    padding: 18px;
    border: 1px solid #d7e0e5;
    border-radius: 16px;
    background: #fff;
    color: inherit;
    cursor: pointer;
    text-align: left;
    box-shadow: 0 4px 16px #1e3a4a0b;
    transition: border-color 120ms ease, box-shadow 120ms ease, transform 120ms ease;
  }

  .workspace-card:hover,
  .workspace-card:focus-visible {
    transform: translateY(-1px);
    border-color: #7294a7;
    outline: none;
    box-shadow: 0 9px 24px #1e3a4a17;
  }

  .card-icon {
    display: grid;
    width: 50px;
    height: 50px;
    place-items: center;
    border-radius: 13px;
    background: #e8f0f4;
    color: #315d73;
    font-size: 1.3rem;
    font-weight: 750;
  }

  .spreadsheet-icon { background: #e8f3eb; color: #28744b; }
  .database-icon { background: #f0edf8; color: #66538e; }

  .card-copy { display: grid; gap: 5px; min-width: 0; }
  .card-copy strong { color: #203744; font-size: 1.08rem; }
  .card-copy span { color: #61727d; font-size: 0.9rem; }
  .card-arrow { color: #78909d; font-size: 1.3rem; }

  .offline-note { margin: 28px 0 0; color: #75858e; font-size: 0.84rem; line-height: 1.5; }
  :global(.home-content > .legal-links) { margin-top: 16px; }

  .workspace-bar {
    z-index: 20;
    display: flex;
    flex: 0 0 46px;
    align-items: center;
    gap: 20px;
    padding: 0 14px;
    border-bottom: 1px solid #d8e0e4;
    background: #fff;
    color: #253b48;
    font-size: 0.9rem;
  }

  .brand-link { display: inline-flex; align-items: center; gap: 9px; color: inherit; font-weight: 700; text-decoration: none; }
  .brand-mark.small { width: 28px; height: 28px; margin: 0; border-radius: 9px; font-size: 16px; }
  .workspace-name { flex: 1; color: #667985; }
  .switch-button,
  .backup-button,
  .error-message button {
    min-height: 34px;
    padding: 6px 12px;
    border: 1px solid #cbd7dd;
    border-radius: 9px;
    background: #fff;
    color: #315d73;
    cursor: pointer;
    font: inherit;
    font-weight: 650;
  }

  .switch-button:hover,
  .backup-button:hover,
  .error-message button:hover { background: #f0f5f7; }

  .backup-button { display: block; margin-left: auto; }
  .offline-note + .backup-button { margin: 14px auto 0; min-height: 40px; }
  .workspace-stage { flex: 1; min-height: 0; overflow: hidden; }
  .workspace-message { display: grid; height: 100%; place-content: center; gap: 14px; color: #536673; text-align: center; }
  .error-message { color: #8b2f2f; }

  @media (max-width: 480px) {
    .workspace-bar { gap: 8px; padding-inline: 10px; font-size: 0.8rem; }
    .workspace-bar .backup-button { margin-left: 0; padding-inline: 8px; }
    .workspace-name { display: none; }
    .workspace-card { grid-template-columns: 46px minmax(0, 1fr) 18px; gap: 11px; padding: 14px; }
    .card-icon { width: 44px; height: 44px; }
    .card-copy span { font-size: 0.82rem; }
  }
</style>
