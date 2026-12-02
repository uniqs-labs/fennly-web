// Runs after the content engine (npm run build). Writes the program API address from the build
// env PROGRAM_API_URL into the built program pages (dist/bauch-reset/, dist/de/) and the
// confirmation page (dist/bauch-reset/bestaetigen/). The source HTML
// keeps an empty value; without the env the pages show the static state (25 free) and the form
// stays quietly locked (no submit, no error text). The value is a public endpoint URL, never a key.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dist = path.join(root, 'dist');
const api = (process.env.PROGRAM_API_URL || '').trim();
if (api && !/^https:\/\/[^\s"<>]+$/.test(api)) {
  console.error('PROGRAM_API_URL must be an https URL without quotes or spaces');
  process.exit(1);
}
const EMPTY = '<meta name="fennly-program-api" content="">';
for (const rel of ['bauch-reset/index.html', 'de/index.html', 'bauch-reset/bestaetigen/index.html']) {
  const file = path.join(dist, rel);
  const html = fs.readFileSync(file, 'utf8');
  if (!html.includes(EMPTY)) {
    console.error(`${rel}: program API meta tag missing`);
    process.exit(1);
  }
  fs.writeFileSync(file, html.replace(EMPTY, `<meta name="fennly-program-api" content="${api}">`));
}
console.log(api ? `program pages: API set (${new URL(api).host})` : 'program pages: PROGRAM_API_URL not set, static state only');
