# Coding Standards

## General rules

- Read the existing code and the nearest `CLAUDE.md` before changing any file.
- Follow the established architecture, naming and surrounding code style.
- Prefer the **smallest correct change**; do not rewrite unrelated code or add dependencies without need.
- Fix root causes, not symptoms. When a document renders, imports or exports incorrectly, fix the general rule so any document is handled correctly — never patch a single document's shape at the risk of others. Then look for related bugs: the same rule in the other format, the other direction (import/export) or the per-section/per-page variant.
- Preserve persisted or externally consumed behaviour; add compatibility code only for a concrete need.
- Run the test legs that the final change can affect before finishing.
- Do not push unless the user requests it.

## Naming

- Svelte components: `PascalCase.svelte`
- TypeScript modules: `camelCase.ts`
- TipTap extensions: feature name, e.g. `image.ts`

## Comments

- Never exceed three lines per comment.
- Never describe or compare to an older implementation.
- Explain only current behaviour and **why**, not what the code obviously does.
- Never use "Word" as a placeholder word-processor name; name products only for format or product-specific quirks.

## Commit messages

Subject line + at most ~8 lines total. Body: short, precise bullet points describing the change. Probes, measurements and rationale belong in architecture docs or the nearest `CLAUDE.md`, not commits. Reference issues as `Refs #N` only — never `Closes`, `Fixes` or `Resolves`.

## Document names in the repository

Never put a real-world document name in the repository or a commit message. Describe the fix and measurement instead.

## Defaults — follow LibreOffice, not this editor's own

Importers suppress default values, so editor-specific defaults become direct formatting. Use LibreOffice defaults:

| Setting | Value |
|---|---|
| Paragraph spacing | 0 (blank lines come from empty paragraphs) |
| Body font | Liberation Serif 12 pt |
| Line spacing | Single |
| Margins | 2 cm |
| Tab/indent step | 1.25 cm |
| Heading font | Arial / Liberation Sans (see `styles/headings.ts` `HEADING_STYLE_OVERRIDES`) |

## Layout constants — keep these in sync

`pageBreaks.ts`, `Editor.svelte` and `editor.css` must stay aligned:

| Constant | Value |
|---|---|
| `PAGE_HEIGHT` | 1123 px |
| `PAGE_GAP` | 20 px |
| CSS vars | `--user-page-*` / `--user-margin-*` |

See `docs/architecture/pagination.md`.

## Testing rules

- Use `playwright-core`, never `puppeteer`, for browser legs.
- Run each relevant test leg once after its input is final.
- Unit tests (Vitest): test behaviour through public entry points (round trip, export/import result, command outcome). Do not test internal helpers, call order or exact XML/DOM strings.
- Assert invariants a change must keep, so refactors do not break tests.
- Extend an existing test or add a table-driven case before adding a new file.
- Never add a unit test that only pins a single bug's document shape.
- CI runs `check` + `test` on every PR, plus the LibreOffice round-trip and headless smoke test.

## Architecture references

| Topic | File |
|---|---|
| Components, data flow, zoom, header/footer | `src/lib/components/CLAUDE.md`, `docs/architecture/components.md` |
| Extensions, shortcuts, context menu, tracked changes | `src/lib/editor/CLAUDE.md`, `docs/architecture/review.md` |
| ODF/DOCX export and sentinels | `src/lib/export/CLAUDE.md`, `docs/architecture/export.md` |
| ODF/DOCX import and images | `src/lib/import/CLAUDE.md`, `docs/architecture/import.md` |
| Styles | `src/lib/styles/CLAUDE.md`, `docs/architecture/styles.md` |
| localStorage, margins, themes | `src/lib/storage/CLAUDE.md` |
| UI languages | `src/lib/i18n/CLAUDE.md` |
| AI assistant | `docs/architecture/ai.md` |
| Pagination, columns | `docs/architecture/pagination.md` |
| Images, text boxes, wrap | `docs/architecture/frames.md` |
| Tables | `docs/architecture/tables.md` |
| Formatting | `docs/architecture/formatting.md` |
| Formulas | `docs/architecture/formulas.md` |
| Footnotes / endnotes | `docs/architecture/notes.md` |
| Password protection | `docs/architecture/encryption.md` |
| Nthuse workspaces (Spreadsheet, Database) | `docs/architecture/nthuse-workspaces.md` |
| Headless testing | `docs/headless-testing.md` |
