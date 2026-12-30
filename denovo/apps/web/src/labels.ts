/** The words for what the engine reports by key: alerts, changes, modes, charters. */
import type { ApplicationKind, CreditDriver, BenchmarkId, BusinessModel, Charter, ControlMode, DecisionArea, DepositType, EconomicVolatility, FundingStep, HedgedItem, HedgeInstrument, InvestMethod, LiquidityLimit, LoanFamily, ManagementStyle, PcaCategory, SecuritySector, SpareCashUse } from '@denovo/config';
import { applicationsConfig, corporateRecordsUi, homeUi, depositBehaviorConfig, enforcementConfig, feesConfig, officesConfig, funnelConfig, hedgesConfig, investmentConfig, materialConfig, programsConfig, rateRiskConfig, runsConfig, securitiesConfig, segmentsConfig, technologyConfig, tiersConfig, workoutsConfig } from '@denovo/config';
import type { Alert, CblrTest, ChangeEntry, ChangeReason, MonthRef, RateLine, StopCondition, ValidationResult } from '@denovo/sim';
import { formatMoney, formatMonth, formatNumber, formatPercent, formatShareSet } from '@denovo/ui/format';
import { asReckoned } from './typed-figures';
import { businessChange, eventText, isBusinessChange, refusalReason, type LineOf } from './business-words';
import type { LoadFailure, NamedAlert } from './engine/api';

/** How long ago something was, in months: one or more. */
export const monthsAgo = (months: number): string => `${String(months)} ${months === 1 ? 'month' : 'months'} ago`;
export const monthName = (m: MonthRef) => formatMonth({ year: m.year, month: m.monthOfYear });

export const MODE_NAMES: Record<ControlMode, string> = { manual: 'Manual', policy: 'Policy', delegated: 'Delegated' };

export const AREA_NAMES: Record<DecisionArea | 'corporate', string> = {
  depositPricing: 'Deposit pricing',
  loanPricing: 'Loan pricing',
  securities: 'Securities',
  funding: 'Funding',
  rateRisk: 'Interest-rate risk',
  creditAdministration: 'Credit administration',
  materialLoans: 'Material loans',
  mortgageSales: 'Mortgage sales',
  allowance: 'Allowance for credit losses',
  compliance: 'Compliance',
  marketing: 'Marketing',
  staffing: 'Staffing',
  fees: 'Fees and features',
  branchNetwork: 'Branch network',
  technology: 'Technology and back office',
  corporate: 'Corporate',
};

/** The grades a large loan's file can carry, strongest first: the credit tiers, then the criticized grades. */
export const LOAN_GRADE_NAMES: readonly string[] = [...tiersConfig.commercial.names.map((name, tier) => `${tiersConfig.labels[tier] ?? ''} ${name}`.trim()), ...materialConfig.rating.criticized];
/** A grade as it reads inside a sentence: "T5 (higher risk)", "special mention"; "never" for a grade below zero. */
export const loanGradePhrase = (grade: number): string =>
  grade < 0 ? 'never' : grade < tiersConfig.labels.length ? `${tiersConfig.labels[grade] ?? ''} (${(tiersConfig.commercial.names[grade] ?? '').toLowerCase()})` : (materialConfig.rating.criticized[grade - tiersConfig.labels.length] ?? '').toLowerCase();

/** Kinds of lending a bank's loan products fall into. */
export const LOAN_FAMILY_NAMES: Record<LoanFamily, string> = {
  residential: 'Home loans',
  consumer: 'Consumer loans',
  commercial: 'Business loans',
  cre: 'Commercial real estate',
  ag: 'Farm loans',
  specialty: 'Other lending',
};

/** Kinds of lending as the bank's loans are counted: its products' and, apart from them, its loans to community development funds. */
export const LOAN_KIND_NAMES: Record<LoanFamily | 'community', string> = { ...LOAN_FAMILY_NAMES, community: 'Community development funds' };

/** The market rates a loan is priced from, as they read in a sentence. */
export const BENCHMARK_NAMES: Record<BenchmarkId, string> = {
  fedFunds: 'the federal funds rate',
  iorb: 'the rate on reserves',
  sofr: 'SOFR',
  prime: 'prime',
  mortgage30y: 'the 30-year mortgage rate',
  ust3m: 'the 3-month Treasury',
  ust6m: 'the 6-month Treasury',
  ust1y: 'the 1-year Treasury',
  ust2y: 'the 2-year Treasury',
  ust3y: 'the 3-year Treasury',
  ust5y: 'the 5-year Treasury',
  ust7y: 'the 7-year Treasury',
  ust10y: 'the 10-year Treasury',
  ust30y: 'the 30-year Treasury',
};

/** The customers a county's deposits belong to (05_markets_and_geography.md §3.1). */
export const SEGMENT_NAMES: Record<string, string> = {
  consumerTransaction: 'Households, checking',
  consumerSavings: 'Households, savings and money market',
  consumerTime: 'Households, certificates',
  smallBusiness: 'Small businesses',
  commercial: 'Larger businesses',
  publicFunds: 'Public bodies',
  highBalanceWealth: 'Wealthy households, large balances',
};

/** The kinds of deposit account, as a column or a sentence names them. */
export const DEPOSIT_KIND_NAMES: Record<DepositType, string> = {
  nib: 'Checking that pays no interest',
  ib_transaction: 'Interest checking',
  savings: 'Savings',
  mmda: 'Money market accounts',
  time: 'Certificates of deposit',
};
export const depositKindName = (kind: string): string => (DEPOSIT_KIND_NAMES as Record<string, string>)[kind] ?? kind;

/** Deposits a bank gathers with no office in the county. */
export const CHANNEL_NAMES: Record<string, string> = {
  corporate: 'Corporate deposits booked elsewhere',
  digital: 'Online banks',
  custodial: 'Custody and brokerage sweeps',
};

export const HOLDER_KIND_NAMES: Record<'bank' | 'creditUnion' | 'channel' | 'player', string> = { bank: 'Bank', creditUnion: 'Credit union', channel: 'No office here', player: 'Your bank' };

export const STYLE_NAMES: Record<ManagementStyle, string> = { handsOn: 'Hands-on', balanced: 'Balanced', chair: 'Chair' };

export const STYLE_NOTES: Record<ManagementStyle, string> = {
  handsOn: 'You make every decision yourself each month.',
  balanced: 'Deposit rates, loan pricing and standards, investments, funding, hedging, mortgage sales, marketing and fees follow rules you set. Department heads handle workouts, the review of large loans, the allowance, compliance, staffing, technology and the branch network. You decide offices and anything strategic.',
  chair: 'Department heads run day-to-day decisions. You set direction and step in when you choose.',
};

export const VOLATILITY_NAMES: Record<EconomicVolatility, string> = { calm: 'Calm', historical: 'Historical', turbulent: 'Turbulent' };

export const VOLATILITY_NOTES: Record<EconomicVolatility, string> = {
  calm: 'Recessions come less often and are more often mild. Fewer shocks.',
  historical: 'Recessions and shocks come about as often, and as hard, as they have since 1985.',
  turbulent: 'Recessions come more often and more of them are severe. More shocks.',
};

export const CHARTER_NAMES: Record<Charter, string> = { national: 'National bank', stateMember: 'State member bank', stateNonmember: 'State nonmember bank' };

export const CHARTER_FACTS: Record<Charter, { supervisor: string; chartered: string; note: string }> = {
  national: {
    supervisor: 'Office of the Comptroller of the Currency',
    chartered: 'Federal charter',
    note: 'One supervisor and one rulebook in every state. A member of the Federal Reserve System.',
  },
  stateMember: {
    supervisor: 'Federal Reserve and the state banking department',
    chartered: 'State charter',
    note: 'Chartered by the home state and a member of the Federal Reserve System.',
  },
  stateNonmember: {
    supervisor: 'FDIC and the state banking department',
    chartered: 'State charter',
    note: 'Chartered by the home state. The most common choice for a new community bank.',
  },
};

/** The line under the bank's name on its charter, by charter and home state. */
export function charterAuthority(charter: Charter, stateName: string): string {
  return charter === 'national' ? 'Office of the Comptroller of the Currency' : `${stateName} banking department`;
}

export const MODEL_NAMES: Record<BusinessModel, string> = { consumer: 'Consumer bank', commercial: 'Commercial bank' };

export const MODEL_FACTS: Record<BusinessModel, { strengths: string; watch: string }> = {
  consumer: {
    strengths: 'Many small deposits from households, and a spread of small loans.',
    watch: 'Loans grow slowly, and margins are thin while the bank is small.',
  },
  commercial: {
    strengths: 'Loans grow faster, and business customers bring their operating accounts.',
    watch: 'Fewer, larger loans: a single loss matters more, and business balances often exceed the insurance limit.',
  },
};

/** What each kind of examiners' finding is about. */
export const FINDING_NAMES: Readonly<Record<string, string>> = {
  liquidityLimits: 'liquidity outside the board’s limits',
  rateRiskLimits: 'interest-rate risk outside the board’s limits',
  depositAssumptions: 'assumptions about deposits that no longer hold',
  investmentPolicy: 'securities outside the investment policy',
  capitalAllIn: 'capital too thin with the marks on securities counted',
  concentration: 'commercial real estate past the supervisors’ guidance',
  propertyHeld: 'foreclosed property held past the legal limit',
  partnerOversight: 'more lending through partners than third-party risk oversees',
  allowance: 'an allowance for credit losses short of what the model calls for',
  bsaAml: 'weaknesses in the BSA/AML program',
  consumer: 'weaknesses in consumer compliance',
  itCyber: 'weaknesses in IT and cybersecurity',
  thirdParty: 'weaknesses in third-party risk management',
  privacy: 'weaknesses in the privacy program',
};

/** The platforms a bank runs on, their tiers and the system upgrades, as the player knows them. */
export const PLATFORM_NAMES: Readonly<Record<string, string>> = { core: 'core system', digital: 'digital banking', origination: 'loan origination system' };
export const TIER_NAMES: Readonly<Record<string, string>> = { basic: 'Basic', standard: 'Standard', premium: 'Premium' };
/** What was done with an office, as the change list ends its line after the kind of office, and the kinds' names. */
const OFFICE_LINE_PHRASES: Readonly<Record<string, string>> = { started: 'started', opened: 'opened', notice: 'given notice to close', closed: 'closed', sold: 'sold with its deposits', relocating: 'being moved', relocated: 'moved', remodelling: 'being remodelled', converting: 'being converted to a branch', converted: 'converted to a branch' };
const OFFICE_KIND_NAMES = new Map(Object.entries(officesConfig.kinds).map(([id, kind]) => [id, kind.name] as const));
/** The bank's functions, its back office and its postures, as the change list names them. */
export const STAFF_FUNCTION_NAMES: Readonly<Record<string, string>> = { executive: 'Executives', finance: 'Finance', riskCompliance: 'Risk and compliance', creditAdministration: 'Credit administration', lending: 'Lenders', operations: 'Operations and servicing', branches: 'Branches and offices', technology: 'Technology', support: 'Support' };
export const POSTURE_NAMES: Readonly<Record<string, string>> = { lean: 'Lean', standard: 'Standard', generous: 'Generous' };
export const BACK_OFFICE_NAMES: Readonly<Record<string, string>> = { internalAudit: 'Internal audit', loanReview: 'Independent loan review', itSecurity: 'IT security and monitoring', almModeling: 'Interest-rate risk and ALM modelling', payroll: 'Payroll, HR and benefits' };
export const MARKETING_TARGET_NAMES: Readonly<Record<string, string>> = { checking: 'Checking accounts', savings: 'Savings accounts', certificates: 'Certificates', mortgage: 'Mortgages', cards: 'Agent cards', consumerLoans: 'Consumer loans', wealth: 'Wealthy households', smallBusiness: 'Small businesses', businessLoans: 'Business loans', commercial: 'Larger businesses' };
const UPGRADE_NAMES = new Map(technologyConfig.upgrades.map((upgrade) => [upgrade.id, upgrade.name]));
/** Each kind of operational incident, opening a sentence. */
export const HAZARD_PHRASES: Readonly<Record<string, string>> = {
  hurricane: 'a hurricane',
  coastalFlood: 'a coastal flood',
  inlandFlood: 'a river flood',
  tornado: 'a tornado',
  hail: 'hail',
  wildfire: 'a wildfire',
  earthquake: 'an earthquake',
  winterWeather: 'a winter storm',
};
const INCIDENT_PHRASES: Readonly<Record<string, string>> = {
  cyber: 'A cyber incident at the bank, with customers’ data exposed,',
  outage: 'An outage of the bank’s systems for more than a day',
  fraud: 'A fraud by an employee or a borrower',
  wireFraud: 'A fraudulent wire transfer',
  lawsuit: 'A lawsuit, settled,',
  reputation: 'A storm on social media over how the bank treats its customers',
};

/** The compliance programs, as the player knows them. */
export const PROGRAM_NAMES: Readonly<Record<string, string>> = { bsaAml: 'BSA/AML', consumer: 'consumer compliance', itCyber: 'IT and cybersecurity', thirdParty: 'third-party risk', privacy: 'privacy' };

const money = (dollars: number | undefined) => formatMoney(dollars ?? 0);
const ratio = (value: number | undefined) => formatPercent(value ?? 0, { kind: 'ratio' });

/** The framework's four tests, as a row names them. */
export const CBLR_TEST_NAMES: Record<CblrTest, string> = { assets: 'Total assets', offBalance: 'Off the balance sheet, of assets', trading: 'Trading assets and liabilities, of assets', leverage: 'Tier 1 leverage ratio' };

/** One sentence per alert: what happened, with its figure. */
export function alertText(alert: NamedAlert): string {
  switch (alert.kind) {
    case 'borrowedFunds':
      return `The bank borrowed ${money(alert.amount)} overnight to keep cash at its minimum.`;
    case 'securitiesSoldForCash':
      return `Securities of ${money(alert.amount)} were sold to raise cash.`;
    case 'cashBelowMinimum':
      return `Cash ended the month ${money(alert.amount)} below the operating minimum.`;
    case 'loansTurnedAway':
      return alert.limit === 'liquidity'
        ? `The bank turned away ${money(alert.amount)} of loans: with its bills and the draws its borrowers have asked for to pay, and before the month’s repayments, lending more would have taken its liquid assets under the least the board allows.`
        : alert.limit === 'wholesale'
          ? `The bank turned away ${money(alert.amount)} of loans: funding them would have taken its wholesale funding over the most the board allows.`
          : alert.policy === 'undrawnLines'
            ? `The bank turned away ${money(alert.amount)} of loans: the money it could still raise stands behind lines its borrowers may yet draw.`
            : alert.policy === 'growthHeld'
              ? `The bank turned away ${money(alert.amount)} of loans: the hold on its growth, by its business plan or its supervisors, left it no room to fund them.`
              : `The bank turned away ${money(alert.amount)} of loans it had no money to fund.`;
    case 'lendersAtCapacity':
      return `Borrowers approved for ${money(alert.amount)} went to other lenders: the bank’s lenders could not close their loans in time.`;
    case 'overLendingLimit':
      return `Borrowers asking for ${money(alert.amount)} were turned away: their loans were over the bank’s limit on one borrower, and it sells no part of a loan to other banks.`;
    case 'largeLoanDowngraded':
      return `A review graded loans kept one by one owing ${money(alert.amount)} special mention or worse. They are under Material loans.`;
    case 'largeLoanLeft':
      return `Asked for more collateral, borrowers owing ${money(alert.amount)} paid their loans off and took them to other lenders.`;
    case 'largeLoanBehind':
      return `Loans kept one by one owing ${money(alert.amount)} went 90 days late.`;
    case 'largeLoanChargedOff':
      return `${money(alert.amount)} was charged off on loans kept one by one.`;
    case 'propertyTaken':
      return `A foreclosure was completed on a loan kept one by one: the bank now holds its property, booked at ${money(alert.amount)}.`;
    case 'propertySold':
      return `Property taken on a loan kept one by one was sold for ${money(alert.amount)}.`;
    case 'approvalGranted':
      return `${applicationsDecided(alert, true)}${(alert.policy ?? '').split(',').includes('guaranteedLending') ? ' The loans an approval to lend under a guarantee covers can now be added under Products.' : ''}`;
    case 'approvalRefused':
      return `${applicationsDecided(alert, false)} The regulator read the bank’s capital, its last examination’s rating, its record under the Community Reinvestment Act and any action it is under. It may apply again in ${String(applicationsConfig.reapplyMonths)} months.`;
    case 'organization':
      return alert.policy ? eventText(alert.policy, alert.line) : 'Corporate structure changed.';
    case 'approvalLost': {
      const lost = (alert.policy ?? '').split(',').filter((id) => id !== '');
      const approvals = lost.filter((id) => id !== 'brokeredWaiver').map((id) => APPROVAL_NAMES.get(id) ?? id);
      const parts = [approvals.length > 0 ? `its approval as ${approvals.join(' and as ')} was withdrawn, and the loans it covered are no longer offered` : '', lost.includes('brokeredWaiver') ? 'its waiver to take brokered deposits has lapsed' : ''].filter((part) => part !== '');
      return `The bank ${parts.join('; ')}. An approval is withdrawn from a bank short of capital or under a consent order; a waiver lasts while the bank is adequately capitalized, at most ${String(applicationsConfig.waiverMonths / 12)} years.`;
    }
    case 'partnerOffers':
      return (alert.ratio ?? 1) > 1 ? `${String(alert.ratio)} partners have offered to send the bank loans. Their offers are under Programs.` : 'A partner has offered to send the bank loans. Its offer is under Programs.';
    case 'partnerRecordWorse':
      return (alert.ratio ?? 1) > 1 ? `The loans ${String(alert.ratio)} partners send are defaulting early well over the records those partners gave. Their programs are under Programs.` : 'The loans a partner sends are defaulting early well over the record it gave. Its program is under Programs.';
    case 'participationDeclined':
      return `The bank looked into parts of other banks’ loans it meant to buy and walked away from ${money(alert.amount)} of them.`;
    case 'brokeredRefused':
      return `Brokered certificates of ${money(alert.amount)} were not sold: a bank must be well capitalized to sell or renew them. What came due was paid out.`;
    case 'depositsUnsecured':
      return `Local governments withdrew ${money(alert.amount)}: the bank no longer had the securities to pledge for it.`;
    case 'depositRatesCapped':
      return 'The bank is not well capitalized, so what it pays on deposits was held to the national rate cap.';
    case 'depositsForRate':
      return `${formatPercent(alert.ratio ?? 0, { kind: 'ratio', decimals: 0 })} of the bank’s deposits, ${money(alert.amount)}, came for the rate it pays over its market. Such money leaves as fast as it came once the bank stops paying for it, is repriced almost point for point, and is the first to go in a run.`;
    case 'moneyFundsDrawing':
      return `Depositors are moving money to money market funds: ${money(alert.amount)} this month, from savings and money market accounts that pay more than ${(depositBehaviorConfig.moneyFunds.threshold * 100).toFixed(1)} points under what a fund yields.`;
    case 'interchangeCapped':
      return `The bank’s assets were ${money(alert.amount)} last December 31, over the threshold of the cap on debit interchange: from this month it earns the capped fee on each purchase with its customers’ cards.`;
    case 'advanceRefused':
      return `The Federal Home Loan Bank did not lend ${money(alert.amount)} the bank asked for: it lends to a member with the capital and the collateral for it, up to its limit.`;
    case 'fedFundsLinesCut':
      return `Other banks cut the lines they lend to the bank on overnight: ${money(alert.amount)} it would have borrowed there had to be found elsewhere.`;
    case 'discountWindowUsed':
      return `The bank owes ${money(alert.amount)} at the Federal Reserve’s discount window.`;
    case 'collateralShort':
      return `What the bank has borrowed is ${money(alert.amount)} more than its collateral secures.`;
    case 'liquidityLimitBreached':
      return limitText(alert);
    case 'heldToMaturityTainted':
      return `The bank sold or moved securities out of held to maturity. ${(alert.amount ?? 0) > 0 ? `All ${money(alert.amount)} left there is now available for sale and marked to market, and it` : 'Nothing is left there, and it'} may hold nothing to maturity for ${investmentConfig.heldToMaturity.taintMonths} months.`;
    case 'investmentPolicyBreached':
      return policyText(alert);
    case 'unrealizedLossesLarge':
      return `Unrealized losses on securities and hedges come to ${money(alert.amount)} after tax, ${formatPercent(alert.ratio ?? 0, { kind: 'ratio', decimals: 0 })} of the bank’s common equity tier 1 capital. Regulatory capital leaves them out; depositors and investors do not.`;
    case 'rateRiskLimitBreached':
      return rateLimitText(alert);
    case 'rateAssumptionOff':
      return alert.policy === 'beta'
        ? `Since the policy rate last turned the bank’s deposits have been repriced by ${formatNumber(alert.ratio ?? 0, { decimals: 2 })} of its move, where the bank assumes ${(alert.assumed ?? 0).toFixed(2)}. Its measures of interest-rate risk rest on that assumption.`
        : `Over the last year ${formatPercent(alert.ratio ?? 0, { kind: 'ratio', decimals: 0 })} of the bank’s deposits without a term were withdrawn, where the lives it assumes have ${formatPercent(alert.assumed ?? 0, { kind: 'ratio', decimals: 0 })} leaving in a year. Its measures of interest-rate risk rest on that assumption.`;
    case 'hedgeRefused':
      return `Hedges of ${money(alert.amount)} were not written: a dealer writes a hedge for a bank with the capital to stand behind it, of at least ${formatMoney(hedgesConfig.smallestNotional * 100)}, and for no more than the bank has to hedge.`;
    case 'hedgesBeyondHedged':
      return `The bank’s hedges of ${HEDGED_ITEM_NAMES[alert.policy ?? ''] ?? 'its balances'} now come to ${money(alert.amount)} more than it holds of them. A hedge with nothing behind it is a bet on rates.`;
    case 'runRiskElevated':
      return `The bank’s depositors are uneasy. Its run score is ${(alert.ratio ?? 0).toFixed(2)}, and a run may begin from ${runsConfig.score.threshold}. They weigh how much of their money is over the insurance limit, the bank’s capital with its unrealized losses counted, and what it has been losing.`;
    case 'depositRun':
      return `Depositors are running. ${money(alert.amount)} left this month, ${formatPercent(alert.ratio ?? 0, { kind: 'ratio', decimals: 0 })} of what the bank held over the insurance limit. While the run lasts other banks lend it nothing on its lines and brokers sell none of its certificates.`;
    case 'depositRunEnded':
      return `The run on the bank is over. It took ${money(alert.amount)} of deposits in all.`;
    case 'banksRunOn':
      return (alert.ratio ?? 1) > 1
        ? `Runs began at ${String(alert.ratio)} other banks holding ${money(alert.amount)} of deposits. Depositors everywhere now look harder at banks like them: those with much uninsured money and losses on their securities.`
        : `A run began at another bank holding ${money(alert.amount)} of deposits. Depositors everywhere now look harder at banks like it: those with much uninsured money and losses on their securities.`;
    case 'emergencyFacilityOpened':
      return `The Federal Reserve opened an emergency facility for ${String(alert.ratio ?? runsConfig.facility.months)} months. While it is open the discount window lends against securities at what they cost, and alarm no longer spreads from one bank’s depositors to another’s.`;
    case 'netInterestNegative':
      return `The bank paid ${money(alert.amount)} more in interest this month than it earned. What it pays on its deposits and borrowings stands above what its loans, securities and cash earn.`;
    case 'propertyConcentration':
      return `Commercial real estate lending is ${(alert.ratio ?? 0).toFixed(1)} times the supervisors’ guidance for the bank’s capital. Its property loans answer more sharply to the economy while it is.`;
    case 'nonperformingLoans':
      return `Loans 90 days late or no longer accruing are ${formatPercent(alert.ratio ?? 0)} of loans, ${money(alert.amount)}.`;
    case 'notWellCapitalized':
      return `The bank is no longer well capitalized. Its leverage ratio is ${ratio(alert.ratio)}.`;
    case 'deNovoLeverageShortfall':
      return `The leverage ratio of ${ratio(alert.ratio)} is below the 8% required of a new bank.`;
    case 'capitalBelowTarget': {
      const missed = (alert.policy ?? '').split(',').filter((id) => id !== '').map((id) => CAPITAL_TARGET_NAMES[id] ?? id);
      return `Capital has fallen below the bank’s own target for its ${missed.join(' and ')}, now ${ratio(alert.ratio)}. The regulators’ lines are lower; the targets are what the bank grows against.`;
    }
    case 'examScheduled':
      return `The bank’s examiners have sent their first-day letter: a full-scope examination begins next month. It will cost about ${money(alert.amount)} in fees and the time of the bank’s people, and the report follows two months after.`;
    case 'examReport': {
      const digits = (alert.policy ?? '').split('');
      const names = ['capital', 'asset quality', 'management', 'earnings', 'liquidity', 'sensitivity to market risk'];
      return `The examiners’ report is in: a composite rating of ${String(alert.ratio ?? 0)} (1 is the strongest, 5 the weakest). By component: ${names.map((name, i) => `${name} ${digits[i] ?? '?'}`).join(', ')}.${(alert.ratio ?? 0) >= 3 ? ' A rating of 3 or worse draws the supervisors’ closer attention.' : ''}`;
    }
    case 'examFindings': {
      const kinds = (alert.policy ?? '').split(',').filter((id) => id !== '').map((id) => FINDING_NAMES[id] ?? id);
      return `The examiners’ report brings ${kinds.length === 1 ? 'a finding' : `${String(kinds.length)} findings`}: ${kinds.join('; ')}. Each must be met by its deadline; one left unmet weighs on the bank’s rating of management and draws the supervisors closer.`;
    }
    case 'findingsMet': {
      const kinds = (alert.policy ?? '').split(',').filter((id) => id !== '').map((id) => FINDING_NAMES[id] ?? id);
      return `The examiners’ ${kinds.length === 1 ? 'finding is' : 'findings are'} met: ${kinds.join('; ')}.`;
    }
    case 'findingsPastDue': {
      const kinds = (alert.policy ?? '').split(',').filter((id) => id !== '').map((id) => FINDING_NAMES[id] ?? id);
      return `${kinds.length === 1 ? 'A finding has' : `${String(kinds.length)} findings have`} passed ${kinds.length === 1 ? 'its' : 'their'} deadline unmet: ${kinds.join('; ')}. The next exam judges management on them, and a weakness in a compliance program left unmended may bring a civil money penalty.`;
    }
    case 'civilMoneyPenalty':
      if (alert.policy === 'consentOrder') return `The consent order comes with a civil money penalty of ${money(alert.amount)}, paid next month. A penalty is not deductible for tax.`;
      return `The bank is assessed a civil money penalty of ${money(alert.amount)} for weaknesses in its ${PROGRAM_NAMES[alert.policy ?? ''] ?? 'compliance'} program. A penalty is not deductible for tax.`;
    case 'enforcementAction': {
      const why = alert.ratio !== undefined ? ` after a report rating the bank ${String(alert.ratio)}` : ' after an examiners’ finding passed its deadline unmet';
      return `The bank’s regulator has put it under ${ACTION_PHRASES[alert.policy ?? ''] ?? 'an enforcement action'}${why}. ${ACTION_TERMS[alert.policy ?? ''] ?? ''}`.trim();
    }
    case 'enforcementLifted':
      return alert.policy === 'none' ? 'The regulator has lifted the enforcement action: the bank is under none.' : `The regulator has eased the enforcement action to ${ACTION_PHRASES[alert.policy ?? ''] ?? 'a lesser one'}. ${ACTION_TERMS[alert.policy ?? ''] ?? ''}`.trim();
    case 'problemBankListed':
      return `With a composite rating of ${String(alert.ratio ?? 0)}, the bank is on the FDIC’s list of problem banks. It is counted among them in what the FDIC publishes, and examined more closely.`;
    case 'problemBankDelisted':
      return `With a composite rating of ${String(alert.ratio ?? 0)}, the bank is off the list of problem banks.`;
    case 'capitalRestoration':
      return `The bank is undercapitalized, its leverage ratio at ${ratio(alert.ratio)}. The law calls for a capital restoration plan: until it is restored the bank may not grow its assets past the last quarter’s average, open an office, add a kind of lending or a partner, or take brokered deposits.`;
    case 'satisfactionLow':
      return `${SCORE_PHRASES[alert.policy ?? ''] ?? 'Customers’'} satisfaction has fallen to ${(alert.ratio ?? 0).toFixed(0)}, under 50: more of them leave each month than the bank keeps, and fewer new ones choose it.`;
    case 'satisfactionFlight':
      return `${SCORE_PHRASES[alert.policy ?? ''] ?? 'Customers’'} satisfaction has fallen to ${(alert.ratio ?? 0).toFixed(0)}, under 35: they are leaving the bank in numbers, and a run would find them quick to go.`;
    case 'satisfactionRecovered':
      return `${SCORE_PHRASES[alert.policy ?? ''] ?? 'Customers’'} satisfaction is back to ${(alert.ratio ?? 0).toFixed(0)}, over 60: the bank has won them back.`;
    case 'technologyLive': {
      const [what = '', tier = ''] = (alert.policy ?? '').split(':');
      if (what === 'upgrade') return `${UPGRADE_NAMES.get(tier) ?? 'An upgrade'} is live.`;
      return `The bank’s ${PLATFORM_NAMES[what] ?? 'platform'} now runs on the ${TIER_NAMES[tier]?.toLowerCase() ?? ''} tier, as good as new.`;
    }
    case 'platformAging':
      return `The bank’s ${PLATFORM_NAMES[alert.policy ?? ''] ?? 'platform'} is ${(alert.ratio ?? 0).toFixed(0)} years old: its fees and the odds of an outage or a cyber incident rise each year until it is refreshed or converted.`;
    case 'operationalIncident': {
      const [kind = '', family = ''] = (alert.policy ?? '').split(':');
      if (kind === 'keyPerson') return `Lenders left for a competitor. Lost ${(LOAN_FAMILY_NAMES[family as LoanFamily] ?? 'loan').toLowerCase()} lending capacity equals ${(alert.ratio ?? 0).toFixed(1)} full-time equivalents. Hiring takes several months.`;
      return `${INCIDENT_PHRASES[kind] ?? 'An operational incident'} cost the bank ${money(alert.amount)}.`;
    }
    case 'disasterStruck': {
      const kinds = (alert.policy ?? '').split(',').map((id) => HAZARD_PHRASES[id] ?? 'a disaster');
      const counties = alert.assumed ?? 1;
      return `${kinds.map((kind, k) => (k === 0 ? kind.charAt(0).toUpperCase() + kind.slice(1) : kind)).join(' and ')} struck ${counties === 1 ? 'a county' : `${String(counties)} counties`} where the bank has an office, and destroyed ${money(alert.amount)} of buildings, ${ratio(alert.ratio)} of all there${counties === 1 ? '' : ' in the county hit worst'}. Money from insurers and federal aid comes to accounts there over nine months and leaves again as people rebuild.`;
    }
    case 'officesStruck': {
      const shut = alert.ratio ?? 0;
      return `The storm cost the bank’s own offices ${money(alert.amount)} in repairs insurers do not pay${shut > 0 ? ' and in clearing up' : ''}.${shut > 0 ? ` ${shut === 1 ? 'One office is' : `${String(shut)} offices are`} shut for ${(alert.assumed ?? 1) === 1 ? 'the month' : `${String(alert.assumed)} months`}, and ${shut === 1 ? 'wins' : 'win'} no customers until then.` : ''}`;
    }
    case 'supplierFailed': {
      const months = alert.ratio ?? 1;
      return `${alert.policy ?? 'A supplier'} has failed. Its work stops for ${months === 1 ? 'a month' : `${String(months)} months`}, and every line that relies on it takes on nothing new until a successor is in place. Some lines must then be restarted${(alert.amount ?? 0) > 0 ? `. Working around it cost the bank ${money(alert.amount)}` : ''}.`;
    }
    case 'feesAtRisk':
      return `${SCORE_PHRASES[alert.policy ?? ''] ?? 'Customers’'} satisfaction stands at ${(alert.ratio ?? 0).toFixed(0)}, ${Math.round(alert.ratio ?? 0) < Math.round(alert.assumed ?? 0) ? 'under' : 'near'} the floor of ${(alert.assumed ?? 0).toFixed(0)} the department head holds fees to. It keeps the fees as they are: lower them, or set fees by policy, to win the customers back.`;
    case 'branchesShort': {
      const count = alert.ratio ?? 0;
      return `${count === 1 ? 'A branch contributes' : `${String(count)} branches contribute`} less than the ${money(alert.assumed)} a year it should after transfer pricing${count === 1 ? '' : `, the weakest ${money((alert.amount ?? 0) / 100)}`}. Closing, selling or moving a branch is your decision: see Network.`;
    }
    case 'marketingFairLending':
      return `The bank’s lending marketing reaches low- and moderate-income counties at ${ratio(alert.ratio)} of their share of its assessment area. Examiners read marketing that avoids them as a fair lending risk: the odds of a consumer compliance finding rise until it reaches them again.`;
    case 'lendingHeld':
      return `${money(alert.amount)} of new loans were turned away while lending runs by policy or by a department head: ${LENDING_HELD_PHRASES[alert.policy ?? ''] ?? 'the growth gate held them'}. Those borrowers went to other lenders.`;
    case 'growthHeld':
      return alert.policy === 'planFunding'
        ? 'The bank’s wholesale funding has passed what its de novo business plan allows. It may raise no more through brokers, rate boards or term advances without the regulator’s non-objection.'
        : `The bank’s growth is held by ${GROWTH_HOLDER_PHRASES[alert.policy ?? ''] ?? 'its regulator'}${alert.amount !== undefined ? `: its assets may come to no more than ${money(alert.amount)}` : ''}. It takes in no more new money, and borrows no more to lend, than that leaves room for.`;
    case 'planDeparture': {
      const away = alert.ratio ?? 0;
      // Only the part that shows as a departure is told.
      const assets = Math.abs(away) >= 0.0005 ? `its assets stand ${formatPercent(Math.abs(away), { kind: 'ratio' })} ${away >= 0 ? 'over' : 'under'} the plan’s` : '';
      const funding = (alert.assumed ?? 0) >= 0.0005 ? `its wholesale funding for a term is ${formatPercent(alert.assumed ?? 0, { kind: 'ratio' })} of assets over the plan’s` : '';
      return `The bank has departed from the business plan approved with its charter: ${[assets, funding].filter((part) => part !== '').join(', and ')}. Examiners judge management on how far it stands from the plan in its first three years.`;
    }
    case 'craReport': {
      const [rating = '', size = '', tests = ''] = (alert.policy ?? '').split(';');
      // A smaller bank's tests are satisfactory, high or low; a large bank's are told which.
      const testRating = (id: string) => (size !== 'large' && (id === 'highSatisfactory' || id === 'lowSatisfactory') ? CRA_RATING_NAMES.satisfactory : (CRA_RATING_NAMES[id] ?? id));
      const byTest = tests.split(',').filter((part) => part !== '').map((part) => {
        const [test = '', of = ''] = part.split(':');
        return `${CRA_TEST_NAMES[test] ?? test} ${testRating(of)}`;
      });
      const below = rating === 'needsToImprove' || rating === 'substantialNoncompliance';
      return `The bank’s evaluation under the Community Reinvestment Act is in: ${CRA_RATING_NAMES[rating] ?? rating}, as ${CRA_SIZE_PHRASES[size] ?? 'a bank of its size'}${byTest.length > 0 ? ` (${byTest.join(', ')})` : ''}. The rating is made public${below ? ', and a rating below satisfactory brings the next evaluation sooner' : ''}.`;
    }
    case 'insuranceRate': {
      const [pricing = '', category = '0'] = (alert.policy ?? '').split(';');
      const rate = (value: number | undefined) => `${((value ?? 0) * 10_000).toFixed(1)} basis points`;
      const how = pricing === 'newSmall' ? `as a newly insured bank in risk category ${['I', 'II', 'III', 'IV'][Number(category) - 1] ?? 'I'}, from its capital and its last composite rating` : pricing === 'large' ? 'as a large bank, on the scorecard of its ratings and its ability to withstand stress' : 'on the established small bank’s scorecard of its financial measures and its ratings';
      return `The FDIC now prices the bank’s deposit insurance at ${rate(alert.ratio)} a year on its assets less its tangible equity, ${rate(alert.ratio) === rate(alert.assumed) ? 'as before' : `${(alert.ratio ?? 0) > (alert.assumed ?? 0) ? 'up' : 'down'} from ${rate(alert.assumed)}`}: ${how}. The rate holds for the quarter.`;
    }
    case 'thresholdCrossed': {
      const names = (alert.policy ?? '').split(',').filter((id) => id !== '').map((id) => THRESHOLD_PHRASES[id] ?? id);
      return `The bank has grown past ${names.join(' and ')}. It costs ${money(alert.amount)} once, next month, and ${money(alert.assumed)} a year while the bank stays over it.`;
    }
    case 'banksClosed': {
      const count = alert.ratio ?? 0;
      const kinds = (alert.policy ?? '').split(',').filter((kind) => kind !== '').map((kind) => RESOLUTION_PHRASES[kind] ?? kind);
      const nearby = (alert.assumed ?? 0) > 0 ? ` ${String(alert.assumed)} of them had offices in the bank’s own counties: their depositors and borrowers now look elsewhere.` : '';
      return `The FDIC closed ${count === 1 ? 'a bank' : `${String(count)} banks`} this month, with ${money(alert.amount)} of assets, and resolved ${count === 1 ? 'it' : 'them'} ${kinds.join(' or ')}.${nearby}`;
    }
    case 'systemicRiskException':
      return `Policymakers have invoked the systemic risk exception: for the next ${String(alert.ratio ?? 0)} months the FDIC covers every failing bank’s uninsured depositors as well as its insured ones. Depositors everywhere are calmer for it, and the banks will pay for it later in a special assessment.`;
    case 'specialAssessment':
      return `The FDIC has levied a special assessment to recover what covering failed banks’ uninsured depositors cost the fund: ${(((alert.ratio ?? 0) * 10_000)).toFixed(1)} basis points a year on uninsured deposits beyond the exemption, ${money(alert.amount)} a year for the bank, for two years.`;
    case 'propertyPastLimit':
      return `Property taken in foreclosure of ${money(alert.amount)} has been held longer than the law allows, the oldest for ${String(alert.ratio ?? 0)} months. Examiners will want it sold.`;
    case 'hedgesUndesignated':
      return `The bank’s hedges of ${HEDGED_ITEM_NAMES[alert.policy ?? ''] ?? 'its balances'} have outgrown what they hedge: ${money(alert.amount)} of their notional is taken out of hedge accounting next month. What that part has gained or lost goes to income, and so will its gains and losses from then on.`;
    case 'cblrGrace':
      return `The bank no longer meets the community bank leverage ratio’s tests, its leverage ratio at ${ratio(alert.ratio)}. It keeps the framework, and is still deemed well capitalized, for up to four quarters of grace if its leverage stays over 7%.`;
    case 'cblrLeft':
      if (alert.policy) return `The bank’s election of the community bank leverage ratio did not take hold. At the month’s end it missed ${alert.policy.includes(',') ? 'these tests' : 'a test'}: ${alert.policy.split(',').map((id) => (CBLR_TEST_NAMES[id as CblrTest] ?? id).toLowerCase()).join('; ')}. It is judged on its risk-based ratios, and the framework holds it from the first month end at which it meets all four tests.`;
      return `The community bank leverage ratio no longer holds the bank, its leverage ratio at ${ratio(alert.ratio)}. It is now judged on its risk-based ratios, like any other bank.`;
    case 'criticallyUndercapitalized':
      return `The bank is critically undercapitalized, with tangible equity at ${ratio(alert.ratio)} of assets.`;
    case 'liquidityFailure':
      return 'The bank could not meet its obligations and was closed.';
    case 'capitalFailure':
      return 'The bank stayed critically undercapitalized and was closed.';
  }
}

/** An enforcement action, as a sentence names it, and what it holds the bank to. */
export const ACTION_PHRASES: Record<string, string> = { informal: 'a memorandum of understanding', formal: 'a formal agreement', consent: 'a consent order' };
const pct = (value: number) => formatPercent(value, { kind: 'ratio' });
const growthTerm = (growth: number | null) => (growth === null ? '' : growth > 0 ? ` the bank’s assets may grow no more than ${pct(growth)} a year, and` : ' the bank may not grow, and');
export const ACTION_TERMS: Record<string, string> = {
  informal: 'It is informal and not made public; the bank’s applications will be weighed against it.',
  formal: `It is made public. Until it is lifted${growthTerm(enforcementConfig.actions.formal.growthPerYear)} it may add no kind of lending, partner, approval or office.`,
  consent: `It is made public. Until it is lifted${growthTerm(enforcementConfig.actions.consent.growthPerYear)} it may add no kind of lending, partner, approval or office, and must hold leverage of ${pct(enforcementConfig.consentOrder.capital.leverage)} and total capital of ${pct(enforcementConfig.consentOrder.capital.total)}; while under it the bank is at best adequately capitalized.`,
};

/** What holds the bank's growth, as a sentence names it. */
/** What held new loans back while lending is automated (the engine's `GATE_HOLDS`). */
export const LENDING_HELD_PHRASES: Record<string, string> = {
  creditQuality: 'nonperforming loans exceeded the board limit',
  construction: 'construction and land lending had reached the cap the policy sets against the supervisors’ guidance',
  commercialRealEstate: 'commercial real estate lending had reached the cap the policy sets against the supervisors’ guidance',
  cet1: 'more would have taken common equity tier 1 under the bank’s own target',
  total: 'more would have taken total capital under the bank’s own target',
};
export const GROWTH_HOLDER_PHRASES: Record<string, string> = { pca: 'prompt corrective action, while it is undercapitalized', formal: 'its formal agreement', consent: 'its consent order', plan: `its de novo business plan, which it may not outgrow by more than ${pct(enforcementConfig.deNovoPlan.assetBand)} without the regulator’s non-objection` };

/** The bank's own capital targets, as a sentence names them. */
export const CAPITAL_TARGET_NAMES: Record<string, string> = { leverage: 'leverage ratio', cet1: 'common equity tier 1 ratio', total: 'total capital ratio' };

/** What a hedge is set against, as a sentence names it. */
export const HEDGED_ITEM_NAMES: Record<string, string> = { fixedAssets: 'its loans at fixed rates and securities for sale', floatingAssets: 'what it holds at floating rates', funding: 'the funding whose cost follows the market' };

/** What a hedge is set against, as Treasury > Hedges names each, with the hedges that are written against it. */
export const HEDGED_ITEM_LABELS: Record<HedgedItem, { readonly name: string; readonly with: string }> = {
  fixedAssets: { name: 'Loans at fixed rates and securities for sale', with: 'Hedged with a pay-fixed swap, against a rise in rates' },
  floatingAssets: { name: 'What the bank holds at floating rates', with: 'Hedged with a receive-fixed swap or a floor, against a fall in rates' },
  funding: { name: 'Funding whose cost follows the market', with: 'Hedged with a cap, against a rise in rates' },
};

/** The hedges a bank can strike, by name. */
export const HEDGE_NAMES: Record<HedgeInstrument, string> = Object.fromEntries(Object.entries(hedgesConfig.instruments).map(([id, terms]) => [id, terms.name])) as Record<HedgeInstrument, string>;

/** The capital categories of prompt corrective action, as a lender reads the bank. */
export const CAPITAL_CATEGORY_NAMES: Record<PcaCategory, string> = {
  wellCapitalized: 'Well capitalized',
  adequatelyCapitalized: 'Adequately capitalized',
  undercapitalized: 'Undercapitalized',
  significantlyUndercapitalized: 'Significantly undercapitalized',
  criticallyUndercapitalized: 'Critically undercapitalized',
};

/** A limit on interest-rate risk the bank has gone outside: "netInterestIncome.200" is net interest income, for a move of two points. */
function rateLimitText(alert: Alert): string {
  const [measure = '', points = '0'] = (alert.policy ?? '').split('.');
  const move = (Number(points) / 100).toFixed(Number(points) % 100 === 0 ? 0 : 2);
  const fall = formatPercent(Math.abs(alert.ratio ?? 0), { kind: 'ratio', decimals: 0 });
  return measure === 'economicValue'
    ? `A move of ${move} points in interest rates would take ${fall} off the economic value of the bank’s equity, more than the limit the board set.`
    : `A move of ${move} points in interest rates would take ${fall} off the bank’s net interest income over the next ${rateRiskConfig.limits.horizonMonths} months, more than the limit the board set.`;
}

/** The board's limits on liquidity, as a sentence says each. */
const LIMIT_SENTENCES: Record<LiquidityLimit, (value: string) => string> = {
  liquidity: (value) => `Liquid assets are ${value} of assets, under the limit the board set.`,
  loansToDeposits: (value) => `Loans are ${value} of deposits, over the limit the board set.`,
  wholesale: (value) => `Wholesale funding is ${value} of liabilities, over the limit the board set.`,
  brokered: (value) => `Brokered deposits are ${value} of deposits, over the limit the board set.`,
  survivalDays: (value) => `In its stress scenario the bank would last ${value} days, fewer than the limit the board set.`,
  concentration: (value) => `The kinds of depositor with the largest accounts hold ${value} of deposits, over the limit the board set.`,
};

function limitText(alert: Alert): string {
  const limit = alert.limit ?? 'liquidity';
  return LIMIT_SENTENCES[limit](limit === 'survivalDays' ? String(Math.round(alert.ratio ?? 0)) : formatPercent(alert.ratio ?? 0, { kind: 'ratio', decimals: 0 }));
}

/** The sectors an investment policy limits, as a sentence names them. */
export const SECURITY_SECTOR_NAMES: Record<SecuritySector, string> = {
  treasury: 'Treasury securities',
  agency: 'Agency debentures',
  mortgage: 'Mortgage securities',
  municipal: 'Municipal bonds',
  corporate: 'Corporate bonds',
  assetBacked: 'Asset-backed securities',
};

/** How a rule that invests spare cash chooses maturities. */
export const INVEST_METHOD_NAMES: Record<InvestMethod, string> = { bullet: 'One maturity', ladder: 'A ladder of maturities', duration: 'A duration for the portfolio' };

const securityName = (id: string): string => securitiesConfig.classes.find((c) => c.id === id)?.name ?? id;

function policyText(alert: Alert): string {
  const [kind = '', id = ''] = (alert.policy ?? '').split('.');
  if (kind === 'duration') return `The securities portfolio’s duration is ${(alert.ratio ?? 0).toFixed(1)} years, longer than the investment policy allows.`;
  if (kind === 'sector') return `${SECURITY_SECTOR_NAMES[id as SecuritySector] ?? id} are ${formatPercent(alert.ratio ?? 0, { kind: 'ratio', decimals: 0 })} of the securities portfolio, over the share the investment policy allows.`;
  return `The bank holds ${securityName(id).toLowerCase()}, which its investment policy does not allow.`;
}

export const STOP_TEXT: Record<StopCondition | 'removal' | 'failure', string> = {
  removal: 'The board removed the CEO.',
  redAlert: 'Stopped for a serious alert.',
  anyAlert: 'Stopped for an alert.',
  businessAnswer: 'Stopped because a business needs your answer.',
  quarterEnd: 'Stopped at the quarter end.',
  failure: 'The bank was closed.',
  borrowedFunds: 'Stopped because the bank borrowed overnight.',
  securitiesSoldForCash: 'Stopped because securities were sold for cash.',
  cashBelowMinimum: 'Stopped because cash fell below the minimum.',
  loansTurnedAway: 'Stopped because the bank turned loans away for want of funding.',
  lendersAtCapacity: 'Stopped because approved borrowers left: the bank’s lenders could not close their loans in time.',
  overLendingLimit: 'Stopped because borrowers were turned away for the bank’s limit on one borrower.',
  largeLoanDowngraded: 'Stopped because a review graded a large loan special mention or worse.',
  largeLoanLeft: 'Stopped because a large borrower took its loan to another lender.',
  largeLoanBehind: 'Stopped because a large loan went 90 days late.',
  largeLoanChargedOff: 'Stopped because a large loan was charged off.',
  propertyTaken: 'Stopped because the bank took the property of a large loan in foreclosure.',
  propertySold: 'Stopped because a property the bank held was sold.',
  approvalGranted: 'Stopped because an application was granted.',
  approvalRefused: 'Stopped because an application was refused.',
  organization: 'Stopped for a board or corporate event.',
  approvalLost: 'Stopped because an approval was withdrawn or a waiver lapsed.',
  partnerOffers: 'Stopped because a partner offered to send the bank loans.',
  partnerRecordWorse: 'Stopped because a partner’s loans are defaulting well over the record it gave.',
  participationDeclined: 'Stopped because the bank walked away from a loan it had meant to buy part of.',
  brokeredRefused: 'Stopped because the bank could not sell brokered certificates: it is not well capitalized.',
  depositsUnsecured: 'Stopped because public funds left for want of securities to pledge.',
  depositRatesCapped: 'Stopped because the bank’s deposit rates were held to the national rate cap.',
  depositsForRate: 'Stopped because much of the bank’s deposits came for the rate.',
  moneyFundsDrawing: 'Stopped because depositors are moving money to money market funds.',
  interchangeCapped: 'Stopped because the cap on debit interchange now covers the bank.',
  advanceRefused: 'Stopped because the Federal Home Loan Bank did not lend what the bank asked for.',
  fedFundsLinesCut: 'Stopped because other banks cut the bank’s overnight lines.',
  discountWindowUsed: 'Stopped because the bank borrowed at the discount window.',
  collateralShort: 'Stopped because the bank has borrowed more than its collateral secures.',
  liquidityLimitBreached: 'Stopped because the bank went outside a limit the board set on liquidity.',
  heldToMaturityTainted: 'Stopped because the bank gave up holding securities to maturity.',
  investmentPolicyBreached: 'Stopped because the securities portfolio went outside the investment policy.',
  unrealizedLossesLarge: 'Stopped because unrealized losses on securities grew large beside the bank’s capital.',
  rateRiskLimitBreached: 'Stopped because the bank went outside a limit the board set on interest-rate risk.',
  rateAssumptionOff: 'Stopped because the bank’s deposits are not behaving as its measures of interest-rate risk assume.',
  hedgeRefused: 'Stopped because a hedge the bank ordered was not written in full.',
  hedgesBeyondHedged: 'Stopped because the bank’s hedges came to more than what they hedge.',
  runRiskElevated: 'Stopped because the bank’s depositors grew uneasy.',
  depositRun: 'Stopped because depositors are running on the bank.',
  depositRunEnded: 'Stopped because the run on the bank ended.',
  banksRunOn: 'Stopped because a run began at a large bank.',
  emergencyFacilityOpened: 'Stopped because the Federal Reserve opened an emergency facility.',
  netInterestNegative: 'Stopped because the bank paid more in interest than it earned.',
  propertyConcentration: 'Stopped because commercial real estate lending is past the supervisors’ guidance.',
  nonperformingLoans: 'Stopped because many loans are 90 days late or no longer accruing.',
  notWellCapitalized: 'Stopped because the bank is no longer well capitalized.',
  deNovoLeverageShortfall: 'Stopped because the leverage ratio fell below the new-bank requirement.',
  capitalBelowTarget: 'Stopped because capital fell below one of the bank’s own targets.',
  examScheduled: 'Stopped because the examiners sent their first-day letter.',
  examReport: 'Stopped because the examiners’ report came in.',
  examFindings: 'Stopped because the examiners’ report brought findings.',
  findingsMet: 'Stopped because the bank met an examiners’ finding.',
  findingsPastDue: 'Stopped because an examiners’ finding passed its deadline unmet.',
  civilMoneyPenalty: 'Stopped because the bank was assessed a civil money penalty.',
  propertyPastLimit: 'Stopped because property has been held past the limit the law sets.',
  hedgesUndesignated: 'Stopped because hedges outgrew what they hedge.',
  cblrGrace: 'Stopped because the community bank leverage ratio’s grace period began.',
  cblrLeft: 'Stopped because the community bank leverage ratio does not hold the bank.',
  enforcementAction: 'Stopped because the regulator put the bank under an enforcement action.',
  enforcementLifted: 'Stopped because the regulator eased or lifted an enforcement action.',
  problemBankListed: 'Stopped because the bank is on the list of problem banks.',
  problemBankDelisted: 'Stopped because the bank is off the list of problem banks.',
  capitalRestoration: 'Stopped because the bank is undercapitalized and must restore its capital.',
  growthHeld: 'Stopped because the bank’s growth is held.',
  lendingHeld: 'Stopped because new loans were held to the bank’s capital targets or its cap on commercial real estate.',
  satisfactionLow: 'Stopped because customers’ satisfaction fell under 50.',
  satisfactionFlight: 'Stopped because customers’ satisfaction fell under 35.',
  satisfactionRecovered: 'Stopped because customers’ satisfaction recovered over 60.',
  marketingFairLending: 'Stopped because the bank’s lending marketing avoids low- and moderate-income counties.',
  technologyLive: 'Stopped because a platform’s conversion or an upgrade went live.',
  platformAging: 'Stopped because one of the bank’s platforms has grown old.',
  operationalIncident: 'Stopped because the bank met an operational incident.',
  disasterStruck: 'Stopped because a storm, flood or fire struck a county where the bank has an office.',
  officesStruck: 'Stopped because a storm damaged the bank’s own offices.',
  supplierFailed: 'Stopped because a company the bank relies on failed.',
  feesAtRisk: 'Stopped because customers’ satisfaction stands near the floor the department head holds fees to.',
  branchesShort: 'Stopped because branches contribute less than they should.',
  planDeparture: 'Stopped because the bank departed from its de novo business plan.',
  craReport: 'Stopped because the bank’s evaluation under the Community Reinvestment Act came in.',
  insuranceRate: 'Stopped because the FDIC priced the bank’s deposit insurance differently.',
  thresholdCrossed: 'Stopped because the bank grew past a size threshold.',
  banksClosed: 'Stopped because the FDIC closed banks.',
  systemicRiskException: 'Stopped because policymakers invoked the systemic risk exception.',
  specialAssessment: 'Stopped because the FDIC levied a special assessment on the bank.',
  criticallyUndercapitalized: 'Stopped because the bank is critically undercapitalized.',
  liquidityFailure: 'The bank was closed.',
  capitalFailure: 'The bank was closed.',
};

const DEPOSITOR_NAMES = new Map(segmentsConfig.deposits.map((segment) => [segment.id, segment.name]));
const FEE_FAMILY_NAMES = new Map(feesConfig.families.map((family) => [family.id, family.name]));
const FEE_LEVEL_NAMES = new Map([...feesConfig.presets.map((preset) => [preset.id, preset.name] as const), ['custom', 'Set control by control'] as const]);
const FEATURE_NAMES = new Map(feesConfig.features.map((feature) => [feature.id, feature.name]));

/** Marketing's channels, emphases and settings, as the change list names them. */
export const MARKETING_CHANNEL_NAMES: Readonly<Record<string, string>> = { tv: 'Local television, radio and outdoor', display: 'Display', social: 'Paid social and video', search: 'Paid search', mail: 'Direct mail', rateTables: 'Rate tables', leads: 'Bought leads', creators: 'Creators and influencers', content: 'Content and search optimization', community: 'Signage, events and sponsorships', events: 'Events and seminars', referral: 'Referral programs', email: 'Email, CRM and in-app', partnership: 'Distribution partnerships', coBrand: 'Co-brand distribution' };
export const MARKETING_EMPHASIS_NAMES: Readonly<Record<string, string>> = { balanced: 'Balanced', depositGrowth: 'Deposit growth', loanGrowth: 'Loan growth', feeBusinesses: 'Fee businesses', brandBuilding: 'Brand building', defendRetain: 'Defend and retain' };
const MARKETING_SETTING_NAMES: Readonly<Record<string, string>> = { mode: 'Marketing settings', budget: 'Marketing budget, a year over assets', emphasis: 'Marketing emphasis', focus: 'Counties marketing reaches beside the bank’s own', lines: 'Marketing budget lines', linesMonthly: 'Marketing budget lines, a month' };
/** Whose satisfaction an alert is of. */
export const SCORE_PHRASES: Record<string, string> = { retail: 'Households’ and small businesses’', commercial: 'Larger businesses’, local governments’ and wealthy households’' };
/** The controls of a fee schedule, as the player knows them. */
export const FEE_CONTROL_NAMES: Record<string, string> = {
  maintenanceFee: 'monthly charge',
  waiver: 'what waives the monthly charge',
  waiverBalance: 'balance that waives the monthly charge',
  overdraftFee: 'overdraft fee',
  returnedItemFee: 'returned item fee',
  overdraftLimit: 'overdraft limit',
  dailyCap: 'most overdrafts charged a day',
  deMinimis: 'overdrafts this small are not charged',
  analysisFee: 'account analysis charges a month',
  earningsCredit: 'earnings credit, of the federal funds rate',
  atmReimbursement: 'other banks’ ATM fees reimbursed a month',
  openingBonus: 'bonus for opening an account',
};
/** What waives a monthly charge. */
export const FEE_WAIVER_NAMES: Record<string, string> = { none: 'nothing', balance: 'a balance kept', relationship: 'a primary relationship', either: 'a balance kept or a primary relationship' };

/** How the FDIC resolved a failed bank (regulation/resolution.json). */
export const RESOLUTION_PHRASES: Record<string, string> = {
  wholeBank: 'by selling the whole bank to another bank',
  allDeposits: 'by selling its deposits, with its cash and securities, to another bank',
  insuredDeposits: 'by selling its insured deposits, with its cash and securities, to another bank',
  payoff: 'by paying off its insured depositors',
};

/** The size thresholds a bank crosses as it grows (regulation/thresholds.json), and what each brings. */
export const THRESHOLD_PHRASES: Record<string, string> = {
  audit: '$500 million of assets, where the law calls for an annual independent audit and management’s report on internal control',
  internalControl: '$1 billion of assets, where the auditor must attest to its internal control',
  midsize: '$3 billion of assets, past the eighteen-month exam cycle and the small holding company’s rules',
  large: '$10 billion of assets for four quarters, where the CFPB supervises it, the FDIC prices it as a large bank and the community bank leverage ratio ends',
  resolutionPlan: '$50 billion of average assets, where it must keep a resolution plan',
  categoryFour: '$100 billion of average assets, Category IV of the tailoring rules',
  categoryThree: '$250 billion of average assets, Category III',
  categoryTwo: '$700 billion of average assets, Category II',
  craIntermediate: 'the intermediate small bank’s size under the Community Reinvestment Act, evaluated on community development too',
  craLarge: 'the large bank’s size under the Community Reinvestment Act, evaluated on its lending, investments and services',
};

/** Ratings under the Community Reinvestment Act, overall and by test, its tests, and its sizes of bank. */
export const CRA_RATING_NAMES: Record<string, string> = { outstanding: 'Outstanding', satisfactory: 'Satisfactory', highSatisfactory: 'High Satisfactory', lowSatisfactory: 'Low Satisfactory', needsToImprove: 'Needs to Improve', substantialNoncompliance: 'Substantial Noncompliance' };
export const CRA_TEST_NAMES: Record<string, string> = { lending: 'lending test', development: 'community development test', investment: 'investment test', service: 'service test' };
export const CRA_SIZE_PHRASES: Record<string, string> = { small: 'a small bank', intermediate: 'an intermediate small bank', large: 'a large bank' };

const SETTING_NAMES: Record<string, string> = {
  'communityReinvestment.outreach': 'Outreach to low- and moderate-income neighborhoods and borrowers, of what is expected',
  'communityReinvestment.development': 'Community development loans, investments and services, of what is expected',
  'publicFunds.bid': 'Bidding for local governments’ deposits',
  'publicFunds.spread': 'Bid for public funds, against the federal funds rate',
  reciprocal: 'Placing large balances through a reciprocal network',
  'staffing.hiringFreeze': 'Hiring freeze',
  'headOffice.growth': 'How the head office grows',
  autoInvest: 'Automatic investing',
  'autoInvest.targetCashShareOfAssets': 'Target cash share of assets',
  'autoInvest.class': 'Security bought',
  'autoInvest.maturityMonths': 'Maturity of securities bought',
  'autoInvest.method': 'How maturities are chosen',
  'autoInvest.ladderStepMonths': 'Months between the ladder’s rungs',
  'autoInvest.durationYears': 'Duration the portfolio is brought toward',
  'autoInvest.targetShareOfAssets': 'Most of the bank’s assets held in securities',
  'autoInvest.heldToMaturityShare': 'Share of the portfolio held to maturity',
  'securities.reclassified': 'Held to maturity given up: all of it made available for sale',
  'investmentLimit.duration': 'Investment policy: longest duration of the portfolio',
  minimumCashShareOfDeposits: 'Minimum cash share of deposits',
  cblrElected: 'Community bank leverage ratio election',
  'capitalTarget.leverage': 'Capital target: leverage ratio',
  'capitalTarget.cet1': 'Capital target: common equity tier 1 ratio',
  'capitalTarget.total': 'Capital target: total capital ratio',
  'growthGate.concentrationCap': 'Most of the supervisors’ guidance on commercial real estate new loans may take the bank to',
  'material.program': 'Loan review program',
  'material.houseLimitShare': 'The bank’s own limit on one borrower, of the legal limit',
  'material.participate': 'Selling what is over the limit to other banks',
  'loan.review': 'Reviewed the loan to',
  'loan.watch': 'Put on watch the loan to',
  'loan.unwatch': 'Took off watch the loan to',
  'loan.secure': 'Asked for more collateral from',
  'loan.restructure': 'Restructured the loan to',
  'loan.sell': 'Sold the loan to',
  'loan.exitAtMaturity': 'Will not renew the loan to',
  'loan.renewAtMaturity': 'Will renew the loan to',
  'loan.participate': 'Offered to other banks part of the loan to',
  'loan.lapsed': 'The borrower paid it off before the sale, so none was sold of the loan to',
  'loan.unsold': 'No bank took what was offered of the loan to',
  'partners.development': 'Spending on finding partners',
  'partner.accepted': 'Took on the partner',
  'partner.changed': 'Changed what the bank takes from',
  'partner.ended': 'Ended the program with',
  'participation.bought': 'Bought part of the loan to',
  'participation.declined': 'Looked into and walked away from the loan to',
  'participation.outbid': 'Outbid by another bank for the loan to',
  'participation.overLimit': 'Over the bank’s limit on one borrower: did not buy the loan to',
  'participation.unfunded': 'Short of the cash to buy the loan to',
  'participation.withdrawn': 'Withdrawn by its seller: the loan to',
  'allowance.overlay': 'Management overlay on the allowance',
  'allowance.adverseWeight': 'Weight of the adverse scenario in the allowance',
  'allowance.severelyAdverseWeight': 'Weight of the severely adverse scenario in the allowance',
  'funding.borrowed': 'Borrowed overnight',
  'funding.repaid': 'Repaid overnight borrowing',
  'funding.borrowed.homeLoanBank': 'Borrowed overnight from the Federal Home Loan Bank',
  'funding.repaid.homeLoanBank': 'Repaid the Federal Home Loan Bank overnight',
  'funding.borrowed.repurchase': 'Borrowed against securities under repurchase agreements',
  'funding.repaid.repurchase': 'Repaid repurchase agreements',
  'funding.borrowed.discountWindow': 'Borrowed at the discount window',
  'funding.repaid.discountWindow': 'Repaid the discount window',
  'funding.securitiesSold': 'Securities sold for cash',
  'funding.advanceTaken': 'Advance taken from the Federal Home Loan Bank',
  'funding.certificatesSold': 'Brokered certificates sold for cash',
  'funding.joinedHomeLoanBank': 'Joined the Federal Home Loan Bank: stock bought',
  'funding.lentOvernight': 'Spare cash lent to other banks overnight',
  'funding.lentOvernightReturned': 'Cash lent overnight brought back',
  'funding.billsBought': 'Spare cash put into Treasury bills',
  'securities.invested': 'Spare cash invested',
  cashTargetShareOfAssets: 'Target cash share of assets',
  homeLoanBank: 'Membership of the Federal Home Loan Bank',
  'waterfall.order': 'Order of the funding waterfall',
  'waterfall.advanceMonths': 'Term of an advance the waterfall takes',
  'waterfall.brokeredMonths': 'Term of brokered certificates the waterfall sells',
  spareCash: 'What spare cash does',
  'liquidityLimit.liquidity': 'Limit: least liquid assets, of assets',
  'liquidityLimit.loansToDeposits': 'Limit: most loans, of deposits',
  'liquidityLimit.wholesale': 'Limit: most wholesale funding, of liabilities',
  'liquidityLimit.brokered': 'Limit: most brokered deposits, of deposits',
  'liquidityLimit.survivalDays': 'Limit: least days of survival in the stress scenario',
  'liquidityLimit.concentration': 'Limit: most deposits with the largest depositors',
};

/** The steps of the contingency funding waterfall, as Treasury > Contingency plan names them. */
export const FUNDING_STEP_NAMES: Record<FundingStep, string> = {
  fedFunds: 'Federal funds bought on other banks’ lines',
  homeLoanBankOvernight: 'Overnight advances from the Federal Home Loan Bank',
  repurchase: 'Securities lent under repurchase agreements',
  sellSecurities: 'Sale of securities',
  homeLoanBankTerm: 'Advances from the Federal Home Loan Bank for a term',
  brokered: 'Brokered certificates',
  discountWindow: 'The Federal Reserve’s discount window',
};

/** What spare cash does, as Treasury > Funding names each choice. */
export const SPARE_CASH_NAMES: Record<SpareCashUse, string> = {
  reserves: 'Stays at the Federal Reserve',
  fedFundsSold: 'Lent to other banks overnight',
  bills: 'Buys Treasury bills',
  securities: 'Invested by the securities rule',
};

const TEXT_VALUES: Record<string, string> = { afs: 'Available for sale', htm: 'Held to maturity', ...MODE_NAMES };

/** The ways a property is disposed of by id, as Lending > Workouts and OREO names them. */
const PROPERTY_WAYS = new Map(workoutsConfig.dispositions.map((way) => [way.id, way.label]));

/** What each kind of application is, as the change list and alerts name it. */
export const APPLICATION_NAMES: Record<ApplicationKind, string> = {
  branch: 'a branch',
  guaranteedLending: 'an approval to lend under a guarantee',
  homeLoanBank: 'membership of the Federal Home Loan Bank',
  brokeredWaiver: 'the FDIC’s waiver to take brokered deposits',
  planAmendment: 'the regulator’s non-objection to an amended business plan',
  charter: 'a conversion to another charter',
  bhc: 'Federal Reserve approval to form a holding company',
  fhc: 'financial holding company status',
};

/** The applications an alert names, granted or refused. */
function applicationsDecided(alert: Alert, granted: boolean): string {
  const kinds = (alert.policy ?? 'guaranteedLending').split(',').filter((kind) => kind !== '').map((kind) => APPLICATION_NAMES[kind as ApplicationKind] ?? kind);
  const count = alert.ratio ?? 1;
  const listed = kinds.join(', ');
  return granted ? (count > 1 ? `${String(count)} applications were granted: ${listed}.` : `The bank’s application for ${listed} was granted.`) : count > 1 ? `${String(count)} applications were refused: ${listed}.` : `The bank’s application for ${listed} was refused.`;
}

/** The approvals for guaranteed lending by id, as Lending > Programs names them. */
const APPROVAL_NAMES = new Map(programsConfig.approvals.map((approval) => [approval.id, approval.label]));

/** The terms of the term sheet by id, as Lending > Pricing and standards names them. */
const LOAN_TERM_NAMES = new Map(funnelConfig.terms.map((term) => [term.id, term.label]));

export interface ChangeLine {
  readonly what: string;
  readonly from: string | null;
  readonly to: string;
  /** Why a policy or a department head made the change, and what it is estimated to do; null for the player's own changes. */
  readonly why: string | null;
  /** The product an automated pricing change was made to, which the player can take over. */
  readonly takeOver: { readonly kind: 'deposits' | 'loans'; readonly id: string } | null;
}

const share = (value: number) => formatPercent(value, { kind: 'ratio', decimals: 0 });

/** How a figure is written to so many decimals. */
type Write = (value: number, places: number) => string;
const asShare: Write = (value, places) => formatPercent(value, { kind: 'ratio', decimals: places });
const asCount: Write = (value, places) => value.toFixed(places);
/** A limit somebody set: as it was given, whatever the decimals of the figure beside it. */
const given = (write: Write): Write => (limit, places) => {
  const most = Math.max(places, 2), full = write(limit, most);
  return Array.from({ length: most }, (_, fewer) => write(limit, fewer)).find((text) => says(text) === says(full)) ?? full;
};
/** The number a reader takes from a written figure. */
const says = (text: string) => Number(text.replace('−', '-').replace(/[^\d.-]/g, ''));
/** The most decimals added to tell two figures apart. */
const MOST_ADDED = 6;
/**
 * A figure and the one it is set against, as the reader sees them: with as many decimals more as it takes for the first to stand over or under the other
 * as it does, so that no sentence says "under" of two figures that read the same.
 */
function beside(value: number, limit: number, places: number, write: Write, writeLimit: Write = given(write)): readonly [string, string] {
  const at = (more: number) => [write(value, places + more), writeLimit(limit, places + more)] as const;
  return Array.from({ length: MOST_ADDED + 1 }, (_, more) => at(more)).find(([one, other]) => Math.sign(says(one) - says(other)) === Math.sign(value - limit)) ?? at(0);
}

/** Why an automated change was made, in a sentence. */
function reasonText(change: Pick<ChangeEntry, 'mode' | 'reason'>): string | null {
  const reason = change.reason;
  if (!reason) return null;
  const { value = 0, limit = 0, ratio, low = 0, high = 0 } = reason;
  const loans = ratio === undefined ? 'The bank has no funding to lend yet' : `Loans are ${beside(ratio, Math.abs(ratio - low) < Math.abs(ratio - high) ? low : high, 0, asShare)[0]} of deposits and capital`;
  const band = `${formatShareSet(low)} to ${formatShareSet(high)}`;
  switch (reason.code) {
    case 'followedMarket':
      return 'Followed the rates paid in the bank’s markets.';
    case 'fundingShort':
      return `${loans}, above the band of ${band}.`;
    case 'fundingAmple':
      return `${loans}, below the band of ${band}.`;
    case 'fundingInBand':
      return `${loans}, inside the band of ${band}: pricing is easing back.`;
    case 'cashBelowMinimum':
      return 'Cash was below the operating minimum.';
    case 'cashToSpare':
      return 'Cash was above what the bank needs.';
    case 'cashAboveTarget':
      return 'Cash was above its target share of assets.';
    case 'tookCharge':
      return change.mode === 'delegated' ? 'The department head took the area over and set it as the house does.' : 'Your policy took the area over.';
    case 'lendersTightening':
      return `Lenders everywhere are tightening: a net ${share(reason.value ?? 0)} of them.`;
    case 'loansFallingBehind': {
      const [now, usual] = beside(value, limit, 1, asShare, asShare);
      return `${now} of these loans are 30 days late or more, against a usual ${usual}.`;
    }
    case 'creditEased': {
      const [now, usual] = beside(value, limit, 1, asShare, asShare);
      return `${now} of these loans are 30 days late or more, back toward the usual ${usual}.`;
    }
    case 'returnBelowFloor': {
      if (reason.value === undefined) return `A new loan returned less than the floor of ${formatShareSet(limit)} a year on its capital.`;
      // The bank's funding may have made the loan dearer in the month the floor asked for less.
      if (value >= limit) return null;
      const [now, floor] = beside(value, limit, 1, asShare);
      return `A new loan returned ${now} a year on its capital, under the floor of ${floor}.`;
    }
    case 'returnAboveFloor':
      return `A loan priced a level cheaper would still meet the floor of ${formatShareSet(reason.limit ?? 0)} a year on its capital.`;
    case 'pipelineFull':
      return `Approved loans were waiting ${(reason.value ?? 0).toFixed(1)} months of what the bank’s lenders close: the weaker credit tiers are given up first.`;
    case 'pipelineCleared':
      return 'The bank’s lenders have caught up with the loans approved: the weaker credit tiers are taken again.';
    case 'mortgagesOverCap':
    case 'mortgagesUnderCap': {
      const [held, cap] = beside(value, limit, 0, asShare);
      return `Mortgages that could have been sold are ${held} of assets, ${reason.code === 'mortgagesOverCap' ? 'over' : 'within'} the ${cap} the rule holds.`;
    }
    case 'loanGrade':
      return reason.value === undefined ? 'The grade on its file is one the rule acts on.' : `Its file carries the grade ${loanGradePhrase(reason.value)}, which the rule acts on.`;
    case 'outsideLiquidityLimit': {
      const [now, asked] = beside(value, limit, 0, reason.item === 'survivalDays' ? asCount : asShare);
      return reason.item === 'survivalDays'
        ? `The bank would last ${now} days of its stress scenario, short of the ${asked} the board asks for.`
        : reason.item === 'concentration'
          ? `${now} of deposits are with the depositors who hold the largest accounts, over the ${asked} the board allows.`
          : value < limit
            ? `Liquid assets are ${now} of assets, under the ${asked} the board asks for.`
            : // The rule acts too on what is left once next month's brokered certificates are paid.
              `Liquid assets would fall under the ${asked} the board asks for once the brokered certificates that come due are paid.`;
    }
    case 'borrowedOvernight':
      return `The bank owed ${formatMoney(value / 100)} overnight: a member of the Home Loan Bank has another lender to turn to.`;
    case 'rateRiskOutside':
    case 'hedgeWorksAgainst': {
      const [taken, most] = beside(-value, limit, 1, asShare);
      return `${rateMoveText(reason.item)} would take ${taken} off ${rateMeasureText(reason.item)}, more than the ${most} the board allows${reason.code === 'hedgeWorksAgainst' ? ', and this swap adds to it' : ''}.`;
    }
    case 'hedgesOverBand': {
      const [now, most] = beside(value, limit, 0, asShare);
      return `Hedges had come to ${now} of ${HEDGED_ITEM_NAMES[reason.item ?? ''] ?? 'what they are set against'}, over the ${most} the rule hedges at most.`;
    }
    case 'hedgesUnderBand': {
      const [now, least] = beside(value, limit, 0, asShare);
      return `${now} of ${HEDGED_ITEM_NAMES[reason.item ?? ''] ?? 'what the bank holds at fixed rates'} was hedged, under the ${least} the rule keeps hedged.`;
    }
    case 'programWeak':
      return `The program stands at ${beside(value, 1, 0, asShare)[0]} of what the bank’s size and complexity call for, under the standard examiners expect: it is run higher until it stands there again.`;
    case 'programRestored':
      // A level the player set takes the rule's place too, wherever the program stands.
      return value < limit ? 'The program is run as the rule starts it.' : `The program stands at ${share(value)} of what the bank’s size and complexity call for: back at the standard, it is run as the rule starts it.`;
    case 'partnersOutgrowOversight': {
      const [called, stands] = beside(value, limit, 0, asShare, asShare);
      return `A year’s lending through partners calls for third-party risk at ${called} of the standard, where the program stands at ${stands}.`;
    }
    case 'belowCapitalTarget':
      return 'The bank stands under its own leverage target: nothing is paid over its posture to draw deposits for growth.';
    case 'losingMoney':
      return `The bank lost ${reason.value === undefined ? 'money' : formatMoney(Math.abs(reason.value) / 100)} over the last twelve months, past its de novo years: every function but lending is run lean, and those who leave are not replaced.`;
    case 'backInProfit':
      return `The bank earned ${reason.value === undefined ? 'money' : formatMoney(reason.value / 100)} over the last twelve months: its functions are back at their postures.`;
    case 'satisfactionUnderFloor': {
      const [now, floor] = beside(value, limit, 0, asCount);
      return `Satisfaction stands at ${now}, under the floor of ${floor}: fees are taken a preset lower.`;
    }
    case 'satisfactionRestored': {
      // Fewer presets under the player's own take them back too, wherever satisfaction stands.
      if (value < limit) return 'Fees are taken back toward your own.';
      const [now, floor] = beside(value, limit, 0, asCount);
      return `Satisfaction stands at ${now}, back over the floor of ${floor}: fees are taken back toward your own.`;
    }
    case 'paybackOverCeiling': {
      // Customers who earn the bank nothing never pay back, and the engine gives no months.
      if (reason.value === undefined) return `Customers won at the margin do not pay back inside the ceiling of ${given(asCount)(limit, 0)} months: less of the budget is spent.`;
      const [months, ceiling] = beside(value, limit, 0, asCount);
      return `A customer won at the margin took ${months} months to pay back what it cost, over the ceiling of ${ceiling}: less of the budget is spent.`;
    }
    case 'paybackUnderCeiling': {
      if (reason.value === undefined) return `Customers won at the margin pay back inside the ceiling of ${given(asCount)(limit, 0)} months: more of the budget is spent.`;
      const [months, ceiling] = beside(value, limit, 0, asCount);
      return `A customer won at the margin took ${months} months to pay back what it cost, inside the ceiling of ${ceiling}: more of the budget is spent.`;
    }
    case 'marginalWorth': {
      const [here, across] = beside(value, limit, 1, asCount, asCount);
      return `A customer won here at the margin is worth ${here} times what it cost, against ${across} across what is marketed: spend moves toward what pays best.`;
    }
    case 'creativeTired':
      return `Its creative has run ${String(Math.round(reason.value ?? 0))} months and lost more of its response than a refresh costs.`;
    case 'platformAged': {
      const age = Math.round(value);
      return `The platform is ${String(age)} months old${reason.limit === undefined ? '' : age > limit ? `, past the ${String(limit)} the policy refreshes at` : `, the age the policy refreshes at (${String(limit)})`}.`;
    }
    case 'bankGrown': {
      const [assets, size] = [formatMoney(value / 100), formatMoney(limit / 100)];
      return assets === size ? `The bank’s assets, in dollars of its opening, have reached the ${size} the house names for it.` : `The bank’s assets, ${assets} in dollars of its opening, are past the ${size} the house names for it.`;
    }
    case 'inHouseBetter': {
      const [bank, vendor] = beside(value, limit, 2, asCount, asCount);
      return `At its size the bank would do it as well as a vendor: ${bank} against ${vendor}.`;
    }
    case 'vendorBetter': {
      // A rule set to buy every function from a vendor does so whoever would do it better.
      if (value >= limit) return 'The rule has a vendor do it.';
      const [vendor, bank] = beside(limit, value, 2, asCount, asCount);
      return `A vendor does it better than the bank would: ${vendor} against ${bank}.`;
    }
    case 'officeWorn': {
      const [worth, least] = beside(value, limit, 0, asShare);
      return `The office is worth ${worth} of new to customers as it has aged, under the ${least} the rule remodels at.`;
    }
  }
}

/** Why the rule for interest-rate risk would act, in a sentence: the reason a change list gives for the same call. */
export function rateRuleReason(call: { readonly why: ChangeReason['code'] | null; readonly item: string | null; readonly value: number | null; readonly limit: number | null }): string | null {
  if (!call.why) return null;
  return reasonText({ mode: 'policy', reason: { code: call.why, ...(call.item === null ? {} : { item: call.item }), ...(call.value === null ? {} : { value: call.value }), ...(call.limit === null ? {} : { limit: call.limit }) } });
}

/** The rows of the repricing gap, as Treasury > Interest-rate risk names them. */
export const RATE_LINE_NAMES: Record<RateLine, string> = {
  cash: 'Cash at the Federal Reserve',
  dueFrom: 'Balances at other banks',
  fedFundsSold: 'Lent to other banks overnight',
  securities: 'Securities',
  loansHeldForSale: 'Loans held for sale',
  'loans.residential': LOAN_FAMILY_NAMES.residential,
  'loans.consumer': LOAN_FAMILY_NAMES.consumer,
  'loans.commercial': LOAN_FAMILY_NAMES.commercial,
  'loans.cre': LOAN_FAMILY_NAMES.cre,
  'loans.ag': LOAN_FAMILY_NAMES.ag,
  'loans.specialty': LOAN_FAMILY_NAMES.specialty,
  homeLoanBankStock: 'Home Loan Bank stock',
  'hedges.receive': 'Swaps: the side the bank receives',
  'hedges.options': 'Caps and floors',
  'deposits.nib': DEPOSIT_KIND_NAMES.nib,
  'deposits.ib_transaction': DEPOSIT_KIND_NAMES.ib_transaction,
  'deposits.savings': DEPOSIT_KIND_NAMES.savings,
  'deposits.mmda': DEPOSIT_KIND_NAMES.mmda,
  'deposits.time': DEPOSIT_KIND_NAMES.time,
  borrowedOvernight: 'Borrowed overnight',
  advances: 'Advances for a term',
  'hedges.pay': 'Swaps: the side the bank pays',
};

/** The move in rates a limit on interest-rate risk is set for, from the limit's name ("netInterestIncome.200.down"): "A fall of 2 points in rates". */
function rateMoveText(item: string | undefined): string {
  const [, points = '0', way = 'down'] = (item ?? '').split('.');
  const size = Number(points) / 100;
  return `A ${way === 'up' ? 'rise' : 'fall'} of ${size.toFixed(0)} ${size === 1 ? 'point' : 'points'} in rates`;
}

function rateMeasureText(item: string | undefined): string {
  return (item ?? '').startsWith('economicValue') ? 'the economic value of equity' : 'a year’s net interest income';
}

/** What an automated change is estimated to do, in a sentence. */
function effectText(change: ChangeEntry): string | null {
  const effect = change.effect;
  if (!effect) return null;
  if (effect.kind === 'annualInterestCost') {
    if (Math.abs(effect.amount) < 500) return 'Little change in interest paid.';
    return `About ${formatMoney(Math.abs(effect.amount))} ${effect.amount > 0 ? 'more' : 'less'} interest a year on today’s balances.`;
  }
  if (Math.abs(effect.amount) < 0.005) return 'Little change in new loans.';
  return `About ${share(Math.abs(effect.amount))} ${effect.amount > 0 ? 'more' : 'fewer'} new loans.`;
}

/** A number of months in words: one is not many. */
export const monthsText = (count: number): string => `${String(count)} ${count === 1 ? 'month' : 'months'}`;

/** A change-list entry in words. `nameOf` turns a product or security id into its name. */
export function changeLine(change: ChangeEntry, nameOf: (id: string) => string, levelName: (control: string, level: number) => string, lineOf?: LineOf): ChangeLine {
  if (isBusinessChange(change)) return { ...businessChange(change, lineOf), why: null, takeOver: null };
  const [head = '', ...rest] = change.control.split('.');
  const id = rest.join('.');
  let what: string;
  if (change.kind === 'mode') what = `${AREA_NAMES[id as DecisionArea] ?? id} mode`;
  else if (head === 'depositRate') what = `${nameOf(id)} rate`;
  else if (head === 'depositTier') what = `${nameOf(rest[0] ?? '')}: balance tier ${Number(rest[1] ?? 0) + 1} against the account’s rate`;
  else if (head === 'depositPromotion') what = rest[1] === 'months' ? `${nameOf(rest[0] ?? '')}: months new money keeps its rate` : `${nameOf(rest[0] ?? '')}: added for new money`;
  else if (head === 'depositSpecial') what = rest[0] === 'rate' ? 'Certificate special: rate' : rest[0] === 'termMonths' ? 'Certificate special: term' : 'Certificate special';
  else if (head === 'relationshipRate') what = 'Rate added for relationship customers';
  else if (head === 'exceptionPricing') what = 'Bankers match the market for customers who would leave';
  else if (head === 'feeLevel') what = `${FEE_FAMILY_NAMES.get(id) ?? id}: fee level`;
  else if (head === 'fee') what = `${FEE_FAMILY_NAMES.get(rest[0] ?? '') ?? rest[0] ?? ''}: ${FEE_CONTROL_NAMES[rest[1] ?? ''] ?? rest[1] ?? ''}`;
  else if (head === 'feature') what = `Digital feature: ${(FEATURE_NAMES.get(id) ?? id).toLowerCase()}`;
  else if (head === 'marketing' && rest[0] === 'weight') what = `Marketing weight on ${(MARKETING_TARGET_NAMES[rest[1] ?? ''] ?? rest[1] ?? '').toLowerCase()}`;
  else if (head === 'marketing') what = rest[0] === 'refresh' ? `Creative refreshed: ${(MARKETING_CHANNEL_NAMES[rest[1] ?? ''] ?? rest[1] ?? '').toLowerCase()}` : (MARKETING_SETTING_NAMES[rest[0] ?? ''] ?? change.control);
  else if (head === 'certificates') what = rest[0] === 'renew' ? `${nameOf(rest.slice(1).join('.'))}: sold again as they come due` : `${nameOf(rest.slice(1).join('.'))}: term of those sold`;
  else if (head === 'deposits' && rest[0] === 'sold') what = `Sold ${nameOf(rest.slice(1).join('.'))}`;
  else if (head === 'loanPricingLevel') what = `${nameOf(id)} pricing`;
  else if (head === 'loanStandardsLevel') what = `${nameOf(id)} standards`;
  else if (head === 'loanTerm') what = `${nameOf(rest[0] ?? '')}: ${(LOAN_TERM_NAMES.get(rest[1] ?? '') ?? rest[1] ?? '').toLowerCase()}`;
  else if (head === 'loanTierLimit') what = `${nameOf(rest[0] ?? '')}: most of tier ${rest[1] ?? ''} booked`;
  else if (head === 'workouts' && rest[0] === 'program') what = `${nameOf(rest.slice(1).join('.'))}: modification program`;
  else if (head === 'workouts' && rest[0] === 'disposition') what = `${nameOf(rest.slice(1).join('.'))}: property taken is`;
  else if (change.control === 'loanSales.forwardShare') what = 'Share of mortgages made for sale that is sold forward';
  else if (head === 'hedges') what = `${rest[0] === 'closed' ? 'Closed' : 'Struck'}: ${(hedgesConfig.instruments[rest[1] as keyof typeof hedgesConfig.instruments]?.name ?? rest[1] ?? '').toLowerCase()}`;
  else if (head === 'loanSales') what = `${nameOf(rest.slice(1).join('.'))}: share made to be sold`;
  else if (head === 'sale') what = rest[0] === 'defaulted' ? `Sold ${nameOf(rest.slice(1).join('.'))} in default` : rest[0] === 'tooSmall' ? `Not put on sale, ${nameOf(rest.slice(1).join('.'))}: no slice came to` : rest[0] === 'unsold' ? `No buyer for ${nameOf(rest.slice(1).join('.'))}` : `Sold ${nameOf(rest.slice(1).join('.'))} from the portfolio`;
  else if (head === 'approval') what = `${rest[0] === 'applied' ? 'Applied to be' : rest[0] === 'granted' ? 'Approved as' : rest[0] === 'lost' ? 'No longer approved as' : 'Refused as'} ${APPROVAL_NAMES.get(rest.slice(1).join('.')) ?? rest.slice(1).join('.')}`;
  else if (head === 'application') what = `${rest[0] === 'applied' ? 'Applied for' : rest[0] === 'granted' ? 'Granted' : rest[0] === 'lapsed' ? 'Lapsed' : 'Refused'}: ${APPLICATION_NAMES[rest[1] as ApplicationKind] ?? rest[1] ?? ''}`;
  else if (head === 'property') what = `${PROPERTY_WAYS.get(id) ?? 'As its kind of property is sold'}: the property taken from`;
  else if (head === 'product' && rest[0] === 'started') what = `Began adding ${nameOf(rest.slice(1).join('.'))}`;
  else if (head === 'product' && rest[0] === 'opened') what = `Now offering ${nameOf(rest.slice(1).join('.'))}`;
  else if (head === 'product' && rest[0] === 'stopped') what = `Stopped offering ${nameOf(rest.slice(1).join('.'))}`;
  else if (head === 'waterfall' && rest[0] === 'use') what = `Funding waterfall: ${FUNDING_STEP_NAMES[rest[1] as FundingStep] ?? rest[1] ?? ''}`;
  else if (head === 'securities' && rest[0] === 'bought') what = `Bought ${nameOf(rest.slice(1).join('.'))}`;
  else if (head === 'securities' && rest[0] === 'cut') what = `Not bought for want of cash: ${nameOf(rest.slice(1).join('.'))}`;
  else if (head === 'securities' && rest[0] === 'sold') what = `Sold ${nameOf(rest.slice(1).join('.'))}`;
  else if (head === 'securities' && rest[0] === 'transferred') what = `Moved ${nameOf(rest.slice(1).join('.'))} to held to maturity`;
  else if (head === 'investmentLimit' && rest[0] === 'sector') what = `Investment policy: most of the portfolio in ${(SECURITY_SECTOR_NAMES[rest[1] as SecuritySector] ?? rest[1] ?? '').toLowerCase()}`;
  else if (head === 'investmentLimit' && rest[0] === 'class') what = `Investment policy: ${nameOf(rest.slice(1).join('.'))} may be held`;
  else if (head === 'rateRiskLimit') what = `Limit: most a move of ${(Number(rest[1] ?? 0) / 100).toFixed(0)} points in rates may take off ${rest[0] === 'economicValue' ? 'the economic value of equity' : 'net interest income'}`;
  else if (head === 'depositAssumption') what = `${DEPOSITOR_NAMES.get(rest.slice(1).join('.')) ?? rest.slice(1).join('.')}: ${rest[0] === 'lifeYears' ? 'how long deposits without a term are taken to stay' : rest[0] === 'betaRising' ? 'share of a rise in the policy rate their deposits are taken to be paid' : 'share of a fall in the policy rate their deposits are taken to be paid'}`;
  else if (head === 'technology') what = rest[0] === 'tier' ? `${(PLATFORM_NAMES[rest[1] ?? ''] ?? rest[1] ?? '').replace(/^./, (first) => first.toUpperCase())}: tier` : rest[0] === 'upgrade' ? `Upgrade: ${(UPGRADE_NAMES.get(rest[1] ?? '') ?? rest[1] ?? '').toLowerCase()}` : `Refreshed: ${PLATFORM_NAMES[rest[1] ?? ''] ?? rest[1] ?? ''}`;
  else if (head === 'office') what = `${OFFICE_KIND_NAMES.get(rest[1] ?? '') ?? rest[1] ?? ''} ${OFFICE_LINE_PHRASES[rest[0] ?? ''] ?? rest[0] ?? ''}`;
  else if (head === 'staffing' && rest[0] === 'posture') what = `${STAFF_FUNCTION_NAMES[rest[1] ?? ''] ?? rest[1] ?? ''}: posture`;
  else if (head === 'staffing' && rest[0] === 'lenders') what = `${LOAN_FAMILY_NAMES[rest[1] as LoanFamily] ?? rest[1] ?? ''}: lenders held`;
  else if (head === 'backOffice') what = `${BACK_OFFICE_NAMES[id] ?? id}`;
  else if (head === 'complianceProgram') what = `${(PROGRAM_NAMES[id] ?? id).replace(/^./, (first) => first.toUpperCase())} program, of what the bank’s size and complexity call for`;
  else if (head === 'rating') what = (id==='1'?'Bank':'Parent')+' rating coverage';
  else if (head === 'instrument') what = 'Order for debt or preferred stock';
  else if (head === 'board') what = `The board: ${homeUi.board.what[id as keyof typeof homeUi.board.what] ?? 'a proposal of yours'}`;
  else if (head === 'dividend') what = 'Ordinary dividend requested under the signed formula';
  else what = SETTING_NAMES[change.control] ?? change.control;

  const show = (value: number | string | boolean): string => {
    if (head === 'dividend') return formatMoney(Number(value)/100);
    // The engine keeps the terms the board agreed to, and the key of an order: what was agreed is under Corporate.
    if (head === 'board') return 'Agreed to';
    if (head === 'instrument' || head === 'rating') return corporateRecordsUi.codes[String(value)] ?? String(value);
    switch (change.unit) {
      case 'rate':
        return formatPercent(value as number);
      case 'share':
        if (head === 'marketing' && rest[0] === 'weight') return `${(value as number).toFixed(2)} of the emphasis’s`;
        return formatShareSet(value as number, 1);
      case 'cents':
        return formatMoney(value as number);
      case 'days':
        return `${asReckoned(value as number)} ${value === 1 ? 'day' : 'days'}`;
      case 'months':
        // A product being added says when it will be offered.
        return head === 'product' ? `Offered in ${monthsText(Number(value))}` : head === 'approval' || head === 'application' ? `Decided in ${monthsText(Number(value))}` : monthsText(Number(value));
      case 'level':
        // A daily cap on overdrafts counts them; at its most there is none.
        if (head === 'fee') return (value as number) >= feesConfig.limits.dailyCap.highest ? 'No cap' : `${String(value)} a day`;
        if (head === 'marketing') return `${String(value)} ${value === 1 ? 'line' : 'lines'}`;
        return levelName(head, value as number);
      case 'flag':
        return head === 'product' ? (value ? 'Offered' : 'Not offered') : head === 'approval' ? (value ? 'Approved' : rest[0] === 'lost' ? 'Withdrawn' : 'Refused') : head === 'application' ? (value ? 'Granted' : rest[0] === 'lapsed' ? 'Lapsed' : 'Refused') : value ? 'On' : 'Off';
      case 'text':
        // An office's change names its county, which is shown as it is.
        // An office's change names its county, and a loan's its borrower: each is shown as it is.
        // A workout setting carries the name of the program or the way of selling.
        // A partner's and a selling bank's borrower are named as they are, and so is the level of spending on finding partners.
        if (head === 'marketing') {
          if (rest[0] === 'mode') return value === 'advanced' ? 'Line by line' : 'Simple';
          if (rest[0] === 'emphasis') return MARKETING_EMPHASIS_NAMES[String(value)] ?? String(value);
          const named = String(value).split(',').filter((part) => part !== '').length;
          return named === 0 ? 'None' : `${String(named)} ${named === 1 ? 'county' : 'counties'}`;
        }
        if (head === 'feeLevel') return FEE_LEVEL_NAMES.get(String(value)) ?? String(value);
        if (head === 'staffing') return rest[0] === 'lenders' ? (value === 'rule' ? 'As the work calls for' : String(value)) : (POSTURE_NAMES[String(value)] ?? String(value));
        if (head === 'backOffice') return value === 'inHouse' ? 'Run in-house' : 'Bought from a vendor';
        if (change.control === 'headOffice.growth') return value === 'hold' ? 'Held to what you order' : 'Leased as its people fill it';
        if (head === 'technology') return TIER_NAMES[String(value)] ?? String(value);
        if (head === 'fee') return FEE_WAIVER_NAMES[String(value)] ?? String(value);
        // The waterfall's order names its steps, first to last; what spare cash does is one of four things.
        if (head === 'waterfall') return String(value).split(', ').map((step) => FUNDING_STEP_NAMES[step as FundingStep] ?? step).join('; ');
        if (head === 'spareCash') return SPARE_CASH_NAMES[String(value) as SpareCashUse] ?? String(value);
        // What a rule buys: one class, or several with their shares; how it chooses maturities; and durations, in years.
        if (change.control === 'autoInvest.class') return String(value).split(', ').map((part) => { const [id = '', share] = part.split(' '); return share === undefined ? nameOf(id) : `${nameOf(id)} ${share}`; }).join('; ');
        if (change.control === 'autoInvest.method') return INVEST_METHOD_NAMES[String(value) as InvestMethod] ?? String(value);
        if (change.control === 'autoInvest.durationYears' || change.control === 'investmentLimit.duration' || head === 'depositAssumption') return Number(value) === 1 ? '1 year' : `${asReckoned(Number(value))} years`;
        return head === 'office' || head === 'loan' || head === 'property' || head === 'workouts' || head === 'partner' || head === 'partners' || head === 'participation' ? String(value) : (TEXT_VALUES[String(value)] ?? nameOf(String(value)));
    }
  };
  const why = [reasonText(change), effectText(change)].filter((part) => part !== null).join(' ');
  const automated = change.mode !== 'manual' && change.kind === 'setting';
  // A loan type taken over is the player's own for its pricing, its standards, its terms and its tier limits alike.
  const loanTaken = head === 'loanPricingLevel' || head === 'loanStandardsLevel' ? id : head === 'loanTerm' || head === 'loanTierLimit' ? (rest[0] ?? '') : null;
  const takeOver = automated && head === 'depositRate' ? ({ kind: 'deposits', id } as const) : automated && loanTaken ? ({ kind: 'loans', id: loanTaken } as const) : null;
  return { what, from: change.from === undefined ? null : show(change.from), to: show(change.to), why: why === '' ? null : why, takeOver };
}

export const LOAD_PROBLEMS: Record<LoadFailure | 'gone' | 'elsewhere', string> = {
  notASave: 'This file is not a De Novo save.',
  newerVersion: 'This save was made by a newer version of the game. Update the game to open it.',
  olderVersion: 'This save was made by an earlier build of the game and cannot be opened.',
  corrupt: 'This save is damaged and cannot be opened.',
  incompatible: 'This save was made with different game data and cannot be opened here.',
  tooLarge: 'This file is larger than any save of the game, so it was not opened.',
  gone: 'This save is no longer in the browser.',
  elsewhere: 'This game is open in another tab.',
};

/** A span of months as it reads in a label: "a year", "two years", "18 months". */
function yearsInWords(months: number): string {
  const years = months / 12;
  if (!Number.isInteger(years)) return `${months} months`;
  return years === 1 ? 'a year' : `${['two', 'three', 'four', 'five'][years - 2] ?? years} years`;
}

/** What the credit model reads of the economy, as Lending > Credit quality names each, and what each does to loans. */
export const CREDIT_DRIVER_NAMES: Record<CreditDriver, { readonly name: (spans: { readonly rateRiseMonths: number; readonly farmMonths: number }) => string; readonly effect: string }> = {
  unemploymentChange: { name: () => 'Unemployment rate, change over a year', effect: 'A rise brings defaults on business loans, leases, cards and consumer loans within months.' },
  unemploymentGap: { name: () => 'Unemployment over its natural rate', effect: 'Raises defaults on every kind of loan for as long as it lasts, home and property loans most.' },
  housePrices: { name: () => 'House prices, change over a year', effect: 'A fall raises defaults on home and construction loans, and what each default loses.' },
  commercialRealEstate: { name: () => 'Commercial property prices, change over a year', effect: 'A fall raises defaults on property loans, and what each default loses.' },
  rateRise: { name: ({ rateRiseMonths }) => `Prime rate, rise over ${yearsInWords(rateRiseMonths)}`, effect: 'A rise strains business and property borrowers whose rates float or come up for setting.' },
  vehiclePrices: { name: () => 'Used vehicle prices, change over a year', effect: 'A fall raises defaults on auto and other consumer loans, and what a repossessed car loses.' },
  farmPrices: { name: ({ farmMonths }) => `Farm prices, change over ${yearsInWords(farmMonths)}`, effect: 'A fall raises defaults on farm loans.' },
};

/** The barred activity of a refused change, by the head of its control. */
const BARRED_WHAT: Record<string, string> = {
  loanOffered: 'add a kind of lending it does not lend in',
  approvals: 'apply for an approval to lend under a guarantee',
  partnerActions: 'take on a lending partner',
  offices: 'open an office',
  filings: 'file that application',
};
/** What waits after a refusal, by the head of its control. */
const WAITS: Record<string, string> = {
  approvals: 'That approval is already held or pending, or was refused within the last months: the bank waits before asking again.',
  offices: 'A branch was refused in that county within the last months: the bank waits before asking for another there.',
  filings: 'That application is pending, or was refused within the last months, or is not one the bank can make now: the bank waits before asking again.',
};

/**
 * Why the regulator refuses a change, in a sentence (10_capital_and_regulation.md §4.1, §5, §7): barred by prompt corrective
 * action or an enforcement action, beyond the de novo business plan, or waiting after a refusal. Null where the change was
 * refused for another reason, such as an entry outside its range.
 */
export function refusalText(issues: ValidationResult['issues']): string | null {
  // Why the engine says it refused, before anything read from the control and the code.
  const told = refusalReason(issues);
  if (told) return told;
  for (const issue of issues) {
    const head = issue.control.split('.')[0] ?? '';
    if (issue.code === 'restricted') return `While the bank is undercapitalized or under a formal agreement or consent order, it may not ${BARRED_WHAT[head] ?? 'do that'} without the regulator’s approval. What holds it is under Risk, Regulatory status.`;
    if (issue.code === 'notInPlan') return `The bank’s de novo business plan does not cover ${head === 'partnerActions' ? 'lending through partners' : 'that kind of lending'}. It needs the regulator’s non-objection to an amended plan, asked for under Risk, Applications.`;
    if (issue.code === 'notAllowed' && issue.control.endsWith('.again')) return 'A loan is sold once a month: that loan already has an order to sell it, or a part of it, this month.';
    if (issue.code === 'notAllowed' && issue.control.endsWith('.led')) return 'The bank leads that loan for the banks that share it. It may sell them more of its own piece while the borrower pays on the original terms, and never the whole of it.';
    if (head === 'loanActions' && issue.code === 'unknown' && (issue.control.endsWith('.title') || issue.control.endsWith('.loan'))) return 'The bank no longer holds that loan, or no one buys loans of its kind.';
    if (issue.code === 'notAllowed' && issue.control.endsWith('.asItStands')) return 'A loan is sold as it stands. Sell it, or ask its borrower for more collateral or give new terms, but not both in one month.';
    if (issue.code === 'notAllowed' && issue.control.endsWith('.afterSale')) return 'A loan that is sold cannot be given new terms or asked for collateral afterwards. Put that before the sale, or leave it out.';
    if (issue.code === 'notAllowed' && issue.control.endsWith('.nothing')) return 'That share leaves less than a cent on one side of the sale. Offer another share, or sell the whole loan.';
    if (issue.code === 'notAllowed' && issue.control.endsWith('.part')) return 'Other banks buy a part of a loan the bank made only while it pays, and another part of one they already share only on its original terms.';
    if (issue.code === 'notAllowed' && WAITS[head]) return WAITS[head] ?? null;
    if (issue.code === 'undercapitalized' && (head === 'approvals' || head === 'offices' || head === 'filings')) return 'The bank is too short of capital for the regulator to approve it.';
  }
  return null;
}

/** Phase 7's screens: customers, marketing, operations and the network. */

/** Whose satisfaction a score is (11 §2). */
export const SCORE_NAMES: Readonly<Record<string, string>> = { retail: 'Households and small businesses', commercial: 'Larger businesses, local governments and wealthy households' };
/** What each driver of satisfaction measures (11 §2). */
export const SATISFACTION_DRIVER_NAMES: Readonly<Record<string, { readonly name: string; readonly what: string }>> = {
  rate: { name: 'Rates', what: 'What the bank pays against the banks of its counties' },
  fees: { name: 'Fees', what: 'What its accounts charge against the market’s' },
  features: { name: 'Features', what: 'Digital banking’s tier and the features bought' },
  service: { name: 'Service', what: 'Customer-facing staff against what their work calls for' },
  convenience: { name: 'Convenience', what: 'Offices against the average bank’s, ATM fees reimbursed' },
  relationship: { name: 'Relationships', what: 'Products each customer holds, and the bankers to sell them' },
  incidents: { name: 'Incidents', what: 'Outages, fraud, public actions and runs, fading' },
  community: { name: 'Community and brand', what: 'Years in the county, outreach, the CRA rating, brand built' },
  combination: { name: 'Poor rates with high fees', what: 'A penalty when both stand against customers at once' },
};
/** Where a score stands against the thresholds the player is told of. */
export const SATISFACTION_BAND_TEXT: Readonly<Record<string, string>> = { atEase: 'Above the thresholds.', low: 'Under the low threshold: customers are leaving faster.', flight: 'Under the flight threshold: customers are leaving in numbers.' };
/** What a customer holds. */
export const HOLDING_NAMES: Readonly<Record<string, string>> = { checking: 'Checking', savings: 'Savings', certificates: 'Certificates', residential: 'Home loans', consumer: 'Consumer loans', commercial: 'Business loans', cre: 'Commercial real estate', ag: 'Farm loans', specialty: 'Specialty loans', agentCard: 'Credit cards' };
/** Each kind of operational incident (13 §9, appendix B §13). */
export const INCIDENT_NAMES: Readonly<Record<string, string>> = { cyber: 'Cyber incident', outage: 'Outage of a platform', fraud: 'Fraud on accounts and cards', wireFraud: 'Wire fraud', lawsuit: 'Lawsuit', reputation: 'Reputation event', keyPerson: 'A team of lenders leaving' };
/** What may be done with an office open (05 §9, 13 §7). */
export const OFFICE_ACTION_NAMES: Readonly<Record<string, string>> = { close: 'Close', sell: 'Sell with its deposits', relocate: 'Move within its county', remodel: 'Remodel', convert: 'Convert to a branch' };
/** How an office's space is had. */
export const TENURE_NAMES: Readonly<Record<string, string>> = { lease: 'Leased', buy: 'Bought', build: 'Built', own: 'Owned' };
/** The expense lines of the income statement that what the bank runs on is posted to. */
export const EXPENSE_LINE_NAMES: Readonly<Record<string, string>> = { salaries: 'Salaries and benefits', premises: 'Premises and equipment', dataProcessing: 'Data processing', professional: 'Professional fees', other: 'Other operating expenses' };
/** Each part of what the bank runs on (13 §3-§6). */
export const COST_PART_NAMES: Readonly<Record<string, string>> = {
  headOffice: 'Head office space',
  depreciation: 'Depreciation of premises',
  offices: 'Offices’ space and upkeep',
  carrying: 'Owned buildings’ taxes and upkeep',
  atms: 'ATMs',
  equipment: 'Furniture and equipment',
  core: 'Core system',
  digital: 'Digital banking',
  origination: 'Loan origination system',
  upgrades: 'System upgrades',
  amortization: 'Amortization of software',
  backOffice: 'Back office bought from vendors',
  audit: 'Audit of the statements',
  advice: 'Legal and other advice',
  board: 'Directors’ fees',
  insurance: 'Insurance',
  people: 'What each employee costs beside pay',
  accounts: 'What each account costs: statements, cards, checks',
  officeOther: 'Offices’ other running costs',
  turnover: 'People replaced in a crowded head office',
};
/** A count of people, which the engine keeps in fractions of a post. */
export const peopleText = (people: number): string => (people >= 99.95 ? String(Math.round(people)) : people.toFixed(1));
/** Points of satisfaction, signed. */
export const pointsText = (points: number): string => `${points > 0.05 ? '+' : points < -0.05 ? '−' : ''}${Math.abs(points).toFixed(1)}`;
/** A multiple a setting puts on something: "1.08 times". */
export const timesText = (multiple: number): string => `${multiple.toFixed(2)} times`;
/** What each emphasis of the simple marketing settings puts the budget toward (11 §4.4). */
export const MARKETING_EMPHASIS_NOTES: Readonly<Record<string, string>> = {
  balanced: 'Search, social, mail and the community, aimed at checking above all, and at savings, loans and small businesses.',
  depositGrowth: 'Search, social and rate tables, aimed at checking, savings, certificates and small businesses.',
  loanGrowth: 'Search, mail, bought leads and referrals, aimed at mortgages, consumer loans and business loans.',
  feeBusinesses: 'Events, referrals and search, aimed at checking, wealthy households and businesses.',
  brandBuilding: 'Television, radio and outdoor, display, social and the community: awareness first, customers later.',
  defendRetain: 'Email and CRM, the community and referrals, to the customers the bank has: fewer leave, and more are sold more.',
};
/** What a marketing channel does. */
export const MARKETING_ROLE_NAMES: Readonly<Record<string, string>> = { brand: 'Builds the brand', performance: 'Brings customers now', presence: 'Shows the bank in its counties', relationship: 'Through people', retention: 'To the bank’s own customers' };

/** What the bank could sell of its securities today, in words: while some are pledged it is reckoned on an even sale of all of them, and an order for one security may fetch more. */
export const couldBeSold = (freeToSell: number, pledged: boolean): string => `${formatMoney(freeToSell)} could be sold today${pledged ? ', taking the same share of every holding for sale: one security alone may fetch more' : ''}`;
