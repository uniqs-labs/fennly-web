// Programmseite: bauch-reset/index.html is the source. This script
//  1. regenerates its JSON-LD (Organization, Service with Offers, FAQPage from the VISIBLE FAQ),
//  2. writes de/index.html as a byte-identical copy (the German homepage).
// `node scripts/program/sync.mjs --check` fails when either is out of date (used by npm test).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = path.join(root, 'bauch-reset/index.html');
const COPY = path.join(root, 'de/index.html');
const check = process.argv.includes('--check');

const decode = (s) => s
  .replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/\s+/g, ' ').trim();

export function faqFromHtml(html) {
  const faq = [];
  const re = /<details><summary>([\s\S]*?)<\/summary><p>([\s\S]*?)<\/p><\/details>/g;
  let m;
  while ((m = re.exec(html))) faq.push({ q: decode(m[1]), a: decode(m[2]) });
  return faq;
}

export function jsonLd(html) {
  const ORG = 'https://fennly.app/#org';
  const URL = 'https://fennly.app/bauch-reset/';
  const until = '2027-01-10T23:59:00+01:00';
  const graph = [
    {
      '@type': 'Organization', '@id': ORG, name: 'Fennly', legalName: 'UNIQS vGmbH', url: 'https://fennly.app/',
      logo: 'https://fennly.app/assets/icon.png', email: 'support@fennly.app',
      address: { '@type': 'PostalAddress', streetAddress: 'Route de Mersch 140', postalCode: '7432', addressLocality: 'Lintgen', addressCountry: 'LU' },
      sameAs: ['https://apps.apple.com/de/app/id6790508044', 'https://play.google.com/store/apps/details?id=lu.uniqs.fennly', 'https://www.instagram.com/fennly.app/'],
    },
    {
      '@type': 'Service', '@id': `${URL}#service`, name: 'Januar-Bauch-Reset', url: URL,
      serviceType: '30-Tage-Programm mit Ernährungstagebuch-App und persönlicher Ernährungsberatung',
      provider: { '@id': ORG }, areaServed: ['DE', 'AT', 'CH', 'LU'], availableLanguage: 'de',
      description: '30 Tage beobachten, gezielt weglassen und wieder einführen, mit App, persönlichem Plan, Arzt-Report und optional Beratung durch eine zertifizierte Ernährungsfachkraft. Start am 12. Januar 2027. Fennly zeigt Muster im Tagebuch, keine Diagnose.',
      offers: [
        { '@type': 'Offer', name: 'Begleitet, mit Fachkraft', price: '149', priceCurrency: 'EUR', url: URL, availability: 'https://schema.org/LimitedAvailability', validThrough: until,
          priceSpecification: { '@type': 'PriceSpecification', price: '149', priceCurrency: 'EUR', valueAddedTaxIncluded: true } },
        { '@type': 'Offer', name: 'Selbst, ohne Fachkraft', price: '59', priceCurrency: 'EUR', url: URL, availability: 'https://schema.org/InStock', validThrough: until,
          priceSpecification: { '@type': 'PriceSpecification', price: '59', priceCurrency: 'EUR', valueAddedTaxIncluded: true } },
      ],
    },
    {
      '@type': 'FAQPage', '@id': `${URL}#faq`, inLanguage: 'de',
      mainEntity: faqFromHtml(html).map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    },
  ];
  return `<script type="application/ld+json">\n${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })}\n</script>`;
}

const LD_RE = /<script type="application\/ld\+json">[\s\S]*?<\/script>/;

export function synced(html) {
  if (!LD_RE.test(html)) throw new Error('bauch-reset/index.html: no JSON-LD block');
  return html.replace(LD_RE, () => jsonLd(html));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const html = fs.readFileSync(SRC, 'utf8');
  const next = synced(html);
  const copy = fs.existsSync(COPY) ? fs.readFileSync(COPY, 'utf8') : '';
  if (check) {
    const problems = [];
    if (next !== html) problems.push('bauch-reset/index.html: JSON-LD is not generated from the visible FAQ (run npm run program:sync)');
    if (copy !== html) problems.push('de/index.html differs from bauch-reset/index.html (run npm run program:sync)');
    if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
    console.log(`program:sync ok (${faqFromHtml(html).length} FAQ entries, de/ = bauch-reset/)`);
  } else {
    fs.writeFileSync(SRC, next);
    fs.mkdirSync(path.dirname(COPY), { recursive: true });
    fs.writeFileSync(COPY, next);
    console.log(`wrote JSON-LD (${faqFromHtml(next).length} FAQ entries) and de/index.html`);
  }
}
