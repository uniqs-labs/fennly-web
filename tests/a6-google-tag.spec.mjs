// A6: the built site (dist/) has no Google tag: no gtag.js, no Ads conversion, no store-click event.
// Own file so the removal (one commit) can be reverted together with this test.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve('dist');
function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}
const textFiles = () => walk(dist).filter((f) => /\.(html|js|txt|xml|json|css)$/.test(f));

test('A6 no Google tag anywhere in dist', () => {
  const hits = textFiles().filter((f) => /gtag|googletagmanager|AW-18309415304/.test(fs.readFileSync(f, 'utf8')));
  expect(hits.map((f) => path.relative(dist, f))).toEqual([]);
});
