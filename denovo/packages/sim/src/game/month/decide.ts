import { lockPrimary, prepareLoanMonth } from './loans';
import {supervisedPrograms} from '../compliance';
import { placements } from '../../industry/placement';
import { lockMandates } from '../../governance/consent';
/** The month's first phase: the other banks decide, and the player's settings become the decisions the month runs on. */
import { APPLICATION_KINDS } from '@denovo/config';
import { appetiteOf, bandOf, decideFunding, feeRuleOf, fundingRatio, fundingRuleOf, marketingRuleOf, mortgageRuleOf, newMoneyOnlyOf, returnFloorOf, stepAutomation } from '../../agents/assemble';
import { feeFamilies } from '../../agents/fee-policy';
import { refreshMonths } from '../../agents/technology-policy';
import { SATISFACTION_SCORES } from '@denovo/config';
import type { Catalog } from '../../bank/catalog';
import type { MarketModel } from '../../markets/model';
import { technologyRuleOf } from '../decisions/technology';
import { networkRuleOf } from '../decisions/premises';
import { policySignals } from '../policy';
import { followHand } from '../../businesses/who-decides';
import { stepPartnerActions } from '../programs';
import { APPLICATION_DRAWS, decideApplications, fileMonthApplications, type ApplicationOutcome } from '../applications';
import type { Alert, GameState } from '../state';
import { assembleDecisions, diffDecisions, settleSettings } from '../decisions';
import { advanceOffices, networkView } from '../network';
import { januaryRaise } from '../staffing';
import { emptyPremisesMonth, tendOffices } from '../premises';
import { restrictionsOf } from '../enforcement';
import { INDUSTRY_STARTS, type EngineParts, type MonthSteps, type MonthWork } from './parts';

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
        prepareLoanMonth(parts, work, state, ctx);
        if (state.settings.filings.length || state.settings.offices.length) lockMandates(catalog, markets, state);
        const decideIndustry = () => {
          // The other banks decide on what they knew at the end of last month, as the player does.
          // Where deposits are cleared among banks, a bank's rates also answer to its need for funding.
          if (state.industry && industryMonth) {
            const read = (name: string) => (state.macro ? ((state.macro.values[catalog.macro.layout.index[name] ?? -1] as number | undefined) ?? 0) : 0);
            const tightening = state.macro ? { consumer: read('tighteningConsumer'), business: read('tighteningBusiness'), commercialRealEstate: read('tighteningCommercialRealEstate') } : null;
            // Their costs follow consumer prices and January's raise, as the bank's own do.
            const january = calendar.monthOfYear(ctx.month) === config.staffing.raises.monthOfYear;
            const economy = { priceIndex: state.macro ? read('consumerPriceIndex') : 0, raise: january ? januaryRaise(catalog, state) : 0 };
            // A replay of the banks' past leaves what they did about their size to the record (6.7.8): none slows under a threshold, and their costs are as filed.
            industryMonth.decide(state.industry, state.rates, state.markets && markets ? fundingNeed : undefined, tightening, work.driven === null, economy, calendar.monthOfYear(ctx.month) === 1 && ctx.mode === 'stochastic' ? { draw: (bank) => ctx.rngFor('agents', INDUSTRY_STARTS + bank) } : undefined);
            if(work.driven===null && parts.industry && industryMonth.runs) placements(parts.industry,state.industry,industryMonth.runs.capital,ctx.month,tightening?.business??0);
          }
        };
        // Keep historical and idle timing. A primary lock must also
        // capture the assembled queues before either party acts. Banks that
        // only trade with each other lock on the prior close either way.
        const desk = work.loans.trade && !work.loans.bystander;
        if (!desk) decideIndustry();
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
        // Price funded HSA accounts on the normal capped savings rule.
        // The program desk alone acquires and settles their principal.
        const hsa=state.entityBooks?.services?.desks.some(d=>d.pool==='programs'&&d.completed===undefined&&
          state.businesses.cases.some(b=>b.id===d.id&&b.terms.line==='hsa_custodian'));
        const settings=hsa?{...state.settings,depositOffered:state.settings.depositOffered.map((v,i)=>v||catalog.deposits[i]?.id==='hsa')}:state.settings;
        const next = assembleDecisions(catalog, settings, state.rates, ctx.month, state.franchise?.survey ?? null, state.automation, signals.material, state.bank.capital ? state.bank.capital.wellCapitalized : true, {
          prevailingRates: restrictionsOf(catalog, state, ctx.month).prevailingRates,
          surveyRange: state.franchise?.surveyRange ?? null,
          funding: signals.funding ?? null,
          rateRisk: signals.rateRisk ?? null,
          compliance: signals.compliance ?? null,
          ratio,
          model: state.setup.businessModel,
          staffing: signals.staffing ?? null,
          fees: signals.fees ?? null,
          marketing: signals.marketing ?? null,
          network: signals.network ?? null,
          technology: signals.technology ?? null,
        });
        const modes = state.settings.modes;
        const fundingMode = state.settings.modes.funding;
        const depositMode = state.settings.modes.depositPricing;
        // Staffing taken back by hand: an order that names a policy is the hand's, and what was in force stays. Read beside the month's signed orders, which the list below replaces.
        const kept = followHand(catalog, state);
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
          ...(modes.fees !== 'manual' ? { feeFloor: feeRuleOf(catalog, modes.fees, state.settings).floor } : {}),
          ...(modes.marketing !== 'manual' ? { paybackCeiling: marketingRuleOf(catalog, modes.marketing, state.settings).paybackCeiling } : {}),
          ...(modes.technology !== 'manual' ? { refreshMonths: refreshMonths(config.policies.technology, technologyRuleOf(catalog, modes.technology, state.settings)) } : {}),
        });
        if (ctx.mode === 'stochastic') state.changes.push(...kept);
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
        // What Phase 7's department heads and policies flag and do not do (26 §2): a score near the floor on fees, branches that contribute too little. In the game alone.
        if (ctx.mode === 'stochastic') flagOperations(catalog, markets, state, ctx.month);
        state.decisions = next;
        lockPrimary(parts, work, state, ctx);
        if (desk) decideIndustry();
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
        stepPartnerActions(catalog, state.programs, next.partnerActions, ctx.month, state.changes,supervisedPrograms(state)-state.programs.partners.programs.length);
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

/**
 * Each quarter: a department head running fees tells the player of a score that stands near its floor
 * or under it (26 §2: it keeps its preset, and flags); a policy or a department head running the branch
 * network tells the player of the branches open a year that contribute less than the least they should
 * (closures always ask: 26 §4).
 */
function flagOperations(catalog: Catalog, markets: MarketModel | null, state: GameState, month: number): void {
  const { modes } = state.settings;
  const policies = catalog.config.policies;
  if (modes.fees === 'delegated' && month % policies.fees.everyMonths === 0 && state.summaries.length > 0) {
    const floor = policies.fees.house.floor;
    const scores = [...new Set(feeFamilies(catalog).scores.flat())].sort((a, b) => a - b);
    for (const s of scores) {
      const score = state.satisfaction.score[s] as number;
      if (score < floor + policies.fees.atRisk) state.alerts.push({ kind: 'feesAtRisk', severity: score < floor ? 'red' : 'amber', month, policy: SATISFACTION_SCORES[s] ?? 'retail', ratio: score, assumed: floor });
    }
  }
  const network = policies.branchNetwork;
  if (modes.branchNetwork === 'manual' || month % network.everyMonths !== 0 || !markets || state.premises.offices.length < 2) return;
  const view = networkView(catalog, markets, state);
  if (!view) return;
  const least = networkRuleOf(catalog, modes.branchNetwork, state.settings).minimumContribution;
  const short = view.offices.filter((office) => !office.main && office.closes === null && office.kind !== 'lpo' && office.kind !== 'atm' && month - office.opened >= network.openMonths && office.contribution < least);
  if (short.length === 0) return;
  state.alerts.push({ kind: 'branchesShort', severity: 'amber', month, policy: short.map((office) => String(office.id)).join(','), ratio: short.length, amount: Math.round(Math.min(...short.map((office) => office.contribution)) * 100), assumed: least });
}
