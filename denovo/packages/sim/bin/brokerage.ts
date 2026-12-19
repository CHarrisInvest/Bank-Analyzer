import { consensusPath, type GameState } from '../src/index';
import { riskWeightedItems } from '../src/bank/capital';
import { brokerMonth } from '../src/businesses/brokerage';
import { brokerageStudy } from '../src/businesses/brokerage-economics';
import type { BrokerageContract } from '@denovo/config';
import { network, partner, openWealth } from './wealth';
import { engine, play, sign } from './treasury';
const election = { after: 0, approved: true, adoption: 0.25 } as const;
export const example: BrokerageContract = {
  supervised: true,
  policy: { rate: 0.02, free: false, ltv: 0.6 },
  sweep: {
    ...election,
    adoption: 1,
    records: true,
    agencyTitle: true,
    beneficialOwners: true,
    existing: 24000000,
  },
  options: { ...election, suitable: true, principal: true },
  margin: { ...election, after: 3, regT: true },
  credit: { ...election, perfected: true, dailyMarks: true, nonPurpose: true },
  crypto: { ...election, outsideCustody: true, aml: true },
  robo: { ...election, registered: true },
  research: election,
  annuity: { ...election, licensed: true, suitable: true, arrangement: 'upfront' },
};
export function openBroker(brokerage = example, existing?: Parameters<typeof openWealth>[1]) {
  if (!network.network) throw Error('Missing partner');
  return openWealth('networking', existing, partner, {
    ...network,
    network: { ...network.network, brokerage },
  });
}
export function brokerageExample() {
  const s = openBroker();
  play(s, 13);
  // The example's provider confirms the same-category file for the
  // comparison month. No balance is inferred from county averages.
  const desk = s.entityBooks?.services?.desks[0];
  if (!desk) throw Error('Missing brokerage desk');
  sign(s, {
    service: {
      month: s.meta.monthIndex,
      lines: [{ id: desk.id, policy: desk.policy, linkedDeposits: 24000000 }],
    },
  });
  play(s);
  const view = engine.businesses(s).cases[0];
  const profit = engine
    .profitability(s, { span: 'month', method: 'revenue' })
    .health.find((x) => x.name === 'networking');
  const rwa = engine
    .profitability(s, { span: 'month', method: 'rwa' })
    .health.find((x) => x.name === 'networking');
  const lines = engine
    .statements(s, { span: 'month' })
    .schedules?.lines.filter((r) => r.line.includes('5.d'));
  const d = s.entityBooks?.services?.desks[0];
  const close = d?.history.at(-1);
  sign(s, { business: { action: 'runoff', id: 1, month: s.meta.monthIndex } });
  play(s, 90);
  return {
    study: brokerageStudy(engine.catalog.config),
    close,
    profit,
    rwa,
    lines,
    curves: view?.economics?.curves,
    completed: d?.completed,
    final: d?.history.at(-1)?.custody,
  };
}

// Copy the forecast series before shocking it. One full turn carries the
// loan from clearing through repayment, arrears, allowance and capital.
export function shockBroker(s: GameState, equity: number) {
  if (!s.macro) throw Error('Missing macro path');
  const path = consensusPath(s.macro.outlook);
  const values = path.values.slice();
  const layout = engine.catalog.macro.layout;
  values[(s.meta.monthIndex - path.start) * layout.count + layout.at.equityReturn] = equity;
  engine.playAlong(s, { ...path, values }, 1);
  const h = s.entityBooks?.services?.desks.find((d) => d.brokerage)?.history.at(-1);
  const line = s.bank.loans.grid.securedLine;
  const x = h?.custody,
    b = h?.wealth?.broker;
  if (!x || !b || !line) throw Error('Missing custody');
  return {
    month: h.month,
    opening: h.wealth?.inputs.broker?.debt,
    ...x,
    calls: b.bankCalls,
    sale: b.sale,
    shortfall: b.shortfall,
    pledge: b.bankPledge,
    dealerLoss: b.dealerLoss,
    stages: line.deficiencies.map((a) => ({ ...a })),
    qualified: line.qualified,
    risk: riskWeightedItems(engine.catalog, s.bank, 0, 0).filter((a) => a.id.includes('securities_based')),
  };
}

export function brokerageCorrections() {
  const source = openBroker();
  play(source, 14);
  const saved = engine.save(source);
  const shock = engine.load(saved);
  const crash = [-0.8, 0, 0, 0].map((r) => shockBroker(shock, r));
  const coverage = [24000000, 25000000, 0, undefined].map((linkedDeposits) => {
    const s = engine.load(saved);
    const d = s.entityBooks?.services?.desks[0];
    if (!d) throw Error('Missing provider');
    if (linkedDeposits !== undefined)
      sign(s, {
        service: { month: s.meta.monthIndex, lines: [{ id: d.id, policy: d.policy, linkedDeposits }] },
      });
    play(s);
    const w = s.entityBooks?.services?.desks[0]?.history.at(-1)?.wealth;
    return {
      existing: w?.inputs.broker?.existing,
      linked: w?.linked,
      sweep: w?.broker?.sweep,
      insured: w?.broker?.insured,
      uninsured: w?.broker?.uninsured,
    };
  });
  const study = brokerageStudy(engine.catalog.config);
  const h = source.entityBooks?.services?.desks[0]?.history.at(-1);
  const x = h?.wealth?.inputs.broker;
  if (!h || !x || !network.network) throw Error('Missing invoice');
  const agreement = {
    ...network,
    network: {
      ...network.network,
      brokerage: {
        supervised: true as const,
        policy: example.policy,
        ...(example.robo ? { robo: example.robo } : {}),
      },
    },
  };
  const q = brokerMonth(engine.catalog.config, agreement, h, 11, x, 0, 0, 1, 0, 0, 1);
  const award = q.mark({
    opening: 0,
    invested: 0,
    additions: 25000000,
    accounts: 1,
    admitted: 1,
    billable: 0.5,
    price: 1,
    loss: 0,
  });
  const steady = q.mark({
    before: award,
    opening: award.ending,
    invested: award.ending,
    additions: 0,
    accounts: 1,
    billable: 1,
    price: 1,
    loss: 0,
  });
  const fullRobo = study.paths.find(
    (p) =>
      p.ticket === 1 &&
      p.trades === 2 &&
      p.share === 0.35 &&
      !p.cash &&
      !p.use &&
      p.adoption === 1 &&
      !p.seats &&
      p.stress === 1,
  );
  return {
    crash,
    coverage,
    invoices: [award, steady].map((a) => ({ managed: a.robo, basis: a.adviceBase, fee: a.advice })),
    fullRobo,
    crossings: study.crossings,
    unattainable: study.unattainable,
    recovered: study.recovered,
  };
}
