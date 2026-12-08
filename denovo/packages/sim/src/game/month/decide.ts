/** The month's first phase: the other banks decide, and the player's settings become the decisions the month runs on. */
import { appetiteOf, bandOf, decideFunding, fundingRatio, fundingRuleOf, mortgageRuleOf, newMoneyOnlyOf, returnFloorOf, stepAutomation } from '../../agents/assemble';
import { policySignals } from '../policy';
import { approvalsAllowed, stepApprovals, stepPartnerActions } from '../programs';
import { assembleDecisions, diffDecisions, settleSettings } from '../decisions';
import { advanceOffices } from '../network';
import { restrictionsOf } from '../enforcement';
import { type EngineParts, type MonthSteps, type MonthWork } from './parts';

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
          industryMonth.decide(state.industry, state.rates, state.markets && markets ? fundingNeed : undefined, tightening);
        }
        work.depositFactors = null;
        work.loanOriginations = null;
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
        const next = assembleDecisions(catalog, state.settings, state.rates, ctx.month, state.franchise?.survey ?? null, state.automation, signals.material, state.bank.capital ? state.bank.capital.wellCapitalized : true, { prevailingRates: restrictionsOf(catalog, state, ctx.month).prevailingRates, surveyRange: state.franchise?.surveyRange ?? null, funding: signals.funding ?? null, rateRisk: signals.rateRisk ?? null, ratio });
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
        // Approvals whose day has come are decided on the bank's capital as last measured, and this month's applications begin (07 §13).
        const decided = stepApprovals(catalog, state.programs, next.applications, ctx.month, approvalsAllowed(catalog, state), state.changes);
        if (decided.granted.length > 0) state.alerts.push({ kind: 'approvalGranted', severity: 'amber', month: ctx.month, ratio: decided.granted.length });
        if (decided.refused.length > 0) state.alerts.push({ kind: 'approvalRefused', severity: 'amber', month: ctx.month, ratio: decided.refused.length });
        // What was asked of partners: offers accepted, programs changed and ended (07 §14).
        stepPartnerActions(catalog, state.programs, next.partnerActions, ctx.month, state.changes);
        state.programs.participations.month = { diligence: 0, declined: 0 };
        // Offices: those whose day has come open, and those decided for this month are started.
        if (markets) advanceOffices(catalog, markets, state, next.offices, ctx.month, state.changes);
        state.bank.cblrElected = next.cblrElected;
        work.funding = null;
      },
    ],
  };
}
