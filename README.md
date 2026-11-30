 <div align="center">
  <img src="public/nthuse-icon.svg" width="88" alt="Nthuse icon">

  <h1>Nthuse</h1>

  <p><strong>Practical computing practice, beyond the computer laboratory.</strong></p>

  <p>
    <a href="https://nthuse.vercel.app/">Live Application</a> ·
    <a href="https://github.com/mulaxprime/Nthuse">Source Code</a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/status-beta-orange" alt="Beta">
    <img src="https://img.shields.io/badge/license-AGPL--3.0-blue" alt="License">
    <img src="https://img.shields.io/badge/platform-Web%20%7C%20Mobile-lightgrey" alt="Platform">
  </p>
</div>

---

## What is Nthuse?

Nthuse is a mobile-first, offline-capable educational and productivity platform designed for Botswana BGCSE Computer Studies students.

It brings three practical computing workspaces together in one application:

- **Nthuse Word** — create, edit and format documents; import and export DOCX and ODT files; work with document review tools; and export documents as PDF.
- **Nthuse Spreadsheet** — create multi-sheet workbooks, organise data, use formulas, format tables, create charts, and import or export XLSX and CSV files.
- **Nthuse Database** — design relational databases, organise records, build queries, create forms and reports, and import or export SQLite database files.

Nthuse aims to make practical computing tools more accessible through phones and computers, giving students more opportunities to practise outside the school computer laboratory.

**Live application:** https://nthuse.vercel.app/

## Why I built Nthuse

Computer Studies is not a subject students should only learn by watching a teacher demonstrate a task. Students need time to use software themselves, practise, make mistakes, correct them and repeat activities until they understand them.

However, students do not have equal access to computers.

- Some students do not own a laptop or desktop computer.
- Some depend entirely on school computers.
- Some have to share the available computers.
- Some experience long waiting times before they can access a school laptop.
- Some can attend lessons but cannot repeat practical activities at home.

This creates a practice gap. A student may understand a lesson but have no computer available when they are ready to practise.

I built Nthuse to help fill this gap. Students can use another available device, including a phone, to continue practising while waiting for access to a school computer.

**Students should not be left behind because they have less access to technology.**

Nthuse does not claim that a phone replaces a full computer laboratory. Some practical tasks are better suited to desktop computers. Instead, it gives students another way to keep learning and stay productive when a laptop is unavailable.

## Who Nthuse is for

**Students without personal computers**

Students who do not own laptops or desktop computers can access practical computing workspaces through a supported phone or another available device.

**Students with limited or shared computer access**

Students who depend on school laboratories, share computers or have restricted computer time can continue practising between available computer sessions.

**BGCSE Computer Studies students**

Students preparing for practical assessments and developing the computing skills needed for coursework and projects can use Nthuse as an additional practice environment.

## What students can practise

### 1. Nthuse Word

A document-editing workspace built on TipTap and ProseMirror.

Students can practise:

- Creating, editing and formatting documents.
- Selecting individual words, paragraphs, multiple paragraphs and whole-document text on supported mobile browsers.
- Applying formatting, including bold, to selected text.
- Working with paragraph, character, table and list styles.
- Inserting page breaks and working with multi-page documents.
- Importing and exporting ODT/ODF and DOCX documents.
- Exporting documents as PDF.
- Using document review tools, including tracked changes and comments.

The editor also includes optional AI assistance. When enabled and configured, AI edits can be applied as tracked changes so the user can review them.

### 2. Nthuse Spreadsheet

A spreadsheet workspace built with FortuneSheet and FortuneExcel.

Students can practise:

- Creating workbooks with multiple worksheets.
- Entering, organising, formatting and calculating data.
- Using spreadsheet formulas and cell references.
- Working with SUM, AVERAGE, MIN, MAX, COUNTIF and other spreadsheet functions.
- Copying formulas and working with relative and absolute references.
- Formatting numbers, percentages and Botswana pula currency.
- Sorting and filtering data.
- Creating and working with charts.
- Importing XLSX and CSV files.
- Exporting workbooks as XLSX and CSV files.
- Working with automatic local storage and manually saved copies.

**Mobile spreadsheet improvements**

The spreadsheet workspace includes specific improvements for touch devices:

- Touch support for the spreadsheet fill handle, allowing users to drag formulas down using a finger.
- Context-menu handling that prevents the fill-handle gesture from opening the row and column insertion menu.
- Cancellation handling for interrupted touch gestures.
- Compact automatic-saving indicators on smaller screens: Saving, Saved and Save failed.
- English number formatting in the selection summary, preventing the Chinese `万` abbreviation from appearing for large totals.

The fill-handle implementation has focused automated tests, including simulated touch interactions. Further physical-device and browser testing remains important.

### 3. Nthuse Database

A relational database workspace powered by SQLite WebAssembly and IndexedDB.

Students can practise:

- Designing tables and defining keys and relationships.
- Adding, editing and managing records.
- Building queries with a visual query builder.
- Learning and running read-only SQL statements such as `SELECT`, `WITH` and `EXPLAIN`.
- Designing forms and reports.
- Exporting reports as PDF.
- Importing and exporting SQLite database files.

All three workspaces are brought together inside one Nthuse application rather than being presented as separate products.

## Supporting BGCSE Computer Studies

Nthuse is designed to support practical computing skills relevant to Botswana BGCSE Computer Studies.

| Workspace | Practical learning area |
|---|---|
| Nthuse Word | Word processing, document formatting and review |
| Nthuse Spreadsheet | Data entry, worksheets, formulas, calculations, charts and data organisation |
| Nthuse Database | Database design, tables, records, relationships and queries |

These skills are relevant to Paper 1 practical preparation and the wider practical skills students develop through coursework and projects.

Nthuse is an independent learning tool. It is not an official Botswana Examinations Council product and does not replace teachers, the official syllabus or access to a full computer laboratory.

## Optional AI assistant

Nthuse Word includes an optional AI assistant for users who want help while working with documents.

- The user must configure an AI endpoint and model before using the assistant.
- The assistant can be switched off.
- It supports OpenAI-compatible and Anthropic-style request configurations.
- AI requests go directly to the provider configured by the user; Nthuse does not operate an AI relay server.
- When the assistant is used, relevant prompts and document content may be sent to that configured provider to provide context for the response.
- AI-generated document edits are applied as tracked changes for review.

The AI assistant is optional. The core Word, Spreadsheet and Database workspaces do not require an AI provider or API key.

## Mobile access and offline use

Nthuse is built as a Progressive Web App (PWA). A PWA is a website that can be installed on a supported device and opened from its home screen like an application.

Nthuse uses a service worker to cache the application shell and built resources needed for offline access. Its workspaces also use browser storage to keep local work on the device.

Open Nthuse while online first so the application can load and cache its required resources. Offline availability depends on the resources already cached and the browser's storage policies; not every network-dependent action is available offline.

### Android phone testing

Nthuse has undergone focused Android phone testing, including tests of Word and Spreadsheet.

**Nthuse Word testing included:**

- Opening Nthuse Word and importing a DOCX test document.
- Selecting all text, individual paragraphs and text across paragraphs.
- Applying bold formatting to selected text.
- Testing text selection around page breaks.
- Inserting page breaks and working with multi-page documents.
- Exporting a Word document to the phone and checking the downloaded file.
- Making edits and observing local autosave.

**Nthuse Spreadsheet testing included:**

- Opening the Spreadsheet workspace through the installed web application.
- Entering data and testing SUM, MIN, MAX and COUNTIF formulas.
- Testing absolute cell references.
- Importing a larger multi-sheet Excel workbook containing payroll, attendance, sales, inventory, formulas, summaries and charts.
- Confirming that the unwanted `万` selection-summary display was resolved.
- Improving the compact automatic-saving indicators for phone screens.

The touch formula-fill feature has also passed automated browser tests using simulated touch events. Its behaviour still needs continued physical-device testing across Android browsers and devices.

These checks do not establish compatibility with every phone, browser or screen size. Further testing is needed, especially with students using different devices.

## Saving, local storage and protecting work

Nthuse automatically saves work in the current browser on the device. The three workspaces use different storage systems:

| Workspace | Browser storage | File you can keep separately |
|---|---|---|
| Word | `localStorage` for document data and settings, with IndexedDB for related stored assets and recovery data | `.docx` or `.odt` |
| Spreadsheet | `localStorage` workbook records | `.xlsx` |
| Database | SQLite database bytes stored in IndexedDB | `.sqlite` |

Under normal conditions, successfully saved work should remain available when the same browser profile or installed PWA is reopened. Exporting a file creates a separate copy that can be kept outside the browser.

### Important storage limits

Local browser storage is not cloud backup or cross-device synchronisation.

- Clearing the browser's site data can remove locally stored work.
- Changing browsers or phones does not automatically move work to the new browser or device.
- Uninstalling a PWA or changing its browser profile may remove or make its stored data inaccessible. Do not rely on data surviving uninstall or reinstall.
- Browser storage can be limited or cleared by browser/device policies. Nthuse does not currently request persistent browser storage.
- Word's recovery snapshots are intended for recovery after certain loading failures; they are not a user-managed backup system.
- Nthuse does not currently provide one combined backup file for all three workspaces.

### How to keep a separate copy

For important work, export a file and keep it somewhere separate from Nthuse's browser storage, such as the phone's file storage or another trusted backup location.

- **Word:** export as `.docx` or `.odt`. Reopen the file in Nthuse to import it again.
- **Spreadsheet:** export as `.xlsx` for a workbook backup, then use the import option to restore it. CSV is for table data and does not preserve a complete multi-sheet workbook.
- **Database:** export as `.sqlite` for a full database copy, then use **Import SQLite** to restore it. CSV export covers a selected table, not the entire database.

The automatic-saving status describes Nthuse's local autosave design. It does not mean that data is guaranteed against device loss, cleared browser storage or storage failure. Students should keep separate exported copies of important work.

## How Nthuse is built

Nthuse is one web application with a shared interface and three workspaces.

| Part | Technology | Purpose |
|---|---|---|
| Main application | Svelte 5, TypeScript and Vite | Runs the application and its workspaces |
| Word | TipTap 3 and ProseMirror | Provides the document-editing foundation |
| Word file handling | odf-kit and fflate | Supports ODF-related document processing |
| Spreadsheet | FortuneSheet and FortuneExcel | Provides spreadsheet editing and file handling |
| Database | sql.js (SQLite WebAssembly) and IndexedDB | Runs the local database engine and stores database files |
| AI assistant | Configurable OpenAI-compatible and Anthropic-style providers | Provides optional document assistance |
| Offline support | PWA and service worker | Caches application resources for supported offline use |
| Web deployment | Vercel | Hosts the public application |
| Desktop shell | Electron | Provides a desktop application shell in the repository |
| Container deployment | Docker and Helm | Provides container and Kubernetes deployment configuration |

### Local data storage

- Word stores document data and settings in browser storage, with related assets and recovery data in IndexedDB.
- Spreadsheet stores workbook records under the `nthuse-spreadsheet-workbooks-v1` local storage key.
- Database stores SQLite database bytes in the `nthuse-database-local-v1` IndexedDB database.

This means work is stored locally rather than automatically synchronised through a central Nthuse account. Clearing browser data may remove locally stored work, so export important files separately.

## Testing and development

To install dependencies and run the application locally:

```bash
npm install
npm run dev
```

To run the available tests and create a production build:

```bash
npm test
npm run test:workspaces
npm run build
```

The production build is generated in the `dist/` directory.

The workspace regression suite includes checks for:

- Word, Spreadsheet and Database workspace navigation.
- Spreadsheet formulas, automatic storage and manual save confirmation.
- Spreadsheet XLSX and CSV importing and exporting.
- Simulated mobile formula fill and context-menu handling.
- Mobile saving indicators and number-summary formatting.
- Database tables, records, queries, forms and reports.
- Local persistence and supported offline workspace access.

Passing automated tests does not replace testing on real phones, different browsers and devices.

## Current status

Nthuse is actively being developed and is currently in beta.

The public application is available at:

**https://nthuse.vercel.app/**

The latest production release includes the mobile Spreadsheet fill-handle implementation, improved mobile saving indicators and the English selection-summary formatting fix.

The unified application includes three integrated workspaces, optional AI assistance in Word, local browser storage and PWA support.

Further work remains, particularly:

- Testing on additional Android devices and browsers.
- Verifying touch formula filling on physical devices.
- Testing offline use after a fresh installation.
- Improving backup and restore across all three workspaces.
- Testing performance on low-memory phones and slow connections.
- Testing with students other than the developer.
- Continuing privacy, AI configuration and security checks.

The goal is to keep improving Nthuse as a practical learning companion for students.

---

## Special Thanks and Open-Source Acknowledgement

Nthuse Word uses **EdenText**, an open-source browser-based word processor created by **Steffen Becker**, as its starting foundation.

I took this existing open-source project, modified and expanded it to fit the needs of Nthuse, then integrated the Word workspace into a larger application alongside Nthuse Spreadsheet and Nthuse Database.

**Special thanks to Steffen Becker and the EdenText open-source contributors for creating and sharing their work. Their contribution provided the foundation that helped make Nthuse Word possible.**

Original project: https://github.com/stffnb/edentext

I have retained the applicable original credits and licence notices and will continue to follow the licence terms.

The EdenText-derived work is licensed under **AGPL-3.0-only**, with applicable additional terms. Third-party components and assets retain their respective licences.

See `LICENSE`, `NOTICE.md` and `THIRD-PARTY-NOTICES.md` for the relevant information.

---

<div align="center">
  <strong>Built in Botswana by Mulax Prime.</strong>

  <p>
    <a href="https://github.com/mulaxprime">GitHub</a> ·
    <a href="https://nthuse.vercel.app/">Try Nthuse</a>
  </p>

  <p><em>Technology should create opportunities, not barriers.</em></p>
</div>
