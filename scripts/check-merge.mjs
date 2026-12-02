// Merge gate for the program pages: fails while a placeholder in square brackets is left in the
// privacy policy (e.g. [Mail-Anbieter]). Run before merging: npm run check:merge
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../privacy/index.html', import.meta.url), 'utf8');
const text = html.replace(/<[^>]+>/g, ' ');
const open = [...new Set(text.match(/\[[^\]\n]{2,40}\]/g) || [])];
if (open.length) {
  console.error(`privacy/index.html still has placeholders: ${open.join(', ')}`);
  process.exit(1);
}
console.log('check:merge ok (no placeholders in the privacy policy)');
