<script lang="ts">
  import LegalLinks from './LegalLinks.svelte';
  import TermsPage from './legal/TermsPage.svelte';
  import PrivacyPage from './legal/PrivacyPage.svelte';
  import AcceptableUsePage from './legal/AcceptableUsePage.svelte';
  import AiDataPage from './legal/AiDataPage.svelte';

  type LegalPageName = 'terms' | 'privacy' | 'acceptable-use' | 'ai-data';
  let { page }: { page: LegalPageName } = $props();
</script>

<div class="legal-screen">
  <a class="skip-link" href="#legal-content">Skip to legal content</a>
  <header class="legal-header">
    <a class="brand" href="#/" aria-label="Nthuse home">
      <span class="brand-mark" aria-hidden="true">N</span>
      <span>Nthuse</span>
    </a>
    <a class="home-link" href="#/">Back to workspaces</a>
  </header>

  <div class="legal-body">
    <LegalLinks activePage={page} />
    <main id="legal-content" class="legal-document">
      {#if page === 'terms'}
        <TermsPage />
      {:else if page === 'privacy'}
        <PrivacyPage />
      {:else if page === 'acceptable-use'}
        <AcceptableUsePage />
      {:else}
        <AiDataPage />
      {/if}
      <footer class="legal-footer">
        <p>Questions, privacy requests, collaboration or sponsorship enquiries:</p>
        <a href="mailto:amantlempaekae@gmail.com">amantlempaekae@gmail.com</a>
      </footer>
    </main>
  </div>
</div>

<style>
  .legal-screen {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    min-height: 0;
    overflow: auto;
    background: #f3f6f8;
    color: #233843;
    font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  }

  .skip-link {
    position: absolute;
    z-index: 2;
    top: 8px;
    left: 8px;
    transform: translateY(-160%);
    padding: 10px 14px;
    border-radius: 8px;
    background: #fff;
    color: #173c52;
  }

  .skip-link:focus { transform: none; }

  .legal-header {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 54px;
    padding: 6px clamp(12px, 4vw, 36px);
    border-bottom: 1px solid #d8e0e4;
    background: #fff;
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    color: #253b48;
    font-weight: 750;
    text-decoration: none;
  }

  .brand-mark {
    display: grid;
    width: 30px;
    height: 30px;
    place-items: center;
    border-radius: 9px;
    background: #315d73;
    color: #fff;
    font-size: 17px;
  }

  .home-link {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 6px 10px;
    border-radius: 8px;
    color: #315d73;
    text-align: right;
  }

  .legal-body {
    display: grid;
    justify-items: center;
    gap: 14px;
    width: min(100%, 920px);
    margin: 0 auto;
    padding: 18px clamp(12px, 4vw, 28px) 40px;
  }

  .legal-document {
    box-sizing: border-box;
    width: 100%;
    padding: clamp(20px, 5vw, 44px);
    border: 1px solid #d7e0e5;
    border-radius: 14px;
    background: #fff;
    box-shadow: 0 4px 18px #1e3a4a0b;
    overflow-wrap: anywhere;
    line-height: 1.65;
  }

  .legal-document :global(h1) {
    margin: 0 0 8px;
    color: #172d3a;
    font-size: clamp(1.75rem, 6vw, 2.45rem);
    line-height: 1.15;
    letter-spacing: -0.035em;
  }

  .legal-document :global(h2) {
    margin: 30px 0 8px;
    color: #203744;
    font-size: clamp(1.15rem, 4vw, 1.35rem);
    line-height: 1.3;
  }

  .legal-document :global(h3) {
    margin: 22px 0 6px;
    font-size: 1.05rem;
    line-height: 1.35;
  }

  .legal-document :global(p),
  .legal-document :global(ul),
  .legal-document :global(ol) { margin: 10px 0; }

  .legal-document :global(li + li) { margin-top: 6px; }

  .legal-document :global(a) {
    color: #245c78;
    overflow-wrap: anywhere;
    text-underline-offset: 3px;
  }

  .legal-document :global(.effective-date) {
    margin-top: 0 !important;
    color: #61727d;
    font-size: 0.92rem;
  }

  .legal-footer {
    margin-top: 34px;
    padding-top: 18px;
    border-top: 1px solid #d8e0e4;
  }

  .legal-footer p { margin: 0 0 4px; }

  @media (max-width: 480px) {
    .legal-body { gap: 8px; padding-block: 10px 24px; }
    .legal-document { border-radius: 10px; }
  }
</style>
