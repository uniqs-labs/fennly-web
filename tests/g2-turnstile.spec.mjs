// G2: Cloudflare Turnstile on the Themen-Abo forms (de and en), the same switch as the reservation
// form (A13): the build env TURNSTILE_SITE_KEY goes into <meta name="fennly-turnstile-sitekey"> on
// the two subscribe pages. Without it nothing loads from Cloudflare and the POST is unchanged; with
// it the script loads only once the form is used, every send carries a fresh token (action
// "subscribe", the page language), and a failed check sends nothing. Confirm and unsubscribe pages
// never load Turnstile. Cloudflare is replaced by a fake script: nothing leaves the machine.
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GUIDES_API } from '../playwright.config.mjs';

const KEY = '1x00000000000000000000AA'; // Cloudflare's public dummy site key format
const EMPTY_KEY = '<meta name="fennly-turnstile-sitekey" content="">';
const CF = 'https://challenges.cloudflare.com/';
const SUBSCRIBE = { de: '/themen-abo/', en: '/topic-updates/' };
const OTHER = ['/themen-abo/bestaetigen/', '/themen-abo/abmelden/', '/topic-updates/confirm/', '/topic-updates/unsubscribe/'];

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

async function mockGuides(page, state) {
  state.calls = [];
  await page.route(`${GUIDES_API}**`, async (route) => {
    const req = route.request();
    state.calls.push(JSON.parse(req.postData() || 'null'));
    const a = state.answer || { status: 200, body: { result: 'pending' } };
    return route.fulfill({ status: a.status, json: a.body, headers: { 'access-control-allow-origin': '*' } });
  });
}

async function withKey(page, url) {
  await page.route(`**${url}`, async (route) => {
    const res = await route.fetch();
    const html = (await res.text()).replace(/<meta name="fennly-turnstile-sitekey" content="[^"]*">/, `<meta name="fennly-turnstile-sitekey" content="${KEY}">`);
    await route.fulfill({ response: res, body: html });
  });
}

async function cloudflare(page) {
  const seen = [];
  page.on('request', (r) => { if (r.url().startsWith(CF)) seen.push(r.url()); });
  await page.route(`${CF}**`, (route) => route.fulfill({ contentType: 'text/javascript', body: FAKE }));
  return seen;
}

async function fill(page) {
  await page.locator('input[value="histamine"]').check();
  await page.fill('input[name="email"]', 'anna@example.com');
  await page.locator('input[name="consent"]').check();
}

test('G2 sources: empty site key and turnstile.js before guides.js on the subscribe pages only', () => {
  for (const f of ['themen-abo/index.html', 'topic-updates/index.html']) {
    const html = fs.readFileSync(f, 'utf8');
    expect(html, f).toContain(EMPTY_KEY);
    const ts = html.indexOf('<script src="/assets/turnstile.js" defer></script>');
    expect(ts, f).toBeGreaterThan(0);
    expect(html.indexOf('<script src="/assets/guides/guides.js" defer></script>'), f).toBeGreaterThan(ts);
  }
  for (const f of ['themen-abo/bestaetigen/index.html', 'themen-abo/abmelden/index.html', 'topic-updates/confirm/index.html', 'topic-updates/unsubscribe/index.html']) {
    const html = fs.readFileSync(f, 'utf8');
    expect(html, f).not.toContain('fennly-turnstile-sitekey');
    expect(html, f).not.toContain('/assets/turnstile.js');
  }
});

for (const lang of ['de', 'en']) {
  const url = SUBSCRIBE[lang];

  test(`G2 ${lang} without a site key: nothing from Cloudflare, the same body as before`, async ({ page }) => {
    const seen = await cloudflare(page);
    const state = {};
    await mockGuides(page, state);
    await page.goto(url);
    await fill(page);
    await page.locator('button[type="submit"]').click();
    await expect(page.locator('.msg[data-msg="pending"]')).toBeVisible();
    expect(state.calls).toEqual([{ action: 'subscribe', email: 'anna@example.com', lang, topics: ['histamine'], consent: true, website: '' }]);
    expect(seen).toEqual([]);
  });

  test(`G2 ${lang} with a site key: loads on first use, a fresh token per send, action subscribe`, async ({ page }) => {
    const seen = await cloudflare(page);
    await withKey(page, url);
    const state = { answer: { status: 429, body: { result: 'err', reason: 'rate' } } };
    await mockGuides(page, state);
    await page.goto(url);
    await page.waitForTimeout(300);
    expect(seen).toEqual([]);
    await fill(page);
    await expect.poll(() => seen.length).toBe(1);
    await page.locator('button[type="submit"]').click();
    await expect(page.locator('.msg[data-msg="rate"]')).toBeVisible();
    state.answer = { status: 200, body: { result: 'pending' } };
    await page.locator('button[type="submit"]').click();
    await expect(page.locator('.msg[data-msg="pending"]')).toBeVisible();
    expect(state.calls.map((b) => b.turnstile_token)).toEqual(['fake-token-1', 'fake-token-2']);
    expect(state.calls[1]).toEqual({ action: 'subscribe', email: 'anna@example.com', lang, topics: ['histamine'], consent: true, website: '', turnstile_token: 'fake-token-2' });
    const ts = await page.evaluate(() => ({ renders: window.__ts.renders, resets: window.__ts.resets }));
    expect(ts).toEqual({
      renders: [{ inForm: true, sitekey: KEY, action: 'subscribe', language: lang, appearance: 'interaction-only', execution: 'execute', responseField: false }],
      resets: 2,
    });
  });
}

test('G2 a failed check sends nothing and shows the error note', async ({ page }) => {
  await page.addInitScript(() => { window.__tsMode = 'error'; });
  await cloudflare(page);
  await withKey(page, '/themen-abo/');
  const state = {};
  await mockGuides(page, state);
  await page.goto('/themen-abo/');
  await fill(page);
  await page.locator('button[type="submit"]').click();
  await expect(page.locator('.msg[data-msg="err"]')).toBeVisible();
  expect(state.calls).toEqual([]);
  await expect(page.locator('button[type="submit"]')).toBeEnabled();
});

test('G2 an empty token is refused like a failed check: nothing is sent', async ({ page }) => {
  await page.addInitScript(() => { window.__tsMode = 'empty'; });
  await cloudflare(page);
  await withKey(page, '/topic-updates/');
  const state = {};
  await mockGuides(page, state);
  await page.goto('/topic-updates/');
  await fill(page);
  await page.locator('button[type="submit"]').click();
  await expect(page.locator('.msg[data-msg="err"]')).toBeVisible();
  expect(state.calls).toEqual([]);
  await expect(page.locator('button[type="submit"]')).toBeEnabled();
});

for (const url of OTHER) {
  test(`G2 ${url} never loads Turnstile`, async ({ page }) => {
    const seen = await cloudflare(page);
    await mockGuides(page, {});
    await page.goto(`${url}#t=abcDEF0123456789_-abcDEF0123456789_-abcDEF0`);
    await page.waitForTimeout(300);
    expect(seen).toEqual([]);
  });
}

test('G2 postbuild writes a valid TURNSTILE_SITE_KEY into the two subscribe pages and refuses a bad one', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fennly-guides-ts-'));
  try {
    for (const rel of ['themen-abo/index.html', 'themen-abo/bestaetigen/index.html', 'themen-abo/abmelden/index.html', 'topic-updates/index.html', 'topic-updates/confirm/index.html', 'topic-updates/unsubscribe/index.html']) {
      fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true });
      fs.copyFileSync(rel, path.join(tmp, rel));
    }
    const run = (key) =>
      execFileSync('node', ['scripts/guides/postbuild.mjs'], { env: { ...process.env, GUIDES_DIST: tmp, GUIDES_API_URL: '', TURNSTILE_SITE_KEY: key }, stdio: 'pipe' });
    expect(() => run('no spaces allowed')).toThrow();
    expect(fs.readFileSync(path.join(tmp, 'themen-abo/index.html'), 'utf8')).toContain(EMPTY_KEY);
    run(KEY);
    for (const rel of ['themen-abo/index.html', 'topic-updates/index.html']) {
      expect(fs.readFileSync(path.join(tmp, rel), 'utf8')).toContain(`<meta name="fennly-turnstile-sitekey" content="${KEY}">`);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
