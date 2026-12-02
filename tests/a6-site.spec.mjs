// A6: the built site (dist/) has no Google tag and sets no cookie; robots.txt allows the search
// and AI crawlers (goal item 6), nothing says noarchive, every sitemap entry has a lastmod; store
// links keep pt, ct and mt; German visitors reach the German homepage, English stays as it was.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve('dist');
function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}
const textFiles = () => walk(dist).filter((f) => /\.(html|js|txt|xml|json|css)$/.test(f));

const AGENTS = ['OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Perplexity-User', 'Claude-SearchBot', 'Claude-User', 'Googlebot', 'Bingbot', 'Applebot'];

test('A6 no Google tag anywhere in dist', () => {
  const hits = textFiles().filter((f) => /gtag|googletagmanager|AW-18309415304/.test(fs.readFileSync(f, 'utf8')));
  expect(hits.map((f) => path.relative(dist, f))).toEqual([]);
});

test('A6 no cookies: no Set-Cookie header configured or served, no document.cookie', async ({ request }) => {
  const vercel = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
  expect(JSON.stringify(vercel.headers || [])).not.toMatch(/set-cookie/i);
  const hits = textFiles().filter((f) => /document\.cookie/.test(fs.readFileSync(f, 'utf8')));
  expect(hits.map((f) => path.relative(dist, f))).toEqual([]);
  for (const url of ['/', '/de/', '/bauch-reset/', '/privacy/', '/robots.txt']) {
    const res = await request.get(url);
    expect(res.status(), url).toBe(200);
    expect(res.headers()['set-cookie'], url).toBeUndefined();
  }
});

test('A6 robots.txt allows the search and AI crawlers', () => {
  const robots = fs.readFileSync(path.join(dist, 'robots.txt'), 'utf8');
  const groups = robots.split(/\n\s*\n/);
  for (const agent of AGENTS) {
    const g = groups.find((x) => new RegExp(`^User-agent: ${agent}$`, 'm').test(x));
    expect(g, agent).toBeTruthy();
    expect(g, agent).toMatch(/^Allow: \/$/m);
    expect(g, agent).not.toMatch(/^Disallow: \/\s*$/m);
  }
  expect(robots).toMatch(/^Sitemap: https:\/\/fennly\.app\/sitemap\.xml$/m);
});

test('A6 nothing says noarchive', () => {
  const hits = textFiles().filter((f) => /noarchive/i.test(fs.readFileSync(f, 'utf8')));
  expect(hits.map((f) => path.relative(dist, f))).toEqual([]);
  const vercel = fs.readFileSync('vercel.json', 'utf8');
  expect(vercel).not.toMatch(/noarchive/i);
});

test('A6 sitemap: every entry has a lastmod, the program page is in it', () => {
  const xml = fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8');
  const urls = xml.split('<url>').slice(1);
  expect(urls.length).toBeGreaterThan(5);
  expect(urls.filter((u) => !/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/.test(u))).toEqual([]);
  expect(xml).toContain('<loc>https://fennly.app/bauch-reset/</loc>');
});

test('A6 store links keep pt, ct and mt (English homepage)', async ({ page }) => {
  await page.goto('/?lang=en');
  const apple = page.locator('a.store[href*="apps.apple.com"]');
  expect(await apple.count()).toBeGreaterThan(0);
  for (const a of await apple.all()) {
    const u = new URL(await a.getAttribute('href'));
    expect(u.searchParams.get('pt')).toBe('129105472');
    expect(u.searchParams.get('ct')).toBe('web_en');
    expect(u.searchParams.get('mt')).toBe('8');
  }
  const play = page.locator('a.store[href*="play.google.com"]').first();
  expect(new URL(await play.getAttribute('href')).searchParams.get('referrer')).toContain('utm_campaign=web_en');
});

test.describe('A6 languages', () => {
  test.describe('German browser', () => {
    test.use({ locale: 'de-DE' });
    test('lands on the German homepage, query kept', async ({ page }) => {
      await page.goto('/?utm_source=x');
      await expect(page).toHaveURL(/\/de\/\?utm_source=x$/);
      await expect(page.locator('h1')).toHaveText('In 30 Tagen deinen Bauch-Auslösern auf die Spur kommen.');
    });
    test('?lang=en keeps the English homepage', async ({ page }) => {
      await page.goto('/?lang=en');
      await expect(page).toHaveURL(/\/\?lang=en$/);
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    });
  });
  test.describe('English browser', () => {
    test.use({ locale: 'en-US' });
    test('stays on the English homepage; ?lang=de goes to /de/', async ({ page }) => {
      await page.goto('/');
      await expect(page).toHaveURL(/\/$/);
      await expect(page.locator('[data-block="en"]')).toBeVisible();
      await page.goto('/?lang=de');
      await expect(page).toHaveURL(/\/de\/$/);
    });
  });
});
