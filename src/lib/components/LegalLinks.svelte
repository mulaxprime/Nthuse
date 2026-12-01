<script lang="ts">
  type LegalPage = 'terms' | 'privacy' | 'acceptable-use' | 'ai-data';
  type Mode = 'inline' | 'menu';

  let { mode = 'inline', activePage = '' }: { mode?: Mode; activePage?: string } = $props();

  const pages: { slug: LegalPage; label: string }[] = [
    { slug: 'terms', label: 'Terms & Conditions' },
    { slug: 'privacy', label: 'Privacy Policy' },
    { slug: 'acceptable-use', label: 'Acceptable Use Policy' },
    { slug: 'ai-data', label: 'AI & Data Notice' },
  ];
</script>

{#if mode === 'menu'}
  <details class="legal-menu">
    <summary aria-label="About and legal information" title="About and legal information">About</summary>
    <nav class="menu-links" aria-label="Legal and privacy">
      {#each pages as page}
        <a href={`#/${page.slug}`} aria-current={activePage === page.slug ? 'page' : undefined}>{page.label}</a>
      {/each}
    </nav>
  </details>
{:else}
  <nav class="legal-links" aria-label="Legal and privacy">
    {#each pages as page}
      <a href={`#/${page.slug}`} aria-current={activePage === page.slug ? 'page' : undefined}>{page.label}</a>
    {/each}
  </nav>
{/if}

<style>
  .legal-links {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 4px 8px;
  }

  .legal-links a,
  .menu-links a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    max-width: 100%;
    padding: 8px 10px;
    border-radius: 8px;
    color: #315d73;
    line-height: 1.35;
    overflow-wrap: anywhere;
    text-underline-offset: 3px;
  }

  .legal-links a[aria-current='page'] {
    background: #e8f0f4;
    font-weight: 700;
  }

  .legal-menu {
    position: relative;
    flex: 0 0 auto;
  }

  .legal-menu summary {
    display: inline-flex;
    align-items: center;
    min-height: 34px;
    padding: 6px 10px;
    border: 1px solid #cbd7dd;
    border-radius: 9px;
    background: #fff;
    color: #315d73;
    cursor: pointer;
    font: inherit;
    font-weight: 650;
    list-style: none;
  }

  .legal-menu summary::-webkit-details-marker { display: none; }
  .legal-menu summary::after { content: '▾'; margin-left: 6px; }
  .legal-menu[open] summary { background: #f0f5f7; }

  .menu-links {
    position: absolute;
    z-index: 50;
    top: calc(100% + 6px);
    right: 0;
    display: grid;
    width: min(250px, calc(100vw - 24px));
    padding: 8px;
    border: 1px solid #d7e0e5;
    border-radius: 12px;
    background: #fff;
    box-shadow: 0 12px 30px #1e3a4a24;
  }

  .menu-links a { text-decoration: none; }
  .menu-links a:hover,
  .menu-links a:focus-visible { background: #f0f5f7; }

  @media (max-width: 480px) {
    .legal-menu summary { min-height: 40px; padding-inline: 8px; }
  }
</style>
