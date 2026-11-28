---
inclusion: fileMatch
fileMatchPattern:
  - "src/lib/import/**/*"
  - "src/lib/export/**/*"
  - "src/lib/spreadsheet/**/*"
  - "src/lib/database/**/*"
  - "packages/fortune-excel/**/*"
---

# Nthuse Import and Export Standards

## 1. Core Principles

Import and export functionality must preserve user data accurately.

Follow these rules:

- Fix general problems rather than adding patches for individual files.
- Never silently discard user data.
- Preserve document structure, workbook information and database records.
- Handle unsupported and malformed files with clear errors.
- Do not assume two file formats support identical features.
- Do not claim complete format compatibility based on one successful test.
- Preserve existing behaviour unless a change is required.
- Keep file processing within the existing Nthuse architecture.
- Do not introduce unnecessary external services for local file operations.

Before changing import or export code, inspect the existing implementation, relevant tests and documentation.

## 2. General Import Rules

Treat imported files as untrusted input.

Before processing a file:

- Validate the file type and structure.
- Handle malformed or incomplete files safely.
- Check for missing or invalid required data.
- Handle unsupported features without silently corrupting the result.
- Provide useful error messages when import fails.
- Avoid blocking the interface during large file operations.
- Do not send imported user content to external services unexpectedly.

Do not rely only on the file extension to determine whether a file is valid.

Where a file contains information the application cannot represent, handle that limitation clearly rather than pretending that the information was preserved.

## 3. General Export Rules

Exported files should preserve the information supported by the target format.

Follow these rules:

- Preserve supported content and structure.
- Preserve values and relevant formatting.
- Generate valid files for the selected format.
- Do not silently omit supported information.
- Handle export errors clearly.
- Avoid incomplete or corrupted downloads.
- Do not overwrite an existing user file unexpectedly.
- Keep exported filenames meaningful.
- Test the resulting file, not just the export function's return value.

Where possible, test the exported file by importing it again or opening it in a compatible application.

## 4. Nthuse Word — Document Import and Export

Nthuse Word uses TipTap 3 and ProseMirror.

The main document import and export code is located in:

- `src/lib/import/`
- `src/lib/export/`

Related files and documentation:

- `src/lib/import/CLAUDE.md`
- `src/lib/export/CLAUDE.md`
- `docs/architecture/import.md`
- `docs/architecture/export.md`

### Supported document operations

Nthuse Word supports:

- ODT/ODF import and export.
- DOCX import and export.
- PDF output.

### Document preservation

When importing or exporting documents, preserve supported:

- Paragraphs and text.
- Character and paragraph formatting.
- Tables and lists.
- Images and other supported objects.
- Page layout and margins.
- Styles and document structure.
- Review-related information where supported.

Do not assume every feature in an external document format is supported by TipTap.

Check the existing implementation before changing document conversion behaviour.

### Fix the general case

When a document imports or exports incorrectly:

1. Identify the general rule causing the problem.
2. Locate the relevant import or export implementation.
3. Inspect existing tests and architecture notes.
4. Fix the underlying behaviour.
5. Check whether the same problem affects another supported format.
6. Check the opposite direction of conversion.
7. Check whether the change affects other pages, sections or document structures.

Never create a special case for one real-world document when a general correction is possible.

### Defaults — suppress, never inject

Importers must suppress default values.

Writing a default as direct formatting can cause it to persist across round-trips and interfere with paragraph styles.

Follow the LibreOffice-compatible defaults documented in:

`.kiro/steering/coding-standards.md`

### Sentinels

Export uses sentinel values to represent special document constructs.

Preserve existing sentinel behaviour.

Before changing sentinel handling, read:

- `src/lib/export/CLAUDE.md`
- `docs/architecture/export.md`

Do not remove or change sentinel values without understanding their effect on round-trip conversion.

## 5. Nthuse Spreadsheet — Workbook Import and Export

Nthuse Spreadsheet uses:

- FortuneSheet.
- FortuneExcel.
- The internal workspace at `packages/fortune-excel`.

The main spreadsheet integration is:

`src/lib/spreadsheet/WorkbookWorkspace.tsx`

### Supported spreadsheet operations

- CSV import.
- XLSX import.
- XLSX export.

The workspace supports multiple worksheets, cells, data entry and formulas.

### Spreadsheet preservation

When importing or exporting workbooks, preserve supported:

- Cell values.
- Formulas.
- Worksheet names.
- Multiple worksheets.
- Cell formatting.
- Workbook structure.
- Other spreadsheet information supported by the current implementation.

Do not assume that CSV and XLSX provide the same capabilities.

CSV is a simpler data format and does not carry all the workbook features available in XLSX.

When information cannot be represented in a target format, do not claim that it was preserved.

### Spreadsheet data integrity

FortuneSheet edits a live spreadsheet data matrix.

The application persists workbook data using sparse `celldata` records.

This relationship is important.

When changing spreadsheet import, export or persistence:

1. Inspect the existing FortuneSheet and FortuneExcel implementation.
2. Understand the live matrix representation.
3. Understand how matrix data is converted into persisted `celldata`.
4. Check how imported files become workbook data.
5. Check how exported files are generated.
6. Verify that formulas and cell values survive saving and reopening.
7. Check multiple worksheets.
8. Check that existing saved workbooks remain compatible.

Do not change the data conversion process without checking save and reload behaviour.

### Internal FortuneExcel workspace

FortuneExcel is maintained inside:

`packages/fortune-excel`

Do not turn it into a separate Nthuse application.

Preserve the internal npm workspace configuration and the main application build process.

When changing FortuneExcel, check that the main Nthuse application still compiles and loads the Spreadsheet workspace.

## 6. Nthuse Database — Database File Import and Export

Nthuse Database uses SQLite through `sql.js` compiled to WebAssembly.

Its database model is located in:

`src/lib/database/model.ts`

Database files are persisted through IndexedDB.

The relevant storage database is:

`nthuse-database-local-v1`

### Supported database operations

The workspace supports SQLite database file import and export.

### Database preservation

When importing or exporting SQLite databases, preserve supported:

- Database tables.
- Records and field values.
- Primary keys.
- Foreign keys.
- Relationships.
- Table structures.
- Other supported SQLite information.

Do not silently discard database records or structures during import or export.

### Database integrity

When changing database import or export:

1. Inspect the current database implementation.
2. Check how SQLite files are loaded into `sql.js`.
3. Check how active databases are exported.
4. Check how database files are saved to IndexedDB.
5. Verify that imported tables and records are accessible.
6. Verify that edits persist after reopening.
7. Check that multiple databases remain separate.
8. Handle invalid database files without damaging existing data.

Do not replace the local SQLite architecture with a remote database service for file handling.

### SQL and imported data

Imported database content must be treated as untrusted.

- Use parameterised SQL for user-provided values.
- Do not directly insert untrusted values into SQL query strings.
- Validate database operations.
- Preserve the distinction between editable database operations and the read-only SQL learning area.
- Report errors clearly.

## 7. Round-Trip Testing

Round-trip testing means importing a file, exporting it again and checking whether the important information survived.

For example:

ODT → Nthuse Word → DOCX

Or:

XLSX → Nthuse Spreadsheet → XLSX

Or:

SQLite file → Nthuse Database → SQLite file

After changing import or export functionality, test the relevant round-trip workflow.

Check:

- Content preservation.
- Data accuracy.
- Formatting where supported.
- Structure preservation.
- Multiple pages, sheets or tables where relevant.
- File validity.
- Save and reload behaviour.

Do not rely only on a successful download or the absence of an error message.

## 8. Testing Requirements

Use the existing test infrastructure.

### Word document tests

After Word import or export changes, run:

```bash
npm test

```

For LibreOffice round-trip testing, run:

```bash
npm run test:lo
```

This test requires LibreOffice (`soffice`).

If a change affects pagination, page count or layout, also run:

```bash
npm run test:layout
```

### Spreadsheet and Database tests

When Spreadsheet or Database file handling changes:

- Inspect the relevant existing tests.
- Run the applicable workspace tests.
- Run `npm run test:workspaces` where relevant.
- Test import, export and saving.
- Test reopening the resulting data.
- Test malformed or unsupported files where applicable.
- Run the production build when the change affects workspace integration.

Do not invent test commands. Check `package.json` for the available scripts before running tests.

### Test reporting

Report:

- The command that was executed.
- Whether it passed or failed.
- Which workflow was tested.
- Any remaining limitation.

Never claim that a test passed unless it was actually run and passed.

## 9. Mobile and Offline File Handling

Nthuse is designed for mobile-first and offline-capable use.

When changing file handling:

- Preserve existing PWA functionality.
- Keep supported local file operations available offline where the implementation allows.
- Avoid introducing unnecessary network dependencies.
- Check file selection and download behaviour on supported mobile browsers.
- Handle device-specific file access limitations.
- Do not assume that desktop import and export tests prove mobile compatibility.

For device-specific testing, report the device and browser used.

Spreadsheet import on Android must be tested separately from desktop import.

Do not claim that every file operation works offline or on every device without verification.

## 10. Storage and User Data Protection

Import and export changes must not damage existing user data.

Follow these rules:

- Do not clear existing documents, workbooks or databases during import.
- Do not overwrite existing data unexpectedly.
- Preserve current storage keys unless a migration is necessary.
- Do not introduce destructive storage changes without a compatibility plan.
- Warn users before destructive operations.
- Keep backup and export behaviour available where supported.
- Handle failed imports without damaging previously saved work.

Important existing storage:

| Workspace | Storage |
|---|---|
| Word | Existing document storage system |
| Spreadsheet | `nthuse-spreadsheet-workbooks-v1` |
| Database | IndexedDB `nthuse-database-local-v1` |

Work does not automatically synchronise between devices.

Do not claim that an exported backup exists unless the file was successfully generated.

## 11. Related Documentation

| Area | Documentation |
|---|---|
| Product purpose and boundaries | `.kiro/steering/project.md` |
| Overall application architecture | `.kiro/steering/architecture.md` |
| Coding standards | `.kiro/steering/coding-standards.md` |
| Word import | `src/lib/import/CLAUDE.md`, `docs/architecture/import.md` |
| Word export | `src/lib/export/CLAUDE.md`, `docs/architecture/export.md` |
| Word styles | `src/lib/styles/CLAUDE.md`, `docs/architecture/styles.md` |
| Spreadsheet and Database | `docs/architecture/nthuse-workspaces.md` |
| Pagination and layout | `docs/architecture/pagination.md` |
| Tables | `docs/architecture/tables.md` |
| Images and text boxes | `docs/architecture/frames.md` |
| Formulas | `docs/architecture/formulas.md` |
| Database encryption | `docs/architecture/encryption.md` |

Before changing a file-handling subsystem, read its nearest source guidance and architecture documentation.

Always preserve the integrity of existing user work.
