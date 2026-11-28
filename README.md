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

- **Nthuse Word** — create, edit, format, import and export documents, use review tools, and export work as PDF.
- **Nthuse Spreadsheet** — create multi-sheet workbooks, work with data and formulas, and import or export spreadsheet files.
- **Nthuse Database** — design relational databases, organise records, build queries, create forms and reports, and work with SQLite database files.

Nthuse aims to make practical computing tools accessible through phones and computers, giving students more opportunities to practise outside the school computer laboratory.

**Live application:** https://nthuse.vercel.app/

## Why I built Nthuse

Computer Studies is not a subject students should only learn by watching a teacher demonstrate a task. Students need time to use the software themselves, practise, make mistakes, correct them and repeat activities until they understand them.

However, students do not have equal access to computers.

- Some students do not own a laptop or desktop computer.
- Some depend entirely on school computers.
- Some have to share the available computers.
- Some experience long waiting times before they can access a school laptop.
- Some can attend lessons but cannot repeat practical activities at home.

This creates a practice gap.

A student may understand a lesson but have no computer available when they are ready to practise. Long waiting times for school laptops can interrupt learning, reduce opportunities to practise and make it harder to improve practical skills.

I built Nthuse to help fill this gap.

Students can use another available device, including a phone, to continue practising while waiting for access to a school computer. It also supports students who have access to computers sometimes, but not often enough to practise consistently.

The goal is simple:

**Students should not be left behind because they have less access to technology.**

Nthuse does not claim that a phone replaces a full computer laboratory. Some practical tasks are better suited to desktop computers. Instead, it gives students another way to keep learning and stay productive rather than having to stop practising whenever a laptop is unavailable.

## Who Nthuse is for

**Students without personal computers**

Students who do not own laptops or desktop computers can access practical computing workspaces through a supported phone or another available device.

**Students with limited or shared computer access**

Students who depend on school laboratories, share computers or have restricted computer time can continue practising between available computer sessions.

**BGCSE Computer Studies students**

Students preparing for practical assessments and developing the computing skills needed for their coursework and projects can use Nthuse as an additional practice environment.

The purpose is the same for all these students: more opportunities to practise, improve and participate.

## What students can practise

### 1. Nthuse Word

A document-editing workspace built on TipTap and ProseMirror.

Students can practise:

- Creating, editing and formatting documents.
- Working with paragraph, character, table and list styles.
- Importing and exporting ODT/ODF and DOCX documents.
- Exporting documents as PDF.
- Using document review tools.

The editor also includes optional AI assistance. When enabled and configured, AI edits can be applied as tracked changes so the user can review them.

### 2. Nthuse Spreadsheet

A spreadsheet workspace built with FortuneSheet and the in-repository FortuneExcel workspace.

Students can practise:

- Working with cells and multiple worksheets.
- Entering, organising and calculating data with formulas.
- Importing CSV and XLSX files.
- Exporting workbooks as XLSX files.

Spreadsheet file handling is included in the application. Import behaviour is still undergoing additional testing across devices and browsers; phone-specific testing is not yet complete.

### 3. Nthuse Database

A relational database workspace powered by SQLite WebAssembly and IndexedDB.

Students can practise:

- Designing tables and defining keys and relationships.
- Adding and managing records.
- Building queries with a visual query builder that generates parameterised SQL.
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
| Nthuse Spreadsheet | Data entry, worksheets, formulas and calculations |
| Nthuse Database | Database design, tables, records, relationships and queries |

These skills are relevant to Paper 1 practical preparation and the wider practical skills students develop through coursework and project work.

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

Nthuse is built as a Progressive Web App (PWA).

A PWA is a website that can be installed on a supported device and opened from its home screen like an application.

Nthuse uses a service worker to cache the application shell and built resources needed for offline access. Its workspaces also use browser storage to keep local work on the device.

This design allows students to reopen the application and continue using supported features without needing a continuous internet connection.

### Initial device testing

Nthuse has been installed on a Tecno Android phone. An initial test confirmed that basic offline use works on that device. Further testing is still needed across devices, browsers and all workspace functions.

Spreadsheet file import has not yet been fully verified on the phone.

**Important:** Open Nthuse while online first so the application can load and cache its required resources. Browser storage can be cleared by device or browser settings, so keep backup copies of important work where possible.

Work saved in one browser does not automatically synchronise to another device.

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

The workspaces use browser storage on the device.

- Word uses its document storage system, including local browser storage.
- Spreadsheet uses the `nthuse-spreadsheet-workbooks-v1` browser storage key.
- Database uses SQLite WebAssembly with an IndexedDB catalogue named `nthuse-database-local-v1`.

This means work is stored locally rather than automatically synchronised through a central Nthuse account.

Clearing browser data may remove locally stored work, so important files should be backed up. When the optional AI assistant is enabled, relevant prompts and document content may be sent to the AI provider selected by the user.

## Development

To run Nthuse locally:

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

## Current status

Nthuse is actively being developed and is currently in beta.

The public application is available at:

**https://nthuse.vercel.app/**

The application includes three integrated workspaces, optional AI assistance in Word, local browser storage and PWA support. It has undergone development builds and workspace testing, and has also been installed and initially tested offline on an Android phone.

Further testing is continuing, particularly for mobile behaviour, file handling and offline use across different devices and browsers.

The goal is to keep improving Nthuse as a practical learning companion for students.

---

## Special Thanks and Open-Source Acknowledgement

Nthuse Word uses **EdenText**, an open-source browser-based word processor created by **Steffen Becker**, as its starting foundation.

I took this existing open-source project, modified and significantly expanded it to fit the needs of Nthuse, then integrated the Word workspace into a larger application alongside Nthuse Spreadsheet and Nthuse Database.

This allowed me to build on existing work and extend it to help fill an important gap in my project.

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
