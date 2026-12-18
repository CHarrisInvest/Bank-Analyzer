import { bankConfig } from '@denovo/config';
import { createEngine, marketRatesFromMacro, money } from '../src/index';
export function entityExample() {
  const engine = createEngine(bankConfig, { checkInvariants: true });
  const rates = marketRatesFromMacro({
    fedFundsEffective: 0.0363,
    interestOnReserves: 0.0365,
    sofr: 0.0363,
    primeRate: 0.0675,
    mortgage30y: 0.0649,
    treasury3m: 0.0381,
    treasury6m: 0.0387,
    treasury1y: 0.0391,
    treasury2y: 0.0411,
    treasury5y: 0.0421,
    treasury10y: 0.0447,
    treasury30y: 0.0495,
  });
  const $ = money.fromDollars;
  let s = engine.newGame({
    seed: 'APPLICATIONS-1',
    bankName: 'Example',
    homeState: 'CA',
    countyDeposits: 2_000_000_000,
    commonStock: $(3_000_000),
    surplus: $(27_000_000),
    preOpeningCosts: $(1_500_000),
    rates,
  });
  const play = () => engine.advance(s, { target: { months: 1 }, stopOn: [] });
  play();
  const terms = {
    line: 'leasing',
    route: { mode: 'build' as const, producers: 2, platformCents: $(10_000), rampMonths: 6 },
  };
  const rows = [];
  for (let month = 1; month <= 14; month++) {
    const id = 1;
    const business =
      month === 1
        ? { id, month, action: 'launch' as const, terms }
        : month === 10
          ? { id, month, action: 'renew' as const }
          : month === 14
            ? { id, month, action: 'runoff' as const }
            : null;
    const action = month === 11 ? 'capitalize' : month === 12 ? 'commit' : month === 13 ? 'advance' : null;
    const amount = $(month === 11 ? 100_000 : month === 12 ? 10_000 : 20_000);
    if (
      (business && !engine.submitDecisions(s, { business }).ok) ||
      (action && !engine.submitDecisions(s, { entityOrders: [{ id, month, amount, action }] }).ok)
    )
      throw Error('Rejected month ' + month);
    s = engine.load(engine.save(s));
    play();
    if (month < 10) continue;
    const v = engine.businesses(s);
    const company = engine.statements(s);
    const bank = engine.statements(s, { scope: 'bank' });
    const x = s.entityBooks?.children[0];
    if (month >= 11 && !x) throw Error(JSON.stringify(v.digest));
    rows.push({
      month,
      entity: v.cases[0]?.entity,
      digest: v.digest,
      bankCash: bank.cashFlow.closing,
      companyCash: company.cashFlow.closing,
      companyIncome: company.income.totals.netIncome,
      returns: company.returns.map((r) => [r.entity, r.federal.base, r.state.base, r.current, r.deferred]),
    });
  }
  return rows;
}
