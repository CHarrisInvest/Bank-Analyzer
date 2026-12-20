import { bankConfig as c } from '@denovo/config';
import { liquidityMeasures } from '../src/bank/liquidity';
import { fundingStandingOf, cashBalance, totalDeposits, type GameState } from '../src/index';
import { desk, engine, example, line, notices, opening, play, row, sign, terms } from './correspondent';
import { mismatched } from '../src/businesses/reciprocal';
import { bracket } from './interbank-study';

function required<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw Error('Missing bank evidence');
  return v;
}
const book = (s: GameState) => required(row(s)?.interbank);
const methodNames = ['revenue', 'rwa'] as const;
function returns(s: GameState) {
  return methodNames.map(method => {
    const r = required(engine.profitability(s, { method, span: 'month' }).health.find(x => x.name === line));
    const { pretax, cash, net, ftp, allocated, overhead, operational, capital, rwa, roe, raroc, provision, tax } = r;
    return { pretax, cash, net, ftp, allocated, overhead, operational, capital, rwa, roe, raroc, provision, tax };
  });
}
function snapshot(s: GameState) {
  const h = required(row(s)), x = book(s), r = x.banks.find(v => v.id === 1);
  const { dueTo, dueFrom, unused, drawn, draw, pending, withdrawn, returned, estate, paidExpense, accrued,
    interest, earned, loanCash, placementCash, settled, mirror, charged, written, recovered } = x;
  const capital = required(s.bank.capital);
  return {
    month: h.month, r, dueTo, dueFrom, unused, drawn, draw, pending, withdrawn, returned, estate, paidExpense,
    accrued, interest, earned, loanCash, placementCash, settled, mirror, charged, written, recovered,
    reserves: h.reserves, results: returns(s), cet1: capital.cet1, total: capital.totalCapital,
    weights: capital.items.filter(v => v.id.includes('depositories') || v.id === 'dueFrom')
  };
}
export function corrections() {
  const base = opening();
  play(base, 4);
  const blocked = structuredClone(base);
  notices(blocked, { recall: false, notices: [{ id: 1, status: 'blocked' }] });
  const held = snapshot(blocked);
  notices(blocked, { recall: false, notices: [{ id: 1, status: 'draw' }] });
  const pending = snapshot(blocked);
  const cure = engine.load(engine.save(blocked));
  notices(cure, { recall: false, notices: [{ id: 1, status: 'released' }] });
  const estate = structuredClone(base);
  estate.incidents.tail = 1;
  notices(estate, { recall: false, notices: [{ id: 1, status: 'failed' }] });
  const unpaid = snapshot(estate);
  estate.incidents.tail = 0;
  play(estate);
  const watched = structuredClone(base);
  notices(watched, { recall: false, notices: [{ id: 1, status: 'watch' }] });
  const watch = snapshot(watched);
  notices(watched, { recall: true, notices: [] });
  const request = snapshot(watched);
  const success = structuredClone(watched);
  notices(success, { recall: false, notices: [{ id: 1, status: 'returned', returned: 5000000 }] });
  notices(watched, { recall: false, notices: [{ id: 1, status: 'failed' }] });
  const credit = structuredClone(base);
  notices(credit, { recall: false, notices: [{ id: 1, status: 'missed' }] });
  const aging = [snapshot(credit)];
  for (let i = 0; i < 2; i++) { play(credit); aging.push(snapshot(credit)); }
  const bad = structuredClone(book(base));
  bad.net += 10;
  bad.mirror.cash -= 10;
  return {
    opening: snapshot(base), held, pending, cure: snapshot(cure), unpaid, paid: snapshot(estate),
    watch, request, success: snapshot(success), failure: snapshot(watched), aging,
    pairedErrorDetected: mismatched(bad, 15)
  };
}

type Price = 'discount' | 'standard' | 'premium';
// Each path starts with the invented bank's actual equity and pays its
// own setup. No balancing injections or credits from the FTP ledger.
function replay(maximum: number, pricing: Price, utilization: number, incident = false, placement = c.correspondent.placement) {
  const s = opening({ ...terms, correspondent: { ...required(terms.correspondent), placement } }), policy = { ...required(desk(s)).policy, maximum, pricing, utilization };
  sign(s, { service: { month: s.meta.monthIndex, lines: [{ id: 1, policy }] } });
  const months = [];
  const horizon = Math.min(c.profit.paybackMonths, required(terms.correspondent).expires - s.meta.monthIndex);
  for (let i = 1; i <= horizon && s.status === 'active'; i++) {
    if (incident && i === 12) {
      s.incidents.tail = 1;
      sign(s, {
        service: {
          month: s.meta.monthIndex, lines: [{
            id: 1, policy, interbank: {
              recall: true, notices: [{ id: 1, status: 'draw' }, { id: 2, status: 'failed' }]
            }
          }]
        }
      });
    }
    if (incident && i === 13) s.incidents.tail = 0;
    play(s);
    const h = required(row(s)), x = book(s), k = required(s.bank.capital), t = s.settings.capitalTargets;
    const cash = cashBalance(engine.catalog, s.bank);
    const floor = Math.ceil(totalDeposits(engine.catalog, s.bank.ledger.balances) * s.settings.minimumCashShareOfDeposits);
    const capitalGap = Math.max(0, Math.ceil(k.riskWeightedAssets * t.total - k.totalCapital),
      Math.ceil(k.riskWeightedAssets * t.cet1 - k.cet1), Math.ceil(k.leverageAssets * t.leverage - k.tier1));
    const reserve = x.unused + x.accrued + x.dueTo;
    const stress = liquidityMeasures(engine.catalog, s.bank, s.rates, fundingStandingOf(engine.catalog, s), s.settings.waterfall, true);
    const results = returns(s);
    const cost = h.fixed + h.payroll + h.payout + h.termination + h.step + h.unitCost + h.severance + h.shared + x.cost;
    const cashSettled = -x.mirror.settled - cost;
    if (results.some(p => p.cash !== cashSettled)) throw Error('External cash differs at ' + h.month + ' ' + JSON.stringify([cashSettled, results]));
    months.push({
      month: h.month, stock: x.stock, opening: h.opening, team: h.team, capacity: h.limit, room: h.room,
      backlog: h.backlog, won: x.won, lost: x.lost, referrals: x.referrals, eligible: x.input.renew,
      cash, floor, reserve, cashSettled, stressSources: stress.stressSources, competing: stress.stressFirstMonth - reserve,
      free: Math.floor(stress.stressSources - stress.stressSlow - stress.stressFirstMonth - floor), capitalGap, capital: k.totalCapital, well: k.wellCapitalized,
      suspended: !h.authority || !h.operational, failed: String(s.status) === 'failed',
      dueTo: x.dueTo, dueFrom: x.dueFrom, drawn: x.drawn, unused: x.unused, pending: x.pending,
      charged: x.charged, written: x.written, recovered: x.recovered, settled: x.settled,
      expense: x.expense, paidExpense: x.paidExpense, provision: h.reserves?.provision,
      limits: [x.input.single, x.input.aggregate], shortfall: x.shortfall, results
    });
  }
  return { maximum, pricing, placement, utilization, incident, months, horizon };
}
export function fundedPath(upfront: number, months: { cash: number; pretax: number; reserve: number; free: number; capitalGap: number; suspended: boolean; }[]) {
  let bank = -upfront, income = -upfront, lastLoss = 0, peak = upfront, gap = 0, capital = 0;
  let exhausted: number | null = null, suspended: number | null = null;
  for (const [i, m] of months.entries()) {
    bank += m.cash;
    income += m.pretax;
    peak = Math.max(peak, m.reserve - bank);
    gap = Math.max(gap, -m.free);
    capital = Math.max(capital, m.capitalGap);
    if (m.free < 0) exhausted ??= i + 1;
    if (m.suspended) suspended ??= i + 1;
    if (income < 0 || bank < m.reserve) lastLoss = i + 1;
  }
  return {
    peak, gap, capital, exhausted, suspended, closingCash: bank, income,
    payback: gap || capital || suspended || lastLoss === months.length ? null : lastLoss + 1
  };
}
// A replacement curve is only a comparison. Link to an independently
// funded live experiment with the same price, staffing ceiling and tender.
// Incompatible assumptions cannot borrow the live path's cash or approval.
function evaluate(path: ReturnType<typeof replay>, method: number, upfront: number) {
  let max = 0, stop: string | null = null, first: number | null = null;
  const months = path.months.map(m => {
    const actual = required(m.results[method]);
    const reason = m.failed ? 'bank failure' : m.suspended ? 'service suspended' : !m.well ? 'capital classification' :
      m.capitalGap ? 'capital targets' : m.shortfall ? 'missed settlement' : m.free < 0 ? 'liquidity stress' : null;
    if (!stop && reason) { stop = reason; first = m.month; }
    if (!stop) max = Math.max(max, m.stock);
    // Operating cash excludes noncash allocations. Fully allocated earnings
    // independently charge both allocations, including startup losses.
    return {
      cash: m.cashSettled, pretax: actual.pretax, reserve: m.reserve, free: m.free,
      capitalGap: m.capitalGap, suspended: m.suspended || m.failed || !m.well
    };
  });
  const funded = fundedPath(upfront, months);
  const at = (n: number | null) => n === null ? null : path.months[n - 1]?.month;
  return {
    ...funded, exhausted: at(funded.exhausted), suspended: at(funded.suspended),
    first, stop, max, observed: Math.max(...path.months.map(x => x.stock)),
    cashExhausted: path.months.find(m => m.cash < 0)?.month ?? null,
    payback: stop || months.length !== path.horizon ? null : funded.payback
  };
}
export function attainable() {
  const control = example();
  const paths = [1, 2].flatMap(n => (['discount', 'standard', 'premium'] as const).flatMap(p =>
    [0, 5000000].flatMap(placement => [0.5, 0.75, 0.9].map(f => replay(n, p, f, false, placement)))));
  const override = replay(2, 'standard', 1), incident = replay(2, 'standard', 0.9, true);
  const rows = [];
  for (const { model, input, method, curves } of control.grid.rows) for (const curve of curves) {
    const stress = curve.cost > 1;
    const values = required(bracket(model, input, curve.price, stress, true).profit);
    const physical = curve.capacity, policy = Math.floor(physical * 0.9);
    const mismatch = input.fee !== 1 ? 'fee schedule' : input.ftp !== control.grid.rows[0]?.input.ftp ? 'Treasury curve' :
      input.deposit !== c.correspondent.deposit ? 'deposit denomination' : input.usage !== c.correspondent.usage ? 'utilization assumption' :
        stress ? 'stress sensitivity' : null;
    const cases = curve.cases.map((r, i) => {
      const index = paths.findIndex(p => p.maximum * 40 === physical && p.pricing === curve.price &&
        p.placement === input.placement && p.utilization === [0.5, 0.75, 0.9][i]);
      const funded = evaluate(required(paths[index]), method, model.upfront);
      const reason = mismatch ?? (r.volume > policy ? 'policy capacity' : funded.stop ?? (r.volume > funded.max ? 'attained volume' :
        !funded.payback ? 'unrecovered cost' : null));
      return { path: index, target: r.volume, conditional: r.payback, ...funded, reason, attainable: reason ? null : funded.payback };
    });
    const max = Math.max(...cases.map(x => x.max));
    const reason = mismatch ?? (curve.first === null ? 'allocated costs' : curve.first > policy ? 'policy capacity' : curve.first > max ? 'attained volume' : null);
    const contribution = values.map(v => v - Number(values[0]));
    const positive = contribution.findIndex(v => v > 0);
    rows.push({
      method, price: curve.price, stress, input, physical, policy, maximum: mismatch ? 0 : max,
      variableBreakEven: positive === -1 ? null : positive, variableAtCurrent: contribution[model.current],
      crossingEvidence: curve.crossings.map(x => ({
        ...x, distance: x.volume - model.current,
        reversal: x.after < 0, verified: values[x.volume] === x.after && values[x.volume - 1] === x.before
      })),
      crossings: curve.crossings, distance: curve.distance, contribution: curve.contribution, reason, cases
    });
  }
  const positiveControl = fundedPath(100000, [60000, 60000, -40000, 60000].map(cash =>
    ({ cash, pretax: cash, reserve: 10000, free: 100000, capitalGap: 0, suspended: false })));
  return {
    conditional: { curves: control.grid.count, crossings: control.grid.crossings, sustained: control.grid.sustained },
    overTarget: rows.filter(x => x.crossings.some(y => y.volume > x.policy)).length,
    eligible: rows.filter(x => !x.reason).length, sustained: rows.flatMap(x => x.cases).filter(x => x.attainable).length,
    paths, incident, override, rows, positiveControl
  };
}
