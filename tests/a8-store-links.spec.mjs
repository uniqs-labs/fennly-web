// A8: /bauch-reset/ and /de/ show the way to the free app: App Store and Google Play buttons with
// the labels of the German homepage block, tagged like on the homepage (pt, ct, mt for Apple,
// referrer for Play; web_de, or gads_de for a paid click).
import { test, expect } from '@playwright/test';
import { PAGES, availability, mockApi } from './helpers.mjs';

for (const url of PAGES) {
  test.describe(`A8 store links ${url}`, () => {
    test.beforeEach(async ({ page }) => { await mockApi(page, { get: availability() }); });

    test('both stores, labels from the German homepage, tagged web_de', async ({ page }) => {
      await page.goto(url);
      const apple = page.locator('footer a.store[href*="apps.apple.com"]');
      const play = page.locator('footer a.store[href*="play.google.com"]');
      await expect(apple).toHaveCount(1);
      await expect(play).toHaveCount(1);
      await expect(apple.locator('.s')).toHaveText('Laden im');
      await expect(apple.locator('.b')).toHaveText('App Store');
      await expect(play.locator('.s')).toHaveText('Jetzt bei');
      await expect(play.locator('.b')).toHaveText('Google Play');
      await expect(apple).toBeVisible();
      const a = new URL(await apple.getAttribute('href'));
      expect(a.pathname).toBe('/de/app/id6790508044');
      expect(a.searchParams.get('pt')).toBe('129105472');
      expect(a.searchParams.get('ct')).toBe('web_de');
      expect(a.searchParams.get('mt')).toBe('8');
      const p = new URL(await play.getAttribute('href'));
      expect(p.searchParams.get('id')).toBe('lu.uniqs.fennly');
      expect(p.searchParams.get('hl')).toBe('de');
      expect(p.searchParams.get('referrer')).toBe('utm_source=fennly.app&utm_medium=web&utm_campaign=web_de');
    });

    test('a paid click is tagged gads_de', async ({ page }) => {
      await page.goto(`${url}?gclid=abc`);
      const a = new URL(await page.locator('footer a.store[href*="apps.apple.com"]').getAttribute('href'));
      expect(a.searchParams.get('ct')).toBe('gads_de');
      const p = new URL(await page.locator('footer a.store[href*="play.google.com"]').getAttribute('href'));
      expect(p.searchParams.get('referrer')).toBe('utm_source=google&utm_medium=cpc&utm_campaign=gads_de');
    });
  });
}
