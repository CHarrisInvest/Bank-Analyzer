/** The month's first phase: the other banks decide, and the player's settings become the decisions the month runs on. */
import { APPLICATION_KINDS } from '@denovo/config';
import { appetiteOf, bandOf, decideFunding, fundingRatio, fundingRuleOf, mortgageRuleOf, newMoneyOnlyOf, returnFloorOf, stepAutomation } from '../../agents/assemble';
import { policySignals } from '../policy';
import { stepPartnerActions } from '../programs';
import { APPLICATION_DRAWS, decideApplications, fileMonthApplications, type ApplicationOutcome } from '../applications';
import type { Alert, GameState } from '../state';
import { assembleDecisions, diffDecisions, settleSettings } from '../decisions';
import { advanceOffices } from '../network';
import { januaryRaise } from '../staffing';
import { emptyPremisesMonth, tendOffices } from '../premises';
import { restrictionsOf } from '../enforcement';
import { type EngineParts, type MonthSteps, type MonthWork } from './parts';

/** What the month's decisions on applications tell the player: one alert for those granted and one for those refused, naming their kinds. */
function decidedAlerts(state: GameState, month: number, outcomes: readonly ApplicationOutcome[]): void {
  for (const granted of [true, false]) {
    const these = outcomes.filter((outcome) => outcome.granted === granted);
    if (these.length === 0) continue;
    const kinds = [...new Set(these.map((outcome) => APPLICATION_KINDS[outcome.application.kind] as string))];
    const alert: Alert = { kind: granted ? 'approvalGranted' : 'approvalRefused', severity: granted ? 'amber' : 'red', month, ratio: these.length, policy: kinds.join(',') };
    state.alerts.push(alert);
  }
}

export function decideSteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const { config, catalog, calendar, regional, industryMonth, markets, fundingNeed, franchise } = parts;
  return {
    lockDecisions: [
      (state, ctx) => {
        // The other banks decide on what they knew at the end of last month, as the player does.
        // Where deposits are cleared among banks, a bank's rates also answer to its need for funding.
        if (state.industry && industryMonth) {
          const read = (name: string) => (state.macro ? ((state.macro.values[catalog.macro.layout.index[name] ?? -1] as number | undefined) ?? 0) : 0);
          const tightening = state.macro ? { consumer: read('tighteningConsumer'), business: read('tighteningBusiness'), commercialRealEstate: read('tighteningCommercialRealEstate') } : null;
          // Their costs follow consumer prices and January's raise, as the bank's own do.
          const january = calendar.monthOfYear(ctx.month) === config.staffing.raises.monthOfYear;
          const economy = { priceIndex: state.macro ? read('consumerPriceIndex') : 0, raise: january ? januaryRaise(catalog, state) : 0 };
          // A replay of the banks' past leaves what they did about their size to the record (6.7.8): none slows under a threshold, and their costs are as filed.
          industryMonth.decide(state.industry, state.rates, state.markets && markets ? fundingNeed : undefined, tightening, work.driven === null, economy);
        }
        work.depositFactors = null;
        work.loanOriginations = null;
        // Before the bank's first month nothing has been decided: what it asks for then comes with its charter.
        const opening = state.decisions === null;
        // Automated pricing moves with the bank's funding as last month left it.
        // A loan product the bank has been adding is offered from the month its lead time ends.
        const opened: number[] = [];
        state.settings.loanOpens.forEach((opens, i) => {
          if (opens < 0 || opens > ctx.month) return;
          state.settings.loanOffered[i] = true;
          state.settings.loanOpens[i] = -1;
          opened.push(i);
        });
        const ratio = fundingRatio(catalog, state.bank);
        const before = state.automation;
        // What the policies of lending and credit read: the bank as last month left it.
        // A forecast reviews no interest-rate risk: it holds the bank's hedges as they stand.
        const signals = policySignals(catalog, calendar, regional, franchise, state, ctx.month, ctx.mode === 'stochastic');
        state.automation = stepAutomation(catalog, state.settings, before, ratio, signals);
        // What the bank may pay on deposits turns on its capital as last measured: a bank not yet measured has just been capitalized.
        const next = assembleDecisions(catalog, state.settings, state.rates, ctx.month, state.franchise?.survey ?? null, state.automation, signals.material, state.bank.capital ? state.bank.capital.wellCapitalized : true, { prevailingRates: restrictionsOf(catalog, state, ctx.month).prevailingRates, surveyRange: state.franchise?.surveyRange ?? null, funding: signals.funding ?? null, rateRisk: signals.rateRisk ?? null, compliance: signals.compliance ?? null, ratio });
        const fundingMode = state.settings.modes.funding;
        const depositMode = state.settings.modes.depositPricing;
        // A forecast reads no change list, and so draws none up.
        state.changes = ctx.mode !== 'stochastic' ? [] : diffDecisions(catalog, state.decisions, next, {
          signals,
          appetite: appetiteOf(catalog, state.settings.modes.loanPricing, state.settings),
          returnFloor: returnFloorOf(catalog, state.settings.modes.loanPricing, state.settings),
          mortgageCap: mortgageRuleOf(catalog, state.settings.modes.mortgageSales, state.settings).holdCap,
          mortgageBand: bandOf(catalog, state.settings.modes.mortgageSales, state.settings),
          ratio,
          before,
          after: state.automation,
          depositBand: bandOf(catalog, state.settings.modes.depositPricing, state.settings),
          loanBand: bandOf(catalog, state.settings.modes.loanPricing, state.settings),
          depositBalances: state.bank.deposits.balance,
          loanPriceSensitivity: state.franchise ? config.marketDynamics.loans.priceSensitivity : config.standin.loans.priceSensitivity,
          takenOver: state.settings.takenOver,
          ...(fundingMode !== 'manual' ? { fundingCalls: decideFunding(catalog, fundingMode, state.settings, signals.funding) } : {}),
          ...(fundingMode !== 'manual' && fundingRuleOf(catalog, fundingMode, state.settings).bidForPublicFunds ? { fundingBand: bandOf(catalog, fundingMode, state.settings) } : {}),
          newMoneyOnly: depositMode !== 'manual' && state.automation.depositPremium > 0 && newMoneyOnlyOf(catalog, depositMode, state.settings),
        });
        // Loan products added and dropped are the player's own doing in every mode: begun this month, opened this month, or stopped.
        const lead = config.player.loanProductLaunch.leadMonths;
        catalog.loans.forEach((p, i) => {
          const note = (what: string, to: number | boolean, unit: 'months' | 'flag') => state.changes.push({ month: ctx.month, area: 'loanPricing', mode: 'manual', kind: 'action', control: `product.${what}.${p.id}`, to, unit });
          if (opened.includes(i)) note('opened', true, 'flag');
          else if (state.settings.loanOpens[i] === ctx.month + lead) note('started', lead, 'months');
          else if (state.decisions?.loanOffered[i] === true && next.loanOffered[i] !== true) note('stopped', false, 'flag');
        });
        state.alerts = [];
        if (next.depositRatesCapped) state.alerts.push({ kind: 'depositRatesCapped', severity: 'amber', month: ctx.month });
        state.decisions = next;
        // Settings follow what was decided, and what was queued for the month is emptied.
        settleSettings(state.settings, next);
        // Applications whose day has come are decided on the bank as the last month left it, the game drawing on their odds; then this month's are filed (10 §7). Offices are filed as they are started, below.
        const due = state.applications.pending.some((entry) => entry.decides <= ctx.month);
        const outcomes = decideApplications(catalog, state, ctx.month, due && ctx.mode === 'stochastic' ? ctx.rngFor('regulation', APPLICATION_DRAWS) : null, state.changes);
        fileMonthApplications(catalog, state, next, ctx.month, opening, state.changes);
        // Membership asked for before the bank opens is decided as it opens, as the odds make likely.
        if (opening) outcomes.push(...decideApplications(catalog, state, ctx.month, null, state.changes));
        decidedAlerts(state, ctx.month, outcomes);
        // What was asked of partners: offers accepted, programs changed and ended (07 §14).
        stepPartnerActions(catalog, state.programs, next.partnerActions, ctx.month, state.changes);
        state.programs.participations.month = { diligence: 0, declined: 0 };
        // Offices: remodels done and leases renewed; those whose notice has run close, those whose day has come open, and what is decided for this month is done.
        work.premises.leaving = [];
        work.premises.sold = [];
        state.premises.month = emptyPremisesMonth();
        tendOffices(catalog, state, ctx.month);
        if (markets) advanceOffices(catalog, markets, state, next, ctx.month, state.changes, work.premises);
        state.bank.cblrElected = next.cblrElected;
        work.funding = null;
      },
    ],
  };
}
