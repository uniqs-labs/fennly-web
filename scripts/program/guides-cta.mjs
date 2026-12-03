// Runs after the content engine and the program postbuild (npm run build). The German guides
// (dist/de/ratgeber/<slug>/) point to the program instead of the app: the app box in the middle
// of the article (#cta-inline) goes, the app band after the article (#cta-end) becomes the program
// box from copy section 16 (landingpage-texte.md), labelled as an ad, never inside the medical
// text. The title follows the guide's `triggers` (dist/knowledge/de/*.json). While the sign-up is
// closed the box says "Anmeldung öffnet bald." instead of the seat line, so the guides call no API.
// English guides, comparison pages and the guide index stay exactly as the engine built them.
// A page whose markup does not match is left alone and named in the log (the tests catch it).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dist = process.env.PROGRAM_DIST ? path.resolve(process.env.PROGRAM_DIST) : path.join(root, 'dist');

// Copy section 16, verbatim.
export const LABEL = 'Anzeige · Angebot von Fennly';
export const TEXT = 'Im Januar-Bauch-Reset gehst du 30 Tage lang Schritt für Schritt vor: beobachten, weglassen, wieder einführen. Mit App, persönlichem Plan und, wenn du willst, Beratung durch eine Ernährungsfachkraft. Start am 12. Januar.';
export const BUTTON = 'Zum Programm';
export const SOON = 'Anmeldung öffnet bald.';
export const GLUTEN_EXTRA = 'Lass vorher auf Zöliakie testen.';
export const TITLES = {
  lactose: 'Du vermutest Laktose?',
  fructose: 'Du vermutest Fruchtzucker?',
  histamine: 'Du vermutest Histamin?',
  fodmap: 'Du willst FODMAP nicht allein durchziehen?',
  gluten: 'Du überlegst, Gluten wegzulassen?',
  general: 'Du willst wissen, was deinem Bauch zu schaffen macht?',
};
// triggers → topic of copy section 16 (first match wins); everything else is "allgemein"
const TOPIC_OF = {
  lactose: 'lactose',
  fructose: 'fructose', sorbitol: 'fructose', polyols: 'fructose',
  histamine: 'histamine',
  fructan: 'fodmap', gos: 'fodmap', fodmap: 'fodmap',
  gluten: 'gluten', gluten_protein: 'gluten',
};
// the FODMAP list has no trigger of its own, its topic is FODMAP
const TOPIC_OF_SLUG = { 'fodmap-liste': 'fodmap' };

export function topicFor(slug, triggers) {
  if (TOPIC_OF_SLUG[slug]) return TOPIC_OF_SLUG[slug];
  for (const t of triggers || []) if (TOPIC_OF[t]) return TOPIC_OF[t];
  return 'general';
}

export function box(topic) {
  const extra = topic === 'gluten' ? `<p class="pcta-extra">${GLUTEN_EXTRA}</p>` : '';
  return `<section class="pcta" id="program-cta" aria-label="Anzeige"><p class="pcta-label">${LABEL}</p>`
    + `<div class="pcta-body"><p class="pcta-title">${TITLES[topic]}</p>${extra}<p>${TEXT}</p>`
    + `<p class="pcta-soon">${SOON}</p><a class="pcta-btn" href="/bauch-reset/">${BUTTON}</a></div></section>`;
}

const CSS = '<style id="pcta-css">.pcta{margin:40px 0;border:1.5px solid var(--line);border-radius:var(--r);background:var(--card);overflow:hidden}'
  + '.pcta-label{margin:0;padding:10px 20px;background:var(--soft);border-bottom:1px solid var(--line);font-size:13px;font-weight:600;color:var(--muted);letter-spacing:.02em}'
  + '.pcta-body{padding:20px}.pcta-body p{margin:0 0 10px}'
  + '.pcta-title{font-size:22px;font-weight:700;line-height:1.2;letter-spacing:-.01em}'
  + '.pcta-extra{font-weight:600;color:#B4562F}.pcta-soon{font-weight:600;color:var(--pd)}'
  + '.pcta-btn{display:inline-flex;margin-top:4px;background:var(--p);color:#fff;font-weight:600;padding:13px 22px;border-radius:14px;text-decoration:none}'
  + '.pcta-btn:hover{background:var(--pd)}@media (max-width:640px){.pcta-btn{display:flex;justify-content:center}}</style>';

/** [start, end) of the <div …> that starts at `start`, nested divs included; null if unbalanced. */
function divBlock(html, start) {
  const re = /<div\b|<\/div>/g;
  re.lastIndex = start;
  let depth = 0;
  for (let m; (m = re.exec(html));) {
    depth += m[0] === '</div>' ? -1 : 1;
    if (depth === 0) return [start, m.index + 6];
  }
  return null;
}

function cut(html, marker) {
  const at = html.indexOf(marker);
  if (at < 0 || html.indexOf(marker, at + 1) >= 0) return null;
  const b = divBlock(html, at);
  return b ? { before: html.slice(0, b[0]), after: html.slice(b[1]) } : null;
}

export function rewrite(html, topic) {
  const inline = cut(html, '<div class="box cta" id="cta-inline">');
  if (!inline) return null;
  html = inline.before + inline.after.replace(/^\n/, '');
  const end = cut(html, '<div class="band" id="cta-end">');
  if (!end || !end.before.includes('</article>') || !html.includes('</head>')) return null;
  html = end.before + box(topic) + end.after;
  return html.replace('</head>', `${CSS}\n</head>`);
}

function triggersByUrl() {
  const dir = path.join(dist, 'knowledge/de');
  const out = new Map();
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json') || f === 'index.json') continue;
    const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (j.type === 'guide' && typeof j.url === 'string') out.set(new URL(j.url).pathname, Array.isArray(j.triggers) ? j.triggers : []);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const base = path.join(dist, 'de/ratgeber');
  const triggers = triggersByUrl();
  const done = [];
  const skipped = [];
  for (const slug of fs.existsSync(base) ? fs.readdirSync(base) : []) {
    const file = path.join(base, slug, 'index.html');
    if (!fs.existsSync(file)) continue;
    const out = rewrite(fs.readFileSync(file, 'utf8'), topicFor(slug, triggers.get(`/de/ratgeber/${slug}/`)));
    if (out) { fs.writeFileSync(file, out); done.push(slug); } else skipped.push(slug);
  }
  console.log(`guides: program box in ${done.length} German guides${skipped.length ? `; left alone (markup changed?): ${skipped.join(', ')}` : ''}`);
}
