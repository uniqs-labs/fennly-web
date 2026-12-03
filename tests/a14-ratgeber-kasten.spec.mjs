// A14: the German guides point to the program instead of the app (copy section 16): one box after
// the article, labelled as an ad, title by topic, the copy text, "Anmeldung öffnet bald." while
// the sign-up is closed, "Zum Programm" to /bauch-reset/. No app box left in the German guides;
// English guides and the comparison page keep the engine's app boxes and get nothing new.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { COPY_FILE } from './copy.mjs';

const dist = path.resolve('dist');
const read = (rel) => fs.readFileSync(path.join(dist, rel), 'utf8');
const guides = (lang) => fs.readdirSync(path.join(dist, lang === 'de' ? 'de/ratgeber' : 'en/guides'))
  .filter((d) => fs.existsSync(path.join(dist, lang === 'de' ? 'de/ratgeber' : 'en/guides', d, 'index.html')));

// Copy section 16 from the snapshot, verbatim.
function copy16() {
  const md = fs.readFileSync(COPY_FILE, 'utf8');
  const sec = md.slice(md.indexOf('## 16.'));
  const label = /\*\*Kennzeichnung oben \(Pflicht\):\*\* (.+)/.exec(sec)[1].trim();
  const text = /\*\*Text:\*\* (.+)/.exec(sec)[1].trim();
  const button = /\*\*Button:\*\* (.+)/.exec(sec)[1].trim();
  const title = (topic) => new RegExp(`^  - ${topic}[^:]*: "([^"]+)"`, 'm').exec(sec)[1];
  const extra = /Zusatzsatz: "([^"]+)"/.exec(sec)[1];
  return { label, text, button, extra, titles: {
    lactose: title('Laktose'), fructose: title('Fruktose'), histamine: title('Histamin'),
    fodmap: title('FODMAP'), gluten: title('Gluten'), general: title('allgemein'),
  } };
}

// Topic per German guide as section 16 names it (Fruktose and Sorbit share one, FODMAP list and
// fructans too); everything else is "allgemein".
const TOPIC = {
  laktoseintoleranz: 'lactose', fruktoseintoleranz: 'fructose', sorbitunvertraeglichkeit: 'fructose',
  histaminintoleranz: 'histamine', fruktanunvertraeglichkeit: 'fodmap', 'fodmap-liste': 'fodmap',
  glutenunvertraeglichkeit: 'gluten',
};
const text = (html) => html.replace(/<[^>]+>/g, '');

test('A14 every German guide has the program box after the article and no app box', () => {
  const c = copy16();
  const slugs = guides('de');
  expect(slugs.length).toBeGreaterThanOrEqual(17);
  for (const slug of slugs) {
    const html = read(`de/ratgeber/${slug}/index.html`);
    const boxes = html.match(/<section class="pcta" id="program-cta"[\s\S]*?<\/section>/g) || [];
    expect(boxes, slug).toHaveLength(1);
    const box = boxes[0];
    expect(html.indexOf(box), slug).toBeGreaterThan(html.indexOf('</article>')); // never inside the text
    expect(box, slug).toContain(`aria-label="Anzeige"`);
    expect(text(box), slug).toContain(c.label);
    const topic = TOPIC[slug] || 'general';
    expect(/<p class="pcta-title">([^<]+)<\/p>/.exec(box)[1], slug).toBe(c.titles[topic]);
    expect(box.includes(c.extra), slug).toBe(topic === 'gluten');
    expect(text(box), slug).toContain(c.text);
    expect(text(box), slug).toContain('Anmeldung öffnet bald.');
    expect(box, slug).toContain(`<a class="pcta-btn" href="/bauch-reset/">${c.button}</a>`);
    expect(html, slug).not.toMatch(/id="cta-inline"|id="cta-end"|apps\.apple\.com|play\.google\.com/);
    expect(html.match(/<style id="pcta-css">/g), slug).toHaveLength(1);
  }
});

test('A14 English guides and the German comparison page keep the app boxes and get no program box', () => {
  const pages = [...guides('en').map((s) => `en/guides/${s}/index.html`), 'de/vergleich/fennly-vs-cara-care/index.html'];
  expect(pages.length).toBeGreaterThanOrEqual(10);
  for (const rel of pages) {
    const html = read(rel);
    expect(html, rel).toContain('id="cta-end"');
    expect(html, rel).not.toMatch(/pcta|program-cta|bauch-reset/);
  }
});

test('A14 a German guide on the phone: box visible, no horizontal scroll, nothing sent, the button leads to the program', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const requests = [];
  page.on('request', (r) => { if (!r.url().startsWith('http://localhost:4173/')) requests.push(r.url()); });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/de/ratgeber/glutenunvertraeglichkeit/');
  const box = page.locator('#program-cta');
  await box.scrollIntoViewIfNeeded();
  await expect(box).toBeVisible();
  await expect(box.locator('.pcta-label')).toHaveText('Anzeige · Angebot von Fennly');
  await expect(box.locator('.pcta-soon')).toHaveText('Anmeldung öffnet bald.');
  const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  expect(sw).toBeLessThanOrEqual(iw);
  await page.waitForTimeout(300);
  expect(requests).toEqual([]); // the guide itself calls nothing outside
  expect(errors).toEqual([]);
  await box.locator('.pcta-btn').click();
  await expect(page).toHaveURL(/\/bauch-reset\/$/);
});
