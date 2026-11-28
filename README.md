<div align="center">
  <img src="public/nthuse-icon.svg" width="88" alt="Nthuse icon">
  <h1>Nthuse</h1>
  <p><strong>Practical computing practice, beyond the computer laboratory.</strong></p>
  <p>
    <a href="https://nthuse.vercel.app/">Live application</a> ·
    <a href="https://github.com/mulaxprime/Nthuse">Source code</a>
  </p>
  <p>
    <img src="https://img.shields.io/badge/status-beta-orange" alt="Beta status">
    <img src="https://img.shields.io/badge/license-AGPL--3.0-blue" alt="AGPL 3.0 license">
  </p>
</div>What is Nthuse?
Nthuse is a mobile-first, offline-capable web application for Botswana BGCSE Computer Studies students. It brings three practical computing workspaces into one application:
- Nthuse Word — create and edit documents.
- Nthuse Spreadsheet — work with spreadsheet workbooks, data and formulas.
- Nthuse Database — work with database tables and queries.
The aim is to help students practise practical computing skills on a phone or computer, including when they do not have reliable access to a laptop.

Live application: https://nthuse.vercel.app/
Why I built it
Computer Studies is not learned only by watching a teacher demonstrate a task. Students need time to open the software, try the task themselves, make mistakes, correct them and repeat the work until they understand it.

But students do not have equal access to computers:
- Some students do not own a laptop or desktop computer.
- Some depend on school computers and have to wait for an available machine.
- Some share a computer or get only a short amount of practice time.
- Some can attend the lesson but cannot repeat the practical activity at home.
Long waits for access to school laptops can interrupt practice. A student may understand a lesson but still have no computer available when they are ready to practise. That lost time can make it harder to build confidence and keep up with the practical work.

I built Nthuse to help close that practice gap. Students can use a phone or another available device to continue practising while they wait for access to a school computer. It is also intended for students who have a computer sometimes, but not often enough to practise consistently.

Nthuse does not claim that a phone replaces a full computer laboratory. Some tasks are easier or more suitable on a desktop. The goal is to give students another way to keep learning and stay productive instead of having to stop practising whenever a laptop is unavailable.
Who Nthuse is for
Students without a personal computer: Nthuse offers another way to access practical computing tools outside the school laboratory.

Students with limited or shared computer access: Nthuse can help fill the time between school computer sessions and give students more opportunities to repeat what they have learned.

The purpose is the same for both groups: students should not be left behind simply because their access to computers is limited.
What students can practise
Nthuse is designed to support practical skills relevant to BGCSE Computer Studies, especially Paper 1 practical preparation and skills used during coursework and project work.
Nthuse Word
A document-editing workspace for creating, editing and formatting written work. It provides a place to practise working with documents rather than only reading about word processing.
Nthuse Spreadsheet
A workbook workspace for entering and organising data, working with cells and formulas, and practising spreadsheet tasks. CSV/XLSX file handling is part of the integration; import behaviour still needs further testing across devices and browsers.
Nthuse Database
A database workspace built around SQLite WebAssembly. It is intended to help students practise organising information in tables and working with database records and queries.

These workspaces are brought together inside one Nthuse application rather than being presented as three separate products.
Scope: Nthuse is a practice tool. It is not an official Botswana Examinations Council product, does not replace a teacher or the official syllabus, and does not guarantee that every phone can perform every task required in a desktop-based examination.

Mobile access and offline use
Nthuse is built as an installable Progressive Web App (PWA). A PWA is a website that can be added to a device's home screen and can cache application files for later use.

The application uses a service worker to cache the app resources needed for offline access. Workspaces use browser storage on the device for their local data. This design is intended to let students reopen Nthuse and continue supported work when an internet connection is not available.

The developer has installed Nthuse on a Tecno Android phone and confirmed that basic offline use works in an initial test. More complete testing is still needed across devices, browsers and every workspace. Spreadsheet file import is not yet confirmed on the phone.

Important: Open Nthuse while online first so the application can load and cache its required files. Browser storage can be cleared by device or browser settings, so students should export or keep separate copies of important work where the workspace supports it. Local data does not automatically move between devices.
How it is built
Nthuse is one web application with a shared application shell and three workspace areas.
Part	Technology	Role
Main application	Svelte 5, TypeScript, Vite	Loads the Nthuse interface and workspaces
Word	TipTap and ProseMirror	Provides the document editor and document model
Spreadsheet	FortuneSheet and FortuneExcel	Provides workbook editing and spreadsheet file handling
Database	SQLite WebAssembly and IndexedDB	Runs a local database engine and stores database files in the browser
Offline support	PWA and service worker	Caches application resources for supported offline use
Deployment	Vercel	Hosts the public web application


Local data
The workspaces use browser storage on the device rather than a shared Nthuse account database:
- Word keeps document data in browser storage.
- Spreadsheet keeps workbook data in its own browser storage area.
- Database uses SQLite WebAssembly with an IndexedDB catalogue for local database files.
This means that work saved in one browser profile is not automatically synchronised to another phone or computer. Clearing browser data may remove local work.
Development
To run the project locally:
npm install
npm run dev
To run the available checks and create a production build:
npm test
npm run test:workspaces
npm run build
The production build is written to dist/.
Current status
Nthuse is in active development. The public application is available at nthuse.vercel.app.

The developer has previously run the application build and workspace checks, installed the PWA on an Android phone, and performed an initial offline test. Testing is continuing, especially for mobile behaviour and spreadsheet file import.

Keep backup copies of important files. A successful application build does not prove that every file format, device or offline workflow works perfectly.
Open-source foundation and special thanks
Nthuse Word did not start as a word processor written entirely from scratch. I used EdenText, an open-source browser-based word processor created by Steffen Becker, as the starting foundation for the Word workspace.

I then modified and extended that foundation to fit Nthuse and integrated the Word workspace into a larger application with Nthuse Spreadsheet and Nthuse Database. The work also includes the Nthuse application shell, the mobile-first direction and the PWA/offline integration. Nthuse is therefore a separate project built using and extending open-source work; it is not the original EdenText application.

Special thanks to Steffen Becker and the EdenText open-source contributors for creating and sharing the original project. Their work provided a foundation that helped me fill a major gap in Nthuse: adding a document-editing workspace to the platform. I have kept the original project credits and licence notices and am continuing to follow the licence terms.
- Original project: github.com/stffnb/edentext
- Original author: @stffnb
Licence and attribution
Nthuse includes a modified version of EdenText. The EdenText-derived work is under the GNU Affero General Public License version 3 (AGPL-3.0-only), together with the applicable additional terms in [NOTICE.md](NOTICE.md). Third-party components and assets retain their own licences; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

The original copyright and licence notices must remain with the reused work. This README identifies the project as modified and records the change in 2026. The repository's LICENSE, NOTICE.md and THIRD-PARTY-NOTICES.md files must not be removed or replaced with a different licence without checking the rights and terms that apply.

The EdenText NOTICE.md also requires the EdenText logo and the linked “Powered by EdenText” attribution to remain visible when the covered editor material is used in embed mode. Because Nthuse presents the Word editor inside a larger application, keep that notice in the Word workspace unless the copyright holder confirms in writing that the use is outside that requirement or grants different terms.

AGPL section 13 also requires a modified network application to prominently offer users a way to obtain the corresponding source code. The Nthuse interface should therefore include a clearly visible Source code link to this public repository, not only a link in this README.

For the full legal terms, read the files in this repository:
- LICENSE
- [NOTICE.md](NOTICE.md)
- [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)
<div align="center">
  <strong>Built in Botswana by Mulax Prime.</strong><br>
  <a href="https://github.com/mulaxprime">GitHub</a> ·
  <a href="https://nthuse.vercel.app/">Try Nthuse</a>
</div>
