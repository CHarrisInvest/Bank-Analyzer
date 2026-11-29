import React, { useState, useEffect, useLayoutEffect, useCallback, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { fetchBankData, takeEarlyBankData } from './data/sheets.js';
import { initializeGA4 } from './analytics/gtag.js';
import { isAdFreePath, adScriptsLoaded, loadSiteAds } from './ads/adsense.js';

// Layout and Navigation
import Layout from './components/Layout.jsx';
import ChunkErrorBoundary from './components/ChunkErrorBoundary.jsx';
import ScrollToTop from './components/ScrollToTop.jsx';

/**
 * SPA Redirect Handler for GitHub Pages
 * Checks for stored redirect path from 404.html and navigates there
 */
function SpaRedirectHandler() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const redirectPath = sessionStorage.getItem('spa-redirect-path');
    if (redirectPath && location.pathname === '/') {
      sessionStorage.removeItem('spa-redirect-path');
      navigate(redirectPath, { replace: true });
    }
  }, [navigate, location.pathname]);

  return null;
}

/**
 * Keeps ad code off ad-free routes (bank pages) across client-side
 * navigation. Ad scripts can't be unloaded once running, so
 * entering an ad-free route from a page that has them does a full load of
 * the pre-rendered, ad-free HTML. Going the other way, the scripts are
 * injected.
 */
function AdRouteGuard() {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    const adFree = isAdFreePath(pathname);
    const hasAds = adScriptsLoaded();

    if (!adFree) {
      if (!hasAds) loadSiteAds();
      return;
    }
    // The dev server always serves index.html with the ad tags, so a reload
    // there would never produce an ad-free document.
    if (!hasAds || import.meta.env.DEV) return;

    // Reload at most once per path in quick succession: a path with no
    // pre-rendered file (unknown ticker) comes back through 404.html with
    // the ad tags again, and must not loop.
    const key = `adfree-reload:${pathname}`;
    try {
      const last = Number(sessionStorage.getItem(key)) || 0;
      if (Date.now() - last < 10000) return;
      sessionStorage.setItem(key, String(Date.now()));
    } catch (e) {
      return;
    }
    window.location.reload();
  }, [pathname]);

  return null;
}

// Pages
import Home from './pages/Home.jsx';
import Search from './pages/Search.jsx';
import ScreenerPage from './pages/ScreenerPage.jsx';
import ScreenerGuide from './pages/ScreenerGuide.jsx';
import BankDetail from './pages/BankDetail.jsx';
import Privacy from './pages/Privacy.jsx';
import Terms from './pages/Terms.jsx';
import NotFound from './pages/NotFound.jsx';
// Pages that carry the site's written content (and the deposit map) load on
// demand, keeping that content out of every other page's download
import {
  MetricsIndex, MetricDetail, ValuationIndex, ValuationDetail, Glossary,
  FaqIndex, FaqDetail, InsightsIndex, InsightHub, InsightArticle, DepositMap,
  preloadPage,
} from './routes/lazyPages.js';

// Lazy-loaded routes (kept out of the main bundle)
const Game = lazy(() => import('./pages/Game.jsx'));
const GamePlay = lazy(() => import('./pages/GamePlay.jsx'));
const GameHowToPlay = lazy(() => import('./pages/GameHowToPlay.jsx'));
const GameStrategy = lazy(() => import('./pages/GameStrategy.jsx'));
const FakeBankNames = lazy(() => import('./pages/FakeBankNames.jsx'));

/** What a page shows for the moment its code is still on the way. */
function PageLoading({ label = 'Loading…' }) {
  return (
    <div className="page page-loading" aria-busy="true">
      <div className="loading-state">
        <div className="loading-spinner" />
        <p>{label}</p>
      </div>
    </div>
  );
}
/** What a page shows if its code couldn't be loaded even after a reload. */
function PageFailed() {
  return (
    <div className="page page-loading">
      <div className="loading-state">
        <p>This page didn’t load.</p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Reload</button>
      </div>
    </div>
  );
}
const lazyRoute = (element, label) => (
  <ChunkErrorBoundary reload fallback={<PageFailed />}>
    <Suspense fallback={<PageLoading label={label} />}>{element}</Suspense>
  </ChunkErrorBoundary>
);

/**
 * Main Application Component
 * Manages global state, data fetching, routing, and analytics initialization
 */
function App() {
  const [banks, setBanks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Transition from pre-rendered SEO content to React app.
  // Wait until bank data has loaded so React shows real content (not a loading spinner).
  // This prevents Bingbot from seeing an empty/loading state when it renders JS.
  // Only swap when React Router matched a valid route (not the catch-all NotFound).
  // When the URL is rewritten by archives/caches (Internet Archive, Google Cache),
  // React Router can't match routes and renders NotFound. In that case, the
  // pre-rendered static HTML in #seo-root is the correct content to display.
  useEffect(() => {
    if (loading) return; // Wait for data before removing pre-rendered content

    const root = document.getElementById('root');
    const renderedNotFound = root && root.querySelector('.not-found-page, .not-found');
    if (!renderedNotFound) {
      document.body.classList.add('react-ready');
      // Remove the pre-rendered copy rather than hiding it: content left in
      // the DOM but clipped out of view reads as hidden text to search and
      // ad-network reviewers. Crawlers without JS still get it in the HTML.
      const seoRoot = document.getElementById('seo-root');
      if (seoRoot) seoRoot.remove();
    }
  }, [loading]);

  // Initialize Google Analytics on mount
  useEffect(() => {
    initializeGA4();
  }, []);

  // A page that loads on demand starts loading as the pointer (or keyboard
  // focus, or a finger) reaches a link to it, so it's usually there by the
  // time the link is followed
  useEffect(() => {
    const onIntent = (e) => {
      const a = e.target?.closest?.('a[href]');
      if (a && a.origin === window.location.origin) preloadPage(a.pathname);
    };
    document.addEventListener('pointerover', onIntent, { passive: true });
    document.addEventListener('touchstart', onIntent, { passive: true });
    document.addEventListener('focusin', onIntent);
    return () => {
      document.removeEventListener('pointerover', onIntent);
      document.removeEventListener('touchstart', onIntent);
      document.removeEventListener('focusin', onIntent);
    };
  }, []);

  /**
   * Fetch bank data from static JSON file
   */
  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      // The first load was started before the app rendered (main.jsx)
      const banksResult = await (takeEarlyBankData() || fetchBankData());

      if (banksResult.success) {
        // Only banks with a listed ticker are shown. The filers without one
        // are US arms of foreign parents (HSBC USA, Santander Holdings USA)
        // plus a handful of shells; this site covers US banks and US bank
        // holding companies, so the absence of a listed common stock is a
        // usable proxy for "not in scope".
        const banksWithTickers = banksResult.data.filter(bank => bank.ticker);
        setBanks(banksWithTickers);
        setError(null);
      } else {
        setError(banksResult.error?.message || 'Failed to load bank data');
        setBanks([]);
      }
    } catch (err) {
      setError(err.message || 'An unexpected error occurred');
      setBanks([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // Load data on mount
  useEffect(() => {
    loadData();
  }, [loadData]);

  // Get base path for router
  const basename = import.meta.env.BASE_URL || '/';

  return (
    <HelmetProvider>
      <BrowserRouter basename={basename}>
        <SpaRedirectHandler />
        <AdRouteGuard />
        <ScrollToTop />
        <Routes>
          {/* Full-screen simulation route — outside Layout, no BankSift nav/footer */}
          <Route
            path="/game/BankCEO"
            element={
              <Suspense fallback={<div style={{ padding: 48, textAlign: 'center', color: '#9aa7b8', background: '#0d1218', minHeight: '100vh' }}>Loading simulation…</div>}>
                <GamePlay />
              </Suspense>
            }
          />
          <Route path="/" element={<Layout />}>
            {/* Home */}
            <Route index element={<Home />} />

            {/* Bank Search */}
            <Route
              path="search"
              element={<Search banks={banks} loading={loading} />}
            />

            {/* Screener */}
            <Route
              path="screener"
              element={<ScreenerPage banks={banks} loading={loading} />}
            />
            <Route path="screener/guide" element={<ScreenerGuide />} />

            {/* Individual Bank Pages */}
            <Route
              path="bank/:ticker"
              element={<BankDetail banks={banks} loading={loading} />}
            />

            {/* Deposit market share map */}
            <Route path="deposit-market-share" element={lazyRoute(<DepositMap />, 'Loading map…')} />

            {/* Metrics */}
            <Route path="metrics" element={lazyRoute(<MetricsIndex />)} />
            <Route path="metrics/:slug" element={lazyRoute(<MetricDetail />)} />

            {/* Valuation */}
            <Route path="valuation" element={lazyRoute(<ValuationIndex />)} />
            <Route path="valuation/:slug" element={lazyRoute(<ValuationDetail />)} />

            {/* FAQ */}
            <Route path="faq" element={lazyRoute(<FaqIndex />)} />
            <Route path="faq/:faqSlug" element={lazyRoute(<FaqDetail />)} />

            {/* Insights */}
            <Route path="insights" element={lazyRoute(<InsightsIndex />)} />
            <Route path="insights/:categorySlug" element={lazyRoute(<InsightHub />)} />
            <Route path="insights/:categorySlug/:articleSlug" element={lazyRoute(<InsightArticle />)} />

            {/* Glossary */}
            <Route path="glossary" element={lazyRoute(<Glossary />)} />

            {/* Simulation Game */}
            <Route
              path="game"
              element={
                <Suspense fallback={<div className="page" style={{ padding: 48, textAlign: 'center' }}>Loading…</div>}>
                  <Game />
                </Suspense>
              }
            />
            <Route
              path="game/how-to-play"
              element={
                <Suspense fallback={<div className="page" style={{ padding: 48, textAlign: 'center' }}>Loading…</div>}>
                  <GameHowToPlay />
                </Suspense>
              }
            />
            <Route
              path="game/strategy-guide"
              element={
                <Suspense fallback={<div className="page" style={{ padding: 48, textAlign: 'center' }}>Loading…</div>}>
                  <GameStrategy />
                </Suspense>
              }
            />
            <Route
              path="game/fake-bank-names"
              element={
                <Suspense fallback={<div className="page" style={{ padding: 48, textAlign: 'center' }}>Loading…</div>}>
                  <FakeBankNames />
                </Suspense>
              }
            />

            {/* Legal */}
            <Route path="privacy" element={<Privacy />} />
            <Route path="terms" element={<Terms />} />

            {/* 404 - Proper not found page with noindex */}
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </HelmetProvider>
  );
}

export default App;
