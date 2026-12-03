// End-to-end check for the single-site workspaces, persistence, imports, mobile controls and offline routes.
import * as playwright from 'playwright-core';
import initSqlJs from 'sql.js';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ROOT, previewServer } from '../browser.mjs';

const PORT = +(process.env.WORKSPACES_PORT ?? 4185);
const origin = `http://localhost:${PORT}`;
const server = await previewServer(PORT);
const browser = await playwright.chromium.launch({
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH
    ?? (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : playwright.chromium.executablePath()),
  args: ['--no-sandbox'],
});
const context = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  serviceWorkers: 'allow',
});
const page = await context.newPage();
const failures = [];
page.on('pageerror', (error) => failures.push(String(error)));
page.on('console', (message) => {
  if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) failures.push(message.text());
});

function check(condition, label) {
  console.log(`${condition ? '✓' : '✗'} ${label}`);
  if (!condition) failures.push(label);
}

async function waitFor(test, arg, timeout = 10_000) {
  await page.waitForFunction(test, arg, { timeout });
}

async function dispatchTouch(session, type, x, y, id = 1) {
  await session.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: type === 'touchEnd'
      ? []
      : [{ x, y, id, radiusX: 6, radiusY: 6, force: 1 }],
  });
}

async function tapTouch(session, x, y, id = 1) {
  await dispatchTouch(session, 'touchStart', x, y, id);
  await dispatchTouch(session, 'touchEnd', x, y, id);
}

async function readDatabaseCatalog(targetPage = page) {
  return targetPage.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('nthuse-database-local-v1');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains('databases')) { database.close(); resolve([]); return; }
      const read = database.transaction('databases', 'readonly').objectStore('databases').getAll();
      read.onsuccess = () => {
        resolve(read.result.map(({ id, name, updatedAt }) => ({ id, name, updatedAt })));
        database.close();
      };
      read.onerror = () => { database.close(); reject(read.error); };
    };
  }));
}

async function readDatabaseFile(targetPage, id) {
  return targetPage.evaluate((databaseId) => new Promise((resolve, reject) => {
    const request = indexedDB.open('nthuse-database-local-v1');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const read = database.transaction('databases', 'readonly').objectStore('databases').get(databaseId);
      read.onsuccess = () => {
        const stored = read.result;
        if (!stored) { database.close(); resolve(null); return; }
        resolve({
          id: stored.id, name: stored.name, updatedAt: stored.updatedAt,
          bytes: Array.from(stored.bytes),
        });
        database.close();
      };
      read.onerror = () => { database.close(); reject(read.error); };
    };
  }), id);
}

async function seedWordBackupAssets(targetPage) {
  await targetPage.evaluate(async () => {
    const documentId = 'backup-fixture-01';
    const imageKey = 'backupfixtureimage01';
    const imageData = 'data:image/png;base64,iVBORw0KGgo=';
    const word = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Restorable Word fixture' }] },
        { type: 'paragraph', content: [{ type: 'image', attrs: { src: `idb:${imageKey}` } }] },
      ],
    };
    localStorage.setItem(`edentext-doc@${documentId}`, JSON.stringify(word));
    localStorage.setItem(`edentext-doc-name@${documentId}`, 'Backup Word Fixture');
    localStorage.setItem(`edentext-doc-properties@${documentId}`, JSON.stringify({ author: 'Backup test' }));
    localStorage.setItem(`edentext-live@${documentId}`, String(-Date.now()));
    localStorage.setItem('edentext-ai', JSON.stringify({
      enabled: true, provider: 'openai', endpoint: 'https://example.invalid/v1',
      apiKey: 'nthuse-backup-secret-fixture-key', model: 'test-model',
    }));

    const put = (databaseName, storeName, key, value) => new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(storeName);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const database = request.result;
        const transaction = database.transaction(storeName, 'readwrite');
        transaction.objectStore(storeName).put(value, key);
        transaction.oncomplete = () => { database.close(); resolve(); };
        transaction.onerror = () => { database.close(); reject(transaction.error); };
        transaction.onabort = () => { database.close(); reject(transaction.error); };
      };
    });
    await put('edentext-images', 'images', imageKey, imageData);
    await put(`edentext-fonts@${documentId}`, 'fonts', 'current', [{
      family: 'Backup Test Font', weight: 'normal', style: 'normal', data: new Uint8Array([1, 2, 3, 4]),
    }]);
  });
}

async function seedInterruptedRestore(targetPage, unrelatedDatabase) {
  await targetPage.evaluate(async (databaseFixture) => {
    const partialDocumentId = 'restore-interrupted-1';
    const unrelatedDocumentId = 'unrelated-student-1';
    localStorage.setItem(`edentext-doc@${partialDocumentId}`, JSON.stringify({
      type: 'doc', content: [{ type: 'paragraph', content: [] }],
    }));
    localStorage.setItem(`edentext-doc@${unrelatedDocumentId}`, JSON.stringify({
      type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Keep unrelated work' }] }],
    }));
    localStorage.setItem(`edentext-live@${partialDocumentId}`, '-1');
    localStorage.setItem(`edentext-live@${unrelatedDocumentId}`, '-2');
    localStorage.setItem('nthuse-spreadsheet-workbooks-v1', JSON.stringify([
      { id: 'existing-student-workbook', name: 'Existing student workbook', sheets: [], updatedAt: 1 },
      { id: 'workbook-interrupted', name: 'Partial workbook', sheets: [], updatedAt: 2 },
    ]));

    const openStore = (name, storeName, keyPath) => new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(storeName)) {
          request.result.createObjectStore(storeName, keyPath ? { keyPath } : undefined);
        }
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });

    const catalog = await openStore('nthuse-database-local-v1', 'databases');
    const catalogTx = catalog.transaction('databases', 'readwrite');
    catalogTx.objectStore('databases').put({
      ...databaseFixture,
      bytes: Uint8Array.from(databaseFixture.bytes),
    }, databaseFixture.id);
    catalogTx.objectStore('databases').put({
      id: 'database-interrupted', name: 'Partial database', updatedAt: 2, bytes: new Uint8Array([1, 2, 3]),
    }, 'database-interrupted');
    await new Promise((resolve, reject) => {
      catalogTx.oncomplete = resolve;
      catalogTx.onerror = () => reject(catalogTx.error);
      catalogTx.onabort = () => reject(catalogTx.error);
    });
    catalog.close();

    const images = await openStore('edentext-images', 'images');
    const imageTx = images.transaction('images', 'readwrite');
    imageTx.objectStore('images').put('data:image/png;base64,AA==', 'backupinterruptedimage');
    await new Promise((resolve, reject) => {
      imageTx.oncomplete = resolve;
      imageTx.onerror = () => reject(imageTx.error);
      imageTx.onabort = () => reject(imageTx.error);
    });
    images.close();

    const staging = await openStore('nthuse-backup-stage-v1', 'metadata', 'key');
    const plan = {
      word: [{ sourcePath: 'word/documents/00000.json', id: partialDocumentId, name: 'Partial document', images: {}, fontsPath: null }],
      images: [{ path: 'word/images/00000.txt', key: 'backupinterruptedimage' }],
      workbooks: [{ path: 'spreadsheet/workbooks/00000.json', id: 'workbook-interrupted', name: 'Partial workbook' }],
      databases: [{ metadataPath: 'database/projects/00000.json', sqlitePath: 'database/projects/00000.sqlite', id: 'database-interrupted', name: 'Partial database' }],
    };
    const stageTx = staging.transaction('metadata', 'readwrite');
    stageTx.objectStore('metadata').put({ key: 'state', status: 'restoring', plan });
    await new Promise((resolve, reject) => {
      stageTx.oncomplete = resolve;
      stageTx.onerror = () => reject(stageTx.error);
      stageTx.onabort = () => reject(stageTx.error);
    });
    staging.close();
  }, unrelatedDatabase);
}

async function waitForDatabase(predicate, timeout = 10_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (predicate(await readDatabaseCatalog())) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('Timed out waiting for the Nthuse Database IndexedDB catalog.');
}

try {
  await page.goto(origin, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.workspace-card', { timeout: 20_000 });
  check(await page.locator('.recovery-notice').count() === 0,
    'No recovery notice appears when startup finds no interrupted restore');
  check(await page.locator('.workspace-card').count() === 3, 'home screen offers Word, Spreadsheet and Database');
  check((await page.locator('.workspace-card strong').allTextContents()).join('|') === 'Nthuse Word|Nthuse Spreadsheet|Nthuse Database',
    'workspace choices use Nthuse product names');

  const legalPages = [
    ['terms', 'Terms & Conditions'],
    ['privacy', 'Privacy Policy'],
    ['acceptable-use', 'Acceptable Use Policy'],
    ['ai-data', 'AI & Data Notice'],
  ];
  const homeLegalLinks = page.locator('.home-screen nav.legal-links a');
  check(await homeLegalLinks.count() === 4
    && (await homeLegalLinks.evaluateAll((links) => links.map((link) => link.getAttribute('href')).join('|')))
      === '#/terms|#/privacy|#/acceptable-use|#/ai-data',
  'home screen links to all four legal pages');

  for (const width of [320, 360, 390, 430, 1280]) {
    await page.setViewportSize({ width, height: width === 1280 ? 900 : 844 });
    for (const [slug, heading] of legalPages) {
      await page.goto(`${origin}/#/${slug}`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.legal-document #legal-title', { timeout: 15_000 });
      const actualHeading = (await page.locator('#legal-title').innerText()).trim();
      const metrics = await page.evaluate(() => {
        const nav = document.querySelector('.legal-body > nav.legal-links');
        const links = [...(nav?.querySelectorAll('a') ?? [])];
        const bounds = nav?.getBoundingClientRect();
        const contact = document.querySelector('.legal-footer a[href="mailto:amantlempaekae@gmail.com"]');
        const content = document.querySelector('.legal-document');
        return {
          noHorizontalOverflow: document.documentElement.scrollWidth <= window.innerWidth
            && !!content && content.scrollWidth <= content.clientWidth,
          navLinksVisible: links.length === 4 && !!bounds && links.every((link) => {
            const rect = link.getBoundingClientRect();
            const style = getComputedStyle(link);
            return style.display !== 'none' && style.visibility !== 'hidden'
              && rect.width > 0 && rect.height >= 44
              && rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1
              && link.tabIndex >= 0;
          }),
          currentPageMarked: links.filter((link) => link.getAttribute('aria-current') === 'page').length === 1,
          contactVisible: !!contact && contact.getBoundingClientRect().width > 0,
          mainLandmark: !!document.querySelector('main#legal-content'),
        };
      });
      check(actualHeading === heading && metrics.noHorizontalOverflow && metrics.navLinksVisible
        && metrics.currentPageMarked && metrics.contactVisible && metrics.mainLandmark,
      `${heading} route is readable and accessible at ${width}px`);
    }
  }

  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.home-screen nav.legal-links');
  await page.getByRole('link', { name: 'Terms & Conditions', exact: true }).click();
  await page.waitForFunction(() => location.hash === '#/terms');
  await page.locator('.legal-body nav').getByRole('link', { name: 'Privacy Policy', exact: true }).click();
  await page.waitForFunction(() => location.hash === '#/privacy');
  await page.goBack();
  await page.waitForFunction(() => location.hash === '#/terms');
  await page.goBack();
  await page.waitForSelector('.home-screen');
  await page.goForward();
  await page.waitForFunction(() => location.hash === '#/terms');
  await page.goForward();
  await page.waitForFunction(() => location.hash === '#/privacy');
  check(true, 'legal routes support direct navigation and browser back/forward history');
  await page.goto(`${origin}/#/acceptable-use`, { waitUntil: 'domcontentloaded' });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#legal-title');
  check((await page.locator('#legal-title').innerText()).trim() === 'Acceptable Use Policy',
    'a legal hash route loads directly again after refresh');
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.workspace-card');

  // Word still opens inside the existing shell and keeps its own local document storage.
  await page.locator('.workspace-card').nth(0).click();
  await page.waitForSelector('.tiptap', { timeout: 20_000 });
  check(page.url().endsWith('#/word'), 'Word opens at the unified Word route');
  await page.locator('.workspace-bar .legal-menu summary').click();
  check(await page.locator('.workspace-bar .legal-menu nav a').count() === 4,
    'the workspace header exposes all four legal links');
  await page.locator('.workspace-bar .legal-menu nav').getByRole('link', { name: 'AI & Data Notice', exact: true }).click();
  await page.waitForSelector('.legal-document #legal-title');
  await page.goBack();
  await page.waitForSelector('.tiptap', { timeout: 20_000 });
  await page.locator('.logo-btn:visible, .rb-logo-btn:visible').first().click();
  await page.locator('dialog.about[open]').waitFor();
  check(await page.locator('dialog.about nav.legal-links a').count() === 4,
    'the Word About dialog exposes all four legal links');
  await page.locator('dialog.about nav.legal-links').getByRole('link', { name: 'Privacy Policy', exact: true }).click();
  await page.waitForSelector('.legal-document #legal-title');
  await page.goBack();
  await page.waitForSelector('.tiptap', { timeout: 20_000 });
  await page.locator('.tiptap').click();
  await page.keyboard.type('Word workspace regression');
  await waitFor(() => (localStorage.getItem('edentext-doc') ?? '').includes('Word workspace regression'), null, 10_000);
  check(true, 'Word editing continues to autosave through its existing document store');
  check(await page.evaluate(() => localStorage.getItem('nthuse-spreadsheet-workbooks-v1') === null
    && localStorage.getItem('nthuse-database-projects-v1') === null), 'Word storage remains separate from Spreadsheet and Database');

  await page.locator('.qa-btn[aria-label="Settings"]').click();
  await page.locator('dialog[open] .nav-item').first().waitFor();
  const expectedSettingsSections = ['General', 'Editing', 'View', 'Review', 'AI', 'Privacy'];
  const availableSettingsSections = await page.locator('dialog[open] .nav-item span').allTextContents();
  check(availableSettingsSections.join('|') === expectedSettingsSections.join('|'),
    `Word Settings exposes all six sections (${availableSettingsSections.join(', ')})`);
  const inspectSettingsNavigation = () => page.locator('dialog[open] nav').evaluate((nav) => {
    const bounds = nav.getBoundingClientRect();
    const items = [...nav.querySelectorAll('.nav-item')];
    return {
      noHorizontalOverflow: nav.scrollWidth <= nav.clientWidth,
      touchTargetsFit: items.length === 6 && items.every((item) => item.getBoundingClientRect().height >= 44),
      allVisibleWithinBounds: items.length === 6 && items.every((item) => {
        const rect = item.getBoundingClientRect();
        const style = getComputedStyle(item);
        return style.display !== 'none' && style.visibility !== 'hidden'
          && rect.width > 0 && rect.height > 0
          && rect.left >= bounds.left && rect.right <= bounds.right
          && rect.top >= bounds.top && rect.bottom <= bounds.bottom;
      }),
    };
  });
  for (const width of [320, 360, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    const navigationMetrics = await inspectSettingsNavigation();
    check(navigationMetrics.noHorizontalOverflow && navigationMetrics.touchTargetsFit
      && navigationMetrics.allVisibleWithinBounds,
    `Word Settings navigation fits and keeps all six 44px touch targets visible at ${width}px`);
    for (let index = 0; index < expectedSettingsSections.length; index += 1) {
      await page.locator('dialog[open] .nav-item').nth(index).click();
      await waitFor((section) => document.querySelector('dialog[open] .pane h3')?.textContent?.trim() === section,
        expectedSettingsSections[index]);
      const heading = await page.locator('dialog[open] .pane h3').innerText();
      const navStillVisible = (await inspectSettingsNavigation()).allVisibleWithinBounds;
      check(heading === expectedSettingsSections[index] && navStillVisible,
        `Word Settings ${expectedSettingsSections[index]} heading and navigation visibility hold at ${width}px`);
    }
  }
  await page.locator('dialog[open] .nav-item').nth(4).click();
  await waitFor(() => document.querySelector('dialog[open] .pane h3')?.textContent?.trim() === 'AI', null);
  const settingsContentScrolls = await page.locator('dialog[open] .scroll').evaluate((scroll) => {
    const before = scroll.scrollTop;
    scroll.scrollTop = scroll.scrollHeight;
    const moved = scroll.scrollTop > before;
    scroll.scrollTop = before;
    return moved;
  });
  check(settingsContentScrolls, 'Word Settings content remains vertically scrollable at phone width');
  await page.locator('dialog[open] .close').click();
  await page.setViewportSize({ width: 1280, height: 900 });

  // Spreadsheet autosave is separate from the explicit Save confirmation.
  await page.goto(`${origin}/#/spreadsheet`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.fortune-container', { timeout: 30_000 });
  check(await page.locator('.fortune-sheet-canvas').count() > 0, 'FortuneSheet workbook mounts inside Nthuse');
  await waitFor(() => JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]').length > 0, null, 10_000);
  await waitFor(() => document.querySelector('[data-testid="automatic-save-state"]')?.dataset.saveState === 'current', null, 10_000);
  check((await page.locator('.automatic-save-desktop').textContent()).startsWith('Automatic storage: Changes stored automatically'),
    'Spreadsheet retains the detailed automatic-storage status on desktop');
  check(await page.locator('[data-testid="manual-save-state"]').innerText() === 'Not saved manually',
    'automatic storage does not show a manual Saved confirmation');
  check(await page.locator('[data-testid="save-location"]').innerText() === 'This device → Nthuse → Spreadsheets',
    'Spreadsheet names its actual browser-storage location');
  check((await page.locator('.save-reopen-hint').innerText()).includes('Open a saved spreadsheet'),
    'Spreadsheet explains how to reopen saved work');

  await page.setViewportSize({ width: 390, height: 844 });
  const summaryCanvas = page.locator('.fortune-sheet-canvas').last();
  const summaryRect = await summaryCanvas.boundingBox();
  if (!summaryRect) throw new Error('FortuneSheet canvas is not visible at phone size');
  await page.mouse.click(summaryRect.x + 80, summaryRect.y + 30);
  await page.keyboard.type('6000');
  await page.keyboard.press('Enter');
  await waitFor(() => document.querySelector('.fortune-name-box')?.innerText === 'A2', null);
  await waitFor(() => {
    const records = JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]');
    const cell = records[0]?.sheets?.[0]?.celldata?.find((item) => item.r === 0 && item.c === 0);
    return Number(cell?.v?.v) === 6000;
  }, null, 10_000);
  check(true, 'First A1 value is stored before the next cell is edited');
  await page.keyboard.type('6000');
  await page.keyboard.press('Enter');
  await waitFor(() => document.querySelector('.fortune-name-box')?.innerText === 'A3', null);
  await page.keyboard.type('=SUM(A1:A2)');
  await page.keyboard.press('Enter');
  await waitFor(() => document.querySelector('.fortune-name-box')?.innerText === 'A4', null);
  await page.keyboard.press('ArrowUp');
  await waitFor(() => document.querySelector('#luckysheet-functionbox-cell')?.textContent?.trim() === '=SUM(A1:A2)', null);
  try {
    await waitFor(() => {
      const records = JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]');
      const cell = records[0]?.sheets?.[0]?.celldata?.find((item) => item.r === 2 && item.c === 0);
      return cell?.v?.f === '=SUM(A1:A2)' && cell.v.v === 12000;
    }, null);
  } catch (error) {
    const debug = await page.evaluate(() => {
      const records = JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]');
      return {
        saveState: document.querySelector('[data-testid="automatic-save-state"]')?.dataset.saveState,
        selectedCell: document.querySelector('.fortune-name-box')?.textContent,
        formulaBar: document.querySelector('#luckysheet-functionbox-cell')?.textContent,
        workbooks: records.map((book) => ({
          id: book.id,
          name: book.name,
          sheets: book.sheets?.map((sheet) => ({
            name: sheet.name,
            a1: sheet.celldata?.find((cell) => cell.r === 0 && cell.c === 0),
            a2: sheet.celldata?.find((cell) => cell.r === 1 && cell.c === 0),
            a3: sheet.celldata?.find((cell) => cell.r === 2 && cell.c === 0),
          })),
        })),
      };
    });
    console.error('Spreadsheet formula persistence diagnostic:', JSON.stringify(debug, null, 2));
    throw error;
  }
  await waitFor(() => {
    const summary = document.querySelector('.luckysheet-sheet-selection-calInfo')?.textContent ?? '';
    return summary.includes('Sum: 12000.00') || summary.includes('Sum: 1万2000.00');
  }, null);
  const phoneSelectionSummary = await page.locator('.luckysheet-sheet-selection-calInfo').innerText();
  check(phoneSelectionSummary.includes('12000.00') && !phoneSelectionSummary.includes('万'),
    'mobile Spreadsheet selection summary uses ordinary English number formatting for SUM');
  const summaryFormula = await page.evaluate(() => {
    const records = JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]');
    return records[0]?.sheets?.[0]?.celldata?.find((item) => item.r === 2 && item.c === 0)?.v;
  });
  check(summaryFormula?.f === '=SUM(A1:A2)' && summaryFormula?.v === 12000,
    'mobile selection-summary formatting does not alter the stored SUM formula or result');
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await waitFor(() => JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]').length >= 2, null, 10_000);

  const workbookName = 'A1 persistence regression';
  const cellValue = 'Nthuse A1 reload value';
  await page.locator('input[aria-label="Spreadsheet name"]').fill(workbookName);
  await waitFor((expected) => {
    const records = JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]');
    return records.some((item) => item.name === expected);
  }, workbookName);
  check(await page.locator('[data-testid="manual-save-state"]').innerText() === 'Not saved manually',
    'renaming a workbook is automatically stored without a manual confirmation');

  const canvas = page.locator('.fortune-sheet-canvas').last();
  const rect = await canvas.boundingBox();
  if (!rect) throw new Error('FortuneSheet canvas is not visible');
  await page.mouse.click(rect.x + 80, rect.y + 30);
  await page.keyboard.type(cellValue);
  await page.keyboard.press('Enter');
  await waitFor(
    () => document.querySelector('.fortune-name-box')?.innerText?.trim() === 'A2',
    null,
    10_000
  );
  check(true, 'Cell edit commits and selection moves from A1 to A2');

  await waitFor(() => document.querySelector('[data-testid="automatic-save-state"]')?.dataset.saveState === 'saving', null, 10_000);
  check(true, 'Spreadsheet displays an automatic-saving status while a cell edit is pending');
  await waitFor(({ expectedName, expectedValue }) => {
    if (document.querySelector('[data-testid="automatic-save-state"]')?.dataset.saveState !== 'current') return false;
    const records = JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]');
    const workbook = records.find((item) => item.name === expectedName);
    const cell = workbook?.sheets?.[0]?.celldata?.find((item) => item.r === 0 && item.c === 0);
    return cell?.v?.v === expectedValue;
  }, { expectedName: workbookName, expectedValue: cellValue });
  check(true, 'exact A1 content is present in browser storage after automatic save');
  check(await page.locator('[data-testid="manual-save-state"]').innerText() === 'Not saved manually',
    'automatic saving leaves the manual-save state unconfirmed');

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await waitFor(() => document.querySelector('[data-testid="manual-save-state"]')?.textContent?.trim() === 'Saved', null, 10_000);
  check(true, 'explicit Spreadsheet Save shows Saved only after localStorage write succeeds');

  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.fortune-container', { timeout: 30_000 });
  await waitFor((expected) => document.querySelector('input[aria-label="Spreadsheet name"]')?.value === expected,
    workbookName);
  const restoredCanvas = page.locator('.fortune-sheet-canvas').last();
  const restoredRect = await restoredCanvas.boundingBox();
  if (!restoredRect) throw new Error('FortuneSheet canvas is not visible after reload');
  await page.mouse.click(restoredRect.x + 80, restoredRect.y + 30);
  await waitFor((expected) => document.querySelector('#luckysheet-functionbox-cell')?.textContent?.trim() === expected,
    cellValue);
  check(true, 'A1 exact-value regression: edit, wait for confirmed save, full-page reload, and read A1');

  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.workspace-card', { timeout: 20_000 });
  await page.evaluate((expectedName) => {
    const key = 'nthuse-spreadsheet-workbooks-v1';
    const records = JSON.parse(localStorage.getItem(key) ?? '[]');
    const workbook = records.find((item) => item.name === expectedName);
    if (!workbook?.sheets?.[0]) throw new Error('Saved spreadsheet fixture is missing');
    const sheet = workbook.sheets[0];
    sheet.celldata = (sheet.celldata ?? []).filter((cell) => !(cell.c === 0 && cell.r < 3));
    sheet.celldata.push(
      { r: 0, c: 0, v: { v: 1, m: '1' } },
      { r: 1, c: 0, v: { v: 2, m: '2', f: '=A1+1' } },
    );
    localStorage.setItem(key, JSON.stringify(records));
  }, workbookName);
  await page.goto(`${origin}/#/spreadsheet`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.fortune-container', { timeout: 30_000 });
  const fillCanvas = page.locator('.fortune-sheet-canvas').last();
  const fillCanvasRect = await fillCanvas.boundingBox();
  if (!fillCanvasRect) throw new Error('FortuneSheet canvas is not visible for formula fill');
  await page.mouse.click(fillCanvasRect.x + 80, fillCanvasRect.y + 30);
  await page.keyboard.press('ArrowDown');
  await waitFor(() => document.querySelector('#luckysheet-functionbox-cell')?.textContent?.trim() === '=A1+1', null);
  const fillContextMenuPrevented = await page.evaluate(() => {
    const fillHandle = document.querySelector('.luckysheet-cs-fillhandle');
    if (!(fillHandle instanceof HTMLElement)) throw new Error('FortuneSheet fill handle is not visible');
    const handleRect = fillHandle.getBoundingClientRect();
    const menuEvent = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: handleRect.left + handleRect.width / 2,
      clientY: handleRect.top + handleRect.height / 2,
    });
    fillHandle.dispatchEvent(menuEvent);
    return menuEvent.defaultPrevented;
  });
  check(fillContextMenuPrevented, 'Spreadsheet blocks a fill-handle context menu without suppressing sheet menus generally');

  const desktopFillHandleTarget = await page.locator('.luckysheet-cs-fillhandle').evaluate((handle) => {
    const style = getComputedStyle(handle, '::before');
    return style.content !== 'none' && style.position === 'absolute' && style.pointerEvents === 'auto';
  });
  check(!desktopFillHandleTarget, 'Desktop pointer keeps the original fill-handle mouse target');

  await page.setViewportSize({ width: 390, height: 844 });
  const touchSession = await page.context().newCDPSession(page);
  await touchSession.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  try {
    check(await page.evaluate(() => matchMedia('(hover: none) and (pointer: coarse)').matches),
      'Touch emulation activates the mobile fill-handle target');
    const touchTarget = await page.evaluate(() => {
      const handle = document.querySelector('.luckysheet-cs-fillhandle');
      if (!(handle instanceof HTMLElement)) return null;
      const rect = handle.getBoundingClientRect();
      const x = rect.left + 11;
      const y = rect.top + 11;
      return {
        x,
        y,
        outsideVisibleHandle: x > rect.right && y > rect.bottom,
        hitsHandle: document.elementFromPoint(x, y) === handle,
      };
    });
    check(touchTarget?.outsideVisibleHandle === true && touchTarget.hitsHandle,
      'Expanded fill-handle touch area remains hittable outside the visible handle despite parent overflow');
    if (!touchTarget?.hitsHandle) throw new Error('Expanded fill-handle touch target is clipped or not hittable');
    const touchStartY = touchTarget.y;
    const selectionHeight = await page.locator('.luckysheet-cs-fillhandle').evaluate((handle) =>
      handle.parentElement?.getBoundingClientRect().height ?? 0);
    await touchSession.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: touchTarget.x, y: touchStartY, id: 17, radiusX: 6, radiusY: 6, force: 1 }],
    });
    await touchSession.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: touchTarget.x, y: touchStartY + selectionHeight * 1.5, id: 17, radiusX: 6, radiusY: 6, force: 1 }],
    });
    await touchSession.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await waitFor(({ expectedName }) => {
      const records = JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]');
      const workbook = records.find((item) => item.name === expectedName);
      const filledCell = workbook?.sheets?.[0]?.celldata?.find((cell) => cell.r === 2 && cell.c === 0);
      return filledCell?.v?.f === '=A2+1';
    }, { expectedName: workbookName });
    check(true, 'A real touchscreen drag from the expanded fill-handle target autofills a formula');
  } finally {
    await touchSession.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await touchSession.detach();
  }
  const filledFormula = await page.evaluate((expectedName) => {
    const records = JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]');
    const workbook = records.find((item) => item.name === expectedName);
    return workbook?.sheets?.[0]?.celldata?.find((cell) => cell.r === 2 && cell.c === 0)?.v?.f;
  }, workbookName);
  check(filledFormula === '=A2+1', 'Android-style touch fill copies and adjusts the formula into the cell below');

  await page.evaluate((expectedName) => {
    const key = 'nthuse-spreadsheet-workbooks-v1';
    const records = JSON.parse(localStorage.getItem(key) ?? '[]');
    const workbook = records.find((item) => item.name === expectedName);
    const sheet = workbook?.sheets?.[0];
    if (!sheet) throw new Error('Saved spreadsheet fixture is missing');
    sheet.celldata = [];
    for (let r = 0; r < 11; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        if (r === 10 && c === 0) continue;
        const value = r === 0 && c === 0
          ? { v: 5, m: '5' }
          : r === 1 && c === 0
            ? { v: 6, m: '6', f: '=A1+1' }
            : r === 9 && c === 0
              ? { v: 42, m: '42' }
              : { v: r * 10 + c + 1, m: String(r * 10 + c + 1) };
        sheet.celldata.push({ r, c, v: value });
      }
    }
    sheet.config = { ...(sheet.config ?? {}), borderInfo: [] };
    localStorage.setItem(key, JSON.stringify(records));
  }, workbookName);
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.fortune-container', { timeout: 30_000 });
  await page.setViewportSize({ width: 390, height: 844 });
  await waitFor((expected) => document.querySelector('input[aria-label="Spreadsheet name"]')?.value === expected,
    workbookName);
  await waitFor(() => document.querySelector('[data-testid="automatic-save-state"]')?.dataset.saveState === 'current', null);

  const rangeTouchSession = await page.context().newCDPSession(page);
  await rangeTouchSession.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  try {
    const gridOrigin = await page.locator('.fortune-cell-area').evaluate((area) => {
      const rect = area.getBoundingClientRect();
      return { x: rect.left, y: rect.top };
    });
    const cellPoint = (column, row) => ({
      x: gridOrigin.x + 36.5 + column * 73,
      y: gridOrigin.y + 10 + row * 20,
    });
    const a1 = cellPoint(0, 0);
    const selectByTouchDrag = async (column, row) => {
      const endpoint = cellPoint(column, row);
      await dispatchTouch(rangeTouchSession, 'touchStart', a1.x, a1.y);
      await page.waitForTimeout(220);
      await dispatchTouch(rangeTouchSession, 'touchMove', endpoint.x, endpoint.y);
      await dispatchTouch(rangeTouchSession, 'touchEnd', endpoint.x, endpoint.y);
    };
    const waitForName = async (start, end = start) => {
      try {
        await waitFor(({ first, last }) => {
          const name = document.querySelector('.fortune-name-box')?.textContent ?? '';
          return name.includes(first) && name.includes(last);
        }, { first: start, last: end });
      } catch (error) {
        const actual = await page.locator('.fortune-name-box').textContent();
        const bounds = await page.locator('.luckysheet-cell-selected').boundingBox();
        throw new Error(`Expected spreadsheet range ${start}:${end}, got ${actual}; selection bounds: ${JSON.stringify(bounds)}; ${error}`);
      }
    };
    const storedValues = () => page.evaluate((expectedName) => {
      const records = JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]');
      const sheet = records.find((item) => item.name === expectedName)?.sheets?.[0];
      return (sheet?.celldata ?? [])
        .map(({ r, c, v }) => [r, c, v?.v, v?.f ?? null])
        .sort((left, right) => left[0] - right[0] || left[1] - right[1]);
    }, workbookName);
    const originalValues = await storedValues();

    await tapTouch(rangeTouchSession, a1.x, a1.y);
    await waitForName('A1');
    check(true, 'Android-style single-cell touch selects A1');

    await selectByTouchDrag(2, 0);
    await waitForName('A1', 'C1');
    check(true, 'Android-style finger drag selects the horizontal range A1:C1');
    const horizontalSelection = await page.locator('.luckysheet-cell-selected').boundingBox();
    check(!!horizontalSelection && horizontalSelection.width > 200 && horizontalSelection.height < 30,
      'Horizontal touch selection visibly highlights three cells without extending to another row');

    await selectByTouchDrag(0, 8);
    await waitForName('A1', 'A9');
    check(true, 'Android-style finger drag selects the vertical range A1:A9');
    const verticalSelection = await page.locator('.luckysheet-cell-selected').boundingBox();
    check(!!verticalSelection && verticalSelection.width < 90 && verticalSelection.height > 150,
      'Vertical touch selection visibly highlights nine cells without extending to another column');

    await selectByTouchDrag(2, 8);
    await waitForName('A1', 'C9');
    const rectangularSelection = await page.locator('.luckysheet-cell-selected').boundingBox();
    check(!!rectangularSelection && rectangularSelection.width > 200 && rectangularSelection.height > 150,
      'Android-style finger drag visibly selects the full rectangular range A1:C9');
    check(JSON.stringify(await storedValues()) === JSON.stringify(originalValues),
      'Ordinary touch range selection preserves every original cell value and formula');

    const rangeBeforeBorderMenu = await page.locator('.fortune-name-box').innerText();
    const moreButton = await page.getByRole('button', { name: 'More', exact: true }).boundingBox();
    if (!moreButton) throw new Error('Spreadsheet More button is not visible at 390px');
    await tapTouch(rangeTouchSession, moreButton.x + moreButton.width / 2, moreButton.y + moreButton.height / 2);
    const borderButton = await page.getByRole('button', { name: 'Border: Dropdown' }).boundingBox();
    if (!borderButton) throw new Error('Spreadsheet Border dropdown is not visible at 390px');
    await tapTouch(rangeTouchSession, borderButton.x + borderButton.width / 2, borderButton.y + borderButton.height / 2);
    const allBorders = page.getByText('All borders', { exact: true });
    await allBorders.waitFor({ state: 'visible', timeout: 5_000 });
    check(await page.locator('.fortune-name-box').innerText() === rangeBeforeBorderMenu,
      'Opening the mobile Border menu keeps the selected range active');
    const allBordersBox = await allBorders.boundingBox();
    if (!allBordersBox) throw new Error('All borders option is not visible');
    await tapTouch(rangeTouchSession, allBordersBox.x + allBordersBox.width / 2, allBordersBox.y + allBordersBox.height / 2);
    await allBorders.waitFor({ state: 'hidden', timeout: 5_000 });
    await waitFor((expectedName) => {
      const records = JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]');
      const borderInfo = records.find((item) => item.name === expectedName)?.sheets?.[0]?.config?.borderInfo ?? [];
      return borderInfo.some((entry) => entry.borderType === 'border-all'
        && entry.rangeType === 'range'
        && entry.range?.some((range) => range.row?.[0] === 0 && range.row?.[1] === 8
          && range.column?.[0] === 0 && range.column?.[1] === 2));
    }, workbookName);
    const appliedBorderRange = await page.evaluate((expectedName) => {
      const records = JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]');
      const borderInfo = records.find((item) => item.name === expectedName)?.sheets?.[0]?.config?.borderInfo ?? [];
      return borderInfo.filter((entry) => entry.borderType === 'border-all').map((entry) => entry.range);
    }, workbookName);
    check(appliedBorderRange.length === 1
      && appliedBorderRange[0]?.length === 1
      && appliedBorderRange[0][0]?.row?.[0] === 0
      && appliedBorderRange[0][0]?.row?.[1] === 8
      && appliedBorderRange[0][0]?.column?.[0] === 0
      && appliedBorderRange[0][0]?.column?.[1] === 2,
    'All Borders stores a border range for A1:C9 only, leaving outside cells unaffected');
    check(JSON.stringify(await storedValues()) === JSON.stringify(originalValues),
      'Applying All Borders preserves the selected cells’ original values and formula');

    const numericSource = cellPoint(0, 9);
    await tapTouch(rangeTouchSession, numericSource.x, numericSource.y);
    await waitForName('A10');
    const fillHandle = await page.locator('.luckysheet-cs-fillhandle').boundingBox();
    if (!fillHandle) throw new Error('FortuneSheet fill handle is not visible for numeric fill');
    const fillStart = { x: fillHandle.x + 11, y: fillHandle.y + 11 };
    const fillHeight = await page.locator('.luckysheet-cs-fillhandle').evaluate((handle) =>
      handle.parentElement?.getBoundingClientRect().height ?? 0);
    const fillEnd = { x: fillStart.x, y: fillStart.y + fillHeight * 1.5 };
    await dispatchTouch(rangeTouchSession, 'touchStart', fillStart.x, fillStart.y, 3);
    await dispatchTouch(rangeTouchSession, 'touchMove', fillEnd.x, fillEnd.y, 3);
    await dispatchTouch(rangeTouchSession, 'touchEnd', fillEnd.x, fillEnd.y, 3);
    try {
      await waitFor((expectedName) => {
        const records = JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]');
        const cell = records.find((item) => item.name === expectedName)?.sheets?.[0]?.celldata
          ?.find((item) => item.r === 10 && item.c === 0);
        return cell?.v?.v === 42;
      }, workbookName);
    } catch (error) {
      const current = await page.evaluate(({ expectedName, fillStart: start, fillEnd: end }) => {
        const records = JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]');
        const sheet = records.find((item) => item.name === expectedName)?.sheets?.[0];
        return {
          target: sheet?.celldata?.find((item) => item.r === 10 && item.c === 0),
          source: sheet?.celldata?.find((item) => item.r === 9 && item.c === 0),
          range: document.querySelector('.fortune-name-box')?.textContent,
          hit: document.elementFromPoint(start.x, start.y)?.className,
          fillStart: start,
          fillEnd: end,
        };
      }, { expectedName: workbookName, fillStart, fillEnd });
      throw new Error(`Numeric fill did not complete: ${JSON.stringify(current)}; ${error}`);
    }
    check(true, 'Android-style fill-handle touch copies a numeric value into the cell below');

    const beforeScroll = await page.locator('.fortune-cell-area').evaluate((area) => ({
      left: area.scrollLeft,
      top: area.scrollTop,
    }));
    const scrollPoint = await page.locator('.fortune-cell-area').evaluate((area) => {
      const rect = area.getBoundingClientRect();
      return { x: Math.min(window.innerWidth - 30, rect.left + 230), y: rect.top + 260 };
    });
    await dispatchTouch(rangeTouchSession, 'touchStart', scrollPoint.x, scrollPoint.y, 4);
    await dispatchTouch(rangeTouchSession, 'touchMove', scrollPoint.x, scrollPoint.y - 90, 4);
    await dispatchTouch(rangeTouchSession, 'touchEnd', scrollPoint.x, scrollPoint.y - 90, 4);
    await page.waitForTimeout(100);
    const afterVerticalScroll = await page.locator('.fortune-cell-area').evaluate((area) => area.scrollTop);
    await dispatchTouch(rangeTouchSession, 'touchStart', scrollPoint.x, scrollPoint.y, 5);
    await dispatchTouch(rangeTouchSession, 'touchMove', scrollPoint.x - 90, scrollPoint.y, 5);
    await dispatchTouch(rangeTouchSession, 'touchEnd', scrollPoint.x - 90, scrollPoint.y, 5);
    await page.waitForTimeout(100);
    const afterHorizontalScroll = await page.locator('.fortune-cell-area').evaluate((area) => area.scrollLeft);
    check(afterVerticalScroll > beforeScroll.top && afterHorizontalScroll > beforeScroll.left,
      'Quick vertical and horizontal finger swipes continue to scroll the spreadsheet');
  } finally {
    await rangeTouchSession.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await rangeTouchSession.detach();
  }

  await page.getByRole('button', { name: 'New', exact: true }).click();
  await waitFor(() => JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]').length >= 2, null, 10_000);
  await page.locator('select[aria-label="Open a saved spreadsheet"]').selectOption({ label: workbookName });
  await waitFor((expected) => document.querySelector('input[aria-label="Spreadsheet name"]')?.value === expected, workbookName);
  check(await page.locator('.fortune-sheet-canvas').count() > 0, 'saved workbook reopens from the saved-spreadsheet menu');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Object.defineProperty(window, '__nthuseOriginalSetItem', { value: original, configurable: true });
    Storage.prototype.setItem = function (key, value) {
      if (key === 'nthuse-spreadsheet-workbooks-v1') throw new DOMException('Save failure test', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await waitFor(() => document.querySelector('[data-testid="manual-save-state"]')?.textContent?.trim() === 'Save failed', null, 10_000);
  check(true, 'Spreadsheet storage failure displays Save failed and not Saved');
  check((await page.locator('.automatic-save-mobile').textContent()) === 'Save failed',
    'phone status displays a compact automatic-save failure message');
  await page.evaluate(() => {
    Storage.prototype.setItem = window.__nthuseOriginalSetItem;
    delete window.__nthuseOriginalSetItem;
  });
  await page.setViewportSize({ width: 1400, height: 1000 });

  const fixture = resolve(ROOT, 'packages/fortune-excel/test/fixtures/xls_preview.xlsx');
  await page.locator('.spreadsheet-workspace input[type="file"]').first().setInputFiles(fixture);
  await waitFor(() => document.querySelector('input[aria-label="Spreadsheet name"]')?.value === 'xls_preview', null, 20_000);
  check(await page.locator('[role="alert"].spreadsheet-feedback').count() === 0, 'FortuneExcel XLSX import completes without an error');
  await waitFor(() => JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]')
    .some((item) => item.name === 'xls_preview' && item.sheets?.[0]?.name === 'Feuille1'), null, 10_000);
  const importedXlsxStored = await page.evaluate(() => JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]')
    .find((item) => item.name === 'xls_preview'));
  check(importedXlsxStored?.sheets?.[0]?.name === 'Feuille1' && importedXlsxStored?.sheets?.[0]?.celldata?.some((cell) => cell.r === 1 && cell.c === 1 && cell.v?.v === '552150'),
    'XLSX import retains the original sheet name and a source cell value');
  const xlsxDownloadPromise = page.waitForEvent('download', { timeout: 20_000 });
  await page.getByRole('button', { name: 'Download .xlsx', exact: true }).click();
  const xlsxDownload = await xlsxDownloadPromise;
  check(xlsxDownload.suggestedFilename().toLowerCase().endsWith('.xlsx'), 'Spreadsheet downloads an XLSX copy through the browser');
  const csvDownloadPromise = page.waitForEvent('download', { timeout: 20_000 });
  await page.getByRole('button', { name: 'Download .csv', exact: true }).click();
  const csvDownload = await csvDownloadPromise;
  check(csvDownload.suggestedFilename().toLowerCase().endsWith('.csv'), 'Spreadsheet keeps CSV download available');

  const csvBuffer = Buffer.from('\uFEFFName,Note\r\n"Moagi, Keneilwe","She said ""yes"""\r\nTebogo,"Two lines\r\nin one cell"\r\n');
  await page.locator('.spreadsheet-workspace input[type="file"]').first().setInputFiles({
    name: 'quoted-import.csv', mimeType: 'text/csv', buffer: csvBuffer,
  });
  await waitFor(() => document.querySelector('input[aria-label="Spreadsheet name"]')?.value === 'quoted-import', null, 20_000);
  await waitFor(() => JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]')
    .some((item) => item.name === 'quoted-import' && item.sheets?.[0]?.celldata?.some((cell) => cell.r === 1 && cell.c === 0 && cell.v?.v === 'Moagi, Keneilwe')),
  null, 20_000);
  const csvCells = await page.evaluate(() => JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]')
    .find((item) => item.name === 'quoted-import')?.sheets?.[0]?.celldata);
  const importedCellText = (cell) => cell?.v?.v ?? cell?.v?.ct?.s?.map((part) => part.v).join('');
  check(importedCellText(csvCells?.find((cell) => cell.r === 1 && cell.c === 1)) === 'She said "yes"'
    && importedCellText(csvCells?.find((cell) => cell.r === 2 && cell.c === 1)) === 'Two lines\r\nin one cell',
  'CSV import retains quoted commas, escaped quotes and multiline cells');
  const previousName = await page.locator('input[aria-label="Spreadsheet name"]').inputValue();
  const previousValue = await page.evaluate(() => JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]')
    .find((item) => item.name === 'quoted-import')?.sheets?.[0]?.celldata);
  await page.locator('.spreadsheet-workspace input[type="file"]').first().setInputFiles({
    name: 'invalid.csv', mimeType: 'text/csv', buffer: Buffer.from('Name,"unfinished'),
  });
  await page.waitForSelector('[role="alert"].spreadsheet-feedback');
  check(await page.locator('input[aria-label="Spreadsheet name"]').inputValue() === previousName
    && JSON.stringify(await page.evaluate(() => JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]').find((item) => item.name === 'quoted-import')?.sheets?.[0]?.celldata)) === JSON.stringify(previousValue),
  'invalid CSV reports an error and leaves the current/imported data intact');

  await page.locator('.spreadsheet-workspace input[type="file"]').first().setInputFiles({
    name: 'oversize.csv', mimeType: 'text/csv', buffer: Buffer.alloc(20 * 1024 * 1024 + 1),
  });
  await page.waitForFunction(() => document.querySelector('[role="alert"].spreadsheet-feedback')?.textContent?.includes('larger than 20 MB'));
  check(await page.locator('input[aria-label="Spreadsheet name"]').inputValue() === previousName,
    'large-file guard rejects over-20-MB imports without replacing the open workbook');

  await page.setViewportSize({ width: 390, height: 844 });
  check((await page.locator('.automatic-save-mobile').textContent()) === 'Saved',
    'Spreadsheet uses a compact automatic Saved status on phones');
  check(await page.locator('[data-testid="automatic-save-state"] .visually-hidden').textContent() === 'Automatic storage: Changes stored automatically',
    'compact save status retains its full accessible explanation');
  check(await page.locator('[data-testid="manual-save-state"]').innerText() === 'Not saved manually',
    'compact automatic status remains distinct from manual Save confirmation');
  const phoneSaveDetailsFit = await page.locator('.save-details').evaluate((details) => {
    const bounds = details.getBoundingClientRect();
    return details.scrollWidth <= details.clientWidth
      && [...details.children].every((child) => {
        const childBounds = child.getBoundingClientRect();
        return childBounds.left >= bounds.left - 1 && childBounds.right <= bounds.right + 1;
      });
  });
  check(phoneSaveDetailsFit, 'Spreadsheet save details fit the phone toolbar without horizontal overflow');
  const phoneButtonsFit = await page.locator('.file-actions button').evaluateAll((buttons) => buttons.every((button) => {
    const box = button.getBoundingClientRect();
    return box.width >= 40 && box.left >= 0 && box.right <= window.innerWidth + 1;
  }));
  check(phoneButtonsFit, 'Spreadsheet download and sharing controls fit a phone viewport with touch-sized targets');
  const phoneCanvas = await page.locator('.fortune-sheet-canvas').last().boundingBox();
  if (!phoneCanvas) throw new Error('Spreadsheet canvas is not visible at phone size');
  await page.mouse.click(phoneCanvas.x + 80, phoneCanvas.y + 30);
  await page.keyboard.type('Phone edit');
  await page.keyboard.press('Enter');
  await waitFor(() => document.querySelector('[data-testid="automatic-save-state"]')?.dataset.saveState === 'saving', null, 10_000);
  check((await page.locator('.automatic-save-mobile').textContent()) === 'Saving…',
    'phone status displays a compact automatic-saving message');
  await waitFor(() => document.querySelector('[data-testid="automatic-save-state"]')?.dataset.saveState === 'current', null, 10_000);
  check((await page.locator('.automatic-save-mobile').textContent()) === 'Saved',
    'phone status displays a compact automatic-saved message');
  check(true, 'Spreadsheet cell editing and automatic storage work at phone size');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async ({ files }) => { window.__nthuseShareName = files?.[0]?.name; } });
  });
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await waitFor(() => window.__nthuseShareName?.endsWith('.xlsx'), null, 20_000);
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]').some((item) => item.name === 'quoted-import')),
    'native file sharing exports a copy and keeps the editable workbook in Nthuse storage');

  // Context menu mobile layout: right-click at phone size should produce a centred fixed menu.
  for (const phoneWidth of [320, 360, 390, 430]) {
    await page.setViewportSize({ width: phoneWidth, height: 844 });
    const canvas = page.locator('.fortune-sheet-canvas').last();
    const canvasBox = await canvas.boundingBox();
    if (!canvasBox) throw new Error(`FortuneSheet canvas not visible at ${phoneWidth}px`);
    await page.mouse.click(canvasBox.x + canvasBox.width / 2, canvasBox.y + canvasBox.height / 2, { button: 'right' });
    await page.waitForSelector('.fortune-context-menu', { timeout: 5_000 });
    const menuLayout = await page.locator('.fortune-context-menu').evaluate((menu, vw) => {
      const rect = menu.getBoundingClientRect();
      const style = getComputedStyle(menu);
      const viewportTop = window.visualViewport?.offsetTop ?? 0;
      const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
      return {
        position: style.position,
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
        viewportWidth: vw,
        viewportTop,
        viewportHeight,
        fitsViewport: rect.left >= 0 && rect.right <= vw + 1,
        fitsVertically: rect.top >= viewportTop - 1 && rect.bottom <= viewportTop + viewportHeight + 1,
        centredX: Math.abs((rect.left + rect.right) / 2 - vw / 2) < 1,
        centredY: Math.abs((rect.top + rect.bottom) / 2 - (viewportTop + viewportHeight / 2)) < 1,
        fixedContainingBlockAncestors: (() => {
          const ancestors = [];
          for (let ancestor = menu.parentElement; ancestor; ancestor = ancestor.parentElement) {
            const ancestorStyle = getComputedStyle(ancestor);
            const values = {
              transform: ancestorStyle.transform,
              perspective: ancestorStyle.perspective,
              filter: ancestorStyle.filter,
              backdropFilter: ancestorStyle.backdropFilter,
              contain: ancestorStyle.contain,
              contentVisibility: ancestorStyle.contentVisibility,
              willChange: ancestorStyle.willChange,
            };
            if (values.transform !== 'none' || values.perspective !== 'none'
              || values.filter !== 'none' || values.backdropFilter !== 'none'
              || values.contain !== 'none' || values.contentVisibility === 'auto'
              || /(?:transform|perspective|filter|backdrop-filter|contain)/.test(values.willChange)) {
              ancestors.push({ className: ancestor.className, ...values });
            }
          }
          return ancestors;
        })(),
      };
    }, phoneWidth);
    check(menuLayout.fitsViewport,
      `Spreadsheet context menu stays within the viewport at ${phoneWidth}px (left=${menuLayout.left.toFixed(0)}, right=${menuLayout.right.toFixed(0)})`);
    check(menuLayout.position === 'fixed' && menuLayout.centredX && menuLayout.centredY,
      `Spreadsheet context menu is centred in the viewport at ${phoneWidth}px`);
    check(menuLayout.fitsVertically && menuLayout.fixedContainingBlockAncestors.length === 0,
      `Spreadsheet context menu fits vertically and has no fixed-position containing-block ancestor at ${phoneWidth}px`);
    // The menu's sheet backdrop handles outside clicks.
    await page.locator('.fortune-popover-backdrop').click({ position: { x: 1, y: 1 }, force: true });
    await page.waitForFunction(() => !document.querySelector('.fortune-context-menu'), { timeout: 2_000 });
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('button', { name: 'Border: Dropdown' }).click();
  await page.getByText('All borders', { exact: true }).waitFor({ state: 'visible', timeout: 5_000 });
  const borderMenuUnaffected = await page.evaluate(() => {
    const option = [...document.querySelectorAll('.fortune-toolbar-menu-line')]
      .find((item) => item.textContent?.trim() === 'All borders');
    const popup = option?.closest('.fortune-toolbar-combo-popup');
    const rect = option?.getBoundingClientRect();
    return !!option && !!popup && !!rect
      && !option.closest('.fortune-context-menu')
      && document.querySelectorAll('.fortune-context-menu').length === 0
      && getComputedStyle(popup).position === 'absolute'
      && getComputedStyle(popup).maxWidth !== '300px'
      && rect.left >= 0 && rect.right <= window.innerWidth;
  });
  check(borderMenuUnaffected, 'Mobile Border dropdown opens outside the large context-menu selector and fits the viewport');
  if (!borderMenuUnaffected) throw new Error('Mobile Border dropdown is clipped or affected by context-menu CSS');
  await page.getByText('All borders', { exact: true }).click();
  await page.getByText('All borders', { exact: true }).waitFor({ state: 'hidden', timeout: 5_000 });
  check(true, 'Mobile Border dropdown remains usable and accepts a selection');

  const menuTouchSession = await page.context().newCDPSession(page);
  await menuTouchSession.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  try {
    await page.locator('.fortune-cell-area').scrollIntoViewIfNeeded();
    const menuCell = await page.locator('.fortune-cell-area').evaluate((area) => {
      const rect = area.getBoundingClientRect();
      for (let y = Math.max(0, Math.ceil(rect.top + 8)); y < Math.min(innerHeight, rect.bottom); y += 8) {
        for (let x = Math.max(0, Math.ceil(rect.left + 8)); x < Math.min(innerWidth, rect.right); x += 8) {
          const target = document.elementFromPoint(x, y);
          if (target?.closest('.fortune-cell-area') === area) return { x, y };
        }
      }
      throw new Error('No visible spreadsheet cell is available for the long-press test');
    });
    check(true, 'Long-press test point hits a visible spreadsheet cell');
    const openContextMenuByLongPress = async () => {
      await dispatchTouch(menuTouchSession, 'touchStart', menuCell.x, menuCell.y, 7);
      await page.waitForTimeout(700);
      await page.evaluate(({ x, y }) => {
        const target = document.elementFromPoint(x, y);
        if (!target?.closest('.fortune-cell-area')) {
          throw new Error('Long-press point no longer targets a spreadsheet cell');
        }
        target.dispatchEvent(new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          button: 2,
          clientX: x,
          clientY: y,
        }));
      }, menuCell);
      await page.waitForSelector('.fortune-context-menu', { timeout: 5_000 });
      await dispatchTouch(menuTouchSession, 'touchEnd', menuCell.x, menuCell.y, 7);
      await page.waitForSelector('.fortune-context-menu', { state: 'visible', timeout: 2_000 });
    };

    await openContextMenuByLongPress();
    check(true, 'A held touchscreen gesture opens the context menu when a contextmenu event fires');
    const outsideTap = await page.locator('.fortune-popover-backdrop').boundingBox();
    if (!outsideTap) throw new Error('Spreadsheet context-menu backdrop is not visible');
    await tapTouch(menuTouchSession, outsideTap.x + 5, outsideTap.y + 5, 8);
    await page.waitForFunction(() => !document.querySelector('.fortune-context-menu'), { timeout: 2_000 });
    check(true, 'A deliberate outside touch dismisses the spreadsheet context menu');

    await openContextMenuByLongPress();
    const copyOption = page.locator('.fortune-context-menu').getByText('Copy', { exact: true });
    const copyBounds = await copyOption.boundingBox();
    if (!copyBounds) throw new Error('Spreadsheet context-menu Copy action is not visible');
    await tapTouch(menuTouchSession, copyBounds.x + copyBounds.width / 2, copyBounds.y + copyBounds.height / 2, 9);
    await page.waitForFunction(() => !document.querySelector('.fortune-context-menu'), { timeout: 2_000 });
    check(true, 'Choosing a context-menu action closes the spreadsheet context menu');
  } finally {
    await menuTouchSession.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await menuTouchSession.detach();
  }

  // The local database model and workspace operate independently from Word and Spreadsheet.
  await page.goto(`${origin}/#/database`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.database-workspace', { timeout: 20_000 });
  await waitForDatabase((items) => items.length > 0);
  await waitFor(() => document.querySelector('[data-testid="database-auto-state"]')?.textContent === 'Changes stored automatically', null, 10_000);
  check((await page.locator('.object-item[data-object-kind="table"]').count()) === 0,
    'A fresh Database workspace opens with no demonstration tables or records');
  const blankDatabaseName = await page.locator('select[aria-label="Open a saved database project"] option:checked').innerText();
  check(blankDatabaseName === 'Database', 'First use creates and opens a clean blank database project');
  check((await page.locator('.database-save-status').innerText()).includes('This device → Nthuse → Database'),
    'Database shows its separate browser-storage location');
  check(await page.locator('[data-testid="database-manual-state"]').innerText() === 'Not saved manually',
    'Database autosave does not display a manual Saved confirmation');

  await page.getByLabel('New table name').fill('StudentNotes');
  await page.getByRole('button', { name: 'Create table', exact: true }).click();
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await page.getByRole('button', { name: 'Design View', exact: true }).click();
  await page.getByLabel('New field name').fill('Note');
  await page.getByRole('button', { name: 'Add field', exact: true }).click();
  await page.getByRole('button', { name: 'Datasheet View', exact: true }).click();
  await page.getByRole('button', { name: 'Add record', exact: true }).click();
  await page.locator('dialog.record-dialog').getByLabel('Note').fill('My first database record');
  await page.locator('dialog.record-dialog').getByRole('button', { name: 'Add record', exact: true }).click();
  await page.getByText('My first database record', { exact: true }).waitFor();
  await waitFor(() => document.querySelector('[data-testid="database-auto-state"]')?.textContent === 'Changes stored automatically', null, 10_000);
  const studentDatabaseId = await page.locator('select[aria-label="Open a saved database project"]').inputValue();
  await page.locator('.database-name-control input').fill('BGCSE Practice Library');
  await page.getByRole('button', { name: 'Rename', exact: true }).click();
  await waitForDatabase((items) => items.some((item) => item.id === studentDatabaseId && item.name === 'BGCSE Practice Library'));
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.database-workspace', { timeout: 20_000 });
  await page.locator('select[aria-label="Open a saved database project"]').selectOption(studentDatabaseId);
  await page.locator('.object-item[data-object-kind="table"]').filter({ hasText: 'StudentNotes' }).click();
  check(await page.locator('.record-table tbody').innerText().then((text) => text.includes('My first database record')),
    'Student-created tables and records survive reload in a database named like the old example');

  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Open learning example', exact: true }).click();
  await page.locator('.object-item[data-object-kind="table"]').filter({ hasText: 'Students' }).waitFor();
  const learningExampleId = await page.locator('select[aria-label="Open a saved database project"]').inputValue();
  check((await page.locator('.object-item[data-object-kind="table"]').count()) === 3,
    'The optional demonstration project is created explicitly as a test fixture');
  check(await page.locator('.studio-open-tabs .studio-tab').count() === 1
    && await page.locator('.studio-tab-open').innerText() === 'Students',
  'Explicit learning example opens its Students table in an Access-style work tab');

  const oldExampleBytes = await readDatabaseFile(page, learningExampleId);
  const sameNamedStudentBytes = await readDatabaseFile(page, studentDatabaseId);
  await page.evaluate(() => localStorage.removeItem('nthuse-database-last-open-v1'));
  check(await page.evaluate(() => localStorage.getItem('nthuse-database-last-open-v1')) === null,
    'Upgrade fixture removes the remembered active database ID');
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.database-workspace', { timeout: 20_000 });
  await page.waitForSelector('[data-testid="database-auto-state"]', { timeout: 20_000 });
  await waitForDatabase((items) => items.some((item) => item.id === studentDatabaseId)
    && items.some((item) => item.id === learningExampleId));
  const upgradeDefaultId = await page.locator('select[aria-label="Open a saved database project"]').inputValue();
  const upgradeDefaultTableCount = await page.locator('.object-item[data-object-kind="table"]').count();
  check(upgradeDefaultId !== learningExampleId && upgradeDefaultId !== studentDatabaseId && upgradeDefaultTableCount === 0,
    `An older installation without a remembered selection upgrades into a clean blank database (active ${upgradeDefaultId}; student ${studentDatabaseId}; example ${learningExampleId}; tables ${upgradeDefaultTableCount})`);
  await page.locator('select[aria-label="Open a saved database project"]').selectOption({ value: studentDatabaseId });
  await page.locator('.object-item[data-object-kind="table"]').filter({ hasText: 'StudentNotes' }).click();
  check(await page.locator('.record-table tbody').innerText().then((text) => text.includes('My first database record')),
    'The same-named student database and its records remain accessible after upgrade');
  await page.locator('select[aria-label="Open a saved database project"]').selectOption({ value: learningExampleId });
  await page.locator('.object-item[data-object-kind="table"]').filter({ hasText: 'Students' }).waitFor();
  check((await page.locator('.object-item[data-object-kind="table"]').count()) === 3,
    'The previously saved learning example remains available after upgrade');
  const preservedExampleBytes = await readDatabaseFile(page, learningExampleId);
  const preservedStudentBytes = await readDatabaseFile(page, studentDatabaseId);
  check(preservedExampleBytes.bytes.join(',') === oldExampleBytes.bytes.join(',')
    && preservedStudentBytes.bytes.join(',') === sameNamedStudentBytes.bytes.join(','),
  'Upgrade leaves both the old example and the same-named student database bytes unchanged');

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await waitFor(() => document.querySelector('[data-testid="database-manual-state"]')?.textContent?.trim() === 'Saved', null, 10_000);
  check(true, 'Database manual Save confirms only after its namespaced storage write');

  await page.getByRole('button', { name: 'External Data', exact: true }).click();
  await page.locator('input[aria-label="Import CSV file"]').setInputFiles(resolve(ROOT, 'public/samples/countries.csv'));
  await page.waitForFunction(() => document.querySelector('.database-message')?.textContent?.includes('6 records imported from countries.csv'));
  await page.locator('.object-item[data-object-kind="table"]').filter({ hasText: 'countries' }).click();
  check(await page.locator('.record-table tbody tr').count() === 6
    && (await page.locator('.record-table tbody').innerText()).includes('Gaborone'),
  'Database imports a real CSV file as a SQLite table with its sample country records');
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await page.getByRole('button', { name: 'Add record', exact: true }).click();
  await page.locator('dialog.record-dialog').getByLabel('Country').fill('Eswatini');
  await page.locator('dialog.record-dialog').getByLabel('Code').fill('SZ');
  await page.locator('dialog.record-dialog').getByLabel('Capital').fill('Mbabane');
  await page.locator('dialog.record-dialog').getByLabel('Region').fill('Southern Africa');
  await page.locator('dialog.record-dialog').getByRole('button', { name: 'Add record', exact: true }).click();
  await page.getByText('Eswatini', { exact: true }).waitFor();
  check(true, 'Database adds a new record to the imported country file and stores it in SQLite');
  await page.getByRole('button', { name: 'External Data', exact: true }).click();
  const countriesCsvDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Current table CSV', exact: true }).click();
  check((await countriesCsvDownload).suggestedFilename() === 'countries.csv', 'Database exports the active datasheet as a CSV copy');

  await page.getByRole('button', { name: 'Queries', exact: true }).click();
  await page.getByLabel('Open saved query').selectOption({ label: 'Enrolments with student and course' });
  await waitFor(() => document.querySelector('[data-testid="query-result-count"]')?.textContent?.includes('3 matching records'));
  check((await page.locator('.query-tool .record-table tbody').innerText()).includes('Keneilwe Moagi')
    && (await page.locator('.query-tool .record-table tbody').innerText()).includes('Computer Studies'),
  'Database saved join query returns real student and course records from SQLite');
  const criterion = page.locator('.criterion-row').first();
  await criterion.locator('select').nth(0).selectOption({ label: 'Students.StudentName' });
  await criterion.locator('input').fill('Keneilwe Moagi');
  await page.getByRole('button', { name: 'Run query', exact: true }).click();
  await page.waitForTimeout(300);
  check(await page.locator('[data-testid="query-result-count"]').innerText() === '2 matching records',
    'Database query selects a field, filters by criteria and returns a matching record');
  await page.getByLabel('Save query as').fill('Filtered student join');
  await page.getByRole('button', { name: 'Save query', exact: true }).click();
  await page.getByLabel('Open saved query').selectOption({ label: 'Enrolments with student and course' });
  await page.getByLabel('Open saved query').selectOption({ label: 'Filtered student join' });
  await page.waitForTimeout(300);
  check(await page.locator('[data-testid="query-result-count"]').innerText() === '2 matching records',
    'Database saves and reopens a visual query with its join and criteria');

  await page.getByLabel('Query starting table').selectOption({ label: 'Students' });
  const studentCriterion = page.locator('.criterion-row').first();
  await studentCriterion.locator('select').nth(0).selectOption({ label: 'Students.Class' });
  await studentCriterion.locator('select').nth(1).selectOption('equals');
  await studentCriterion.locator('input').fill('Form 4A');
  await page.getByRole('button', { name: 'Run query', exact: true }).click();
  await page.waitForTimeout(300);
  check(await page.locator('[data-testid="query-result-count"]').innerText() === '1 matching records',
    'Database executes a single-table query for a form source');
  await page.getByLabel('Save query as').fill('Form 4 students');
  await page.getByRole('button', { name: 'Save query', exact: true }).click();

  await page.getByRole('button', { name: 'Forms', exact: true }).click();
  await page.getByRole('button', { name: 'Design a form', exact: true }).click();
  await page.getByLabel('Form name').fill('Enrolment entry');
  await page.getByLabel('Form table').selectOption({ label: 'Enrolments' });
  await page.getByRole('button', { name: 'Save form design', exact: true }).click();
  await page.getByLabel('StudentID').fill('999');
  await page.getByLabel('CourseID').fill('1');
  await page.getByLabel('EnrolledOn').fill('2026-04-10T09:00');
  await page.locator('.form-tool .record-form').getByRole('button', { name: 'Save record' }).click();
  await page.waitForFunction(() => document.querySelector('.database-error')?.textContent?.includes('Choose an existing Students record'));
  check(true, 'Database relationship rejects an enrolment for a missing student');
  await page.getByLabel('StudentID').fill('3');
  await page.locator('.form-tool .record-form').getByRole('button', { name: 'Save record' }).click();
  await page.waitForFunction(() => document.querySelector('.database-message')?.textContent === 'Record added.');
  check(true, 'Database form validates and adds a record with a valid foreign key');

  await page.getByRole('button', { name: 'Design a form', exact: true }).click();
  await page.getByLabel('Form name').fill('Form 4 student entry');
  await page.getByLabel('Form source query').selectOption({ label: 'Form 4 students' });
  await page.getByRole('button', { name: 'Save form design', exact: true }).click();
  check(await page.getByLabel('Open form record').locator('option').count() === 2,
    'Database query-based form lists only records returned by its source query');
  await page.getByLabel('StudentName').fill('Lorato Molefe');
  await page.getByLabel('Class').fill('Form 4A');
  await page.locator('.form-tool .record-form').getByRole('button', { name: 'Save record' }).click();
  await page.waitForFunction(() => document.querySelector('.database-message')?.textContent === 'Record added.');
  check(true, 'Database enters a record through a query-based form');

  await page.getByRole('button', { name: 'Relationships', exact: true }).click();
  check(await page.locator('.erd-canvas .erd-relation').count() === 2
    && (await page.locator('.erd-canvas').innerText()).includes('foreign key enforced by SQLite'),
  'Database displays its one-to-many relationships and integrity rules');
  await page.getByRole('button', { name: 'Reports', exact: true }).click();
  await page.getByLabel('Report source query').selectOption({ label: 'Enrolments with student and course' });
  await page.getByRole('button', { name: 'Preview report', exact: true }).click();
  await page.locator('.print-report').waitFor();
  check((await page.locator('.print-report').innerText()).includes('Computer Studies'), 'Database report previews rows from a saved join query');
  await page.getByLabel('Group report by').selectOption({ label: 'Courses.CourseName' });
  await page.getByLabel('Sort report by').selectOption({ label: 'Enrolments.EnrolledOn' });
  await page.getByLabel('Report name').fill('Course enrolment report');
  await page.getByLabel('Report title').fill('Enrolments by course');
  await page.getByRole('button', { name: 'Save report design', exact: true }).click();
  await page.getByLabel('Open saved report').selectOption({ label: 'Course enrolment report' });
  check((await page.locator('.print-report').innerText()).includes('Computer Studies'), 'Database saves and reopens its grouped report design');
  await page.setViewportSize({ width: 390, height: 844 });
  const reportDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export PDF', exact: true }).click();
  const reportPdf = await reportDownload;
  const reportPdfBytes = await readFile(await reportPdf.path());
  const reportPdfSource = reportPdfBytes.toString('latin1');
  await page.setViewportSize({ width: 1280, height: 900 });
  check(reportPdf.suggestedFilename().endsWith('.pdf'), 'Database report export uses a PDF filename');
  const pdfPageCount = (reportPdfSource.match(/\/Type\s*\/Page\b/g) ?? []).length;
  check(reportPdfSource.startsWith('%PDF-') && pdfPageCount > 0 && reportPdfBytes.length > 10_000,
    `Database exports a rendered A4 report PDF (${pdfPageCount} pages, ${reportPdfBytes.length} bytes)`);
  await page.evaluate(() => { window.__nthusePrintCalled = false; window.print = () => { window.__nthusePrintCalled = true; }; });
  await page.getByRole('button', { name: 'Print', exact: true }).click();
  check(await page.evaluate(() => window.__nthusePrintCalled), 'Database report opens the browser print/PDF flow');

  const longReportCsv = `Entry,Description\n${Array.from({ length: 100 }, (_, index) => `${index + 1},Long report row ${index + 1}`).join('\n')}`;
  await page.getByRole('button', { name: 'External Data', exact: true }).click();
  await page.locator('input[aria-label="Import CSV file"]').setInputFiles({
    name: 'LongReport.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(longReportCsv),
  });
  await page.waitForFunction(() => document.querySelector('.database-message')?.textContent?.includes('100 records imported from LongReport.csv'));
  await waitFor(() => document.querySelector('[data-testid="database-auto-state"]')?.textContent === 'Changes stored automatically', null, 10_000);
  await page.getByRole('button', { name: 'Reports', exact: true }).click();
  await page.getByLabel('Report source query').selectOption({ label: 'Use a table' });
  await page.getByLabel('Report source table').selectOption({ label: 'LongReport' });
  await page.getByLabel('Group report by').selectOption({ label: 'No grouping' });
  await page.getByLabel('Sort report by').selectOption({ label: 'Source order' });
  await page.getByLabel('Report total field').selectOption({ label: 'No total' });
  await page.getByRole('button', { name: 'Preview report', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.report-save-row span')?.textContent?.includes('100 SQLite rows in preview'));
  const longReportDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export PDF', exact: true }).click();
  const longReportPdf = await longReportDownload;
  const longReportPdfBytes = await readFile(await longReportPdf.path());
  const longReportPdfSource = longReportPdfBytes.toString('latin1');
  const longReportPageCount = (longReportPdfSource.match(/\/Type\s*\/Page\b/g) ?? []).length;
  check(longReportPdfSource.startsWith('%PDF-') && longReportPageCount > 1,
    `Database long reports automatically continue across A4 pages (${longReportPageCount} pages)`);

  await page.getByRole('button', { name: 'Tables', exact: true }).click();
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'New database', exact: true }).click();
  await page.getByLabel('New table name').fill('Practice');
  await page.getByRole('button', { name: 'Create table', exact: true }).click();
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await page.getByRole('button', { name: 'Design View', exact: true }).click();
  await page.getByLabel('New field name').fill('Candidate');
  await page.getByLabel('Required', { exact: true }).check();
  await page.getByRole('button', { name: 'Add field', exact: true }).click();
  check(await page.getByLabel('Rename Candidate').count() === 1,
    'Database creates a table and adds a required field');
  await page.getByRole('button', { name: 'Datasheet View', exact: true }).click();
  await page.getByRole('button', { name: 'Add record', exact: true }).click();
  await page.locator('dialog.record-dialog').getByLabel('Candidate').fill('Mpho Kgosidintsi');
  await page.locator('dialog.record-dialog').getByRole('button', { name: 'Add record', exact: true }).click();
  await page.getByText('Mpho Kgosidintsi', { exact: true }).waitFor();
  check(true, 'Database creates a record through a touch-usable data-entry form');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.locator('dialog.record-dialog').getByLabel('Candidate').fill('Mpho K.');
  await page.locator('dialog.record-dialog').getByRole('button', { name: 'Update record', exact: true }).click();
  await page.getByText('Mpho K.', { exact: true }).waitFor();
  check(true, 'Database edits an existing record');
  await page.getByRole('button', { name: 'Delete table', exact: true }).click();
  await page.locator('.confirm-dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  check(await page.locator('.object-item[data-object-kind="table"]').filter({ hasText: 'Practice' }).count() === 0,
    'Database requires confirmation then deletes a table');
  check(await page.evaluate(() => localStorage.getItem('nthuse-spreadsheet-workbooks-v1') !== null
    && localStorage.getItem('edentext-doc')?.includes('Word workspace regression')),
  'Database writes do not overwrite Spreadsheet or Word storage');

  await page.getByLabel('Open a saved database project').selectOption({ value: learningExampleId });
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await waitFor(() => document.querySelector('[data-testid="database-manual-state"]')?.textContent?.trim() === 'Saved', null, 10_000);
  await waitForDatabase((items) => items.some((item) => item.id === learningExampleId));

  await page.getByRole('button', { name: 'External Data', exact: true }).click();
  const databaseDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Database .sqlite', exact: true }).click();
  const sqliteFile = await (await databaseDownload).path();
  await page.locator('input[aria-label="Import SQLite database"]').setInputFiles(sqliteFile);
  await page.waitForFunction(() => document.querySelector('.database-message')?.textContent?.includes('imported as a SQLite database'));
  await page.getByRole('button', { name: 'Tables', exact: true }).click();
  await page.locator('.object-item[data-object-kind="table"]').filter({ hasText: 'Enrolments' }).click();
  check(await page.locator('.record-table tbody tr').count() === 4,
    'Database exports and reimports the SQLite file with its relationships, query metadata and records');

  await page.setViewportSize({ width: 390, height: 844 });
  const databasePhoneFits = await page.evaluate(() => {
    const tabs = document.querySelector('.studio-ribbon-tabs');
    const ribbon = document.querySelector('.studio-ribbon');
    const titlebarButtons = [...document.querySelectorAll('.studio-titlebar button')];
    const ribbonButtons = [...document.querySelectorAll('.studio-ribbon button')];
    const tabButtons = [...document.querySelectorAll('.studio-ribbon-tabs button')];
    const canScrollLastControlIntoView = (scroller, lastControl) => {
      if (!scroller || !lastControl) return false;
      const previousScrollLeft = scroller.scrollLeft;
      scroller.scrollLeft = scroller.scrollWidth;
      const scrollerBox = scroller.getBoundingClientRect();
      const controlBox = lastControl.getBoundingClientRect();
      const reachable = scroller.scrollWidth > scroller.clientWidth
        && ['auto', 'scroll'].includes(getComputedStyle(scroller).overflowX)
        && controlBox.left >= scrollerBox.left - 1
        && controlBox.right <= scrollerBox.right + 1;
      scroller.scrollLeft = previousScrollLeft;
      return reachable;
    };
    const titlebarControlsVisible = titlebarButtons.every((button) => {
      const box = button.getBoundingClientRect();
      return box.width >= 40 && box.left >= 0 && box.right <= window.innerWidth + 1;
    });
    const ribbonCommandsUsable = ribbonButtons.every((button) => button.getBoundingClientRect().height >= 40);
    const tabsUsable = tabButtons.every((button) => button.getBoundingClientRect().height >= 38);
    return document.documentElement.scrollWidth <= window.innerWidth
      && titlebarControlsVisible
      && ribbonCommandsUsable
      && tabsUsable
      && canScrollLastControlIntoView(tabs, tabButtons.at(-1))
      && canScrollLastControlIntoView(ribbon, ribbonButtons.at(-1));
  });
  check(databasePhoneFits, 'Database navigation and project controls fit a phone viewport');

  await page.locator('.studio-ribbon-tabs').getByRole('button', { name: 'Home', exact: true }).click();
  await page.locator('.studio-ribbon').getByRole('button', { name: 'New record', exact: true }).click();
  const phoneRecordDialog = page.locator('dialog.record-dialog');
  await phoneRecordDialog.waitFor({ state: 'visible' });
  const recordDialogLayersCorrectly = await page.evaluate(() => {
    const dialog = document.querySelector('dialog.record-dialog');
    const ribbon = document.querySelector('.studio-ribbon-tabs');
    if (!(dialog instanceof HTMLDialogElement) || !(ribbon instanceof HTMLElement) || !dialog.matches(':modal')) return false;
    const dialogRect = dialog.getBoundingClientRect();
    const ribbonRect = ribbon.getBoundingClientRect();
    const left = Math.max(dialogRect.left, ribbonRect.left);
    const right = Math.min(dialogRect.right, ribbonRect.right);
    const top = Math.max(dialogRect.top, ribbonRect.top);
    const bottom = Math.min(dialogRect.bottom, ribbonRect.bottom);
    if (left >= right || top >= bottom) return false;
    const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    return hit === dialog || dialog.contains(hit);
  });
  check(recordDialogLayersCorrectly, 'New Record modal and backdrop appear above the mobile Database ribbon');
  await phoneRecordDialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await phoneRecordDialog.waitFor({ state: 'detached' });

  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.database-workspace', { timeout: 20_000 });
  await page.locator('select[aria-label="Open a saved database project"]').selectOption({ value: learningExampleId });
  await page.getByRole('button', { name: 'Tables', exact: true }).click();
  await page.locator('.object-item[data-object-kind="table"]').filter({ hasText: 'Enrolments' }).click();
  check(await page.locator('.record-table tbody tr').count() === 4,
    'Database reopens the saved project and its four enrolment records after a page reload');
  check(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)), 'production service worker controls the unified site');

  await seedWordBackupAssets(page);
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.workspace-card', { timeout: 20_000 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Backup & Restore' }).click();
  const backupDialog = page.locator('.backup-dialog');
  await backupDialog.waitFor({ state: 'visible' });
  await page.waitForFunction(() => {
    const input = document.querySelector('.backup-dialog input[type="file"]');
    return input instanceof HTMLInputElement && !input.disabled;
  });
  const mobileDialogFits = await page.evaluate(() => {
    const bounds = document.querySelector('.backup-dialog')?.getBoundingClientRect();
    return !!bounds && bounds.width <= innerWidth && bounds.left >= 0 && bounds.right <= innerWidth + 1
      && document.documentElement.scrollWidth <= innerWidth;
  });
  check(mobileDialogFits, 'Backup and Restore controls fit a 390 × 844 phone viewport');
  await page.evaluate(() => Object.defineProperty(window, 'showSaveFilePicker', { configurable: true, value: undefined }));
  const backupDownloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Create backup', exact: true }).click();
  const backupDownload = await backupDownloadPromise;
  const backupPath = await backupDownload.path();
  const backupBytes = await readFile(backupPath);
  check(backupDownload.suggestedFilename().endsWith('.zip') && backupBytes.length > 1000,
    'Backup UI downloads a non-empty ZIP archive on the bounded-memory fallback');

  const archiveEntries = unzipSync(new Uint8Array(backupBytes));
  const manifest = JSON.parse(strFromU8(archiveEntries['manifest.json']));
  const allArchiveText = Buffer.concat(Object.values(archiveEntries).map((entry) => Buffer.from(entry)));
  check(manifest.format === 'nthuse-unified-backup' && manifest.version === 1,
    'Backup ZIP contains the supported versioned manifest');
  check(manifest.workspaces.word >= 2 && manifest.workspaces.spreadsheet >= 2 && manifest.workspaces.database >= 2,
    'One backup includes multiple saved Word documents, workbooks and Database projects');
  check(!allArchiveText.includes(Buffer.from('nthuse-backup-secret-fixture-key')),
    'Backup archive excludes the configured AI API key');
  check(manifest.entries.some((entry) => entry.kind === 'image')
    && manifest.entries.some((entry) => entry.kind === 'fonts'),
  'Backup archive includes Word image bytes and embedded font data');

  const restoreContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    serviceWorkers: 'allow',
  });
  const restorePage = await restoreContext.newPage();
  restorePage.on('pageerror', (error) => failures.push(`restore context: ${String(error)}`));
  await restorePage.goto(origin, { waitUntil: 'load' });
  await restorePage.waitForSelector('.workspace-card', { timeout: 20_000 });
  check(await restorePage.evaluate(() => localStorage.getItem('nthuse-spreadsheet-workbooks-v1') === null
    && !Object.keys(localStorage).some((key) => /^edentext-doc(?:@.+)?$/.test(key))),
  'Fresh browser context starts without source Word or Spreadsheet work');
  await restorePage.getByRole('button', { name: 'Backup & Restore' }).click();
  const restoreInput = restorePage.locator('.backup-dialog input[type="file"]');
  await restorePage.waitForFunction(() => {
    const input = document.querySelector('.backup-dialog input[type="file"]');
    return input instanceof HTMLInputElement && !input.disabled;
  });
  await restoreInput.setInputFiles(backupPath);
  await restorePage.locator('.message.success').waitFor({ timeout: 60_000 });
  const restoredCounts = await restorePage.evaluate(() => ({
    word: Object.keys(localStorage).filter((key) => key.startsWith('edentext-live@')).filter((key) => {
      const id = key.slice('edentext-live@'.length);
      return localStorage.getItem(id ? `edentext-doc@${id}` : 'edentext-doc') !== null;
    }).length,
    spreadsheets: JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]'),
  }));
  const restoredDatabaseCatalog = await restorePage.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('nthuse-database-local-v1');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const read = database.transaction('databases', 'readonly').objectStore('databases').getAll();
      read.onsuccess = () => {
        resolve(read.result.map(({ id, name, updatedAt, bytes }) => ({
          id, name, updatedAt, bytes: Array.from(bytes),
        })));
        database.close();
      };
      read.onerror = () => { database.close(); reject(read.error); };
    };
  }));
  check(restoredCounts.word === manifest.workspaces.word
    && restoredCounts.spreadsheets.length === manifest.workspaces.spreadsheet
    && restoredDatabaseCatalog.length === manifest.workspaces.database,
  'Fresh-context restore recreates all three workspace inventories');
  const restoredWordAssets = await restorePage.evaluate(async () => {
    const documentIds = Object.keys(localStorage)
      .filter((key) => key.startsWith('edentext-live@restore-')
        && localStorage.getItem(`edentext-doc@${key.slice('edentext-live@'.length)}`))
      .map((key) => key.slice('edentext-live@'.length));
    const fixtureId = documentIds.find((id) => localStorage.getItem(`edentext-doc-name@${id}`) === 'Backup Word Fixture');
    if (!fixtureId) return { fixture: false };
    const document = JSON.parse(localStorage.getItem(`edentext-doc@${fixtureId}`));
    const imageKey = document.content.flatMap((node) => node.content ?? [])
      .map((node) => node.attrs?.src).find((src) => typeof src === 'string' && src.startsWith('idb:'))?.slice(4);
    const read = (databaseName, storeName, key) => new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(storeName)) { database.close(); resolve(undefined); return; }
        const get = database.transaction(storeName, 'readonly').objectStore(storeName).get(key);
        get.onsuccess = () => { database.close(); resolve(get.result); };
        get.onerror = () => { database.close(); reject(get.error); };
      };
    });
    const image = imageKey ? await read('edentext-images', 'images', imageKey) : undefined;
    const fonts = await read(`edentext-fonts@${fixtureId}`, 'fonts', 'current');
    return {
      fixture: document.content.some((node) => node.content?.some((child) => child.text === 'Restorable Word fixture')),
      properties: JSON.parse(localStorage.getItem(`edentext-doc-properties@${fixtureId}`) ?? 'null'),
      image: typeof image === 'string' && image.startsWith('data:image/png'),
      font: fonts?.[0]?.family === 'Backup Test Font' && [...fonts[0].data].join(',') === '1,2,3,4',
    };
  });
  const hasSpreadsheetFormula = restoredCounts.spreadsheets.some((workbook) => workbook.sheets.some((sheet) =>
    (sheet.celldata ?? []).some((cell) => cell.v?.f === '=SUM(A1:A2)')));
  check(restoredWordAssets.fixture && restoredWordAssets.properties?.author === 'Backup test'
    && restoredWordAssets.image && restoredWordAssets.font,
  'Word round trip preserves document content, metadata, IndexedDB image and embedded font');
  check(hasSpreadsheetFormula, 'Spreadsheet round trip preserves a workbook formula');

  const SQL = await initSqlJs({
    locateFile: (filename) => resolve(ROOT, 'node_modules/sql.js/dist', filename),
  });
  const restoredDatabaseContent = restoredDatabaseCatalog.map((stored) => {
    const database = new SQL.Database(Uint8Array.from(stored.bytes));
    try {
      const rows = database.exec(`SELECT payload FROM "__nthuse_workspace" WHERE key = 'main'`);
      const project = JSON.parse(rows[0].values[0][0]);
      const count = (table) => Number(database.exec(`SELECT COUNT(*) FROM "${table.replaceAll('"', '""')}"`)[0].values[0][0]);
      const recordCount = project.tables.reduce((total, table) => total + count(table.name), 0);
      return {
        id: project.id,
        name: project.name,
        records: recordCount,
        relationships: project.relationships.length,
        queries: count('__nthuse_saved_queries'),
        forms: count('__nthuse_forms'),
        reports: count('__nthuse_reports'),
      };
    } finally {
      database.close();
    }
  });
  check(restoredDatabaseContent.every((project) => project.id === restoredDatabaseCatalog.find((item) => item.name === project.name)?.id)
    && restoredDatabaseContent.some((project) => project.records > 0 && project.relationships > 0
      && project.queries > 0 && project.forms > 0 && project.reports > 0),
  'Database round trip preserves SQLite records, project IDs, relationships, queries, forms and reports');

  const existingDatabaseFiles = new Map(restoredDatabaseCatalog.map((stored) => [stored.id, stored.bytes]));
  await restorePage.evaluate(() => {
    const wordId = 'existing-student-work';
    localStorage.setItem(`edentext-doc@${wordId}`, JSON.stringify({
      type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Keep existing work' }] }],
    }));
    localStorage.setItem(`edentext-doc-name@${wordId}`, 'Existing student document');
    localStorage.setItem(`edentext-live@${wordId}`, String(-Date.now()));
    const key = 'nthuse-spreadsheet-workbooks-v1';
    const workbooks = JSON.parse(localStorage.getItem(key) ?? '[]');
    workbooks.push({
      id: 'existing-student-workbook', name: 'Existing student spreadsheet',
      sheets: [{ name: 'Student', celldata: [{ r: 0, c: 0, v: { v: 'Keep this cell' } }] }],
      updatedAt: Date.now(),
    });
    localStorage.setItem(key, JSON.stringify(workbooks));
  });
  await restoreInput.setInputFiles(backupPath);
  await restorePage.locator('.message.success').waitFor({ timeout: 60_000 });
  const additiveResult = await restorePage.evaluate(() => ({
    word: Object.keys(localStorage).filter((key) => key.startsWith('edentext-live@')).filter((key) => {
      const id = key.slice('edentext-live@'.length);
      return localStorage.getItem(id ? `edentext-doc@${id}` : 'edentext-doc') !== null;
    }).length,
    workbooks: JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]'),
    sentinelDocument: localStorage.getItem('edentext-doc@existing-student-work')?.includes('Keep existing work'),
    sentinelWorkbook: JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]')
      .find((workbook) => workbook.id === 'existing-student-workbook')?.sheets?.[0]?.celldata?.[0]?.v?.v === 'Keep this cell',
  }));
  const additiveDatabases = await restorePage.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('nthuse-database-local-v1');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const read = database.transaction('databases', 'readonly').objectStore('databases').getAll();
      read.onsuccess = () => {
        resolve(read.result.map(({ id, name, bytes }) => ({ id, name, bytes: Array.from(bytes) })));
        database.close();
      };
      read.onerror = () => { database.close(); reject(read.error); };
    };
  }));
  const preservedDatabaseFiles = [...existingDatabaseFiles].every(([id, bytes]) =>
    additiveDatabases.find((item) => item.id === id)?.bytes.join(',') === bytes.join(','));
  const restoredWordNames = await restorePage.evaluate(() => Object.keys(localStorage)
    .filter((key) => key.startsWith('edentext-live@restore-'))
    .map((key) => localStorage.getItem(`edentext-doc-name@${key.slice('edentext-live@'.length)}`)));
  check(additiveResult.word === manifest.workspaces.word * 2 + 1
    && additiveResult.workbooks.length === manifest.workspaces.spreadsheet * 2 + 1
    && additiveDatabases.length === manifest.workspaces.database * 2
    && additiveResult.sentinelDocument && additiveResult.sentinelWorkbook && preservedDatabaseFiles,
  'Restoring into populated storage adds copies without changing existing student work');
  check(restoredWordNames.some((name) => name?.includes('(restored)'))
    && additiveResult.workbooks.some((workbook) => workbook.name.includes('(restored)'))
    && additiveDatabases.some((database) => database.name.includes('(restored)')),
  'Duplicate Word, Spreadsheet and Database names are disambiguated');

  const countsBeforeInvalidFiles = {
    word: additiveResult.word,
    spreadsheets: additiveResult.workbooks.length,
    databases: additiveDatabases.length,
  };
  const imageKeysBeforeFailure = await restorePage.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('edentext-images');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains('images')) { database.close(); resolve([]); return; }
      const read = database.transaction('images', 'readonly').objectStore('images').getAllKeys();
      read.onsuccess = () => { database.close(); resolve(read.result.map(String).sort()); };
      read.onerror = () => { database.close(); reject(read.error); };
    };
  }));
  const tryRestoreBuffer = async (name, buffer) => {
    await restoreInput.setInputFiles({ name, mimeType: 'application/zip', buffer });
    await restorePage.locator('.message.error').waitFor({ timeout: 20_000 });
    return restorePage.locator('.message.error').innerText();
  };
  const corruptMessage = await tryRestoreBuffer('corrupt.zip', Buffer.from('not a zip archive'));
  const unsupportedManifest = {
    format: 'nthuse-unified-backup',
    version: 999,
    backupId: 'unsupported-test',
    createdAt: new Date().toISOString(),
    workspaces: { word: 0, spreadsheet: 0, database: 0 },
    limitations: [],
    entries: [],
  };
  const unsupportedZip = zipSync({ 'manifest.json': strToU8(JSON.stringify(unsupportedManifest)) });
  const unsupportedMessage = await tryRestoreBuffer('unsupported.zip', Buffer.from(unsupportedZip));
  check(corruptMessage.length > 0 && unsupportedMessage.includes('Unsupported Nthuse backup version'),
    'Corrupt archives and unsupported versions show explicit restore errors');
  const countsAfterInvalidFiles = await restorePage.evaluate(() => ({
    word: Object.keys(localStorage).filter((key) => key.startsWith('edentext-live@')).filter((key) => {
      const id = key.slice('edentext-live@'.length);
      return localStorage.getItem(id ? `edentext-doc@${id}` : 'edentext-doc') !== null;
    }).length,
    spreadsheets: JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]').length,
  }));
  check(countsAfterInvalidFiles.word === countsBeforeInvalidFiles.word
    && countsAfterInvalidFiles.spreadsheets === countsBeforeInvalidFiles.spreadsheets,
  'Invalid backup files do not change existing workspace data');

  await restorePage.evaluate(() => {
    window.__originalStorageSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('edentext-doc@restore-')) throw new DOMException('Simulated storage quota failure', 'QuotaExceededError');
      return window.__originalStorageSetItem.call(this, key, value);
    };
  });
  await restoreInput.setInputFiles(backupPath);
  await restorePage.locator('.message.error').waitFor({ timeout: 60_000 });
  const quotaError = await restorePage.locator('.message.error').innerText();
  await restorePage.evaluate(() => { Storage.prototype.setItem = window.__originalStorageSetItem; });
  const afterQuotaFailure = await restorePage.evaluate(async () => {
    const wordIds = Object.keys(localStorage).filter((key) => key.startsWith('edentext-live@')).filter((key) => {
      const id = key.slice('edentext-live@'.length);
      return localStorage.getItem(id ? `edentext-doc@${id}` : 'edentext-doc') !== null;
    }).sort();
    const spreadsheetCount = JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]').length;
    const request = indexedDB.open('edentext-images');
    const images = await new Promise((resolve, reject) => {
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains('images')) { database.close(); resolve([]); return; }
        const read = database.transaction('images', 'readonly').objectStore('images').getAllKeys();
        read.onsuccess = () => { database.close(); resolve(read.result.map(String).sort()); };
        read.onerror = () => { database.close(); reject(read.error); };
      };
    });
    return { wordIds, spreadsheetCount, images };
  });
  check(quotaError.length > 0
    && afterQuotaFailure.wordIds.length === countsBeforeInvalidFiles.word
    && afterQuotaFailure.spreadsheetCount === countsBeforeInvalidFiles.spreadsheets
    && afterQuotaFailure.images.join(',') === imageKeysBeforeFailure.join(','),
  'Failed workspace writes report the error and roll back partial restore assets');

  await restoreContext.close();
  await page.getByRole('button', { name: 'Close', exact: true }).click();

  const savedDatabases = await readDatabaseCatalog();
  const unrelatedDatabase = await readDatabaseFile(
    page,
    learningExampleId,
  );
  const recoveryContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const recoveryPage = await recoveryContext.newPage();
  recoveryPage.on('pageerror', (error) => {
    if (!String(error).includes('Simulated interrupted-restore cleanup failure')) {
      failures.push(`recovery context: ${String(error)}`);
    }
  });
  await recoveryPage.goto(origin, { waitUntil: 'load' });
  await recoveryPage.waitForSelector('.workspace-card', { timeout: 20_000 });
  await seedInterruptedRestore(recoveryPage, unrelatedDatabase);
  await recoveryPage.addInitScript(() => {
    const originalDelete = indexedDB.deleteDatabase.bind(indexedDB);
    window.__nthuseOriginalDeleteDatabase = originalDelete;
    if (sessionStorage.getItem('nthuse-test-block-restore-cleanup') === '1') {
      Object.defineProperty(indexedDB, 'deleteDatabase', {
        configurable: true,
        value: (name) => {
          if (name === 'edentext-fonts@restore-interrupted-1') {
            throw new DOMException('Simulated interrupted-restore cleanup failure.', 'InvalidStateError');
          }
          return originalDelete(name);
        },
      });
    }
  });
  await recoveryPage.evaluate(() => sessionStorage.setItem('nthuse-test-block-restore-cleanup', '1'));
  await recoveryPage.goto(`${origin}/?recovery-test#/database`, { waitUntil: 'domcontentloaded' });
  const recoveryOutcome = await Promise.race([
    recoveryPage.getByRole('heading', { name: 'Could not recover saved work' }).waitFor({ timeout: 20_000 }).then(() => 'failed'),
    recoveryPage.locator('.database-workspace').waitFor({ timeout: 20_000 }).then(() => 'opened'),
  ]).catch(() => 'timeout');
  if (recoveryOutcome !== 'failed') {
    console.log('Startup recovery debug:', recoveryOutcome, await recoveryPage.locator('.nthuse-shell').innerText(),
      await recoveryPage.evaluate(() => ({ stage: indexedDB.databases ? 'available' : 'unknown', block: sessionStorage.getItem('nthuse-test-block-restore-cleanup') })));
    throw new Error('Interrupted restore did not display a recovery error before opening Database.');
  }
  check(await recoveryPage.locator('.database-workspace').count() === 0,
    'Workspace navigation stays blocked when interrupted-restore recovery fails');
  check((await recoveryPage.getByRole('alert').innerText()).includes('Simulated interrupted-restore cleanup failure'),
    'Startup recovery shows the cleanup error and offers a retry');
  await recoveryPage.evaluate(() => {
    sessionStorage.removeItem('nthuse-test-block-restore-cleanup');
    Object.defineProperty(indexedDB, 'deleteDatabase', {
      configurable: true,
      value: window.__nthuseOriginalDeleteDatabase,
    });
  });
  await recoveryPage.getByRole('button', { name: 'Retry recovery' }).click();
  await recoveryPage.locator('.database-workspace').waitFor({ timeout: 30_000 });
  const recoveredNotice = recoveryPage.locator('.recovery-notice');
  await recoveredNotice.waitFor({ state: 'visible', timeout: 10_000 });
  check(await recoveredNotice.getAttribute('role') === 'status'
    && (await recoveredNotice.innerText()) === 'An interrupted restore was rolled back. Existing work was not changed.',
  'Successful interrupted-restore recovery is announced accessibly after the workspace is ready');
  const recoveryPreservedWork = await recoveryPage.evaluate(() => ({
    unrelatedDocument: localStorage.getItem('edentext-doc@unrelated-student-1')?.includes('Keep unrelated work'),
    partialDocument: localStorage.getItem('edentext-doc@restore-interrupted-1'),
    workbooks: JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]'),
  }));
  const recoveredCatalog = await readDatabaseCatalog(recoveryPage);
  const recoveredUnrelatedDatabase = await readDatabaseFile(recoveryPage, unrelatedDatabase.id);
  check(recoveryPreservedWork.unrelatedDocument
    && recoveryPreservedWork.partialDocument === null
    && recoveryPreservedWork.workbooks.length === 1
    && recoveryPreservedWork.workbooks[0].id === 'existing-student-workbook'
    && recoveredCatalog.length === 1
    && recoveredCatalog[0].id === unrelatedDatabase.id
    && recoveredUnrelatedDatabase.bytes.join(',') === unrelatedDatabase.bytes.join(','),
  'Startup retry rolls back only partial restore items and preserves unrelated workspace data');
  await recoveryContext.close();

  await context.setOffline(true);
  await page.goto(`${origin}/#/word`, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  await page.waitForSelector('.tiptap', { timeout: 30_000 });
  check(true, 'Word workspace opens offline');
  await page.goto(`${origin}/#/spreadsheet`, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  await page.waitForSelector('.fortune-container', { timeout: 30_000 });
  check(true, 'Spreadsheet workspace opens offline');
  await page.goto(`${origin}/#/database`, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  await page.waitForSelector('.database-workspace', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Queries', exact: true }).click();
  await page.getByLabel('Open saved query').selectOption({ label: 'Enrolments with student and course' });
  await page.waitForFunction(() => document.querySelector('[data-testid="query-result-count"]')?.textContent?.includes('4 matching records'));
  check(true, 'Database runs a saved relational query offline');
  await page.getByRole('button', { name: 'Tables', exact: true }).click();
  await page.locator('.object-item[data-object-kind="table"]').filter({ hasText: 'Enrolments' }).click();
  await page.getByRole('button', { name: 'Add record', exact: true }).click();
  await page.locator('dialog.record-dialog').getByLabel('StudentID').fill('3');
  await page.locator('dialog.record-dialog').getByLabel('CourseID').fill('2');
  await page.locator('dialog.record-dialog').getByLabel('EnrolledOn').fill('2026-04-11T09:00');
  await page.locator('dialog.record-dialog').getByRole('button', { name: 'Add record', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.database-message')?.textContent === 'Record added.');
  check(true, 'Database saves a related record offline');
  await context.setOffline(false);

  if (failures.length) throw new Error(`Integration checks failed: ${failures.join('; ')}`);
} finally {
  await browser.close();
  if (server) process.kill(-server.pid, 'SIGTERM');
}
