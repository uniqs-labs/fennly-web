# fennly-web
Fennly public site (landing + privacy policy). Static, deploys to Vercel → fennly.app. UNIQS vGmbH.

## Programmseite (Januar-Bauch-Reset)

- `bauch-reset/index.html` ist die Quelle, `de/index.html` (deutsche Startseite) eine Kopie. Nach jeder Änderung: `npm run program:sync` (JSON-LD aus den sichtbaren FAQ, Kopie nach `de/`).
- Texte wörtlich aus `50_Marketing/angebot/landingpage-texte.md` (v2, Schnappschuss in `tests/fixtures/`).
- Live-Daten: Build-Variable `PROGRAM_API_URL` (Edge Function `program-reserve`, z. B. `https://<ref>.supabase.co/functions/v1/program-reserve`). Ohne sie zeigt die Seite den Stand 25 frei, das Formular meldet den Fehlertext.
- Prüfungen: `npm test` (baut mit gemockter API und prüft A4 Text, A5 Zustände, A6 Seite; Playwright 1.63, Chromium: `npx playwright install chromium`). Gegen die Original-Kopie: `COPY_FILE=<pfad>/landingpage-texte.md npm test`.
