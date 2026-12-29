/**
 * Long games with businesses at work, for GitHub's machines (Phase 9, Stage 36, unit B): `tsx bin/long-play.ts <game> [months]`.
 * Every month the engine's invariants and the reckoning of `own-books.ts` hold; in chosen months a save opens as the same game and goes on as
 * it does; in chosen years a forecast from the bounded packet is the forecast from the whole game. A line that begins with PLAY tells how it
 * goes, one that begins with BAD names a fault, and a fault ends in an exit code of 1. The figures are as shipped unless a game says otherwise.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bankConfig, ENFORCEMENT_ACTIONS, PLATFORMS, PLATFORM_TIERS, type BankConfig, type BusinessTerms, type EntityOrder } from '@denovo/config';
import { banksFileSchema, bankSeedsMetaSchema, creditUnionsFileSchema, decodeColumns, depositModelsFileSchema, depositTamMetaSchema, geoIndexSchema, geoStatesSchema, loanFeeTamMetaSchema, loanFootprintMetaSchema, macroInitialStateSchema, regionalMetaSchema } from '@denovo/data-schema';
import { createEngine, money, type DecisionPatch, type EngineAssets, type GameState } from '../src/index';
import { ledgerBalance } from '../src/bank/bank';
import { PAYING } from '../src/bank/material';
import { deskAt } from '../src/businesses/companies';
import { endsIn } from '../src/businesses/agreement';
import { exposure } from '../src/businesses/powers';
import { OFFICE, propertyConfig } from '../test/syndication-fixture';
import { lockTermPipeline, participantIndustry } from '../test/syndication-funding';
import { bench as communityBench, desk as communityDesk, last as communityLast, takes } from './community';
import { companyBench, lineOf } from './company-lines';
import { route as swapRoute, swap } from './customer-derivatives';
import { bench as servicesBench, desk as servicesDesk, last as servicesLast, paper, today, bounds as servicesBounds } from './data-services';
import { lease, route as leaseRoute } from './equipment';
import { incomeAssets } from './income-assets';
import { house, terms as insurerTerms } from './insurer';
import { agency, marketAssets, marketBench, stormAssets, writing } from './insurer-market';
import { ownBooks } from './own-books';

type Engine = ReturnType<typeof createEngine>;
type Money = EntityOrder['action'];
const [, , game = '', length] = process.argv;
let bad = 0;
const BAD = (text: string) => { if (bad++ < 40) console.log(`BAD ${game} ${text}`); };
const SAY = (text: string) => console.log(`PLAY ${game} ${text}`);
const millions = (cents: number) => `$${(cents / 1e8).toFixed(1)}M`;
const took = (f: () => unknown) => { const t = performance.now(); f(); return performance.now() - t; };
const middle = (xs: readonly number[]) => xs.slice().sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
const cents = (s: GameState, id: number) => s.entityBooks?.children.find((x) => x.scope === id);
/** Repeatable chance for a player who does things at random. */
function dice(seed: number) {
  let z = seed * 7919 + 17;
  return () => (z = (z * 48271) % 2147483647) / 2147483647;
}

export interface Game {
  readonly engine: Engine;
  readonly config: BankConfig;
  readonly s: GameState;
  readonly months: number;
  /** What the player signs before the month is played; what it returns is undone after it (odds raised for one month). */
  orders(s: GameState): (() => void) | undefined;
  /** Whether the month's shock was set in the state by hand: no game stands so between two months, and a save of it is rightly refused. */
  byHand?(): boolean;
  /** What the game itself must show of the month just closed. */
  after?(s: GameState): void;
  /** Saves are opened and played on beside the game every so many months. */
  readonly saves: number;
  /** At the ends of these months a packet's forecast is set beside the whole game's, and the times and sizes are taken. */
  readonly packets: readonly number[];
  tell(s: GameState): string;
}

function follow({ engine, config, s, months, orders, byHand, after, saves, packets, tell }: Game) {
  const own = ownBooks(engine, config, s), times: number[] = [], { budgets } = config.game;
  try {
    while (s.meta.monthIndex < months && s.status === 'active') {
      const month = s.meta.monthIndex;
      const undo = orders(s);
      try {
        const twin = (month + 1) % saves === 0 ? (byHand?.() ? structuredClone(s) : engine.load(engine.save(s))) : null;
        times.push(took(() => engine.advanceMonth(s)));
        for (const fault of own.close(s)) BAD(fault);
        if (twin) {
          engine.advanceMonth(twin);
          if (engine.hash(twin) !== engine.hash(s)) BAD(`month ${month}: a save goes on differently`);
          if (engine.hash(engine.load(engine.save(s))) !== engine.hash(s)) BAD(`month ${month}: a save opens as another game`);
        }
      } finally { undo?.(); }
      after?.(s);
      const now = month + 1;
      if (packets.includes(now)) packet(engine, s, now, times, budgets);
      if (now % 12 === 0 || now === months) SAY(`month ${now}: assets ${millions(s.summaries.at(-1)?.totalAssets ?? 0)}, equity ${millions(own.group.equity)}, ${tell(s)}, ${bad} bad`);
      if (bad >= 40) break;
    }
  } catch (e) { BAD(`month ${s.meta.monthIndex}: ${String((e as Error).stack).slice(0, 900)}`); }
  if (s.status !== 'active') SAY(`ended in month ${s.meta.monthIndex}: ${s.status} ${JSON.stringify(s.failure)}`);
  SAY(`done: ${s.meta.monthIndex} of ${months} months, ${s.status}, ${bad} bad`);
}

function packet(engine: Engine, s: GameState, now: number, times: readonly number[], budgets: BankConfig['game']['budgets']) {
  const before = engine.hash(s), bytes = engine.forecastPacket(s), small = engine.loadForecast(bytes), save = engine.save(s);
  const full = engine.forecast(s, { months: budgets.forecastMonths });
  if (JSON.stringify(engine.forecast(small, { months: budgets.forecastMonths })) !== JSON.stringify(full)) BAD(`month ${now}: the packet forecasts another future`);
  if (engine.hash(s) !== before) BAD(`month ${now}: a forecast moved the game`);
  const ahead = middle(Array.from({ length: 5 }, () => took(() => engine.forecast(s, { months: budgets.forecastMonths })))), opens = middle(Array.from({ length: 3 }, () => took(() => engine.load(save)))), saves = middle(Array.from({ length: 3 }, () => took(() => engine.save(s))));
  const lately = times.slice(-24), led = JSON.stringify(s.entityBooks?.syndications ?? '').length - 2;
  SAY(`year ${now / 12}: a month ${middle(lately).toFixed(0)} ms, the slowest of 24 ${Math.max(...lately).toFixed(0)} (budget ${budgets.monthMs}); a forecast of ${budgets.forecastMonths} months ${ahead.toFixed(0)} ms (budget ${budgets.forecastMs}); the save ${(save.length / 1e6).toFixed(2)} MB (budget ${budgets.saveBytes / 1e6}), written in ${saves.toFixed(0)} ms, opened in ${opens.toFixed(0)} ms; the packet ${(bytes.length / 1e6).toFixed(2)} MB; ${openCredits(s)} credit years open${led ? `; the record of the syndications desk ${(led / 1e6).toFixed(2)} MB, unpacked` : ''}`);
  if (save.length > budgets.saveBytes) BAD(`month ${now}: the save is ${save.length} bytes, over its budget`);
}
const openCredits = (s: GameState) => (s.bank.tax.credits?.rows ?? []).filter((r) => r.earned - r.used - r.now - r.lost - r.expired > 0).length;

/** The supplied data, as the app reads it. */
function supplied(): EngineAssets & { readonly markets: NonNullable<EngineAssets['markets']> } {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../apps/web/public/data');
  if (!existsSync(`${root}/current.json`)) throw Error(`No supplied data under ${root}`);
  const { dataVersion } = JSON.parse(readFileSync(`${root}/current.json`, 'utf8')) as { dataVersion: string };
  const bytes = (path: string) => readFileSync(`${root}/${path}`);
  const read = (path: string): unknown => JSON.parse(bytes(path).toString('utf8'));
  const of = (path: string) => read(`${dataVersion}/${path}`), table = (path: string) => decodeColumns(bytes(`${dataVersion}/${path}`));
  const deposits = depositTamMetaSchema.parse(of('markets/deposit-tam.json')), loans = loanFeeTamMetaSchema.parse(of('markets/loan-fee-tam.json')), footprint = loanFootprintMetaSchema.parse(of('institutions/loan-footprint.json'));
  const regional = regionalMetaSchema.parse(of('markets/regional.json')), seeds = bankSeedsMetaSchema.parse(of('institutions/seeds.json'));
  return {
    dataVersion,
    macro: macroInitialStateSchema.parse(of('macro/initial-state.json')),
    regional: { meta: regional, table: table(`markets/${regional.file}`) },
    industry: { banks: banksFileSchema.parse(of('institutions/banks.json')), seeds: { meta: seeds, table: table(`institutions/${seeds.file}`) } },
    markets: {
      geo: geoIndexSchema.parse(of('geo/geo-index.json')), states: geoStatesSchema.parse(of('geo/states.json')), branches: table('institutions/branches.bin'),
      depositModels: depositModelsFileSchema.parse(of('institutions/deposit-models.json')), creditUnions: creditUnionsFileSchema.parse(of('institutions/credit-unions.json')),
      depositTam: { meta: deposits, table: table(`markets/${deposits.file}`) }, loanTam: { meta: loans, table: table(`markets/${loans.file}`) }, loanFootprint: { meta: footprint, table: table(`institutions/${footprint.file}`) },
      ...incomeAssets(read, bytes, dataVersion),
    },
  } as EngineAssets & { readonly markets: NonNullable<EngineAssets['markets']> };
}

interface Line { readonly id: string; readonly terms: BusinessTerms; readonly capital: number }
interface Held extends Line { left: number; id_?: number; /** Money signed for last month: whether it was settled is read from the company's own record. */ asked?: { action: Money; amount: number } | undefined }
/**
 * A player who wants these lines and keeps them: each is launched, funded as the board allows, set up, renewed and restarted, and given more where
 * its cash runs low. Whatever is refused is asked again another month.
 */
function player(engine: Engine, lines: readonly Line[], { every = 1, distribute = true }: { every?: number; distribute?: boolean } = {}) {
  const mine: Held[] = lines.map((x) => ({ ...x, left: x.capital }));
  const give = (s: GameState, patch: DecisionPatch) => engine.submitDecisions(s, patch).ok;
  const cash = (s: GameState, id: number) => { const x = cents(s, id); return x ? ledgerBalance(engine.catalog, x.ledger, engine.catalog.roles.cash) : 0; };
  const caseOf = (s: GameState, x: Held) => s.businesses.cases.find((b) => b.id === x.id_);
  function month(s: GameState) {
    const at = s.meta.monthIndex, orders: EntityOrder[] = [];
    mine.forEach((x, i) => {
      if (x.id_ !== undefined || at % every !== i % every) return;
      const id = s.businesses.next;
      if (give(s, { business: { id, month: at, action: 'launch', terms: today(s, x.terms) } })) x.id_ = id;
    });
    const add = (id: number, action: Money, amount: number) => {
      const next = [...orders, { id, month: at, action, amount }], ok = give(structuredClone({ ...s, bank: s.bank }), { entityOrders: next });
      if (ok) orders.push({ id, month: at, action, amount });
      return ok;
    };
    for (const x of mine) {
      const b = caseOf(s, x);
      if (!b) continue;
      // Once nothing is left of a business that was wound down, its line is open again and a new one is asked for: the group's second of the kind.
      if (b.status === 'runoff') {
        const id = s.businesses.next, terms = today(s, x.terms), again = terms.insurer ? { ...terms, insurer: { ...terms.insurer, company: `Example Insurance ${id}` } } : terms;
        if (give(s, { business: { id, month: at, action: 'launch', terms: again } })) { x.id_ = id; x.left = x.capital; x.asked = undefined; }
        else if (cents(s, b.id) && s.entityBooks?.insurers?.find((d) => d.id === b.id)?.history.at(-1)?.unpaid) add(b.id, 'capitalize', 50_000_000);
        continue;
      }
      if (b.status === 'refused' || b.status === 'cancelled') { delete x.id_; x.left = x.capital; x.asked = undefined; continue; }
      if (b.status === 'expired') give(s, { business: { id: b.id, month: at, action: 'renew' } });
      if (b.status === 'suspended') give(s, { business: { id: b.id, month: at, action: 'restart' } });
      // Its agreement is renewed a year before it ends.
      const ends = endsIn(b);
      if (ends !== undefined && ends !== null && ends - at < 12 && at % 3 === 0) give(s, { business: { id: b.id, month: at, action: 'extend', company: null, expires: at + 120, accepted: true } } as DecisionPatch);
      const child = cents(s, b.id), owned = x.capital > 0;
      const opened = owned ? child !== undefined && child.committed !== null : deskAt(s.entityBooks, b.id) !== undefined;
      if (x.asked?.action === 'capitalize' && child?.history.at(-1)?.order?.amount === x.asked.amount) x.left -= Math.min(x.left, x.asked.amount);
      x.asked = undefined;
      if (b.status !== 'effective' && b.status !== 'suspended') continue;
      if (owned && x.left > 0) { const n = [x.left, 3e8, 1e8, 3e7].find((v) => v <= x.left && add(b.id, 'capitalize', v)); if (n) x.asked = { action: 'capitalize', amount: n }; } else if (!opened) add(b.id, 'commit', exposure(b.terms.route)); else if (child && cash(s, b.id) < 0.25 * x.capital) [0.5, 0.2, 0.05].find((v) => add(b.id, 'capitalize', Math.round(v * x.capital)));
      else if (child && distribute && at % 12 === 11) {
        const most = engine.businesses(s).cases.find((z) => z.id === b.id)?.entity?.distributionCeiling ?? 0;
        if (most > 0) add(b.id, 'distribute', most);
      }
    }
    if (orders.length) give(s, { entityOrders: orders });
  }
  return { mine, month, give, cash, caseOf, tell: (s: GameState) => mine.map((x) => `${x.id} ${caseOf(s, x)?.status ?? 'none'}${x.id_ !== undefined && deskAt(s.entityBooks, x.id_) ? '*' : ''}`).join(', ') || 'no lines' };
}
/** The bank asks to be a guaranteed lender, and offers the loans once it is one. */
function guaranteed(s: GameState, give: (s: GameState, patch: DecisionPatch) => boolean) {
  if (s.meta.monthIndex % 3 === 0 && s.meta.monthIndex < 48) { give(s, { approvals: ['sbaLender'] }); give(s, { modes: { loanPricing: 'manual' }, loanOffered: { sba_7a: true } }); }
}
/** What a syndications desk and a guaranteed lending desk are told once each is there: both lead, sell and are never let run out. */
function lenders(s: GameState, give: (s: GameState, patch: DecisionPatch) => boolean, hold = 0.5) {
  const month = s.meta.monthIndex;
  for (const d of s.entityBooks?.syndications ?? []) {
    if ((!d.policy.lead || d.policy.hold !== hold) && !d.pending?.policy && give(s, { syndications: { month, id: d.id, policy: { mode: d.policy.mode, lead: true, hold, fee: bankConfig.syndications.fees[1] } } })) continue;
    if (d.expires - month < 12 && !d.pending) give(s, { syndications: { month, id: d.id, renew: { panel: 'Participant panel', expires: month + 120, accepted: true } } });
  }
  for (const d of s.entityBooks?.sba ?? []) if (d.policy.share < 1 && !d.pending) give(s, { sba: { month, id: d.id, policy: { share: 1, fee: 0.0125, utilization: 1 } } });
}
const participants = { panel: 'Participant panel', expires: 130, accepted: true, approved: true } as const;
const LEADS: Line = { id: 'syndications', terms: { line: 'syndications', syndication: participants, route: { mode: 'build', producers: 1, platformCents: 1_000_000, rampMonths: 2 } }, capital: 0 };
const GUARANTEED: Line = { id: 'sba', terms: { line: 'sba', route: { mode: 'build', producers: 1, platformCents: 10_000, rampMonths: 2 } }, capital: 0 };
const SWAPS: Line = { id: 'customerSwaps', terms: { line: 'customerSwaps', swap: { ...swap, expires: 300 }, route: swapRoute }, capital: 0 };
const LEASES: Line = { id: 'equipment', terms: { line: 'equipment', lease, route: leaseRoute }, capital: 0 };
/** A company's licenses in the state the bank is in. */
const licensed = (line: Line, state: string): Line => ({ ...line, terms: JSON.parse(JSON.stringify(line.terms).replaceAll('"state":"CA"', `"state":"${state}"`)) as BusinessTerms });

/** A credit led is followed by hand from its first month: money collected is money passed on, nothing is kept overnight, and others hold their share of the file to the cent. */
function ledCredits(engine: Engine) {
  const count = { led: 0, missed: 0, caught: 0, ended: 0, lost: 0 }, stood = new Map<number, number>();
  const codes = engine.catalog.chart.leaves.map((x) => x.code), CUSTODY = codes.indexOf('2377'), CASH = codes.indexOf(engine.catalog.roles.cash);
  function after(s: GameState) {
    const month = s.meta.monthIndex - 1;
    const moved = (source: string) => s.bank.ledger.journal.reduce((n, e) => (e.period === month && e.source === source ? n + e.lines.reduce((m, l) => (l.account === CASH ? m + l.amount : m), 0) : n), 0);
    for (const d of s.entityBooks?.syndications ?? []) {
      const h = d.history.at(-1);
      if (h?.month !== month) continue;
      if (s.bank.ledger.periods.at(-1)?.closing[CUSTODY]) BAD(`month ${month}: ${s.bank.ledger.periods.at(-1)?.closing[CUSTODY]} of the participants’ money stayed overnight`);
      if (h.remitted !== h.collected - h.skim || moved('syndications.collected') !== h.collected || moved('syndications.remitted') !== -h.remitted) BAD(`month ${month}: collected ${h.collected}, kept ${h.skim}, passed on ${h.remitted}, by the ledger ${moved('syndications.collected')} and ${moved('syndications.remitted')}`);
      count.led += h.led.length;
      count.lost += h.rows.reduce((n, r) => n + r.loss + r.inKind + r.forgiven, 0);
      for (const credit of d.book.credits) {
        const file = s.bank.loans.material.loans.find((l) => l.id === credit.loan);
        if (!file) { BAD(`month ${month}: credit ${credit.loan} has no file`); continue; }
        const row = h.rows.find((r) => r.loan === credit.loan), title = s.industry?.matched?.rights.find((r) => r.loan.primary?.loan === credit.loan)?.loan;
        const theirs = Number((BigInt(credit.placed) * BigInt(file.balance)) / BigInt(credit.retained));
        if (row && !credit.placements?.length && row.outstanding !== theirs) BAD(`month ${month}: others hold ${row.outstanding} of credit ${credit.loan}, their share of its file is ${theirs}`);
        if (credit.balance !== file.balance) BAD(`month ${month}: credit ${credit.loan} stands at ${credit.balance}, its file at ${file.balance}`);
        if (title && !credit.placements?.length && title.balance !== file.balance + theirs) BAD(`month ${month}: the title of credit ${credit.loan} is ${title.balance}, its parts ${file.balance + theirs}`);
        if (title && title.primary?.paying !== (file.stage === PAYING)) BAD(`month ${month}: credit ${credit.loan} is ${title.primary?.paying ? 'paying' : 'behind'} on its title and at stage ${file.stage} in its file`);
        const was = stood.get(credit.loan);
        if (was === PAYING && file.stage !== PAYING) { count.missed += 1; SAY(`credit ${credit.loan} of ${millions(credit.placed + credit.retained)} missed its payment in month ${month}, ${month - file.made} after it was made, by its own draw`); }
        if (was !== undefined && was !== PAYING && file.stage === PAYING) count.caught += 1;
        stood.set(credit.loan, file.stage);
      }
      for (const id of [...stood.keys()]) if (!d.book.credits.some((x) => x.loan === id)) { stood.delete(id); count.ended += 1; }
    }
  }
  return { count, after };
}

/** The county of a state whose deposits come nearest to so much, among those `fits` takes. */
function countyOf(data: ReturnType<typeof supplied>, state: string, deposits: number, fits: (county: number) => boolean = () => true) {
  const { counties } = data.markets.geo, tam = data.markets.depositTam.table.columns['tamDeposits'] as Float64Array;
  const mine = counties.flatMap((x, k) => (String(x.fips).startsWith(state) && fits(k) ? [k] : []));
  return mine.reduce((a, k) => (Math.abs(Number(tam[k]) - deposits) < Math.abs(Number(tam[a]) - deposits) ? k : a));
}
function founded(engine: Engine, data: ReturnType<typeof supplied>, home: number, state: string, seed: string, capital: number) {
  const tam = data.markets.depositTam.table.columns['tamDeposits'] as Float64Array;
  return engine.newGame({ seed, bankName: 'Long Run Bank', homeState: state, homeCounty: home, countyName: data.markets.geo.counties[home]?.name ?? '', countyDeposits: Number(tam[home]),
    commonStock: money.fromDollars(capital / 10), surplus: money.fromDollars((capital * 9) / 10), preOpeningCosts: money.fromDollars(1_500_000) });
}
/** What the group's owner files and raises, as soon as it may. */
function parentage(s: GameState, engine: Engine, give: (s: GameState, patch: DecisionPatch) => boolean, cash: number) {
  const m = s.meta.monthIndex, { parent } = s.organization;
  if (!parent) { if (m > 2 && m % 3 === 0) give(s, { filings: { bhc: true } }); return; }
  if (m % 12 === 6 && ledgerBalance(engine.catalog, parent.ledger, engine.catalog.roles.cash) < cash) {
    const price = engine.common(s).prices.find((x) => x.action === 'placement')?.quote?.price;
    if (price) give(s, { common: { action: 'placement', authorized: true, issuer: 2, shares: Math.max(1, Math.round(cash / price)), price, minimum: 1, settle: m + 2 } });
  }
  if (m % 6 === 4 && s.organization.fhcSince === null) give(s, { filings: { fhc: true } });
  // What it raised goes down to a bank whose capital has grown thin against its assets.
  const thin = 0.1 - (s.bank.capital?.leverageRatio ?? 1), held = ledgerBalance(engine.catalog, parent.ledger, engine.catalog.roles.cash);
  const amount = Math.min(held - 200_000_000, Math.round(thin * Number(s.summaries.at(-1)?.totalAssets ?? 0)));
  if (thin > 0 && amount > 50_000_000) give(s, { instrument: { action: 'contribute', entity: 2, authorized: true, amount } });
}

/** Item 15, 21: one syndications desk for twenty years on the supplied data. */
function desk(seed: number): Game {
  const data = supplied(), engine = createEngine(bankConfig, { checkInvariants: true, assets: data });
  const s = founded(engine, data, countyOf(data, '06', 2e10), 'CA', `DESK-${seed}`, 40e6);
  const p = player(engine, [LEADS, GUARANTEED]), led = ledCredits(engine);
  return { engine, config: bankConfig, s, months: 240, saves: 6, packets: [120, 240], after: led.after,
    orders(s) {
      if (!s.meta.monthIndex) p.give(s, { liquidityLimits: { loansToDeposits: 1.5 }, modes: { staffing: 'policy', securities: 'manual', funding: 'manual', loanPricing: 'manual' }, spareCash: 'reserves', securitiesPolicy: { targetCashShareOfAssets: 0.2 } });
      guaranteed(s, p.give);
      // Other banks take a part at par only where the loan pays for the trouble: the kinds the desk may lead are priced a step or two over the market.
      if (s.meta.monthIndex === 6) for (const id of bankConfig.syndications.products) p.give(s, { loanPricingLevel: { [id]: 5 } });
      // What it keeps of a credit it leads is paid for with cash of its own, never borrowed: it lends on property alone, and its deposits outgrow
      // that. A business's term loan is over in two years on average: no rate it can be given then makes up a buyer's discount for being held to it.
      if (s.meta.monthIndex === 1) for (const { id } of engine.catalog.loans) if (id !== 'sba_7a' && (id === 'ci_term' || !bankConfig.syndications.products.includes(id))) p.give(s, { loanOffered: { [id]: false } });
      if (s.meta.monthIndex > 0) p.month(s);
      // A desk that means to lead keeps little of each: at the house's half of its limit nearly every credit fits inside it.
      lenders(s, p.give, 0.15);
      return undefined;
    },
    tell: (s) => `${p.tell(s)}; led ${led.count.led}, open ${s.entityBooks?.syndications?.[0]?.book.credits.length ?? 0}, missed a payment ${led.count.missed}, caught up ${led.count.caught}, ended ${led.count.ended}, others lost ${millions(led.count.lost)}` };
}

/** B1, item 106: a bank on the coast most often struck, with its lines and companies, at the shipped odds. */
function coast(seed: number): Game {
  const data = supplied(), engine = createEngine(bankConfig, { checkInvariants: true, assets: data }), column = data.regional?.table.columns['hurricaneLossRate'] as ArrayLike<number>;
  const florida = data.markets.geo.counties.flatMap((x, k) => (String(x.fips).startsWith('12') ? [Number(column[k])] : [])).sort((a, b) => b - a);
  const home = countyOf(data, '12', 2e10, (k) => Number(column[k]) >= Number(florida[Math.floor(florida.length / 3)]));
  const s = founded(engine, data, home, 'FL', `COAST-${seed}`, 150e6), led = ledCredits(engine);
  const p = player(engine, [LEADS, GUARANTEED, SWAPS, LEASES, ...['insurer', 'agency', 'settlement', 'processing', 'cdcCompany'].map((id) => licensed(lineOf(id), 'FL'))], { every: 3 });
  const tam = data.markets.depositTam.table.columns['tamDeposits'] as Float64Array, seen = { repairs: 0, suppliers: 0 };
  const offices = data.markets.geo.counties.flatMap((x, k) => (String(x.fips).startsWith('12') && k !== home && Number(tam[k]) < 2e10 ? [k] : [])).sort((a, b) => Number(tam[b]) - Number(tam[a])).slice(0, 4);
  return { engine, config: bankConfig, s, months: 240, saves: 6, packets: [120, 240],
    after(s) {
      led.after(s);
      const month = s.meta.monthIndex - 1;
      if (s.bank.ledger.journal.some((e) => e.period === month && e.source === 'operations.storms')) seen.repairs += 1;
      seen.suppliers += (s.shocks?.suppliers ?? []).filter((x) => x.month === month).length;
    },
    orders(s) {
      if (!s.meta.monthIndex) p.give(s, { liquidityLimits: { loansToDeposits: 1.5 }, modes: { staffing: 'policy', securities: 'manual', funding: 'manual', loanPricing: 'manual', branchNetwork: 'manual' }, spareCash: 'reserves', securitiesPolicy: { targetCashShareOfAssets: 0.2 } });
      guaranteed(s, p.give);
      parentage(s, engine, p.give, 3e9);
      if (s.meta.monthIndex === 6) for (const id of bankConfig.syndications.products) p.give(s, { loanPricingLevel: { [id]: 5 } });
      // A branch in another county of the state every other year, until it stands in five.
      const month = s.meta.monthIndex, more = offices[month / 24 - 1];
      if (more !== undefined) p.give(s, { offices: [{ county: more, kind: 'branch' }] });
      if (month > 0) p.month(s);
      lenders(s, p.give, 0.15);
      const x = s.entityBooks?.insurers?.[0];
      if (x && !x.policy.writing && x.exit === undefined) p.give(s, { insurer: { id: x.id, month: s.meta.monthIndex, policy: { ...x.policy, ...house, writing: { price: 'standard', premium: 1_000_000_000, utilization: 1 } } } });
      return undefined;
    },
    tell: (s) => `${p.tell(s)}; led ${led.count.led}, missed ${led.count.missed}; months with repairs after storms ${seen.repairs}, suppliers failed ${seen.suppliers}; offices in ${new Set(s.premises.offices.map((x) => x.county)).size} counties` };
}

/** Item 45: one insurer to its end and another after it, at the shipped times, with an agency of the group beside both. */
function insurers(seed: number): Game {
  const b = marketBench(bankConfig, stormAssets(0.1, 0.005)), { engine } = b, s = b.withAgency(b.writer(insurerTerms, 400_000_000, writing, {}, `INSURERS-${seed}`));
  const first = s.entityBooks?.insurers?.[0]?.id ?? 0;
  const told: string[] = [];
  let second = 0, sent = false;
  const at = (id: number) => s.entityBooks?.insurers?.find((d) => d.id === id);
  const give = (patch: DecisionPatch) => engine.submitDecisions(s, patch).ok;
  const once = (text: string) => { if (!told.includes(text)) { told.push(text); SAY(`month ${s.meta.monthIndex}: ${text}`); } };
  return { engine, config: bankConfig, s, months: 300, saves: 3, packets: [120, 240],
    orders(s) {
      b.rated(s);
      s.compliance.strength.fill(0.95);
      const month = s.meta.monthIndex, d = at(first), equity = cents(s, first);
      if (d && d.exit === undefined && !d.appointment && month % 3 === 0) give(b.appoint(s, 0.5));
      if (month === 72) { if (!give(b.act(s, 'runoff', first))) BAD(`month ${month}: the first insurer may not be wound down`); once('the first insurer is wound down'); }
      // Money it needs to pay what it owes is paid in, and what is left at the end goes home.
      if (d && d.exit !== undefined && d.completed === undefined && d.history.at(-1)?.unpaid && equity) give(b.fund(s, 'capitalize', 50_000_000, first));
      if (d?.completed !== undefined && !sent) {
        once(`the first insurer is over: ${d.history.length} months at work, nothing owed on claims ${(d.history.at(-1)?.work?.reserves ?? [0, 0]).join('+') === '0+0'}`);
        const most = engine.businesses(s).cases.find((x) => x.id === first)?.entity?.distributionCeiling ?? 0;
        if (most > 0) sent = give(b.fund(s, 'distribute', most, first)); else sent = true;
      }
      const line = s.businesses.cases.find((x) => x.id === second);
      if (sent && !second) {
        const id = s.businesses.next, terms: BusinessTerms = { ...insurerTerms, insurer: { ...(insurerTerms.insurer as NonNullable<BusinessTerms['insurer']>), company: 'Second Example Insurance', expires: month + 200 } };
        if (give(b.launch(s, terms))) { second = id; once('the second insurer is asked for'); }
      } else if (line?.status === 'expired') give(b.act(s, 'renew', second));
      else if (line?.status === 'effective') {
        const x = cents(s, second), y = at(second);
        if (!x) { if (!give(b.fund(s, 'capitalize', 1_200_000_000, second))) give(b.fund(s, 'capitalize', 800_000_000, second)); }
        else if (x.committed === null) give(b.fund(s, 'commit', exposure(line.terms.route), second));
        else if (y && !y.policy.writing) { give({ insurer: { id: second, month, policy: { ...house, writing } } }); once(`the second insurer is open: its claims owed start at ${y.history.at(-1)?.work?.reserves ?? 'nothing'}`); }
        else if (y && !y.appointment && !y.pending && month % 3 === 0) give({ insurer: { id: second, month, appointment: { agency: s.entityBooks?.services?.desks.find((z) => z.pool === 'insurance')?.id ?? 0, share: 0.5 } } });
      }
      return undefined;
    },
    after(s) {
      const d = at(first), w = at(second)?.history.at(-1)?.work;
      if (d?.completed !== undefined && s.meta.monthIndex > d.completed + 1 && (d.history.at(-1)?.work?.force ?? 0) > 0) BAD(`the first insurer covers somebody after its end`);
      if (w && w.force > 0) once('the second insurer covers its first customers');
      if (w && w.group.commission > 0) once('the group’s agency places for the second insurer');
      if (w && w.paid[0] + w.paid[1] > 0) once('the second insurer pays its first claims');
    },
    tell: (s) => s.businesses.cases.filter((x) => x.terms.insurer || x.terms.agency).map((x) => { const w = at(x.id)?.history.at(-1)?.work; return `${x.terms.line} ${x.id} ${x.status}${w ? ` covering ${millions(w.force)} of premium, owing ${millions(w.reserves[0] + w.reserves[1])}` : ''}`; }).join(', ') };
}

/** Item 94: a processor whose player signs what pays, keeps enough people for it and adds to its platform as it fills. */
function processor(seed: number): Game {
  const b = servicesBench(bankConfig, true, marketAssets()), { engine } = b;
  const s = b.working(undefined, undefined, `PROCESSOR-${seed}`);
  const { config } = engine.catalog, q = config.dataServices;
  const child = () => cents(s, servicesDesk(s).id);
  const seen = { profitable: 0, longest: 0, run: 0, signed: 0, recognized: 0, released: 0 };
  let allowance = 0, allowed = false;
  const results: number[] = [];
  return { engine, config: bankConfig, s, months: 300, saves: 3, packets: [120, 240],
    orders(s) {
      s.supervision.ratings.fill(1); s.supervision.nextExam = 900; s.supervision.reportDue = -1; s.compliance.strength.fill(0.95);
      const month = s.meta.monthIndex, d = servicesDesk(s), h = servicesLast(s), give = (patch: DecisionPatch) => engine.submitDecisions(s, patch).ok, line = s.businesses.cases[0];
      parentage(s, engine, (_, patch) => give(patch), 5e9);
      if (line?.status === 'suspended') { give({ business: { id: d.id, month, action: 'restart' } }); }
      if (ledgerBalance(engine.catalog, child()?.ledger ?? s.bank.ledger, engine.catalog.roles.cash) < 150_000_000) give({ entityOrders: [{ id: d.id, month, action: 'capitalize', amount: 200_000_000 }] });
      const good = h.offers.filter((x) => x.price >= Math.round(q.price.account * h.input.prices * 0.9)).map(paper);
      const wanted = Math.min(500, Math.max(3, Math.ceil(h.accounts / q.people.accounts) + (h.queue || good.length ? q.convert.people : 0)));
      const policy = { ...servicesBounds, people: wanted, most: wanted + 6, steps: 40 };
      for (const signs of [good, good.slice(0, 1)]) if (signs.length && give({ dataServices: { id: d.id, month, signs, policy } })) { seen.signed += signs.length; return undefined; }
      if (month % 2 === 0) give({ dataServices: { id: d.id, month, policy } });
      return undefined;
    },
    after(s) {
      const x = child(), month = s.meta.monthIndex - 1;
      if (!x) return;
      const statement = engine.entityStatements(s, x.id, 'month').income.totals;
      results.push(Number(statement.netIncome));
      const year = results.slice(-12).reduce((n, v) => n + v, 0);
      if (results.length >= 12 && year > 0) { seen.run += 1; seen.longest = Math.max(seen.longest, seen.run); } else seen.run = 0;
      const tax = x.tax as { valuationAllowance?: number };
      const now = Number(tax.valuationAllowance ?? 0);
      if (allowed && now < allowance) { seen.released += 1; if (seen.released === 1) SAY(`month ${month}: its first release of the reserve on its tax asset, ${allowance} to ${now}`); }
      if (!allowed && now > 0) SAY(`month ${month}: a tax asset with a reserve of ${now}`);
      allowed ||= now > 0; allowance = now;
    },
    tell: (s) => { const h = servicesLast(s); return `${s.businesses.cases[0]?.status}${s.businesses.cases[0]?.status === 'suspended' ? ` (${s.businesses.events.findLast((e) => /suspended/.test(e.message))?.message})` : ''}, ${h.accounts} accounts, ${h.book.people} people, ${h.book.clients.length} clients, last twelve months ${millions(results.slice(-12).reduce((n, v) => n + v, 0))}, months on end with a year’s profit ${seen.run} (longest ${seen.longest}), releases of its reserve ${seen.released}`; } };
}

/** B3, item 60: fifty years of a bank with a community desk that buys a housing credit fund each year, a title company, an agency and a corporation of its owner's. */
function fifty(seed: number, moving: boolean, kept = false): Game {
  const b = moving ? null : communityBench(bankConfig), bench = moving ? companyBench(bankConfig, true, stormAssets(0.1, 0.005)) : null;
  const engine = (b ?? bench)?.engine as Engine, s = b ? b.opening(true, `FIFTY-${seed}`) : (bench as NonNullable<typeof bench>).opening(`FIFTY-${seed}`);
  s.technology.tiers[PLATFORMS.indexOf('digital')] = PLATFORM_TIERS.indexOf('standard');
  const desk: Line = { id: 'communityDesk', terms: { line: 'communityDesk', community: { source: 'Example network', welfare: true, accepted: true, approved: true, expires: 240 }, route: { mode: 'build', producers: 1, platformCents: 10_000_000, rampMonths: 2 } }, capital: 0 };
  const p = player(engine, moving ? [desk, lineOf('settlement'), lineOf('ria'), SWAPS, LEASES] : [desk, lineOf('cdcCompany'), lineOf('settlement')], { every: 4 });
  let most = 0, funds = 0;
  return { engine, config: bankConfig, s, months: moving ? 360 : 600, saves: 6, packets: [120, 240, 360, 600],
    orders(s) {
      s.supervision.ratings.fill(1); s.supervision.nextExam = 9000; s.supervision.reportDue = -1; s.compliance.strength.fill(0.95);
      const month = s.meta.monthIndex;
      p.month(s);
      // Its owner looks in every other year, or, where the bank is to be kept strong for fifty years, every month.
      if (kept || month % 24 === 6) parentage(s, engine, p.give, 5e9);
      const i = (s.entityBooks?.communities ?? []).findIndex((d) => s.businesses.cases.find((x) => x.id === d.id)?.terms.line === 'communityDesk');
      if (i < 0) return undefined;
      const d = communityDesk(s, i);
      if (Number(d.expires) - month < 12) { p.give(s, { community: { id: d.id, month, renew: { source: 'Example network', expires: month + 200, accepted: true } } }); return undefined; }
      // Whatever fund the market itself brings, the first that the limits allow.
      for (const x of d.history.length ? communityLast(s, i).offers : []) if (x.kind === 'lihtc' && p.give(s, { community: { id: d.id, month, ...takes(x) } })) { funds += 1; break; }
      return undefined;
    },
    after(s) { most = Math.max(most, openCredits(s)); },
    tell: (s) => `${p.tell(s)}; housing funds bought ${funds}, credit years open ${openCredits(s)} (most ${most})` };
}

/** B1; and without the shocks, item 15 and 21: a desk that leads all its life. Led, titled and guaranteed loans, an insurer and the one that follows it, a title company and an agency in one group of invented banks, with a shock at random in most months. */
export function shocks(seed: number, struck = true, all: (month: number) => boolean = () => false): Game {
  const config = structuredClone(propertyConfig) as BankConfig;
  const open = config as unknown as { shocks: { suppliers: { annual: number } }; incidents: { kinds: { fraud: { annual: number } } }; macro: { regime: { baseHazardMonthly: number } } };
  if (struck) open.shocks.suppliers.annual = 0.05;
  const b = marketBench(config, { ...stormAssets(struck ? 1.2 : 0, 0.01), industry: participantIndustry() }), { engine } = b, s = b.opening(true, `${struck ? 'SHOCKS' : 'AGENT'}-${seed}`), roll = dice(seed);
  s.technology.tiers[PLATFORMS.indexOf('digital')] = PLATFORM_TIERS.indexOf('standard');
  // Banks with room for a part and banks without: as the tests of led credits have them.
  const model = engine.industry;
  if (model) for (const bank of [4, 5, 6]) {
    const homes = model.column('loanMortgage'), offices = model.column('loanCreOffice'), business = model.column('loanCi');
    offices[bank] = Number(offices[bank]) + 300e6; homes[bank] = Number(homes[bank]) - 300e6;
    if (bank === 4) { business[bank] = Number(business[bank]) - 400e6; homes[bank] = Number(homes[bank]) + 400e6; }
  }
  const p = player(engine, struck ? [LEADS, GUARANTEED, lineOf('insurer'), lineOf('title'), { ...lineOf('agency'), terms: agency }] : [LEADS, GUARANTEED]), led = ledCredits(engine), count: Record<string, number> = {};
  const did = (what: string) => { count[what] = (count[what] ?? 0) + 1; };
  let set = false;
  const c = engine.catalog, at = (id: string) => c.loans.findIndex((l) => l.id === id);
  const raise = <T extends object>(of: T, key: keyof T, to: number) => { const was = of[key]; Object.assign(of, { [key]: to }); return () => { of[key] = was; }; };
  /** Borrowers for credits over the legal limit and for guaranteed loans: the three counties ask for neither of themselves. */
  function ask() {
    const { pipeline, material } = s.bank.loans, n = c.tiers * c.pipelineSlots, term = at('ci_term');
    const legal = Number((BigInt(s.bank.capital?.totalCapital ?? 0) * 15n) / 100n), asked = Math.round(1.4 * legal), product = roll() < 0.5 ? at(OFFICE) : term;
    for (const [to, most] of [[at(OFFICE), 1000], [at('sba_7a'), 200_000_000]] as const) {
      for (const row of Object.values(pipeline)) if (ArrayBuffer.isView(row) && 'length' in row && row.length === c.loans.length * n) (row as Float64Array).copyWithin(to * n, term * n, (term + 1) * n);
      for (let i = to * n; i < (to + 1) * n; i++) pipeline.volume[i] = Math.min(most, Number(pipeline.volume[i]));
    }
    if (roll() < 0.4) { lockTermPipeline(c, s, product); material.forming[product] = asked; material.pending[product] = asked; did('credit over the limit asked for'); }
  }
  return { engine, config, s, months: struck ? 144 : 240, saves: struck ? 1 : 3, packets: struck ? [72, 144] : [120, 240],
    orders(s) {
      const month = s.meta.monthIndex, back: (() => void)[] = [], every = all(month);
      set = false;
      if (month < 48 || !struck) { b.rated(s); s.compliance.strength.fill(0.95); }
      if (s.bank.capital) ask();
      guaranteed(s, p.give);
      parentage(s, engine, p.give, 5e9);
      if (month === 14) p.give(s, { loanOffered: { [OFFICE]: true }, modes: { staffing: 'manual', branchNetwork: 'manual' } });
      p.month(s);
      lenders(s, p.give, 0.6);
      for (const d of s.entityBooks?.insurers ?? []) if (!d.policy.writing && !d.pending && d.exit === undefined) p.give(s, { insurer: { id: d.id, month, policy: { ...house, writing: { ...writing, premium: 1_000_000_000 } } } });
      // Parts of what it kept and of loans it made alone, sold by title.
      const files = s.bank.loans.material.loans.filter((l) => l.stage === PAYING && l.made < month && l.balance > 1_000_000).slice(0, 4);
      if (files.length && roll() < 0.6 && p.give(s, { loanActions: files.map((l) => ({ loan: l.id, action: 'participate', share: 0.3 })) })) did('parts offered'); else p.give(s, { loanActions: [] });
      if (month === 24) p.give(s, { offices: [{ county: 0, kind: 'branch' }, { county: 1, kind: 'branch' }] });
      const insurer = s.entityBooks?.insurers?.at(-1);
      if (struck && month === 84 && insurer && p.give(s, { business: { id: insurer.id, month, action: 'runoff' } })) did('insurer wound down');
      if (month < 48 || !struck) return undefined;
      if (every || roll() < 0.06) { s.runs.player.score = 3; set = true; did('run'); }
      if (every || roll() < 0.1) { back.push(raise(open.incidents.kinds.fraud, 'annual', 1e9)); did('fraud'); }
      if (every || roll() < 0.05) { back.push(raise(open.macro.regime, 'baseHazardMonthly', 1)); did('recession'); }
      if (every || roll() < 0.04) { s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('consent'); set = true; did('consent order'); }
      else if (roll() < 0.3 && s.enforcement.action) { s.enforcement.action = 0; set = true; did('order lifted'); }
      if (every || roll() < 0.04) ruin();
      const spare = s.premises.offices.find((o) => !o.main && o.opened < month);
      if (spare && (every || roll() < 0.06) && p.give(s, { officeActions: [{ office: spare.id, action: 'sell' }] } as DecisionPatch)) did('branch sold');
      return back.length ? () => { for (const f of back) f(); } : undefined;
    },
    after: led.after, byHand: () => set,
    tell: (s) => `${p.tell(s)}; led ${led.count.led}, missed ${led.count.missed}, ended ${led.count.ended}; titles ${s.industry?.matched?.rights.filter((r) => r.loan.listing.lot.owner === 'player').length ?? 0}; guaranteed sold ${millions((s.entityBooks?.sba?.[0]?.history ?? []).reduce((n, h) => n + h.sold, 0))}; struck ${s.shocks?.struck.length ?? 0}, suppliers ${s.shocks?.suppliers?.length ?? 0}, ${JSON.stringify(count)}` };
  /** One of the other banks loses its capital: closed at the month's end. */
  function ruin() {
    const model = engine.industry, industry = s.industry;
    if (!model || !industry) return;
    const bank = Math.floor(roll() * model.count), L = model.sheet.count, from = bank * L;
    if (Number(industry.closed[bank]) >= 0 || industry.closed.filter((x) => x >= 0).length > 2) return;
    const equity = model.sheet.equity.reduce((n, i) => n + Number(industry.sheet[from + i]), 0) + 50e6, owed = from + model.sheet.columns.indexOf('otherLiabilities');
    industry.sheet[from + model.sheet.retainedEarnings] = Number(industry.sheet[from + model.sheet.retainedEarnings]) - equity;
    industry.sheet[owed] = Number(industry.sheet[owed]) + equity;
    set = true;
    did('bank failed');
  }
}

const GAMES: Record<string, (seed: number) => Game> = { desk, coast, insurers, processor, agent: (seed) => shocks(seed, false), packets: (seed) => fifty(seed, false), kept: (seed) => fifty(seed, false, true), economy: (seed) => fifty(seed, true), shocks };
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [name = '', seed = '1'] = game.split('-');
  const make = GAMES[name];
  if (!make) { console.log(`BAD no game ${game}: ${Object.keys(GAMES).join(', ')}`); process.exit(1); }
  try {
    const made = make(Number(seed));
    follow(length ? { ...made, months: Number(length), packets: [...made.packets, Number(length)] } : made);
  } catch (e) { BAD(`before it began: ${String((e as Error).stack).slice(0, 900)}`); }
  process.exit(bad ? 1 : 0);
}
