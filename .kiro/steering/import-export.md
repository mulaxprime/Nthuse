---
inclusion: fileMatch
fileMatchPattern: 'src/lib/{import,export}/**'
---

# Import / Export Guidance

## Core rule: fix the general case

When a document imports or exports incorrectly, fix the **general rule** it exposes so any document is handled correctly. Never patch a single document's shape at the risk of others. After fixing, check:

- The same rule in the **other format** (ODT ↔ DOCX)
- The **other direction** (import ↔ export)
- The per-section or per-page variant

## Defaults — suppress, never inject

Importers must **suppress default values**; writing a default as direct formatting will cause it to persist across round-trips and fight the paragraph style. Follow LibreOffice defaults (see `coding-standards.md`).

## Sentinels

Export uses sentinel values to mark special constructs. See `src/lib/export/CLAUDE.md` and `docs/architecture/export.md` for the full list.

## Round-trip testing

After any import or export change, run:

```bash
npm test            # unit round-trip suite
npm run test:lo     # LibreOffice round-trip (needs soffice)
```

If the change touches page-count or layout, also run:

```bash
npm run test:layout
```

## Architecture docs

- Export: `src/lib/export/CLAUDE.md`, `docs/architecture/export.md`
- Import: `src/lib/import/CLAUDE.md`, `docs/architecture/import.md`
- Styles: `src/lib/styles/CLAUDE.md`, `docs/architecture/styles.md`
- Tables: `docs/architecture/tables.md`
- Frames (images, text boxes): `docs/architecture/frames.md`
- Formulas: `docs/architecture/formulas.md`
- Footnotes/endnotes: `docs/architecture/notes.md`
- Encryption: `docs/architecture/encryption.md`
