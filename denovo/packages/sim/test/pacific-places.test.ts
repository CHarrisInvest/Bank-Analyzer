/** The five Pacific territories that the table of foreclosures does not name, in which 15 supplied counties lie (`docs/spec/STATUS.md`, item 78). No line
 * may take that table for the list of all places: a group at work there plays the very game it would in a state that forecloses as its home does. */
import { bankConfig, type BusinessTerms } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { marketAssets, marketBench } from '../bin/insurer-market';
import { mandate, route } from '../bin/title-company';
import { exposure } from '../src/businesses/powers';
import type { GameState } from '../src/index';
import { countyProcesses } from '../src/game/workouts';

const need = <T>(x: T | null | undefined): T => { if (x === null || x === undefined) throw Error('Missing fixture'); return x; };
const TERRITORIES = ['MP', 'AS', 'FM', 'MH', 'PW'];

/** The three invented counties, the third in the place named: two are in California. */
function assetsAt(place: string) {
  const assets = marketAssets(), second = need(assets.markets.states?.states[1]);
  second.abbr = place; second.name = place;
  return assets;
}
/** An insurer, an agency and a title company of one group, with a branch and a lending office over the border. */
function group(place: string, months = 14) {
  const b = marketBench(bankConfig, assetsAt(place)), { engine, play, sign } = b;
  const s = b.withAgency(b.writer());
  const id = s.businesses.next;
  sign(s, b.launch(s, { line: 'title', titleCompany: mandate, route } as BusinessTerms)); play(s); b.clear(s);
  sign(s, b.fund(s, 'capitalize', 60000000, id)); play(s);
  sign(s, b.fund(s, 'commit', exposure(route), id)); play(s);
  sign(s, { offices: [{ county: 2, kind: 'lpo' }] });
  for (let m = 0; m < months; m++) {
    const d = need(s.entityBooks?.titleCompanies?.[0]), license = { titleCompany: { id: d.id, month: s.meta.monthIndex, license: place } };
    if (engine.submitDecisions({ ...s }, license).ok) sign(s, license);
    play(s);
    if (m % 5 === 0) {
      const copy = engine.load(engine.save(s));
      expect(engine.hash(copy)).toBe(engine.hash(s));
      expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)), { months: 2 })).toEqual(engine.forecast(s, { months: 2 }));
    }
  }
  return { b, s };
}
/** The whole of a game, with the name of the place read as any other's. The title company lists its places by name: here the home comes first whatever the other is called. */
const read = (s: GameState, place: string) => JSON.stringify(s, (key, v: unknown) => (ArrayBuffer.isView(v) ? [...(v as Float64Array)] : key === 'places' ? (v as { state: string }[]).toSorted((a, b) => Number(a.state === place) - Number(b.state === place)) : v)).replaceAll(`"${place}"`, '"here"').replaceAll(` ${place}`, ' here');

describe('a group at work in a Pacific territory', () => {
  const state = group('NV'), want = read(state.s, 'NV');
  it('is there in every line that reads a place', () => {
    const { s } = state, title = need(need(s.entityBooks?.titleCompanies?.[0]).history.at(-1)), guest = need(s.franchise);
    const k = guest.counties.indexOf(2);
    expect(need(guest.loanOffices[k])).toBeGreaterThan(0);
    expect(guest.loans.reduce((n, x, i) => (Math.floor(i / (guest.loans.length / guest.counties.length)) === k ? n + x : n), 0)).toBeGreaterThan(0);
    expect(title.states).toContain('NV');
    expect(need(title.places.find((x) => x.state === 'NV')).share).toBeGreaterThan(0);
    // An insurer and an agency are licensed at home: what is over the border is not theirs.
    expect(need(s.entityBooks?.insurers?.[0]).book?.counties).toEqual([0, 1]);
    expect(need(s.entityBooks?.services?.markets.find((p) => p.pool === 'insurance' && p.county === 2)).awards.every((x) => !x.stock)).toBe(true);
  });
  it.each(TERRITORIES)('%s plays the game of a state that forecloses as its home does, under its own name', (place) => {
    expect(Object.keys(bankConfig.states.foreclosure)).not.toContain(place);
    const { b, s } = group(place), { engine } = b;
    expect(read(s, place) === want).toBe(true);
    expect([...need(countyProcesses(engine.catalog, { assets: assetsAt(place).markets } as never))]).toEqual([0, 0, 2]);
    expect(need(engine.network(s)).counties.some((x) => x.label.endsWith(', ' + place))).toBe(true);
  });
});
