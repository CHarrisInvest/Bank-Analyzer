/**
 * One article of the site's content in full, loaded on its own (each is a
 * small file written by scripts/split-content.mjs): an FAQ, a metric, a
 * valuation method, an insight article, or an insight category's hub text.
 * A page asks with useArticle; the route preloader (src/routes/lazyPages.js)
 * asks with loadArticle as a link is reached, so the article is usually in
 * hand by the time the page renders.
 */
import { useEffect, useState } from 'react';

const MODULES = {
  faqs: import.meta.glob('./split/faqs/*.json', { import: 'default' }),
  metrics: import.meta.glob('./split/metrics/*.json', { import: 'default' }),
  valuations: import.meta.glob('./split/valuations/*.json', { import: 'default' }),
  insights: import.meta.glob('./split/insights/*.json', { import: 'default' }),
  hubs: import.meta.glob('./split/hubs/*.json', { import: 'default' }),
};

const loaded = new Map(); // "kind/slug" -> article, or null for none
const pending = new Map();
const failed = new Map(); // "kind/slug" -> the error of a download that failed

/** The article if it's already in hand; null if there's none; undefined while unknown. */
export function peekArticle(kind, slug) {
  return loaded.get(`${kind}/${slug}`);
}

/** Load an article; resolves to it, or null when there's no such article. Never rejects. */
export function loadArticle(kind, slug) {
  const key = `${kind}/${slug}`;
  if (loaded.has(key)) return Promise.resolve(loaded.get(key));
  if (!pending.has(key)) {
    failed.delete(key);
    const load = MODULES[kind]?.[`./split/${kind}/${slug}.json`];
    const p = (load ? load() : Promise.resolve(null)).then(
      (article) => { loaded.set(key, article || null); pending.delete(key); return article || null; },
      (err) => { pending.delete(key); failed.set(key, err); return undefined; }, // tried again on the next load
    );
    pending.set(key, p);
  }
  return pending.get(key);
}

/**
 * The article for a page: undefined while it loads, null when there's no
 * such article (the page shows its not-found state), else the article. A
 * download that failed (say, a tab left open across a deploy) is thrown, so
 * the route's ChunkErrorBoundary reloads the page once or offers a reload,
 * as it does when a page's code fails to load.
 */
export function useArticle(kind, slug) {
  const [, setVersion] = useState(0);
  const now = peekArticle(kind, slug);
  const error = now === undefined ? failed.get(`${kind}/${slug}`) : null;
  if (error) throw error;
  useEffect(() => {
    if (now !== undefined) return undefined;
    let live = true;
    loadArticle(kind, slug).then(() => { if (live) setVersion((v) => v + 1); });
    return () => { live = false; };
  }, [kind, slug, now]);
  return now;
}
