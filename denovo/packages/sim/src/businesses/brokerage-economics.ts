import type { BankConfig } from '@denovo/config';

// Independent monthly cents worksheet. No invoice, allocation or production
// solver calls. The lean comparator omits local seats to test the prior.
// The second comparator carries the bank's loaded local supervision team.
export function brokerageStudy(c: BankConfig) {
  const q = c.brokerage,
    t = c.service.pools.wealth,
    s = q.study;
  const salary = (role: string) => c.staffing.roles[role]?.salary ?? 0;
  const payroll = Math.round(
    (t.minimum *
      (salary(t.producer) + t.supportRatio * salary(t.support) + t.managerRatio * salary(t.manager)) *
      c.staffing.pay.loading *
      100) /
      12,
  );
  const paths = [];
  for (const ticket of s.tickets)
    for (const trades of s.trades)
      for (const share of s.shares)
        for (const rate of s.rates)
          for (const cash of s.cash)
            for (const adoption of s.adoption)
              for (const use of s.use)
                for (const stress of s.stress)
                  for (const seats of [0, payroll]) {
                    const assets = t.unit * 100,
                      deposit = assets * cash;
                    const advice = (assets - deposit) * adoption;
                    const line = (assets - deposit - advice) * q.underwriting * (1 - q.haircut) * q.initial;
                    const credit = line * use;
                    const fixed =
                      t.fixed * c.service.partnerCost +
                      c.wealth.networkReview +
                      q.oversight * (Number(!!cash) + Number(!!use) + Number(!!adoption)) +
                      seats;
                    function result(n: number, elapsed = Infinity) {
                      const ready = elapsed > q.lead;
                      // The desk can trade before commissioning. Once the entire
                      // settled book is managed there is no self-directed stock.
                      const brokerage =
                        ready && adoption === 1 ? 0 : Math.round((n * trades * q.commission) / ticket);
                      const managed = ready ? Math.round((n * advice * c.wealth.blended) / 12) : 0;
                      const margin = ready
                        ? Math.round((n * (deposit * (s.ftp - rate) + credit * q.spread)) / 12)
                        : 0;
                      return (
                        Math.round((share * 100 * (brokerage + managed)) / 100) +
                        margin -
                        Math.round(stress * (fixed + n * t.each + (n >= t.stepAt ? t.step : 0)))
                      );
                    }
                    const crossings = [];
                    let last = result(0),
                      recovery = null,
                      cumulative = -s.setup;
                    for (let n = 1; n <= c.service.partnerCapacity; n++) {
                      const after = result(n);
                      if (last < 0 !== after < 0) crossings.push({ units: n, before: last, after });
                      last = after;
                    }
                    for (let m = 1; m <= c.profit.paybackMonths; m++) {
                      cumulative += result(Math.floor(s.units * Math.min(1, m / s.ramp)), m);
                      if (cumulative < 0) recovery = null;
                      else recovery ??= m;
                    }
                    const next = crossings.find((a) => a.units > s.units && a.after >= 0);
                    paths.push({
                      ticket,
                      trades,
                      share,
                      rate,
                      cash,
                      adoption,
                      use,
                      stress,
                      seats,
                      crossings,
                      recovery,
                      atTarget: result(s.units),
                      distance: result(s.units) >= 0 ? 0 : next ? next.units - s.units : null,
                      attainable: crossings.some((a) => a.after >= 0),
                    });
                  }
  return {
    band: q.band,
    recovery: q.recovery,
    paths,
    crossings: paths.reduce((v, x) => v + x.crossings.length, 0),
    unattainable: paths.filter((x) => !x.attainable).length,
    recovered: paths.filter((x) => x.recovery !== null).length,
  };
}
