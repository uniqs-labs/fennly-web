// Reads the page copy (50_Marketing/angebot/landingpage-texte.md v2, snapshot in
// tests/fixtures/; COPY_FILE=<path> checks against another copy, e.g. the OneDrive original) and
// turns sections 1–14 into the text units the page must show. Templates ({frei}, {n}, …) become
// regular expressions. Sections 15 and 16 are not page content (Rick's mails, guide box).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const COPY_FILE = process.env.COPY_FILE || path.join(here, 'fixtures/landingpage-texte.md');

/** Whitespace, soft hyphens, middle dots and brackets do not count: layout splits them. */
export const squash = (s) => s.replace(/[\s ­·()]+/g, '');

const md = (s) => s
  .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // links
  .replace(/\*\*([^*]+)\*\*/g, '$1') // bold
  .trim();

function sections(text) {
  const out = {};
  let cur = null;
  for (const line of text.split('\n')) {
    const h = /^## (\d+)\. (.+)$/.exec(line);
    if (h) { cur = Number(h[1]); out[cur] = []; continue; }
    if (cur !== null) out[cur].push(line);
  }
  return out;
}

// Labels whose value is an instruction for the build, not page text.
const SKIP_LABELS = new Set(['Wenn eingetragen', 'Auswahl', 'Preisblock']);

/** Units per section: { text, section, template } */
export function copyUnits(file = COPY_FILE) {
  const secs = sections(fs.readFileSync(file, 'utf8'));
  const units = [];
  const add = (section, text) => {
    const t = md(text).replace(/\s+/g, ' ').trim();
    if (t) units.push({ section, text: t, template: /\{[^}]+\}/.test(t) });
  };
  for (const [n, lines] of Object.entries(secs)) {
    const section = Number(n);
    if (section < 1 || section > 14) continue;
    // Sections 2 and 14 describe live states; A5 checks those. Static lines only here.
    if (section === 2) {
      for (const l of lines) { const m = /^\*\*Unter der Anzeige:\*\* (.+)$/.exec(l); if (m) add(section, m[1]); }
      continue;
    }
    if (section === 14) { add(section, '149 € Gründungspreis'); add(section, 'Platz vormerken'); continue; }
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const line = raw.trim();
      if (!line || line === '---' || /^\|[-| ]+\|$/.test(line)) continue;
      if (line.startsWith('|')) {
        if (/^\|[-| ]+\|$/.test((lines[i + 1] || '').trim())) continue; // header row
        const cells = line.split('|').slice(1, -1).map((c) => c.trim());
        for (const c of cells) add(section, c);
        continue;
      }
      // nested price lines: "Begleitet, mit Fachkraft: **149 €** (Gründungspreis …)"
      const price = /^- (.+?): (?:\*\*)?(\d+ €)(?:\*\*)? \((.+)\)$/.exec(line);
      if (raw.startsWith('  - ') && price) { add(section, price[1]); add(section, price[2]); add(section, price[3]); continue; }
      // receipt rows: "**Zeilen** (…): A · B · C"
      const rows = /^- \*\*Zeilen\*\* \([^)]*\): (.+)$/.exec(line);
      if (rows) { for (const r of rows[1].split(' · ')) add(section, r); add(section, 'inklusive'); add(section, 'nur begleitet'); continue; }
      const labelled = /^(?:- )?\*\*([^*]+?):\*\*\s*(.*)$/.exec(line);
      if (labelled) {
        if (!SKIP_LABELS.has(labelled[1]) && labelled[2]) add(section, labelled[2]);
        continue;
      }
      const bold = /^\*\*(.+)\*\*$/.exec(line);
      if (bold) { add(section, bold[1]); continue; }
      if (line.startsWith('- ')) { add(section, line.slice(2)); continue; }
      add(section, line);
    }
  }
  return units;
}

export function unitRegex(text) {
  const parts = squash(text).split(/\{[^}]+\}/).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(parts.join('.+?'));
}

/** Every text of sections 1–14 (also 2 and 14 in full, with their section titles), for the
 * reverse check: what the page shows must come from here. */
export function copyCorpus(file = COPY_FILE) {
  const raw = fs.readFileSync(file, 'utf8');
  const titles = [...raw.matchAll(/^## (\d+)\. (.+)$/gm)].filter((m) => Number(m[1]) <= 14).map((m) => m[2]);
  const secs = sections(raw);
  const lines = Object.entries(secs).filter(([n]) => Number(n) >= 1 && Number(n) <= 14).flatMap(([n, l]) => l.map((x) => [Number(n), md(x)]));
  const pieces = [];
  for (const [n, l] of lines) {
    const quoted = [...l.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    // Section 14 gives literal examples ("Noch 18 von 25 frei"): any number fits.
    for (const q of quoted) pieces.push(n === 14 ? q.replace(/\d+/g, '{n}') : q);
    if (l.startsWith('|')) pieces.push(...l.split('|').map((c) => c.trim()));
    else pieces.push(l.replace(/^-\s*/, '').replace(/^[^:]{1,40}:\s+(?=.*\{)/, ''));
  }
  const templates = pieces.filter((t) => /\{[^}]+\}/.test(t)).map((t) => new RegExp(`^${unitRegex(t).source}$`));
  return { squashed: squash([...titles, ...lines.map(([, l]) => l)].join('\n').replace(/"/g, '')), templates };
}
