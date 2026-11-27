# Spec: Nthuse Multi-Workspace Integration

## Overview

Nthuse unifies three productivity workspaces — Word, Spreadsheet, and Database — in a single client-side browser application. This spec describes the integration requirements, storage contracts, and routing model that allow all three workspaces to coexist on the same origin without conflicts.

## Requirements

### Routing

- [ ] The root URL (`/`) shows the workspace chooser (`Nthuse.svelte`).
- [ ] `/#/word` mounts Nthuse Word (`App.svelte`) on demand.
- [ ] `/#/spreadsheet` lazy-loads the Spreadsheet workspace (React island via `WorkbookWorkspace.tsx`).
- [ ] `/#/database` lazy-loads the Database workspace (SQLite WASM via `src/lib/database/model.ts`).
- [ ] `?embed=1` bypasses the workspace chooser and enters Word directly, preserving the existing embed contract.
- [ ] The PWA file-handler action and the Electron shell's file-open windows target `/#/word` so OS-opened documents enter Word directly.

### Storage isolation

- [ ] Word uses `edentext-*` localStorage and IndexedDB keys exclusively; it must not read or write Spreadsheet or Database keys.
- [ ] Spreadsheet stores workbooks under `nthuse-spreadsheet-workbooks-v1`.
- [ ] Database uses a separate IndexedDB database named `nthuse-database-local-v1` with a `databases` object store. It must not share any keys with Word or Spreadsheet.

### Spreadsheet workspace

- [ ] Mounts FortuneSheet as a React island; the Svelte app renders the container, React mounts inside it.
- [ ] FortuneSheet edits a live `data` matrix; persistence must convert matrix cells to sparse `celldata` records before writing.
- [ ] Background saves and explicit Save are independent; "Saved" status must be reported only after a successful explicit storage write.
- [ ] Download and mobile share export a copy without overwriting the browser-stored workbook.
- [ ] Import validates file extension and size, parses quoted CSV fields, and uses FortuneExcel for XLSX conversion.

### Database workspace

- [ ] Uses `sql.js` (SQLite compiled to WASM) in the browser; each active database is exported to IndexedDB after edits.
- [ ] Tables, keys, uniqueness, defaults, range checks and foreign-key constraints are real SQLite schema.
- [ ] Application metadata (field IDs, query definitions, form designs, report designs) is stored in reserved internal tables.
- [ ] The visual query builder generates parameterized SQL and reads actual SQLite results.
- [ ] The SQL learning area permits only read-only statements: `SELECT`, `WITH`, `EXPLAIN`.
- [ ] Forms that target a table or a single-table saved query save through the same validated record path as the data grid.
- [ ] Reports query their selected table or saved query and export a PDF.
- [ ] The workspace can import and export SQLite files.
- [ ] The workspace starts with a BGCSE relational practice library.
- [ ] Does not claim `.accdb` compatibility.

### Service worker and offline

- [ ] The service worker precaches the shell and all built JS/CSS/font assets, including lazy workspace chunks.
- [ ] English and British-English spell dictionaries are precached.
- [ ] All other dictionaries and thesaurus data are cached on first online access.

### Build

- [x] `npm run dev`, `npm run check`, and `npm run build` build the in-repository FortuneExcel workspace before starting, checking, or building.
- [x] FortuneExcel is included in the Nthuse repository; installs and builds do not depend on a sibling checkout.

## Design

### Routing model

```
Nthuse.svelte (shell)
  ├─ /          → WorkspaceChooser
  ├─ /#/word    → App.svelte (lazy mount, TipTap/ProseMirror)
  ├─ /#/spreadsheet → WorkbookWorkspace.tsx (lazy, React island)
  └─ /#/database    → Database route (lazy, sql.js WASM)
```

### Storage key contract

| Workspace | Key type | Key / DB name |
|---|---|---|
| Word | localStorage + IndexedDB | `edentext-*` |
| Spreadsheet | localStorage | `nthuse-spreadsheet-workbooks-v1` |
| Database | IndexedDB | `nthuse-database-local-v1` |

### Spreadsheet persistence flow

```
FortuneSheet live data matrix
  → on save: convert matrix cells to sparse celldata records
  → write to nthuse-spreadsheet-workbooks-v1
  → report "Saved" only after write completes
```

### Database architecture

```
sql.js WASM (browser thread)
  ↔ IndexedDB nthuse-database-local-v1 (file catalog + SQLite bytes)
     databases object store: { id, name, bytes, catalog metadata }
```

## Tasks

- [ ] 1. Implement `Nthuse.svelte` workspace chooser shell with hash routing
- [ ] 2. Add lazy Svelte route for `/#/spreadsheet` that mounts the React island
- [ ] 3. Add lazy Svelte route for `/#/database` that loads the SQLite WASM workspace
- [ ] 4. Implement storage isolation: verify no cross-workspace key reads/writes
- [ ] 5. Implement Spreadsheet persistence (matrix → celldata, background save, explicit save status)
- [ ] 6. Implement Spreadsheet CSV and XLSX import with FortuneExcel
- [ ] 7. Implement Database table designer, key/relationship editor
- [ ] 8. Implement visual query builder (parameterized SQL generation)
- [ ] 9. Implement read-only SQL learning area
- [ ] 10. Implement form designer and validated record save path
- [ ] 11. Implement report designer with PDF export
- [ ] 12. Implement Database SQLite file import/export
- [ ] 13. Update service worker to precache all workspace chunks
- [x] 14. Update Vite build to run the in-repository FortuneExcel workspace build as a pre-build step
- [ ] 15. Update embed contract to bypass workspace chooser with `?embed=1`
