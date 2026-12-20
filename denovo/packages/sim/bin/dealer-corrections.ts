import { engine, play, sign } from './treasury';
import { openDealer } from './dealer';
import { example, openBroker } from './brokerage';
import { dealerStudy } from '../src/businesses/dealer-economics';
import { dealerStanding } from '../src/businesses/dealer';
import { consensusPath, type GameState } from '../src/index';

const c = engine.catalog;
function last(s: GameState, i = 0) {
  const h = s.entityBooks?.services?.desks[i]?.history.at(-1);
  if (!h?.wealth) throw Error('No brokerage close');
  return h;
}
function shock(s: GameState, r: number) {
  if (!s.macro) throw Error('Missing market');
  const p = consensusPath(s.macro.outlook),
    values = p.values.slice(),
    l = c.macro.layout;
  values[(s.meta.monthIndex - p.start) * l.count + l.at.equityReturn] = r;
  engine.playAlong(s, { ...p, values }, 1);
}

export function positiveDealer(shared: readonly [number, number]) {
  // Separate invented placement and mix. Leave the registered 2,016
  // comparisons and both frozen judgment bands intact.
  const q = c.config,
    d = q.dealer;
  const study = {
    ...d.study,
    units: [2400],
    capital: [15000000000],
    turns: [8],
    managed: [0],
    margin: [0.5],
    rates: [0.02],
    stress: [1],
  };
  return dealerStudy({ ...q, dealer: { ...d, study } }, shared).paths.filter((p) => p.owned);
}

function compare() {
  const s = openDealer();
  if (!example.sweep) throw Error('Missing sweep');
  openBroker({ supervised: true, policy: example.policy, sweep: example.sweep }, s);
  play(s, 7);
  function request(g: GameState, accepted: boolean, portable: number, existing: number | null) {
    sign(g, {
      service: {
        month: g.meta.monthIndex,
        lines: [
          {
            id: 1,
            policy: { ...last(g).policy, mode: 'manual', growth: 100 },
            linkedDeposits: 0,
            delivery: {
              source: 2,
              provider: 'outside',
              authorized: true,
              release: true,
              consent: 0.5,
              portable,
              disputed: 0.25,
              accepted,
            },
          },
          { id: 2, policy: last(g, 1).policy, linkedDeposits: existing },
        ],
      },
    });
  }
  request(s, false, 0.8, null);
  play(s);
  request(s, true, 0.8, null);
  play(s);
  const saved = engine.save(s);
  function result(portable: number, r: number, existing: number | null) {
    const g = engine.load(saved);
    request(g, true, portable, existing);
    shock(g, r);
    const a = last(g),
      b = last(g, 1);
    if (!a.wealth || !b.wealth || !a.dealer || !b.custody) throw Error('Missing books');
    const rows = a.wealth.rows.filter((x) => x.inheritedLinks !== undefined);
    const received = rows.reduce((n, x) => n + x.additions, 0);
    const released = b.wealth.rows.reduce((n, x) => n + x.transfer, 0);
    if (received !== released || !!received !== !!portable) throw Error('Unmatched delivery');
    const placed = g.bank.deposits.balance[c.deposits.findIndex((p) => p.id === 'sweep_brokerage')];
    if (placed !== a.dealer.sweep + b.custody.sweep) throw Error('Duplicate placement');
    return {
      received,
      released,
      total: a.wealth.total + b.wealth.total,
      placed,
      sweep: rows.reduce((n, x) => n + (x.lot?.sweep ?? 0), 0),
      insured: rows.reduce((n, x) => n + (x.lot?.insured ?? 0), 0),
      mark: rows.reduce((n, x) => n + x.stock, 0),
    };
  }
  const markets = [0, -0.3, 0.3].map((r) => {
    const control = result(0, r, null),
      delivery = result(0.8, r, null);
    return { r, control, delivery, gap: delivery.total - control.total };
  });
  return {
    markets,
    files: [null, 24000000, 0].map((existing) => ({ existing, ...result(0.8, -0.3, existing) })),
  };
}

export function dealerCorrections() {
  const s = openDealer();
  play(s, 14);
  const start = engine.save(s);
  const shared = (method: 'revenue' | 'rwa') => {
    const row = engine
      .profitability(s, { span: 'month', method })
      .health.find((p) => p.name === 'brokerDealer');
    if (!row) throw Error('Missing allocation');
    return row.allocated + row.overhead;
  };
  const positive = positiveDealer([shared('revenue'), shared('rwa')]);
  const shocks = [-1, -0.95, 0].map((r) => {
    const g = engine.load(start);
    const opening = last(g).dealer?.margin;
    sign(g, { business: { action: 'runoff', month: g.meta.monthIndex, id: 1 } });
    shock(g, r);
    const h = last(g),
      x = h.dealer;
    if (!x || x.paid !== x.liquidated || x.paid + x.charged !== opening)
      throw Error('Unverified margin settlement');
    return {
      r,
      opening,
      paid: x.paid,
      charged: x.charged,
      exits: h.wealth?.rows.reduce((n, v) => n + (v.lot?.exitSale ?? 0), 0),
    };
  });
  const history = [];
  for (let m = 0; m <= 14; m++) {
    if (m) play(s);
    const h = last(s);
    history.push({
      month: h.month,
      status: s.businesses.cases[0]?.status,
      unpaid: h.unpaid,
      capital: dealerStanding(c, s, 1),
      margin: h.dealer?.margin,
      billed: h.wealth?.billed,
    });
  }
  return { positive, shocks, history, conversion: compare() };
}
