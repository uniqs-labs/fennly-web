// A13: Cloudflare Turnstile on the reservation form. The site key comes from the build env
// TURNSTILE_SITE_KEY (postbuild writes it into <meta name="fennly-turnstile-sitekey">); without it
// nothing loads from Cloudflare and the form sends exactly what it sent before. With it, Cloudflare's
// script loads only once someone uses the form, every send carries a fresh token (action "reserve"),
// and a failed or blocked check sends nothing. Cloudflare is replaced by a fake script: nothing
// leaves the machine.
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PAGES, availability, mockApi } from './helpers.mjs';

const EMPTY_KEY = '<meta name="fennly-turnstile-sitekey" content="">';
const KEY = '1x00000000000000000000AA'; // Cloudflare's public dummy site key format
const CF = 'https://challenges.cloudflare.com/';

// Stands in for https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit.
const FAKE = `
window.__ts = { renders: [], resets: 0, executes: 0, mode: window.__tsMode || 'ok' };
window.turnstile = {
  render: function (el, p) {
    window.__ts.renders.push({ inForm: !!el.closest('form'), sitekey: p.sitekey, action: p.action, language: p.language,
      appearance: p.appearance, execution: p.execution, responseField: p['response-field'] });
    window.__ts.p = p;
    return 'w1';
  },
  reset: function () { window.__ts.resets++; },
  execute: function () {
    var n = ++window.__ts.executes, p = window.__ts.p;
    setTimeout(function () {
      if (window.__ts.mode === 'error') p['error-callback']('300030');
      else if (window.__ts.mode === 'empty') p.callback('');
      else p.callback('fake-token-' + n);
    }, 20);
  },
};`;

async function withKey(page, url, key = KEY) {
  await page.route(`**${url}`, async (route) => {
    const res = await route.fetch();
    const html = (await res.text()).replace(/<meta name="fennly-turnstile-sitekey" content="[^"]*">/, `<meta name="fennly-turnstile-sitekey" content="${key}">`);
    await route.fulfill({ response: res, body: html });
  });
}

function cloudflare(page, { block = false } = {}) {
  const seen = [];
  page.on('request', (r) => { if (r.url().startsWith(CF)) seen.push(r.url()); });
  return page
    .route(`${CF}**`, (route) => (block ? route.abort() : route.fulfill({ contentType: 'text/javascript', body: FAKE })))
    .then(() => seen);
}

async function fill(page) {
  await page.fill('input[name=first_name]', 'Test');
  await page.fill('input[name=email]', 'test@example.test');
  await page.check('input[name=privacy]');
}

const posts = (state) => state.calls.filter((c) => c.method === 'POST').map((c) => JSON.parse(c.body));
const PENDING = { status: 200, body: { result: 'pending', availability: availability() } };

test('A13 the source pages keep the empty site key and load turnstile.js before program.js', () => {
  for (const f of ['bauch-reset/index.html', 'de/index.html']) {
    const html = fs.readFileSync(f, 'utf8');
    expect(html, f).toContain(EMPTY_KEY);
    const ts = html.indexOf('<script src="/assets/turnstile.js" defer></script>');
    expect(ts, f).toBeGreaterThan(0);
    expect(html.indexOf('<script src="/assets/de/programm/program.js" defer></script>'), f).toBeGreaterThan(ts);
  }
  expect(fs.readFileSync('bauch-reset/bestaetigen/index.html', 'utf8')).not.toContain('fennly-turnstile-sitekey');
});

for (const url of PAGES) {
  test(`A13 ${url} without a site key: nothing from Cloudflare, the same body as before`, async ({ page }) => {
    const seen = await cloudflare(page);
    const state = { get: availability(), post: PENDING };
    await mockApi(page, state);
    await page.goto(url);
    await fill(page);
    await page.click('#res button[type=submit]');
    await expect(page.locator('.msg[data-msg="pending"]')).toBeVisible();
    expect(posts(state)).toEqual([{ cohort: 'jan-2027', first_name: 'Test', email: 'test@example.test', variant: 'guided', privacy: true, opt_in: false, website: '', utm: {} }]);
    expect(seen).toEqual([]);
    await expect(page.locator('#res .ts')).toHaveCount(0);
  });

  test(`A13 ${url} with a site key: loads on first use, sends a fresh token per send`, async ({ page }) => {
    const seen = await cloudflare(page);
    await withKey(page, url);
    const state = { get: availability(), post: { status: 429, body: { result: 'err', reason: 'rate' } } };
    await mockApi(page, state);
    await page.goto(url);
    await page.waitForTimeout(300);
    expect(seen).toEqual([]); // not on page load

    await fill(page);
    await expect.poll(() => seen.length).toBe(1);
    expect(seen[0]).toBe(`${CF}turnstile/v0/api.js?render=explicit`);
    await page.click('#res button[type=submit]');
    await expect(page.locator('.msg[data-msg="err"]')).toBeVisible();
    state.post = PENDING;
    await page.click('#res button[type=submit]');
    await expect(page.locator('.msg[data-msg="pending"]')).toBeVisible();

    const sent = posts(state);
    expect(sent.map((b) => b.turnstile_token)).toEqual(['fake-token-1', 'fake-token-2']);
    expect(sent[1]).toEqual({ cohort: 'jan-2027', first_name: 'Test', email: 'test@example.test', variant: 'guided', privacy: true, opt_in: false, website: '', utm: {}, turnstile_token: 'fake-token-2' });
    const ts = await page.evaluate(() => ({ renders: window.__ts.renders, resets: window.__ts.resets }));
    expect(ts.renders).toEqual([{ inForm: true, sitekey: KEY, action: 'reserve', language: 'de', appearance: 'interaction-only', execution: 'execute', responseField: false }]);
    expect(ts.resets).toBe(2);
    expect(seen).toHaveLength(1); // the script loads once
  });
}

test('A13 a failed check sends nothing and shows the error text; the next try works', async ({ page }) => {
  await page.addInitScript(() => { window.__tsMode = 'error'; });
  await cloudflare(page);
  await withKey(page, '/bauch-reset/');
  const state = { get: availability(), post: PENDING };
  await mockApi(page, state);
  await page.goto('/bauch-reset/');
  await fill(page);
  await page.click('#res button[type=submit]');
  await expect(page.locator('.msg[data-msg="err"]')).toBeVisible();
  expect(posts(state)).toEqual([]);
  await expect(page.locator('#res button[type=submit]')).toBeEnabled();
  await page.evaluate(() => { window.__ts.mode = 'ok'; });
  await page.click('#res button[type=submit]');
  await expect(page.locator('.msg[data-msg="pending"]')).toBeVisible();
  expect(posts(state).map((b) => b.turnstile_token)).toEqual(['fake-token-2']);
});

test('A13 an empty token is refused like a failed check: nothing is sent, the error text shows', async ({ page }) => {
  await page.addInitScript(() => { window.__tsMode = 'empty'; });
  await cloudflare(page);
  await withKey(page, '/bauch-reset/');
  const state = { get: availability(), post: PENDING };
  await mockApi(page, state);
  await page.goto('/bauch-reset/');
  await fill(page);
  await page.click('#res button[type=submit]');
  await expect(page.locator('.msg[data-msg="err"]')).toBeVisible();
  expect(posts(state)).toEqual([]);
  await expect(page.locator('#res button[type=submit]')).toBeEnabled();
});

test('A13 Cloudflare blocked (e.g. a content blocker): nothing is sent, the error text shows', async ({ page }) => {
  await cloudflare(page, { block: true });
  await withKey(page, '/bauch-reset/');
  const state = { get: availability(), post: PENDING };
  await mockApi(page, state);
  await page.goto('/bauch-reset/');
  await fill(page);
  await page.click('#res button[type=submit]');
  await expect(page.locator('.msg[data-msg="err"]')).toBeVisible();
  expect(posts(state)).toEqual([]);
  await expect(page.locator('#res button[type=submit]')).toBeEnabled();
});

test('A13 an invalid site key in the page is ignored like no key', async ({ page }) => {
  const seen = await cloudflare(page);
  await withKey(page, '/bauch-reset/', 'bad key with spaces');
  const state = { get: availability(), post: PENDING };
  await mockApi(page, state);
  await page.goto('/bauch-reset/');
  await fill(page);
  await page.click('#res button[type=submit]');
  await expect(page.locator('.msg[data-msg="pending"]')).toBeVisible();
  expect(posts(state)[0]).not.toHaveProperty('turnstile_token');
  expect(seen).toEqual([]);
});

test('A13 postbuild writes a valid TURNSTILE_SITE_KEY into the two form pages and refuses a bad one', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fennly-program-'));
  try {
    for (const rel of ['bauch-reset/index.html', 'de/index.html', 'bauch-reset/bestaetigen/index.html']) {
      fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true });
      fs.copyFileSync(rel, path.join(tmp, rel));
    }
    const run = (key) =>
      execFileSync('node', ['scripts/program/postbuild.mjs'], {
        env: { ...process.env, PROGRAM_DIST: tmp, PROGRAM_API_URL: '', TURNSTILE_SITE_KEY: key },
        stdio: 'pipe',
      });
    expect(() => run('no spaces allowed')).toThrow();
    expect(fs.readFileSync(path.join(tmp, 'de/index.html'), 'utf8')).toContain(EMPTY_KEY);
    run(KEY);
    for (const rel of ['bauch-reset/index.html', 'de/index.html']) {
      expect(fs.readFileSync(path.join(tmp, rel), 'utf8')).toContain(`<meta name="fennly-turnstile-sitekey" content="${KEY}">`);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('A13 privacy page names Amazon SES with its region and what Turnstile collects (de and en)', () => {
  const html = fs.readFileSync('privacy/index.html', 'utf8');
  expect(html).not.toMatch(/\[Mail-Anbieter\]|\[mail provider\]/);
  for (const id of ['formularschutz', 'form-protection']) expect(html, id).toMatch(new RegExp(`<h3 id="${id}">`));
  // Amazon SES as processor, with the region the backend pins (eu-central-1, Frankfurt)
  expect(html).toContain('Amazon Web Services EMEA SARL, Luxemburg, mit dem Dienst Amazon SES');
  expect(html).toContain('Rechenzentrum in Frankfurt am Main');
  expect(html).toContain('data centre in Frankfurt, Germany');
  // the English sentence is as complete as the German one: address, content and delivery data
  expect(html).toContain('deine E-Mail-Adresse, den Inhalt der Mail und Versanddaten wie Zeitpunkt und Zustellstatus');
  expect(html).toContain('your email address, the content of the email and delivery data such as time and delivery status');
  // Turnstile: the signals from Cloudflare's Turnstile privacy addendum, loaded only on use
  for (const s of ['IP-Adresse, den Fingerabdruck der verschlüsselten Verbindung (TLS), die Kennung deines Browsers (User-Agent)', 'erst, wenn du ein Formular benutzt', 'in eigener Verantwortung']) {
    expect(html).toContain(s);
  }
  for (const s of ['IP address, the fingerprint of the encrypted connection (TLS), your browser\'s identifier (user agent)', 'only once you use a form', 'under its own responsibility']) {
    expect(html).toContain(s);
  }
});
