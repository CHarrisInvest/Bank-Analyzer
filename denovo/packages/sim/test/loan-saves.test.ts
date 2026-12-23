/** Saves of the loan market (07 §§9–11, 15): a title kept through a save at
 * every point of its life, and records no game could have written refused. */
import { describe, expect, it } from 'vitest';
import { consensusPath, SaveError, type GameState } from '../src/index';
import { need } from './syndication-fixture';
import { agent, buyer, ELM, FIR, GROVE, landlord, open } from './loan-live-fixture';

type Game = ReturnType<typeof open>;
/** Writable views: what a tampered file can say. */
type Loose<T> = T extends object ? { -readonly [K in keyof T]: Loose<T[K]> } : T;
type Save = Loose<GameState>;

/** A part of a loan the bank made alone, held by other banks. */
function parted() {
  const x = open();
  x.go(3);
  for (let m = 0; m < 14 && !x.rights().some(r => r.loan.follows); m++) {
    x.submit({ loanActions: x.s.bank.loans.material.loans.filter(f => f.stage === -1 && !f.modified && f.share === 1)
      .map(f => ({ loan: f.id, action: 'participate', share: 0.4 })) });
    x.go();
  }
  expect(x.rights().some(r => r.loan.follows)).toBe(true);
  return x;
}

describe('a game with titles', () => {
  /** One copy is saved, exported and read back before every month; the other never is. */
  function twins(x: Game, months: number, before: (g: GameState, m: number) => void, over: (g: GameState) => boolean) {
    const { engine, s } = x;
    let copy = engine.load(engine.save(s)), ended = false;
    for (let m = 0; m < months && !ended; m++) {
      const file = engine.save(copy);
      copy = engine.load(file);
      // Looking ahead from a game just read changes nothing of it, in full or from the packet a worker is sent.
      if (m === 2 || m === 8) {
        const ahead = engine.forecast(copy, { months: 2 }).months;
        expect(engine.forecast(engine.loadForecast(engine.forecastPacket(copy)), { months: 2 }).months).toEqual(ahead);
        expect(Buffer.from(engine.save(copy)).equals(Buffer.from(file))).toBe(true);
      }
      for (const g of [s, copy]) {
        before(g, m);
        engine.advanceMonth(g);
      }
      expect(engine.hash(copy)).toBe(engine.hash(s));
      ended = over(s);
    }
    expect(ended).toBe(true);
  }

  // Its life in two halves, for the time a test may take.
  it.each([['in its first two years', 0, 22], ['until it is discharged', 21, 24]] as const)('bought from another bank is the same saved every month, %s', (_, from, months) => {
    const x = buyer(), { id } = x;
    x.submit({ participationOrders: [] });
    x.go(from);
    let last = 0;
    twins(x, months, () => {}, g => {
      const title = x.rights(g).find(r => r.loan.id === id);
      last = Number(title?.loan.balance ?? 0);
      return !title || (!from && g.meta.monthIndex > 22);
    });
    expect(last > 0).toBe(!from);
  });

  it('led on a property is, through its arrears, its note and every collection', () => {
    const x = landlord(), loan = Number(need(x.led()[0]).loan.primary?.loan), seen = new Set<string>();
    const file = (g: GameState) => g.bank.loans.material.loans.find(f => f.id === loan);
    twins(x, 40, g => {
      const f = file(g);
      if (!f) return;
      f.health = f.modified ? 90 : f.stage < 2 ? 30 : f.health;
      x.submit({ loanActions: f.stage === 2 && !f.modified ? [{ loan, action: 'restructure', program: 'abNote' }] : [] }, g);
    }, g => {
      const title = x.led(g).find(r => r.loan.primary?.loan === loan)?.loan;
      if (title) seen.add(title.claims.length ? 'note' : title.primary?.paying ? 'paying' : 'late');
      return seen.has('note') && !title?.claims.length;
    });
    expect([...seen].sort()).toEqual(['late', 'note']);
  });

  it('with a part sold of a loan the bank made alone is, to a write-off', () => {
    const x = parted(), id = Number(need(x.rights().find(r => r.loan.follows)).loan.follows?.loan), seen = new Set<number>();
    const file = (g: GameState) => g.bank.loans.material.loans.find(f => f.id === id);
    twins(x, 30, (g, m) => {
      const f = file(g);
      x.submit({ loanActions: [] }, g);
      if (f) f.health = m > 1 ? 30 : f.health;
    }, g => {
      seen.add(file(g)?.stage ?? 9);
      return !x.rights(g).some(r => r.loan.follows?.loan === id);
    });
    expect(seen.size).toBeGreaterThan(2);
  });

  it('is told apart from a forecast by a packet with none of the other banks’ records', () => {
    const x = buyer(), packet = x.engine.loadForecast(x.engine.forecastPacket(x.s));
    expect([packet.industry, packet.markets, packet.loanMandates, packet.participantPairs]).toEqual([null, null, undefined, undefined]);
    expect(packet.bank.loans.matched).toEqual(x.s.bank.loans.matched);
    expect(() => x.engine.load(x.engine.forecastPacket(x.s))).toThrow(SaveError);
  });
});

/** Each says one thing no month could have left. */
const FORGED: Record<'bought' | 'led' | 'part', Record<string, (g: Save) => void>> = {
  bought: {
    'a title with a field of its own': g => { Object.assign(title(g), { note: 1 }); },
    'a title of another month': g => { title(g).month--; },
    'a title made after it was last read': g => { title(g).listing.month++; },
    'a title twice': g => { rights(g).push(structuredClone(need(rights(g)[0]))); },
    'an owner that is no bank': g => { const s = share(g); s.owner = 9999 as never; },
    'an owner closed': g => { bankOf(g, b => { if (g.industry) g.industry.closed[b] = 0; }); },
    'a holder’s cents moved': g => { title(g).balance++; },
    'a cost that is not the price paid': g => { share(g).cost++; },
    'a holding larger than the loan': g => { share(g).face += 100; },
    'the title of another slice': g => { title(g).listing.lot.cell += 9; },
    'an id of another ticket': g => { title(g).id += ':again'; },
    'a loan in another bank’s place': g => { position(g).ordinary += 1; },
    'a holding of the bank’s of another month': g => { mine(g).month--; },
    'a holding more than its titles': g => { need(mine(g).positions?.[0]).amount++; },
    'a holding paid longer than its title': g => { need(mine(g).positions?.[0]).months++; },
    'no holding for a title': g => { delete g.bank.loans.matched; },
    'more titles than there are': g => { mine(g).rights++; },
    'an offer of a past month': g => { offer(g).expires--; },
    'an offer listed another month': g => { offer(g).listing.month--; },
    'an offer twice': g => { const { participations: p } = g.programs; p.offers.push({ ...structuredClone(offer(g)), id: p.nextId++ }); },
    'an offer of a closed bank': g => { const o = offer(g); if (g.industry) g.industry.closed[Number(o.listing.lot.owner)] = 0; },
    'an offer no bank listed': g => { delete (offer(g) as Partial<ReturnType<typeof offer>>).listing; },
    'an offer of more than its slice': g => { const o = offer(g); o.amount = o.listing.lot.partial + 1; },
    'an offer at another rate': g => { offer(g).coupon += 0.01; },
    'an order’s result of another month': g => { result(g).month--; },
    'an order filled past what was asked': g => { const r = need(result(g).rows[0]); r.filled = r.asked + 1; },
    'an order filled for nothing': g => { const r = need(result(g).rows[0]); r.filled = 1; r.cash = 0; },
    'an order refused for no reason there is': g => { need(result(g).rows[0]).reason = 'other' as never; },
    'a month half done': g => { g.bank.loans.material.titleEvents = []; },
    'a month whose sales were not checked': g => { g.bank.loans.material.easedCells = []; },
  },
  led: {
    'a desk and a title that differ': g => { led(g).listing.monthlyLoss += 0.001; },
    'a second title to one file': g => { const r = structuredClone(need(rights(g).find(x => x.loan.primary))); r.loan.id += 'x'; rights(g).push(r); },
    'a later sale to one buyer more': g => { need(led(g).placements?.[0]).count++; },
    'a later sale of another month': g => { need(led(g).placements?.[0]).month--; },
    'a borrower in no county of theirs': g => { need(g.participantPairs?.[0]).pair += 1; },
    'a holder with no place': g => { g.participantPairs?.pop(); if (!g.participantPairs?.length) delete g.participantPairs; },
    'a place with no holder': g => { g.participantPairs?.push({ id: 'none', member: 5, pair: -1 }); },
    'a place twice': g => { g.participantPairs?.push({ ...need(g.participantPairs[0]) }); },
    'orders of another month': g => { orders(g).month--; },
    'orders of another quarter': g => { need(orders(g).plans[0]).from -= 3; },
    'one bank’s orders twice': g => { orders(g).plans.push(structuredClone(need(orders(g).plans[0]))); },
    'one bank’s orders missing': g => { orders(g).plans.pop(); },
    'no record of orders': g => { delete g.loanMandates; },
    'every bank’s orders missing': g => { orders(g).plans = []; },
    'more orders than were made': g => { orders(g).made = Number(orders(g).made) - 1; },
    'property the banks took over other months': g => { const { industry } = g; if (industry) industry.titledProperty = new Float64Array(industry.closed.length * 5); },
    'orders of a bank there is not': g => { need(orders(g).plans[0]).bank = 9999 as never; },
    'orders to buy and sell one book': g => { const o = need(orders(g).plans[0]?.orders[0]); o.buy = o.sell = 100; },
    'a room below nothing': g => { need(orders(g).plans[0]).cash = -1; },
    'a settlement with a field of its own': g => { Object.assign(need(tapes(g).at(-1)?.service[0]), { note: 1 }); },
    'a settlement paid down by other cents': g => { need(tapes(g).flatMap(t => t.service).find(x => x.runoff)?.runoff).before++; },
    'a sale the settlement does not have': g => { delete need(tapes(g).find(t => t.sales)).sales; },
    'a participant that failed into itself': g => { need(g.entityBooks?.syndications?.[0]?.history.at(-1)).assumed = [{ from: 5 as never, to: 5 as never }]; },
    'parts sold in a month with none': g => { need(g.entityBooks?.syndications?.[0]?.history.at(-2)).resold = 5; },
  },
  part: {
    'a part that follows another file': g => { need(part(g).follows).loan++; },
    'a part that follows none': g => { delete part(g).follows; },
    'a part of another share of its file': g => { need(part(g).follows).placed++; },
    'a file that forgets its part': g => { delete need(g.bank.loans.material.loans.find(f => f.titled)).titled; },
    'a file no month has read': g => { need(g.bank.loans.material.loans.find(f => f.titled)).balance--; },
  },
};
const rights = (g: Save) => need(g.industry?.matched).rights;
const title = (g: Save) => need(rights(g).find(r => r.loan.shares.some(s => s.owner === 'player') && !r.loan.primary)).loan;
const led = (g: Save) => need(rights(g).find(r => r.loan.placements)).loan;
const part = (g: Save) => need(rights(g).find(r => r.loan.follows)).loan;
const share = (g: Save) => need(title(g).shares.find(s => typeof s.owner === 'number'));
const bankOf = (g: Save, use: (bank: number) => void) => { use(Number(share(g).owner)); };
const position = (g: Save) => need(Object.values(need(g.industry?.matched).positions)[0]);
const result = (g: Save) => need(g.loanResults);
const mine = (g: Save) => need(g.bank.loans.matched);
const orders = (g: Save) => need(g.loanMandates);
const tapes = (g: Save) => (g.entityBooks?.syndications?.[0]?.history ?? []).flatMap(h => h.tape.primary ?? []);
type Posted = Save['programs']['participations']['offers'][number] & { coupon: number; listing: Save['industry'] extends null ? never : ReturnType<typeof title>['listing'] };
const offer = (g: Save) => need(g.programs.participations.offers.find(x => 'listing' in x)) as Posted;

describe('a save that says what no game could', () => {
  const games = {
    /** With offers standing: another month where the last one published none. */
    bought() { const x = buyer(); for (let m = 0; m < 9 && !(x.s.programs.participations.offers.some(o => 'listing' in o) && x.s.loanResults); m++) { x.sign(0.1); x.go(); } return x; },
    led() { const x = agent(); x.selldown(); x.submit({ loanActions: [] }); do x.go(); while (!x.s.loanMandates); return x; },
    part: parted,
  };
  it.each(Object.keys(FORGED) as (keyof typeof FORGED)[])('is refused where a loan was %s', kind => {
    const { engine, s } = games[kind](), honest = engine.hash(s);
    const taken: string[] = [];
    for (const [name, forge] of Object.entries(FORGED[kind])) {
      const g = structuredClone(s);
      forge(g as unknown as Save);
      try {
        engine.load(engine.save(g));
        taken.push(name);
      } catch (error) {
        if (!(error instanceof SaveError)) throw error;
      }
    }
    expect(taken).toEqual([]);
    expect(engine.hash(engine.load(engine.save(s)))).toBe(honest);
  });
});

it('is refused where the banks that closed and the records of their failures differ', () => {
  const x = open(), { s, engine } = x;
  x.go();
  for (const bank of [ELM, FIR]) { x.ruin(bank); x.go(); }
  const honest = engine.hash(s), records = need(s.industry).failures;
  expect(records.map(f => f.bank)).toEqual([ELM, FIR]);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(honest);
  const forged: Record<string, (f: Loose<typeof records>) => unknown> = {
    'none kept': f => f.splice(0), 'one lost': f => f.pop(), 'one twice': f => f.push(structuredClone(need(f[0]))),
    'another bank': f => { need(f[0]).bank = GROVE as never; }, 'another month': f => { need(f[0]).month++; },
    'another buyer': f => { const r = need(f[0]); r.buyer = r.buyer === GROVE ? 0 : GROVE; },
  };
  for (const [name, forge] of Object.entries(forged)) {
    const g = structuredClone(s);
    forge(need(g.industry).failures as Loose<typeof records>);
    expect(() => engine.load(engine.save(g)), name).toThrow('do not agree with the banks that are closed');
  }
});

it('says that the banks had no orders after a month on a given economy, and goes on', () => {
  const { engine, s, go } = open();
  go(4);
  const g = engine.load(engine.save(s));
  engine.playAlong(g, consensusPath(need(g.macro).outlook), 1);
  expect(g.loanMandates).toEqual({ month: 4, plans: [], made: 0 });
  const copy = engine.load(engine.save(g));
  go(3, g);
  go(3, copy);
  expect(engine.hash(copy)).toBe(engine.hash(g));
});
