
# Nthuse

**Practical computing practice, beyond the computer laboratory.**

<p align="center">
  <img src="public/nthuse-icon.svg" width="88" alt="Nthuse icon">
</p>

<p align="center">
  <a href="https://nthuse.vercel.app/">Live Application</a> ·
  <a href="https://github.com/mulaxprime/Nthuse">Source Code</a> ·
  <a href="https://github.com/mulaxprime">Developer Profile</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/status-beta-orange" alt="Beta">
  <img src="https://img.shields.io/badge/license-AGPL--3.0-blue" alt="AGPL 3.0 License">
  <img src="https://img.shields.io/badge/platform-Web%20%7C%20Mobile-lightgrey" alt="Web and Mobile">
</p>

---

## What is Nthuse?

Nthuse is a mobile-first, offline-capable educational and productivity platform developed in Botswana.

It is designed to help BGCSE Computer Studies students develop practical computing skills, particularly when access to personal computers or school computer laboratories is limited.

Nthuse brings three practical computing workspaces together in one application:

- **Nthuse Word** — create, edit, format and review documents.
- **Nthuse Spreadsheet** — organise data, use formulas, create charts and manage workbooks.
- **Nthuse Database** — design relational databases, manage records, build queries, forms and reports.

It also provides unified Backup & Restore, optional AI assistance in Word and a Progressive Web App experience for supported mobile and desktop browsers.

**Live application:** https://nthuse.vercel.app/

## Why I built Nthuse

Computer Studies should not be limited to watching a teacher demonstrate a task. Students need opportunities to practise, make mistakes, correct them and repeat activities until they understand them.

However, not every student has equal access to a computer.

Some students depend entirely on school laboratories. Others share available computers or wait for their turn to practise. Some understand a lesson but cannot repeat the practical activity at home.

This creates a practice gap.

I built Nthuse to help reduce that gap by making practical computing workspaces accessible through phones and computers.

Nthuse does not claim that a phone replaces a full computer laboratory. Some practical activities are better performed on desktop computers. Instead, it gives students another way to continue learning and practising when a laptop is unavailable.

**Students should not be left behind because they have less access to technology.**

## Who Nthuse is for

- **Students without personal computers:** Practise using a supported phone or another available device.
- **Students with limited or shared computer access:** Continue learning between school computer sessions.
- **BGCSE Computer Studies students:** Develop practical skills relevant to coursework and examination preparation.
- **Teachers and educators:** Explore practical computing activities and support students' learning.
- **Developers:** Explore the project, report issues and contribute improvements.

## The three workspaces

### 1. Nthuse Word

A document-editing workspace built on TipTap and ProseMirror.

Students can practise:

- Creating, editing and formatting documents.
- Selecting words, paragraphs and larger text sections.
- Applying character and paragraph formatting.
- Working with headings, styles, lists and tables.
- Inserting page breaks and working with multi-page documents.
- Importing and exporting DOCX and ODT/ODF documents.
- Exporting documents as PDF.
- Using comments and tracked changes.
- Working with document properties, headers and footers.

Word also includes an optional AI assistant. When configured and enabled, AI-generated document edits can be applied as tracked changes so users can review proposed changes.

### 2. Nthuse Spreadsheet

A spreadsheet workspace built with FortuneSheet and FortuneExcel.

Students can practise:

- Creating workbooks with multiple worksheets.
- Entering, organising and formatting data.
- Using formulas and cell references.
- Working with SUM, AVERAGE, MIN, MAX, COUNTIF and other spreadsheet functions.
- Copying formulas and using relative and absolute references.
- Formatting numbers, percentages and Botswana pula currency.
- Sorting and filtering data.
- Creating charts.
- Importing XLSX and CSV files.
- Exporting workbooks as XLSX and CSV files.

**Mobile improvements include:**

- Selecting cell ranges by dragging a finger across cells.
- Applying borders to a selected range without changing cell values.
- Using the fill handle separately to copy values and autofill formulas.
- Keeping the long-press context menu open after the gesture.
- Dismissing the context menu by tapping outside it.
- Preserving normal horizontal and vertical spreadsheet scrolling.
- Compact automatic-saving indicators for smaller screens.
- Improved selection-summary number formatting.

These interactions have automated browser and unit-test coverage. The range-selection, border, fill-handle, scrolling and context-menu behaviour has also been tested on a physical Android phone.

### 3. Nthuse Database

A relational database workspace powered by SQLite WebAssembly and IndexedDB.

Students can practise:

- Creating and designing tables.
- Defining fields, primary keys and foreign keys.
- Managing database records.
- Creating relationships between tables.
- Building queries using a visual query builder.
- Writing and running supported read-only SQL statements, including SELECT, WITH and EXPLAIN.
- Designing forms.
- Creating reports.
- Exporting reports as PDF.
- Importing and exporting SQLite database files.

All three workspaces are integrated into one Nthuse application rather than being separate products.

## Supporting BGCSE Computer Studies

Nthuse is designed to support practical computing skills relevant to Botswana BGCSE Computer Studies.

| Workspace | Practical learning areas |
|---|---|
| Nthuse Word | Word processing, formatting, document layout and review |
| Nthuse Spreadsheet | Worksheets, formulas, calculations, charts and data organisation |
| Nthuse Database | Tables, fields, records, keys, relationships and queries |

These skills support practical preparation and the wider computing abilities students develop through coursework and projects.

Nthuse is an independent educational tool. It is not an official Botswana Examinations Council product, Ministry of Education platform or school-approved system. It does not replace teachers, official syllabuses or access to a full computer laboratory.

## Unified Backup & Restore

Nthuse includes a unified Backup & Restore feature for its three workspaces.

Users can create one downloadable ZIP archive containing supported information from:

- Word documents, document metadata, referenced images and embedded fonts.
- Spreadsheet workbooks.
- Database projects, including SQLite data and supported project metadata.
- Saved per-document Word AI conversation history.

Restoration is designed to add restored copies without intentionally replacing existing projects. Restored projects receive new identifiers to avoid overwriting the original projects.

### Backup validation and corruption checks

Before restoring a backup, Nthuse checks whether the uploaded archive can be read as a ZIP file and whether its manifest uses a supported backup format and version.

The application rejects tested invalid archives, including:

- Corrupted or unreadable ZIP archives.
- Backup archives with unsupported format versions.

When these checks fail, Nthuse displays an error instead of proceeding with restoration. Automated tests also verify that invalid backup files do not modify existing workspace data.

**Scope limitation:** These checks apply to Nthuse unified backup ZIP archives. They are not a universal corruption scanner for every individually imported DOCX, XLSX, CSV or SQLite file. They also do not guarantee that every possible form of internal data corruption will be detected.

### Important backup limitations

- Backup ZIP files are **not encrypted**.
- AI API keys and endpoint configuration are excluded.
- Browser file handles are excluded.
- Word recovery snapshots and broken-load recovery copies are excluded.
- A backup does not guarantee recovery from every form of device or storage failure.
- Available browser storage may limit restoration.

Keep backup files somewhere separate from the device containing the original work.

Do not share backup archives publicly. They may contain private documents, student information and saved AI conversations.

## Optional AI assistant

Nthuse Word includes optional AI assistance.

Users must configure an AI endpoint and model before using the assistant.

Available provider presets include:

- OpenAI
- Anthropic
- Mistral
- OpenRouter
- Google Gemini
- Ollama
- LM Studio
- Custom endpoints

AI requests go directly from the browser to the endpoint selected by the user. Nthuse does not operate an AI relay server.

When an AI request is made, relevant prompts, conversation history and document context may be transmitted to the configured provider. This can include document text, selections, formatting information, comments and tracked changes.

**Important security information:**

- AI is optional; the three core workspaces do not require an AI provider.
- AI API keys and endpoint settings are stored unencrypted in browser localStorage.
- AI providers may process submitted information under their own terms and privacy practices.
- Provider retention, training and deletion arrangements vary and are not verified for every preset or custom endpoint.
- Do not submit passwords, confidential records or sensitive student information to an AI service.

Review the Nthuse AI & Data Notice and the provider's own documentation before using AI with personal information.

## Mobile access and offline use

Nthuse is a Progressive Web App (PWA). On supported browsers, it can be installed on a device and opened from the home screen.

The service worker caches the application shell and main workspace assets. Some additional resources are cached only when first requested.

**Recommended preparation for offline use:**

After installing Nthuse or receiving an update, connect to the internet and load the latest version. Open Nthuse Word, Nthuse Spreadsheet and Nthuse Database at least once while online. This gives each workspace an opportunity to load the additional resources it needs and allows those resources to be cached before you go offline.

This is a preparation step, not a guarantee that every feature will work offline on every device or browser. A workspace or resource that has not been loaded and cached may be unavailable without an internet connection.

**Offline limitations:**
- The first visit requires an internet connection.
- Offline availability depends on previously cached resources.
- Optional AI requests require an internet connection.
- Clearing browser data or losing browser storage can remove saved work.
- Browser storage and file-picker support vary by device.

## Data storage and privacy

Nthuse does not require a student account. Workspace projects are stored locally in the browser using storage such as localStorage and IndexedDB. It does not currently provide cloud document synchronisation.

- Work is not automatically shared between devices or browser profiles.
- Clearing site data can remove locally stored work.
- Use Backup & Restore and keep a separate copy of important files.
- Backup ZIP files are not encrypted.

Optional AI requests send relevant content directly to the provider configured by the user. AI keys and endpoint settings are stored unencrypted in browser localStorage.

Nthuse does not currently verify user age or parental authorisation. Schools, teachers and guardians should review the Privacy Notice and AI & Data Notice before students use the platform.

## Technology

| Area | Technology |
|---|---|
| Application | Svelte 5, TypeScript, Vite |
| Word processing | TipTap and ProseMirror |
| Spreadsheet | FortuneSheet and FortuneExcel |
| Database | SQLite WebAssembly and IndexedDB |
| Offline support | PWA manifest and service worker |
| Hosting | Vercel |

## Run locally

Requirements: Node.js and npm.

```bash
git clone https://github.com/mulaxprime/Nthuse.git
cd Nthuse
npm install
npm run dev
```

To build and preview:

```bash
npm run build
npm run preview
```

## Testing

The repository includes several test suites:

```bash
npm run check
npm test
npm run test:workspaces
npm run build
```

- `npm run check` runs Svelte and TypeScript checks.
- `npm test` runs unit tests.
- `npm run test:workspaces` runs integrated workspace tests.
- `npm run build` creates the production bundle.

Available tests do not guarantee compatibility with every device or browser. Test important workflows on the devices you intend to support.

## Project origin and acknowledgements

Nthuse Word uses **EdenText**, an open-source browser-based word processor created by Steffen Becker, as its starting foundation. Nthuse adapts and extends that work and integrates it with Nthuse Spreadsheet and Nthuse Database.

Original project: https://github.com/stffnb/edentext

Nthuse Spreadsheet also integrates and adapts **FortuneExcel**, an open-source project by Corbe30 used for XLSX and CSV file handling.

Original project: https://github.com/Corbe30/FortuneExcel

FortuneExcel is distributed under the MIT License. Its source and licence information are retained in `packages/fortune-excel/`.

Third-party libraries, fonts and data retain their respective licences. See `NOTICE.md`, `THIRD-PARTY-NOTICES.md` and `public/font-licenses/`.

## Contributing

Bug reports and reproducible issues are welcome through [GitHub Issues](https://github.com/mulaxprime/Nthuse/issues).

Review the licence and notice files before redistributing or modifying the project. Preserve all applicable copyright and attribution requirements.

## Licence

The repository's primary licence is **GNU Affero General Public License v3.0 only (AGPL-3.0-only)**.

Read [LICENSE](./LICENSE), [NOTICE.md](./NOTICE.md) and [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md) for the applicable terms.

---

**Nthuse — practical computing practice, beyond the computer laboratory.**
