// Knowledge index (v1.8): the live guides as JSON, so an app can show them in-app.
//
//   /knowledge/<lang>/index.json   { schema: 1, lang, generatedAt, articles: [summary, ...] }
//   /knowledge/<lang>/<key>.json   summary + body (markdown without frontmatter) + sources
//
// Only live articles (never drafts), newest first by `updated`. Written only when
// content.config.json has knowledge.enabled; schema documented in the README
// ("Knowledge index"). Fields are only ever added within schema 1, never renamed.

export const KNOWLEDGE_DIR = 'knowledge';
export const KNOWLEDGE_SCHEMA = 1;
// Reading speed for readingMinutes, words per minute (adult reading of non-fiction).
export const WORDS_PER_MINUTE = 200;

/** Minutes to read a markdown body: words / 200, rounded up, at least 1. */
export function readingMinutes(markdown) {
  const text = String(markdown)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\[\d+(?:[,\s–-]+\d+)*\]/g, ' ')
    .replace(/[#>*_`|~-]+/g, ' ');
  const words = text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

/** The fields an article has in index.json. */
export function knowledgeSummary(a, config) {
  return {
    key: a.translationKey,
    slug: a.slug,
    type: a.type,
    url: config.url.abs(a.path),
    title: a.title,
    description: a.description,
    triggers: [...a.triggers],
    updated: a.reviewed || a.published,
    readingMinutes: readingMinutes(a.body),
    faq: a.faq.map((f) => ({ q: f.q, a: f.a })),
    redFlags: [...a.redFlags],
  };
}

/** Newest first by updated, then by key, so the order never depends on the file system. */
export function knowledgeOrder(x, y) {
  return y.updated.localeCompare(x.updated) || x.key.localeCompare(y.key);
}

const json = (value) => `${JSON.stringify(value)}\n`;

/** Build errors: a live article whose translationKey would overwrite index.json. */
export function knowledgeProblems({ config, live }) {
  if (!config.knowledge?.enabled) return [];
  return live.articles.filter((a) => a.translationKey === 'index')
    .map((a) => `${a.file}: translationKey "index" is reserved by the knowledge index (/${KNOWLEDGE_DIR}/${a.lang}/index.json); pick another key`);
}

/**
 * Files of the knowledge index for every language: Map of dist path -> JSON text.
 * `live` is the universe of live articles (createUniverse without drafts).
 */
export function knowledgeFiles({ config, live, now = new Date() }) {
  const files = new Map();
  if (!config.knowledge?.enabled) return files;
  const generatedAt = now.toISOString();
  for (const lang of config.languages) {
    const items = live.list(lang)
      .filter((a) => !a.draft)
      .map((a) => ({ a, summary: knowledgeSummary(a, config) }))
      .sort((x, y) => knowledgeOrder(x.summary, y.summary));
    files.set(`${KNOWLEDGE_DIR}/${lang}/index.json`, json({
      schema: KNOWLEDGE_SCHEMA,
      lang,
      generatedAt,
      articles: items.map((i) => i.summary),
    }));
    for (const { a, summary } of items) {
      files.set(`${KNOWLEDGE_DIR}/${lang}/${a.translationKey}.json`, json({
        schema: KNOWLEDGE_SCHEMA,
        lang,
        generatedAt,
        ...summary,
        body: a.body.trim(),
        sources: a.sources.map((s) => ({ title: s.title, url: s.url })),
      }));
    }
  }
  return files;
}
