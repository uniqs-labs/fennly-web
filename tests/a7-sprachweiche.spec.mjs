// A7: language switch on the homepage. German visitors land on /de/ (the Januar-Bauch-Reset page)
// with query and #anchor; English stays as it was. The switch runs as the first script in <head>,
// before any style, so the English page is not painted first. / and /bauch-reset/ name each other
// with hreflang. Own file so the switch (one commit) can be reverted together with this test.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve('dist');
const read = (rel) => fs.readFileSync(path.join(dist, rel), 'utf8');

test.describe('A7 German browser', () => {
  test.use({ locale: 'de-DE' });
  test('lands on the German homepage, query kept', async ({ page }) => {
    await page.goto('/?utm_source=x');
    await expect(page).toHaveURL(/\/de\/\?utm_source=x$/);
    await expect(page.locator('h1')).toHaveText('In 30 Tagen deinen Bauch-Auslösern auf die Spur kommen.');
  });
  test('keeps the #anchor, the target on /de/ is in view', async ({ page }) => {
    await page.goto('/?utm_source=x#vormerken');
    await expect(page).toHaveURL(/\/de\/\?utm_source=x#vormerken$/);
    await expect(page.locator('#vormerken h2')).toBeInViewport();
  });
  test('?lang=en keeps the English homepage', async ({ page }) => {
    await page.goto('/?lang=en');
    await expect(page).toHaveURL(/\/\?lang=en$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});

test.describe('A7 English browser', () => {
  test.use({ locale: 'en-US' });
  test('stays on the English homepage; ?lang=de goes to /de/ with the anchor', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('[data-block="en"]')).toBeVisible();
    await page.goto('/?lang=de#fragen');
    await expect(page).toHaveURL(/\/de\/#fragen$/);
  });
  test('the DE button goes to /de/ and keeps query and anchor', async ({ page }) => {
    await page.goto('/?utm_source=y#faq');
    await page.locator('.lang button[data-lang="de"]').click();
    await expect(page).toHaveURL(/\/de\/\?utm_source=y#faq$/);
  });
});

test('A7 the switch is the first script in <head>, before any style', () => {
  const head = read('index.html').split('</head>')[0];
  const firstScript = head.indexOf('<script');
  expect(firstScript).toBeGreaterThan(-1);
  expect(head.slice(firstScript, head.indexOf('</script>', firstScript))).toContain("location.replace('/de/'");
  for (const tag of ['<style', '<link rel="stylesheet"', '<link rel="preload"']) {
    const at = head.indexOf(tag);
    if (at !== -1) expect(firstScript, tag).toBeLessThan(at);
  }
});

test('A7 hreflang: / and /bauch-reset/ name each other, /de/ is the same page', () => {
  const ALT = [
    '<link rel="alternate" hreflang="en" href="https://fennly.app/">',
    '<link rel="alternate" hreflang="de" href="https://fennly.app/bauch-reset/">',
    '<link rel="alternate" hreflang="x-default" href="https://fennly.app/">',
  ];
  for (const rel of ['index.html', 'bauch-reset/index.html', 'de/index.html']) {
    const head = read(rel).split('</head>')[0];
    for (const l of ALT) expect(head, `${rel}: ${l}`).toContain(l);
  }
  expect(read('de/index.html')).toContain('<link rel="canonical" href="https://fennly.app/bauch-reset/">');
});
