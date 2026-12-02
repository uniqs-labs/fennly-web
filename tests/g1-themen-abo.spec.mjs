// G1: Themen-Abo pages (de and en). Subscribe posts the chosen topics and shows the pending note;
// confirm and unsubscribe send nothing on load and POST the #hash token only after the click;
// without GUIDES_API_URL every form is quietly locked; confirm and unsubscribe are noindex; the
// built pages are the sources (no clash with the content engine's output).
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { GUIDES_API } from '../playwright.config.mjs';

const TOPICS = ['lactose', 'fructose_polyols', 'fructan_gos', 'histamine', 'gluten', 'stimulants', 'other_triggers', 'symptoms'];
const PAGES = {
  de: { subscribe: '/themen-abo/', confirm: '/themen-abo/bestaetigen/', unsubscribe: '/themen-abo/abmelden/' },
  en: { subscribe: '/topic-updates/', confirm: '/topic-updates/confirm/', unsubscribe: '/topic-updates/unsubscribe/' },
};
const TOKEN = 'abcDEF0123456789_-abcDEF0123456789_-abcDEF0';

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

for (const lang of ['de', 'en']) {
  const P = PAGES[lang];

  test.describe(`G1 subscribe ${lang}`, () => {
    test('eight topics, consent with privacy link, POST with the chosen topics, then the pending note', async ({ page }) => {
      const state = {};
      await mockGuides(page, state);
      await page.goto(P.subscribe);
      const boxes = page.locator('input[name="topics"]');
      await expect(boxes).toHaveCount(8);
      expect(await boxes.evaluateAll((els) => els.map((e) => e.value))).toEqual(TOPICS);
      await expect(page.locator('label.box a[href="/privacy/#themen-abo"]')).toHaveCount(1);
      const hp = page.locator('input[name="website"]');
      await expect(hp).not.toBeInViewport();
      await expect(hp).toHaveAttribute('tabindex', '-1');
      await expect(hp).toHaveAttribute('aria-hidden', 'true');

      await page.locator('input[value="histamine"]').check();
      await page.locator('input[value="lactose"]').check();
      await page.fill('input[name="email"]', 'anna@example.com');
      await page.locator('input[name="consent"]').check();
      await page.locator('button[type="submit"]').click();
      await expect(page.locator('.msg[data-msg="pending"]')).toBeVisible();
      await expect(page.locator('#guides-form')).toBeHidden();
      expect(state.calls).toHaveLength(1);
      expect(JSON.parse(state.calls[0].body)).toEqual({
        action: 'subscribe', email: 'anna@example.com', lang, topics: ['lactose', 'histamine'], consent: true, website: '',
      });
    });

    test('no topic: a note, no request; 429 and errors show their note', async ({ page }) => {
      const state = {};
      await mockGuides(page, state);
      await page.goto(P.subscribe);
      await page.fill('input[name="email"]', 'anna@example.com');
      await page.locator('input[name="consent"]').check();
      await page.locator('button[type="submit"]').click();
      await expect(page.locator('.msg[data-msg="topics"]')).toBeVisible();
      expect(state.calls).toEqual([]);

      await page.locator('input[value="gluten"]').check();
      state.answer = { status: 429, body: { result: 'err', reason: 'rate' } };
      await page.locator('button[type="submit"]').click();
      await expect(page.locator('.msg[data-msg="rate"]')).toBeVisible();
      state.answer = { status: 500, body: { result: 'err' } };
      await page.locator('button[type="submit"]').click();
      await expect(page.locator('.msg[data-msg="err"]')).toBeVisible();
      await expect(page.locator('.msg[data-msg="pending"]')).toBeHidden();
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
    for (const [role, url] of [['confirm', P.confirm], ['unsubscribe', P.unsubscribe]]) {
      test(`${role}: nothing on load, POST with the #hash token after the click, token leaves the address bar`, async ({ page }) => {
        const state = { answer: { status: 200, body: { result: 'ok' } } };
        await mockGuides(page, state);
        await page.goto(`${url}#${role === 'confirm' ? 't' : 'u'}=${TOKEN}`);
        await page.waitForTimeout(300);
        expect(state.calls).toEqual([]);
        await page.locator('button[type="submit"]').click();
        await expect(page.locator('.msg[data-msg="ok"]')).toBeVisible();
        expect(JSON.parse(state.calls[0].body)).toEqual({ action: role, token: TOKEN });
        expect(new URL(page.url()).hash).toBe('');
      });

      test(`${role}: without a token only the note, no button`, async ({ page }) => {
        const state = {};
        await mockGuides(page, state);
        await page.goto(url);
        await expect(page.locator('.msg[data-msg="invalid"]')).toBeVisible();
        await expect(page.locator('button[type="submit"]')).toBeHidden();
        expect(state.calls).toEqual([]);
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
  });

  test(`G1 ${lang} without GUIDES_API_URL: all three forms locked, nothing sent, no note`, async ({ page }) => {
    const state = {};
    await mockGuides(page, state);
    for (const url of Object.values(P)) await withoutApi(page, url);
    await page.goto(P.subscribe);
    await expect(page.locator('button[type="submit"]')).toBeDisabled();
    await expect(page.locator('input[name="email"]')).toBeDisabled();
    await page.evaluate(() => document.getElementById('guides-form').dispatchEvent(new Event('submit', { cancelable: true })));
    for (const url of [P.confirm, P.unsubscribe]) {
      await page.goto(`${url}#t=${TOKEN}`);
      await expect(page.locator('button[type="submit"]')).toBeDisabled();
    }
    await page.waitForTimeout(200);
    await expect(page.locator('.msg:visible')).toHaveCount(0);
    expect(state.calls).toEqual([]);
  });
}

test('G1 robots: subscribe pages indexable, confirm and unsubscribe noindex; no referrer', () => {
  for (const lang of ['de', 'en']) {
    for (const [role, url] of Object.entries(PAGES[lang])) {
      const html = fs.readFileSync(path.join('dist', url, 'index.html'), 'utf8');
      expect(html, url).toContain(role === 'subscribe' ? '<meta name="robots" content="index, follow">' : '<meta name="robots" content="noindex, nofollow">');
      expect(html, url).toContain('<meta name="referrer" content="no-referrer">');
    }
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
