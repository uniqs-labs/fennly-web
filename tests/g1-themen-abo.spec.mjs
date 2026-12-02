// G1: Themen-Abo pages (de and en). Subscribe posts the chosen topics and shows the pending note;
// confirm (#t=) and unsubscribe (#u=) send nothing on load and POST the token only after the click;
// every field is disabled in the HTML, so without GUIDES_API_URL or without JavaScript nothing can
// be sent; confirm and unsubscribe are noindex; links (privacy section, imprint) have targets; the
// built pages are the sources (no clash with the content engine's output).
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GUIDES_API } from '../playwright.config.mjs';

const TOPICS = ['lactose', 'fructose_polyols', 'fructan_gos', 'histamine', 'gluten', 'stimulants', 'other_triggers', 'symptoms'];
const PAGES = {
  de: { subscribe: '/themen-abo/', confirm: '/themen-abo/bestaetigen/', unsubscribe: '/themen-abo/abmelden/' },
  en: { subscribe: '/topic-updates/', confirm: '/topic-updates/confirm/', unsubscribe: '/topic-updates/unsubscribe/' },
};
const PRIVACY = { de: '/privacy/#themen-abo', en: '/privacy/#topic-updates' };
const TOKEN = 'abcDEF0123456789_-abcDEF0123456789_-abcDEF0';
const HASH = { confirm: 't', unsubscribe: 'u' };

/** Intercepts the guides API; `state.answer` = {status, body}; `state.calls` records the POSTs. */
async function mockGuides(page, state) {
  state.calls = [];
  await page.route(`${GUIDES_API}**`, async (route) => {
    const req = route.request();
    state.calls.push({ method: req.method(), body: req.postData() });
    const a = state.answer || { status: 200, body: { result: 'pending' } };
    return route.fulfill({ status: a.status, json: a.body, headers: { 'access-control-allow-origin': '*' } });
  });
}

async function withoutApi(page, url) {
  await page.route(`**${url}`, async (route) => {
    const res = await route.fetch();
    const html = (await res.text()).replace(/<meta name="fennly-guides-api" content="[^"]*">/, '<meta name="fennly-guides-api" content="">');
    await route.fulfill({ response: res, body: html });
  });
}

async function fillValid(page) {
  await page.locator('input[value="histamine"]').check();
  await page.locator('input[value="lactose"]').check();
  await page.fill('input[name="email"]', 'anna@example.com');
  await page.locator('input[name="consent"]').check();
}

for (const lang of ['de', 'en']) {
  const P = PAGES[lang];

  test.describe(`G1 subscribe ${lang}`, () => {
    test('eight topics, consent with privacy link, POST with the chosen topics, then the pending note in focus', async ({ page }) => {
      const state = {};
      await mockGuides(page, state);
      await page.goto(P.subscribe);
      expect(await page.locator('fieldset').getAttribute('aria-describedby')).toBeNull(); // no error text before an error
      const boxes = page.locator('input[name="topics"]');
      await expect(boxes).toHaveCount(8);
      expect(await boxes.evaluateAll((els) => els.map((e) => e.value))).toEqual(TOPICS);
      await expect(page.locator(`label.box a[href="${PRIVACY[lang]}"]`)).toHaveCount(1);
      const hp = page.locator('input[name="fennly_hp"]');
      await expect(hp).not.toBeInViewport();
      await expect(hp).toHaveAttribute('tabindex', '-1');
      await expect(hp).toHaveAttribute('aria-hidden', 'true');

      await fillValid(page);
      await page.locator('button[type="submit"]').click();
      const note = page.locator('.msg[data-msg="pending"]');
      await expect(note).toBeVisible();
      await expect(note).toBeFocused();
      await expect(page.locator('#guides-form')).toBeHidden();
      expect(state.calls).toHaveLength(1);
      expect(JSON.parse(state.calls[0].body)).toEqual({
        action: 'subscribe', email: 'anna@example.com', lang, topics: ['lactose', 'histamine'], consent: true, website: '',
      });
    });

    test('no topic: a note, no request; a later problem replaces it; 429 and errors show their note', async ({ page }) => {
      const state = {};
      await mockGuides(page, state);
      await page.goto(P.subscribe);
      await page.fill('input[name="email"]', 'anna@example.com');
      await page.locator('input[name="consent"]').check();
      await page.locator('button[type="submit"]').click();
      await expect(page.locator('.msg[data-msg="topics"]')).toBeVisible();
      await expect(page.locator('fieldset')).toHaveAttribute('aria-invalid', 'true');
      await expect(page.locator('fieldset')).toHaveAttribute('aria-describedby', 'msg-topics');
      await expect(page.locator('input[name="topics"]').first()).toBeFocused();
      expect(state.calls).toEqual([]);

      await page.locator('input[value="gluten"]').check();
      await page.fill('input[name="email"]', '');
      await page.locator('button[type="submit"]').click();
      await expect(page.locator('.msg[data-msg="topics"]')).toBeHidden(); // no stale note
      expect(await page.locator('fieldset').getAttribute('aria-describedby')).toBeNull();
      expect(state.calls).toEqual([]);

      await page.fill('input[name="email"]', 'anna@example.com');
      state.answer = { status: 429, body: { result: 'err', reason: 'rate' } };
      await page.locator('button[type="submit"]').click();
      await expect(page.locator('.msg[data-msg="rate"]')).toBeVisible();
      state.answer = { status: 500, body: { result: 'err' } };
      await page.locator('button[type="submit"]').click();
      await expect(page.locator('.msg[data-msg="err"]')).toBeVisible();
      await expect(page.locator('.msg[data-msg="rate"]')).toBeHidden();
    });

    test('without consent the browser stops the form, nothing is sent', async ({ page }) => {
      const state = {};
      await mockGuides(page, state);
      await page.goto(P.subscribe);
      await page.locator('input[value="gluten"]').check();
      await page.fill('input[name="email"]', 'anna@example.com');
      await page.locator('button[type="submit"]').click();
      await page.waitForTimeout(200);
      expect(state.calls).toEqual([]);
    });
  });

  test.describe(`G1 confirm and unsubscribe ${lang}`, () => {
    for (const role of ['confirm', 'unsubscribe']) {
      const url = P[role];
      test(`${role}: nothing on load, POST with the #${HASH[role]}= token after the click, token leaves the address bar`, async ({ page }) => {
        const state = { answer: { status: 200, body: { result: 'ok' } } };
        await mockGuides(page, state);
        await page.goto(`${url}#${HASH[role]}=${TOKEN}`);
        await page.waitForTimeout(300);
        expect(state.calls).toEqual([]);
        await expect(page.locator('a.lang')).toHaveAttribute('href', new RegExp(`#${HASH[role]}=${TOKEN}$`));
        await page.locator('button[type="submit"]').click();
        await expect(page.locator('.msg[data-msg="ok"]')).toBeVisible();
        await expect(page.locator('.msg[data-msg="ok"]')).toBeFocused();
        expect(JSON.parse(state.calls[0].body)).toEqual({ action: role, token: TOKEN });
        expect(new URL(page.url()).hash).toBe('');
        expect(await page.locator('a.lang').getAttribute('href')).not.toContain('#');
      });

      test(`${role}: no token, or the other page's token, only shows the note`, async ({ page }) => {
        const state = {};
        await mockGuides(page, state);
        for (const hash of ['', `#${role === 'confirm' ? 'u' : 't'}=${TOKEN}`]) {
          await page.goto('about:blank');
          await page.goto(`${url}${hash}`);
          await expect(page.locator('.msg[data-msg="invalid"]')).toBeVisible();
          await expect(page.locator('button[type="submit"]')).toBeHidden();
        }
        expect(state.calls).toEqual([]);
      });

      test(`${role}: on an error the token stays for another try`, async ({ page }) => {
        const state = { answer: { status: 500, body: { result: 'err' } } };
        await mockGuides(page, state);
        await page.goto(`${url}#${HASH[role]}=${TOKEN}`);
        await page.locator('button[type="submit"]').click();
        await expect(page.locator('.msg[data-msg="err"]')).toBeVisible();
        expect(new URL(page.url()).hash).toBe(`#${HASH[role]}=${TOKEN}`);
        await expect(page.locator('button[type="submit"]')).toBeEnabled();
      });
    }

    test('confirm: expired and invalid links show their note with the way back to the form', async ({ page }) => {
      const state = { answer: { status: 200, body: { result: 'expired' } } };
      await mockGuides(page, state);
      await page.goto(`${P.confirm}#t=${TOKEN}`);
      await page.locator('button[type="submit"]').click();
      await expect(page.locator('.msg[data-msg="expired"]')).toBeVisible();
      await expect(page.locator(`.msg[data-msg="expired"] a[href="${P.subscribe}"]`)).toHaveCount(1);
      await page.goto('about:blank');
      await page.goto(`${P.confirm}#t=${TOKEN}`);
      state.answer = { status: 200, body: { result: 'invalid' } };
      await page.locator('button[type="submit"]').click();
      await expect(page.locator('.msg[data-msg="invalid"]')).toBeVisible();
    });

    test('a link opened in the same tab (only the #hash changes) works', async ({ page }) => {
      const state = { answer: { status: 200, body: { result: 'ok' } } };
      await mockGuides(page, state);
      await page.goto(P.confirm);
      await expect(page.locator('.msg[data-msg="invalid"]')).toBeVisible();
      await page.goto(`${P.confirm}#t=${TOKEN}`);
      await expect(page.locator('button[type="submit"]')).toBeVisible();
      await page.locator('button[type="submit"]').click();
      await expect(page.locator('.msg[data-msg="ok"]')).toBeVisible();
    });

    test('a network failure shows the error and the button comes back', async ({ page }) => {
      await page.route(`${GUIDES_API}**`, (route) => route.abort());
      await page.goto(`${P.confirm}#t=${TOKEN}`);
      await page.locator('button[type="submit"]').click();
      await expect(page.locator('.msg[data-msg="err"]')).toBeVisible();
      await expect(page.locator('button[type="submit"]')).toBeEnabled();
    });

    test('unsubscribe: an invalid answer shows the invalid note, not "try again"', async ({ page }) => {
      const state = { answer: { status: 200, body: { result: 'invalid' } } };
      await mockGuides(page, state);
      await page.goto(`${P.unsubscribe}#u=${TOKEN}`);
      await page.locator('button[type="submit"]').click();
      await expect(page.locator('.msg[data-msg="invalid"]')).toBeVisible();
      await expect(page.locator('.msg[data-msg="err"]')).toBeHidden();
    });
  });

  test(`G1 ${lang} without GUIDES_API_URL: all three forms locked, nothing sent, no note`, async ({ page }) => {
    const state = {};
    await mockGuides(page, state);
    for (const url of Object.values(P)) await withoutApi(page, url);
    await page.goto(P.subscribe);
    await expect(page.locator('button[type="submit"]')).toBeDisabled();
    await expect(page.locator('input[name="email"]')).toBeDisabled();
    await page.evaluate(() => document.getElementById('guides-form').dispatchEvent(new Event('submit', { cancelable: true })));
    for (const role of ['confirm', 'unsubscribe']) {
      await page.goto('about:blank');
      await page.goto(`${P[role]}#${HASH[role]}=${TOKEN}`);
      await expect(page.locator('button[type="submit"]')).toBeDisabled();
    }
    await page.waitForTimeout(200);
    await expect(page.locator('.msg:visible')).toHaveCount(0);
    expect(state.calls).toEqual([]);
  });

  test.describe(`G1 ${lang} without JavaScript`, () => {
    test.use({ javaScriptEnabled: false });
    test('the form cannot be sent, so no address lands in a URL', async ({ page }) => {
      await page.goto(P.subscribe);
      await expect(page.locator('button[type="submit"]')).toBeDisabled();
      await expect(page.locator('input[name="email"]')).toBeDisabled();
    });
  });
}

test('G1 no cookie and no storage after subscribing and confirming', async ({ page, context }) => {
  const state = { answer: { status: 200, body: { result: 'pending' } } };
  await mockGuides(page, state);
  await page.goto(PAGES.de.subscribe);
  await fillValid(page);
  await page.locator('button[type="submit"]').click();
  await expect(page.locator('.msg[data-msg="pending"]')).toBeVisible();
  state.answer = { status: 200, body: { result: 'ok' } };
  await page.goto(`${PAGES.de.confirm}#t=${TOKEN}`);
  await page.locator('button[type="submit"]').click();
  await expect(page.locator('.msg[data-msg="ok"]')).toBeVisible();
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test('G1 no horizontal scrolling at 320 px on all six pages', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const lang of ['de', 'en']) {
    for (const url of Object.values(PAGES[lang])) {
      await page.goto(url);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, url).toBeLessThanOrEqual(0);
    }
  }
});

test('G1 robots, referrer, sitemap and link targets', () => {
  const sitemap = fs.readFileSync(path.join('dist', 'sitemap.xml'), 'utf8');
  const privacy = fs.readFileSync(path.join('dist', 'privacy/index.html'), 'utf8');
  const imprint = fs.readFileSync(path.join('dist', 'impressum/index.html'), 'utf8');
  for (const lang of ['de', 'en']) {
    expect(privacy, PRIVACY[lang]).toContain(`id="${PRIVACY[lang].split('#')[1]}"`);
    for (const [role, url] of Object.entries(PAGES[lang])) {
      const html = fs.readFileSync(path.join('dist', url, 'index.html'), 'utf8');
      expect(html, url).toContain(role === 'subscribe' ? '<meta name="robots" content="index, follow">' : '<meta name="robots" content="noindex, nofollow">');
      expect(html, url).toContain('<meta name="referrer" content="no-referrer">');
      expect(sitemap.includes(`<loc>https://fennly.app${url}</loc>`), url).toBe(role === 'subscribe');
      for (const href of html.match(/href="\/impressum\/[^"]*"/g) || []) {
        const anchor = href.slice(6, -1).split('#')[1];
        if (anchor) expect(imprint, href).toContain(`id="${anchor}"`);
      }
    }
  }
});

test('G1 postbuild: no env keeps the forms locked, https sets the address, anything else fails', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'guides-dist-'));
  const pages = Object.values(PAGES).flatMap((p) => Object.values(p));
  const copy = () => {
    for (const url of pages) {
      fs.mkdirSync(path.join(tmp, url), { recursive: true });
      fs.copyFileSync(path.join(url.slice(1), 'index.html'), path.join(tmp, url, 'index.html'));
    }
  };
  const run = (env) => {
    try {
      execFileSync('node', ['scripts/guides/postbuild.mjs'], { env: { ...process.env, GUIDES_API_URL: '', ...env, GUIDES_DIST: tmp }, stdio: 'pipe' });
      return 0;
    } catch (e) {
      return e.status;
    }
  };
  const meta = (url) => /<meta name="fennly-guides-api" content="([^"]*)">/.exec(fs.readFileSync(path.join(tmp, url, 'index.html'), 'utf8'))[1];
  try {
    copy();
    expect(run({})).toBe(0);
    for (const url of pages) expect(meta(url), url).toBe('');
    copy();
    expect(run({ GUIDES_API_URL: 'http://insecure.example/x' })).toBe(1);
    for (const url of pages) expect(meta(url), url).toBe('');
    copy();
    expect(run({ GUIDES_API_URL: 'https://api.example/functions/v1/guide-subscribe?x=$&' })).toBe(0);
    for (const url of pages) expect(meta(url), url).toBe('https://api.example/functions/v1/guide-subscribe?x=$&');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('G1 the built pages are the sources (only the API address differs), no clash with the content engine', () => {
  const engine = JSON.parse(fs.readFileSync('content.config.json', 'utf8')).urlPatterns;
  const prefixes = Object.values(engine).flatMap((p) => Object.values(p)).map((p) => p.split('{')[0]).concat(['/knowledge/']);
  for (const lang of ['de', 'en']) {
    for (const url of Object.values(PAGES[lang])) {
      expect(prefixes.some((p) => url.startsWith(p)), url).toBe(false);
      const built = fs.readFileSync(path.join('dist', url, 'index.html'), 'utf8').replace(/<meta name="fennly-guides-api" content="[^"]*">/, '<meta name="fennly-guides-api" content="">');
      expect(built, url).toBe(fs.readFileSync(path.join(url.slice(1), 'index.html'), 'utf8'));
    }
  }
  expect(fs.readFileSync(path.join('dist', 'assets/guides/guides.js'), 'utf8')).toBe(fs.readFileSync('assets/guides/guides.js', 'utf8'));
});
