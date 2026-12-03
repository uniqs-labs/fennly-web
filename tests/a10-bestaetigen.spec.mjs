// A10: the confirmation page of the Vormerkung (Double-Opt-in). The mail links
// /bauch-reset/bestaetigen/#t=<token>; the page takes the token out of the address bar, sends
// NOTHING on load (mail scanners that open links confirm nothing) and confirms only on the button
// (POST {action:'confirm', token}). Answers: ok and wait in the copy's wording (§13), expired,
// invalid, closed, err. noindex, no referrer.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { mockApi } from './helpers.mjs';
import { API } from '../playwright.config.mjs';

const PAGE = '/bauch-reset/bestaetigen/';
const TOKEN = 'abcDEF0123456789_-abcDEF0123456789_-abcDEF0'; // 43 base64url characters

const ANSWERS = [
  { status: 200, result: 'ok', text: 'Dein Platz ist vorgemerkt. Wir melden uns innerhalb von 24 Stunden persönlich per Mail bei dir.' },
  { status: 200, result: 'wait', text: 'Die begleiteten Plätze sind gerade vergeben. Du stehst auf der Warteliste und rückst nach, sobald ein Platz frei wird.' },
  { status: 410, result: 'expired', text: 'Dieser Link ist abgelaufen. Merk dich bitte noch einmal vor, dann schicken wir dir einen neuen. Zur Vormerkung' },
  { status: 404, result: 'invalid', text: 'Dieser Link ist ungültig oder wurde durch einen neueren ersetzt. Nimm bitte den Link aus der neuesten Mail oder merk dich noch einmal vor. Zur Vormerkung' },
  { status: 409, result: 'closed', text: 'Die Anmeldung ist geschlossen.' },
  { status: 500, result: 'err', text: 'Das hat leider nicht geklappt. Bitte versuch es gleich noch einmal.' },
];

for (const a of ANSWERS) {
  test(`A10 click → ${a.result}`, async ({ page }) => {
    const state = { post: { status: a.status, body: { result: a.result } } };
    await mockApi(page, state);
    await page.goto(`${PAGE}#t=${TOKEN}`);
    await page.click('#confirm');
    await expect(page.locator(`.msg[data-msg="${a.result}"]`)).toBeVisible();
    await expect(page.locator(`.msg[data-msg="${a.result}"]`)).toHaveText(a.text);
    await expect(page.locator('.msg:visible')).toHaveCount(1);
    expect(state.calls.filter((c) => c.method === 'POST').map((c) => JSON.parse(c.body))).toEqual([{ action: 'confirm', token: TOKEN }]);
  });
}

test('A10 opening the link sends nothing (mail scanners); the token leaves the address bar after a final answer', async ({ page }) => {
  const state = { post: { status: 200, body: { result: 'ok' } } };
  await mockApi(page, state);
  await page.goto(`${PAGE}#t=${TOKEN}`);
  await page.waitForTimeout(400);
  expect(state.calls).toEqual([]);
  await expect(page.locator('#confirm')).toBeEnabled();
  await page.click('#confirm');
  await expect(page.locator('.msg[data-msg="ok"]')).toBeVisible();
  expect(new URL(page.url()).hash).toBe('#ok');
});

test('A10 after an error the token stays: reloading and trying again works', async ({ page }) => {
  const state = { post: { status: 500, body: { result: 'err' } } };
  await mockApi(page, state);
  await page.goto(`${PAGE}#t=${TOKEN}`);
  await page.click('#confirm');
  await expect(page.locator('.msg[data-msg="err"]')).toBeVisible();
  expect(new URL(page.url()).hash).toBe(`#t=${TOKEN}`);
  state.post = { status: 200, body: { result: 'wait' } };
  await page.reload();
  await page.click('#confirm');
  await expect(page.locator('.msg[data-msg="wait"]')).toBeVisible();
});

test('A10 a network failure and an answer without JSON both show the error text', async ({ page }) => {
  await page.route(`${API}**`, (route) => route.abort('failed'));
  await page.goto(`${PAGE}#t=${TOKEN}`);
  await page.click('#confirm');
  await expect(page.locator('.msg[data-msg="err"]')).toBeVisible();
  await page.unroute(`${API}**`);
  await page.route(`${API}**`, (route) => route.fulfill({ status: 502, contentType: 'text/html', body: '<h1>Bad gateway</h1>' }));
  await page.click('#confirm');
  await expect(page.locator('.msg[data-msg="err"]')).toBeVisible();
  await expect(page.locator('.msg:visible')).toHaveCount(1);
});

test('A10 a double click sends one request', async ({ page }) => {
  const state = { post: { status: 200, body: { result: 'ok' } } };
  await mockApi(page, state);
  await page.goto(`${PAGE}#t=${TOKEN}`);
  await page.locator('#confirm').dblclick();
  await expect(page.locator('.msg[data-msg="ok"]')).toBeVisible();
  expect(state.calls.filter((c) => c.method === 'POST')).toHaveLength(1);
});

test('A10 a link with extra parameters after the token still works', async ({ page }) => {
  const state = { post: { status: 200, body: { result: 'ok' } } };
  await mockApi(page, state);
  await page.goto(`${PAGE}#t=${TOKEN}&utm_source=mail`);
  await page.click('#confirm');
  await expect(page.locator('.msg[data-msg="ok"]')).toBeVisible();
  expect(JSON.parse(state.calls[0].body)).toEqual({ action: 'confirm', token: TOKEN });
});

test('A10 no or a malformed token: invalid at once, no request', async ({ page }) => {
  const state = { post: { status: 200, body: { result: 'ok' } } };
  await mockApi(page, state);
  for (const hash of ['', '#t=short', `#t=${TOKEN}x`, '#x=1']) {
    await page.goto(`${PAGE}${hash}`);
    await expect(page.locator('.msg[data-msg="invalid"]')).toBeVisible();
    await expect(page.locator('#ask')).toBeHidden();
  }
  expect(state.calls).toEqual([]);
});

test('A10 after an error the button stays for another try', async ({ page }) => {
  const state = { post: { status: 500, body: { result: 'err' } } };
  await mockApi(page, state);
  await page.goto(`${PAGE}#t=${TOKEN}`);
  await page.click('#confirm');
  await expect(page.locator('.msg[data-msg="err"]')).toBeVisible();
  await expect(page.locator('#confirm')).toBeVisible();
  await expect(page.locator('#confirm')).toBeEnabled();
});

test('A10 the built page: noindex, no referrer, API address set, not in the sitemap', () => {
  const html = fs.readFileSync(path.resolve('dist/bauch-reset/bestaetigen/index.html'), 'utf8');
  expect(html).toContain('<meta name="robots" content="noindex, nofollow">');
  expect(html).toContain('<meta name="referrer" content="no-referrer">');
  expect(html).toMatch(/<meta name="fennly-program-api" content="https:\/\/[^"]+">/);
  expect(fs.readFileSync(path.resolve('dist/sitemap.xml'), 'utf8')).not.toContain('bestaetigen');
});

test('A10 after a final answer, reloading shows the same answer without a request and without the token', async ({ page }) => {
  const state = { post: { status: 200, body: { result: 'wait' } } };
  await mockApi(page, state);
  await page.goto(`${PAGE}#t=${TOKEN}`);
  await page.click('#confirm');
  await expect(page.locator('.msg[data-msg="wait"]')).toBeVisible();
  expect(new URL(page.url()).hash).toBe('#wait');
  await page.reload();
  await expect(page.locator('.msg[data-msg="wait"]')).toBeVisible();
  await expect(page.locator('#ask')).toBeHidden();
  expect(state.calls.filter((c) => c.method === 'POST')).toHaveLength(1);
});

test('A10 an unknown answer shows the error text', async ({ page }) => {
  await mockApi(page, { post: { status: 200, body: { result: 'weird' } } });
  await page.goto(`${PAGE}#t=${TOKEN}`);
  await page.click('#confirm');
  await expect(page.locator('.msg[data-msg="err"]')).toBeVisible();
});
