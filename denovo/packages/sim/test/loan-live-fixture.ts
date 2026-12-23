/** Games in which the player buys, sells and leads loans among invented
 * banks that want them, for the live tests of the loan market. */
import { bankConfig, type BankConfig, type BusinessTerms } from '@denovo/config';
import { expect } from 'vitest';
import { markets, setup } from '../bin/treasury';
import { leafOf } from '../src/accounting/coa';
import { createEngine, type DecisionPatch, type GameState } from '../src/index';
import type { LoanJournal } from '../src/game/month/loans';
import { fixtureAssets } from './macro-fixture';
import { commitment, mandate, need, OFFICE, propertyConfig } from './syndication-fixture';
import { lockTermPipeline, participantIndustry } from './syndication-funding';

export const ELM = 4, FIR = 5, GROVE = 6;
type Order = { offer: number; amount: number; diligence?: string };

/** As in the test of the other banks' own trades: Elm and Fir have business
 * loans to sell, and Grove has room for them. */
export function open(o: { config?: BankConfig; county?: boolean; seed?: string; office?: number } = {}) {
  const journals: LoanJournal[] = [];
  const engine = createEngine(o.config ?? bankConfig, { checkInvariants: true, observeLoanJournal: rows => journals.push(rows),
    assets: { ...fixtureAssets(), industry: participantIndustry(), ...(o.county !== false && { markets }) } });
  const model = need(engine.industry), c = engine.catalog, s = engine.newGame({ ...setup, seed: o.seed ?? 'TRADES-1' });
  for (const [bank, more] of [[ELM, -400e6], [FIR, -300e6], [GROVE, 300e6]] as const) {
    const ci = model.column('loanCi'), homes = model.column('loanMortgage');
    ci[bank] = Number(ci[bank]) + more;
    homes[bank] = Number(homes[bank]) - more;
  }
  // As filed, all three also held loans on office buildings that they have let run off.
  if (o.office) for (const bank of [ELM, FIR, GROVE]) {
    const offices = model.column('loanCreOffice'), homes = model.column('loanMortgage');
    offices[bank] = Number(offices[bank]) + o.office;
    homes[bank] = Number(homes[bank]) - o.office;
  }
  const go = (n = 1, g = s) => { for (let i = 0; i < n; i++) engine.advanceMonth(g); };
  const submit = (patch: DecisionPatch, g = s) => expect(engine.submitDecisions(g, patch)).toEqual({ ok: true, issues: [] });
  /** Signs for `share` of the most the bank may take of each offer. */
  function sign(share: number, diligence = 'none', g = s): Order[] {
    const orders = engine.participations(g).offers.filter(x => x.most > 0)
      .map(x => ({ offer: x.id, amount: Math.floor(x.most * share), diligence }));
    submit({ participationOrders: orders }, g);
    return orders;
  }
  const rights = (g: GameState = s) => g.industry?.matched?.rights ?? [];
  const bought = (g: GameState = s) => rights(g).filter(r => r.loan.shares.some(x => x.owner === 'player'));
  const sold = (g: GameState = s) => rights(g).filter(r => r.loan.listing.lot.owner === 'player');
  /** The month just closed, by the source of the entry and the account. */
  function posted(source: string, code: string, m = s.meta.monthIndex - 1, g = s) {
    const at = leafOf(c.chart, code);
    return g.bank.ledger.journal.filter(e => e.period === m && e.source === source)
      .flatMap(e => e.lines).reduce((n, l) => l.account === at ? n + l.amount : n, 0);
  }
  /** Cents owed on the bank's paying loans of a product. */
  const owed = (product: string, g = s) => {
    const p = c.loans.findIndex(x => x.id === product), { grid } = g.bank.loans, n = grid.tiers * grid.buckets;
    return grid.balance.slice(p * n, (p + 1) * n).reduce((a, b) => a + b, 0);
  };
  /** Its capital gone, and owed to someone: closed at this month's end. */
  function ruin(bank: number, g = s) {
    const { sheet } = need(g.industry), L = model.sheet.count, at = bank * L, owed = at + model.sheet.columns.indexOf('otherLiabilities');
    const equity = model.sheet.equity.reduce((n, i) => n + Number(sheet[at + i]), 0) + 50e6;
    sheet[at + model.sheet.retainedEarnings] = Number(sheet[at + model.sheet.retainedEarnings]) - equity;
    sheet[owed] = Number(sheet[owed]) + equity;
  }
  return { ruin, engine, model, c, s, journals, go, submit, sign, rights, bought, sold, posted, owed, cash: c.roles.cash };
}

/** The first month whose signed purchase is won. */
export function buyer(o: Parameters<typeof open>[0] = {}, diligence = 'none') {
  const x = open(o);
  for (let m = 0; m < 14 && !x.bought().length; m++) {
    x.sign(0.5, diligence);
    x.go();
  }
  const right = need(x.bought()[0]);
  return { ...x, id: right.loan.id };
}

/** No slice of another bank's is large enough to be listed. */
export const quiet = (config: BankConfig): BankConfig => ({ ...config, loanMarket: { ...config.loanMarket, smallestCents: 1e15 } });

/** An agent whose credits are on office buildings, among banks that list
 * nothing: every title there is belongs to it. */
export const landlord = (config: BankConfig = propertyConfig) => agent({ product: OFFICE, config: quiet(config), office: 300e6 });

/** A bank that has led a credit alone in its first months as an agent, with
 * the other banks' appetite as the test of their trades left it. */
export function agent(o: Parameters<typeof open>[0] & { product?: string; route?: BusinessTerms['route'] } = {}) {
  const x = open({ seed: 'TERM-16134', ...o }), { engine, s, c } = x;
  const terms: BusinessTerms = { line: 'syndications', syndication: mandate,
    route: o.route ?? { mode: 'partner', counterparty: 'agentPartner', bankShare: 0.6, setupCents: 500_000 } };
  const model = x.model, ci = model.column('loanCi'), homes = model.column('loanMortgage');
  for (const [bank, back] of [[FIR, 300e6], [GROVE, -300e6]] as const) {
    ci[bank] = Number(ci[bank]) + back;
    homes[bank] = Number(homes[bank]) - back;
  }
  x.submit({ modes: { securities: 'manual' } });
  x.go();
  x.submit({ business: { month: 1, id: 1, action: 'launch', terms } });
  while (need(s.businesses.cases[0]).status !== 'effective') {
    expect(s.meta.monthIndex).toBeLessThan(30);
    if (need(s.businesses.cases[0]).status === 'expired') x.submit({ business: { month: s.meta.monthIndex, id: 1, action: 'renew' } });
    x.go();
  }
  x.submit({ entityOrders: [{ id: 1, action: 'commit', month: s.meta.monthIndex, amount: commitment(terms) }] });
  x.go();
  x.submit({ modes: { staffing: 'manual' } });
  const product = c.loans.findIndex(l => l.id === (o.product ?? 'ci_term'));
  const led = (g: GameState = s) => x.rights(g).filter(r => r.loan.primary);
  /** Brings a borrower for three times what the bank may lend one. */
  function ask() {
    const legal = Number(BigInt(need(s.bank.capital).totalCapital) * 15n / 100n);
    const { pipeline } = s.bank.loans, term = c.loans.findIndex(l => l.id === 'ci_term'), n = c.tiers * c.pipelineSlots;
    // The counties ask for no loans on property: the application stands beside one for a business loan, on its terms.
    if (product !== term) for (const row of Object.values(pipeline)) if (ArrayBuffer.isView(row) && 'length' in row && row.length === c.loans.length * n) {
      (row as Float64Array).copyWithin(product * n, term * n, (term + 1) * n);
    }
    // Of a few dollars, so that nothing is made but the credit asked for.
    if (product !== term) for (let i = product * n; i < (product + 1) * n; i++) pipeline.volume[i] = Math.min(1000, Number(pipeline.volume[i]));
    lockTermPipeline(c, s, product);
    s.bank.loans.material.forming[product] = 3 * legal;
    s.bank.loans.material.pending[product] = 3 * legal;
  }
  // People the bank hires itself take their months to come.
  for (let k = 0; k < (o.route ? 20 : 8) && !led().some(r => r.loan.primary?.paying); k++) {
    ask();
    x.go();
  }
  /** Offers a fifth of every paying piece it keeps, month after month, until a part of one is taken. */
  function selldown() {
    for (let m = 0; m < 9; m++) {
      const pieces = led().filter(r => r.loan.primary?.paying && !r.loan.claims.length);
      x.submit({ loanActions: pieces.map(r => ({ loan: Number(r.loan.primary?.loan), action: 'participate', share: 0.2 })) });
      const before = engine.load(engine.save(s));
      x.go();
      const after = led().find(r => r.loan.placements?.at(-1)?.month === s.meta.monthIndex - 1);
      if (after) return { before, after };
    }
    throw Error('No bank took a part');
  }
  return { ...x, ask, led, selldown, product };
}

/** Part of a loan the bank made alone, sold to the banks that bid for it. */
export function parted(o: Parameters<typeof open>[0] = {}, share = 0.4, product = 'ci_term') {
  const x = open(o), { s, engine } = x;
  x.go(3);
  // The stand-in's own borrowers are too few for a loan on a property to be of any size in a year.
  const ask = () => {
    const p = x.c.loans.findIndex(l => l.id === product), { material } = s.bank.loans;
    if (product !== 'ci_term') material.forming[p] = material.pending[p] = Math.floor(Number(s.bank.capital?.totalCapital) * 0.06);
  };
  for (; s.meta.monthIndex < 24; x.go()) {
    ask();
    // Offered all together on a copy, to find one that a bank would take.
    const alone = s.bank.loans.material.loans.filter(f => f.stage === -1 && !f.modified && f.made < s.meta.monthIndex && f.share === 1 && x.c.loans[f.product]?.id === product);
    const trial = engine.load(engine.save(s));
    x.submit({ loanActions: alone.map(f => ({ loan: f.id, action: 'participate' as const, share })) }, trial);
    x.go(1, trial);
    const taken = Math.max(0, ...x.rights(trial).flatMap(r => r.loan.follows ? [r.loan.balance] : []));
    const found = x.rights(trial).find(r => r.loan.follows && r.loan.balance === taken)?.loan.follows?.loan;
    if (found === undefined || taken < 1_000_000) continue;
    const file = structuredClone(need(alone.find(f => f.id === found))), twin = engine.load(engine.save(s));
    x.submit({ loanActions: [{ loan: file.id, action: 'participate', share }] });
    x.go(1, twin);
    x.go();
    x.submit({ loanActions: [] });
    const right = x.rights().find(r => r.loan.follows?.loan === file.id);
    if (right) return { ...x, twin, file, id: right.loan.id };
  }
  throw Error('No bank took a part');
}
export const titleOf = (x: ReturnType<typeof parted>, g: GameState = x.s) => x.rights(g).find(r => r.loan.id === x.id)?.loan;
export const fileOf = (x: ReturnType<typeof parted>, g: GameState = x.s) => g.bank.loans.material.loans.find(f => f.id === x.file.id);
