import { filings } from '../src/corporate/comparables';
import { estimate } from '../src/corporate/valuation';
import { appraisal } from '../src/corporate/fundamental';
import type { GameState, Engine } from '../src/index';

/** After a completed quarter. Time file construction separately. Do not
 * release it into the game before its subsequent publication month. */
export function profileValuation(e: Engine, s: GameState) {
  const v = s.valuation;
  const last = v.history.at(-1);
  if (!last || s.organization.parent) return;
  const m = last.claim.month;
  const r = e.catalog.config.valuation;
  function micros(fn: () => unknown, n = 1) {
    fn();
    const samples = Array.from({ length: 9 }, () => {
      const start = performance.now();
      for (let j = 0; j < n; j++) fn();
      return (1000 * (performance.now() - start)) / n;
    });
    return samples.sort((a, b) => a - b)[4];
  }
  const industry = e.industry;
  const issuer = () => estimate(e.catalog, s, m, null, v.window, v.reports.at(-1) ?? null, v.streak);
  if (JSON.stringify(issuer()) !== JSON.stringify(last)) throw Error('Valuation profile changed the result');
  return {
    issuerUs: micros(issuer),
    peerFileUs: industry && m % 3 === 2 ? micros(() => filings(industry, s, m, r)) : null,
    appraisalUs: micros(() => appraisal(m, last.issuer, last.result.value, last.claim.shares, r), 1000),
  };
}
