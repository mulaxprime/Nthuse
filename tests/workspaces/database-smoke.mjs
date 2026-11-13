// Focused browser smoke test for the Nthuse Database Studio workbench.
import * as playwright from 'playwright-core';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ROOT, previewServer } from '../browser.mjs';

const PORT = +(process.env.WORKSPACES_PORT ?? 4186);
const origin = `http://localhost:${PORT}`;
const server = await previewServer(PORT);
const browser = await playwright.chromium.launch({
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH
    ?? (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : playwright.chromium.executablePath()),
  args: ['--no-sandbox'],
});
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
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

try {
  await page.goto(`${origin}/#/database`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.database-workspace', { timeout: 30_000 });
  await page.waitForSelector('.studio-ribbon-tabs button', { timeout: 15_000 });
  check((await page.locator('.studio-ribbon-tabs button').allTextContents()).join('|').includes('File|Home|Create|External Data'),
    'Database Studio opens with File, Home, Create and External Data ribbon tabs');
  check(await page.locator('.studio-open-tabs .studio-tab').count() >= 1,
    'Database Studio opens its selected table in a work tab');

  await page.getByRole('button', { name: 'External Data', exact: true }).click();
  await page.locator('input[aria-label="Import CSV file"]').setInputFiles(resolve(ROOT, 'public/samples/countries.csv'));
  await page.waitForFunction(() => document.querySelector('.database-message')?.textContent?.includes('6 records imported from countries.csv'));
  await page.locator('.object-item[data-object-kind="table"]').filter({ hasText: 'countries' }).click();
  check(await page.locator('.record-table tbody tr').count() === 6
    && (await page.locator('.record-table tbody').innerText()).includes('Gaborone'),
  'CSV import creates a real table with six country records');

  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await page.getByRole('button', { name: 'Add record', exact: true }).click();
  await page.locator('dialog.record-dialog').getByLabel('Country').fill('Eswatini');
  await page.locator('dialog.record-dialog').getByLabel('Code').fill('SZ');
  await page.locator('dialog.record-dialog').getByLabel('Capital').fill('Mbabane');
  await page.locator('dialog.record-dialog').getByLabel('Region').fill('Southern Africa');
  await page.locator('dialog.record-dialog').getByRole('button', { name: 'Add record', exact: true }).click();
  await page.getByText('Eswatini', { exact: true }).waitFor();
  await page.waitForFunction(() => document.querySelector('[data-testid="database-auto-state"]')?.textContent === 'Changes stored automatically');
  check(true, 'A new country can be added through the record form');

  await page.getByRole('button', { name: 'External Data', exact: true }).click();
  const csvDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Current table CSV', exact: true }).click();
  const download = await csvDownload;
  check(download.suggestedFilename() === 'countries.csv', 'Active datasheet exports to a CSV file');
  const downloadedPath = await download.path();
  const downloadedCsv = readFileSync(downloadedPath, 'utf8');
  check(downloadedCsv.includes('Eswatini,SZ,Mbabane') && downloadedCsv.split(/\r?\n/).length === 8,
    'Exported CSV includes the added record and all seven rows');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.database-workspace', { timeout: 20_000 });
  await page.locator('.object-item[data-object-kind="table"]').filter({ hasText: 'countries' }).click();
  check(await page.locator('.record-table tbody tr').count() === 7
    && (await page.locator('.record-table tbody').innerText()).includes('Eswatini'),
  'Imported table and added row remain after a page reload');
  await page.screenshot({ path: '/tmp/nthuse-database-studio.png', fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  const phoneFits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth
    && [...document.querySelectorAll('.studio-titlebar button,.studio-ribbon button,.studio-ribbon-tabs button')]
      .every((button) => button.getBoundingClientRect().width >= 40));
  check(phoneFits, 'Studio controls remain touch-sized and fit a phone viewport');

  if (failures.length) throw new Error(`Database browser checks failed: ${failures.join('; ')}`);
} finally {
  await browser.close();
  if (server) process.kill(-server.pid, 'SIGTERM');
}
