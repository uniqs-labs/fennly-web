// A11: the imprint (/impressum/, de and en) carries the company details of the UNIQS imprint and
// is linked from every page footer of this site that is not built by the content engine.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { availability, mockApi } from './helpers.mjs';

const MUST = [
  'UNIQS VGMBH', '140, route de Mersch', '7432 Gosseldange', 'B 265301', 'LU33862367', 'SARL-S',
  'Rick Warling', 'info@uniqs.info', 'Endpreise inklusive Umsatzsteuer', 'including VAT',
];

test('A11 the imprint has the company details in both languages', () => {
  const html = fs.readFileSync(path.resolve('dist/impressum/index.html'), 'utf8');
  for (const m of MUST) expect(html, m).toContain(m);
  expect(html).toContain('<section id="de">');
  expect(html).toContain('<section id="en" lang="en">');
  expect(fs.readFileSync(path.resolve('dist/sitemap.xml'), 'utf8')).toContain('<loc>https://fennly.app/impressum/</loc>');
});

for (const url of ['/?lang=en', '/bauch-reset/', '/de/', '/privacy/', '/terms/', '/bauch-reset/bestaetigen/']) {
  test(`A11 footer link to the imprint on ${url}`, async ({ page }) => {
    await mockApi(page, { get: availability() });
    await page.goto(url);
    await expect(page.locator('footer a[href="/impressum/"]')).toHaveCount(1);
  });
}
