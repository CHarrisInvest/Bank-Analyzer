import { bankConfig } from '@denovo/config';
import type { Model } from '../src/businesses/economics';
import { warehouseCurves, type WarehouseQuote } from '../src/businesses/warehouse-economics';

// Independent 30/360 worksheet in cents. Keep the benchmark assumptions
// explicit so a config edit cannot silently move both sides of this test.
export function study(bases: Model[], quote: WarehouseQuote) {
  const u = quote.live?.input;
  if (!u) throw Error('No starting budget');
  const rows = [];
  for (const [index, m] of bases.entries()) for (const days of [15, 20, 25]) for (const limit of [50000000, 100000000]) {
    const curves = warehouseCurves(bankConfig, m, { ...quote, days, limit });
    for (const curve of curves) {
      const { price, capacity } = curve, stress = curve.cost > 1;
      const scale = stress ? 1.25 : 1, volume = stress ? 0.5 : 1;
      const factor = { discount: 0.9, standard: 1, premium: 1.1 }[price];
      const face = Math.min(limit / 2, Math.round(limit * 9 / days)), average = Math.round(2 * face * days / 30);
      const coupon = Math.round(face * (quote.sofr + 0.0225 * factor) * days / 360);
      const gross = coupon + Math.round(Math.round(face / 800) * m.share);
      const loss = Math.round(average / (stress ? 2400 : 24000));
      const beforeFTP = Array.from({ length: capacity + 1 }, (_, i) =>
        i * (2 * gross - loss) - Math.round(m.fixed * scale) - Math.round(18000 * i * m.prices * scale) -
        (i < 18 ? 0 : Math.round(550000 * m.prices * scale)));
      const contributions = beforeFTP.map((x, i) => x - Math.round(average * i * quote.ftp / 12));
      const signs = contributions.flatMap((after, i) => {
        const before = Number(contributions[i - 1]);
        return i && before < 0 !== after < 0 ? [{ volume: i, before, after }] : [];
      });
      const distance = contributions.slice(curve.current).findIndex(x => x >= 0);
      const pace = Math.floor(Math.min(quote.growth, 12 * u.demand * u.season * volume / (1 + 2 * factor)));
      const room = u.eligible && limit <= u.single ? Math.min(capacity, Math.floor(capacity * quote.utilization), pace * 12,
        Math.floor(u.stock / limit), Math.floor(u.aggregate / limit), Math.floor(u.cash / limit), Math.floor(u.capital / limit),
        Math.floor(u.flow * volume * quote.advance / (1 + 2 * factor) / (2 * face))) : 0;
      if (JSON.stringify(signs) !== JSON.stringify(curve.crossings) || curve.distance !== (distance < 0 ? null : distance) ||
        curve.atCapacity !== contributions[capacity] || curve.atLimit !== contributions[room] || curve.contribution !== contributions[curve.current] || room !== curve.attainable) throw Error('Warehouse crossings differ');
      for (const path of [...curve.paths, ...curve.proof]) {
        const n = path.target;
        let pnl = -m.upfront, receipts = pnl, peak = -pnl, trough = pnl, capitalGap = 0, activity = 0;
        let conditional: number | null = null, suspended: number | null = null;
        for (let month = 1; month <= 12; month++) {
          activity = Math.min(month * pace, Math.floor(n * month / m.ramp), n);
          const committed = limit * activity;
          const opening = receipts;
          receipts += Number(beforeFTP[activity]);
          const low = Math.min(opening, receipts);
          peak = Math.max(peak, committed - low);
          const margin = Math.min(u.leverage, Math.floor((u.cet1 - committed) * u.cet1Target), Math.floor((u.total - committed) * u.totalTarget));
          capitalGap = Math.max(capitalGap, Math.max(0, -low) - margin);
          if (activity > room || peak > u.cash || capitalGap || !u.eligible) suspended ??= month;
          pnl += Number(contributions[activity]);
          trough = Math.min(trough, pnl);
          conditional = pnl < 0 ? null : conditional ?? month;
        }
        if (activity < n) conditional = null;
        if (path.operating !== pnl || path.peak !== peak || path.trough !== trough || path.capitalGap !== capitalGap ||
          path.cashGap !== Math.max(0, peak - u.cash) || path.suspended !== suspended || path.conditional !== conditional ||
          path.funded !== (suspended ? null : conditional)) throw Error('Warehouse funding paths differ');
      }
      rows.push({ method: index ? 'rwa' : 'revenue', limit, ...curve });
    }
  }
  return {
    count: rows.length, crossings: rows.reduce((n, r) => n + r.crossings.length, 0),
    attainable: rows.filter(x => x.attainableFirst !== null).length,
    sustained: rows.flatMap(x => x.paths).filter(p => p.conditional !== null).length,
    funded: rows.flatMap(x => x.paths).filter(p => p.funded !== null).length, rows
  };
}
