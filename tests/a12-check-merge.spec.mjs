// A12: the merge gate `npm run check:merge` fails while the privacy policy has a placeholder in
// square brackets and passes without one.
import { test, expect } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const run = (file) => spawnSync(process.execPath, ['scripts/check-merge.mjs', file], { encoding: 'utf8' });

test('A12 check:merge fails on a placeholder and passes without', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-merge-'));
  const bad = path.join(dir, 'bad.html');
  const good = path.join(dir, 'good.html');
  fs.writeFileSync(bad, '<p>Empfänger: [Mail-Anbieter] für den Versand.</p>');
  fs.writeFileSync(good, '<p>Empfänger: Beispiel GmbH für den Versand.</p>');
  const r1 = run(bad);
  expect(r1.status).toBe(1);
  expect(r1.stderr).toContain('[Mail-Anbieter]');
  expect(run(good).status).toBe(0);
  fs.rmSync(dir, { recursive: true, force: true });
});
