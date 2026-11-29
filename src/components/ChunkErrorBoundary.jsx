import React from 'react';

const CHUNK_ERROR = /dynamically imported module|Importing a module script failed|error loading dynamically imported|Failed to fetch|ChunkLoadError|Loading chunk/i;

/**
 * Catches a page, or a piece of one, that failed to render; most often its
 * code didn't load (a tab left open across a deploy, whose old code files are
 * gone). With `reload`, such a failure reloads the page once to pick up the
 * current build; otherwise, or if that already happened moments ago, the
 * fallback shows in its place rather than an empty page.
 */
export default class ChunkErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    if (!this.props.reload || !CHUNK_ERROR.test(String(error?.message || error))) return;
    const key = `chunk-reload:${window.location.pathname}`;
    try {
      if (Date.now() - (Number(sessionStorage.getItem(key)) || 0) < 10000) return;
      sessionStorage.setItem(key, String(Date.now()));
    } catch {
      return;
    }
    window.location.reload();
  }

  render() {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children;
  }
}
