<p align="center">
  <img src="public/nthuse-icon.svg" width="80" alt="">
</p>

<h1 align="center">
  <img src="public/Nthuse.svg" height="40" alt="Nthuse">
</h1>

<p align="center">
  <strong>Documents, spreadsheets and relational databases in one browser app</strong><br>
  Free · Open Source · Private by Design
</p>

<p align="center">
  <a href="https://github.com/mulaxprime/Nthuse/actions/workflows/ci.yml"><img src="https://github.com/mulaxprime/Nthuse/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-blue" alt="License: AGPL-3.0"></a>
  <a href="CHANGELOG.md"><img src="https://img.shields.io/github/package-json/v/mulaxprime/Nthuse" alt="Version"></a>
  <img src="https://img.shields.io/badge/status-beta-orange" alt="Status: beta">
</p>

<p align="center">
  <strong>Nthuse</strong>
</p>

<p align="center">
  <b>English</b> · <a href="docs/readme/README.de.md">Deutsch</a> · <a href="docs/readme/README.es.md">Español</a> · <a href="docs/readme/README.fr.md">Français</a> · <a href="docs/readme/README.it.md">Italiano</a> · <a href="docs/readme/README.pt.md">Português</a> · <a href="docs/readme/README.el.md">Ελληνικά</a> · <a href="docs/readme/README.ru.md">Русский</a> · <a href="docs/readme/README.uk.md">Українська</a> · <a href="docs/readme/README.ja.md">日本語</a> · <a href="docs/readme/README.zh-CN.md">简体中文</a> · <a href="docs/readme/README.zh-TW.md">繁體中文</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/hero-dark.webp">
  <img src="docs/hero-light.webp" alt="Nthuse editing a two-column newsletter, with its features marked">
</picture>

---

Nthuse brings three workspaces into one browser app: **Nthuse Word**, **Nthuse Spreadsheet** and **Nthuse Database**. Word is a direct modification of EdenText, originally created by Steffen Becker; see the [original EdenText repository](https://github.com/stffnb/edentext). No server or account is required: processing runs locally and your documents, workbooks and databases stay on your device. Install Nthuse as an app to work offline. Word's optional dictionaries and fonts load as needed[^1]. The Word interface comes in English, German, Spanish, French, Italian, Portuguese, Greek, Russian, Ukrainian, Japanese and Chinese (simplified and traditional).

> [!NOTE]
> Nthuse is still in **beta** and actively developed. Tests and round-trip
> checks verify that it works; even so, bugs can't be ruled out at this stage, so
> keep backups of documents you care about. The browser also keeps the last three
> versions of the open document, in case it ever fails to load.
>
> **Found a bug, or a document that doesn't look right?** Please
> [open an issue in the Nthuse repository](https://github.com/mulaxprime/Nthuse/issues) — every report helps.
> Documents that Nthuse displays differently from Word, LibreOffice or WPS Office are
> especially welcome: attach the file (or a stripped-down copy) and it becomes a
> test case.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/showcase/thesis-dark.png">
  <img src="docs/showcase/thesis.png" alt="Nthuse editing a thesis: numbered chapters, formulas and a page header">
</picture>

## Features

- **Nthuse Word** — page-layout word processing, ODT/DOCX import and export, PDF output, review tools and document recovery
- **Nthuse Spreadsheet** — multi-sheet workbooks, cell editing and formulas, CSV/XLSX import and XLSX export
- **Nthuse Database** — offline SQLite databases, table design, keys and relationships, real SQL queries, data-entry forms, report preview and PDF export

- **Real page layout** — A4/Letter pages, margins, headers & footers, footnotes,
  columns, page and line numbering, watermarks; mirrored margins and chapters
  opening on a right-hand page for books
- **Opens and saves `.odt` and `.docx`**, exports PDF; templates (`.ott`/`.dotx`)
  and a letter gallery (DIN 5008); password-protected files in both formats
- **Compatible with Word, LibreOffice and WPS Office** — documents keep their layout;
  automated round-trip and layout tests check this against LibreOffice
- **Styles** — paragraph, character, table and list styles with inheritance,
  chapter numbering
- **Tables** with styles, sorting and spreadsheet-style formulas
- **Everything a thesis needs** — table of contents, captions, cross-references,
  citations & bibliography, alphabetical index, formulas (LaTeX)
- **Review tools** — track changes and threaded comments with margin balloons,
  comparing and merging with another file,
  printable markup, spell check (English, German, Spanish, French, Italian, Portuguese,
  Greek, Russian and Ukrainian), synonyms (all of these but Greek), grammar check
  (English)
- **Optional AI assistant** — with your own provider or a local model;
  answers questions about the document and edits it as tracked changes. Can be
  switched off; requests go directly to the provider, without a Nthuse server
- **Private by design** — your documents never leave your computer, all
  processing runs locally; works offline as an installable app. The editor sends nothing,
  unless you switch on the AI assistant, which sends to the provider you chose.
  Documents are autosaved in the browser; Recent documents can be set to delete
  closed ones at the next start or not keep them at all, and a private window
  leaves nothing behind once it is closed
- **Any current browser** — in Chrome and Edge, Save writes back to the opened
  file, and so does Brave once `brave://flags/#file-system-access-api` is
  enabled; otherwise each save is a download, so turn on "Always ask where to
  save" in the browser settings to pick the location

Where the browser keeps Nthuse from matching Word or LibreOffice exactly is
described under [Known limitations](CHANGELOG.md#known-limitations).

## Gallery

The documents behind these pictures are in [`docs/showcase/`](docs/showcase/) as `.odt`
and `.docx`, ready to open in Nthuse, LibreOffice or Word. They are built by
`scripts/showcase/run.mjs`; the photographs are NASA's and the book is Lewis Carroll's,
both public domain.

<table>
<tr>
<td width="50%" valign="top"><a href="docs/showcase/thesis-review.png"><img src="docs/showcase/thesis-review.png" alt="Tracked changes and comments" width="100%"></a><br><b>Review</b> — tracked changes, threaded comments in the margin, a draft watermark</td>
<td width="50%" valign="top"><a href="docs/showcase/book-spread.png"><img src="docs/showcase/book-spread.png" alt="A book on facing pages" width="100%"></a><br><b>Book</b> — A5 with mirrored margins. Each chapter starts on a right-hand page, the header shows the book title on left-hand pages and the chapter title on right-hand pages, and page numbering starts with the first chapter</td>
</tr>
<tr>
<td width="50%" valign="top"><a href="docs/showcase/newsletter.png"><img src="docs/showcase/newsletter.png" alt="A newsletter in two columns" width="100%"></a><br><b>Newsletter</b> — columns, pictures with captions, a sidebar box</td>
<td width="50%" valign="top"><a href="docs/showcase/newsletter-tables.png"><img src="docs/showcase/newsletter-tables.png" alt="Tables with formulas" width="100%"></a><br><b>Tables</b> — table styles and spreadsheet-style formulas</td>
</tr>
</table>

## Desktop app

The existing Electron installers retain EdenText branding and are outside this web-only
rebranding phase. Their current filenames are:

- **macOS** — `EdenText-<version>-arm64.dmg` (Apple silicon) or `EdenText-<version>.dmg` (Intel).
  Drag the app into Applications. As it is unsigned, open it the first time via
  right-click → Open, or run `xattr -d com.apple.quarantine /Applications/EdenText.app`.
- **Windows** — `EdenText-Setup-<version>.exe`. SmartScreen warns about an unknown
  publisher: More info → Run anyway.
- **Linux** — `EdenText-<version>.AppImage` (`chmod +x`, then run it) or the `.deb`
  (`sudo apt install ./edentext_*.deb`).

The desktop app opens documents from the file manager and saves changes straight back to
the same file, writes PDFs directly without the print dialog and tells you at start when a
newer version is out.

## Development

```bash
npm install
npm run dev      # dev server with hot-reload
npm test         # test suite
npm run build    # production build → dist/
cd desktop && npm install && npm start   # desktop app on the same build
```

Built with Svelte 5, TypeScript, Vite and TipTap 3 (ProseMirror).

## Self-hosting

Nthuse needs no backend and stores nothing on the server; documents stay in the browser.
Nthuse can be built with `npm run build` and served from `dist/`. The container image
and release archive below are published by the upstream EdenText project and retain its
original identifiers:

```bash
docker run -p 8080:80 ghcr.io/stffnb/edentext
```

The upstream releases include `edentext-<tag>.zip` with the built app. Any web server can
host the built `dist/` folder.
The container image can also be built locally with `docker build -t edentext .`.
A community-maintained Helm chart for Kubernetes is in [`charts/edentext`](charts/edentext).

For an update, copy the new files over the old ones instead of emptying the folder first.
Tabs opened before the update keep loading the files of their own version until they are
reloaded. The server should answer requests for missing files with 404 rather than
`index.html`, so that these tabs can ask to be reloaded.

We recommend serving Nthuse over HTTPS. The editor also works over plain HTTP, but
browsers then turn off a few features: offline use, installing it as an app, saving
straight back to the opened file (it is downloaded instead) and the copy buttons. On
localhost everything works as it does over HTTPS.

The original EdenText deployment is available at
[edentext.app](https://edentext.app) (it counts visits anonymously with GoatCounter,
EU-hosted, without cookies or stored IP addresses; the desktop app, the container image,
the release download and self-built copies contain no counter).

## Embedding

Another web application can show EdenText in an iframe and keep the document itself.
With `?embed=1` the editor leaves out its own file management. The `embed.js` helper,
served by every instance, loads files into it and gets them back as ODT, DOCX or PDF;
see [docs/architecture/embed.md](docs/architecture/embed.md).
The host can also set the language, theme and accent color, and switch the AI assistant off.
In embed mode the editor
shows the EdenText logo and a “Powered by EdenText” notice, which the AGPL terms require
to stay ([NOTICE.md](NOTICE.md)) and which only a white-label build under the
[commercial license](LICENSE.commercial.md) leaves out (`VITE_EDENTEXT_ATTRIBUTION=off`).

## Architecture

```mermaid
flowchart TD
  Browser[Browser: local, offline-capable app] --> App[Single app shell and Svelte UI]
  App --> Word[Nthuse Word]
  App --> Spreadsheet[Nthuse Spreadsheet]
  App --> Database[Nthuse Database]
  Word --> Editor[TipTap / ProseMirror editor]
  Editor <--> Document[Structured documents and page layout]
  Document <--> WordStorage[Existing Word local storage]
  Spreadsheet --> Sheet[FortuneSheet React workspace]
  Sheet <--> SheetStorage[Separate workbook storage]
  Database --> SQLite[SQLite WebAssembly]
  SQLite <--> DatabaseStorage[Separate IndexedDB database files]
  App --> PWA[Service worker and offline assets]
```

Nthuse runs all three workspaces in one browser deployment. The existing Word editor
still owns its TipTap model, page layout, ODT/DOCX interchange and document storage.
Spreadsheet mounts FortuneSheet in a React island, and Database runs SQLite WebAssembly
with an isolated IndexedDB catalog. A service worker caches the unified application for
offline use. See the [architecture guides](docs/architecture/) for format and layout
invariants and the [workspace integration notes](docs/architecture/nthuse-workspaces.md)
for storage and reference-project decisions.

## Contributing

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). Merging
requires a signed [CLA](CLA.md), checked automatically on every pull request.

### Contributors

Thanks to everyone who helped — with ideas, bug reports, testing and feedback.
Besides the contributors listed by GitHub, I also want to thank:

Patrick R., [@Deleh](https://github.com/Deleh), [@lukasmwerner](https://github.com/lukasmwerner), [@JinJieBeWater](https://github.com/JinJieBeWater), [@farragoo](https://github.com/farragoo), [@sbvelinga](https://github.com/sbvelinga)

<p>
<a href="https://github.com/stffnb"><img src="https://github.com/stffnb.png?size=96" width="48" alt="@stffnb"/></a>
<a href="https://github.com/Camthalion77"><img src="https://github.com/Camthalion77.png?size=96" width="48" alt="@Camthalion77"/></a>
<a href="https://github.com/ehrensperger-niklas"><img src="https://github.com/ehrensperger-niklas.png?size=96" width="48" alt="@ehrensperger-niklas"/></a>
<a href="https://github.com/farragoo"><img src="https://github.com/farragoo.png?size=96" width="48" alt="@farragoo"/></a>
<a href="https://github.com/blairhoddinott"><img src="https://github.com/blairhoddinott.png?size=96" width="48" alt="@blairhoddinott"/></a>
<a href="https://github.com/Deleh"><img src="https://github.com/Deleh.png?size=96" width="48" alt="@Deleh"/></a>
<a href="https://github.com/lukasmwerner"><img src="https://github.com/lukasmwerner.png?size=96" width="48" alt="@lukasmwerner"/></a>
<a href="https://github.com/JinJieBeWater"><img src="https://github.com/JinJieBeWater.png?size=96" width="48" alt="@JinJieBeWater"/></a>
<a href="https://github.com/sbvelinga"><img src="https://github.com/sbvelinga.png?size=96" width="48" alt="@sbvelinga"/></a>
</p>

<!-- Append each person to the comma-separated list: name or
     [@handle](https://github.com/handle); GitHub users also get an avatar link. -->


## License

Copyright © 2026 Steffen Becker · Made in Germany

[AGPL-3.0](LICENSE), with an additional term under its section 7(b) for embed mode
([NOTICE.md](NOTICE.md)). A [commercial license](LICENSE.commercial.md) is available
for use cases the AGPL does not fit. Bundled fonts and language data keep their
own licenses — see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

*Nthuse is a modified fork of EdenText, originally created by Steffen Becker. The
original project is at [github.com/stffnb/edentext](https://github.com/stffnb/edentext).
Neither project is affiliated with Microsoft or The Document Foundation. `.docx` and
`.odt` are supported for interoperability.*

[^1]: Over the wire, compressed: ~1.0 MB of app code, the rest the spell checker with
    the dictionary for the browser's language and the fonts a page shows; the Greek and
    Ukrainian dictionaries add ~2.5 and ~1.5 MB. Everything else is fetched and kept for
    offline use once it is needed; all fonts, dictionaries and thesauri together are
    ~20 MB, or ~28 MB with the English grammar check.
