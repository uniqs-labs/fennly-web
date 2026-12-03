// A4: the visible text of the program page equals the copy (landingpage-texte.md v2), both ways,
// and none of the forbidden words appear anywhere in the page source.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { copyUnits, copyCorpus, squash, unitRegex } from './copy.mjs';
import { PAGES, availability, mockApi } from './helpers.mjs';

// Visible page text that is not copy: navigation, footer, a design heading, a form legend and the
// store buttons.
const ALLOW = [
  'Fragen', 'Ratgeber', 'Datenschutz', 'AGB', 'Impressum', 'Kontakt', 'English',
  'Für wen ist das Programm?', // section 10 has no Überschrift in the copy; design v2 heading
  'Deine Variante', // visually hidden legend of the variant choice (accessibility)
  // Store buttons in the footer: labels from the German block of the homepage (index.html);
  // the small line is uppercase by CSS, innerText returns it that way.
  'Laden im', 'LADEN IM', 'App Store', 'Jetzt bei', 'JETZT BEI', 'Google Play',
  // DRAFTS until the copy (landingpage-texte.md) has them: the VAT line (decision F5, 2026-12-02)
  // and the form answer of the Double-Opt-in (decision 7a, 2026-12-02). Remove from here once the
  // copy carries them; A4 then checks them like every other unit.
  'Preise inklusive Umsatzsteuer.',
  // Sign-up closed (decision 2026-12-03): the note stands where the form will be.
  'Anmeldung öffnet bald.',
  'Fast geschafft: Wir haben dir eine Mail geschickt. Bitte bestätige deine Vormerkung mit dem Link darin, erst dann ist dein Platz vorgemerkt. Keine Mail da? Schau im Spam-Ordner nach. Bist du schon vorgemerkt, bekommst du keine neue Mail.',
  'Fennly ist ein Produkt der UNIQS vGmbH, Route de Mersch 140, 7432 Lintgen, Luxemburg. Fennly zeigt Muster in deinem Tagebuch. Das sind Hinweise, keine Diagnose, und sie ersetzen keine ärztliche Abklärung. Die Fotos auf dieser Seite sind mit KI erzeugte Symbolbilder und zeigen keine echten Teilnehmenden.',
].map(squash);

const FORBIDDEN = [/statt\s*\d+\s*€/i, /Gesamtwert/i, /reservier/i, /Montag/i, /heilt/i, /garantiert/i];

async function pageText(page) {
  return page.evaluate(() => {
    document.querySelectorAll('details').forEach((d) => { d.open = true; });
    document.querySelectorAll('.msg').forEach((m) => { m.style.display = 'block'; });
    return document.body.innerText;
  });
}

for (const url of PAGES) {
  test.describe(`A4 copy ${url}`, () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('every copy unit is on the page, and every visible line is copy', async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-12-02T12:00:00+01:00'));
      const state = { get: availability() };
      await mockApi(page, state);
      await page.goto(url);
      await expect(page.locator('.seat-main')).toHaveText('Noch 25 von 25 begleiteten Plätzen frei');
      const text = await pageText(page);
      const flat = squash(text);

      // Copy section 13 is the form: while the sign-up is closed only its heading is on the page.
      const missing = copyUnits()
        .filter((u) => u.section !== 13 || u.text === 'Platz vormerken')
        .filter((u) => (u.template ? !unitRegex(u.text).test(flat) : !flat.includes(squash(u.text))))
        .map((u) => `§${u.section}: ${u.text}`);
      expect(missing, 'copy units missing on the page').toEqual([]);

      const corpus = copyCorpus();
      const extra = text.split('\n').map((l) => l.trim()).filter(Boolean)
        .filter((l) => !/^\d+$/.test(l)) // the 30-day strip (aria-hidden day numbers)
        .filter((l) => {
          const s = squash(l);
          return !corpus.squashed.includes(s) && !corpus.templates.some((re) => re.test(s)) && !ALLOW.includes(s);
        });
      expect(extra, 'visible lines that are not in the copy').toEqual([]);
    });
  });
}

test('A4 forbidden words appear nowhere in the program pages or their script', () => {
  const dist = path.resolve('dist');
  const files = ['bauch-reset/index.html', 'de/index.html', 'assets/de/programm/program.js'];
  const hits = [];
  for (const f of files) {
    const src = fs.readFileSync(path.join(dist, f), 'utf8');
    for (const re of FORBIDDEN) if (re.test(src)) hits.push(`${f}: ${re}`);
  }
  expect(hits).toEqual([]);
});
