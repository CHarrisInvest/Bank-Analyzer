/**
 * `pnpm sim:run --syndications-example`: catalog 20 worked through the real month runner on an
 * invented bank (Phase 9 stage 26). Launch timing, a led credit and its journal, the legal
 * limit at the cent, servicing through payoff and default, a workout that splits a led loan on
 * property in two (an A/B note) shared with the participants as it is collected, buying beside
 * the purchase rule in each mode, wind-down to discharge, the line's rows, and the break-even
 * study beside funded installations. Cents throughout; nothing here reads shipped data.
 */
import { bankConfig, type BusinessTerms } from '@denovo/config';
import { createEngine, money, purchaseRisk, relationshipWith, type DecisionPatch, type GameState, type ParticipationOffer } from '../src/index';
import { leafOf } from '../src/accounting/coa';
import { log, normalCdf } from '../src/core/dmath';
import { periodRecord } from '../src/accounting/ledger';
import { study } from '../src/businesses/syndication-economics';
import { retainedPieces } from '../src/businesses/syndications';
import { setup } from './servicing';
import { agree, BANDS, bankOf, PACES, SIZES, sweep, TICKETS } from './syndications-study';

export const engine = createEngine(bankConfig, { checkInvariants: true });
const c = engine.catalog, q = c.config.syndications, market = c.config.programs.participations;
/** An invented certainty: a borrower asked for more collateral always takes the loan elsewhere, so a payoff can be shown. */
const leaving = createEngine({ ...bankConfig, material: { ...bankConfig.material, actions: { ...bankConfig.material.actions, secure: { ...bankConfig.material.actions.secure, leaves: 1 } } } }, { checkInvariants: true });
/** An invented county: its borrowers also ask for loans on office buildings, which the stand-in county of the config does not, so that a credit on commercial real estate can be led. */
const OFFICE = 'cre_nonowner_office';
const property = createEngine({ ...bankConfig, standin: { ...bankConfig.standin, loans: { ...bankConfig.standin.loans,
  annualDemandShareOfDeposits: { ...bankConfig.standin.loans.annualDemandShareOfDeposits, [OFFICE]: 0.05 } } } }, { checkInvariants: true });
export const play = (s: GameState, months = 1, with_ = engine) => with_.advance(s, { target: { months }, stopOn: [] });
export function sign(s: GameState, o: DecisionPatch) {
  const r = engine.submitDecisions(s, o);
  if (!r.ok) throw Error(JSON.stringify([r, o, s.businesses.cases]));
}
export function need<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw Error('Missing syndication evidence');
  return v;
}
export const mandate = { panel: 'Participant panel', expires: 180, accepted: true, approved: true } as const;
export const route = { mode: 'build', producers: 1, platformCents: 1_000_000, rampMonths: 2 } as const;
export const terms: BusinessTerms = { line: 'syndications', syndication: mandate, route };
const partner: BusinessTerms = { line: 'syndications', syndication: mandate, route: { mode: 'partner', counterparty: 'agentPartner', bankShare: 0.6, setupCents: 500_000 } };
const commitment = (t: BusinessTerms) => (t.route.mode === 'build' ? t.route.platformCents : t.route.mode === 'partner' ? t.route.setupCents : 0);
export const desk = (s: GameState) => need(s.entityBooks?.syndications?.[0]);
export const last = (s: GameState) => need(desk(s).history.at(-1));
const clone = (s: GameState) => engine.load(engine.save(s));
const leaf = (code: string) => leafOf(c.chart, code);
const CASH = leaf(c.roles.cash), CUSTODY = leaf('2377'), FEES = leaf('7187');
const code = (account: number) => c.chart.leaves[account]?.code;
/** The legal limit on one borrower, by whole numbers: fifteen cents on the dollar of total capital as last reported. */
export const legalOf = (s: GameState) => Number((BigInt(need(s.bank.capital).totalCapital) * 15n) / 100n);
const byHand = (hold: number, fee: number) => ({ mode: 'manual', lead: true, hold, fee }) as const;

/** A new invented bank with `equity` dollars of capital that has filed for the desk in its first month. */
function file(t: BusinessTerms, equity: number) {
  const s = engine.newGame({ ...setup, surplus: money.fromDollars(equity - 3_000_000) });
  sign(s, { modes: { securities: 'manual', funding: 'manual' }, spareCash: 'reserves', securitiesPolicy: { targetCashShareOfAssets: 0.25 } });
  play(s);
  sign(s, { business: { month: 1, id: 1, action: 'launch', terms: t } });
  return s;
}
/** Plays a filed desk month by month, trying to fund it every month, until its producer has joined. */
function open(t: BusinessTerms, equity: number) {
  const s = file(t, equity);
  const trace: { month: number; status: string; commitment: string; seats: number }[] = [];
  for (;;) {
    const month = s.meta.monthIndex, status = need(s.businesses.cases[0]).status;
    if (month > 30) throw Error('The desk never opened');
    if (status === 'expired') sign(s, { business: { month, id: 1, action: 'renew' } });
    const funded = !!s.entityBooks?.syndications;
    const tried = funded ? 'funded' : engine.submitDecisions(s, { entityOrders: [{ id: 1, action: 'commit', month, amount: commitment(t) }] }).ok ? 'accepted' : 'refused';
    play(s);
    const seats = s.entityBooks?.syndications?.[0]?.history.at(-1)?.seats ?? 0;
    trace.push({ month, status, commitment: tried, seats });
    if (seats > 0) break;
  }
  return { s, trace };
}
/** A bank whose desk is funded, by hand, as the month its producer joins opens: nothing led yet. */
export function openDesk(equity = 30_000_000, t = terms) {
  const s = file(t, equity);
  while (!s.entityBooks?.syndications) {
    const month = s.meta.monthIndex;
    if (month > 30) throw Error('The desk never opened');
    if (need(s.businesses.cases[0]).status === 'expired') sign(s, { business: { month, id: 1, action: 'renew' } });
    engine.submitDecisions(s, { entityOrders: [{ id: 1, action: 'commit', month, amount: commitment(t) }] });
    play(s);
  }
  sign(s, { modes: { staffing: 'manual' } });
  const hire = desk(s).paid + 1 + (t.route.mode === 'partner' ? 0 : c.config.staffing.hiring.producerMonths);
  play(s, Math.max(0, hire - s.meta.monthIndex));
  return s;
}
/** Puts one credit of exactly `asked` cents before the bank's lenders in the coming month. */
export function ask(s: GameState, asked: number, product = 'ci_term') {
  const p = c.loans.findIndex((l) => l.id === product), { material } = s.bank.loans;
  material.forming[p] = asked;
  material.pending[p] = asked;
}
const journal = (s: GameState, month: number, prefix = 'syndications.') => s.bank.ledger.journal.filter((e) => e.period === month && e.source.startsWith(prefix))
  .map((e) => ({ source: e.source, phase: e.phase, lines: e.lines.map((l) => [code(l.account), l.amount]) }));
const custody = (s: GameState, month: number) => Number(periodRecord(s.bank.ledger, month).closing[CUSTODY]);

export function timing() {
  const built = open(terms, 30_000_000), with_ = open(partner, 30_000_000);
  const facts = ({ s, trace }: ReturnType<typeof open>) => {
    const b = need(s.businesses.cases[0]), refused = trace.filter((x) => x.commitment === 'refused');
    // The last turn a commitment was refused, the first it was accepted, the month it was funded at 11a and the month the producer joined.
    return { filed: b.filed, earliest: b.earliest, effective: b.effective, lastBlocked: refused.at(-1)?.month ?? null, firstAccepted: trace.find((x) => x.commitment === 'accepted')?.month ?? null, funded: desk(s).paid, producer: need(trace.at(-1)).month, trace };
  };
  return { build: facts(built), partner: facts(with_), advice: q.advice, assets: need(built.s.bank.capital).totalAssets, lockedBySize: false };
}

/** The credit of the worked example: four legal limits and seven cents, at the house's hold and fee. */
export function lead() {
  const s = openDesk(), month = s.meta.monthIndex, legal = legalOf(s), asked = 4 * legal + 7;
  sign(s, { syndications: { month, id: 1, policy: byHand(q.hold.standard, q.fees[1]) } });
  ask(s, asked);
  play(s);
  return { s, month, legal, asked };
}

export function boundary(base: GameState) {
  const at = (extra: number) => {
    const s = clone(base), month = s.meta.monthIndex, legal = legalOf(s), asked = 10 * legal + extra;
    sign(s, { syndications: { month, id: 1, policy: byHand(1, q.fees[1]) } });
    ask(s, asked);
    play(s);
    const h = last(s), made = need(s.bank.loans.material.loans.find((x) => x.made === month && x.lent + x.participated === asked));
    return { legal, asked, led: h.led, fee: h.fee, agent: made.agent ?? null, kept: made.lent, sold: made.participated, overLegal: made.lent > legal };
  };
  return { atTheLimit: at(0), oneCentAbove: at(1) };
}

export function servicing(led: ReturnType<typeof lead>) {
  const s = clone(led.s), credit = need(desk(s).book.credits[0]);
  const months = [];
  for (let k = 0; k < 6; k++) {
    play(s);
    const h = last(s), row = need(h.rows.find((x) => x.loan === credit.loan));
    months.push({ month: h.month, principal: row.principal, interest: row.interest, servicingFee: row.skim, remitted: row.remitted.reduce((a, x) => a + x, 0), outstanding: row.outstanding,
      pieceKept: row.balance, cost: h.cost, custody: custody(s, h.month), journal: journal(s, h.month) });
  }
  sign(s, { modes: { materialLoans: 'manual' }, loanActions: [{ loan: credit.loan, action: 'secure' }] });
  play(s, 1, leaving);
  const h = last(s), row = need(h.rows.find((x) => x.loan === credit.loan));
  const payoff = { month: h.month, principal: row.principal, interest: row.interest, servicingFee: row.skim, remitted: row.remitted.reduce((a, x) => a + x, 0), outstanding: row.outstanding,
    stillLed: desk(s).book.credits.some((x) => x.loan === credit.loan), custody: custody(s, h.month), journal: journal(s, h.month) };
  play(s, 2);
  // Nothing more is collected for a credit that was paid off. (A later credit of the bank's own lending may be led meanwhile.)
  return { placed: credit.placed, retained: credit.retained, months, payoff, after: desk(s).history.slice(-2).map((x) => ({ month: x.month, rowsOfThisCredit: x.rows.filter((r) => r.loan === credit.loan).length, custody: custody(s, x.month) })) };
}

export function defaulted(led: ReturnType<typeof lead>) {
  const s = clone(led.s), credit = need(desk(s).book.credits[0]);
  const totals = { principal: 0, interest: 0, proceeds: 0, loss: 0, forgiven: 0, inKind: 0, skim: 0 };
  const events: Record<string, number> = {};
  let months = 0, custodyMost = 0, bankLoss = 0;
  while (desk(s).book.credits.some((x) => x.loan === credit.loan)) {
    if (++months > 90) throw Error('The credit never resolved');
    // An invented borrower in certain trouble; the credit model then takes its own course.
    const piece = need(s.bank.loans.material.loans.find((x) => x.id === credit.loan));
    piece.health = Math.max(piece.health, 30);
    play(s);
    const h = last(s), row = need(h.rows.find((x) => x.loan === credit.loan));
    for (const key of Object.keys(totals) as (keyof typeof totals)[]) totals[key] += row[key];
    for (const e of h.tape.events.filter((x) => x.loan === credit.loan)) {
      events[e.kind] = (events[e.kind] ?? 0) + 1;
      if (e.kind === 'charged') bankLoss += e.amount;
    }
    custodyMost = Math.max(custodyMost, Math.abs(custody(s, h.month)));
  }
  const exact = Number((BigInt(bankLoss) * BigInt(credit.placed)) / BigInt(credit.retained));
  return { placed: credit.placed, retained: credit.retained, months, events, totals, accounted: totals.principal + totals.proceeds + totals.loss + totals.forgiven + totals.inKind,
    bankLoss, participantsShareOfLoss: exact, roundingCents: Math.abs(totals.loss - exact), custodyMost, custodyNow: Number(s.bank.ledger.balances[CUSTODY]), pieceLeft: s.bank.loans.material.loans.some((x) => x.id === credit.loan) };
}

/**
 * A workout on a led loan on an office building (07 §8.4): at sixty days late the player splits it
 * in two. A quarter of the piece is written off, of which three tenths is still expected in months
 * 6 to 24. The participants' parts are written down by their share of what is truly forgiven, and
 * their share of each later collection is collected for them and remitted through custody.
 */
export function workout(base: GameState) {
  const s = clone(base), P = c.loans.findIndex((l) => l.id === OFFICE);
  const go = (months = 1) => play(s, months, property);
  sign(s, { modes: { materialLoans: 'manual' } });
  // Three months for the county's office borrowers to reach the bank's closings, then a credit of four legal limits.
  go(3);
  const month = s.meta.monthIndex, legal = legalOf(s);
  sign(s, { syndications: { month, id: 1, policy: byHand(q.hold.standard, q.fees[1]) } });
  ask(s, 4 * legal, OFFICE);
  go();
  const made = need(last(s).led.find((x) => x.asked === 4 * legal)), credit = need(desk(s).book.credits.find((x) => x.loan === made.loan));
  const piece = () => s.bank.loans.material.loans.find((x) => x.id === made.loan);
  // An invented borrower in certain trouble until it is sixty days late (stage 2), and sound again once its loan is split.
  for (let k = 0; k < 12 && need(piece()).stage !== 2; k++) {
    need(piece()).health = 30;
    go();
  }
  const at = s.meta.monthIndex, before = need(piece()).balance;
  sign(s, { loanActions: [{ loan: made.loan, action: 'restructure', program: 'abNote' }] });
  const rowOf = () => need(last(s).rows.find((x) => x.loan === made.loan));
  const mend = () => { const l = piece(); if (l) l.health = -30; };
  mend();
  go();
  const event = need(last(s).tape.events.find((e) => e.loan === made.loan && e.kind === 'forgiven')), first = rowOf();
  const theirs = (ofThePiece: number) => Number((BigInt(credit.placed) * BigInt(ofThePiece)) / BigInt(credit.retained));
  const split = { month: at, piece: before, writtenOff: event.amount, expectedBack: event.back ?? 0, journal: journal(s, at, 'loans.forgiven'),
    participants: { cameOffTheirParts: first.forgiven + first.noted, stillToCollect: first.noted, forgiven: first.forgiven, cash: first.proceeds + first.recovered },
    proRataOfTheBanksNetLoss: theirs(event.amount - (event.back ?? 0)) };
  const collections: { month: number; age: number; bank: number; participants: number; stillToCollect: number; custody: number }[] = [];
  let custodyMost = Math.abs(custody(s, at));
  for (let age = 1; age <= c.credit.config.recoveries.toMonth + 1; age++) {
    mend();
    go();
    const row = rowOf(), m = s.meta.monthIndex - 1;
    custodyMost = Math.max(custodyMost, Math.abs(custody(s, m)));
    collections.push({ month: m, age, bank: Number(s.bank.loans.recovered[P]), participants: row.recovered, stillToCollect: row.claims, custody: custody(s, m) });
  }
  const rows = desk(s).history.flatMap((h) => h.rows).filter((r) => r.loan === made.loan);
  const now = desk(s).book.credits.find((x) => x.loan === made.loan);
  return { product: OFFICE, led: { month, legal, asked: made.asked, retained: made.retained, placed: made.placed }, program: need(c.config.workouts.programs.find((x) => x.id === 'abNote')), recoveries: c.credit.config.recoveries,
    split, collections, totals: { bank: collections.reduce((n, x) => n + x.bank, 0), participants: collections.reduce((n, x) => n + x.participants, 0) },
    accounted: rows.reduce((n, r) => n + r.principal + r.proceeds + r.loss + r.forgiven + r.inKind + r.recovered, 0) + (now ? theirs(now.balance) : 0) + (rows.at(-1)?.claims ?? 0), custodyMost, noteLeft: now?.notes ?? [] };
}

/** A part on offer, made up: an overline of a business loan from a nearby bank. */
function part(over: Partial<ParticipationOffer> & { id: number }): ParticipationOffer {
  const product = c.loans.findIndex((l) => l.id === 'participation_purchased_ci');
  return { kind: 1, lead: 'nearby:0', borrower: 'Invented Borrower ' + over.id, industry: 0, product, tier: 2, amount: 100_000_000, share: 0.25, spread: 0.03, expires: 999, odds: market.lemons.share, lemon: false, ...over };
}
function put(s: GameState, offers: ParticipationOffer[]) {
  s.programs.participations.offers = offers;
  s.programs.participations.nextId = Math.max(s.programs.participations.nextId, ...offers.map((x) => x.id + 1));
}
const WIDE = { amount: 1, grade: 4, diligence: 'none', concentration: 2 } as const;

export function purchases(base: GameState) {
  const hand = clone(base);
  put(hand, []);
  sign(hand, { syndications: { month: hand.meta.monthIndex, id: 1, rule: WIDE } });
  play(hand);
  const view = (s: GameState) => need(need(engine.businesses(s).cases.find((x) => x.id === 1)).syndications?.purchase);
  const looks = (s: GameState, month: number) => journal(s, month, 'loans.diligence');
  // Adverse selection (07 §15): the share of what is offered that is bad, and what a cohort bought unlooked-at carries for it.
  const known = { ...hand.programs, participations: { ...hand.programs.participations, bought: [{ lead: 'nearby:1', count: 5 }] } };
  const adverse = {
    badShare: market.lemons.share, relationship: relationshipWith(c, known, 'nearby:1'), stranger: relationshipWith(c, known, 'nearby:0'),
    uplift: { stranger: purchaseRisk(c, market.lemons.share, 0), known: purchaseRisk(c, market.lemons.share * (1 - relationshipWith(c, known, 'nearby:1')), 0) },
    byLook: market.diligence.map((level) => ({ id: level.id, cost: Math.round(level.cost * 100), catches: level.catches, uplift: purchaseRisk(c, market.lemons.share, level.catches) })),
  };
  // One signed purchase after a standard look, by hand.
  const one = clone(hand), at = one.meta.monthIndex;
  put(one, [part({ id: 700, amount: 30_000_000 })]);
  sign(one, { participationOrders: [{ offer: 700, amount: 30_000_000, diligence: 'standard' }] });
  play(one);
  const bought = need(last(one).purchase);
  const signed = { month: at, order: { offer: 700, amount: 30_000_000, diligence: 'standard' }, bought: bought.bought, diligence: bought.diligence, declined: bought.declined, judged: bought.signed, looks: looks(one, at) };
  const offers = () => [part({ id: 900, tier: 0, amount: 60_000_000 }), part({ id: 901, tier: 2, amount: 900_000_000 }), part({ id: 902, tier: 3, amount: 900_000_000 }), part({ id: 903, tier: 4, amount: 50_000_000 }),
    part({ id: 904, tier: 1, amount: 2_000_000_000, lead: 'largest:3', kind: 0 })];
  const modes = (['manual', 'policy', 'delegated'] as const).map((mode) => {
    const s = clone(hand);
    sign(s, { modes: { staffing: mode } });
    put(s, offers());
    const v = view(s), legal = legalOf(s);
    // Nothing signed: the month buys nothing, whatever the rule proposes.
    const idle = clone(s);
    play(idle);
    const unsigned = need(last(idle).purchase);
    // Signed outside the house's rule: the weakest credit at the lightest look, and a part a cent over the rule's share of the legal limit.
    const month = s.meta.monthIndex;
    sign(s, { participationOrders: [{ offer: 903, amount: 50_000_000, diligence: 'none' }, { offer: 904, amount: Math.floor(legal * v.rule.amount) + (mode === 'manual' ? 0 : 1), diligence: 'thorough' }] });
    play(s);
    const p = need(last(s).purchase);
    return { mode, legal, capital: v.facts.capital, own: v.own, inForce: v.rule, proposed: v.proposed.map((x) => ({ offer: x.offer, tier: x.tier, offered: x.offered, amount: x.amount, diligence: x.diligence, reason: x.reason })),
      unsigned: { signed: unsigned.signed.length, bought: unsigned.bought, diligence: unsigned.diligence, offersLeft: idle.programs.participations.offers.length },
      // The rule advises: it says which limit each order lies outside, and the player's own order is carried out as signed in every mode.
      outsideTheRule: { signed: p.signed.map((x) => ({ offer: x.offer, amount: x.amount, outside: x.outside })), bought: p.bought, diligence: p.diligence, looks: looks(s, month),
        told: s.businesses.events.filter((e) => e.month === month && /lies outside the purchase rule in force/.test(e.message)).map((e) => e.message) } };
  });
  return { rule: { own: WIDE, bounds: view(hand).bounds, levels: view(hand).levels }, adverse, signed, modes, authority: view(hand).authority };
}

export function windDown(led: ReturnType<typeof lead>) {
  const s = clone(led.s), credit = need(desk(s).book.credits[0]);
  sign(s, { business: { month: s.meta.monthIndex, id: 1, action: 'runoff' } });
  const exit = s.meta.monthIndex;
  ask(s, 4 * legalOf(s));
  play(s, 3);
  sign(s, { modes: { materialLoans: 'manual' }, loanActions: [{ loan: credit.loan, action: 'secure' }] });
  play(s, 1, leaving);
  play(s, 3);
  const d = desk(s);
  return { exit, completed: d.completed ?? null, status: need(s.businesses.cases[0]).status,
    months: d.history.filter((h) => h.month >= exit).map((h) => ({ month: h.month, reason: h.reason, seats: h.seats, led: h.led.length, payroll: h.payroll, cost: h.cost, collected: h.collected, remitted: h.remitted, stock: h.stock, credits: h.book.credits.length, custody: custody(s, h.month) })),
    afterDischarge: s.bank.ledger.journal.filter((e) => e.period > (d.completed ?? Infinity) && e.source.startsWith('syndications.')).length, custodyNow: Number(s.bank.ledger.balances[CUSTODY]) };
}

const METHODS = ['revenue', 'rwa'] as const;
export function rows(led: ReturnType<typeof lead>) {
  const s = clone(led.s);
  play(s, 2);
  const closes = desk(s).history;
  return (['month', 'quarter', 'ytd', 'trailing'] as const).flatMap((span) => METHODS.map((method) => {
    const report = engine.profitability(s, { span, method }), line = need(report.health.find((x) => x.name === 'syndications'));
    const months = new Set(line.monthly.map((x) => x.month)), mine = closes.filter((x) => months.has(x.month));
    return { span, method, months: line.monthly.map((x) => x.month), line: { ...line, monthly: undefined },
      desk: { fees: mine.reduce((a, x) => a + x.fee - (x.passed ?? 0) - x.partner - (x.deferred ?? []).reduce((n, y) => n + y.amount, 0) + x.skim, 0), costs: mine.reduce((a, x) => a + x.cost, 0) + (months.has(desk(s).paid) ? commitment(terms) : 0) },
      totals: { net: report.totals.net, pretax: report.totals.pretax, ftp: report.totals.ftp, allocated: report.totals.allocated, overhead: report.totals.overhead } };
  }));
}

/**
 * A funded installation: an invented bank with twelve cents of capital on the dollar of `assets`
 * opens the desk and is offered one credit a month for a year, of the largest of the study's
 * sizes its own limit lets it lead, then services them for a second year.
 */
export function installation(assets: number) {
  const s = openDesk(Math.round(assets * q.study.capital) / 100), start = s.meta.monthIndex;
  const capital = need(s.bank.capital);
  const base = { fee: q.fees[1], credits: q.study.credits[1], staff: 1, hold: q.hold.standard, stress: false };
  const d = desk(s), before = d.history.reduce((n, h) => n + h.cost, 0) + commitment(terms);
  const lineOf = (method: (typeof METHODS)[number]) => {
    const line = engine.profitability(s, { span: 'month', method }).health.find((x) => x.name === 'syndications');
    return line ? { pretax: line.pretax, shared: line.allocated + line.overhead } : { pretax: 0, shared: 0 };
  };
  const cash = Number(s.bank.ledger.balances[CASH]), headroom = Math.max(0, capital.totalCapital - Math.ceil(capital.riskWeightedAssets * q.study.capital));
  const ticket = [...q.study.tickets].reverse().find((t) => study(c, { capital: capital.totalCapital, house: 1, cash, headroom, shared: 0, setup: before }, { ...base, ticket: t }).terms.led) ?? null;
  sign(s, { syndications: { month: start, id: 1, policy: byHand(base.hold, base.fee) } });
  const months: { month: number; legal: number; led: number; placed: number; fee: number; servicingFee: number; cost: number; credits: number; stock: number; kept: number; reason: string; direct: number; allocated: number[] }[] = [];
  const cumulative = METHODS.map(() => -before), sharedCosts = METHODS.map(() => 0);
  let direct = -before, exact = true, asked = 0;
  for (let k = 0; k < 24; k++) {
    const credits = desk(s).book.credits.length;
    if (ticket !== null && k < 12) {
      ask(s, ticket);
      asked += 1;
    }
    play(s);
    const h = last(s);
    // Each credit's terms and the month's cost, from the frozen figures by hand.
    for (const x of h.led) exact &&= x.retained === Math.floor(h.legal * 0.5) && x.placed === x.asked - x.retained;
    exact &&= h.fee === h.led.reduce((n, x) => n + Math.round(x.placed * 0.005), 0) && h.cost === 1_600_000 + 900_000 + 15_000 * credits + 400_000 * Math.floor(credits / 25) && custody(s, h.month) === 0;
    direct += h.fee + h.skim - h.cost;
    const allocated = METHODS.map((method, i) => {
      const line = lineOf(method);
      sharedCosts[i] = need(sharedCosts[i]) + line.shared;
      return (cumulative[i] = need(cumulative[i]) + line.pretax);
    });
    months.push({ month: h.month, legal: h.legal, led: h.led.length, placed: h.placed, fee: h.fee, servicingFee: h.skim, cost: h.cost, credits: h.book.credits.length, stock: h.stock, kept: h.retained, reason: h.reason, direct, allocated });
  }
  // A month's shared costs as the line's rows carried them over the two years, by each way of sharing them.
  const resources = (i: number) => ({ capital: capital.totalCapital, house: 1, cash, headroom, shared: Math.round(need(sharedCosts[i]) / months.length), setup: before });
  const led = months.reduce((n, m) => n + m.led, 0);
  const conditional = ticket === null ? null : METHODS.map((method, i) => {
    const { z, bands } = agree(c, resources(i), { ...base, ticket });
    // The same credits by the study's own terms and schedule: what it expects of the two years played.
    let fees = 0, servicingFees = 0;
    months.forEach((m, k) => {
      fees += m.led * z.fee;
      for (let j = 0; j < k; j++) servicingFees += need(months[j]).led * need(z.schedule[k - j - 1]);
    });
    return { method, terms: z.terms, unit: z.unit, first: z.first, breakEven: z.breakEven, available: z.available, binding: z.binding, distance: z.distance, atOffer: z.atOffer, sustained: z.sustained, funded: z.funded, capitalNeed: z.capitalNeed, bands, expected: { fees, servicingFees } };
  });
  const actual = { fees: months.reduce((n, m) => n + m.fee, 0), servicingFees: months.reduce((n, m) => n + m.servicingFee, 0), costs: months.reduce((n, m) => n + m.cost, 0) };
  const payback = (path: number[]) => { const k = path.findLastIndex((v) => v < 0); return k + 1 < path.length ? k + 2 : null; };
  engine.load(engine.save(s));
  return { assets, equity: Math.round(assets * q.study.capital), start, capital: capital.totalCapital, legal: legalOf(s), resources: METHODS.map((method, i) => ({ method, ...resources(i) })), ticket, asked, led, setup: before, exactTermsAndCosts: exact, actual,
    paybackMonths: { direct: payback(months.map((m) => m.direct)), allocated: METHODS.map((method, i) => ({ method, months: payback(months.map((m) => need(m.allocated[i]))) })) },
    piecesKept: retainedPieces(c, s, 1).reduce((n, x) => n + x.balance, 0), conditional, months };
}

/** The same bank left to its own lending for two years: what its one funnel offers the desk unprompted. */
export function unprompted(assets: number) {
  const s = openDesk(Math.round(assets * q.study.capital) / 100), start = s.meta.monthIndex;
  sign(s, { syndications: { month: start, id: 1, policy: byHand(q.hold.standard, q.fees[1]) } });
  play(s, 24);
  const closes = desk(s).history.filter((h) => h.month >= start);
  return { months: closes.length, led: closes.reduce((n, h) => n + h.led.length, 0), placed: closes.reduce((n, h) => n + h.placed, 0), fees: closes.reduce((n, h) => n + h.fee, 0) };
}

/**
 * Of each product the desk may lead, the share of its credits by count that it would lead at a
 * hold: larger than the hold, with the agent's least share inside it and the rest no more than
 * the panel takes of one credit. From the sizes credits are drawn at (`material.json`).
 */
export function funnel(capital: number, hold: number) {
  const legal = Math.floor(capital * c.config.material.lendingLimit.shareOfCapital), limit = Math.floor(legal * hold);
  const most = Math.min(Math.floor(limit / q.skin), limit + q.panel.members * q.panel.ticket);
  const below = (cents: number, size: { median: number; sigma: number }) => normalCdf(log(cents / (size.median * 100)) / size.sigma);
  return { hold, limit, most, products: q.products.map((id) => {
    const size = need(c.config.material.sizes[id]);
    return { id, median: size.median * 100, share: Math.max(0, below(most, size) - below(limit, size)) };
  }) };
}

const BASES = ['direct', 'revenue', 'rwa'] as const;
export function economics() {
  const installations = SIZES.map(installation);
  // Shared costs three ways: none (the desk's own costs only), and as the installation's rows carried them by revenue and by risk weight.
  const sweeps = [q.hold.standard, q.hold.least].flatMap((hold) => BASES.map((basis) => {
    const out = sweep(c, (assets) => {
      const r = need(need(installations.find((x) => x.assets === assets)).resources[basis === 'rwa' ? 1 : 0]);
      return bankOf(assets, { cash: r.cash, headroom: r.headroom, shared: basis === 'direct' ? 0 : r.shared, setup: r.setup });
    }, hold);
    return { hold, basis, ...out };
  }));
  // The base case of each bank and credit: the house's fee, twelve credits offered a year, one seat, ordinary markets.
  const base = sweeps.map(({ hold, basis, rows }) => ({ hold, basis, cases: rows.filter((x) => x.x.fee === q.fees[1] && x.x.credits === PACES[1] && x.x.staff === 1 && !x.x.stress)
    .map((x) => ({ assets: x.assets, ticket: x.x.ticket, led: x.terms.led ? { kept: x.retained, placed: x.placed } : x.terms.reason, unit: x.unit, available: x.available, binding: x.binding, firstCredits: x.first, breakEvenPlaced: x.breakEven,
      distance: x.distance, atOffer: x.atOffer, paybackMonths: x.sustained, funded: x.funded, bands: x.bands })) }));
  const funnels = SIZES.map((assets) => ({ assets, capital: Math.round(assets * q.study.capital), unprompted: unprompted(assets), byHold: [q.hold.standard, q.hold.least].map((hold) => funnel(Math.round(assets * q.study.capital), hold)) }));
  return { bands: BANDS, sizes: SIZES, tickets: TICKETS, advice: q.advice, installations, base, funnels, sweeps };
}

export function example() {
  const led = lead(), h = need(desk(led.s).history.find((x) => x.month === led.month)), credit = need(h.book.credits[0]);
  const piece = need(retainedPieces(c, led.s, 1)[0]);
  const staffed = openDesk();
  return {
    timing: timing(),
    led: { month: led.month, legal: led.legal, house: h.house, hold: h.policy.hold, feeRate: h.policy.fee, asked: led.asked, retained: credit.retained, placed: credit.placed, parts: credit.parts, room: h.room, capacity: h.capacity, slots: h.slots,
      agentFee: h.fee, onPieceKept: 0, feeIncome: -Number(periodRecord(led.s.bank.ledger, led.month).activity[FEES]), custody: custody(led.s, led.month), cost: h.cost, journal: journal(led.s, led.month),
      piece: { balance: piece.balance, allowance: piece.acl, riskWeight: piece.weight, riskWeighted: piece.rwa, legalToday: piece.legal, use: piece.use } },
    boundary: boundary(staffed),
    servicing: servicing(led),
    default: defaulted(led),
    workout: workout(staffed),
    purchases: purchases(staffed),
    windDown: windDown(led),
    profitability: rows(led),
    study: economics(),
  };
}
