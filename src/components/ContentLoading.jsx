import React from 'react';

/**
 * What an article page shows while its article loads (usually never: the
 * article is fetched with the page's code). Marked data-route-loading, so the
 * pre-rendered copy stays on screen meanwhile (App.jsx).
 */
export default function ContentLoading() {
  return (
    <div className="page page-loading" aria-busy="true" data-route-loading="">
      <div className="loading-state">
        <div className="loading-spinner" />
        <p>Loading…</p>
      </div>
    </div>
  );
}
