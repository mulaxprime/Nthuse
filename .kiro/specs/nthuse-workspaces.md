# Spec: Nthuse Multi-Workspace Integration

## Purpose

Nthuse combines three productivity workspaces — Word, Spreadsheet, and Database — in one client-side application.

This specification records the current implementation, storage contracts, routing behavior, and remaining verification work.

**Important for Kiro:** This is an existing, substantially implemented application. Do not interpret completed tasks as requests to rebuild features. Preserve existing behavior and architecture. Before changing a completed feature, inspect its implementation and tests first.

### Status definitions

- [x] Implemented and supported by inspected source code or automated tests.
- [ ] Not yet verified in this review. Inspect the implementation before deciding whether work is actually required.

An unchecked item does not automatically mean the feature is missing.

## 1. Product architecture

The application uses one Svelte shell:

- `src/lib/components/Nthuse.svelte` owns workspace selection and routing.
- Nthuse Word is loaded from `src/App.svelte`.
- Nthuse Spreadsheet is loaded through `SpreadsheetWorkspace.svelte`, which hosts the FortuneSheet workspace.
- Nthuse Database is loaded through `DatabaseWorkspace.svelte`.
- Spreadsheet and Database workspaces are loaded on demand rather than being required at the initial workspace selection screen.

The application uses local browser storage for user work. Work is not automatically synchronized between devices.

## 2. Routing requirements

- [x] The root URL (`/`) displays the Nthuse workspace chooser.
- [x] The chooser displays Nthuse Word, Nthuse Spreadsheet, and Nthuse Database.
- [x] `/#/word` opens Nthuse Word.
- [x] `/#/spreadsheet` opens Nthuse Spreadsheet.
- [x] `/#/database` opens Nthuse Database.
- [x] Workspace components are loaded on demand.
- [x] The `?embed=1` URL parameter bypasses the workspace chooser and opens Word directly.
- [x] The PWA file-handler configuration routes supported documents directly to `/#/word`.
- [x] Electron file-open routing sends supported documents directly to `/#/word`.

### PWA file-handler verification

The PWA file-handler routing has been verified by inspecting the implementation:

- `public/manifest.webmanifest` defines the file-handler action as `./#/word`.
- The manifest accepts `.odt`, `.ott`, `.docx`, and `.dotx` files.
- `src/App.svelte` registers the browser `launchQueue` consumer after the Word editor is available.
- The receiving handler reads the selected file and passes its bytes, file handle, and filename to `applyImport()`.
- `applyImport()` loads the document into the Word editor and identifies DOCX and ODT formats.
- `.ott` and `.dotx` templates are opened without binding the original template as the file to overwrite on Save.

This is source-level verification. It does not claim that opening a file through the operating system has been tested live on every supported device.

### Electron file-open verification

Electron file-open routing has been verified by inspecting the implementation:

- `desktop/electron-builder.config.cjs` registers `.odt`, `.ott`, `.docx`, and `.dotx` file associations with their MIME types.
- `desktop/main.mjs` accepts these four extensions and captures document paths from Windows/Linux command-line launches, macOS `open-file` events, and second-instance launches.
- Supported document launches create a window routed directly to `#/word`.
- The main process stores the pending file path per window and returns it through the `desktop:take-file` IPC handler.
- `desktop/preload.cjs` exposes the IPC bridge to the renderer.
- `src/lib/storage/desktopFiles.ts` adapts the document path into the file-handle interface used by Word.
- `src/App.svelte` receives the file and passes it into `applyImport()`.

This is source-level verification, not a live test of packaged installer file associations on every operating system.

The embed behavior is implemented in `src/lib/embed/mode.ts` and consumed by `src/lib/components/Nthuse.svelte`.

## 3. Storage contracts and isolation

Each workspace must retain its own storage namespace. A workspace must never overwrite another workspace's documents, workbooks, or databases.

### Word

- [x] Word retains its existing `edentext-*` storage namespace.
- [x] The workspace integration test confirms that editing a Word document does not create or overwrite the Spreadsheet and Database localStorage project keys.
- [ ] Complete an audit of Word's localStorage and IndexedDB keys to verify isolation across every storage operation.

### Spreadsheet

- [x] Spreadsheet stores workbooks under `nthuse-spreadsheet-workbooks-v1`.
- [x] Workbook changes are persisted on the current device.
- [x] Saved workbooks can be reopened.
- [x] Spreadsheet persistence retains sparse `celldata` records so workbook contents survive a full-page reload.

### Database

- [x] Database uses a separate IndexedDB database named `nthuse-database-local-v1`.
- [x] Its object store is named `databases`.
- [x] Stored entries include the database ID, name, update time, and exported SQLite bytes.
- [x] Database changes are persisted separately from Word and Spreadsheet.
- [x] Database projects can be reopened after a page reload.

## 4. Spreadsheet workspace

The Spreadsheet workspace uses FortuneSheet for spreadsheet editing and the in-repository FortuneExcel package for XLSX conversion.

### Persistence

- [x] FortuneSheet workbook edits are persisted as sparse `celldata` records.
- [x] Automatic saving and explicit Save are independent operations.
- [x] Automatic saving does not falsely report that the user has explicitly saved.
- [x] Explicit Save displays `Saved` only after the storage write succeeds.
- [x] Storage failures display a failure status rather than a successful save message.
- [x] Saved workbook content survives a full-page reload.

### Import and export

- [x] CSV import supports quoted commas, escaped quotes, and multiline cells.
- [x] Invalid CSV input is rejected without replacing existing workbook data.
- [x] XLSX import uses the FortuneExcel package.
- [x] XLSX import retains the source worksheet name and cell values in the tested fixture.
- [x] Import validates file size and rejects files larger than the supported 20 MB limit.
- [x] XLSX download produces a separate file copy.
- [x] CSV download remains available.
- [x] Mobile file sharing exports a copy without replacing the browser-stored workbook.

### Mobile behavior

- [x] Spreadsheet controls are checked at a phone-sized viewport.
- [x] Spreadsheet cell editing and automatic storage are checked at a phone-sized viewport.

## 5. Database workspace

The Database workspace uses `sql.js`, which runs SQLite through WebAssembly in the browser.

### SQLite storage and schema

- [x] SQLite is initialized in the browser using the packaged WASM file.
- [x] Database exports its SQLite bytes to its separate IndexedDB catalog after changes.
- [x] Tables are real SQLite tables.
- [x] Primary keys are enforced by SQLite.
- [x] Unique fields are enforced by SQLite.
- [x] Required fields use SQLite `NOT NULL` constraints where appropriate.
- [x] Default values are represented in the SQLite schema.
- [x] Numeric and yes/no fields receive type-related checks.
- [x] Minimum and maximum field values generate SQLite `CHECK` constraints.
- [x] Relationships generate real SQLite foreign-key constraints.
- [x] One-to-one relationships enforce uniqueness on the related side.
- [x] SQLite foreign-key checks run after project persistence.

### Internal metadata

Application metadata is stored in reserved SQLite tables:

- `__nthuse_workspace`
- `__nthuse_saved_queries`
- `__nthuse_forms`
- `__nthuse_reports`

- [x] Workspace schema and project metadata are stored in reserved internal tables.
- [x] Saved query definitions are stored in SQLite.
- [x] Form definitions are stored in SQLite.
- [x] Report definitions are stored in SQLite.
- [x] Metadata and records survive SQLite export and reopening.

### Query builder

- [x] The visual query builder generates SQL from selected fields and relationships.
- [x] Queries support connected table joins.
- [x] Filter values are passed separately as SQL parameters rather than interpolated into query strings.
- [x] Queries support filtering and sorting.
- [x] Query results are read from the actual SQLite database.
- [x] Saved query definitions can be reopened.

### SQL learning area

- [x] The SQL learning area accepts read-only `SELECT`, `WITH`, and `EXPLAIN` queries.
- [x] The read-only validator rejects write and schema-changing statements.
- [x] SQL validation occurs before the application calls SQLite execution.
- [x] The SQL learning area runs one statement at a time.

The implementation is in `src/lib/database/queries.ts` and `src/lib/components/DatabaseWorkspace.svelte`.

### Forms

- [x] Forms can be designed for a database table.
- [x] Forms can use a supported single-table saved query as their source.
- [x] Form records pass through the validated record-handling path.
- [x] Invalid foreign-key references are rejected.
- [x] Valid form submissions create records in SQLite.
- [x] Query-based forms display records matching their source query.

### Reports

- [x] Reports can use a saved query as their source.
- [x] Reports can preview records returned from SQLite.
- [x] Report designs can be saved and reopened.
- [x] Reports support grouping and sorting.
- [x] Reports can be exported as PDF files.
- [x] The browser print/PDF flow remains available.

### SQLite files and practice data

- [x] The Database workspace can export SQLite database files.
- [x] The Database workspace can import SQLite database files.
- [x] SQLite files are checked with `PRAGMA integrity_check` during validation.
- [x] Export and re-import preserve the tested tables, records, relationships, and saved query metadata.
- [x] The workspace includes a BGCSE relational practice library.
- [x] Nthuse uses SQLite; it does not claim Microsoft Access `.accdb` compatibility.

## 6. Offline and service-worker behavior

Nthuse is designed to continue working offline after required application resources have been cached.

- [x] The production service worker controls the unified Nthuse site.
- [x] The workspace integration test confirms that Word, Spreadsheet, and Database can open offline after the workspaces have first been visited online.
- [x] The Database workspace can reopen a saved project and run a saved relational query offline.
- [ ] Verify that the service worker precaches the application shell and all required built JavaScript, CSS, font, and lazy-workspace assets during installation.
- [ ] Verify that English and British-English spell dictionaries are precached.
- [ ] Verify that other dictionaries and thesaurus data are cached on first online access.

Do not claim that every resource is available on a first visit without an internet connection. Offline availability depends on the required resources having been cached.

## 7. Build and repository structure

FortuneExcel is included inside this repository as an npm workspace at:

`packages/fortune-excel`

- [x] FortuneExcel is included in the Nthuse repository.
- [x] Builds do not depend on a separate sibling checkout.
- [x] `npm run dev` builds the in-repository FortuneExcel workspace before starting the application.
- [x] `npm run check` builds the in-repository FortuneExcel workspace before checking the application.
- [x] `npm run build` builds the in-repository FortuneExcel workspace before building the application.

Keep the repository self-contained. Do not restore the old sibling-directory dependency.

## 8. Verification evidence

The workspace integration test is:

`tests/workspaces/run.mjs`

The Database model and SQLite tests are:

`tests/database.test.ts`

The relevant implementation files include:

- `src/lib/components/Nthuse.svelte`
- `src/lib/components/SpreadsheetWorkspace.svelte`
- `src/lib/components/DatabaseWorkspace.svelte`
- `src/lib/database/model.ts`
- `src/lib/database/sqlite.ts`
- `src/lib/database/queries.ts`
- `src/lib/embed/mode.ts`
- `src/App.svelte`
- `public/manifest.webmanifest`
- `desktop/electron-builder.config.cjs`
- `desktop/main.mjs`
- `desktop/preload.cjs`
- `src/lib/storage/desktopFiles.ts`
- `packages/fortune-excel/`

The PWA file-handler source review confirms the manifest destination, accepted file extensions, `launchQueue` receiver, and import path into the Word editor. This was verified in source, not through a live operating-system file-opening test.

The Electron source review confirms the file associations, accepted extensions, launch event handling, per-window pending file paths, IPC bridge, file-handle adapter, and Word import path. This was verified in source, not through a live packaged-installer test on every supported operating system.

The inspected integration test covers routing, local persistence, Spreadsheet import/export, database tables, queries, forms, reports, SQLite file import/export, phone-sized controls, and offline workspace access.

The Database tests cover CSV parsing, constraints, relationships, query generation, and SQLite persistence.

## 9. Remaining verification tasks

These are the only items in this specification that remain open after this review:

- [ ] Audit Word localStorage and IndexedDB isolation completely.
- [ ] Verify the service worker's initial precache list includes every required lazy-workspace asset.
- [ ] Verify English and British-English spell dictionary precaching.
- [ ] Verify first-online-access caching for other dictionaries and thesaurus data.

Do not implement these blindly. Inspect the existing source and tests first. If an item is already implemented, add or identify evidence and update its status instead of rebuilding it.

## 10. Development rules

1. Preserve the single-site, three-workspace architecture.
2. Keep storage isolated between Word, Spreadsheet, and Database.
3. Do not replace working workspace implementations with new ones.
4. Do not introduce a server dependency for normal local document, workbook, or database editing.
5. Preserve offline behavior after the necessary resources have been cached.
6. Preserve the existing product name and Nthuse branding.
7. Keep the SQLite implementation distinct from Microsoft Access. Do not claim `.accdb` compatibility.
8. Add regression tests when changing routing, persistence, import/export, SQL validation, or offline behavior.
9. Run the relevant tests and build checks after implementation changes.
10. Update this specification when verified implementation status changes.
