# fennly-web
Fennly public site (landing + privacy policy). Static, deploys to Vercel → fennly.app. UNIQS vGmbH.

## Programmseite (Januar-Bauch-Reset)

- `bauch-reset/index.html` ist die Quelle, `de/index.html` (deutsche Startseite) eine Kopie. Nach jeder Änderung: `npm run program:sync` (JSON-LD aus den sichtbaren FAQ, Kopie nach `de/`).
- Texte wörtlich aus `50_Marketing/angebot/landingpage-texte.md` (v2, Schnappschuss in `tests/fixtures/`).
- Live-Daten: Build-Variable `PROGRAM_API_URL` (Edge Function `program-reserve`, z. B. `https://<ref>.supabase.co/functions/v1/program-reserve`). Ohne sie zeigt die Seite den Stand 25 frei, das Formular ist still gesperrt (kein Absenden, kein Fehlertext; ein ruhiger Hinweis erscheint, sobald `.msg[data-msg="off"]` Text hat).
- Bestätigung per Mail (Double-Opt-in): Das Formular bekommt nur `pending` (Hinweis „Fast geschafft …“); die Mail verlinkt `/bauch-reset/bestaetigen/#t=<token>`, dort bestätigt erst der Knopf (POST `action: confirm`), nie das bloße Öffnen. `postbuild.mjs` setzt `PROGRAM_API_URL` auch in diese Seite.
- Cloudflare Turnstile: Build-Variable `TURNSTILE_SITE_KEY` (der öffentliche Site-Key, nie das Secret). `postbuild.mjs` schreibt ihn auf `/bauch-reset/` und `/de/`, `scripts/guides/postbuild.mjs` auf die Abo-Seiten. Ohne Key lädt nichts von Cloudflare und die Formulare senden wie bisher. Mit Key lädt `assets/turnstile.js` Cloudflares Skript erst, wenn jemand ein Formular benutzt, und schickt je Absenden ein frisches Token als `turnstile_token`. Key und Secret im Backend immer zusammen setzen oder entfernen.
- Impressum: `/impressum/` (de, en), verlinkt in den Füßen von Startseite, Programmseite, Datenschutz und Bestätigungsseite.
- Sprachweiche: erstes Skript im Head von `index.html`, deutsche Besucher gehen mit Query und #Anker auf `/de/`. Google-Tag-Entfernung und Sprachweiche sind getrennte Commits mit eigenen Tests (`a6-google-tag`, `a7-sprachweiche`), einzeln revertierbar.
- Vor dem Merge: `npm run check:merge` muss grün sein (keine Platzhalter in eckigen Klammern im Datenschutz). Er läuft nicht im Build, sondern als eigener Schritt.
- Prüfungen: `npm test` (baut mit gemockter API und prüft A4 Text, A5 Zustände, A6 Seite und Google-Tag, A7 Sprachweiche und hreflang, A8 Store-Links, A9 ohne API, A10 Bestätigungsseite, A11 Impressum; Playwright 1.63, Chromium: `npx playwright install chromium`). Gegen die Original-Kopie: `COPY_FILE=<pfad>/landingpage-texte.md npm test`.
