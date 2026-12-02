// A5: seat card, activity, deadline, buttons and the mobile bar follow copy sections 2, 13 and 14
// with mocked availability; no horizontal scroll at 390/820/1440.
import { test, expect } from '@playwright/test';
import { PAGES, availability, mockApi } from './helpers.mjs';

const NOW = new Date('2026-12-01T12:00:00+01:00');

// Copy §2 (main line, extra line, marker), §14 (bar short form), button label at 0.
const SEATS = [
  { free: 18, stage: 'calm', main: 'Noch 18 von 25 begleiteten Plätzen frei', sub: 'Begrenzt, weil deine Fachkraft jede Frage persönlich beantwortet.', pill: 'Januar-Gruppe', bar: 'Noch 18 von 25 frei', btn: 'Platz vormerken' },
  { free: 8, stage: 'few', main: 'Nur noch 8 begleitete Plätze frei', sub: 'Mehr als die Hälfte der Gruppe steht.', pill: 'Januar-Gruppe', bar: 'Noch 8 von 25 frei', btn: 'Platz vormerken' },
  { free: 3, stage: 'scarce', main: 'Nur noch 3 begleitete Plätze frei', sub: 'Danach erst wieder in der Februar-Gruppe.', pill: 'Fast ausgebucht', bar: 'Nur noch 3 frei', btn: 'Platz vormerken' },
  { free: 1, stage: 'last', main: 'Letzter begleiteter Platz frei', sub: 'Wer zuerst vormerkt, ist dabei.', pill: 'Letzter Platz', bar: 'Letzter Platz frei', btn: 'Platz vormerken' },
  { free: 0, stage: 'full', main: 'Begleitete Plätze ausgebucht', sub: 'Wird ein Platz frei oder startet die Februar-Gruppe, schreiben wir dir zuerst.', pill: 'Warteliste offen', bar: 'Ausgebucht, Warteliste offen', btn: 'Auf die Warteliste' },
];

// Copy §2 Frist-Zeile; hot = the bar shows the deadline instead of the seats (§14, last 48 h).
const CLOCKS = [
  { at: '2026-12-01T12:00:00+01:00', text: 'Anmeldeschluss: Sonntag, 10. Januar', hot: false },
  { at: '2027-01-05T10:00:00+01:00', text: 'Noch 6 Tage bis zum Anmeldeschluss', hot: false },
  { at: '2027-01-09T20:00:00+01:00', text: 'Anmeldeschluss in 27 Std. 59 Min.', hot: true },
  { at: '2027-01-10T15:00:00+01:00', text: 'Anmeldeschluss heute um 23:59 Uhr', hot: true },
];

const ago = (min) => new Date(NOW.getTime() - min * 60e3).toISOString();
// Copy §2 Aktivitätszeile, strongest true signal first.
const ACTIVITY = [
  { a: { last_at: ago(12), n_today: 1, n_7d: 5, n_total: 9 }, text: 'Neue Vormerkung vor 12 Min.' },
  { a: { last_at: ago(180), n_today: 3, n_7d: 5, n_total: 9 }, text: 'Heute 3 neue Vormerkungen' },
  { a: { last_at: ago(180), n_today: 1, n_7d: 5, n_total: 9 }, text: 'Letzte Vormerkung vor 3 Std.' },
  { a: { last_at: ago(30 * 60), n_today: 0, n_7d: 4, n_total: 9 }, text: 'Diese Woche 4 neue Vormerkungen' },
  { a: { last_at: ago(9 * 24 * 60), n_today: 0, n_7d: 0, n_total: 9 }, text: '9 Menschen sind schon dabei' },
];

test.describe('A5 seats', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  for (const s of SEATS) {
    test(`${s.free} free`, async ({ page }) => {
      await page.clock.setFixedTime(NOW);
      await mockApi(page, { get: availability({ seats_left: s.free }) });
      await page.goto('/bauch-reset/');
      const card = page.locator('.seat-card');
      await expect(card.locator('.seat-main')).toHaveText(s.main);
      await expect(card).toHaveAttribute('data-stage', s.stage);
      await expect(card.locator('.seat-sub')).toHaveText(s.sub);
      await expect(card.locator('.seat-pill')).toHaveText(s.pill);
      await expect(page.locator('.bar .b-line')).toHaveText(s.bar);
      await expect(page.locator('.seat-mini')).toHaveText(`${s.main}.`);
      await expect(card.locator('.dot.taken')).toHaveCount(25 - s.free);
      for (const a of await page.locator('a.btn[href="#vormerken"]').all()) await expect(a).toHaveText(s.btn);
      const fill = await page.locator('.bar .b-fill').evaluate((el) => parseFloat(el.style.width));
      expect(fill).toBeCloseTo(((25 - s.free) / 25) * 100, 5);
    });
  }
});

test.describe('A5 deadline', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  for (const c of CLOCKS) {
    test(c.at, async ({ page }) => {
      await page.clock.setFixedTime(new Date(c.at));
      await mockApi(page, { get: availability({ seats_left: 18 }) });
      await page.goto('/bauch-reset/');
      await expect(page.locator('.seat-main')).toHaveText('Noch 18 von 25 begleiteten Plätzen frei');
      await expect(page.locator('.deadline-txt')).toHaveText(c.text);
      await expect(page.locator('.bar .b-line')).toHaveText(c.hot ? c.text : 'Noch 18 von 25 frei');
    });
  }
});

test.describe('A5 activity', () => {
  for (const x of ACTIVITY) {
    test(x.text, async ({ page }) => {
      await page.clock.setFixedTime(NOW);
      await mockApi(page, { get: availability({ seats_left: 16, ...x.a }) });
      await page.goto('/bauch-reset/');
      await expect(page.locator('.activity')).toHaveText(x.text);
    });
  }
});

test('A5 live moment: a seat taken during the visit fills a dot', async ({ page }) => {
  await page.clock.install({ time: NOW });
  const state = { get: availability({ seats_left: 18, last_at: ago(30), n_today: 1, n_7d: 5, n_total: 9 }) };
  await mockApi(page, state);
  await page.goto('/bauch-reset/');
  await expect(page.locator('.seat-main')).toHaveText('Noch 18 von 25 begleiteten Plätzen frei');
  await expect(page.locator('.activity')).toHaveText('Neue Vormerkung vor 30 Min.');
  await expect(page.locator('.dot.new')).toHaveCount(0);
  state.get = availability({ seats_left: 17, last_at: NOW.toISOString(), n_today: 2, n_7d: 6, n_total: 10 });
  await page.clock.runFor(61000);
  await expect(page.locator('.activity')).toHaveText('Gerade wurde ein Platz vorgemerkt. Noch 17 frei.');
  await expect(page.locator('.dot.new')).toHaveCount(1);
  await expect(page.locator('.seat-main')).toHaveText('Noch 17 von 25 begleiteten Plätzen frei');
});

test('A5 poll every 60 s only while visible', async ({ page }) => {
  await page.clock.install({ time: NOW });
  const state = { get: availability({ seats_left: 18 }) };
  await mockApi(page, state);
  await page.goto('/bauch-reset/');
  await expect(page.locator('.seat-main')).toHaveText('Noch 18 von 25 begleiteten Plätzen frei');
  const gets = () => state.calls.filter((c) => c.method === 'GET').length;
  expect(gets()).toBe(1);
  await page.clock.runFor(60000);
  await expect.poll(gets).toBe(2);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(180000);
  expect(gets()).toBe(2);
});

// Double-Opt-in: the form only ever gets "pending" (check your mail) or an error; ok and wait come
// on the confirmation page after the click (a10-bestaetigen.spec.mjs).
const FORM = [
  { result: 'pending', status: 200, text: 'Fast geschafft: Wir haben dir eine Mail geschickt. Bitte bestätige deine Vormerkung mit dem Link darin, erst dann ist dein Platz vorgemerkt. Keine Mail da? Schau im Spam-Ordner nach. Bist du schon vorgemerkt, bekommst du keine neue Mail.' },
  { result: 'err', status: 429, text: 'Das hat leider nicht geklappt. Bitte versuch es gleich noch einmal.' },
];
for (const f of FORM) {
  test(`A5 form answer ${f.result}`, async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    const state = { get: availability({ seats_left: 18 }), post: { status: f.status, body: { result: f.result, ...(f.result === 'err' ? { reason: 'rate' } : { availability: availability({ seats_left: 18 }) }) } } };
    await mockApi(page, state);
    await page.goto('/bauch-reset/?utm_source=newsletter&utm_campaign=jan');
    await page.fill('input[name=first_name]', 'Test');
    await page.fill('input[name=email]', 'test@example.test');
    await page.check('input[name=privacy]');
    await page.click('#res button[type=submit]');
    await expect(page.locator(`.msg[data-msg="${f.result}"]`)).toBeVisible();
    await expect(page.locator(`.msg[data-msg="${f.result}"]`)).toHaveText(f.text);
    await expect(page.locator('.msg:visible')).toHaveCount(1);
    const post = JSON.parse(state.calls.find((c) => c.method === 'POST').body);
    expect(post).toEqual({ cohort: 'jan-2027', first_name: 'Test', email: 'test@example.test', variant: 'guided', privacy: true, opt_in: false, website: '', utm: { source: 'newsletter', campaign: 'jan' } });
  });
}

test('A5 form needs the privacy box before it sends', async ({ page }) => {
  const state = { get: availability() };
  await mockApi(page, state);
  await page.goto('/bauch-reset/');
  await page.fill('input[name=first_name]', 'Test');
  await page.fill('input[name=email]', 'test@example.test');
  await page.click('#res button[type=submit]');
  await page.waitForTimeout(300);
  expect(state.calls.filter((c) => c.method === 'POST')).toHaveLength(0);
});

test.describe('A5 mobile bar at 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('shows after the hero button, hides over price, form and footer', async ({ page }) => {
    await mockApi(page, { get: availability({ seats_left: 18 }) });
    await page.goto('/bauch-reset/');
    const bar = page.locator('.bar');
    await expect(bar).not.toHaveClass(/show/);
    const scrollTo = async (sel, block = 'center') => {
      await page.locator(sel).first().evaluate((el, b) => el.scrollIntoView({ block: b }), block);
      await page.waitForTimeout(150);
    };
    await scrollTo('.mirror', 'start');
    await expect(bar).toHaveClass(/show/);
    await expect(bar).toBeInViewport();
    await scrollTo('.receipt');
    await expect(bar).not.toHaveClass(/show/);
    await scrollTo('.method', 'start');
    await expect(bar).toHaveClass(/show/);
    await scrollTo('#res');
    await expect(bar).not.toHaveClass(/show/);
    await scrollTo('footer', 'end');
    await expect(bar).not.toHaveClass(/show/);
    await scrollTo('#top', 'start');
    await expect(bar).not.toHaveClass(/show/);
  });
});

for (const width of [390, 820, 1440]) {
  for (const url of [...PAGES, '/']) {
    test(`A5 no horizontal scroll at ${width} px on ${url}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await mockApi(page, { get: availability({ seats_left: 3 }) });
      await page.goto(url === '/' ? '/?lang=en' : url);
      const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      expect(sw).toBeLessThanOrEqual(iw);
    });
  }
}
