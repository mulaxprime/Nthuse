---
inclusion: auto
name: architecture
description: Load when working on Word editor internals, TipTap extensions, ODF/DOCX import/export, pagination, styles, AI assistant, Spreadsheet or Database workspaces.
---

# Architecture Overview

## Application shell

`src/lib/components/Nthuse.svelte` owns the one-site shell. Hash routes:

| Route | Workspace |
|---|---|
| `/` (root) | Workspace chooser |
| `/#/word` | Nthuse Word (`src/App.svelte`) |
| `/#/spreadsheet` | Nthuse Spreadsheet (lazy Svelte route → React island) |
| `/#/database` | Nthuse Database (lazy Svelte route → SQLite WASM) |

`?embed=1` bypasses the workspace chooser and enters Word directly (embed contract, see `docs/architecture/embed.md`). The PWA file-handler and the Electron shell target `/#/word` for OS-opened documents.

## Nthuse Word — editor layer

Built on **TipTap 3 / ProseMirror**. The extension registry (`src/lib/editor/`) drives every document feature. Page layout is computed in `pageBreaks.ts` and reflected in `Editor.svelte` / `editor.css`.

Key subsystems:

| Subsystem | Location |
|---|---|
| TipTap extensions | `src/lib/editor/extensions/` |
| ODF/DOCX export | `src/lib/export/` |
| ODF/DOCX import | `src/lib/import/` |
| Paragraph/character/table/list styles | `src/lib/styles/` |
| Spell check | `src/lib/spell/` |
| AI assistant | `src/lib/ai/` |
| Storage (localStorage/IndexedDB) | `src/lib/storage/` |
| Password protection | `src/lib/crypto/` |
| Embed-mode contract | `src/lib/embed/` |
| Formula AST | `src/lib/math/` |
| Localization (11 languages) | `src/lib/i18n/` |

## Nthuse Spreadsheet

Mounted as a React island (`src/lib/spreadsheet/WorkbookWorkspace.tsx`) using **FortuneSheet** and the in-repository **FortuneExcel** workspace at `packages/fortune-excel`. FortuneSheet edits a live `data` matrix; persistence converts matrix cells to sparse `celldata` records.

Storage key: `nthuse-spreadsheet-workbooks-v1`

## Nthuse Database

Pure relational model (`src/lib/database/model.ts`) backed by **sql.js** (SQLite compiled to WASM). Each active database is exported to IndexedDB after edits.

Storage: IndexedDB database `nthuse-database-local-v1`, `databases` object store.

Features: table designer, keys and relationships, visual query builder (generates parameterized SQL), read-only SQL learning area (`SELECT`, `WITH`, `EXPLAIN`), form designer, report designer (PDF export), import/export SQLite files.

## Service worker and PWA

Precaches the app shell and all built JS/CSS/font assets including lazy workspace chunks, plus English/British-English spell dictionaries. Other dictionaries and thesaurus data are cached on demand.

## AI assistant (`src/lib/ai/`)

| File | Role |
|---|---|
| `ai/client.ts` | `streamChat`: OpenAI-compatible and Anthropic request builders, SSE parsing |
| `ai/doc.ts` | Document as numbered lines for model context (`blockTexts`, `serializeDoc`) |
| `ai/tools.ts` | Tool schemas, `runTool`, `runTurn`, prompts, abort registry |
| `ai/commands.ts` | Slash commands (`/draft`, `/rewrite`, presets) |
| `components/AiPane.svelte` | Docked chat pane |

The assistant sends nothing unless the user has configured an endpoint and model, and has not switched it off. All traffic goes directly to the user's chosen provider — there is no Nthuse server. Edits land as tracked changes.

## Embed mode

`?embed=1` leaves out file management. `embed.js` (served by every instance) lets a host application load documents into the iframe and retrieve them as ODT, DOCX or PDF. The host can also set language, theme, accent colour and AI on/off. See `docs/architecture/embed.md`.

## Build system

`npm run dev`, `npm run check`, and `npm run build` compile the in-repository FortuneExcel workspace first. The Vite build outputs to `dist/`; the Docker image and Helm chart serve that folder.
