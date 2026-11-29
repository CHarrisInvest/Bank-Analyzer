/**
 * Split the site's written content into one file per article, so a page
 * downloads only the article it shows (plus a small index of names and
 * slugs for its lists and links) instead of every FAQ, metric, valuation
 * method and insight.
 *
 *   node scripts/split-content.mjs
 *
 * Reads src/data/content/{faqs,metrics,valuations,insights}.js (the source
 * of truth, which scripts/prerender.mjs also reads, so the pre-rendered HTML
 * is unchanged) and writes src/data/content/split/ (generated; not
 * committed):
 *   index.json                    the fields lists and cross-links use
 *   faq-short.json                FAQs' short answers (insight pages)
 *   glossary.json                 metrics' and methods' names and descriptions
 *   faqs/<slug>.json              one FAQ in full
 *   metrics/<slug>.json           one metric in full
 *   valuations/<slug>.json        one valuation method in full
 *   insights/<slug>.json          one insight article in full
 *   hubs/<slug>.json              one insight category's hub text
 * Run by npm run dev and npm run build before Vite.
 */

import { mkdirSync, rmSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = join(root, 'src', 'data', 'content');
const outDir = join(contentDir, 'split');

const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

// What the index keeps of each entry: the fields pages read for lists and
// for links to other entries
export const INDEX_FIELDS = {
  faqs: ['slug', 'question', 'cluster', 'clusterName'],
  metrics: ['slug', 'name', 'shortName', 'category', 'categoryLabel', 'shortDescription', 'formula', 'isPercentage', 'isEducationalOnly'],
  valuations: ['slug', 'name', 'shortName', 'type', 'shortDescription', 'formula', 'isPercentage'],
  articles: ['slug', 'title', 'shortDescription', 'order', 'categorySlug', 'categoryName'],
};

export async function splitContent() {
  const { FAQS, FAQ_CLUSTERS } = await import(join(contentDir, 'faqs.js'));
  const { METRICS } = await import(join(contentDir, 'metrics.js'));
  const { VALUATION_METHODS } = await import(join(contentDir, 'valuations.js'));
  const { INSIGHT_CATEGORIES, ALL_INSIGHT_ARTICLES } = await import(join(contentDir, 'insights.js'));

  const files = new Map();
  for (const f of FAQS) files.set(`faqs/${f.slug}.json`, f);
  for (const m of METRICS) files.set(`metrics/${m.slug}.json`, m);
  for (const v of VALUATION_METHODS) files.set(`valuations/${v.slug}.json`, v);
  for (const a of ALL_INSIGHT_ARTICLES) files.set(`insights/${a.slug}.json`, a);
  for (const c of INSIGHT_CATEGORIES) files.set(`hubs/${c.slug}.json`, { slug: c.slug, hubContent: c.hubContent });

  const index = {
    FAQS: FAQS.map((f) => pick(f, INDEX_FIELDS.faqs)),
    // The short answers, kept apart: only the insight pages show them
    FAQ_SHORT: Object.fromEntries(FAQS.map((f) => [f.slug, f.shortAnswer])),
    FAQ_CLUSTERS,
    METRICS: METRICS.map((m) => pick(m, INDEX_FIELDS.metrics)),
    VALUATION_METHODS: VALUATION_METHODS.map((v) => pick(v, INDEX_FIELDS.valuations)),
    INSIGHT_CATEGORIES: INSIGHT_CATEGORIES.map(({ hubContent, articles, ...c }) => ({
      ...c,
      articles: articles.map((a) => pick(a, INDEX_FIELDS.articles)),
    })),
    ALL_INSIGHT_ARTICLES: ALL_INSIGHT_ARTICLES.map((a) => pick(a, INDEX_FIELDS.articles)),
  };
  // The glossary's terms: names and descriptions
  const glossary = {
    METRICS: METRICS.map((m) => pick(m, ['slug', 'name', 'category', 'shortDescription', 'description'])),
    VALUATION_METHODS: VALUATION_METHODS.map((v) => pick(v, ['slug', 'name', 'shortDescription', 'description'])),
  };
  return { files, index, glossary };
}

async function main() {
  const { files, index, glossary } = await splitContent();
  rmSync(outDir, { recursive: true, force: true });
  for (const dir of ['faqs', 'metrics', 'valuations', 'insights', 'hubs']) mkdirSync(join(outDir, dir), { recursive: true });
  // The short answers go in a file of their own
  const { FAQ_SHORT, ...rest } = index;
  writeFileSync(join(outDir, 'index.json'), JSON.stringify(rest));
  writeFileSync(join(outDir, 'faq-short.json'), JSON.stringify(FAQ_SHORT));
  writeFileSync(join(outDir, 'glossary.json'), JSON.stringify(glossary));
  for (const [rel, value] of files) writeFileSync(join(outDir, rel), JSON.stringify(value));
  console.log(`Split content: ${files.size} files`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
