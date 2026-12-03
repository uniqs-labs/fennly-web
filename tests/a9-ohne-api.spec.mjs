// A9: without PROGRAM_API_URL (before the start, or after the rollback removed it) the build keeps
// the empty API meta tag. Then no request goes out and the static state (25 free) stays; while the
// sign-up is closed the page shows the note "Anmeldung öffnet bald." instead of the form. The test serves the built page with the meta tag emptied, which
// is exactly what postbuild.mjs writes when the env is not set.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { PAGES, availability, mockApi } from './helpers.mjs';

const EMPTY = '<meta name="fennly-program-api" content="">';

test('A9 the source pages keep the empty API meta tag (the no-env default)', () => {
  for (const f of ['bauch-reset/index.html', 'de/index.html', 'bauch-reset/bestaetigen/index.html']) {
    expect(fs.readFileSync(f, 'utf8'), f).toContain(EMPTY);
  }
});

for (const url of PAGES) {
  test(`A9 ${url} without API: the static state and the note, nothing sent`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const state = { get: availability({ seats_left: 3 }) };
    await mockApi(page, state); // records any request to the program API
    await page.route(`**${url}`, async (route) => {
      const res = await route.fetch();
      const html = (await res.text()).replace(/<meta name="fennly-program-api" content="[^"]*">/, EMPTY);
      await route.fulfill({ response: res, body: html });
    });
    await page.goto(url);

    await expect(page.locator('.seat-main')).toHaveText('Noch 25 von 25 begleiteten Plätzen frei');
    await expect(page.locator('#vormerken .soon')).toHaveText('Anmeldung öffnet bald.');
    await expect(page.locator('form, input, button, .msg')).toHaveCount(0);
    await page.waitForTimeout(300);
    expect(state.calls).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('A9 confirmation page without API: the button is locked, nothing sent, no error text', async ({ page }) => {
  const state = { post: { status: 200, body: { result: 'ok' } } };
  await mockApi(page, state);
  await page.route('**/bauch-reset/bestaetigen/', async (route) => {
    const res = await route.fetch();
    const html = (await res.text()).replace(/<meta name="fennly-program-api" content="[^"]*">/, EMPTY);
    await route.fulfill({ response: res, body: html });
  });
  await page.goto('/bauch-reset/bestaetigen/#t=abcDEF0123456789_-abcDEF0123456789_-abcDEF0');
  await expect(page.locator('#confirm')).toBeDisabled();
  await expect(page.locator('.msg:visible')).toHaveCount(0);
  expect(state.calls).toEqual([]);
});
