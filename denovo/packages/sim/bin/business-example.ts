/** 9.1. One invented, pre-cleared mortgage on a private trial ledger. Never a player command. */
import { bankConfig } from '@denovo/config';
import { exampleMortgage } from '@denovo/config/business-example';
import { buildChart } from '../src/accounting/coa';
import { checkLedger } from '../src/accounting/invariants';
import { closePeriod, createLedger, credit, debit, OPENING_PERIOD, post, type Ledger } from '../src/accounting/ledger';
import { businessCatalog, type BusinessReferences } from '../src/businesses/catalog';
import { mortgageClose, type MortgageAccounts } from '../src/businesses/selectors';
import { monthIndex } from '../src/core/ids';
import { cents, fromDollars, ZERO, type Cents } from '../src/core/money';
import { initialStreamStates, parseSeed } from '../src/core/rng';
import { createTickRunner, type MetaState, type TickMode } from '../src/core/tick';
import { createCalendar } from '../src/core/time';

export const chart = buildChart(bankConfig.coa);
const { roles } = bankConfig.coa;
// 1690 holds only the mock right on this empty ledger. No reporting or capital election.
const accounts: MortgageAccounts = {
  cash: roles.cash, principal: roles.loansHeldForSale, right: '1690',
  gain: roles.loanSaleGains, fee: roles.loanServicingFees, commission: roles.loanOfficerCommissions,
};
export const references: BusinessReferences = {
  templates: new Map([['exampleTeam', ['mortgageOfficer', 'servicer']]]),
  approvals: [], macro: [],
  engines: new Map([['exampleSale', {
    family: 'mortgage', entities: ['bank'], modes: ['build'], metric: 'loans', products: ['res_1st_fixed30'],
    accounts: { cash: 'asset', principal: 'asset', right: 'asset', gain: 'noninterestIncome', fee: 'noninterestIncome', commission: 'noninterestExpense' },
    effects: ['retainServicing'], kpis: ['sold', 'gain', 'serviced', 'fee'],
    validate(line) {
      if (line.products.length !== 1 || line.costs.perUnit.commission === undefined || Object.keys(line.revenueModel.params).length) {
        throw new Error('Incomplete or unsupported mortgage terms');
      }
      for (const [field, code] of Object.entries(accounts)) {
        if (line.accounts[field] !== code) throw new Error('Wrong mortgage account for ' + field);
      }
    },
  }]]),
};

const registered = businessCatalog([exampleMortgage], bankConfig, chart, references)[0];
if (!registered) throw new Error('Missing mortgage example');
const { line } = registered;
const build = line.launchModes.build;
const retention = line.addons.find(a => a.id === 'retain');
if (!build || !retention) throw new Error('Incomplete example schedule');
const launch = build.delayMonths;
const ready = launch + retention.delayMonths;
const commission = fromDollars(line.costs.perUnit.commission as number);

// Hand schedule in cents. The single final remittance includes the entire servicing fee.
// Serviced principal belongs to the buyer and never comes back through the bank's cash.
export const terms = {
  principal: cents(10_000_000), basePrice: cents(10_100_000), premium: cents(10_000),
  right: cents(10_000), fee: cents(12_000), cash: cents(10_060_000),
};
type Terms = typeof terms;
type Action = 'cancel' | 'originate' | 'release' | 'retain' | 'remit';
type Status = 'requested' | 'building' | 'adding' | 'ready' | 'held' | 'servicing' | 'released' | 'expired' | 'cancelled' | 'short';
interface Trial {
  meta: MetaState;
  ledger: Ledger;
  status: Status;
  serviced: Cents;
  action: Action | undefined;
}

export function mortgageTrial(retain: boolean, input: Terms = terms, mode: TickMode = 'stochastic') {
  const { principal, basePrice, premium, right, fee, cash } = input;
  for (const amount of Object.values(input)) if (cents(amount) < 0) throw new RangeError('Negative example amount');
  if (!principal || basePrice < principal || !right) throw new RangeError('Expected a funded loan and positive right at par or better');
  const required = cents(principal + commission);
  const price = cents(basePrice + (retain ? 0 : premium));
  const gain = cents(price - principal + (retain ? right : 0));
  const originates = retain ? ready : launch;
  const seed = 'BUSINESS';
  const state: Trial = {
    meta: { seed, monthIndex: monthIndex(0), rng: initialStreamStates(parseSeed(seed)) },
    ledger: createLedger(chart), status: 'requested', serviced: ZERO, action: undefined,
  };
  post(chart, state.ledger, { period: OPENING_PERIOD, phase: 'opening', source: 'example.capital',
    lines: [debit(accounts.cash, cash), credit(roles.commonStock, cash)] });
  closePeriod(chart, state.ledger);
  const runner = createTickRunner<Trial, typeof line>({
    config: line, calendar: createCalendar(bankConfig.game.startDate), mode, checkInvariants: true,
    steps: {
      lockDecisions: [(s, { month }) => {
        const a = s.action;
        if (a === 'cancel') {
          if (month >= originates || s.status === 'cancelled') throw new Error('No pending request');
          s.status = 'cancelled';
          return;
        }
        if (a === 'originate' && (month !== originates || s.status === 'cancelled')) throw new Error('Business unavailable');
        if (a === 'release' || a === 'retain') {
          if (s.status !== 'held' || month !== originates + 1 || retain !== (a === 'retain')) throw new Error('Invalid disposition');
        }
        if (a === 'remit' && s.status !== 'servicing') throw new Error('No servicing obligation');
        if (s.status === 'requested') s.status = 'building';
      }],
      regulatoryCalendar: [(s, { month }) => {
        if (s.status === 'building' && month === launch) s.status = retain ? 'adding' : 'ready';
        if (s.status === 'adding' && month === ready) s.status = 'ready';
      }],
      originations: [(s, { month, phase }) => {
        if (s.action !== 'originate') return;
        if (s.status !== 'ready') throw new Error('Business unavailable');
        if (cash < required) { s.status = 'short'; return; }
        post(chart, s.ledger, { period: month, phase, source: 'example.loan',
          lines: [debit(accounts.principal, principal), credit(accounts.cash, principal)] });
        s.status = 'held';
      }],
      feesAndCustomers: [(s, { month, phase }) => {
        if (s.action !== 'remit') return;
        post(chart, s.ledger, { period: month, phase, source: 'example.runoff', lines: [
          debit(accounts.cash, fee), credit(accounts.fee, fee), debit(accounts.fee, right), credit(accounts.right, right),
        ] });
        s.serviced = ZERO;
        s.status = 'expired';
      }],
      opex: [(s, { month, phase }) => {
        if (s.action === 'originate' && s.status === 'held') post(chart, s.ledger, { period: month, phase, source: 'example.commission',
          lines: [debit(accounts.commission, commission), credit(accounts.cash, commission)] });
      }],
      corporate: [(s, { month, phase }) => {
        if (s.action !== 'release' && s.action !== 'retain') return;
        post(chart, s.ledger, { period: month, phase, source: 'example.' + s.action, lines: [
          debit(accounts.cash, price), debit(accounts.right, retain ? right : ZERO),
          credit(accounts.principal, principal), credit(accounts.gain, gain),
        ] });
        s.serviced = retain ? principal : ZERO;
        s.status = retain ? 'servicing' : 'released';
      }],
      postingAndCapital: [s => { closePeriod(chart, s.ledger); }],
    },
    invariants: [{ id: 'example.book', check(s) {
      const issues = checkLedger(chart, 'example', s.ledger);
      const view = mortgageClose(chart, s.ledger, accounts, s.meta.monthIndex);
      if (view.cash < 0 || view.held !== (s.status === 'held' ? principal : 0)
        || view.right !== (s.status === 'servicing' ? right : 0)
        || s.serviced !== (s.status === 'servicing' ? principal : 0)) issues.push('Unmatched mortgage ownership');
      return issues;
    } }],
  });
  function advance(action?: Action) {
    const month = state.meta.monthIndex;
    state.action = action;
    runner.advanceMonth(state);
    return { status: state.status, serviced: state.serviced, ...mortgageClose(chart, state.ledger, accounts, month) };
  }
  return { state, originates, advance };
}

export function businessExample(retain: boolean, input = terms, mode: TickMode = 'stochastic') {
  const trial = mortgageTrial(retain, input, mode);
  const rows = Array.from({ length: trial.originates }, () => trial.advance());
  rows.push(trial.advance('originate'));
  if (trial.state.status === 'held') {
    rows.push(trial.advance(retain ? 'retain' : 'release'));
    rows.push(trial.advance(retain ? 'remit' : undefined));
  }
  return rows;
}
