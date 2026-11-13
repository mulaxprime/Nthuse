# Nthuse — Project Steering

## What this project is

Nthuse is a fully client-side, serverless browser application that bundles three productivity workspaces:

- **Nthuse Word** — page-layout word processor; ODT/DOCX import and export, PDF output, review tools
- **Nthuse Spreadsheet** — multi-sheet workbooks, formulas, CSV/XLSX import and XLSX export (FortuneSheet/FortuneExcel)
- **Nthuse Database** — offline SQLite databases, table design, SQL queries, forms, reports and PDF export

Nothing leaves the browser unless the user enables the optional AI assistant, which speaks directly to the provider the user configured. Documents are stored in the browser (localStorage / IndexedDB). The app works offline as a PWA.

## Tech stack

| Layer | Technology |
|---|---|
| Framework | Svelte 5 (runes mode), TypeScript |
| Build | Vite |
| Rich-text editor | TipTap 3 (ProseMirror) |
| ODF I/O | `odf-kit`, `fflate` |
| Spreadsheet | FortuneSheet + FortuneExcel (React island, sibling `../nthuse` project) |
| Database | `sql.js` (SQLite WASM) + IndexedDB |
| Testing | Vitest (jsdom unit), Playwright-core (browser/smoke/layout legs) |
| Desktop shell | Electron (in `desktop/`) |
| Container | Docker / Helm chart in `charts/edentext/` |

## Repo layout

```
src/
  App.svelte                 app shell and app-level state (Word workspace root)
  lib/components/            UI components including ribbon/
  lib/editor/                TipTap registry and extensions/
  lib/{utils,math}/          framework-free helpers and formula AST
  lib/{export,import}/       ODF/DOCX I/O
  lib/{i18n,spell}/          localization, spell-check
  lib/{storage,crypto}/      persistence, password protection
  lib/{styles,templates}/    paragraph/character styles, templates
  lib/embed/                 embed-mode contract (?embed=1)
  lib/ai/                    AI assistant client, doc serialization, tools
  lib/spreadsheet/           Spreadsheet workspace (React island)
  lib/database/              Database workspace (SQLite WASM)
  styles/                    global and editor CSS
charts/edentext/             Helm chart
desktop/                     Electron shell
```

## Sibling dependency

`nthuse_core` and `nthuse` (FortuneSheet/FortuneExcel wrapper) must sit as **sibling directories**. `npm run build` runs `npm --prefix ../nthuse run prepare` automatically before building.

## Key localStorage / IndexedDB keys

| Workspace | Key prefix |
|---|---|
| Word | `edentext-*` |
| Spreadsheet | `nthuse-spreadsheet-workbooks-v1` |
| Database | IndexedDB `nthuse-database-local-v1` |

## Commands

```bash
npm run dev            # Vite dev server (hot-reload, --host)
npm run build          # production build → dist/
npm run preview        # serve dist/ locally
npm run check          # svelte-check type-check
npm test               # Vitest unit suite (once)
npm run test:lo        # LibreOffice round-trip (needs soffice)
npm run test:smoke     # headless dist boot (Playwright)
npm run test:dom       # browser pagination and editing
npm run test:layout    # LibreOffice page-count and layout invariants
npm run test:monkey    # random-edit / undo-redo / save-read invariants
npm run test:tabs      # two documents across reloads
npm run test:coverage  # Vitest V8 coverage → coverage/index.html
npm run test:parity    # render-parity checks
```

## License and CLA

AGPL-3.0 + commercial dual-license. All contributors must sign the CLA (checked automatically on PRs by the bot; comment `I have read the CLA Document and I hereby sign the CLA` on the PR).
