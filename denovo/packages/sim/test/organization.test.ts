import { applicationsConfigSchema, bankConfig, groupConfig, groupConfigSchema, CAMELS_COMPONENTS, CRA_RATINGS, ENFORCEMENT_ACTIONS } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createEngine, credit, debit, impactBetween, marketRatesFromMacro, money, post, type GameState, type NewGameSetup } from '../src/index';
import { fhcEligibility, standalone } from '../src/corporate/organization';
import { leafOf } from '../src/accounting/coa';
import { priceLevel } from '../src/game/compliance';

const $ = money.fromDollars;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const setup: NewGameSetup = { seed: 'APPLICATIONS-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates };
const engine = createEngine(bankConfig, { checkInvariants: true });
const { catalog } = engine;
const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
const file = (s: GameState, kind: 'bhc' | 'fhc') => engine.submitDecisions(s, { filings: { [kind]: true } }).ok;
const reload = (s: GameState) => {
  const copy = engine.load(engine.save(s));
  expect(engine.hash(copy)).toBe(engine.hash(s));
  return copy;
};
function required<T>(value: T | undefined | null): T {
  if (value === undefined || value === null) throw Error('Missing fixture value');
  return value;
}
function formed() {
  const s = engine.newGame(setup);
  expect(file(s, 'bhc')).toBe(true);
  play(s, 4);
  expect(engine.organization(s).structure).toBe('bhc');
  return s;
}
function rated(s: GameState) {
  s.supervision.ratings.fill(2);
  s.cra.ratings[0] = CRA_RATINGS.indexOf('satisfactory') + 1;
}
const management = CAMELS_COMPONENTS.indexOf('management');

describe('private common and Fed review', () => {
  it('opens with one bank and keeps it independent without a player instruction', () => {
    const s = engine.newGame(setup);
    const view = engine.organization(s);
    expect(view).toMatchObject({ issuer: 1, structure: 'standalone', listing: 'private', books: null, entities: [
      { id: 1, shares: 3_000_000, owners: [{ holder: 'organizers', shares: 750000 }, { holder: 'local', shares: 2100000 }, { holder: 'community', shares: 150000 }] },
    ] });
    view.entities.splice(0);
    expect(file(s, 'fhc')).toBe(false);
    play(s, 12);
    expect(s.organization.parent).toBeNull();
    expect(s.organization.entities).toHaveLength(1);
    expect(s.organization.cases).toEqual([]);
  });

  it('ties arbitrary whole common shares at par, including rounding residues', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 1e9 }), n => {
      const holders = standalone(catalog, $(n)).entities[0]?.owners ?? [];
      expect(holders.reduce((sum,o) => sum + o.shares, 0)).toBe(n);
      expect(holders.every(o => o.shares >= 0 && Number.isInteger(o.shares))).toBe(true);
    }));
  });

  it('rejects a shortened statutory notice and negative fees', () => {
    const rules = bankConfig.applications;
    for (const patch of [{ noticeDays: 30 }, { formationCost: -1 }])
      expect(applicationsConfigSchema.safeParse({ ...rules, organization: { ...rules.organization, ...patch } }).success).toBe(false);
  });

  it('uses the existing PCA and order gates, management odds and informal delay', () => {
    const s = engine.newGame(setup);
    play(s);
    const odds = engine.organization(s).bhc.odds;
    s.supervision.ratings[management] = 3;
    expect(engine.organization(s).bhc.odds).toBeLessThan(odds);
    s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('informal');
    expect(engine.organization(s).bhc.months).toBe(3);
    for (const action of ['formal','consent'] as const) {
      s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf(action);
      expect(file(s, 'bhc')).toBe(false);
    }
    s.enforcement.action = 0;
    Object.assign(required(s.bank.capital), { category: 'undercapitalized', wellCapitalized: false });
    expect(file(s, 'bhc')).toBe(false);
  });

  it('retains denial, expenses once and waits to refile', () => {
    const s = engine.newGame(setup);
    expect(file(s,'bhc')).toBe(true);
    play(s,2);
    s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('formal');
    play(s);
    const denied = reload(s);
    expect(denied.organization.cases[0]).toMatchObject({ status: 'denied', odds: 0, closingCents: 0 });
    denied.enforcement.action = 0;
    expect(file(denied,'bhc')).toBe(false);
    play(denied,bankConfig.applications.reapplyMonths - 1);
    expect(file(denied,'bhc')).toBe(true);
    expect(denied.bank.ledger.journal.filter(e => e.source.startsWith('bhc.'))).toHaveLength(1);
  });

  it('rechecks a binding restriction after approval, with no second fee or exchange', () => {
    const s = engine.newGame(setup);
    file(s,'bhc');
    play(s,3);
    s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('consent');
    play(s);
    expect(reload(s).organization.cases[0]?.status).toBe('lapsed');
    expect(s.organization.parent).toBeNull();
  });
});

describe('exchange and continuation', () => {
  it('replays queued, pending, approved and effective states, carrying investment and each equity component once', () => {
    let s = engine.newGame(setup);
    const owners = structuredClone(s.organization.entities[0]?.owners);
    const identity = structuredClone(s.setup);
    expect(file(s,'bhc')).toBe(true);
    expect(file(s,'bhc')).toBe(true); // replacing a draft is idempotent
    for (const status of ['pending','pending','approved','effective','effective']) {
      const copy = reload(s);
      play(copy);
      play(s);
      expect(engine.hash(copy)).toBe(engine.hash(s));
      s = copy;
      expect(s.organization.cases).toHaveLength(1);
      expect(s.organization.cases[0]?.status).toBe(status);
      if (status !== 'effective') expect(s.organization.parent).toBeNull();
      expect(file(s,'bhc')).toBe(false);
    }
    const view = engine.organization(s);
    expect(s.setup).toEqual(identity);
    expect(view.entities[0]?.owners).toEqual([{ holder: 2, shares: 3_000_000 }]);
    expect(view.entities[1]?.owners).toEqual(owners);
    expect(view.issuer).toBe(2);
    const p = required(s.organization.parent).ledger;
    expect(p.balances.buffer).not.toBe(s.bank.ledger.balances.buffer);
    expect(p.journal.filter(e => e.source === 'parent.exchange')).toHaveLength(1);
    const fees = s.bank.ledger.journal.filter(e => e.source.startsWith('bhc.'));
    expect(fees.map(e => [e.period, e.lines[0]?.amount])).toEqual([[0,$(25000)],[3,$(50000 * priceLevel(catalog,3))]]);
    const books = required(view.books);
    expect(books.consolidated.equity).toBe(books.bank.equity - books.parent.liabilities);
    expect(books.parent.liabilities).toBeGreaterThan(books.parent.noninterestExpense);
    expect(books.consolidated.netIncome).toBe(books.bank.netIncome - books.parent.noninterestExpense);
    expect(view.books?.parent.cash).toBe(0);
    expect(view.books?.investment).toBe(view.books?.bank.equity);
    expect(p.periods[0]?.period).toBe(2);
    for (const a of catalog.chart.leaves.filter(a => a.class === 'equity'))
      expect(p.periods[0]?.closing[a.leaf]).toBe(s.bank.ledger.periods[3]?.closing[a.leaf]);
  });

  it('preserves the entire operating bank and capital when isolating the exchange from both fees', () => {
    const free = structuredClone(bankConfig);
    free.applications.organization.formationCost = 0;
    free.applications.kinds.bhc.cost = 0;
    const paired = createEngine(free, { checkInvariants: true });
    const a = paired.newGame(setup);
    const b = paired.newGame(setup);
    for (let month = 0; month < 12; month++) {
      if (month === 4) expect(paired.submitDecisions(a,{ filings: { bhc: true } }).ok).toBe(true);
      paired.advanceMonth(a);
      paired.advanceMonth(b);
      expect(a.bank.capital).toEqual(b.bank.capital);
    }
    expect(paired.organization(a).structure).toBe('bhc');
    expect(a.summaries).toEqual(b.summaries);
    expect(a.bank.tax).toEqual(b.bank.tax);
    expect(a.bank.ledger).toEqual(b.bank.ledger);
    const books = required(paired.organization(a).books);
    expect(books.consolidated.assets).toBe(books.bank.assets);
    expect(books.consolidated.liabilities).toBe(books.bank.liabilities + books.parent.liabilities);
    expect(books.consolidated.equity).toBe(books.bank.equity - books.parent.liabilities);
  });

  it('projects the decision and both fees from a detached packet, including an already formed parent', () => {
    const s = engine.newGame(setup);
    const h = engine.hash(s);
    const proposed = engine.loadForecast(engine.forecastPacket(s));
    expect(file(proposed,'bhc')).toBe(true);
    const before = engine.forecast(s,{ months: 6 });
    const after = engine.forecast(proposed,{ months: 6 });
    expect(after.organization.map(m => m.status)).toEqual(['pending','pending','approved','effective','effective','effective']);
    expect(impactBetween(before,after,3).organization.changed?.structure).toBe('standalone');
    expect(impactBetween(before,after).organization.changed?.structure).toBe('bhc');
    expect(impactBetween(before,after).netIncome).toBeLessThan(-70000);
    const books = required(after.organization.at(-1)?.books);
    expect(books.parent.liabilities).toBeGreaterThan($(11000));
    expect(after.reports.at(-1)?.netIncome).toBe(books.bank.netIncome - books.parent.noninterestExpense);
    expect(engine.hash(s)).toBe(h);
    const group = formed();
    play(group,38);
    const copy = engine.loadForecast(engine.forecastPacket(group));
    expect(copy.organization.parent?.ledger.periods).toHaveLength(1);
    expect(engine.forecast(copy,{ months: 3 })).toEqual(engine.forecast(group,{ months: 3 }));
    expect(reload(group).organization.parent?.ledger.periods).toHaveLength(40);
  });

  it('keeps payments on the bank return, routes settlement through the parent once and continues after journal trimming', () => {
    const s = formed();
    play(s, 56);
    const p = required(s.organization.parent);
    const bank = s.bank.ledger.journal.filter(e => e.source === 'tax.paid' || e.source === 'tax.refund');
    const receipts = p.ledger.journal.filter(e => e.source.startsWith('agent.from.'));
    const payments = p.ledger.journal.filter(e => e.source.startsWith('agent.to.'));
    const amounts = (entries: typeof bank) => entries.map(e => [e.period, e.lines.find(l => l.amount > 0)?.amount]);
    expect(bank.length).toBeGreaterThan(0);
    expect(amounts(receipts)).toEqual(amounts(bank));
    expect(amounts(payments)).toEqual(amounts(bank));
    expect(p.ledger.journalOffset).toBeGreaterThan(0);
    const copy = reload(s);
    play(s, 3);
    play(copy, 3);
    expect(engine.hash(copy)).toBe(engine.hash(s));
  });

  it('rejects altered shares, missing filings, repeated events, phantom cash and moved opening balances', () => {
    const s = formed();
    for (const edit of [
      (g: GameState) => required(g.organization.entities[0]).shares++,
      (g: GameState) => g.organization.cases.pop(),
      (g: GameState) => g.organization.cases.push(required(g.organization.cases[0])),
      (g: GameState) => required(g.organization.parent).ledger.balances[leafOf(catalog.chart,catalog.roles.cash)] = 1,
      (g: GameState) => required(required(g.organization.parent).ledger.periods[0]).closing[catalog.chart.aoci] = 1,
    ]) {
      const broken = structuredClone(s);
      edit(broken);
      expect(() => engine.load(engine.save(broken))).toThrow();
    }
  });

  it('cannot rescue an insolvent bank on the exchange date or reopen its failed save', () => {
    const s = engine.newGame(setup);
    file(s,'bhc');
    play(s,3);
    post(catalog.chart,s.bank.ledger,{ period: 3, phase: 'opex',source: 'test.loss',
      lines: [debit('8390',$(40e6)),credit(catalog.roles.cash,$(40e6))] });
    play(s);
    expect(s.failure).toEqual({month:3,reason:'capital'});
    expect(engine.organization(s).books?.parent.cash).toBe(0);
    expect(() => engine.advanceMonth(reload(s))).toThrow(/game is over/);
  });
});

describe('financial holding company notice and remediation', () => {
  it('requires satisfactory or better at every insured bank and never treats unrated as well managed', () => {
    const good = { id: 1, wellCapitalized: true, composite: 1, management: 2, cra: 'outstanding', restricted: false } as const;
    expect(fhcEligibility([]).eligible).toBe(false);
    expect(fhcEligibility([good]).eligible).toBe(true);
    for (const bad of [{management:0},{management:3},{composite:3},{cra:null},{cra:'needsToImprove' as const},{wellCapitalized:false},{restricted:true}])
      expect(fhcEligibility([good,{ ...good, id:2,...bad }]).eligible).toBe(false);
  });

  it('keeps restrictions in force after the cure deadline and escalates only once', () => {
    const s = formed();
    rated(s);
    file(s, 'fhc');
    play(s, 2);
    expect(s.organization.cases.at(-1)?.day).toBe(2); // November
    s.supervision.nextExam = 99;
    s.supervision.reportDue = -1;
    s.supervision.ratings[management] = 4;
    play(s);
    const copy = reload(s);
    play(copy, bankConfig.applications.organization.cureMonths);
    expect(engine.organization(copy)).toMatchObject({ reviewDue: true, newFinancialActivities: false, structure: 'restrictedFhc' });
    expect(copy.alerts.some(a => a.kind === 'organization' && a.policy?.includes('expired'))).toBe(true);
    play(copy);
    expect(copy.alerts.some(a => a.kind === 'organization')).toBe(false);
    expect(engine.organization(copy).reviewDue).toBe(true);
  });

  it('counts 31 elapsed days from February 1, rechecks at effectiveness and restricts until cured', () => {
    const s = formed();
    expect(file(s,'fhc')).toBe(false);
    play(s,3);
    rated(s);
    expect(file(s,'fhc')).toBe(true);
    play(s);
    const pending = reload(s);
    expect(pending.organization.cases.at(-1)).toMatchObject({ filed:7, effective:8, day:4, status:'pending' });
    expect(engine.forecast(pending,{months:1}).organization[0]?.structure).toBe('fhc');
    pending.supervision.ratings[management] = 3;
    play(pending);
    expect(reload(pending).organization.cases.at(-1)?.status).toBe('denied');
    play(s);
    expect(engine.organization(reload(s)).newFinancialActivities).toBe(true);
    expect(file(s,'fhc')).toBe(false);
    s.cra.ratings[0] = CRA_RATINGS.indexOf('needsToImprove') + 1;
    play(s);
    expect(engine.organization(s)).toMatchObject({ structure:'restrictedFhc', newFinancialActivities:false, cureDue:null });
    s.supervision.ratings[management] = 3;
    play(s);
    expect(engine.organization(s).cureDue).toBe(10 + bankConfig.applications.organization.cureMonths);
    rated(s);
    play(s);
    expect(engine.organization(reload(s))).toMatchObject({ structure:'fhc', restrictedSince:null, cureDue:null });
  });
});

describe('group close and historical filings', () => {
  it('rejects negative retainers and invalid invoice terms', () => {
    for (const patch of [{ compliance: -1 }, { termsMonths: 0 }, { termsMonths: 1.5 }])
      expect(groupConfigSchema.safeParse({ ...groupConfig, operations: { ...groupConfig.operations, ...patch } }).success).toBe(false);
  });

  it('recognizes expenses and delinquency without lending or spending agency funds', () => {
    const s = formed();
    const first = engine.statements(s, { scope: 'parent' });
    expect(first.income.totals.noninterestExpense).toBeGreaterThan($(4000));
    expect(first.balance.totalLiabilities).toBe(first.income.totals.noninterestExpense);
    expect(first.cashFlow).toMatchObject({ opening: 0, closing: 0, operating: 0, investing: 0, financing: 0 });
    expect(first.returns[0]?.state.base).toBe(-first.income.totals.noninterestExpense);
    expect(first.returns[0]?.allowance).toBe(first.returns[0]?.lossAsset);
    play(s);
    expect(s.alerts.some(a => a.severity === 'red' && a.policy?.includes('overdue'))).toBe(true);
    const second = engine.statements(s, { scope: 'parent' });
    expect(second.income.totals.noninterestExpense).toBeLessThan(first.income.totals.noninterestExpense);
    expect(second.income.totals.noninterestExpense).toBeGreaterThan($(3500));
    expect(second.cashFlow.closing).toBe(0);
    expect(engine.organization(s).books?.debt).toBe(0);
  });

  it('retains the bank predecessor, distinguishes partial periods and never invents a parent', () => {
    const s = formed();
    play(s, 3);
    expect(() => engine.statements(s,{ scope: 'parent', to: 2 })).toThrow(/formation/);
    expect(() => engine.statements(s,{ scope: 'consolidated', to: 2 })).toThrow(/formation/);
    const bank = engine.statements(s,{ scope: 'bank', to: 2 });
    expect(engine.statements(s,{ to: 2 }).income).toEqual(bank.income);
    const year = engine.statements(s,{ span: 'year', to: 5 });
    const hc = engine.statements(s,{ scope: 'consolidated', span: 'ytd', to: 5 });
    const owner = engine.statements(s,{ scope: 'parent', span: 'year', to: 5 });
    expect(year).toMatchObject({ from: 0, months: 6, partial: true });
    expect(hc).toMatchObject({ from: 3, months: 3, partial: true });
    expect(year.income.totals.netIncome).toBe(hc.income.totals.netIncome +
      engine.statements(s,{ span: 'quarter', to: 2 }).income.totals.netIncome);
    expect(hc.equity).toEqual(owner.equity);
    expect(hc.income.totals.netIncome).toBe(owner.income.totals.netIncome);
    expect(hc.comprehensiveIncome).toBe(owner.comprehensiveIncome);
    expect(hc.schedules?.lines).toEqual(year.filed?.lines);
    expect(engine.statements(s,{ span: 'ytd' }).months).toBe(1);
    expect(engine.statements(s,{ scope: 'parent', span: 'quarter' }).partial).toBe(true);
    const december = required(s.closes[5]?.parent?.tax);
    expect(december.federal.ytd).toBe(-owner.income.totals.noninterestExpense);
    expect(s.closes[6]?.parent?.tax.federal.opening).toBe(december.federal.loss);
  });

  it('ties all five statements, filings and entity returns after detail expires', () => {
    const s = formed();
    play(s, 14);
    const prior = engine.statements(s, { span: 'year', to: 17 });
    const bankQuarter = engine.statements(s,{ scope: 'bank', span: 'quarter', to: 17 });
    const filed = required(prior.filed);
    expect(filed.from).toBe(6);
    expect(filed.averageMonths).toBe(3);
    expect(filed.averages).toEqual(engine.statements(s,{ span: 'quarter', to: 17 }).schedules?.averages);
    expect(filed.equity).toEqual(prior.equity);
    expect(filed.assessmentBase).toBeCloseTo(bankQuarter.measures.averageAssets - bankQuarter.measures.averageEquity, 4);
    const priorOwner = required(engine.statements(s,{ scope: 'parent', span: 'year', to: 17 }).parent);
    const copyAtClose = required(s.summaries.at(-1));
    play(s, 42);
    const copy = reload(s);
    expect(engine.statements(copy,{ span: 'year', to: 17 })).toEqual(prior);
    expect(copy.bank.ledger.journal[0]?.period).toBeGreaterThan(17);
    const hash = engine.hash(s);
    for (const scope of ['bank','parent','consolidated','company'] as const) {
      for (const span of ['month','quarter','year','ytd'] as const) {
        const report = engine.statements(s,{ scope, span, to: 17 });
        const { cashFlow: c, balance, income, equity, measures } = report;
        expect(c.opening + c.operating + c.investing + c.financing).toBe(c.closing);
        expect(balance.totalAssets).toBe(balance.totalLiabilities + balance.totalEquity);
        expect(equity.rows.at(-1)?.total).toBe(balance.totalEquity);
        expect(measures.netIncome).toBe(income.totals.netIncome);
        const monthly = Array.from({length: report.months}, (_,i) => engine.statements(s,{ scope, to: report.from+i }));
        expect(monthly.reduce((v,m) => v+m.comprehensiveIncome,0)).toBe(report.comprehensiveIncome);
        expect(monthly.reduce((v,m) => v+m.balance.totalAssets,0) / report.months).toBe(measures.averageAssets);
        expect(monthly.reduce((v,m) => v+m.cashFlow.operating,0)).toBe(c.operating);
        if (scope === 'parent') {
          expect(report.parentFiled).toEqual(priorOwner);
          expect(report.parent?.separatePretax).toBe(-income.totals.noninterestExpense);
          expect(report.parent?.expensesPayable).toBe(balance.totalLiabilities);
          continue;
        }
        const schedules = required(report.schedules);
        expect(schedules.lines.some(l => l.line.startsWith(scope === 'bank' ? 'RC ' : 'HC '))).toBe(true);
        expect(schedules.lines.some(l => l.line.startsWith(scope === 'bank' ? 'RI ' : 'HI '))).toBe(true);
        expect(schedules.credit.reduce((v,p) => v+p.provision,0)).toBe(income.totals.provision);
        expect(schedules.credit.reduce((v,p) => v+p.net,0)).toBe(measures.netChargeOffs);
        expect(schedules.averages.assets).toBe(measures.averageAssets);
        expect(schedules.averages.deposits).toBe(measures.averageDeposits);
        expect(schedules.depositsByAccount.reduce((v,p) => v+p.amount,0)).toBe(
          copyAtClose.deposits);
        expect(schedules.loansByAccount.reduce((v,p) => v+p.amount,0)).toBe(copyAtClose.loans);
        expect(measures.loansToDeposits).toBe(copyAtClose.loans / copyAtClose.deposits);
        expect(measures.equityToAssets).toBe(balance.totalEquity / balance.totalAssets);
        schedules.credit.splice(0);
      }
    }
    expect(engine.hash(s)).toBe(hash);
    expect(engine.loadForecast(engine.forecastPacket(s)).closes).toHaveLength(0);
    expect(() => engine.statements(engine.loadForecast(engine.forecastPacket(s)))).toThrow(/history/);
    const p = required(s.organization.parent);
    expect(p.tax.nol).toBeGreaterThan(0);
    expect(p.tax.valuationAllowance).toBe(p.tax.dtaLossCarryforward);
    expect(s.closes.some(c => c.bank.flows.paid > 0 && c.bank.flows.paid === c.parent?.flows.agencyPaid)).toBe(true);
  });

  it('attributes April refunds and estimates to originating returns with a loss-making agent', () => {
    const s = engine.newGame(setup);
    file(s,'bhc');
    function result(amount: number) {
      const cash = catalog.roles.cash;
      post(catalog.chart,s.bank.ledger,{ period: s.meta.monthIndex, phase: 'accrual',source: 'test.result',
        lines: amount > 0 ? [debit(cash,$(amount)),credit(catalog.roles.serviceCharges,$(amount))]
          : [debit('8390',$(-amount)),credit(cash,$(-amount))] });
    }
    result(5e6);
    play(s,3);
    result(-6e6);
    play(s,3);
    const claim = s.bank.tax.refundDue;
    expect(claim).toBeGreaterThan(0);
    result(6e6);
    post(catalog.chart,s.bank.ledger,{ period: 6, phase: 'accrual', source: 'test.exempt',
      lines: [debit(catalog.roles.cash,$(1e6)),credit(catalog.roles.municipalLoanInterest,$(1e6))] });
    play(s,3);
    const payable = s.bank.tax.payable;
    const copy = reload(s);
    play(copy);
    const report = engine.statements(copy);
    const [bank, owner] = report.returns;
    expect(payable).toBeGreaterThan(0);
    expect(report.cashFlow.detail).toMatchObject({ paid: payable, refunded: claim, agencyPaid: payable, agencyRefunded: claim });
    expect(bank?.settlement.federal.refunded).toBeGreaterThan(0);
    expect(bank?.settlement.state.refunded).toBeGreaterThan(0);
    expect(bank?.federal.ytd).toBeLessThan(required(bank).state.ytd);
    expect(owner?.federal.used).toBe(0);
    expect(owner?.state.used).toBe(0);
    expect(report.income.totals.incomeTax).toBe(engine.statements(copy,{scope:'bank'}).income.totals.incomeTax);
    expect(engine.statements(copy,{scope:'parent'}).cashFlow.closing).toBe(0);
  });

  it('rejects missing or inconsistent retained schedules and fabricated parent support', () => {
    const s = formed();
    for (const edit of [
      (g: GameState) => g.closes.shift(),
      (g: GameState) => required(g.closes[0]).bank.flows.adjustments.other++,
      (g: GameState) => required(g.closes[3]?.parent).tax.state.loss++,
      (g: GameState) => required(g.closes[2]).bank.tax.federal.base++,
      (g: GameState) => {
        const { federal, state } = required(g.closes[3]).bank.settlement;
        federal.paid++;
        state.paid--;
      },
      (g: GameState) => required(g.organization.parent).tax.recognizedLoss++,
    ]) {
      const broken = structuredClone(s);
      edit(broken);
      expect(() => engine.load(engine.save(broken))).toThrow();
    }
  });
});

describe('parent supervision and the HC-R close', () => {
  it('keeps bank and group capital separate and replays escalation through a detached forecast', () => {
    const s = formed();
    play(s,2);
    const bank = required(s.bank.capital);
    const view = engine.organization(s);
    const review = required(view.supervision);
    const filing = engine.statements(s,{scope:'consolidated',span:'quarter'});
    expect(filing.filed?.holdingCapital).toEqual(review.capital);
    expect(filing.filed?.bankCapital).toEqual(bank);
    expect(review.capital.cet1).toBe(bank.cet1-required(view.liquidity).unpaid);
    expect(review.capital.leverageAssets).toBe(bank.leverageAssets);
    expect(review.capital.riskWeightedAssets).toBe(bank.riskWeightedAssets);
    expect(review).toMatchObject({size:{small:true},capacity:0,affiliate:{all:0},since:4,due:10,order:false});
    const before = engine.hash(s);
    const copy = engine.loadForecast(engine.forecastPacket(s));
    const forecast = engine.forecast(copy,{months:12});
    expect(forecast.organization.at(-1)?.supervision?.escalation).toBe(true);
    expect(engine.hash(s)).toBe(before);
    const other = reload(s);
    play(s,12);
    play(other,12);
    expect(engine.hash(s)).toBe(engine.hash(other));
    expect(engine.organization(s).supervision).toMatchObject({order:true,escalation:true,restricted:true});
    expect(s.status).toBe('active');
    expect(s.bank.capital?.category).toBe('wellCapitalized');
    expect(engine.applications(s).kinds.branch.months).toBeGreaterThan(bankConfig.applications.kinds.branch.months);
    expect(file(s,'fhc')).toBe(false);
  });

  it('rebuilds capital and dates on load and rejects forged support or affiliate credit', () => {
    const s = formed();
    play(s,8);
    for (const edit of [
      (g:GameState) => required(required(g.organization.parent).review).capacity++,
      (g:GameState) => required(g.closes[5]?.parent?.review).capital.cet1++,
      (g:GameState) => required(g.closes[6]?.parent?.review).due = 99,
      (g:GameState) => required(g.closes[7]?.parent?.review).window.quarters.push(0),
      (g:GameState) => g.settings.filings.push({kind:'support',amount:1}),
      (g:GameState) => required(g.organization.parent).affiliates.push({affiliate:2,amount:1,kind:'credit',marketTerms:true,lowQuality:false}),
    ]) {
      const invalid = structuredClone(s);
      edit(invalid);
      expect(() => engine.load(engine.save(invalid))).toThrow();
    }
  });

  it('permits only an explicit response within independent capacity and retains an unmet demand', () => {
    const config = structuredClone(bankConfig);
    config.capital.deNovo.minLeverage = 0.99;
    const local = createEngine(config,{checkInvariants:true});
    const s = local.newGame(setup);
    expect(local.submitDecisions(s,{filings:{support:0}}).ok).toBe(false);
    expect(local.submitDecisions(s,{filings:{bhc:true}}).ok).toBe(true);
    local.advance(s,{target:{months:4},stopOn:[]});
    expect(local.organization(s).supervision?.request?.status).toBe('requested');
    expect(local.submitDecisions(s,{filings:{support:1}}).ok).toBe(false);
    expect(local.submitDecisions(s,{filings:{support:0}}).ok).toBe(true);
    const copy = local.load(local.save(s));
    const before = local.hash(s);
    expect(local.forecast(s,{months:1}).organization[0]?.supervision?.request?.status).toBe('unable');
    expect(local.hash(s)).toBe(before);
    for (const game of [copy,s]) local.advance(game,{target:{months:2},stopOn:[]});
    expect(local.hash(copy)).toBe(local.hash(s));
    expect(local.organization(copy).supervision).toMatchObject({overdue:true,settled:0,capacity:0});
  });
});

it('applies the rolling category at the next close, once, across save and forecast boundaries', () => {
  // Scale the very large lines down for this fixture, with no artificial step costs.
  const config = structuredClone(bankConfig);
  for (const line of config.thresholds.thresholds) {
    line.assets /= 100_000;
    line.oneTime = [0,0];
    line.yearly = [0,0];
  }
  const local = createEngine(config,{checkInvariants:true});
  const s = local.newGame(setup);
  expect(local.submitDecisions(s,{filings:{bhc:true}}).ok).toBe(true);
  local.advance(s,{target:{months:12},stopOn:[]});
  const last = required(s.organization.parent?.review);
  expect(last.size.category).toBeNull();
  expect(last.window.quarters).toHaveLength(4);
  const copy = local.load(local.save(s));
  const forecast = local.forecast(local.loadForecast(local.forecastPacket(s)),{months:1});
  expect(forecast.organization[0]?.supervision?.size.category).toBe('II');
  expect(last.plan.stress).toBeNull();
  local.advanceMonth(copy);
  local.advanceMonth(s);
  expect(local.hash(s)).toBe(local.hash(copy));
  const reviewed = required(s.organization.parent?.review);
  expect(reviewed.size).toMatchObject({small:false,category:'II',surcharge:0,liquidityFloor:1});
  expect(reviewed.plan.stress?.month).toBe(12);
  const timing = s.bank.tax.recognizedTiming + s.bank.tax.dtaUnrealizedLosses;
  expect(s.bank.capitalBasis?.dta.timing).toBe(timing);
  for (const cap of [required(s.bank.capital), reviewed.capital]) {
    expect(cap.items.find(i => i.id === 'deferredTaxAssets')).toMatchObject({
      exposure: timing - cap.deductedTimingDta, weight: 2.5,
    });
  }
  expect(s.bank.capital?.accumulatedOciIncluded).toBe(s.bank.capital?.accumulatedOci);
  expect(reviewed.capital.accumulatedOciIncluded).toBe(s.bank.capital?.accumulatedOci);
  local.advanceMonth(s);
  expect(s.organization.parent?.review?.plan.stress).toEqual(reviewed.plan.stress);
  expect(local.hash(local.load(local.save(s)))).toBe(local.hash(s));
});

it('reconciles an FHC through a year-end capital failure without losing the prior filings', () => {
  const s = formed();
  play(s, 3);
  rated(s);
  expect(file(s, 'fhc')).toBe(true);
  play(s, 2);
  expect(engine.organization(s).structure).toBe('fhc');
  const filed = engine.statements(s, { scope: 'consolidated', to: 8 }).filed;
  expect(filed).toBeTruthy();
  play(s, 8);
  const control = reload(s);
  play(control);
  expect(control.status).toBe('active');
  post(catalog.chart, s.bank.ledger, { period: 17, phase: 'opex', source: 'test.loss',
    lines: [debit('8390', $(40e6)), credit(catalog.roles.cash, $(40e6))] });
  play(s);
  const end = reload(s);
  expect(end.failure).toEqual({ month: 17, reason: 'capital' });
  expect(engine.statements(end, { scope: 'consolidated', to: 8 }).filed).toEqual(filed);
  for (let to = 8; to <= 17; to++) {
    const bank = engine.statements(end, { scope: 'bank', to });
    const parent = engine.statements(end, { scope: 'parent', to });
    const group = engine.statements(end, { scope: 'consolidated', to });
    const legal = required(parent.parent);
    expect(legal.investment).toBe(bank.balance.totalEquity);
    expect(legal.pickup).toBe(bank.measures.netIncome);
    expect(group.balance.totalEquity).toBe(parent.balance.totalEquity);
    expect(group.balance.totalAssets).toBe(bank.balance.totalAssets + parent.balance.totalAssets - legal.investment);
    expect(group.cashFlow.closing).toBe(bank.cashFlow.closing + legal.cash);
    expect(group.measures.netIncome).toBe(bank.measures.netIncome + legal.separatePretax - legal.tax);
    expect(group.income.totals.incomeTax).toBe(bank.income.totals.incomeTax + legal.tax);
  }
  expect(() => engine.advanceMonth(end)).toThrow(/game is over/);
});
