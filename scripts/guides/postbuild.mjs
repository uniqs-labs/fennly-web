// Runs after the content engine (npm run build). Writes the Themen-Abo API address from the build
// env GUIDES_API_URL into the six built pages (dist/themen-abo/…, dist/topic-updates/…). The source
// HTML keeps an empty value; without the env every form stays quietly locked. The value is a public
// endpoint URL, never a key.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
// GUIDES_DIST: another output folder (tests run this script on a copy, never on the served dist)
const dist = process.env.GUIDES_DIST ? path.resolve(process.env.GUIDES_DIST) : path.join(root, 'dist');
export const GUIDE_PAGES = [
  'themen-abo/index.html',
  'themen-abo/bestaetigen/index.html',
  'themen-abo/abmelden/index.html',
  'topic-updates/index.html',
  'topic-updates/confirm/index.html',
  'topic-updates/unsubscribe/index.html',
];
const api = (process.env.GUIDES_API_URL || '').trim();
if (api && !/^https:\/\/[^\s"<>]+$/.test(api)) {
  console.error('GUIDES_API_URL must be an https URL without quotes or spaces');
  process.exit(1);
}
const EMPTY = '<meta name="fennly-guides-api" content="">';
// TURNSTILE_SITE_KEY: the public Cloudflare Turnstile site key (not the secret), only on the two
// subscribe pages; without it the form works without Turnstile and nothing loads from Cloudflare.
const siteKey = (process.env.TURNSTILE_SITE_KEY || '').trim();
if (siteKey && !/^[0-9A-Za-z_-]{10,100}$/.test(siteKey)) {
  console.error('TURNSTILE_SITE_KEY must be 10 to 100 letters, digits, "_" or "-"');
  process.exit(1);
}
const EMPTY_KEY = '<meta name="fennly-turnstile-sitekey" content="">';
const FORM_PAGES = ['themen-abo/index.html', 'topic-updates/index.html'];
for (const rel of GUIDE_PAGES) {
  const file = path.join(dist, rel);
  const html = fs.readFileSync(file, 'utf8');
  if (!html.includes(EMPTY)) {
    console.error(`${rel}: guides API meta tag missing`);
    process.exit(1);
  }
  // a function as replacement: `$&` or `$'` in the URL stay literal
  let out = html.replace(EMPTY, () => `<meta name="fennly-guides-api" content="${api}">`);
  if (FORM_PAGES.includes(rel)) {
    if (!out.includes(EMPTY_KEY)) {
      console.error(`${rel}: Turnstile site key meta tag missing`);
      process.exit(1);
    }
    out = out.replace(EMPTY_KEY, () => `<meta name="fennly-turnstile-sitekey" content="${siteKey}">`);
  }
  fs.writeFileSync(file, out);
}
console.log(api ? `guide pages: API set (${new URL(api).host})` : 'guide pages: GUIDES_API_URL not set, forms locked');
console.log(siteKey ? 'guide forms: Turnstile site key set' : 'guide forms: TURNSTILE_SITE_KEY not set, no Turnstile');
