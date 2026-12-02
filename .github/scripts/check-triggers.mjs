// CI check: every Ratgeber that exists in content/de AND content/en with the same translationKey
// must list the same `triggers` (content-engine v1.8 frontmatter, the ids of the app's trigger
// groups). Order does not matter; a missing field counts as [] like the engine reads it.
// Before v1.8 no file has the field: then the check prints a note and passes.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import matter from 'gray-matter';

const ROOT = process.cwd();
const LANGS = ['de', 'en'];

function markdownFiles(dir) {
  let out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out = out.concat(markdownFiles(path));
    else if (name.endsWith('.md')) out.push(path);
  }
  return out;
}

const byKey = { de: new Map(), en: new Map() };
let fieldSeen = false;
const problems = [];

for (const lang of LANGS) {
  for (const file of markdownFiles(join(ROOT, 'content', lang))) {
    const { data } = matter(readFileSync(file, 'utf8'));
    const key = data.translationKey;
    if (typeof key !== 'string' || key === '') continue;
    const has = Object.prototype.hasOwnProperty.call(data, 'triggers');
    if (has) fieldSeen = true;
    const raw = has && data.triggers != null ? data.triggers : [];
    if (!Array.isArray(raw) || raw.some((t) => typeof t !== 'string')) {
      problems.push(`${relative(ROOT, file)}: triggers must be a list of ids`);
      continue;
    }
    if (byKey[lang].has(key)) {
      problems.push(`${relative(ROOT, file)}: translationKey "${key}" twice in content/${lang}`);
      continue;
    }
    byKey[lang].set(key, { file: relative(ROOT, file), triggers: [...new Set(raw)].sort() });
  }
}

if (!fieldSeen) {
  console.log('check-triggers: no Ratgeber has a "triggers" field yet (before content-engine v1.8), skipped.');
  process.exit(0);
}

let pairs = 0;
for (const [key, de] of byKey.de) {
  const en = byKey.en.get(key);
  if (!en) continue;
  pairs += 1;
  if (de.triggers.join(',') !== en.triggers.join(',')) {
    problems.push(
      `translationKey "${key}": ${de.file} has [${de.triggers.join(', ')}], ${en.file} has [${en.triggers.join(', ')}]`,
    );
  }
}

if (problems.length > 0) {
  console.error(`check-triggers: ${problems.length} problem(s):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`check-triggers: ${pairs} de/en pairs, triggers match.`);
