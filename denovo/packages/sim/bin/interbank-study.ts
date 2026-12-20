import { bankConfig as c } from '@denovo/config';
import type { Model } from '../src/businesses/economics';
import { interbankCurves, type Mix } from '../src/businesses/interbank-economics';

// Independent replacement-cost reconstruction. Signed amounts rounded at each posting.
export function bracket(model: Model, m: Mix, price: 'discount' | 'standard' | 'premium', stress: boolean, detail=false) {
  const t = c.service.pools.correspondent,
    q = c.correspondent;
  const scale = stress ? 1.25 : 1;
  const loan = Math.round(m.commitment * (stress ? 1 : m.usage));
  const rate = Math.max(0, m.funds - { discount: 0.011, standard: 0.013, premium: 0.015 }[price]);
  const gross =
    Math.round((loan * (m.funds + 0.0025)) / 12) +
    (stress ? 0 : Math.round((m.placement * Math.max(0, m.funds - 0.002)) / 12));
  const value = (n: number) => {
    const fees = Math.round(
      Math.round(n * 150000 * m.fee * { discount: 0.9, standard: 1, premium: 1.1 }[price]) * model.share,
    );
    let net = n * gross + fees - Math.round(fees * 0.05) - Math.round((n * m.deposit * rate) / 12);
    net +=
      Math.round((n * m.deposit * (m.ftp - 0.0005)) / 12) -
      Math.round((n * loan * m.ftp) / 12) -
      Math.round((n * m.placement * m.ftp) / 12);
    net -= Math.round((n * m.commitment * (stress ? 0.001 : 0.0001)) / 12);
    net -= Math.round(n * (10000 * model.prices + 20000) * scale) + Math.round(model.fixed * scale);
    return n >= t.stepAt ? net - Math.round(450000 * model.prices * scale) : net;
  };
  const cap = Math.min(q.roster, Math.floor(model.capacity));
  const profit = Array.from({ length: cap + 1 }, (_, n) => value(n));
  const signs = profit.flatMap((v, i) => (i && v >= 0 !== Number(profit[i - 1]) >= 0 ? [i] : []));
  const at = Math.min(cap, Math.floor(model.current));
  const next = profit.findIndex((v, i) => i >= at && v >= 0);
  const payback = [0.5, 0.75, 1].map((f) => {
    const target = Math.floor(cap * f * (stress ? 0.5 : 1)),
      pace = Math.floor(m.pace * (stress ? 0.5 : 1));
    const months = Math.min(120, m.months);
    let cash = -model.upfront,
      lastLoss = 0;
    for (let i = 1; i <= months; i++) {
      const count = Math.min(target, Math.floor((target * Math.min(i, model.ramp)) / model.ramp), i * pace);
      cash += Number(profit[count]);
      if (cash < 0) lastLoss = i;
    }
    return lastLoss === months || target > pace * months ? null : lastLoss + 1;
  });
  return { ...(detail?{profit}:{}), signs, distance: next < 0 ? null : next - at, payback, contribution: profit[at] };
}
export function study(bases: Model[], mix: Mix) {
  const rows = [];
  for (const [method, base] of bases.entries())
    for (const team of [1, 2])
      for (const deposit of [10000000, 25000000])
        for (const placement of [0, 5000000])
          for (const usage of [0.4, 1])
            for (const fee of [0.8, 1, 1.2])
              for (const spread of [0, 0.01]) {
                const model = { ...base, capacity: 40 * team, fixed: base.fixed + (team - 1) * 2200000 };
                const input = { ...mix, deposit, placement, usage, fee, ftp: mix.ftp + spread };
                const curves = interbankCurves(c, model, input);
                for (const x of curves) {
                  const hand = bracket(model, input, x.price, x.cost > 1);
                  if (
                    JSON.stringify(hand) !==
                    JSON.stringify({
                      signs: x.crossings.map((v) => v.volume),
                      distance: x.distance,
                      payback: x.cases.map((v) => v.payback),
                      contribution: x.contribution,
                    })
                  )
                    throw Error('Independent respondent budget differs');
                }
                rows.push({ method, model, input, curves });
              }
  const all = rows.flatMap((x) => x.curves);
  return {
    count: all.length,
    crossings: all.reduce((n, x) => n + x.crossings.length, 0),
    misses: all.filter((x) => x.first === null).length,
    sustained: all.flatMap((x) => x.cases).filter((x) => x.payback !== null).length,
    rows,
  };
}
