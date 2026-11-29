/**
 * The site's written content, light: names, slugs and the few fields lists
 * and cross-links read (from src/data/content/split/index.json, written by
 * scripts/split-content.mjs). Each article in full loads on its own, by
 * loadArticle / useArticle (articles.js).
 */
import index from './split/index.json';

export const {
  FAQS, FAQ_CLUSTERS, METRICS, VALUATION_METHODS, INSIGHT_CATEGORIES, ALL_INSIGHT_ARTICLES,
} = index;
