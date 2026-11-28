---
inclusion: auto
name: coding-standards
description: Load when writing, reviewing, testing or refactoring Nthuse code across Svelte, TypeScript, Word, Spreadsheet, Database, PWA, storage, AI and mobile interfaces.
---

# Nthuse Coding Standards

## 1. General Rules

- Read the existing code and the nearest `CLAUDE.md` before changing any file.
- Read the relevant `.kiro/steering` documents before making architectural changes.
- Follow the established architecture, naming conventions and surrounding code style.
- Prefer the smallest correct change. Do not rewrite unrelated code or add dependencies without a clear reason.
- Fix root causes, not symptoms.
- Understand how a feature connects to the rest of Nthuse before changing it.
- Preserve existing behaviour unless the requested change requires otherwise.
- Do not guess file paths, functions, dependencies or application behaviour.
- Inspect existing tests before adding new tests.
- Do not duplicate existing functionality.
- Do not introduce unnecessary backend services or external dependencies into core workspace functionality.
- Run the relevant test legs before finishing.
- Do not push changes unless the user requests it.

When fixing a bug, look for the underlying rule that caused it. For example, if document import fails, fix the general import behaviour rather than adding a special case for one document. Check related formats and the opposite direction of the operation where relevant.

## 2. Product and Architecture Rules

Nthuse is one integrated application for Botswana BGCSE Computer Studies students.

Its three workspaces are:

- Nthuse Word
- Nthuse Spreadsheet
- Nthuse Database

All three must remain part of the same product.

Follow these rules:

- Preserve the shared Nthuse application shell.
- Do not turn a workspace into an unrelated standalone product.
- Keep the interface mobile-first and usable on supported phones and computers.
- Design for unreliable connectivity and preserve the existing offline architecture.
- Keep core workspace functionality independent of optional AI services.
- Keep workspace data local unless a future product decision explicitly introduces synchronisation.
- Do not assume that phone and desktop interfaces have identical capabilities.
- Do not claim a feature works on every device without testing it.
- Preserve existing user documents, spreadsheets and databases when modifying storage.

The product purpose and boundaries are documented in:

- `README.md`
- `.kiro/steering/project.md`
- `.kiro/steering/architecture.md`

## 3. Svelte and Application Shell

Nthuse uses Svelte 5 with TypeScript and Vite.

The shared application shell is:

`src/lib/components/Nthuse.svelte`

Follow these rules:

- Use the established Svelte 5 patterns and conventions in the surrounding code.
- Do not convert components between legacy and runes syntax without understanding the existing implementation.
- Keep shared application state in the correct application-level location.
- Keep workspace-specific state inside the relevant workspace where possible.
- Avoid duplicating navigation or application-level state.
- Preserve existing lazy-loading behaviour for workspaces.
- Keep route handling consistent with the application's hash-based navigation.
- Do not introduce unnecessary global state.
- Clean up event listeners, subscriptions and other resources when components are destroyed.
- Keep TypeScript types accurate instead of hiding errors with `any` or broad type assertions.

The intended routes are:

| Route | Workspace |
|---|---|
| `/` | Workspace chooser |
| `/#/word` | Nthuse Word |
| `/#/spreadsheet` | Nthuse Spreadsheet |
| `/#/database` | Nthuse Database |

Do not change the routing model without checking all workspace entry points, PWA file handling and embedded Word mode.

## 4. React and Spreadsheet Integration

Nthuse Spreadsheet runs as a React island inside the Svelte application.

Its main implementation is:

`src/lib/spreadsheet/WorkbookWorkspace.tsx`

The spreadsheet uses:

- FortuneSheet
- FortuneExcel
- The internal npm workspace at `packages/fortune-excel`

Follow these rules:

- Preserve the existing Svelte-to-React integration.
- Keep FortuneExcel as an internal workspace.
- Do not introduce a separate spreadsheet application.
- Preserve the relationship between FortuneSheet's live data matrix and persisted workbook data.
- Do not change workbook persistence without checking save and reload behaviour.
- Keep spreadsheet state predictable when switching worksheets or reopening workbooks.
- Avoid unnecessary conversions that can lose cell formatting, formulas or workbook information.
- Preserve existing import and export behaviour.

### Spreadsheet persistence

The existing storage key is:

`nthuse-spreadsheet-workbooks-v1`

Changes to spreadsheet storage must preserve existing workbooks.

When changing persistence:

1. Inspect the current save and restore implementation.
2. Check how live matrix data is converted into sparse `celldata` records.
3. Test saving and reopening a workbook.
4. Check multiple worksheets.
5. Check formulas and cell values.
6. Preserve compatibility with existing saved workbooks.

### Spreadsheet file handling

Supported operations include:

- CSV import.
- XLSX import.
- XLSX export.

Do not silently drop workbook data when importing or exporting files.

Where file handling changes, test representative files and report any remaining limitations.

## 5. Database and SQLite Standards

Nthuse Database uses SQLite through `sql.js` compiled to WebAssembly.

The database model is located in:

`src/lib/database/model.ts`

Database files are persisted using IndexedDB.

Follow these rules:

- Preserve the local SQLite architecture.
- Do not replace the database engine with an external database server without an explicit product decision.
- Preserve existing databases when changing the persistence layer.
- Keep database records, tables, keys and relationships consistent.
- Validate database operations before saving changes.
- Use parameterised SQL when passing user-provided values into generated queries.
- Do not build SQL statements by directly inserting untrusted user values into query strings.
- Preserve the distinction between editable database operations and the read-only SQL learning area.
- Handle database errors clearly instead of silently ignoring them.
- Preserve database import and export behaviour.

### Database persistence

The existing IndexedDB database is:

`nthuse-database-local-v1`

The object store is:

`databases`

When changing database storage:

1. Inspect the existing persistence code.
2. Check how SQLite databases are exported and restored.
3. Verify that edits are persisted.
4. Test reopening an existing database.
5. Check that multiple databases remain separate.
6. Avoid destructive migrations or silent data loss.

Do not claim that a database operation is safe or complete without testing it.

## 6. Word Editor Standards

Nthuse Word is built on TipTap 3 and ProseMirror.

Preserve the existing editor architecture and extension registry.

### General Word rules

- Read the relevant editor and extension files before changing them.
- Preserve existing editor commands and extension behaviour.
- Preserve document structure when importing and exporting.
- Avoid document-specific patches that break other documents.
- Maintain compatibility with supported document formats.
- Preserve review tools and tracked-change behaviour.
- Do not remove editor extensions without checking their dependencies.

### Naming

- Svelte components: `PascalCase.svelte`
- TypeScript modules: `camelCase.ts`
- TipTap extensions: feature names, for example `image.ts`

### Comments

- Never exceed three lines per comment.
- Never describe or compare to an older implementation.
- Explain current behaviour and why it exists.
- Avoid comments that simply repeat what the code already says.
- Never use "Word" as a placeholder word-processor name; name products only for format-specific or product-specific behaviour.

### LibreOffice-compatible defaults

Importers suppress default values, so editor-specific defaults can become direct formatting.

Use LibreOffice defaults:

| Setting | Value |
|---|---|
| Paragraph spacing | 0 (blank lines come from empty paragraphs) |
| Body font | Liberation Serif 12 pt |
| Line spacing | Single |
| Margins | 2 cm |
| Tab/indent step | 1.25 cm |
| Heading font | Arial / Liberation Sans (see `styles/headings.ts` `HEADING_STYLE_OVERRIDES`) |

### Layout constants

These files must stay aligned:

- `pageBreaks.ts`
- `Editor.svelte`
- `editor.css`

| Constant | Value |
|---|---|
| `PAGE_HEIGHT` | 1123 px |
| `PAGE_GAP` | 20 px |
| CSS variables | `--user-page-*` / `--user-margin-*` |

See:

`docs/architecture/pagination.md`

## 7. PWA, Offline and Mobile Standards

Nthuse is a Progressive Web App.

The service worker caches application resources for supported offline use.

Follow these rules:

- Preserve the service-worker registration and update behaviour.
- Preserve precaching of the application shell and required workspace assets.
- Check that lazy-loaded workspace chunks remain available after production builds.
- Do not break offline access when changing routes or build configuration.
- Avoid making core workspace functions depend on a live API.
- Clearly handle features that genuinely require an internet connection.
- Do not assume that a successful online test proves offline behaviour.
- Do not assume that desktop testing proves mobile compatibility.

### Mobile interface

- Design for small screens and limited display space.
- Use touch-friendly controls.
- Avoid hover-only interactions.
- Keep important actions reachable on mobile.
- Prevent horizontal overflow where it is not intentional.
- Keep text readable at normal phone zoom.
- Preserve keyboard accessibility.
- Test scrolling, menus, dialogs and file controls on narrow screens.
- Avoid making desktop-only assumptions in shared components.

### Offline testing

When changing offline behaviour, test:

1. Opening the application while online.
2. Allowing required resources to cache.
3. Reloading the application.
4. Disconnecting the network.
5. Reopening the application.
6. Using the affected workspace.
7. Confirming that saved work remains available.

Report which device and browser were tested.

A successful offline test on one phone does not prove universal compatibility.

## 8. Local Storage and Data Integrity

Nthuse stores workspace data locally in the browser.

Follow these rules:

- Never clear or overwrite existing user data without an explicit reason.
- Avoid changing storage keys without a migration or compatibility plan.
- Preserve existing data structures when possible.
- Handle corrupted or unavailable browser storage gracefully.
- Warn users before destructive operations.
- Do not imply that data automatically synchronises between devices.
- Preserve export and backup options where supported.
- Do not store secrets or API keys in application source code.

When storage code changes, verify both saving and restoring data.

## 9. Optional AI Assistant Standards

The AI assistant is optional and is part of Nthuse Word.

Its implementation is located in:

`src/lib/ai/`

Follow these rules:

- Keep AI features optional.
- Do not make Word, Spreadsheet or Database core functionality depend on an AI API key.
- Preserve provider configuration.
- Preserve streaming and error-handling behaviour.
- Do not hardcode private API keys or credentials.
- Do not send document content to an AI provider without the user's configured AI functionality being used.
- Clearly explain when prompts or document content may be sent to an external provider.
- Do not claim that AI processing happens entirely on the device.
- Preserve the user's ability to switch the assistant off.
- Preserve tracked-change review for AI-generated document edits.

Avoid logging private document content, prompts or credentials to the console.

Test AI behaviour using safe sample content and a configured provider.

## 10. Accessibility and User Experience

Nthuse is intended for secondary-school students using different devices and levels of computer access.

Follow these rules:

- Use clear and consistent labels.
- Make important controls understandable without technical knowledge.
- Provide visible keyboard focus.
- Use semantic HTML where appropriate.
- Ensure controls can be operated with a keyboard.
- Provide useful error messages.
- Do not rely only on colour to communicate important information.
- Keep interaction patterns consistent between workspaces where practical.
- Avoid unnecessary interface complexity.
- Do not hide important actions behind hover-only controls.

A feature is not complete just because it works with a mouse on a desktop.

## 11. Security and Privacy

- Treat imported files and user-provided content as untrusted input.
- Validate data before using it in database queries or other sensitive operations.
- Avoid unsafe HTML insertion.
- Do not expose credentials in source code, logs or error messages.
- Do not send user documents to external services unexpectedly.
- Explain external data sharing for optional AI features.
- Preserve local-first behaviour.
- Do not add analytics or tracking that collect personal document content without an explicit product decision.

When a change affects privacy or security, review the relevant data flow before implementation.

## 12. Testing Standards

Use Playwright Core, never Puppeteer, for browser test legs.

Use the existing test infrastructure and scripts.

### Unit tests

Use Vitest.

Test observable behaviour through public entry points, such as:

- Save and reload.
- Import and export results.
- User-visible command outcomes.
- Database operations.
- Workbook persistence.
- Error handling.

Avoid tests that depend unnecessarily on internal helper functions, implementation order or exact XML/DOM strings.

### General test rules

- Assert important behaviour and invariants.
- Extend an existing test before adding a new test file.
- Prefer table-driven tests for related cases.
- Do not add tests that only pin one document's unusual shape.
- Run each relevant test leg once after its input is final.
- Do not claim a test passed unless it was actually run and passed.

### Existing test expectations

CI runs:

- Check and unit tests on every pull request.
- LibreOffice round-trip tests.
- Headless smoke tests.

Use the relevant test scripts from `package.json`.

Run the available workspace test:

```bash
npm run test:workspaces

## 13. Import and Export Standards

- Preserve supported file formats.
- Do not silently discard information.
- Handle malformed or unsupported files with clear errors.
- Keep import and export behaviour consistent where possible.
- Preserve existing document and workbook data.
- Test both successful and failure paths.
- Check round-trip behaviour when applicable.
- Do not claim full compatibility with a format based on one test file.

See:

`.kiro/steering/import-export.md`

## 14. Commit Messages

Use a clear subject line and a short body.

- The subject line should describe the change.
- Keep the full message to approximately eight lines or fewer.
- Use short, precise bullet points for the body.
- Put probes, measurements and detailed rationale in architecture documentation or the nearest `CLAUDE.md`, not commit messages.
- Reference issues as `Refs #N` only.
- Never use `Closes`, `Fixes` or `Resolves` in issue references.

## 15. Document Names in the Repository

- Never put a real-world document name in the repository or a commit message.
- Describe the fix and measurement instead.
- Do not use private student documents, personal records or identifying information as test fixtures.
- Use safe sample files for tests and demonstrations.

## 16. Architecture References

| Topic | File |
|---|---|
| Overall application architecture | `.kiro/steering/architecture.md` |
| Product purpose and boundaries | `.kiro/steering/project.md` |
| Components, data flow, zoom, header/footer | `src/lib/components/CLAUDE.md`, `docs/architecture/components.md` |
| Extensions, shortcuts, context menu, tracked changes | `src/lib/editor/CLAUDE.md`, `docs/architecture/review.md` |
| ODF/DOCX export and sentinels | `src/lib/export/CLAUDE.md`, `docs/architecture/export.md` |
| ODF/DOCX import and images | `src/lib/import/CLAUDE.md`, `docs/architecture/import.md` |
| Styles | `src/lib/styles/CLAUDE.md`, `docs/architecture/styles.md` |
| Local storage, margins, themes | `src/lib/storage/CLAUDE.md` |
| UI languages | `src/lib/i18n/CLAUDE.md` |
| AI assistant | `docs/architecture/ai.md`, `.kiro/steering/ai-assistant.md` |
| Pagination and columns | `docs/architecture/pagination.md` |
| Images, text boxes and wrapping | `docs/architecture/frames.md` |
| Tables | `docs/architecture/tables.md` |
| Formatting | `docs/architecture/formatting.md` |
| Formulas | `docs/architecture/formulas.md` |
| Footnotes and endnotes | `docs/architecture/notes.md` |
| Password protection | `docs/architecture/encryption.md` |
| Nthuse workspaces | `docs/architecture/nthuse-workspaces.md` |
| Import and export | `.kiro/steering/import-export.md` |
| Headless testing | `docs/headless-testing.md` |

Before changing a subsystem, read its nearest architecture notes and follow the established implementation.
