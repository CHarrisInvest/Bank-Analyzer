/**
 * Pages whose code (and the written content it carries: FAQs, metric and
 * valuation guides, insights, the glossary) loads on demand instead of with
 * every page of the site.
 *
 * Each page's code can be fetched ahead of time with preload(). Opening one
 * of these pages directly fetches its code before the app starts (main.jsx),
 * so it renders at once, with the prerendered copy on screen meanwhile; a
 * link to one fetches it as the pointer reaches the link (App.jsx).
 */

import { lazy } from 'react';

/**
 * A lazily loaded page with a preload(). Once its code has arrived, the page
 * renders without suspending: React's lazy() is given a thenable that
 * resolves synchronously, so no loading state ever flashes.
 */
function lazyPage(load) {
  let mod = null;
  let pending = null;
  const preload = () => {
    pending ||= load().then(
      (m) => { mod = m; return m; },
      (err) => { pending = null; throw err; },
    );
    return pending;
  };
  const Page = lazy(() => (mod ? { then: (resolve) => resolve(mod) } : preload()));
  Page.preload = preload;
  return Page;
}

export const MetricsIndex = lazyPage(() => import('../pages/MetricsIndex.jsx'));
export const MetricDetail = lazyPage(() => import('../pages/MetricDetail.jsx'));
export const ValuationIndex = lazyPage(() => import('../pages/ValuationIndex.jsx'));
export const ValuationDetail = lazyPage(() => import('../pages/ValuationDetail.jsx'));
export const Glossary = lazyPage(() => import('../pages/Glossary.jsx'));
export const FaqIndex = lazyPage(() => import('../pages/FaqIndex.jsx'));
export const FaqDetail = lazyPage(() => import('../pages/FaqDetail.jsx'));
export const InsightsIndex = lazyPage(() => import('../pages/InsightsIndex.jsx'));
export const InsightHub = lazyPage(() => import('../pages/InsightHub.jsx'));
export const InsightArticle = lazyPage(() => import('../pages/InsightArticle.jsx'));
export const DepositMap = lazyPage(() => import('../pages/DepositMap.jsx'));

// The paths each page answers (as App.jsx routes them)
const ROUTES = [
  [/^\/metrics\/?$/, MetricsIndex],
  [/^\/metrics\/[^/]+\/?$/, MetricDetail],
  [/^\/valuation\/?$/, ValuationIndex],
  [/^\/valuation\/[^/]+\/?$/, ValuationDetail],
  [/^\/glossary\/?$/, Glossary],
  [/^\/faq\/?$/, FaqIndex],
  [/^\/faq\/[^/]+\/?$/, FaqDetail],
  [/^\/insights\/?$/, InsightsIndex],
  [/^\/insights\/[^/]+\/?$/, InsightHub],
  [/^\/insights\/[^/]+\/[^/]+\/?$/, InsightArticle],
  [/^\/deposit-market-share\/?$/, DepositMap],
];

/** Fetch the code of the page at a path, if it's one of these. Never rejects. */
export function preloadPage(pathname) {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
  const path = base && pathname.startsWith(base) ? pathname.slice(base.length) || '/' : pathname;
  const hit = ROUTES.find(([re]) => re.test(path));
  return hit ? hit[1].preload().catch(() => {}) : Promise.resolve();
}
