/**
 * How far each business at work is from covering its costs, in one shape for every family (Stage 35, D2; 12_business_lines.md §6):
 * what it does now, the volume at which it would first pay, and the most its people can carry. The study is its family's own, on
 * the business's own figures as its last month left them: its people, its price, its mix, and the part of the bank's common costs
 * it bore, shared as they are now. A family whose view studies a business at work is asked for that; of the rest the study that
 * told it before its launch (`line-studies.ts`) is asked again with what the business has become. What those two may differ in is
 * therefore the business, never the sums. A read model: nothing in the month reads this file.
 */
import { bankingLine, processingLine, type BusinessCase, type TreasuryModule } from '@denovo/config';
import { MONTHS_PER_YEAR as YEAR } from '../core/time';
import type { EngineParts } from '../game/month/parts';
import type { GameState } from '../game/state';
import { economics as studyPool } from './abs-economics';
import { studyIssues, studyMandates } from './capital-markets-economics';
import { invested } from './community-book';
import { holderOf } from './community';
import { studyCommunity } from './community-economics';
import { openingPaid } from './companies';
import { servicesQuote } from './data-services-economics';
import { deskEconomics } from './economics';
import { policiesOf } from './insurer-book';
import { studyInsurer } from './insurer-economics';
import { kept } from './kept';
import { leaseQuote } from './lease-economics';
import { eachOf, middle, POOLED, resources, type Measure, type Volume } from './line-studies';
import { mortgageQuote } from './mortgage-economics';
import { isParent, profile } from './powers';
import { allocate, unpack } from './profit';
import { sweep as studySba } from './sba-economics';
import { servicingEconomics } from './servicing-economics';
import { hostOf, standing } from './standing';
import { study as studySwaps } from './swap-economics';
import { study as studySyndications } from './syndication-economics';
import { studyTitleCompany } from './title-company-economics';
import { moduleStudy } from './treasury-economics';
import { capitalOf } from './capital-markets';
import { issuesCounted, type IssuesCounted } from './issue-room';

/**
 * Why no volume is given: the business has not closed a month yet; it is closing; nobody can serve customers there now (its people
 * are still to come, or something stops it); it serves nobody now, and its study goes by what those it serves pay, or it costs
 * nothing while it does nothing; nothing its people can carry pays; or nobody can say.
 */
export type NoBreakEven = 'early' | 'closing' | 'idle' | 'empty' | 'never' | 'unknown';
export interface BreakEvenRow {
  readonly id: number;
  readonly line: string;
  /** The business whose desk it is part of, by its number. */
  readonly host: number | null;
  /** Null where there is nothing to count yet. */
  readonly measure: Measure | null;
  readonly now: Volume | null;
  /** Whether what it does now covers its costs. One that does nothing covers none. */
  readonly reached: boolean;
  /** Where that begins: the nearest volume beyond what it does now, or, once reached, the one it has passed. */
  readonly at: Volume | null;
  /** How much more it must do; nothing once it is reached. Null where no volume is given. */
  readonly distance: Volume | null;
  /** The most its people can carry. */
  readonly most: Volume | null;
  readonly why: NoBreakEven | null;
  /** For a volume that is a pace, the closes it is taken from, up to a year of them: put at a year's pace, or a month's for one counted by the month. Null for one that is counted as it stands. */
  readonly over: number | null;
  /** Whether its part of the bank's common costs is in it. */
  readonly common: boolean;
  /** For a desk that buys whole issues: the issues it is counted in, beside what its signer's capital carries now. */
  readonly counted?: IssuesCounted;
}

/** A volume at which the year turns, and whether it turns to a gain. */
interface Turn { readonly at: number; readonly up: boolean }
/** What a family's study says of a business as it stands. `reached`: the family's own answer, where it gives one. */
interface Found {
  readonly measure: Measure;
  readonly now: number;
  readonly turns: readonly Turn[];
  readonly most: number | null;
  /** The money behind one of what is counted, cents; null where there is none, and `whole` where the volume is money itself. */
  readonly each: number | null;
  readonly whole?: boolean;
  readonly reached?: boolean;
  readonly idle?: boolean;
  readonly empty?: boolean;
  readonly over?: number;
  readonly common?: boolean;
  readonly counted?: IssuesCounted;
}
const from = (xs: readonly { readonly n: number; readonly after: number }[]): Turn[] => xs.map(({ n, after }) => ({ at: n, up: after >= 0 }));
/** Turns told by their places alone: a year begins with a loss, and changes sign at each. */
const alternate = (xs: readonly number[]): Turn[] => xs.map((at, i) => ({ at, up: i % 2 === 0 }));

function rowOf(b: Pick<BusinessCase, 'id' | 'terms'>, host: number | null, { measure, now, turns, most, each, whole, idle, empty, over, common = true, counted, ...x }: Found): BreakEvenRow {
  const volume = (n: number): Volume => ({ count: whole ? null : n, cents: whole ? Math.round(n) : each === null ? null : Math.round(n * each) });
  const passed = turns.findLast((turn) => turn.at <= now);
  const covers = x.reached ?? (passed ? passed.up : turns[0] ? !turns[0].up : false);
  // One that costs nothing while it does nothing (a partner's desk that has made no loan) has covered no costs: it has no customers.
  const reached = covers && now > 0, none = empty || (covers && !reached);
  const at = reached ? (passed?.up ? passed.at : null) : (turns.find((turn) => turn.up && turn.at > now)?.at ?? null);
  return {
    id: b.id, line: b.terms.line, host, measure, now: volume(now), reached, at: at === null ? null : volume(at),
    distance: reached ? volume(0) : at === null ? null : volume(at - now),
    most: most === null ? null : volume(most), why: reached || at !== null ? null : none ? 'empty' : idle || most === 0 ? 'idle' : 'never', over: over ?? null, common, ...(counted ? { counted } : {}),
  };
}
const sum = <T>(xs: readonly T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0);
/** A year's pace, from as many closes as there are of the last twelve. */
const pace = (n: number, closes: number) => Math.floor((n * YEAR) / Math.max(1, closes));

/** The family's study of one business that has closed a month. Null where nobody can tell. */
function studyOf(parts: EngineParts, s: GameState, b: BusinessCase, host: BusinessCase | undefined): Found | null {
  const { catalog: c } = parts, q = c.config, { terms: t, id } = b, { line, route } = t, books = s.entityBooks;
  const last = <T extends { readonly id: number; readonly history: readonly unknown[] }>(all: readonly T[] | undefined): T | undefined => all?.find((one) => one.id === id && one.history.length > 0);
  if (host) {
    const desk = books?.services?.desks.find((one) => one.id === host.id), h = desk?.history.at(-1);
    // A service of the trust department has no people or clients apart from it.
    if (host.terms.trust) return h ? studyOf(parts, s, host, undefined) : null;
    const use = h?.treasury?.uses.find((one) => one.name === line);
    const { units } = line === 'integratedPayables' ? q.treasury.payables : q.treasury.modules[line as Exclude<TreasuryModule, 'integratedPayables'>];
    if (!h) return null;
    const x = moduleStudy(c, line as TreasuryModule, { share: route.mode === 'partner' ? route.bankShare : 1, capacity: h.limit }, false);
    return { measure: 'moduleCustomers', now: Math.floor((use?.units ?? 0) / units), turns: from(x.crossings.map((k) => ({ n: k.volume, after: k.after }))), most: x.capacity, each: null, common: false };
  }
  // The business's own part of the bank's common costs in its last month: beside a company its line's row at the bank has it.
  const close = s.management.history.at(-1);
  const shared = close ? sum(allocate(unpack(c, close), close.method).filter((f) => f.entity === 1 && f.product === 'business.' + id), (f) => f.allocated + f.overhead) : 0;
  const bank = resources(c, s, profile(c, line)), share = route.mode === 'partner' ? { share: route.bankShare } : {};

  const desk = last(books?.services?.desks), pool = desk && POOLED[desk.pool];
  if (desk && pool) {
    const told = deskEconomics(c, s, desk), h = desk.history.at(-1);
    const curve = told?.curves.find((x) => x.price === h?.price && x.cost === 1);
    if (!curve || !h) return null;
    const total = h.trust?.total ?? h.wealth?.total, { unit } = t.trust ? q.trust.team : q.service.pools[desk.pool];
    const each = t.trust || t.wealth ? (total !== undefined && h.stock > 0 ? total / h.stock : unit * 100) : eachOf(c, line, t);
    return {
      measure: t.trust ? 'departmentAssets' : pool, now: curve.current, turns: from(curve.crossings.map((k) => ({ n: k.volume, after: k.after }))), most: curve.capacity, each,
      reached: curve.distance === 0, empty: t.trust ? !h.stock : !!h.treasury && !h.done, idle: curve.capacity === 0 || ('available' in curve && curve.available === false),
    };
  }
  const lender = last(s.mortgages);
  if (lender) {
    const x = mortgageQuote(c, s, b, lender)?.curves.find((y) => y.margin === q.mortgage.prices[1] && !y.stress);
    return x ? { measure: 'homeLoans', now: x.current.files, turns: from(x.crossings), most: x.limit, each: q.mortgage.ticket, reached: x.distance === 0 } : null;
  }
  const servicer = last(books?.servicing);
  if (servicer) {
    const x = servicingEconomics(c, s, b, servicer).curves.find((y) => y.price === q.servicing.prices[1] && !y.stress);
    return x ? { measure: 'servicedLoans', now: x.current, turns: from(x.crossings), most: x.capacity, each: q.servicing.ticket } : null;
  }
  const guaranteed = last(books?.sba);
  if (guaranteed) {
    const h = guaranteed.history.at(-1), nearest = (xs: readonly number[], to: number) => xs.reduce((a, x) => (Math.abs(x - to) < Math.abs(a - to) ? x : a));
    const sold = nearest(q.sba.shares, h?.share ?? middle(q.sba.shares)), fee = nearest([q.sba.minimum, q.sba.maximum], h?.fee ?? q.sba.minimum);
    // Its year's part of the common costs, as its own view has it: its loans bear them, which are the line's and not one desk's.
    const rows = guaranteed.history.slice(-YEAR), closes = rows.flatMap((one) => s.management.history[one.month] ?? []);
    const borne = sum(closes, (one) => sum(allocate(unpack(c, one), one.method).filter((f) => f.entity === 1 && f.line === 'sba'), (f) => f.allocated + f.overhead));
    const x = studySba(c, b, guaranteed, closes.length > 0 ? Math.round((YEAR / rows.length) * borne) : undefined).find((y) => y.price === q.sba.prices[1] && y.share === sold && y.fee === fee && !y.stress);
    return x ? { measure: 'guaranteedLoans', now: Math.floor(sum(rows, (one) => one.files)), turns: from(x.crossings), most: x.capacity, each: q.sba.ticket, reached: x.distance === 0 } : null;
  }
  const lessor = last(books?.leases);
  if (lessor) {
    const x = leaseQuote(c, s, b, lessor)?.methods.find((one) => one.method === s.management.method)?.curves.find((y) => y.price === 'standard' && !y.stress);
    return x ? { measure: 'leases', now: x.current, turns: from(x.crossings.map((k) => ({ n: k.volume, after: k.after }))), most: x.capacity, each: Number(t.lease?.ticket), reached: x.distance === 0 } : null;
  }
  const seller = last(books?.trusts);
  if (seller) {
    const rows = seller.history.slice(-YEAR), sold = sum(rows, (h) => h.placed?.tape.t.amount ?? 0), { study, capacity } = q.securitization;
    const kind = seller.history.findLast((h) => h.placed)?.placed?.tape.t.kind ?? 'auto', most = Math.max(seller.seats, 1) * capacity;
    const turns = kept(q, 'securitization.now', [kind, most, share, shared], () => studyPool(q.securitization, kind, middle(study.coupon), 1, { cash: Infinity, capital: Infinity, setup: 0, shared, collateral: Infinity, physical: most, policy: most }, { paths: false, ...share })
      .crossings.filter((k) => k.hi.amount <= most).map((k) => ({ at: k.hi.amount, up: k.hi.net >= 0 })));
    return { measure: 'poolSales', now: pace(sold, rows.length), turns, most, each: null, whole: true, idle: !seller.seats, over: rows.length };
  }
  const swaps = last(books?.swaps);
  if (swaps) {
    const rows = swaps.history.slice(-YEAR), { study } = q.swaps, signed = rows.flatMap((h) => h.book.pairs.filter((x) => x.client.opened === h.month));
    const ticket = signed.length > 0 ? Math.round(sum(signed, (x) => x.client.notional) / signed.length) : Number(middle(study.tickets));
    const x = studySwaps(c, { ...bank, capital: bank.headroom, shared, setup: 0, eligible: Math.floor(study.demand * bank.assets) }, { staff: Math.max(swaps.seats, 1), ticket, fee: swaps.policy.fee, ask: middle(study.costs), stress: 1, ...share }, s.rates);
    return { measure: 'swaps', now: pace(signed.length, rows.length), turns: x.crossings.map((k) => ({ at: k.to.count, up: k.to.annual >= 0 })), most: Math.min(x.bounds.physical, x.bounds.annualCapacity), each: ticket, idle: !swaps.seats, over: rows.length };
  }
  const agent = last(books?.syndications);
  if (agent) {
    const rows = agent.history.slice(-YEAR), led = rows.flatMap((h) => h.led), { study } = q.syndications;
    const at = (ticket: number) => studySyndications(c, { capital: bank.capital, house: 1, cash: bank.cash, headroom: bank.headroom, shared, setup: 0 }, { ticket, fee: agent.policy.fee, credits: middle(study.credits), staff: Math.max(agent.seats, 1), hold: agent.policy.hold, stress: false, ...share });
    // Its own middle size; where it has led nothing, the study's, or one this bank could lead.
    const ticket = led.length > 0 ? Math.round(sum(led, (one) => one.asked) / led.length) : ([middle(study.tickets), ...study.tickets].find((one) => at(one).terms.led) ?? middle(study.tickets)), x = at(ticket);
    return { measure: 'ledCredits', now: pace(led.length, rows.length), turns: x.crossings.map((k) => ({ at: k.to.count, up: k.to.annual >= 0 })), most: x.physical, each: x.placed, idle: !agent.seats, over: rows.length };
  }
  const underwriter = last(books?.underwriters);
  if (underwriter) {
    const rows = underwriter.history.slice(-YEAR), deals = rows.flatMap((h) => h.deals), banking = line === bankingLine, bankers = Math.max(underwriter.seats, 1);
    const own = { capital: bank.capital, cash: bank.cash, headroom: bank.headroom, shared, setup: 0, funding: isParent(profile(c, line)) ? 0 : s.rates.sofr, rates: s.rates };
    const { study } = q.capitalMarkets, mean = (f: (deal: (typeof deals)[number]) => number, none: number) => (deals.length > 0 ? sum(deals, f) / deals.length : none);
    const ticket = Math.round(mean((x) => x.mandate.par, middle(study.tickets))), spread = mean((x) => x.mandate.spread, middle(study.spreads));
    const x = kept(q, 'underwriting.now', [line, bankers, share, own, ticket, spread], () => {
      const { curve, crossings, bounds, unit } = banking ? studyMandates(c, own, { mandates: middle(q.investmentBank.study.mandates), fees: middle(q.investmentBank.study.fees), unsold: middle(q.investmentBank.study.unsold), bankers, stress: false, ...share })
        : studyIssues(c, own, { ticket, spread, unsold: middle(study.unsold), bankers, stress: false, ...share });
      return { turns: crossings.map((n) => ({ at: n, up: Number(curve[n]) >= 0 })), most: bounds.team, fee: unit.fee };
    });
    return { measure: banking ? 'mandates' : 'bondIssues', now: pace(deals.length, rows.length), turns: x.turns, most: x.most, each: banking ? x.fee : ticket * (share.share ?? 1), idle: !underwriter.seats, over: rows.length, counted: issuesCounted(c, t, ticket, capitalOf(c, s, id), profile(c, line).entity !== 'bank') };
  }
  const insurer = last(books?.insurers);
  if (insurer) {
    const { book } = insurer, changing = book?.rate ?? books?.services?.markets.find((market) => market.pool === 'insurance')?.rate;
    if (changing === undefined || !book) return null;
    const { study } = q.insurer, teams = Math.max(insurer.seats, 1), price = insurer.history.at(-1)?.work?.price ?? 'standard';
    const x = kept(q, 'insurer.now', [s.rates, changing, teams, price, share, shared, bank.headroom], () => {
      const { curve, crossings, bounds, unit } = studyInsurer(c, { cash: bank.cash, headroom: bank.headroom, shared, setup: 0, changing: YEAR * changing, rates: s.rates }, { price, volume: 1, storms: middle(study.storms) as [number, number], teams, stress: false, ...share });
      return { turns: crossings.map((n) => ({ at: n, up: Number(curve[n / study.step]) >= 0 })), most: bounds.team, premium: unit.premium };
    });
    return { measure: 'policies', now: Math.floor(policiesOf(q, sum([...book.outside, ...book.agency], (one) => one.base))), turns: x.turns, most: x.most, each: x.premium, idle: !insurer.seats };
  }
  const developer = last(books?.communities);
  if (developer) {
    const held = developer.history.at(-1)?.book ?? [], { study } = q.community, funds = invested(held), of = (kind: 'loan' | 'deposit') => sum(held.filter((x) => x.kind === kind), (x) => x.balance);
    const x = kept(q, 'community.now', [bank.assets, share, shared, s.rates], () => studyCommunity(c, { assets: bank.assets, shared, setup: 0, rates: s.rates }, { price: middle(study.prices), volume: middle(study.volumes), partner: share.share !== undefined, stress: false }));
    // The study counts one kind of holding at a time: the one the desk has most of, and where it has none, shares of funds, which only a desk of the bank's own may buy, or loans.
    const kinds = [
      ...(holderOf(t.line) === 'bank' ? [{ measure: 'communityFunds' as const, now: funds, first: x.breakEven, most: Math.floor(x.bounds.team) }] : []),
      { measure: 'communityLoans' as const, now: of('loan'), first: x.loans.breakEven, most: null },
      { measure: 'communityDeposits' as const, now: of('deposit'), first: x.deposits.breakEven, most: null },
    ];
    const { measure, now, first, most } = kinds.reduce((a, one) => (one.now > a.now ? one : a));
    return { measure, now, turns: first === null || (most !== null && first > most) ? [] : [{ at: first, up: true }], most, each: null, whole: true, idle: !developer.seats };
  }
  const closer = last(books?.titleCompanies);
  if (closer) {
    const rows = closer.history.slice(-YEAR), h = rows.at(-1), sells = !!t.titleCompany?.insurer, [buying, refinanced] = [0, 1].map((k) => sum(rows, (one) => Number(one.closed[k]))) as [number, number], files = buying + refinanced;
    const x = studyTitleCompany(c, { shared, setup: 0, cash: bank.cash }, { files: files / rows.length, refi: files > 0 ? refinanced / files : (q.titleCompany.study.refi[0] ?? 0), price: h?.price ?? 'standard', sells, stress: false, ...share });
    // It hires closers as its files ask for them.
    return { measure: 'closings', now: Math.floor(files / rows.length), turns: x.crossings.map((k) => ({ at: k.to, up: k.up })), most: share.share === undefined ? q.titleCompany.study.most : q.titleCompany.partner, each: q.mortgage.ticket, idle: !closer.seats && share.share === undefined, over: rows.length };
  }
  const processor = line === processingLine ? last(books?.dataServices) : undefined;
  if (processor) {
    const x = servicesQuote(parts, s, b, processor).cases.find((y) => y.x.price === middle(q.dataServices.study.prices) && !y.x.stress), h = processor.history.at(-1);
    return x && h ? { measure: 'hostedAccounts', now: h.accounts, turns: alternate(x.crossings), most: q.dataServices.study.steps * q.dataServices.platform.accounts, each: null, idle: !h.book.people } : null;
  }
  return null;
}

/** Every business of the bank and its group that is not over, each by its number. */
export function breakEvens(parts: EngineParts, s: GameState): BreakEvenRow[] {
  const { catalog: c } = parts;
  return s.businesses.cases.flatMap((b): BreakEvenRow[] => {
    if (['refused', 'cancelled'].includes(b.status) || standing(c, null, s, b).finished) return [];
    const host = hostOf(c, s, b);
    const none = (why: NoBreakEven): BreakEvenRow[] => [{ id: b.id, line: b.terms.line, host: host?.id ?? null, measure: null, now: null, reached: false, at: null, distance: null, most: null, why, over: null, common: false }];
    if (b.status === 'runoff') return none('closing');
    if (!openingPaid(s, b)) return none('early');
    // A service grows no more once the desk that has it winds down.
    if (host?.status === 'runoff') return none('closing');
    const found = studyOf(parts, s, b, host);
    return found ? [rowOf(b, host?.id ?? null, found)] : none(standing(c, null, s, b).close ? 'unknown' : 'early');
  });
}
