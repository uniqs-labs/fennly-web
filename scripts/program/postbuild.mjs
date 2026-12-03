// Runs after the content engine (npm run build). Writes the program API address from the build
// env PROGRAM_API_URL into the built program pages (dist/bauch-reset/, dist/de/) and the
// confirmation page (dist/bauch-reset/bestaetigen/). The source HTML
// keeps an empty value; without the env the pages show the static state (25 free) and the form
// stays quietly locked (no submit, no error text). The value is a public endpoint URL, never a key.
// TURNSTILE_SITE_KEY (the public Cloudflare Turnstile site key, not the secret) goes into the two
// pages with the form; without it the form works without Turnstile and nothing loads from
// Cloudflare.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
// PROGRAM_DIST: another output folder (tests run this script on a copy, never on the served dist)
const dist = process.env.PROGRAM_DIST ? path.resolve(process.env.PROGRAM_DIST) : path.join(root, 'dist');
const api = (process.env.PROGRAM_API_URL || '').trim();
if (api && !/^https:\/\/[^\s"<>]+$/.test(api)) {
  console.error('PROGRAM_API_URL must be an https URL without quotes or spaces');
  process.exit(1);
}
const siteKey = (process.env.TURNSTILE_SITE_KEY || '').trim();
if (siteKey && !/^[0-9A-Za-z_-]{10,100}$/.test(siteKey)) {
  console.error('TURNSTILE_SITE_KEY must be 10 to 100 letters, digits, "_" or "-"');
  process.exit(1);
}
const EMPTY_KEY = '<meta name="fennly-turnstile-sitekey" content="">';
const EMPTY = '<meta name="fennly-program-api" content="">';
for (const rel of ['bauch-reset/index.html', 'de/index.html', 'bauch-reset/bestaetigen/index.html']) {
  const file = path.join(dist, rel);
  const html = fs.readFileSync(file, 'utf8');
  if (!html.includes(EMPTY)) {
    console.error(`${rel}: program API meta tag missing`);
    process.exit(1);
  }
  let out = html.replace(EMPTY, () => `<meta name="fennly-program-api" content="${api}">`);
  if (rel !== 'bauch-reset/bestaetigen/index.html') {
    if (!out.includes(EMPTY_KEY)) {
      console.error(`${rel}: Turnstile site key meta tag missing`);
      process.exit(1);
    }
    out = out.replace(EMPTY_KEY, () => `<meta name="fennly-turnstile-sitekey" content="${siteKey}">`);
  }
  fs.writeFileSync(file, out);
}
console.log(api ? `program pages: API set (${new URL(api).host})` : 'program pages: PROGRAM_API_URL not set, static state only');
console.log(siteKey ? 'program form: Turnstile site key set' : 'program form: TURNSTILE_SITE_KEY not set, no Turnstile');
