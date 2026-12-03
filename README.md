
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
  ![Beta](https://img.shields.io/badge/status-beta-orange)
  ![License](https://img.shields.io/badge/license-AGPL--3.0-blue)
  ![Platform](https://img.shields.io/badge/platform-Web%20%7C%20Mobile-lightgrey)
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

Nthuse is built as a Progressive Web App (PWA). A PWA is a website that can be installed on a supported device and opened from its home screen like an application.

Nthuse uses a service worker to cache the application shell and built resources needed for supported offline access.

Open Nthuse while online first so the application can load and cache the required resources.

Offline availability depends on what has already been cached and the browser's storage policies. AI requests and other network-dependent actions require connectivity.

### Android phone testing

Selected Android testing has included:

**Word**
- Importing and editing DOCX documents.
- Selecting text and applying formatting.
- Working with page breaks and multi-page documents.
- Exporting documents to the phone.
- Checking automatic local saving.
- Testing the mobile Settings navigation.

**Spreadsheet**
- Entering data and testing formulas.
- Testing absolute cell references.
- Importing multi-sheet Excel workbooks.
- Dragging across cells to select ranges.
- Applying borders to selected ranges.
- Using the fill handle to copy values and formulas.
- Opening the context menu with a long press.
- Closing the context menu by tapping outside.
- Checking normal scrolling and compact saving indicators.

The range-selection, border, fill-handle and context-menu interactions have been confirmed on a physical Android phone. The tested interactions were smooth on that device.

**Database**
- Testing database operations and report exports.
- Checking PDF report output.

**Backup & Restore**
- Creating unified ZIP backups.
- Testing backup validation with invalid and unsupported ZIP files.
- Restoring workspace data on a phone.
- Checking that existing workspace information remains available.

These tests represent selected devices and scenarios, not guaranteed compatibility with every phone or browser. More testing with different devices and students is needed.

## Saving, local storage and privacy

Nthuse does not require a sign-in account for its ordinary workspaces. There is no central Nthuse cloud document account or automatic cross-device document synchronisation.

Workspace information is saved locally in the browser profile.

| Workspace | Main storage | Separate file formats |
|---|---|---|
| Word | localStorage and IndexedDB | DOCX, ODT and PDF |
| Spreadsheet | localStorage | XLSX and CSV |
| Database | IndexedDB using SQLite | SQLite and CSV |

Word uses browser storage for document information and IndexedDB for related assets, fonts and recovery information. Spreadsheet stores workbook records in localStorage. Database stores SQLite project data in IndexedDB.

### Important privacy and storage limitations

- Clearing Nthuse site data can remove local documents, workbooks, databases and preferences.
- Changing browsers, browser profiles or devices does not automatically transfer saved work.
- Browser storage can be limited or removed by browser and device policies.
- Uninstalling or reinstalling a PWA may make locally stored work inaccessible.
- Nthuse does not currently request persistent browser storage.
- AI keys are stored unencrypted in browser localStorage.
- Downloaded unified backups are unencrypted ZIP archives.

Ordinary workspace files are not uploaded to Nthuse hosting by the application. Optional AI requests send selected information directly to the configured external AI endpoint. Website hosting requests expose technical connection information to the hosting provider.

Read the published policies before using Nthuse with personal or student information:

- [Terms & Conditions](https://nthuse.vercel.app/#/terms)
- [Privacy Policy](https://nthuse.vercel.app/#/privacy)
- [Acceptable Use Policy](https://nthuse.vercel.app/#/acceptable-use)
- [AI & Data Notice](https://nthuse.vercel.app/#/ai-data)

**Children's data:** Nthuse currently has no age gate or process to obtain and verify parental or guardian authorisation for children under 16. This remains an unresolved legal and product issue. Applicable Botswana data-protection requirements must be addressed before promoting the service for use by children under 16.

## How Nthuse is built

Nthuse is one application with a shared interface and three integrated workspaces.

| Part | Technology | Purpose |
|---|---|---|
| Main application | Svelte 5, TypeScript and Vite | Application and workspace integration |
| Word | TipTap and ProseMirror | Document editing |
| Word file handling | ODF-related tooling and fflate | Document processing and backup archives |
| Spreadsheet | FortuneSheet and FortuneExcel | Spreadsheet editing and file handling |
| Database | SQLite WebAssembly and IndexedDB | Local relational database operations and storage |
| AI assistant | Configurable AI providers | Optional document assistance |
| Offline support | PWA and service worker | Caching application resources |
| Hosting | Vercel | Public web application |

## Development

To run Nthuse locally:

```bash
npm install
npm run dev
```

To check and build the project:

```bash
npm run check
npm run test:workspaces
npm run build
```

The production build is generated in the `dist/` directory.

The regression test suite covers areas including:

- Navigation between the three workspaces.
- Word document editing and storage.
- Spreadsheet formulas, storage and file imports/exports.
- Mobile spreadsheet touch interactions.
- Database tables, records, queries, forms and reports.
- Backup validation and restore across all three workspaces.
- Recovery from interrupted restores.
- Offline workspace access.
- Legal-page routes, navigation and responsive layouts.

The latest verified development run passed the Svelte checks, production build, spreadsheet touch unit tests and full workspace integration suite.

Automated tests do not replace testing on physical devices and different browsers.

## Developer contributions

Nthuse welcomes constructive feedback, issue reports and potential developer contributions.

Repository: https://github.com/mulaxprime/Nthuse

Developers should read the repository's README, contribution instructions, licence notices and applicable third-party licences before contributing.

When submitting a change:

1. Check existing issues before proposing substantial work.
2. Describe the problem and intended change clearly.
3. Use a branch or fork for development.
4. Include relevant tests.
5. Explain how the change was verified.
6. Submit a pull request for review.

Pull requests are reviewed by the project maintainer. Submission does not guarantee acceptance or merging.

Do not submit API keys, passwords, real student records or private documents in code, issues or test fixtures.

For security concerns, contact the developer privately rather than publishing exploitable details in a public issue.

**Contribution agreement note:** The repository contains inherited EdenText contribution documentation and a GitHub Actions workflow that references the upstream EdenText Contributor Licence Agreement and its signature process. Its applicability as the governing contribution agreement for Nthuse has not been independently confirmed. Contact the project maintainer for clarification before contributing.

## Current development status

Nthuse is actively developed and currently in beta.

The current production application includes:

- Three integrated computing workspaces.
- Mobile-oriented Word and Spreadsheet improvements.
- Finger-drag spreadsheet range selection and range-specific borders.
- Touch fill-handle support and mobile context-menu handling.
- Local browser storage and offline-capable application resources.
- Unified Backup & Restore with ZIP validation.
- Optional AI assistance in Word.
- Mobile-responsive Settings navigation.
- Published Terms, Privacy, Acceptable Use and AI & Data notices.

Further work includes continued testing across Android devices and browsers, performance checks on low-memory phones, offline testing after fresh installation, privacy and security improvements, and testing with students other than the developer.

## Open-source acknowledgement and licensing

Nthuse Word uses **EdenText**, an open-source browser-based word processor created by **Steffen Becker**, as its starting foundation.

Nthuse modifies and extends that foundation and integrates the Word workspace into a larger application alongside Nthuse Spreadsheet and Nthuse Database.

Special thanks to Steffen Becker and the EdenText contributors for making their work available.

Original project: https://github.com/stffnb/edentext

The EdenText-derived code is identified in this repository as **AGPL-3.0-only**, subject to the applicable additional notices and terms.

Third-party components and assets retain their respective licences. Public availability of this repository does not automatically grant unrestricted rights to reuse every component.

Please review:

- `LICENSE`
- `LICENSE.commercial.md`
- `NOTICE.md`
- `CLA.md`
- `CONTRIBUTING.md`
- `THIRD-PARTY-NOTICES.md`
- `public/licenses.txt`

Do not remove applicable upstream copyright notices or third-party licence acknowledgements.

## Contact

**Developed and maintained by Mulax Prime (Amantle Mpaekae)**  
Botswana

For technical issues, bug reports, collaboration, sponsorship or general enquiries:

**Email:** amantlempaekae@gmail.com

**GitHub:** https://github.com/mulaxprime

**Nthuse repository:** https://github.com/mulaxprime/Nthuse

<p align="center">
  <strong>Built in Botswana by Mulax Prime.</strong>
</p>

<p align="center">
  <a href="https://nthuse.vercel.app/">Try Nthuse</a> ·
  <a href="https://github.com/mulaxprime/Nthuse">Explore the source code</a>
</p>
