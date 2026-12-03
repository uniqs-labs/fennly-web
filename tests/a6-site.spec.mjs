// A6: the built site (dist/) sets no cookie; robots.txt allows the search and AI crawlers (goal
// item 6), nothing says noarchive, every sitemap entry has a lastmod; store links keep pt, ct and mt.
// The Google tag and the language switch have their own spec files (a6-google-tag, a7-sprachweiche),
// so each change can be reverted together with its test.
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

test('A6 privacy page: no HTML comment ships, no TODO left; it names the services that run today', () => {
  const html = fs.readFileSync(path.join(dist, 'privacy/index.html'), 'utf8');
  expect(html.match(/<!--[\s\S]*?-->/g) || []).toEqual([]);
  expect(html).not.toMatch(/TODO/);
  // the database where it is (Supabase, eu-west-1)
  expect(html).toContain('Supabase (Hosting, Datenbank, Auth, Speicher), Server in Irland (EU).');
  expect(html).toContain('Supabase (hosting, database, auth, storage), servers in Ireland (EU).');
  // the AI provider as it runs (Gemini API), honestly including processing outside the EU
  expect(html).toContain('Google (Gemini API) analysiert Mahlzeiten');
  expect(html).toContain('außerhalb der EU');
  expect(html).toContain('outside the EU');
  // meals as they are entered (photo, voice, text), the feedback notice via Slack
  expect(html).toContain('Mahlzeiten (als Foto, Sprachaufnahme oder Text)');
  expect(html).toContain('meals (as a photo, voice recording or text)');
  expect(html).toContain('Unser Team wird über Slack nur benachrichtigt');
  expect(html).toContain('Our team is only notified via Slack');
  // the sign-in codes of the app go out through Resend (custom SMTP of Supabase Auth)
  expect(html).toContain('Resend (Plus Five Five, Inc., USA): Versand der Anmelde-Codes der App per Mail.');
  expect(html).toContain('Resend (Plus Five Five, Inc., USA): sending the app\'s sign-in codes by email.');
  // the sign-up is closed (decision 2026-12-03): no reservation, topic or form-protection text yet,
  // so nothing describes processing that does not happen; it comes back with the opening
  for (const id of ['programm-vormerkung', 'themen-abo', 'formularschutz', 'program-reservation', 'topic-updates', 'form-protection']) {
    expect(html, id).not.toContain(`id="${id}"`);
  }
  for (const w of ['Amazon SES', 'Cloudflare', 'Turnstile', 'Frankfurt']) expect(html, w).not.toContain(w);
});
