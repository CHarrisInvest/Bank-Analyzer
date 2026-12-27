import { bankConfig, type BusinessTerms } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import * as muni from '../bin/capital-markets';
import { companyBench, need } from '../bin/company-lines';
import { stormAssets } from '../bin/insurer-market';
import { issueRoom, within } from '../src/businesses/issue-room';
import type { GameState, IssueRoom, UnderwritingView } from '../src/index';

/** What a company that buys whole issues is formed on (Stage 35, corrections of part E): enough for issues clients do bring, or told before it is signed that it is not. */
const b = companyBench(bankConfig, true, stormAssets(0.02, 0.01)), strong = b.opening(), copy = (s: GameState) => b.engine.load(b.engine.save(s));
const drawn = (line: string, mode: BusinessTerms['route']['mode'], bench = b) => need(bench.engine.launchProposal(strong, line, mode));
const room = (line: string, terms: BusinessTerms, capital?: number, bench = b): IssueRoom => need(bench.engine.businessStudies(strong, line, terms, capital)[0]?.issues);
const viewOf = (s: GameState, id: number, engine = b.engine) => need(engine.familyView(s, id)) as UnderwritingView;

describe('a company that buys whole issues', () => {
  it('launched as proposed, is brought issues it can take on, takes one on, and is told how many there are', () => {
    const { terms, capital, held } = drawn('muniDealerCompany', 'build'), says = room('muniDealerCompany', terms, capital);
    expect(says).toMatchObject({ least: 150_000_000, usual: 300_000_000, most: 4_500_000_000, other: false, company: true });
    // The usual issue is a quarter of 12 million; this bank's board lets less in at once, which is what is proposed.
    expect(held).toEqual({ by: 'board', most: capital });
    expect(says.carries).toBeGreaterThan(says.least);
    const s = copy(strong), id = need(b.authorize(s, { id: 'muniDealerCompany', terms, capital: 0 })[0]), money = need(b.engine.openingMoney(s, id));
    expect(money.proposed).toBeGreaterThan(800_000_000);
    expect(money).toMatchObject({ held: 'board', next: { action: 'capitalize', amount: money.proposed, why: null } });
    b.form(s, id, money.proposed); b.open(s, id);
    let all = 0, fits = 0, taken = 0;
    for (let k = 0; k < 14; k++) {
      b.play(s);
      const view = viewOf(s, id), able = view.offers.filter((one) => one.why === null && one.buys <= view.limits.issue), [first] = able;
      all += view.offers.length; fits += able.length;
      expect(view.limits.least).toBe(says.least);
      if (!first || taken) continue;
      const at = s.meta.monthIndex, asked = need(s.entityBooks?.underwriters?.find((d) => d.id === id)?.history.at(-1)?.offers.find((one) => one.issuer === first.issuer));
      b.sign(s, { underwriting: { id, month: at, takes: [muni.take(asked)] } }); b.play(s);
      taken = need(s.entityBooks?.underwriters?.find((d) => d.id === id)?.history.at(-1)).deals.length;
    }
    expect(taken).toBe(1);
    // Told: about ten in a hundred, fewer as its costs use up its capital.
    expect(says.fits).toBeCloseTo(0.104, 2);
    expect(fits).toBeGreaterThan(0);
    expect(fits / all).toBeLessThan(0.25);
  }, 60_000);
  it('says before it is signed what a smaller capital cannot do, and counts in what it could be brought only what it could take', () => {
    const { terms, capital } = drawn('muniDealerCompany', 'build'), here = (given?: number) => need(b.engine.businessStudies(strong, 'muniDealerCompany', terms, given)[0]).usual.here;
    // The sum proposed before: one issue may take $475,000, and the smallest is $1.5 million.
    expect(room('muniDealerCompany', terms, 200_000_000)).toMatchObject({ fits: 0 });
    expect(here(200_000_000)).toEqual({ count: 0, cents: 0 });
    expect(need(here(capital)?.count)).toBeGreaterThan(0);
    expect(need(here(capital)?.count)).toBeLessThan(need(here(20_000_000_000)?.count));
    expect(here()).toEqual(here(capital));
    // A partner's lead leaves the bank a part of each issue, which less carries.
    const led = drawn('muniDealerCompany', 'partner');
    expect(led.held).toBeNull();
    expect(room('muniDealerCompany', led.terms, led.capital).carries).toBeGreaterThan(300_000_000);
  });
  it('is proposed the plain sum where the board allows too little for the smallest issue, and says who holds it', () => {
    const strict = companyBench({ ...bankConfig, governance: { ...bankConfig.governance, costLimit: bankConfig.governance.costLimit / 2 } }, true, stormAssets(0.02, 0.01));
    const { terms, capital, held } = drawn('muniDealerCompany', 'build', strict);
    expect(capital).toBe(200_000_000);
    expect(held?.by).toBe('board');
    expect(need(held).most).toBeLessThan(800_000_000);
    expect(room('muniDealerCompany', terms, capital, strict).fits).toBe(0);
    // The investment bank here: no issue of its own, and its other work open to it, which alone is counted.
    const bank = drawn('investmentBank', 'build'), study = (given: number) => need(b.engine.businessStudies(strong, 'investmentBank', bank.terms, given)[0]);
    expect(bank.capital).toBe(800_000_000);
    expect(study(bank.capital).issues).toMatchObject({ least: 500_000_000, usual: 1_000_000_000, fits: 0, other: true });
    expect(need(study(bank.capital).usual.here?.count)).toBeGreaterThan(0);
    expect(need(study(bank.capital).usual.here?.count)).toBeLessThan(need(study(40_000_000_000).usual.here?.count));
  });
  it('shows as the largest issue exactly what the month takes and not a denomination more', () => {
    const { engine, sign, play, working } = muni.bench(bankConfig, true), unit = bankConfig.capitalMarkets.flow.denomination, from = working(muni.company);
    const id = muni.desk(from).id, most = Math.floor(viewOf(from, id, engine).limits.issue / unit) * unit;
    const close = (par: number) => {
      const s = engine.load(engine.save(from)), [offer] = muni.ask(s, { security: 'go', par });
      sign(s, { underwriting: { id, month: s.meta.monthIndex, takes: [muni.take(need(offer))] } }); play(s);
      return muni.last(s);
    };
    expect(close(most).deals).toHaveLength(1);
    expect(close(most + unit).refusals).toMatchObject([{ reason: 'Capital limit for one issue' }]);
  });
  it('counts the issues a capital carries as the month draws them', () => {
    expect(within([{ par: 100, weight: 1 }], 0.5, 49)).toEqual({ fits: 0, mean: 0 });
    expect(within([{ par: 100, weight: 1 }], 0.5, 100)).toEqual({ fits: 0.5, mean: 75 });
    expect(within([{ par: 100, weight: 1 }, { par: 1000, weight: 1 }], 0.5, 200)).toEqual({ fits: 0.5, mean: 100 });
    // The bank's own desk is reckoned on the bank's capital, and pays its setup out of its own cash.
    expect(issueRoom(b.c, muni.terms, 1_200_000_000, false)).toMatchObject({ carries: 300_000_000, needs: 1_200_000_000, company: false });
  });
  it('says what the study of when it pays counts in, and whether the capital carries that, at the launch and at work', () => {
    const { terms, capital } = drawn('muniDealerCompany', 'build'), at = (line: string, x: BusinessTerms, given?: number) => need(b.engine.businessStudies(strong, line, x, given)[0]).counted;
    expect(at('muniDealerCompany', terms, capital)).toEqual({ least: 1_000_000_000, most: 1_000_000_000, share: 1, carries: room('muniDealerCompany', terms, capital).carries, company: true, other: false });
    expect(need(at('muniDealerCompany', terms, 4_010_000_000)).carries).toBe(1_000_000_000);
    expect(at('investmentBank', drawn('investmentBank', 'build').terms, 800_000_000)).toMatchObject({ least: 1_000_000_000, most: 6_000_000_000, other: true });
    const { engine, working } = muni.bench(bankConfig, true), s = working(muni.company), { id } = muni.desk(s), row = need(engine.breakEvens(s).find((one) => one.id === id));
    expect(row.counted).toMatchObject({ least: 1_000_000_000, carries: viewOf(s, id, engine).limits.issue, company: true });
    expect(engine.breakEvens(s).filter((one) => one.id !== id).every((one) => one.counted === undefined)).toBe(true);
  });
});
