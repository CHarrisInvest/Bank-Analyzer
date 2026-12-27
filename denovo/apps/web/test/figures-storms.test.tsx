import { bankConfig } from '@denovo/config';
import type { Engine, GameState } from '@denovo/sim';
import { formatMoney } from '@denovo/ui';
import { expect, it } from 'vitest';
import { need } from '../../../packages/sim/bin/company-lines';
import { Storms } from '../src/screens/economy/Storms';
import { go, monthText, nowOf, rowsOf, words } from './figure-table';
import { stormAssets, stormGame } from './storm-games';

/** Economy > Disasters: what was destroyed, the money that comes and is borrowed after it, the offices shut and what the storm cost the bank, each beside the record of storms and the sums written here (Stage 35, F2). */
const { aid, rebuilding, offices } = bankConfig.shocks, PLACES = [{ name: 'Pecan County', state: 'TX' }, { name: 'Alder County', state: 'TX' }, { name: 'Birch County', state: 'OK' }];
const between = (x: number, from: number, to: number) => Math.max(0, Math.min(x, to) - from + 1);
const page = (engine: Engine, s: GameState) => <Storms shocks={engine.shocks(s)} partnerships={engine.partnerships(s)} offices={s.premises.offices.map((one) => ({ ...one, label: PLACES[one.county]?.name ?? '' })) as never} places={PLACES as never} now={nowOf(s)} />;

/** The bank's own counties, the latest storm first, and by month one row for all that struck it together. */
function struck(engine: Engine, s: GameState): string[][] {
  const now = s.meta.monthIndex, found = new Map<string, { month: number; county: number; damage: number; value: number }>();
  for (const { month, county, damage, value } of need(s.shocks).struck) {
    const key = `${String(month)}:${String(county)}`, had = found.get(key);
    found.set(key, { month, county, value, damage: Math.min(1, (had?.damage ?? 0) + damage) });
  }
  return [...found.values()].filter((one) => need(s.franchise).counties.includes(one.county)).reverse().map(({ month, county, damage, value }) => {
    const lost = damage * value, played = now - 1 - month, all = lost * (bankConfig.insurer.catastrophe.insured * aid.throughAccounts + aid.federal), borrowed = lost * rebuilding.borrowed;
    const came = (all * between(played, aid.in[0], aid.in[1])) / (aid.in[1] - aid.in[0] + 1), went = (all * between(played, aid.out[0], aid.out[1])) / (aid.out[1] - aid.out[0] + 1);
    const lent = (borrowed * between(played, rebuilding.months[0], rebuilding.months[1])) / (rebuilding.months[1] - rebuilding.months[0] + 1);
    const money = (x: number) => formatMoney(x), toCome = all - came, there = came - went, toLend = borrowed - lent;
    return [
      expect.stringMatching(new RegExp(`^${PLACES[county]?.name ?? ''}, ${PLACES[county]?.state ?? ''} .*, ${monthText(month)}$`)),
      `${money(lost)} ${(Math.round(damage * 1000) / 10).toFixed(1)}% of its buildings`,
      `${money(all)} in all. ${toCome > 0.5 ? `${money(toCome)} still to come, the last in ${monthText(month + aid.in[1])}` : there > 0.5 ? `All of it has come, and ${money(there)} is still there, to be drawn down by ${monthText(month + aid.out[1])}` : 'All come and spent'}`,
      `${money(borrowed)} in all. ${toLend > 0.5 ? `${money(toLend)} still to be borrowed, from ${monthText(Math.max(now, month + rebuilding.months[0]))} to ${monthText(month + rebuilding.months[1])}` : 'All borrowed'}`,
    ] as string[];
  });
}

it('tells of each storm what it destroyed, what comes after it and what is left of that, month by month to its end', async () => {
  const { engine, game: s } = need(stormGame(await stormAssets(), 'STORM-28', (e, x) => e.shocks(x).own.length > 0)), says = new Set<string>();
  for (let k = 0; k < 42; k++) {
    const rows = rowsOf(page(engine, s), 'What has struck the bank’s counties'), text = words(page(engine, s)), now = s.meta.monthIndex, last = need(s.shocks).struck.filter((one) => one.month === now - 1);
    expect(rows).toEqual(struck(engine, s));
    for (const row of rows) says.add(/still to come|is still there|All come/.exec(row[2] ?? '')?.[0] ?? '');
    // The nation's counties struck in the month last played, and what was destroyed in them.
    const counties = new Set(last.map((one) => one.county)).size, lost = [...new Set(last.map((one) => one.county))].reduce((sum, county) => { const mine = last.filter((one) => one.county === county); return sum + Math.min(1, mine.reduce((n, one) => n + one.damage, 0)) * need(mine[0]).value; }, 0);
    expect(text).toContain(counties === 0 ? `No county of the nation was struck in ${monthText(now - 1)}.` : `In ${monthText(now - 1)}, ${String(counties)} of the nation’s counties ${counties === 1 ? 'was' : 'were'} struck, and ${formatMoney(lost)} of buildings destroyed.`);
    // What it cost the bank is what its books paid for it, told in the month after.
    const paid = s.alerts.filter((one) => one.kind === 'officesStruck' && one.month === now - 1).map((one) => Number(one.amount))[0] ?? 0;
    if (paid > 0) { expect(text).toContain(`The last month’s storms cost the bank ${formatMoney(paid / 100)}`); says.add('cost'); } else expect(text).not.toContain('cost the bank');
    // An office in a county struck hard is shut for the months the config gives, the storm's among them.
    const shut = s.premises.offices.flatMap((office) => {
      const until = Math.max(0, ...struckHard(s).filter((one) => one.county === office.county && office.opened <= one.month).map((one) => one.month + one.months));
      return until > now ? [`Opens again in ${monthText(until)}`] : [];
    });
    expect(rowsOf(page(engine, s), 'Offices shut').map((row) => row[1])).toEqual(shut);
    if (shut.length > 0) says.add('shut');
    go(engine, s);
  }
  expect([...says].toSorted()).toEqual(expect.arrayContaining(['cost', 'is still there', 'shut', 'still to come']));
}, 60_000);

function struckHard(s: GameState) {
  const by = new Map<string, { month: number; county: number; damage: number }>();
  for (const one of need(s.shocks).struck) { const key = `${String(one.month)}:${String(one.county)}`; by.set(key, { month: one.month, county: one.county, damage: Math.min(1, (by.get(key)?.damage ?? 0) + one.damage) }); }
  return [...by.values()].map((one) => ({ ...one, months: offices.closed.reduce((months, step) => (one.damage >= step.from ? step.months : months), 0) }));
}
