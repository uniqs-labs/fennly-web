// A13: Cloudflare Turnstile and the program pages. The site key comes from the build env
// TURNSTILE_SITE_KEY (postbuild writes it into <meta name="fennly-turnstile-sitekey">). While the
// sign-up is closed (decision 2026-12-03) the program pages have no form and do not load
// turnstile.js, so nothing loads from Cloudflare, with or without a key. The form and its Turnstile
// tests come back with the opening. Cloudflare is replaced by a fake script: nothing leaves the
// machine.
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

test('A13 the source pages keep the empty site key; while the sign-up is closed they load no turnstile.js', () => {
  for (const f of ['bauch-reset/index.html', 'de/index.html']) {
    const html = fs.readFileSync(f, 'utf8');
    expect(html, f).toContain(EMPTY_KEY);
    expect(html, f).not.toContain('/assets/turnstile.js');
    expect(html, f).not.toMatch(/challenges\.cloudflare\.com/);
    expect(html, f).toContain('<script src="/assets/de/programm/program.js" defer></script>');
  }
  expect(fs.readFileSync('bauch-reset/bestaetigen/index.html', 'utf8')).not.toContain('fennly-turnstile-sitekey');
});

for (const url of PAGES) {
  test(`A13 ${url} with a site key: no form, nothing from Cloudflare, nothing sent`, async ({ page }) => {
    const seen = await cloudflare(page);
    await withKey(page, url);
    const state = { get: availability() };
    await mockApi(page, state);
    await page.goto(url);
    await page.locator('#vormerken .soon').scrollIntoViewIfNeeded();
    await page.locator('#vormerken .soon').click();
    await page.keyboard.press('Tab');
    await page.waitForTimeout(500);
    expect(seen).toEqual([]);
    await expect(page.locator('.ts, form')).toHaveCount(0);
    expect(await page.evaluate(() => typeof window.turnstile)).toBe('undefined');
    expect(state.calls.filter((c) => c.method !== 'GET')).toEqual([]);
  });
}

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
