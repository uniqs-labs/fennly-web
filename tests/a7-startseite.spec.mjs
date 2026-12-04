// A7: fennly.app is German only. The homepage / redirects permanently to /de/ (vercel.json; the
// test server answers the same way) with query and #anchor; the old English app page, its
// ?lang=en and the English link in the footer are gone, there is no page under /en/ itself. The
// guides in German and English and the knowledge index stay where they are.
// Own file so the change (one commit) can be reverted together with this test.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve('dist');
const read = (rel) => fs.readFileSync(path.join(dist, rel), 'utf8');

test('A7 vercel.json: exactly one redirect, / permanently to /de/', () => {
  const v = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
  expect(v.redirects).toEqual([{ source: '/', destination: '/de/', permanent: true }]);
  expect(v.rewrites).toBeUndefined();
});

test('A7 no English homepage in the build: no /index.html, no /en/index.html, not in sitemap or llms.txt', () => {
  expect(fs.existsSync(path.join(dist, 'index.html'))).toBe(false);
  expect(fs.existsSync(path.join(dist, 'en/index.html'))).toBe(false);
  const sitemap = read('sitemap.xml');
  expect(sitemap).not.toContain('<loc>https://fennly.app/</loc>');
  expect(sitemap).not.toContain('<loc>https://fennly.app/en/</loc>');
  expect(sitemap).toContain('<loc>https://fennly.app/bauch-reset/</loc>');
  expect(read('llms.txt')).not.toMatch(/\(https:\/\/fennly\.app\/\)/);
});

for (const rel of ['bauch-reset/index.html', 'de/index.html']) {
  test(`A7 ${rel}: no English link, no ?lang=en, no hreflang pointing at the old homepage`, () => {
    const html = read(rel);
    expect(html).not.toMatch(/\?lang=en|>English<|hreflang="en"|hreflang="x-default"/);
    expect(html).not.toContain('href="https://fennly.app/"');
    expect(html).toContain('<link rel="canonical" href="https://fennly.app/bauch-reset/">');
  });
}

test.describe('A7 the homepage', () => {
  for (const locale of ['de-DE', 'en-US']) {
    test.describe(locale, () => {
      test.use({ locale });
      test('lands on /de/ with query and anchor', async ({ page }) => {
        await page.goto('/?utm_source=x#vormerken');
        await expect(page).toHaveURL(/\/de\/\?utm_source=x#vormerken$/);
        await expect(page.locator('h1')).toHaveText('In 30 Tagen deinen Bauch-Auslösern auf die Spur kommen.');
        await expect(page.locator('#vormerken h2')).toBeInViewport();
      });
      test('?lang=en also lands on the German page', async ({ page }) => {
        await page.goto('/?lang=en');
        await expect(page).toHaveURL(/\/de\/\?lang=en$/);
        await expect(page.locator('html')).toHaveAttribute('lang', 'de');
      });
    });
  }
});

test('A7 the redirect is permanent (308) and keeps the query', async ({ request }) => {
  const res = await request.get('/?gclid=abc', { maxRedirects: 0 });
  expect(res.status()).toBe(308);
  expect(res.headers().location).toBe('/de/?gclid=abc');
});

test('A7 guides (de, en) and the knowledge index stay reachable', async ({ request }) => {
  const knowledge = (lang) => JSON.parse(read(`knowledge/${lang}/index.json`));
  for (const lang of ['de', 'en']) expect(knowledge(lang).articles.length, lang).toBeGreaterThan(5);
  for (const url of ['/de/ratgeber/', '/de/ratgeber/laktoseintoleranz/', '/en/guides/', '/en/guides/lactose-intolerance/',
    '/de/vergleich/', '/en/compare/', '/knowledge/de/index.json', '/knowledge/en/index.json']) {
    const res = await request.get(url, { maxRedirects: 0 });
    expect(res.status(), url).toBe(200);
  }
});
