import * as cfg from '@denovo/config';
import { COST_PARTS, GATE_HOLDS, type Alert, type ChangeEntry, type GameState } from '@denovo/sim';
import { describe, expect, it } from 'vitest';
import { companyText, eventText } from '../src/business-words';
import * as labels from '../src/labels';
import { ACTION_NAMES } from '../src/regulation';
import { hazardName } from '../src/screens/economy/hazards';
import { faultOf } from './news-faults';

/**
 * Every list of words that is asked by a code of the engine's has a word for each code there is: one it lacks reaches the player as the engine
 * writes it. The codes are the config's own lists, or the engine's own types: `satisfies` has a code added there fail the types here until it is told.
 */
const { codes, acts, words } = cfg.corporateRecordsUi;
type Row<T extends readonly unknown[]> = T[number];
type Of<T> = Readonly<Record<Extract<T, string>, true>>;
type Trading = GameState['trading'];
const LISTINGS = { private: true, otc: true, national: true, premier: true, takenPrivate: true, unlisted: true } satisfies Of<GameState['organization']['listing']>;
const FILERS = { none: true, unmeasured: true, nonaccelerated: true, accelerated: true, large: true } satisfies Of<Row<GameState['access']>['filer']>;
const DEMANDS = { 'cost review': true, repurchase: true, sale: true } satisfies Of<Row<Trading['campaigns']>['demand']>;
const GUIDANCE = { issue: true, revise: true, withdraw: true } satisfies Of<Exclude<Row<Trading['instructions']>['command']['action'], 'respond'>>;
const DIVIDEND = { suspension: true, resumption: true, initiation: true, cut: true, increase: true, unchanged: true } satisfies Of<Row<Trading['rows']>['dividend']['kind']>;
const COMMON = { settled: true, cancelled: true, failed: true, expired: true } satisfies Of<Exclude<Row<GameState['common']['orders']>['status'], 'pending'>>;
const FINANCE = { settled: true, denied: true } satisfies Of<Exclude<Row<GameState['bank']['finance']['orders']>['status'], 'pending'>>;
type Request = NonNullable<NonNullable<NonNullable<GameState['organization']['parent']>['review']>['request']>;
/** A request is told as it is made, by a sentence of its own. */
const SUPPORT = { unable: true, pending: true, approved: true, denied: true, settled: true, lapsed: true } satisfies Of<Exclude<Request['status'], 'requested'>>;
const DISTRIBUTION = { scheduled: true, pending: true, approved: true, cancelled: true, denied: true, omitted: true, declared: true, arrears: true, paid: true } satisfies Of<Row<GameState['distributions']['orders']>['status']>;

const keys = Object.keys;
const LISTS: Readonly<Record<string, readonly [says: Readonly<Record<string, unknown>>, asked: readonly string[]]>> = {
  'the SEC’s kinds of filer': [words.filers, keys(FILERS)], 'where a stock trades': [words.listings, keys(LISTINGS)], 'what shareholders ask': [words.demands, keys(DEMANDS)],
  'guidance': [words.guidance, keys(GUIDANCE)], 'the dividend’s changes': [words.dividend, keys(DIVIDEND)], 'support for the bank': [words.support, keys(SUPPORT)],
  'what became of an order': [words.orders, [...keys(COMMON), ...keys(FINANCE)]], 'a dividend not paid': [words.refused, ['denied', 'arrears', 'omitted']], 'the board’s limits on credit': [words.limits, ['credit', 'concentration']],
  'orders for common stock': [acts, cfg.offeringSchema.shape.action.options],
  'the tables of Corporate': [codes, [...keys(FILERS), ...keys(LISTINGS), ...keys(DEMANDS), ...keys(GUIDANCE), ...keys(DIVIDEND), ...keys(COMMON), ...keys(FINANCE), 'pending', ...keys(DISTRIBUTION), 'liquidity', 'irr', 'investment', 'credit', 'concentration']],
  'findings': [labels.FINDING_NAMES, cfg.FINDING_KINDS], 'platforms': [labels.PLATFORM_NAMES, cfg.PLATFORMS], 'tiers': [labels.TIER_NAMES, cfg.PLATFORM_TIERS],
  'functions': [labels.STAFF_FUNCTION_NAMES, cfg.STAFF_FUNCTIONS], 'postures': [labels.POSTURE_NAMES, cfg.STAFF_POSTURES], 'the back office': [labels.BACK_OFFICE_NAMES, cfg.BACK_OFFICE_FUNCTIONS],
  'compliance programs': [labels.PROGRAM_NAMES, cfg.COMPLIANCE_PROGRAMS], 'enforcement actions': [ACTION_NAMES, cfg.ENFORCEMENT_ACTIONS], 'enforcement actions in a sentence': [labels.ACTION_PHRASES, cfg.ENFORCEMENT_ACTIONS.filter((one) => one !== 'none')], 'what an action asks': [labels.ACTION_TERMS, cfg.ENFORCEMENT_ACTIONS.filter((one) => one !== 'none')],
  'what held lending': [labels.LENDING_HELD_PHRASES, GATE_HOLDS], 'what a hedge is set against': [labels.HEDGED_ITEM_NAMES, cfg.HEDGED_ITEMS],
  'marketing channels': [labels.MARKETING_CHANNEL_NAMES, cfg.MARKETING_CHANNELS], 'marketing targets': [labels.MARKETING_TARGET_NAMES, cfg.MARKETING_TARGETS], 'marketing roles': [labels.MARKETING_ROLE_NAMES, cfg.MARKETING_ROLES], 'marketing emphases': [labels.MARKETING_EMPHASIS_NAMES, cfg.MARKETING_EMPHASES], 'what each emphasis does': [labels.MARKETING_EMPHASIS_NOTES, cfg.MARKETING_EMPHASES],
  'satisfaction scores': [labels.SCORE_NAMES, cfg.SATISFACTION_SCORES], 'satisfaction scores in a sentence': [labels.SCORE_PHRASES, cfg.SATISFACTION_SCORES], 'satisfaction’s drivers': [labels.SATISFACTION_DRIVER_NAMES, cfg.SATISFACTION_DRIVERS],
  'fee controls': [labels.FEE_CONTROL_NAMES, cfg.FEE_CONTROLS], 'fee waivers': [labels.FEE_WAIVER_NAMES, cfg.FEE_WAIVERS], 'resolutions': [labels.RESOLUTION_PHRASES, cfg.RESOLUTION_KINDS],
  'CRA ratings': [labels.CRA_RATING_NAMES, [...cfg.CRA_RATINGS, ...cfg.CRA_TEST_RATINGS]], 'CRA tests': [labels.CRA_TEST_NAMES, cfg.CRA_TESTS], 'CRA sizes': [labels.CRA_SIZE_PHRASES, cfg.CRA_SIZES],
  'incidents': [labels.INCIDENT_NAMES, cfg.INCIDENT_KINDS], 'what may be done with an office': [labels.OFFICE_ACTION_NAMES, cfg.OFFICE_ACTIONS], 'how space is had': [labels.TENURE_NAMES, [...cfg.TENURES, 'own']],
  'what a customer holds': [labels.HOLDING_NAMES, cfg.HOLDINGS], 'parts of the bank’s costs': [labels.COST_PART_NAMES, COST_PARTS], 'the kinds of depositor in a county': [labels.SEGMENT_NAMES, cfg.segmentsConfig.deposits.filter(({ market }) => market).map(({ id }) => id)],
};
describe('a list of words', () => {
  it.each(Object.entries(LISTS))('has one for every code of its own: %s', (_name, [says, asked]) => {
    expect(asked.length).toBeGreaterThan(1);
    expect(asked.filter((one) => !says[one])).toEqual([]);
  });
  it('has a name and a phrase for every hazard', () => {
    for (const one of keys(cfg.regionalModelConfig.hazards.tailShape)) expect.soft([one, one in labels.HAZARD_PHRASES, hazardName(one) !== 'Another hazard']).toEqual([one, true, true]);
  });
});
it('a change of where the stock trades is told whole, whatever kind of filer the company is and whether its equity falls short', () => {
  for (const listing of keys(LISTINGS)) for (const filer of keys(FILERS)) for (const more of ['', ' • restore equity by month 20']) {
    const says = companyText(`${listing} • SEC ${filer}${more}`);
    expect.soft(says, `${listing} ${filer}`).toMatch(/^The stock .*\. The company .*\.$/);
    expect.soft(faultOf(says), says).toBeNull();
  }
});

it('a difference that shows as nothing is not told as one', () => {
  const alert = (more: Partial<Alert>) => labels.alertText({ month: 3, severity: 'amber', kind: 'planDeparture', ...more });
  expect(alert({ ratio: 0.0003, assumed: 0.05 })).toContain('charter: its wholesale funding for a term is 5.0% of assets over the plan’s.');
  expect(alert({ ratio: -0.12, assumed: 0.0004 })).toContain('charter: its assets stand 12.0% under the plan’s.');
  expect(alert({ ratio: -0.12, assumed: 0.05 })).toContain('its assets stand 12.0% under the plan’s, and its wholesale funding for a term is 5.0% of assets over the plan’s.');
  expect(alert({ kind: 'rateAssumptionOff', policy: 'beta', ratio: -0.002, assumed: 0.35 })).toContain('repriced by 0.00 of its move, where the bank assumes 0.35.');
  expect([59.7, 59.2, 61].map((ratio) => / stands at \d+, (under|near) the floor of 60 /.exec(alert({ kind: 'feesAtRisk', policy: 'retail', ratio, assumed: 60 }))?.[1])).toEqual(['near', 'under', 'near']);
  expect([0.0005, 0.0007, 0.0004].map((ratio) => / tangible equity, (.*?): /.exec(alert({ kind: 'insuranceRate', policy: 'large;0', ratio, assumed: 0.0005 }))?.[1])).toEqual(['as before', 'up from 5.0 basis points', 'down from 5.0 basis points']);
  const why = (amount: number) => labels.changeLine({ month: 3, area: 'loanPricing', mode: 'policy', kind: 'setting', control: 'loanPricingLevel.ci_term', from: 2, to: 3, unit: 'level', effect: { kind: 'newLendingShare', amount } } as ChangeEntry, (id) => id, () => '').why;
  expect([0.004, -0.06].map(why)).toEqual(['Little change in new loans.', 'About 6% fewer new loans.']);
});
it('a sentence of a business names a license once, and does not say it writes policies where it takes on nobody', () => {
  expect(eventText('brokerDealer #3 filed license, finra, license')).toMatch(/It waits for the state license, and for the broker-dealer’s membership review\.$/);
  const open = (held: string) => eventText(`insurer #4 Open for policies at standard rates. Room for 0 cents of premium, held by ${held}. Keeps 2 times its required minimum when it pays a dividend`);
  expect(open('Nothing may be written')).toMatch(/: It takes on nobody: .*\. It keeps 2 times its required minimum when it pays a dividend\.$/);
  expect(open('its surplus')).toMatch(/: It writes new policies at usual rates\. It has no room for more premium, held by its surplus\. /);
});
