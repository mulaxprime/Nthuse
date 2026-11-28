# Nthuse — Project Steering

## Product definition

Nthuse is a mobile-first, offline-capable educational and productivity platform designed for Botswana BGCSE Computer Studies students.

It brings three practical computing workspaces into one application:

- **Nthuse Word** — create, edit and format documents.
- **Nthuse Spreadsheet** — work with spreadsheets, data, multiple sheets and formulas.
- **Nthuse Database** — organise information using database tables, records and SQL queries.

Nthuse aims to give students more opportunities to practise practical computing skills through phones and computers, including outside the school computer laboratory.

**Live application:** https://nthuse.vercel.app/

## The problem Nthuse addresses

Students do not have equal access to computers. Some do not own a laptop or desktop. Others depend on school computers, share the available machines, have restricted computer time, or experience long waits before a school laptop becomes available. Some can attend lessons but cannot repeat practical activities at home.

This creates a practice gap: a student may understand a lesson but have no computer available when they are ready to practise. Waiting for access can interrupt learning and reduce opportunities to repeat activities, make mistakes, correct them and build practical confidence.

Nthuse is intended to help fill that gap. A student can use another available device, including a supported phone, to continue practising while waiting for access to a school computer. It also supports students who have computer access sometimes, but not often enough to practise consistently.

Nthuse does **not** claim that a phone replaces a full computer laboratory. Some practical tasks are better suited to a desktop or laptop. Nthuse offers another way to keep learning and stay productive when a computer is unavailable.

## Intended users

1. **Students without personal computers:** students who rely on a phone or another available device.
2. **Students with limited or shared access:** students who depend on school laboratories, share computers or have restricted computer time.
3. **BGCSE Computer Studies students:** students preparing for practical assessments and developing skills for coursework and project work.

The common goal is to increase opportunities to practise, improve and participate.

## Learning context and boundaries

Nthuse is designed to support practical computing skills relevant to Botswana BGCSE Computer Studies:

| Workspace | Practical learning area |
|---|---|
| Nthuse Word | Word processing and document formatting |
| Nthuse Spreadsheet | Data entry, formulas and calculations |
| Nthuse Database | Database tables, records and queries |

These skills are relevant to Paper 1 practical preparation and the wider practical skills students develop through coursework and project work.

Nthuse is an independent learning tool. It is not an official Botswana Examinations Council product. It does not replace teachers, the official syllabus or access to a full computer laboratory. Do not describe it as BEC-endorsed or as a replacement for formal instruction.

## Product principles

- **Access first:** prioritise usability on supported phones as well as computers.
- **Practice, not just demonstration:** help students actively create, edit, organise and calculate.
- **One product:** keep Word, Spreadsheet and Database integrated as workspaces in Nthuse, not presented as separate products.
- **Offline-aware:** design for use when connectivity is unreliable, while being precise about which resources and features have actually been verified offline.
- **Local-first data:** explain where each workspace stores work and warn users that clearing browser data may remove local work.
- **Honest limitations:** clearly label incomplete, experimental or unverified behaviour. Never claim that a feature works on every device or offline unless it has been tested.
- **Appropriate device expectations:** do not imply a phone can perform every task as comfortably or completely as a desktop computer.
- **Student-centred language:** use clear, direct language suitable for secondary-school students.

## Workspaces

### Nthuse Word

A document-editing workspace for creating, editing and formatting written work. Its editor foundation is TipTap and ProseMirror.

Do not claim specific file-import, file-export, review or page-layout capabilities in product descriptions unless those exact workflows have been verified in the current application.

### Nthuse Spreadsheet

A spreadsheet workspace for working with cells, sheets, data and formulas. Its spreadsheet foundation uses FortuneSheet and FortuneExcel. CSV and XLSX file handling is included.

Import behaviour is still undergoing further testing across devices and browsers. Spreadsheet file import has not yet been fully verified on the tested Android phone. Keep this limitation visible in documentation until testing is complete.

### Nthuse Database

A database workspace built around SQLite WebAssembly. It is intended to help students practise organising information in tables, working with records and using database queries. Local database files are catalogued using IndexedDB.

Do not advertise additional features such as forms, reports or PDF export unless they are present in the current product and have been tested.

## Mobile, PWA and offline behaviour

Nthuse is built as a Progressive Web App (PWA). A PWA is a website that can be installed on a supported device and opened from its home screen like an application.

A service worker caches application resources needed for offline access. The workspaces also use browser storage to keep local work on the device. This allows users to reopen the application and continue using supported features without a continuous internet connection.

Do not describe every workspace feature or every file operation as fully offline unless it has been tested offline. Opening Nthuse while online first allows the application to load and cache its required resources.

### Verified testing status

- Nthuse has been installed on a Tecno Android phone.
- An initial test confirmed basic offline use on that device.
- Further testing is still required across devices, browsers and workspace functions.
- Spreadsheet file import has not yet been fully verified on the phone.

Treat this as an initial device test, not proof of universal Android or cross-browser compatibility.

## Data storage and privacy

Workspace data is stored in browser storage on the user's device rather than automatically synchronised through a central Nthuse account.

- Word uses its document storage system.
- Spreadsheet uses browser storage for workbooks.
- Database uses SQLite WebAssembly with an IndexedDB catalogue for local database files.

Work saved in one browser does not automatically synchronise to another device. Clearing browser data or using browser/device cleanup tools may remove locally stored work. Encourage users to keep backup copies of important files where the application supports it.

Never tell users that no data leaves the device unless the exact network behaviour has been checked. Any optional feature that sends prompts, documents or other content to an external AI provider must clearly explain what is sent, to whom, and when. Refer to `.kiro/steering/ai-assistant.md` for the AI-specific rules and verify those rules against the current implementation.

## Technical foundation

| Part | Technology | Purpose |
|---|---|---|
| Main application | Svelte 5, TypeScript and Vite | Runs the application and its workspaces |
| Word | TipTap and ProseMirror | Provides the document-editing foundation |
| Spreadsheet | FortuneSheet and FortuneExcel | Provides spreadsheet editing and file handling |
| Database | SQLite WebAssembly and IndexedDB | Runs the local database engine and stores database files |
| Offline support | PWA and service worker | Caches application resources for supported offline use |
| Deployment | Vercel | Hosts the public application |

Keep the shared application shell and the three workspaces integrated. Do not introduce a second standalone product or a separate deployment for a workspace unless explicitly requested.

## Development commands

Run the application locally:

```bash
npm install
npm run dev
```

Run the available tests and create a production build:

```bash
npm test
npm run test:workspaces
npm run build
```

The production build is generated in `dist/`.

## Current product status

Nthuse is in beta and actively being developed. The public application is available at https://nthuse.vercel.app/.

The application has undergone development builds and workspace testing. It has also been installed and initially tested offline on an Android phone. Further testing is continuing, particularly for mobile behaviour, file handling and offline use across all three workspaces.

Describe the product as an evolving practice platform. Do not present planned, partially implemented or unverified functionality as complete.

## Guidance for Kiro and future contributors

Before changing code or documentation:

1. Read the relevant existing source files and tests. Do not guess file names, behaviour or architecture.
2. Use this file and the root `README.md` as the product context. The README is the public-facing summary; this file provides the product and development direction.
3. Preserve the central purpose: reduce the practical-computing practice gap caused by unequal access to computers for Botswana BGCSE Computer Studies students.
4. Keep the product mobile-first, offline-aware and organised around the three integrated workspaces.
5. Verify a feature in the current application before documenting it as implemented. Distinguish implemented, partially tested, unverified and planned behaviour.
6. Do not add unsupported claims about BGCSE coverage, exam-board endorsement, offline guarantees, file compatibility, privacy or device compatibility.
7. Preserve existing third-party licences, copyright notices and attribution. Do not remove or rewrite upstream licence requirements when modifying reused code.
8. After a change, run the most relevant available checks and report the actual command and result. Do not say a test passed unless it was run and passed.

## Licensing and third-party work

Nthuse Word uses EdenText, an open-source browser-based word processor created by Steffen Becker, as its starting foundation. Nthuse modifies and extends that work and integrates the Word workspace into a larger application alongside Nthuse Spreadsheet and Nthuse Database.

Original project: https://github.com/stffnb/edentext

Retain the applicable original credits and licence notices. The EdenText-derived work is licensed under AGPL-3.0-only with applicable additional terms. Third-party components and assets retain their respective licences. Consult `LICENSE`, `NOTICE.md` and `THIRD-PARTY-NOTICES.md` before changing attribution or licence material.
