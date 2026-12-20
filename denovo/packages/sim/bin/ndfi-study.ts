import { bankConfig } from '@denovo/config';
import { ndfiCurves, type NdfiQuote } from '../src/businesses/ndfi-economics';
import type { Model } from '../src/businesses/economics';

// Independent installation worksheet for the invented full-advance contract.
export function study(bases: Model[], quote: NdfiQuote) {
  const u = quote.live?.input;
  if (!u || bases.length !== 2) throw Error('Missing funding basis');
  const rows = [];
  for (const [index, m] of bases.entries()) for (const limit of [100000000, 200000000, 300000000]) {
    for (const curve of ndfiCurves(bankConfig, m, { ...quote, limit })) {
      const { capacity, price } = curve, stress = curve.cost > 1;
      const factor = { discount: 0.9, standard: 1, premium: 1.1 }[price], scale = stress ? 1.25 : 1;
      const specialty=curve.segment==='specialty', term=specialty?36:24;
      const funded=Math.round(limit*(specialty?(stress?0.5:0.65):(stress?0.8:0.55)));
      const pace=Math.floor(12*u.demand*(stress?0.5:1)/(1+2*factor))*limit;
      const possible=u.eligible && u.single>=limit ? Math.min(capacity,Math.floor(capacity*quote.utilization),term*Math.floor(quote.growth),
        Math.floor(term*pace/limit),8*Math.floor(u.single/limit),Math.floor(Math.min(specialty?u.specialty:u.fund,u.cash,u.capital,u.aggregate)/limit)):0;
      const fee = Math.round(Math.round(limit * (specialty?0.005:0.0025)) * m.share), spread = (specialty?0.0325:0.02) * factor;
      const margin = Math.round(funded * (quote.sofr + spread) / 12) - Math.round(funded / (specialty?(stress?400:3000):(stress ? 12000 : 120000)));
      const matched = (n: number) => Math.round(n * funded * quote.ftp / 12);
      const costs = (n: number) => Math.round(m.fixed * scale) + Math.round(30000 * n * m.prices * scale) + (n < 20 ? 0 : Math.round(600000 * m.prices * scale));
      const profit = Array.from({ length: capacity + 1 }, (_, i) => margin * i + Math.round(i * fee / term) - costs(i) - matched(i) - Math.round(25000 * i * m.prices * scale));
      const signs = profit.flatMap((after, i) => {
        const before = Number(profit[i - 1]);
        return i && (before < 0) !== (after < 0) ? [{ volume: i, before, after }] : [];
      });
      const distance = profit.slice(curve.current).findIndex(x => x >= 0);
      if (funded !== curve.used || pace !== curve.pace || possible !== curve.attainable || curve.atLimit !== profit[possible] ||
        curve.atCapacity !== profit[capacity] || curve.distance !== (distance < 0 ? null : distance) || curve.contribution !== profit[curve.current] ||
        JSON.stringify(signs) !== JSON.stringify(curve.crossings)) throw Error('NDFI crossing or capacity mismatch');
      for (const path of [...curve.paths, ...curve.proof]) {
        let cumulative = -m.upfront, low = cumulative, cash = cumulative, peak = m.upfront, gap = 0;
        let positive: number | null = null, halt: number | null = null;
        const counts = [0];
        for (let k = 1; k <= term; k++) {
          const prior = Number(counts[k - 1]);
          const n = Math.min(path.target, Math.floor(path.target * k / m.ramp), Math.floor(pace * k / limit), prior + Math.floor(quote.growth));
          counts.push(n);
          let visits = 0;
          for (let j = k; j > 0; j -= 6)visits += Number(counts[j]) - Number(counts[j - 1]);
          const bills = costs(n) + Math.round(visits * 150000 * m.prices * scale);
          const before = cumulative;
          cumulative += prior * margin + Math.round(fee * n / term) - matched(prior) - bills;
          low = Math.min(low, cumulative);
          const exposure = limit * n;
          peak = Math.max(peak, exposure + bills - cash);
          cash += prior * margin + fee * (n - prior) - bills;
          const buffer = Math.min(u.leverage, Math.floor((u.total - exposure) * u.totalTarget), Math.floor((u.cet1 - exposure) * u.cet1Target));
          gap = Math.max(gap, Math.max(0, Math.round(exposure * (specialty?(stress?0.09:0.012):(stress ? 0.002 : 0.0002))) - Math.min(before, cumulative)) - buffer);
          if (!u.eligible || n > possible || peak > u.cash || gap) halt ??= k;
          positive = cumulative < 0 ? null : positive ?? k;
        }
        if (counts.at(-1) !== path.target) positive = null;
        if (peak !== path.peak || gap !== path.capitalGap || path.cashGap !== Math.max(0, peak - u.cash) || path.operating !== cumulative ||
          path.trough !== low || halt !== path.suspended || positive !== path.conditional || path.funded !== (halt ? null : positive)) throw Error('NDFI ramp mismatch');
      }
      rows.push({ method: index ? 'rwa' : 'revenue', limit, ...curve });
    }
  }
  return {
    count: rows.length, crossings: rows.reduce((n, x) => n + x.crossings.length, 0), attainable: rows.filter(x => x.attainableFirst !== null).length,
    sustained: rows.flatMap(x => x.paths).filter(x => x.conditional !== null).length, funded: rows.flatMap(x => x.paths).filter(x => x.funded !== null).length, rows
  };
}
