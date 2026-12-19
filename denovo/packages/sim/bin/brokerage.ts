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
  play(s, 14);
  const view = engine.businesses(s).cases[0];
  const profit = engine
    .profitability(s, { span: 'month', method: 'revenue' })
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
    lines,
    curves: view?.economics?.curves,
    completed: d?.completed,
    final: d?.history.at(-1)?.custody,
  };
}
