---
inclusion: auto
name: architecture
description: Load when working on Nthuse application architecture, workspace integration, Word editor internals, Spreadsheet, Database, storage, PWA, AI assistant, imports, exports or deployment.
---

# Nthuse — Architecture Overview

## 1. Application Overview

Nthuse is one integrated, mobile-first, offline-capable web application designed to support practical computing for Botswana BGCSE Computer Studies students.

It contains three workspaces:

- **Nthuse Word** — document creation, editing, formatting and review.
- **Nthuse Spreadsheet** — spreadsheet editing, worksheets, data and formulas.
- **Nthuse Database** — relational database design, records, queries, forms and reports.

The application uses a shared interface and navigation system. The workspaces are not separate products.

For the product purpose, target users and limitations, read:

- `README.md`
- `.kiro/steering/project.md`

## 2. Technology Stack

| Layer | Technology | Responsibility |
|---|---|---|
| Application framework | Svelte 5 | Main application interface and workspace shell |
| Language | TypeScript | Application logic and type safety |
| Build system | Vite | Development server and production builds |
| Word editor | TipTap 3 and ProseMirror | Document editing and extensions |
| Word file handling | odf-kit and fflate | Document import and export support |
| Spreadsheet | FortuneSheet and FortuneExcel | Spreadsheet editing and file handling |
| Spreadsheet integration | React island | Runs the spreadsheet workspace within the Svelte application |
| Database engine | sql.js / SQLite WebAssembly | Local relational database operations |
| Database storage | IndexedDB | Persistent local database files |
| Offline support | PWA and service worker | Application resource caching |
| Optional AI | OpenAI-compatible and Anthropic-style providers | Document assistance |
| Desktop shell | Electron | Desktop application packaging |
| Container deployment | Docker and Helm | Container and Kubernetes deployment configuration |
| Web hosting | Vercel | Hosts the public application |

## 3. Application Shell and Navigation

The shared application shell is:

`src/lib/components/Nthuse.svelte`

It manages the main Nthuse interface and workspace navigation.

The application uses hash-based routes:

| Route | Workspace | Main implementation |
|---|---|---|
| `/` | Workspace chooser | Nthuse application shell |
| `/#/word` | Nthuse Word | `src/App.svelte` |
| `/#/spreadsheet` | Nthuse Spreadsheet | Lazy-loaded Svelte route with React island |
| `/#/database` | Nthuse Database | Lazy-loaded Svelte route with SQLite WebAssembly |

The application also supports an embedded Word mode:

`?embed=1`

This bypasses the workspace chooser and opens Word directly.

The embed-mode contract is documented in:

`docs/architecture/embed.md`

The PWA file handler and Electron shell direct opened documents to:

`/#/word`

Keep workspace navigation and application-level state integrated within the shared Nthuse shell.

## 4. Nthuse Word Architecture

### Editor foundation

Nthuse Word is built on:

- TipTap 3
- ProseMirror

The extension registry in:

`src/lib/editor/`

organises the editor's features and extensions.

Page layout and pagination are handled through:

- `pageBreaks.ts`
- `Editor.svelte`
- `editor.css`

### Main Word subsystems

| Subsystem | Location |
|---|---|
| TipTap extensions | `src/lib/editor/extensions/` |
| Document import | `src/lib/import/` |
| Document export | `src/lib/export/` |
| Paragraph, character, table and list styles | `src/lib/styles/` |
| Spell checking | `src/lib/spell/` |
| AI assistant | `src/lib/ai/` |
| Document storage | `src/lib/storage/` |
| Password protection | `src/lib/crypto/` |
| Embed-mode integration | `src/lib/embed/` |
| Formula support | `src/lib/math/` |
| Localization | `src/lib/i18n/` |

### Document capabilities

Nthuse Word supports:

- Creating, editing and formatting documents.
- Paragraph, character, table and list styles.
- ODT/ODF and DOCX document import and export.
- PDF output.
- Document review tools.
- Optional AI-assisted editing.

AI-assisted edits can be applied as tracked changes for the user to review.

Do not remove existing editor extensions or replace the TipTap foundation without first understanding their dependencies.

## 5. Nthuse Spreadsheet Architecture

### Implementation

The Spreadsheet workspace is mounted as a React island inside the Svelte application.

Main implementation:

`src/lib/spreadsheet/WorkbookWorkspace.tsx`

It uses:

- FortuneSheet for spreadsheet editing.
- FortuneExcel for spreadsheet file handling.

FortuneExcel is maintained as an in-repository npm workspace:

`packages/fortune-excel`

It is part of the Nthuse project build rather than a separate product.

### Spreadsheet data flow

FortuneSheet edits a live spreadsheet data matrix.

Persistence converts matrix cells into sparse `celldata` records.

This conversion is important when saving and restoring workbooks. Changes to spreadsheet persistence must preserve the relationship between the live matrix and saved workbook data.

### Storage

Spreadsheet workbooks use this browser storage key:

`nthuse-spreadsheet-workbooks-v1`

### File handling and capabilities

The workspace supports:

- Multiple worksheets.
- Cell editing and data entry.
- Spreadsheet formulas and calculations.
- CSV import.
- XLSX import.
- XLSX export.

Keep spreadsheet functionality integrated within the Nthuse application.

When changing FortuneExcel, preserve the internal workspace configuration and ensure that the main application build compiles it correctly.

## 6. Nthuse Database Architecture

### Database engine

Nthuse Database uses:

`sql.js`

This provides SQLite compiled to WebAssembly, allowing database operations to run in the browser.

The relational database model is located at:

`src/lib/database/model.ts`

### Database persistence

Each active database is exported and persisted to IndexedDB after edits.

Storage details:

- IndexedDB database: `nthuse-database-local-v1`
- Object store: `databases`

The IndexedDB catalogue stores the local database files used by the workspace.

### Database capabilities

The workspace includes:

- Table designer.
- Primary and foreign keys.
- Relationships between tables.
- Record management.
- Visual query builder.
- Parameterised SQL generation.
- SQL learning area.
- Read-only SQL statements, including `SELECT`, `WITH` and `EXPLAIN`.
- Form designer.
- Report designer.
- PDF report export.
- SQLite database file import and export.

The database workspace is designed to help students understand database structures, records, relationships and queries.

Do not replace SQLite WebAssembly with a remote database service without an explicit architectural decision.

## 7. Local Data Storage

Nthuse uses browser storage to keep workspace data on the user's device.

| Workspace | Storage |
|---|---|
| Word | Existing document storage system using browser storage |
| Spreadsheet | `nthuse-spreadsheet-workbooks-v1` |
| Database | IndexedDB database `nthuse-database-local-v1` |

The application does not automatically synchronise local workspace data between devices through a central Nthuse account.

Important considerations:

- Work saved in one browser does not automatically appear in another browser or device.
- Clearing browser data can remove locally stored work.
- Users should export or keep backup copies of important files where supported.
- Storage changes must preserve existing user documents and workbooks.

Do not introduce automatic cloud synchronisation or a central account requirement without an explicit product decision.

## 8. PWA and Offline Architecture

Nthuse is a Progressive Web App.

The service worker precaches:

- The application shell.
- Built JavaScript and CSS assets.
- Font assets.
- Lazy-loaded workspace chunks.
- English and British-English spell dictionaries.

Other dictionaries and thesaurus data are cached when requested.

This allows the application to reopen and use supported features without a continuous internet connection after the required resources have been cached.

### Offline considerations

- Users should open Nthuse online first so the required resources can be loaded and cached.
- Workspace data is stored locally in the browser.
- Features requiring external services still need a network connection.
- Optional AI requests require access to the configured AI provider.
- Browser storage may be cleared by the user or device.

The application has been installed and initially tested offline on a Tecno Android phone.

Do not confuse application-shell caching with a guarantee that every feature and every file operation works offline on every device.

Preserve the existing service-worker behaviour when changing the application build or lazy-loaded workspace structure.

## 9. Optional AI Assistant Architecture

The AI assistant is part of the Word workspace.

Its main implementation is located in:

`src/lib/ai/`

| File | Responsibility |
|---|---|
| `ai/client.ts` | OpenAI-compatible and Anthropic request builders, streaming and SSE parsing |
| `ai/doc.ts` | Converts document content into numbered lines for model context |
| `ai/tools.ts` | Tool schemas, tool execution, prompts and turn handling |
| `ai/commands.ts` | Slash commands such as `/draft` and `/rewrite` |
| `components/AiPane.svelte` | Docked AI assistant interface |

### Provider communication

The assistant supports configurable OpenAI-compatible and Anthropic-style request configurations.

The user must configure an endpoint and model before using the assistant.

The assistant can also be switched off.

AI traffic goes directly to the provider selected by the user. Nthuse does not operate an AI relay server.

When the assistant is used, relevant prompts and document content may be sent to the configured external provider to generate a response.

AI-generated edits can be applied as tracked changes so the user can review them.

### AI development requirements

- Keep the AI assistant optional.
- Do not make core workspace functionality depend on an AI API key.
- Preserve provider configuration and streaming behaviour.
- Never claim that AI requests stay entirely on the device.
- Clearly explain when prompts or document content are sent to an external provider.
- Preserve the user's ability to switch off the assistant.

## 10. Embed Mode

Nthuse supports an embedded Word mode through:

`?embed=1`

This mode bypasses the workspace chooser and leaves out normal file-management navigation.

The embed integration is implemented in:

`src/lib/embed/`

The script:

`embed.js`

allows a host application to:

- Load documents into the embedded editor.
- Retrieve documents as ODT, DOCX or PDF.
- Set language.
- Set theme.
- Set accent colour.
- Control AI availability.

The full integration contract is documented in:

`docs/architecture/embed.md`

Preserve the embed contract when modifying Word editor internals or application routing.

## 11. Build System and Deployment

### Build system

Nthuse uses Vite for development and production builds.

The in-repository FortuneExcel npm workspace is compiled before the main application build.

Common commands:

```bash
npm install
npm run dev
npm run check
npm run build

The production build is generated in:

`dist/`

### Deployment and packaging

The repository includes:

- Vercel deployment for the public web application.
- Electron desktop application shell.
- Docker image configuration.
- Helm chart configuration.

The Docker image and Helm chart serve the production build from `dist/`.

The public web application is hosted at:

https://nthuse.vercel.app/

The public web deployment currently uses Vercel. The presence of Docker, Helm or Electron configuration does not mean the public web application is deployed through those systems.

## 12. Architecture Rules for Contributors

Before modifying the architecture:

1. Read the relevant source files and tests.
2. Understand how the affected workspace connects to the shared application shell.
3. Check how the affected workspace stores and restores its data.
4. Check its dependencies and build configuration.
5. Preserve existing functionality unless the requested change requires otherwise.

When making changes:

- Keep Word, Spreadsheet and Database integrated into one Nthuse application.
- Preserve the existing Svelte application shell.
- Preserve the React island integration used by Spreadsheet.
- Keep FortuneExcel as an internal npm workspace.
- Preserve local-first storage behaviour.
- Preserve the existing PWA and offline architecture.
- Keep optional AI functionality separate from the core workspace experience.
- Preserve existing third-party licences and attribution.
- Do not introduce unnecessary standalone workspace applications.

After architectural changes:

- Run the relevant checks.
- Run the production build when appropriate.
- Verify that the affected workspace still loads through its intended route.
- Check that existing data can still be saved and restored.
- Update this document when the architecture actually changes.

Never claim a test passed unless it was run and passed.

## 13. Related Documentation

| File | Purpose |
|---|---|
| `README.md` | Public project overview and workspace capabilities |
| `.kiro/steering/project.md` | Product direction and target users |
| `.kiro/steering/coding-standards.md` | Coding rules and conventions |
| `.kiro/steering/import-export.md` | Import and export behaviour |
| `.kiro/steering/ai-assistant.md` | AI assistant rules |
| `docs/architecture/embed.md` | Embed-mode integration |
| `LICENSE` | Project licensing |
| `NOTICE.md` | Required notices and attribution |
| `THIRD-PARTY-NOTICES.md` | Third-party licences |
