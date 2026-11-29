/**
 * The SEC listing record (public/data/sec-status.json, written daily by
 * scripts/update-sec-status.cjs), for a bank page whose company is no longer
 * in banks.json: a retired page says what became of it. Fetched only then.
 */
import { useEffect, useState } from 'react';
import { findRetired } from '../utils/bankPath.js';

let pending = null;
function load() {
  if (!pending) {
    pending = fetch(`${import.meta.env.BASE_URL || '/'}data/sec-status.json`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => { pending = null; return null; });
  }
  return pending;
}

/**
 * For a segment no live bank answers to: undefined while looking, then the
 * retired record or null. Pass null to skip (a live bank was found).
 */
export function useRetiredFiler(segment) {
  const [state, setState] = useState({ segment: null, record: undefined });
  useEffect(() => {
    let live = true;
    if (!segment) return undefined;
    load().then((status) => {
      if (live) setState({ segment, record: findRetired(status, segment) });
    });
    return () => { live = false; };
  }, [segment]);
  if (!segment) return null;
  return state.segment === segment ? state.record : undefined;
}
