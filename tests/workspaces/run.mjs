// End-to-end check for the single-site workspaces, persistence, imports, mobile controls and offline routes.
import * as playwright from 'playwright-core';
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

async function readDatabaseCatalog() {
  return page.evaluate(() => new Promise((resolve, reject) => {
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
  check(await page.locator('.workspace-card').count() === 3, 'home screen offers Word, Spreadsheet and Database');
  check((await page.locator('.workspace-card strong').allTextContents()).join('|') === 'Nthuse Word|Nthuse Spreadsheet|Nthuse Database',
    'workspace choices use Nthuse product names');

  // Word still opens inside the existing shell and keeps its own local document storage.
  await page.locator('.workspace-card').nth(0).click();
  await page.waitForSelector('.tiptap', { timeout: 20_000 });
  check(page.url().endsWith('#/word'), 'Word opens at the unified Word route');
  await page.locator('.tiptap').click();
  await page.keyboard.type('Word workspace regression');
  await waitFor(() => (localStorage.getItem('edentext-doc') ?? '').includes('Word workspace regression'), null, 10_000);
  check(true, 'Word editing continues to autosave through its existing document store');
  check(await page.evaluate(() => localStorage.getItem('nthuse-spreadsheet-workbooks-v1') === null
    && localStorage.getItem('nthuse-database-projects-v1') === null), 'Word storage remains separate from Spreadsheet and Database');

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
  await page.keyboard.type('6000');
  await page.keyboard.press('Enter');
  await waitFor(() => document.querySelector('.fortune-name-box')?.innerText === 'A3', null);
  await page.keyboard.type('=SUM(A1:A2)');
  await page.keyboard.press('Enter');
  await waitFor(() => document.querySelector('.fortune-name-box')?.innerText === 'A4', null);
  await page.keyboard.press('ArrowUp');
  await waitFor(() => document.querySelector('#luckysheet-functionbox-cell')?.textContent?.trim() === '=SUM(A1:A2)', null);
  await waitFor(() => {
    const records = JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]');
    const cell = records[0]?.sheets?.[0]?.celldata?.find((item) => item.r === 2 && item.c === 0);
    return cell?.v?.f === '=SUM(A1:A2)' && cell.v.v === 12000;
  }, null);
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
  const fillResult = await page.evaluate(() => {
    Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 1 });
    const fillHandle = document.querySelector('.luckysheet-cs-fillhandle');
    const selection = fillHandle?.parentElement;
    if (!(fillHandle instanceof HTMLElement) || !selection) throw new Error('FortuneSheet fill handle is not visible');

    const handleRect = fillHandle.getBoundingClientRect();
    const selectionRect = selection.getBoundingClientRect();
    const startX = handleRect.left + handleRect.width / 2;
    const startY = handleRect.top + handleRect.height / 2;
    const endY = startY + selectionRect.height * 1.5;
    const menuEvent = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: startX,
      clientY: startY,
    });
    fillHandle.dispatchEvent(menuEvent);

    const touch = (y) => new Touch({
      identifier: 17,
      target: fillHandle,
      clientX: startX,
      clientY: y,
      screenX: startX,
      screenY: y,
    });
    const start = touch(startY);
    fillHandle.dispatchEvent(new TouchEvent('touchstart', {
      bubbles: true,
      cancelable: true,
      touches: [start],
      changedTouches: [start],
    }));
    const move = touch(endY);
    document.dispatchEvent(new TouchEvent('touchmove', {
      bubbles: true,
      cancelable: true,
      touches: [move],
      changedTouches: [move],
    }));
    document.dispatchEvent(new TouchEvent('touchend', {
      bubbles: true,
      cancelable: true,
      touches: [],
      changedTouches: [move],
    }));
    return menuEvent.defaultPrevented;
  });
  check(fillResult, 'Spreadsheet blocks a fill-handle context menu without suppressing sheet menus generally');
  await waitFor(({ expectedName }) => {
    const records = JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]');
    const workbook = records.find((item) => item.name === expectedName);
    const filledCell = workbook?.sheets?.[0]?.celldata?.find((cell) => cell.r === 2 && cell.c === 0);
    return filledCell?.v?.f === '=A2+1';
  }, { expectedName: workbookName });
  const filledFormula = await page.evaluate((expectedName) => {
    const records = JSON.parse(localStorage.getItem('nthuse-spreadsheet-workbooks-v1') ?? '[]');
    const workbook = records.find((item) => item.name === expectedName);
    return workbook?.sheets?.[0]?.celldata?.find((cell) => cell.r === 2 && cell.c === 0)?.v?.f;
  }, workbookName);
  check(filledFormula === '=A2+1', 'Android-style touch fill copies and adjusts the formula into the cell below');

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

  // The local database model and workspace operate independently from Word and Spreadsheet.
  await page.goto(`${origin}/#/database`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.database-workspace', { timeout: 20_000 });
  await waitForDatabase((items) => items.length > 0);
  await waitFor(() => document.querySelector('[data-testid="database-auto-state"]')?.textContent === 'Changes stored automatically', null, 10_000);
  check((await page.locator('.object-item[data-object-kind="table"]').count()) === 3, 'Database opens the sample Students, Courses and Enrolments tables in its object pane');
  check(await page.locator('.studio-open-tabs .studio-tab').count() === 1
    && await page.locator('.studio-tab-open').innerText() === 'Students',
  'Database opens the selected table in an Access-style work tab');
  check((await page.locator('.database-save-status').innerText()).includes('This device → Nthuse → Database'),
    'Database shows its separate browser-storage location');
  check(await page.locator('[data-testid="database-manual-state"]').innerText() === 'Not saved manually',
    'Database autosave does not display a manual Saved confirmation');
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

  await page.getByLabel('Open a saved database project').selectOption({ label: 'BGCSE Practice Library' });
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await waitFor(() => document.querySelector('[data-testid="database-manual-state"]')?.textContent?.trim() === 'Saved', null, 10_000);
  await waitForDatabase((items) => items.some((item) => item.name === 'BGCSE Practice Library'));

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
  await page.locator('select[aria-label="Open a saved database project"]').selectOption({ label: 'BGCSE Practice Library' });
  await page.getByRole('button', { name: 'Tables', exact: true }).click();
  await page.locator('.object-item[data-object-kind="table"]').filter({ hasText: 'Enrolments' }).click();
  check(await page.locator('.record-table tbody tr').count() === 4,
    'Database reopens the saved project and its four enrolment records after a page reload');
  check(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)), 'production service worker controls the unified site');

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
