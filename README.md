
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

- **Nthuse Word** — create, edit and format documents.
- **Nthuse Spreadsheet** — work with spreadsheets, data and formulas.
- **Nthuse Database** — organise information using database tables and queries.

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

A document-editing workspace for creating, editing and formatting written work.

It provides a place for students to practise working with documents and develop practical word-processing skills.

### 2. Nthuse Spreadsheet

A spreadsheet workspace for working with cells, multiple sheets, data and formulas.

Students can practise entering information, organising data and performing calculations.

CSV and XLSX file handling is included. Import behaviour is still undergoing further testing across devices and browsers.

### 3. Nthuse Database

A database workspace built around SQLite WebAssembly.

It is designed to help students practise organising information in tables, working with records and using database queries.

All three workspaces are brought together inside one Nthuse application rather than being presented as separate products.

## Supporting BGCSE Computer Studies

Nthuse is designed to support practical computing skills relevant to Botswana BGCSE Computer Studies.

| Workspace | Practical learning area |
|---|---|
| Nthuse Word | Word processing and document formatting |
| Nthuse Spreadsheet | Data entry, formulas and calculations |
| Nthuse Database | Database tables, records and queries |

These skills are relevant to Paper 1 practical preparation and the wider practical skills students develop through coursework and project work.

Nthuse is an independent learning tool. It is not an official Botswana Examinations Council product and does not replace teachers, the official syllabus or access to a full computer laboratory.

## Mobile access and offline use

Nthuse is built as a Progressive Web App (PWA).

A PWA is a website that can be installed on a supported device and opened from its home screen like an application.

Nthuse uses a service worker to cache application resources needed for offline access. Its workspaces also use browser storage to keep local work on the device.

This design allows students to reopen the application and continue using supported features without needing a continuous internet connection.

### Initial device testing

Nthuse has been installed on a Tecno Android phone.

An initial test confirmed that basic offline use works on that device. Further testing is still needed across devices, browsers and all workspace functions.

Spreadsheet file import has not yet been fully verified on the phone.

**Important:** Open Nthuse while online first so the application can load and cache its required resources. Browser storage can be cleared by device or browser settings, so keep backup copies of important work where possible.

Work saved in one browser does not automatically synchronise to another device.

## How Nthuse is built

Nthuse is one web application with a shared interface and three workspaces.

| Part | Technology | Purpose |
|---|---|---|
| Main application | Svelte 5, TypeScript and Vite | Runs the application and its workspaces |
| Word | TipTap and ProseMirror | Provides the document-editing foundation |
| Spreadsheet | FortuneSheet and FortuneExcel | Provides spreadsheet editing and file handling |
| Database | SQLite WebAssembly and IndexedDB | Runs the local database engine and stores database files |
| Offline support | PWA and service worker | Caches application resources |
| Deployment | Vercel | Hosts the public application |

### Local data storage

The workspaces use browser storage on the device.

- Word uses its document storage system.
- Spreadsheet uses separate browser storage for workbooks.
- Database uses SQLite WebAssembly with an IndexedDB catalogue for local database files.

This means work is stored locally rather than automatically synchronised through a central Nthuse account.

Clearing browser data may remove locally stored work, so important files should be backed up.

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

Nthuse is actively being developed.

The public application is available at:

**https://nthuse.vercel.app/**

The application has undergone development builds and workspace testing. It has also been installed and initially tested offline on an Android phone.

Further testing is continuing, particularly for mobile behaviour, file handling and offline use across the three workspaces.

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
