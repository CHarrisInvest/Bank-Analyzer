import { expect, it } from 'vitest';
import { companyBench, lineOf } from '../bin/company-lines';
import { DESKS } from '../bin/every-line';
import { bankConfig } from '@denovo/config';
import { createEngine, type GameState } from '../src/index';
import { standing } from '../src/businesses/standing';

/** What the people of a desk are paid as it closes, beside the month's own pay, is one figure (`leavingMonths` of profit.json): the lock, the books, the screens and the check of a save read it alike (STATUS item 19). */
const need = <T>(x: T | undefined | null): T => { if (x === undefined || x === null) throw Error('Missing'); return x; };
interface Row { readonly month: number; readonly seats: number; readonly cost: number; readonly payroll?: number }
const lines = { customerSwaps: 'swaps', syndications: 'syndications', securitization: 'trusts', equipment: 'leases' } as const;
const costs = new Map<string, number>();
it.each([1, 2])('is the config’s on every desk that pays it: %i more', async (months) => {
  for (const [line, book] of Object.entries(lines)) {
    const { s, engine } = await need(DESKS[line])(), { config } = engine.catalog;
    const asked = createEngine({ ...config, profit: { ...config.profit, leavingMonths: months } }, { checkInvariants: true }), c = asked.catalog.config;
    const wage = { customerSwaps: c.swaps.staff, syndications: c.syndications.staff, securitization: c.securitization.specialist, equipment: c.equipment.producerCost }[line as keyof typeof lines];
    const play = (x: GameState) => asked.advance(x, { target: { months: 1 }, stopOn: [] }), last = (): Row => (s.entityBooks?.[book] as unknown as { history: Row[] }[] | undefined)?.[0]?.history.at(-1) ?? { month: -1, seats: 0, cost: 0 };
    for (let k = 0; !last().seats; k++) { if (k > 12) throw Error('nobody came'); play(s); }
    const b = need(s.businesses.cases[0]), wages = () => s.bank.ledger.journal.filter((e) => e.period === s.meta.monthIndex - 1).flatMap((e) => e.lines).filter((l) => l.dims?.line === `business.${b.id}` && l.account === need(asked.catalog.chart.leafByCode.get(need(c.opex.lines.find((x) => x.id === c.staffing.line)).account))).reduce((n, l) => n + l.amount, 0);
    expect(standing(asked.catalog, null, s, b).severance, line).toBe(months);
    const { seats } = last();
    expect(asked.submitDecisions(s, { business: { action: 'runoff', id: b.id, month: s.meta.monthIndex } }).ok, line).toBe(true);
    play(s);
    expect(last().seats, line).toBe(seats);
    if (last().payroll !== undefined) expect(last().payroll, line).toBe(seats * wage * (1 + months));
    else expect(wages(), line).toBeGreaterThanOrEqual(seats * wage * (1 + months));
    // The desk owes by just that much more.
    costs.set(`${line} ${String(months)}`, last().cost);
    if (months === 2) expect(last().cost - need(costs.get(`${line} 1`)), line).toBe(seats * wage);
    asked.load(asked.save(s));
    play(s);
    asked.load(asked.save(s));
  }
}, 60_000);

it.each(['leasingCompany', 'swapOffice', 'securitizationOffice'])('and in the books of a company, which a save is checked against: %s', (id) => {
  // Two months more: with one, a figure written out beside the config's would pass.
  const b = companyBench({ ...bankConfig, profit: { ...bankConfig.profit, leavingMonths: 2 } }), s = b.opening(), at = need(b.authorize(s, lineOf(id))[0]), last = () => b.deskAt(s, at)?.history.at(-1) as unknown as Row | undefined;
  b.form(s, at); b.open(s, at);
  for (let k = 0; !last()?.seats; k++) { if (k > 12) throw Error('nobody came'); b.play(s); }
  b.sign(s, b.act(s, 'runoff', at)); b.play(s);
  expect(last()?.seats).toBeGreaterThan(0);
  for (let k = 0; k < 3; k++) { const copy = b.engine.load(b.engine.save(s)); expect(b.engine.hash(copy)).toBe(b.engine.hash(s)); b.play(s); }
}, 60_000);
