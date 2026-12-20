import { fundedRamp } from './dealer-funding';
import type { BankConfig } from '@denovo/config';
import { sweep } from './economics';

// Flat market worksheet. No compound market appreciation, future contracts
// or income on client cash. Each class has a dedicated team at quoted size.
// Both sides see the same orders. Only a carrying firm fronts debits.
export function dealerStudy(c: BankConfig, allocated?: readonly [number, number]) {
  const d = c.dealer,
    s = d.study,
    q = c.brokerage,
    t = c.service.pools.wealth;
  const paths = [];
  const pay = (id: string) => c.staffing.roles[id]?.salary ?? 0;
  for (const [i, shared] of (allocated ?? s.overhead).entries())
    for (const owned of [false, true])
      for (const quoted of owned ? s.units : [c.service.partnerCapacity])
        for (const capital of owned ? s.capital : [0])
          for (const trades of s.turns)
            for (const rate of s.rates)
              for (const managed of s.managed)
                for (const margin of s.margin)
                  for (const stress of s.stress)
                    for (const price of ['discount', 'standard', 'premium'] as const) {
                      const seats = Math.max(t.minimum, Math.ceil(quoted / t.capacity));
                      const payroll = Math.round(
                        (seats *
                          (pay(t.producer) +
                            t.supportRatio * pay(t.support) +
                            t.managerRatio * pay(t.manager)) *
                          100 *
                          c.staffing.pay.loading) /
                          12,
                      );
                      const fixed =
                        payroll +
                        shared +
                        c.service.sharedCents +
                        (owned
                          ? t.fixed + c.wealth.review
                          : Math.round(t.fixed * c.service.partnerCost) + c.wealth.networkReview);
                      const per = t.unit * 100,
                        ftp = q.study.ftp,
                        share = owned ? 1 : c.wealth.partnerShare;
                      const setup = owned ? s.setup + d.filing : q.study.setup;
                      const ramp = owned ? s.ramp : q.study.ramp;
                      const target = q.study.units;
                      function activity(n: number, m: number, prior?: number) {
                        const active = m > q.lead;
                        const cash = n * per * q.cash;
                        const book = n * per - cash;
                        const advice = active ? book * managed : 0;
                        const volume = ((book - advice) * q.turnover * trades) / q.orders;
                        const pending = Math.round(volume * q.settling);
                        const requested =
                          m > 2 * q.lead
                            ? Math.floor((book - advice - pending) * margin * q.initial * q.marginUse)
                            : 0;
                        const funds = Math.max(0, capital - d.minimum - fixed);
                        const debit = owned
                          ? Math.min(
                              requested,
                              funds,
                              Math.max(
                                0,
                                Math.floor((capital - pending - d.minimum) / (d.haircut + d.debits)),
                              ),
                            )
                          : requested;
                        // The first funded month earns half a period. Keep the
                        // steady crossing on a fully seasoned debit.
                        const interest = ((debit + (prior ?? debit)) * (ftp + q.marginSpread)) / 24;
                        const fees =
                          (n * trades * q.commission + (advice * c.wealth.blended) / 12) *
                          c.service.pricing[price];
                        const sweep = active ? (cash * (ftp - rate - c.profit.optionDeposit)) / 12 : 0;
                        const payout = owned ? (fees + volume * d.execution) * t.payout : 0;
                        const admin = owned
                          ? n * trades * d.clearing + (book * d.custody) / 12 + (debit * d.loss) / 12
                          : 0;
                        const cost =
                          fixed +
                          n * t.each +
                          (n >= t.stepAt ? t.step : 0) +
                          q.oversight * (1 + Number(!!managed) + 2 * Number(!!margin));
                        const gross = owned
                          ? fees + volume * d.execution + interest
                          : (fees + interest) * share;
                        return {
                          profit: Math.round(gross + sweep - payout - stress * (admin + cost)),
                          standalone: Math.round(gross - payout - stress * (admin + cost - shared)),
                          obligations: Math.round(payout + stress * (admin + cost - shared)),
                          claim: Math.round((fees + volume * d.execution) * (1 - c.trust.collection)),
                          debit,
                          pending,
                        };
                      }
                      // Quote only business supportable by the stated operating capital.
                      // Do not extrapolate income past the pending-settlement reserve.
                      let capacity = quoted;
                      if (owned) {
                        while (
                          capacity > 0 &&
                          (capital < fixed + d.minimum ||
                            Math.max(activity(capacity, 1).pending, activity(capacity, s.months).pending) >
                              capital - d.minimum)
                        )
                          capacity--;
                      }
                      const result = (n: number) => activity(n, s.months).profit;
                      const demand = stress === 1 ? 1 : c.profit.stressVolume;
                      const curve = sweep(
                        c.service,
                        t,
                        {
                          current: target,
                          capacity,
                          prices: 1,
                          share,
                          fixed,
                          ramp,
                          upfront: setup,
                          integerRamp: true,
                        },
                        price,
                        stress,
                        s.months,
                        demand,
                        result,
                        (n, prev, m) => activity(n, m, activity(prev, m - 1).debit).profit,
                      );
                      // Independent integer volume walk and reverse suffix check. Test every
                      // sign transition including expense cliffs, and every payback month.
                      function budget(units: number, age: number, opening?: number) {
                        const traded = units * per * (1 - q.cash);
                        const robo = age <= q.lead ? 0 : traded * managed;
                        const churn = ((traded - robo) * q.turnover * trades) / q.orders;
                        const unsettled = Math.round(churn * q.settling);
                        const loan =
                          age <= 2 * q.lead
                            ? 0
                            : Math.floor((traded - robo - unsettled) * margin * q.initial * q.marginUse);
                        const headroom = capital - d.minimum;
                        const drawn = owned
                          ? Math.max(
                              0,
                              Math.min(
                                loan,
                                headroom - fixed,
                                Math.floor((headroom - unsettled) / (d.debits + d.haircut)),
                              ),
                            )
                          : loan;
                        const annualInterest = ((drawn + (opening ?? drawn)) / 2) * (ftp + q.marginSpread);
                        const advisory =
                          (robo * c.wealth.blended + units * trades * q.commission * 12) *
                          c.service.pricing[price];
                        const receipts = owned
                          ? (advisory + 12 * churn * d.execution) * (1 - t.payout) + annualInterest
                          : (advisory + annualInterest) * share;
                        const liquidity =
                          age <= q.lead ? 0 : units * per * q.cash * (ftp - rate - c.profit.optionDeposit);
                        const desk =
                          payroll +
                          shared +
                          c.service.sharedCents +
                          (owned
                            ? t.fixed + c.wealth.review
                            : c.wealth.networkReview + Math.round(t.fixed * c.service.partnerCost));
                        const controls = q.oversight * (1 + (managed ? 1 : 0) + (margin ? 2 : 0));
                        const annual = owned
                          ? traded * d.custody + units * trades * d.clearing * 12 + drawn * d.loss
                          : 0;
                        const annualCost =
                          annual + 12 * (desk + controls + units * t.each + (units >= t.stepAt ? t.step : 0));
                        return {
                          value: Math.round((receipts + liquidity - annualCost * stress) / 12),
                          drawn,
                        };
                      }
                      let last = budget(0, s.months).value,
                        hits = 0;
                      for (let n = 1; n <= capacity; n++) {
                        const value = budget(n, s.months).value;
                        if (Math.abs(value - result(n)) > 1) throw Error('Dealer budget mismatch');
                        if (last < 0 !== value < 0 && curve.crossings[hits++]?.volume !== n)
                          throw Error('Dealer crossing mismatch');
                        last = value;
                      }
                      if (hits !== curve.crossings.length) throw Error('Extra dealer crossing');
                      for (const a of curve.cases) {
                        let balance = -setup,
                          opening = 0,
                          lastLoss = 0;
                        for (let month = 1; month <= s.months; month++) {
                          const n = Math.min(a.volume, Math.trunc((month * a.volume) / ramp));
                          const result = budget(n, month, opening);
                          balance += result.value;
                          opening = result.drawn;
                          if (balance < 0) lastLoss = month;
                        }
                        if ((lastLoss === s.months ? null : lastLoss + 1) !== a.payback)
                          throw Error('Unsustained payback');
                      }
                      const cases = curve.cases.map((a) => {
                        if (!owned) return { ...a, funding: null };
                        const initial = capital - s.setup; // Filing is paid by the bank.
                        const units = (month: number) =>
                          Math.min(a.volume, Math.floor((month * a.volume) / ramp));
                        const at = (month: number) =>
                          activity(units(month), month, activity(units(month - 1), month - 1).debit);
                        const funding = fundedRamp(
                          c,
                          { equity: initial, liquid: initial, debit: 0, claim: 0 },
                          setup,
                          s.months,
                          at,
                        );
                        // Independent cumulative balance sheet. Compare peak unmet
                        // need against incremental calls and the first stop date.
                        let earned = 0,
                          peak = 0,
                          debits = 0,
                          stop: number | null = null;
                        for (let m = 1; m <= s.months; m++) {
                          const q = at(m);
                          const next = Math.max(debits, q.debit);
                          const min = Math.max(d.minimum, Math.ceil(next * d.debits));
                          const required = min + q.pending + q.claim + Math.ceil(next * d.haircut);
                          const open = initial + earned;
                          const prior = m === 1 ? 0 : at(m - 1).claim;
                          const closing = open + q.standalone;
                          peak = Math.max(
                            peak,
                            required + q.obligations - open,
                            required - closing,
                            next + prior + q.obligations + (next > debits ? d.minimum : 0) - open,
                            next + q.claim - closing,
                          );
                          if (peak > 0) stop ??= m;
                          earned += q.standalone;
                          debits = next;
                        }
                        if (
                          peak !== funding.additionalEquity ||
                          stop !== (funding.shortfall?.month ?? null) ||
                          funding.conditionalPayback !== a.payback
                        )
                          throw Error('Dealer capital path mismatch');
                        return { ...a, funding, payback: funding.payback };
                      });
                      paths.push({
                        method: i ? 'rwa' : 'revenue',
                        shared,
                        owned,
                        capital,
                        quoted,
                        seats,
                        trades,
                        rate,
                        managed,
                        margin,
                        assets: curve.first === null ? null : per * curve.first,
                        atCapacity: activity(capacity, s.months),
                        ...curve,
                        cases,
                      });
                    }
  const complete = paths;
  return {
    band: d.band,
    payback: d.payback,
    paths,
    summary: [false, true].flatMap((owned) =>
      ['revenue', 'rwa'].map((method) => {
        const a = complete.filter((p) => p.owned === owned && p.method === method);
        return {
          owned,
          method,
          count: a.length,
          crossings: a.reduce((n, p) => n + p.crossings.length, 0),
          miss: a.filter((p) => p.first === null).length,
          noCapacity: a.filter((p) => !p.capacity).length,
          exhausted: a.filter((p) => p.capacity && p.cases.at(-1)?.funding?.shortfall).length,
          conditional: a.filter((p) => typeof p.cases.at(-1)?.funding?.conditionalPayback === 'number')
            .length,
          recovered: a.filter((p) => typeof p.cases.at(-1)?.payback === 'number').length,
        };
      }),
    ),
  };
}
