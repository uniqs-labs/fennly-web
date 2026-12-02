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
for (const rel of GUIDE_PAGES) {
  const file = path.join(dist, rel);
  const html = fs.readFileSync(file, 'utf8');
  if (!html.includes(EMPTY)) {
    console.error(`${rel}: guides API meta tag missing`);
    process.exit(1);
  }
  // a function as replacement: `$&` or `$'` in the URL stay literal
  fs.writeFileSync(file, html.replace(EMPTY, () => `<meta name="fennly-guides-api" content="${api}">`));
}
console.log(api ? `guide pages: API set (${new URL(api).host})` : 'guide pages: GUIDES_API_URL not set, forms locked');
