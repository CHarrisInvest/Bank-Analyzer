import { profileValuation } from './valuation-profile';
import { createIndustryRuns } from '../src/industry/runs';
import { industrySummary } from '../src/industry/ratings';
import type { DisclosureCommand, CommonCommand, InstrumentCommand, DividendCommand } from '@denovo/config';
/**
 * Headless runner: plays a game with fixed decisions and prints what happened.
 *
 *   pnpm sim:run --seed OAK-7 --months 120 --style balanced --state CA
 *   pnpm sim:run --months 24 --save out.dnsave
 *   pnpm sim:run --load out.dnsave --months 12
 *
 * Options: --seed, --months, --style (handsOn, balanced, chair), --model (consumer, commercial: the
 * products the bank opens with), --volatility (calm, historical,
 * turbulent), --state, --county (five-digit county code; otherwise the county of the state
 * whose deposits are nearest to --county-deposits), --capital, --pre-opening, --name, --data
 * (folder of shipped data assets), --save, --load, --no-check (skip the invariants), --industry
 * (lines each year on what the other banks earned and spent: their costs by line, people, pay and
 * spending posture, and each size's efficiency beside its banks' as filed), --funnel (a line each year on the month's
 * applications, approvals and loans, and the use of its lenders), --staff (a line each year on
 * the bank's people by function, its lenders and their pay), --posture (lean, standard or
 * generous for every function, or function:posture,... for those named), --freeze (a hiring
 * freeze from the first month), --lenders (lenders held whatever the work calls for:
 * family:count,...), --costs (a line each year on the year's operating costs by expense line over
 * its average assets and its efficiency ratio, with what each part of what it runs on costs, its
 * head office, platforms and back office), --back-office (functions run in-house:
 * internalAudit,payroll,...), --customers (a line each year on its customers by kind: how many,
 * products each, the primary share, won, lost and sold over the year, what relationships do, what a
 * customer is worth, and what they bring), --technology (a line each year on each platform's tier,
 * age and any conversion, the upgrades and what they do), --tiers (platforms on another tier from
 * the first month: platform:tier,..., e.g. core:standard,digital:premium), --upgrades (system upgrades
 * ordered in the first month, by id, comma-separated), --incidents (a line each year on the year's
 * operational losses, each kind of incident's odds and those met, and what examiners read of
 * staffing and the back office), --open
 * (offices to open: kind:county@month[:tenure], comma-separated, e.g. branch:06069@12:buy,lpo:06085@24;
 * the kinds branch, lpo, inStore, limited and atm; the tenure lease (the default), buy or build; the
 * county is a five-digit code, or "home"; the month counts from the first month played), --office
 * (what to do with an office, by its id, the main office 0 and the others numbered as they are
 * decided: action:id@month[:tenure], comma-separated, e.g. close:1@36,sell:2@48,relocate:0@60:buy,
 * remodel:0@100,convert:3@30), --first-branch (how the main office is had: lease, buy, build),
 * --head-office (how the head office grows: lease, hold), --hq (head office space ordered:
 * tenure:seats@month, comma-separated, e.g. buy:30@24), --network (a line each year on the bank's
 * offices, each one's deposits, contribution after transfer pricing and break-even, and the books
 * of its premises), --program
 * (the modification program for every loan type it is for, by id: forbearance, extension,
 * rateReduction, forgiveness, abNote), --dispose (how property taken is disposed of: list,
 * priceToSell, bulk, lease), --sell (the share of its saleable mortgages the bank makes to be
 * sold, 0 to 1), --apply (approvals to apply for in the first month, by id, comma-separated:
 * sbaLender, fhaVaLender, usdaLender, fsaLender; the products each opens are added once it is
 * given), --partners (how much is spent finding partners: none, modest, active; every offer is
 * accepted), --buy (every part of a loan offered is bought, after looking into it at this
 * level: none, standard, thorough), --credit (a line each year on loans that are late, on modified
 * terms or in foreclosure, property held and what was charged off, and their averages at the
 * end), --budgets (times a forecast and a preview of a change on the game as it ends, and stops
 * with an error if either or the pace of a month is over its budget times game.json's stage
 * allowance, or the size of its save over its budget; with --strict, as at a phase's acceptance,
 * each timed figure over more runs and held to the budget itself),
 * --profit (stops with an error unless the bank earns a profit in the quarter that ends in the
 * month game.json names, the 36th; the quarter's net income is printed whenever it is played),
 * --deposits (a line each year on whose the bank's deposits are and what of them is uninsured, and
 * its deposits by product at the end; with fees and interchange, and what is raised in Treasury),
 * --offer and --drop (deposit products to add, and to stop offering, from the first month, by id,
 * comma-separated), --fees (the fee level of every family of accounts: none, low, medium, high),
 * --brokered and --listing (certificates sold in the first month through brokers, or a rate board,
 * and sold again as they come due: dollars, or dollars:months for a term other than the usual),
 * --bid (bid for local governments' deposits, at this much over the federal funds rate, written
 * with an equals sign where it is under: --bid=-0.005; they are secured by the bank's securities),
 * --reciprocal (place large customers'
 * balances over the insurance limit through a reciprocal network), --funding (a line each year
 * on the bank's liquidity and what it has borrowed, and its waterfall and limits at the end),
 * --join (join the Federal Home Loan Bank in the first month), --advance (an advance taken from it:
 * dollars, dollars:months or dollars:months@month, the month counted from the first played; joins too), --waterfall (the steps of the
 * funding waterfall the bank turns to, in order, comma-separated: fedFunds,
 * homeLoanBankOvernight, repurchase, sellSecurities, homeLoanBankTerm, brokered, discountWindow)
 * and --spare (what spare cash does: reserves, fedFundsSold, bills, securities), --securities (a
 * line each year on the portfolio: what it is worth, its yield and duration, its marks and capital
 * all in; its classes, the investment policy and what the month's pools repaid at the end),
 * --invest (what the rule that invests spare cash buys: a class, or classes with their shares,
 * e.g. ust_note:0.5,agency_mbs_30:0.5), --method (bullet, ladder, duration), --maturity (months:
 * the maturity bought, or a ladder's longest rung), --step (months between a ladder's rungs),
 * --duration (the duration, in years, the portfolio is brought toward), --held (what the rule
 * buys is held to maturity) and --trades (securities trades, as a JSON list of orders, each with
 * "at", the month it is placed in counted from the first played, and "class" for a class's id:
 * '[{"at":24,"kind":"transfer","to":"htm","class":"ust_note","share":1}]'), --rate-risk (a line
 * each year on what a move in rates would do to a year's net interest income and to the economic
 * value of equity; at the end the gap report, every scenario beside the forecast's own figures,
 * the board's limits and what is assumed of deposits without a term). The limits, the
 * assumptions and the term sheet (repayment, rateType, rateFloor, prepaymentPenalty) are set with
 * --patch: '{"loanTerms":{"ci_term":{"rateType":"floating"}},"rateRiskLimits":{"netInterestIncome":{"200":0.2}}}'.
 * --hedge (hedges to strike and to close, comma-separated: instrument:dollars:months, with :strike
 * for a cap or a floor not struck at the swap rate, and @month for the month it is ordered in,
 * counted from the first played; close:number@month closes one: payFixedSwap:5000000:60@24,
 * cap:3000000:36:0.045@24,close:1@60), --forward (the share of the mortgages made for sale that is
 * sold forward, 0 to 1) and --hedges (a line each year on the hedges held, what they are worth and
 * what they paid; the book, what there is to hedge and the mortgages sold forward at the end),
 * --runs (a line each year on the bank's run score, the alarm among depositors and the other banks
 * being run on; at the end the score term by term and what a run could reach), --rise (a year of
 * rising rates forced on the game: month:points, the month counted from the first played; the
 * economy then follows the forecast of that month with every rate rising by so many points over a
 * year, 0.04 for four, for two years, and runs are drawn as in a game) and --alarm (the month, counted
 * from the first played, in which depositors everywhere are made as alarmed as they can be), and
 * --regulation (a line each year on the bank's capital: its four ratios and category, the
 * conservation buffer, the community bank leverage ratio and the bank's own targets; and the other
 * banks by capital category, the bank's last exam and its ratings, the next, and the problem banks;
 * its compliance programs and the examiners' findings; at the end, risk-weighted assets by group, on
 * and off the balance sheet, what an exam today would measure and score, every finding, the
 * programs, the guidance on commercial real estate, partners against what is overseen, property
 * past the limit, the allowance and capital all in; the enforcement action in force and its history,
 * what holds the bank's growth and bars new activities, the de novo business plan quarter by quarter
 * beside the bank's figures, and the other banks under public actions; its rating under the Community
 * Reinvestment Act, its tests and the next evaluation, what an evaluation today would read of its
 * record, its assessment area, its outreach and community development and the other banks' ratings;
 * the applications pending and decided over the year, the charter, its fees beyond the operating cost
 * lines, its Reserve Bank stock, what the discount window lends on and the waiver to take brokered
 * deposits; the bank's deposit insurance, the fund and its reserve ratio, every bank's assessments,
 * the thresholds crossed and what they cost, and the other banks slowing just under one; at the end
 * every application decided and its odds, the scorecard the FDIC would price the bank on today term by
 * term, the fund year by year and every threshold), --charter (the charter the bank opens
 * with: national, stateMember, stateNonmember) and --convert (a conversion to another charter applied
 * for: charter@month, the month counted from the first played).
 * Capital targets are set with --patch: '{"capitalTargets":{"leverage":0.1}}'; what is spent on the
 * programs too: '{"compliancePrograms":{"bsaAml":0.7}}', and outreach and community development:
 * '{"communityReinvestment":{"outreach":2,"development":0.5}}'.
 *
 * Reads the economy's starting point and the other banks from the shipped data assets; nothing
 * is fetched.
 */
import {
  bankConfig,
  gameConfig, newGameConfig,
  outlookConfig,
  BUSINESS_MODELS,
  CAMELS_COMPONENTS,
  CHARTERS,
  CRA_MEASURES,
  CRA_RATINGS,
  EXAM_METRICS,
  MANAGEMENT_STYLES,
  playerDefaults, workoutsConfig, programsConfig, policiesConfig,
  ECONOMIC_VOLATILITIES,
  FUNDING_STEPS,
  HEDGE_INSTRUMENTS,
  INVEST_METHODS,
  SPARE_CASH_USES,
  BACK_OFFICE_FUNCTIONS,
  PLATFORMS,
  PLATFORM_TIERS,
  STAFF_FUNCTIONS,
  STAFF_POSTURES,
  type EconomicVolatility,
  type FundingStep,
  type HedgeInstrument,
  type SpareCashUse,
  type BusinessModel,
  type Charter,
  type ManagementStyle,
  type Tenure,
} from '@denovo/config';
import { bankSeedsMetaSchema, banksFileSchema, creditUnionsFileSchema, currentDataSchema, decodeColumns, depositModelsFileSchema, depositTamMetaSchema, geoIndexSchema, geoStatesSchema, loanFeeTamMetaSchema, loanFootprintMetaSchema, macroInitialStateSchema, regionalMetaSchema } from '@denovo/data-schema';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { groupExample } from './group-example';
import { releaseBenefit } from './earnings';
import { incomeAssets } from './income-assets';
import { financialPeriod, reportingMonth } from '../src/game/reporting';
import { annualized, trailingYear } from '../src/accounting/period';
import { MONTHS_PER_YEAR } from '../src/core/time';
import { impactBetween, type ForecastOutcome, incomeStatement, createEngine, testRatingFor, decisionsView, industryDeposits, industryResults, industrySecurities, industryTotals, marketTotals, money, monthIndex, networkView, readSaveHeader, scenarioPath, type EngineAssets, type GameState, type HedgeOrder, type MacroPath, type OfficeOrder, type SecurityOrder, type OfficeActionOrder, type HeadOfficeOrder, type HeadOfficeGrowth } from '../src/index';

const USAGE = [
  'Plays a game with fixed decisions and prints what happened.',
  '  --instruments shows schedules and postings. Repeat --instrument MONTH@JSON for explicit instructions.',
  '  --dividend MONTH@JSON submits one instruction at the start of that zero-based month (repeatable).',
  '  --common MONTH@JSON authorizes private or public terms (integer cents, price "quote" locks current indication). --private prints the register.',
  '  --access prints public access, eligibility evidence, reporting and costs. See README for venues and terms.',
  '  --planning prints current capacity, financing alternatives and matched capital paths.',
  '  --valuation prints monthly private common estimates and the latest annual appraisal (cents).',
  '  --ratings prints agency reviews. Repeat --rating 0:bank:request or --rating 12:parent:withdraw.',
  '  --distributions prints dividend capacity, approvals, allocations and history.',
  '  --governance prints board packages, plans, votes, annual awards and warnings.',
  '  --organization prints ownership, Fed decisions and books. --bhc N and --fhc N file after N months.',
  '  --statements bank|parent|consolidated|company --span month|quarter|year|ytd|trailing [--through N] prints a closed report in cents.',
  "  --wealth-corrections checks client units, live pricing windows and provider withdrawal.",
  "  --equipment-example checks lease vintages, both allocations, discharge and installation studies.",
  "  --batch-a checks concurrent business mandates, agent conversion, interruption and runoff.",
  "  --agency-example checks licensed placements, renewals, exit and scale.",
  "  --agency-corrections reconciles the actual agency close and all six independent sensitivities.",
  "  --brokerage-corrections checks a crash, coverage refresh, invoices and scale.",
  "  --dealer-corrections compares marked deliveries, lien sales, exhaustion and conditional payback.",
  "  --correspondent-corrections reconciles pending settlements and funded operating paths.",
  "  --warehouse-corrections reconciles installed and replacement warehouse books.",
  "  --loan-market-example follows one loan bought from another invented bank from the tape to its discharge, both books side by side.",
  "  --loan-market-history <years> plays the same banks for years: how many titles there are, and their share of the save.",
  "  --industry-lines-example puts every filed fee line of five invented banks in its place, plays two years by business beside the same game switched off, and lets an insurance agency of the player's take from the same clients.",
  "  --syndications-example leads, services, buys and winds down an invented agent desk, with its break-even study.",
  "  --capital-markets-example signs, prices and carries municipal issues at a bank's department and a holding company's dealer, then works a client of each kind at an investment bank; for each line a recession beside an ordinary three years, a loss, the exit and the break-even study.",
  "  --insurer-example forms, licenses and funds an insurer of a financial holding company, takes it under its required capital and back, and closes it; then writes three years of policies on an invented market and pays the last claim, and two years with cover against storms and the float in bonds; then the same shore with and without cover, a company its state takes over, a sale nobody makes and a way out, and the break-even study on its own costs and with the bank’s shared by either method.",
  "  --community-example opens a community development desk at a bank, a corporation of the bank and one of its holding company, gives each a year on the player’s bounds inside the 15% limit and winds it down, with what the accounts say of it. Then a bank with tax to pay holds shares of tax credit funds through a failure, and the break-even study stands beside its worksheet.",
  "  --title-example forms a company that closes its bank’s own home loans, with and without an outside title insurer’s policies; leaves it short of cash and pays it in; closes it; takes it through a fall and a rise in rates; and works its break-even study.",
  "  --processing-example runs a processor for other banks through signing, conversion, billing, overload, outages and exit, with its break-even study.",
  "  --customer-derivatives-corrections checks participations, joint limits, defaults and replacement.",
  "  --shocks-example strikes an invented county with one storm and sets it beside the same game without it, month by month for three years: jobs, income, deposits, loans and the other banks' late loans; then two years of a stormy coast as drawn.",
  "  --customer-derivatives-example reconciles paired commercial swaps, margin and dealer exposure.",
  "  --securitization-example follows bank-owned pools through placement and runoff.",
  "  --merchant-example reconciles acquiring, sponsor and referral contracts through settlement.",
  "  --baas-example checks sponsor deposits, prepaid and payroll payments and HSA custody.",
  "  --ndfi-example checks LP calls, specialty draws, funded costs and recoveries.",
  "  --abl-example checks finite commercial demand, collateral, funding and field audits.",
  "  --abl-corrections reconciles held lien repairs, recoveries and precise collateral limits.",
  "  --warehouse-example checks closed mortgage collateral, takeout, losses and capacity.",
  "  --correspondent-example follows gross domestic accounts, line commitments, interruption and runoff.",
  "  --dealer-example follows an owned carrying broker, margin and capital.",
  "  --brokerage-example follows partner accounts, bank sweeps, credit and discharge.",
  "  --wealth-example follows networking, bank advice, registered portfolios and runoff.",
  "  --trust-example follows fiduciary authority, client assets, fees and runoff.",
  "  --issuing-example follows bank-issued card billing, conversion, losses and runoff.",
  "  --issuing-corrections checks renewals, commercial attachment and statement recovery.",
  "  --cards-example follows invented partner applications, activation, spend, residual settlement and exit.",
  "  --treasury-example follows invented cash management, commercial sweeps and rentals.",
  "  --sba-example follows invented commercial approvals through guaranteed sales and runoff.",
  "  --servicing-example follows an invented retained delivery through transfer and consolidated close.",
  "  --mortgage-example shows invented channel costs, execution, TBA settlement and buyouts in cents.",
  "  --business-profit prints invented FTP, allocations, service curves and exit proposals. --profitability reads the selected operating span.",
  "  --business-demand reconciles shipped pools and illustrates service costs.",
  "  --entity-books traces invented sub capital, spending, credit and settlement (cents).",
  '  --business-authority traces an invented business mandate through runoff.',
  '  --business-example compares two invented mortgage schedules (JSON, cents).',
  '  --group-example runs only the invented four-close H4 schedule (JSON, cents).',
  '',
  '  pnpm sim:run --seed OAK-7 --months 120 --style balanced --state CA',
  '  pnpm sim:run --months 24 --save out.dnsave',
  '  pnpm sim:run --load out.dnsave --months 12',
  '',
  'Options: --seed, --months, --style (handsOn, balanced, chair), --model (consumer, commercial),',
  '--volatility (calm, historical,',
  'turbulent), --state, --county-deposits, --capital, --pre-opening, --name, --data (folder of',
  'shipped data assets), --save, --load, --no-check (skip the invariants), --industry (lines',
  'each year on what the other banks earned and spent: their costs by line, people, pay and spending',
  'posture, and each size\u2019s efficiency beside its banks\u2019 as filed), --staff (a line each year on the bank\u2019s people by',
  `function, its lenders and their pay), --posture (${STAFF_POSTURES.join(', ')} for every function, or`,
  'function:posture,... for those named), --freeze (a hiring freeze), --lenders (lenders held whatever',
  'the work calls for: family:count,...), --costs (a line each year on the year\u2019s operating costs',
  'by expense line over its average assets and its efficiency ratio, with each part of what it runs on,',
  'its head office, platforms and back office), --back-office (functions run in-house: internalAudit,',
  'loanReview, itSecurity, almModeling, payroll, comma-separated), --customers (a line each year on its',
  'customers by kind: how many, products each, primary, won, lost and sold, what relationships do and',
  'what one is worth), --satisfaction (a line each year on the retail and commercial scores, their',
  'targets and what each driver adds, what they do to customers, and the fees and features in force),',
  '--marketing (a line each year on the marketing budget and what it won: each target\u2019s customers and',
  'their cost to win, true, as seen by last touch and at the margin, with payback; brand by county, media market',
  'and nation; prices; retention; the compliance overlay), --budget (a year\u2019s budget as a share of assets),',
  '--emphasis (balanced, depositGrowth, loanGrowth, feeBusinesses, brandBuilding, defendRetain), --focus',
  '(counties marketing reaches beside the bank\u2019s own, by FIPS code, comma-separated), --marketing-lines',
  '(the advanced settings as JSON: lines of channel, target, monthly, and county, from and to),',
  '--fees (a preset for every family of accounts: none, low, medium, high; or JSON of controls by',
  'family, e.g. \'{"household":{"overdraftFee":20,"atmReimbursement":25}}\'), --features (digital',
  'features to buy, by id, comma-separated), --technology (a line each year on each platform\u2019s tier, age and',
  'conversion, the upgrades and what they do), --tiers (platforms on another tier from the first month:',
  'platform:tier,..., e.g. core:standard,digital:premium), --upgrades (system upgrades ordered in the first',
  'month, by id, comma-separated), --incidents (a line each year on the year\u2019s operational losses, each kind',
  'of incident\u2019s odds and those met, and what examiners read of staffing and the back office), --open (offices to',
  'open: kind:county@month[:tenure], comma-separated, e.g. branch:06069@12:buy,lpo:home@24; kinds branch, lpo,',
  'inStore, limited, atm; tenures lease, buy, build), --office (action:id@month[:tenure], e.g. close:1@36,sell:2@48,',
  'relocate:0@60:buy,remodel:0@100,convert:3@30; the main office is 0), --first-branch (lease, buy, build),',
  '--head-office (lease, hold), --hq (head office space: tenure:seats@month, e.g. buy:30@24), --network (a line',
  'each year on the offices, their contribution after transfer pricing and break-even, and the premises\u2019 books), --program (the',
  'modification program for every loan type it is for, by id), --dispose (how property taken is',
  'disposed of, by id; either takes credit administration by hand), --sell (share of saleable',
  'mortgages made to be sold, 0 to 1, by hand), --apply',
  '(approvals to apply for, by id, comma-separated), --partners (none, modest, active: every',
  'offer is accepted), --buy (buy every part of a loan offered: none, standard, thorough),',
  '--patch (a change to the settings before the first month, as JSON, e.g.',
  '\'{"modes":{"loanPricing":"delegated"},"lendingPolicy":{"returnFloor":0.1}}\' or',
  '\'{"depositPolicy":{"posture":{"savings":"top"}},"rateRiskPolicy":{"hedgeBand":{"high":0.5}}}\'), --digest (where',
  'the treasury\'s policies, the growth gate, the compliance rule and the rules of staffing, fees, marketing, the branch network and technology stand at the end, and a count of what the policies and department heads',
  'changed, by area and reason), --credit (a',
  'line each year on late and modified loans, property held and charge-offs, and their averages',
  'at the end), --budgets (times a forecast and a preview on the game as it ends; an error if',
  'either or a month is over its budget in game.json times the stage allowance, or the save over its',
  'budget; --strict holds them to the budgets themselves, as at a phase\'s acceptance), --profit (an error unless the bank',
  'earns a profit in the quarter ending in the month game.json names), --deposits (a line each year on',
  'whose the deposits are and what is uninsured, fees and what is raised in Treasury, and deposits',
  'by product at the end), --offer and --drop (deposit products to add and to stop offering, by',
  'id, comma-separated), --fees (the fee level of every family of accounts: none, low, medium,',
  'high), --brokered and --listing (certificates sold in the first month and again as they come',
  'due: dollars, or dollars:months), --bid (bid for public funds at this much over the federal',
  'funds rate, e.g. --bid=-0.005), --reciprocal (place large balances through a reciprocal',
  'network), --funding (a line each year on liquidity and borrowing; the waterfall and the limits',
  'at the end), --join (join the Federal Home Loan Bank), --advance (an advance from it:',
  'dollars, dollars:months or dollars:months@month), --waterfall (the steps the bank turns to when cash',
  `is short, in order: ${FUNDING_STEPS.join(', ')}) and`,
  `--spare (what spare cash does: ${SPARE_CASH_USES.join(', ')}), --securities (a line each year on`,
  'the portfolio, its marks and capital all in; its classes and the investment policy at the end),',
  '--invest (what the rule that invests spare cash buys: a class id, or ids with shares such as',
  `ust_note:0.5,agency_mbs_30:0.5), --method (${INVEST_METHODS.join(', ')}), --maturity (months), --step`,
  '(months between a ladder’s rungs), --duration (years the portfolio is brought toward), --held',
  '(what the rule buys is held to maturity) and --trades (a JSON list of securities orders, each',
  'with "at", the month it is placed in, and "class", a class id), --rate-risk (a line each year on',
  'what a move in rates would do to net interest income and the economic value of equity; the gap',
  'report, every scenario with the forecast\u2019s own figures, the limits and the assumptions about',
  'deposits at the end), --hedge (hedges to strike and close: instrument:dollars:months[:strike][@month]',
  `with instrument one of ${HEDGE_INSTRUMENTS.join(', ')}, and close:number@month), --forward (the`,
  'share of the mortgages made for sale that is sold forward) and --hedges (a line each year on the',
  'hedges held; the book and what there is to hedge at the end), --runs (a line each year on the',
  'bank\u2019s run score, the alarm among depositors and the other banks being run on; the score term',
  'by term at the end), --rise (month:points: from that month every rate rises by so many points',
  'over a year, 0.04 for four, along the forecast of that month, for two years) and --alarm (the',
  'month in which depositors everywhere are made as alarmed as they can be), --regulation (a line',
  'each year on the bank\u2019s capital, its buffer, the leverage framework and its own targets, its exams',
  'and ratings, the other banks by capital category and the problem banks, its compliance programs and',
  'the examiners\u2019 findings; risk-weighted assets by group, what an exam today would score, every finding,',
  'the programs, the guidance on commercial real estate, partners, property past the limit, the',
  'allowance and capital all in at the end; the enforcement action in force, what holds the bank\u2019s',
  'growth and bars new activities, the de novo plan beside the bank\u2019s figures, and the other',
  'banks under public actions; its rating under the Community Reinvestment Act and the next evaluation,',
  'what one today would read of its record, its assessment area, its outreach and community development',
  'and the other banks\u2019 ratings, the applications pending and decided, the charter, its fees and',
  'Reserve Bank stock, the discount window\u2019s credit and the waiver; its deposit insurance, the fund',
  'and the size thresholds, with the scorecard term by term and every threshold at the end: outreach and community',
  'development are set with --patch, \'{"communityReinvestment":{"outreach":2}}\'), --charter (the',
  'charter the bank opens with: national, stateMember, stateNonmember) and --convert (charter@month:',
  'a conversion to another charter applied for).',
].join('\n');

const { values: args } = parseArgs({
  // pnpm hands the "--" separator through with the arguments.
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    seed: { type: 'string', default: 'DE-NOVO' },
    months: { type: 'string', default: '120' },
    style: { type: 'string', default: playerDefaults.defaultStyle },
    model: { type: 'string', default: newGameConfig.defaultBusinessModel },
    volatility: { type: 'string', default: newGameConfig.defaultVolatility },
    state: { type: 'string', default: 'CA' },
    'county-deposits': { type: 'string', default: '2000000000' },
    county: { type: 'string' },
    open: { type: 'string' },
    office: { type: 'string' },
    'first-branch': { type: 'string' },
    'head-office': { type: 'string' },
    hq: { type: 'string' },
    network: { type: 'boolean', default: false },
    program: { type: 'string' },
    dispose: { type: 'string' },
    sell: { type: 'string' },
    patch: { type: 'string' },
    digest: { type: 'boolean', default: false },
    apply: { type: 'string' },
    partners: { type: 'string' },
    buy: { type: 'string' },
    capital: { type: 'string', default: '30000000' },
    'pre-opening': { type: 'string', default: '1500000' },
    name: { type: 'string', default: 'Headless Bank' },
    data: { type: 'string' },
    save: { type: 'string' },
    load: { type: 'string' },
    'no-check': { type: 'boolean', default: false },
    industry: { type: 'boolean', default: false },
    funnel: { type: 'boolean', default: false },
    staff: { type: 'boolean', default: false },
    costs: { type: 'boolean', default: false },
    customers: { type: 'boolean', default: false },
    satisfaction: { type: 'boolean', default: false },
    marketing: { type: 'boolean', default: false },
    budget: { type: 'string' },
    emphasis: { type: 'string' },
    focus: { type: 'string' },
    'marketing-lines': { type: 'string' },
    features: { type: 'string' },
    technology: { type: 'boolean', default: false },
    tiers: { type: 'string' },
    upgrades: { type: 'string' },
    incidents: { type: 'boolean', default: false },
    'back-office': { type: 'string' },
    posture: { type: 'string' },
    freeze: { type: 'boolean', default: false },
    lenders: { type: 'string' },
    credit: { type: 'boolean', default: false },
    budgets: { type: 'boolean', default: false },
    checkpoints: { type: 'boolean', default: false },
    strict: { type: 'boolean', default: false },
    profit: { type: 'boolean', default: false },
    organization: { type: 'boolean' },
    ratings: { type: 'boolean' },
    trading:{type:'boolean'},disclosure:{type:'string',multiple:true},
    common:{type:'string',multiple:true},private:{type:'boolean'},access:{type:'boolean'},
    planning:{type:'boolean'},valuation: { type: 'boolean' },
    rating: { type: 'string', multiple: true },
    distributions: { type: 'boolean' },
    instruments:{type:'boolean'}, instrument:{type:'string',multiple:true},
    dividend: { type: 'string', multiple:true },
    governance: { type: 'boolean' },
    statements: { type: 'string' },
    span: { type: 'string', default: 'month' },
    through: { type: 'string' },
    bhc: { type: 'string' },
    fhc: { type: 'string' },
    "wealth-corrections":{type:"boolean",default:false},
    "equipment-example":{type:"boolean",default:false},
    "batch-a":{type:"boolean",default:false},
    "agency-example":{type:"boolean",default:false},
    "agency-corrections":{type:"boolean",default:false},
    "brokerage-corrections":{type:"boolean",default:false},
    "dealer-corrections":{type:"boolean",default:false},
    "correspondent-corrections":{type:"boolean",default:false},
    "warehouse-corrections":{type:"boolean",default:false},
    "industry-lines-example":{type:"boolean",default:false},
    "loan-market-example":{type:"boolean",default:false},
    "loan-market-history":{type:"string"},
    "syndications-example":{type:"boolean",default:false},
    "capital-markets-example":{type:"boolean",default:false},
    "insurer-example":{type:"boolean",default:false},
    "community-example":{type:"boolean",default:false},
    "title-example":{type:"boolean",default:false},
    "processing-example":{type:"boolean",default:false},
    "customer-derivatives-corrections":{type:"boolean",default:false},
    "shocks-example":{type:"boolean",default:false},
    "customer-derivatives-example":{type:"boolean",default:false},
    "securitization-example":{type:"boolean",default:false},
    "merchant-example":{type:"boolean",default:false},
    "baas-example":{type:"boolean",default:false},
    "ndfi-example":{type:"boolean",default:false},
    "abl-example":{type:"boolean",default:false},
    "abl-corrections":{type:"boolean",default:false},
    "warehouse-example":{type:"boolean",default:false},
    "correspondent-example":{type:"boolean",default:false},
    "dealer-example":{type:"boolean",default:false},
    "brokerage-example":{type:"boolean",default:false},
    "wealth-example":{type:"boolean",default:false},
    "trust-example":{type:"boolean",default:false},
    "issuing-example":{type:"boolean",default:false},
    "issuing-corrections":{type:"boolean",default:false},
    "cards-example":{type:"boolean",default:false},
    "treasury-example":{type:"boolean",default:false},
    "sba-example":{type:"boolean",default:false},
    "servicing-example":{type:"boolean",default:false},
    "mortgage-example":{type:"boolean",default:false},
    "business-profit": {type:"boolean",default:false}, profitability:{type:"boolean",default:false},
    "business-demand": { type:"boolean",default:false },
    "entity-books": { type: "boolean", default: false },
    'business-authority': { type: 'boolean', default: false },
    'business-example': { type: 'boolean', default: false },
    'group-example': { type: 'boolean', default: false },
    regulation: { type: 'boolean', default: false },
    deposits: { type: 'boolean', default: false },
    offer: { type: 'string' },
    drop: { type: 'string' },
    fees: { type: 'string' },
    brokered: { type: 'string' },
    listing: { type: 'string' },
    bid: { type: 'string' },
    reciprocal: { type: 'boolean', default: false },
    funding: { type: 'boolean', default: false },
    join: { type: 'boolean', default: false },
    advance: { type: 'string' },
    waterfall: { type: 'string' },
    spare: { type: 'string' },
    securities: { type: 'boolean', default: false },
    'rate-risk': { type: 'boolean', default: false },
    hedges: { type: 'boolean', default: false },
    hedge: { type: 'string' },
    forward: { type: 'string' },
    invest: { type: 'string' },
    method: { type: 'string' },
    maturity: { type: 'string' },
    step: { type: 'string' },
    duration: { type: 'string' },
    held: { type: 'boolean', default: false },
    trades: { type: 'string' },
    runs: { type: 'boolean', default: false },
    rise: { type: 'string' },
    alarm: { type: 'string' },
    charter: { type: 'string', default: newGameConfig.defaultCharter },
    convert: { type: 'string' },
    help: { type: 'boolean', default: false },
  },
});

function fail(message: string): never {
  console.error(`sim:run: ${message}`);
  process.exit(1);
}

if (args.help) {
  console.log(USAGE);
  process.exit(0);
}

if(args["wealth-corrections"]){const {wealthCorrections}=await import("./wealth-corrections");console.log(JSON.stringify(wealthCorrections()));process.exit(0);}
if(args["equipment-example"]){const {leaseExample}=await import("./equipment");console.log(JSON.stringify(leaseExample()));process.exit(0);}
if(args["batch-a"]){const {batchA}=await import("./batch-a");console.log(JSON.stringify(batchA()));process.exit(0);}
if(args["agency-example"]){const {agencyExample}=await import("./agency");console.log(JSON.stringify(agencyExample()));process.exit(0);}
if(args["agency-corrections"]){const {agencyCorrections}=await import("./agency-corrections");console.log(JSON.stringify(agencyCorrections()));process.exit(0);}
if(args["brokerage-corrections"]){const {brokerageCorrections}=await import("./brokerage");console.log(JSON.stringify(brokerageCorrections()));process.exit(0);}
if(args["dealer-corrections"]){const {dealerCorrections}=await import("./dealer-corrections");console.log(JSON.stringify(dealerCorrections()));process.exit(0);}
if(args["correspondent-corrections"]){const {corrections,attainable}=await import("./correspondent-corrections");console.log(JSON.stringify({evidence:corrections(),study:attainable()}));process.exit(0);}
if(args["warehouse-corrections"]){const {corrections}=await import("./warehouse-corrections");console.log(JSON.stringify(corrections()));process.exit(0);}
if(args["loan-market-example"]||args["loan-market-history"]!==undefined){
  const {example,history}=await import("./loan-market"),years=Number(args["loan-market-history"]??0);
  if(!args["loan-market-example"]&&!(Number.isInteger(years)&&years>0&&years<=100))throw Error("--loan-market-history takes a whole number of years, 1 to 100");
  console.log(JSON.stringify(args["loan-market-example"]?example():history(years),null,1));process.exit(0);
}
if(args["industry-lines-example"]){const {example}=await import("./industry-lines");console.log(JSON.stringify(example(),null,1));process.exit(0);}
if(args["syndications-example"]){const {example}=await import("./syndications");console.log(JSON.stringify(example()));process.exit(0);}
if(args["capital-markets-example"]){const [{example},bank]=await Promise.all([import("./capital-markets"),import("./investment-bank")]);console.log(JSON.stringify([...example(),...bank.example()]));process.exit(0);}
if(args["insurer-example"]){const {example}=await import("./insurer"),{reinsured,written}=await import("./insurer-market"),{example:disaster}=await import("./insurer-disaster");console.log(JSON.stringify({...example(),policies:written(),cover:reinsured(),storms:disaster()}));process.exit(0);}
if(args["community-example"]){const {example}=await import("./community");console.log(JSON.stringify(example()));process.exit(0);}
if(args["title-example"]){const {example}=await import("./title-company-example");console.log(JSON.stringify(example()));process.exit(0);}
if(args["processing-example"]){const {example}=await import("./data-services");console.log(JSON.stringify(example()));process.exit(0);}
if(args["shocks-example"]){const {example}=await import("./shocks");console.log(JSON.stringify(example()));process.exit(0);}
if(args["customer-derivatives-corrections"]){const {corrections}=await import("./swap-corrections");console.log(JSON.stringify(corrections()));process.exit(0);}
if(args["customer-derivatives-example"]){const {example}=await import("./customer-derivatives");console.log(JSON.stringify(example()));process.exit(0);}
if(args["securitization-example"]){const {example}=await import("./securitization");console.log(JSON.stringify(example()));process.exit(0);}
if(args["baas-example"]){const {example}=await import("./baas");console.log(JSON.stringify(example()));process.exit(0);}
if(args["ndfi-example"]){const {example}=await import("./ndfi");console.log(JSON.stringify(example()));process.exit(0);}
if(args["abl-example"]){const {example}=await import("./abl");console.log(JSON.stringify(example()));process.exit(0);}
if(args["abl-corrections"]){const {corrections}=await import("./abl-corrections");console.log(JSON.stringify(corrections()));process.exit(0);}
if(args["warehouse-example"]){const {example}=await import("./warehouse");console.log(JSON.stringify(example()));process.exit(0);}
if(args["correspondent-example"]){const {example}=await import("./correspondent");console.log(JSON.stringify(example()));process.exit(0);}
if(args["dealer-example"]){const {dealerExample}=await import("./dealer");console.log(JSON.stringify(dealerExample()));process.exit(0);}
if(args["brokerage-example"]){const {brokerageExample}=await import("./brokerage");console.log(JSON.stringify(brokerageExample()));process.exit(0);}
if(args["wealth-example"]){const {wealthExample}=await import("./wealth");console.log(JSON.stringify(wealthExample()));process.exit(0);}
if(args["trust-example"]){const {trustExample}=await import("./trust");console.log(JSON.stringify(trustExample()));process.exit(0);}
if(args["issuing-example"]){const {issuingExample}=await import("./issuing");console.log(JSON.stringify(issuingExample()));process.exit(0);}
if(args["issuing-corrections"]){const {issuingCorrections}=await import("./issuing");console.log(JSON.stringify(issuingCorrections()));process.exit(0);}
if(args["cards-example"]){const {cardsExample}=await import("./cards");console.log(JSON.stringify(cardsExample()));process.exit(0);}
if(args["treasury-example"]){const {treasuryExample}=await import("./treasury");console.log(JSON.stringify(treasuryExample()));process.exit(0);}
if(args["sba-example"]){const {sbaExample}=await import("./sba");console.log(JSON.stringify(sbaExample()));process.exit(0);}
if(args["servicing-example"]){const {servicingExample}=await import("./servicing");console.log(JSON.stringify(servicingExample()));process.exit(0);}
if(args["mortgage-example"]){const {mortgageExample}=await import("./mortgage");console.log(JSON.stringify(mortgageExample()));process.exit(0);}
if(args["business-profit"]){const {profitExample}=await import("./business-profit"); console.log(JSON.stringify(profitExample()));process.exit(0);}
if (args["entity-books"]) {
  const { entityExample } = await import("./entity-books");
  for (const row of entityExample()) console.log(JSON.stringify(row));
  process.exit(0);
}
if (args['business-authority']) {
  const { businessAuthority } = await import('./business-authority');
  for (const row of businessAuthority()) console.log(JSON.stringify(row));
  process.exit(0);
}

if (args['business-example']) {
  const { businessExample } = await import('./business-example');
  for (const retain of [false, true]) console.log(JSON.stringify({ retain, closes: businessExample(retain) }));
  process.exit(0);
}

if (args['group-example']) {
  for (const row of groupExample()) console.log(JSON.stringify(row));
  process.exit(0);
}

function atLeast(name: string, text: string, min: number): number {
  const n = Number(text);
  if (!Number.isFinite(n) || n < min) fail(`--${name} must be a number of at least ${min}, got "${text}"`);
  return n;
}

const months = atLeast('months', args.months, 1);
if (!Number.isInteger(months)) fail('--months must be a whole number');
if (!(MANAGEMENT_STYLES as readonly string[]).includes(args.style)) fail(`--style must be one of ${MANAGEMENT_STYLES.join(', ')}`);
if (!(BUSINESS_MODELS as readonly string[]).includes(args.model)) fail(`--model must be one of ${BUSINESS_MODELS.join(', ')}`);
if (!(ECONOMIC_VOLATILITIES as readonly string[]).includes(args.volatility)) fail(`--volatility must be one of ${ECONOMIC_VOLATILITIES.join(', ')}`);
if (!(CHARTERS as readonly string[]).includes(args.charter)) fail(`--charter must be one of ${CHARTERS.join(', ')}`);
const ratingOrders=(args.rating??[]).map(v=>{
  const match=/^(\d+):(bank|parent):(request|withdraw)$/.exec(v);
  if(!match) throw Error('Expected --rating month:bank|parent:request|withdraw');
  return { after:Number(match[1]),entity:match[2]==='bank'?1 as const:2 as const,action:match[3]==='request'?'request' as const:'withdraw' as const };
});
const disclosures=(args.disclosure??[]).map(raw=>{
  const split=raw.indexOf('@'),after=Number(raw.slice(0,split));
  if(split<1||!Number.isInteger(after)||after<0||after>=months)fail('Expected --disclosure MONTH@JSON');
  return {after,disclosure:JSON.parse(raw.slice(split+1)) as DisclosureCommand};
});
const commonOrders=(args.common??[]).map(raw=>{
  const split=raw.indexOf('@'),after=Number(raw.slice(0,split));
  if(split<1||!Number.isInteger(after)||after<0||after>=months)fail('Expected --common MONTH@JSON');
  return {after,common:JSON.parse(raw.slice(split+1)) as CommonCommand};
});
const instrumentOrders=(args.instrument??[]).map(raw=>{
  const split=raw.indexOf('@'),after=Number(raw.slice(0,split));
  if(split<1||!Number.isInteger(after)||after<0||after>=months)fail('Expected --instrument MONTH@JSON');
  return {after,instrument:JSON.parse(raw.slice(split+1)) as InstrumentCommand};
});
const dividends = (args.dividend ?? []).map(raw => {
  const split = raw.indexOf('@');
  const after = Number(raw.slice(0,split));
  if (split < 1 || !Number.isInteger(after) || after < 0 || after >= months) fail('Expected --dividend MONTH@JSON within the game');
  return { after, dividend: JSON.parse(raw.slice(split+1)) as DividendCommand };
});
const fed = (['bhc', 'fhc'] as const).flatMap(kind => {
  const value = args[kind];
  if (value === undefined) return [];
  const after = atLeast(kind, value, 0);
  if (!Number.isInteger(after) || after >= months) fail('--' + kind + ' requires a whole month within the run');
  return [{ kind, after }];
});
const conversion = (() => {
  if (args.convert === undefined) return null;
  const found = /^([A-Za-z]+)@(\d+)$/.exec(args.convert.trim());
  if (!found || !(CHARTERS as readonly string[]).includes(found[1] ?? '')) return fail(`--convert takes charter@month, the charter one of ${CHARTERS.join(', ')}, got "${args.convert}"`);
  return { charter: found[1] as Charter, after: Number(found[2]) };
})();

/** The national starting point, the counties, the other banks and the county markets, as the game loads them. */
function startingData(): EngineAssets {
  const here = dirname(fileURLToPath(import.meta.url));
  const root = resolve(args.data ?? resolve(here, '../../../apps/web/public/data'));
  const bytes = (file: string): Buffer => {
    try {
      return readFileSync(resolve(root, file));
    } catch {
      return fail(`cannot read ${resolve(root, file)}. Build the data assets first, or point --data at them.`);
    }
  };
  const read = (file: string): unknown => JSON.parse(bytes(file).toString('utf8'));
  const current = currentDataSchema.parse(read('current.json'));
  const meta = regionalMetaSchema.parse(read(`${current.dataVersion}/markets/regional.json`));
  const seeds = bankSeedsMetaSchema.parse(read(`${current.dataVersion}/institutions/seeds.json`));
  const table = (file: string) => decodeColumns(bytes(`${current.dataVersion}/${file}`));
  const depositTam = depositTamMetaSchema.parse(read(`${current.dataVersion}/markets/deposit-tam.json`));
  const loanTam = loanFeeTamMetaSchema.parse(read(`${current.dataVersion}/markets/loan-fee-tam.json`));
  const loanFootprint = loanFootprintMetaSchema.parse(read(`${current.dataVersion}/institutions/loan-footprint.json`));
  return {
    dataVersion: current.dataVersion,
    markets: {
      geo: geoIndexSchema.parse(read(`${current.dataVersion}/geo/geo-index.json`)),
      states: geoStatesSchema.parse(read(`${current.dataVersion}/geo/states.json`)),
      branches: table('institutions/branches.bin'),
      depositModels: depositModelsFileSchema.parse(read(`${current.dataVersion}/institutions/deposit-models.json`)),
      creditUnions: creditUnionsFileSchema.parse(read(`${current.dataVersion}/institutions/credit-unions.json`)),
      depositTam: { meta: depositTam, table: table(`markets/${depositTam.file}`) },
      loanTam: { meta: loanTam, table: table(`markets/${loanTam.file}`) },
      loanFootprint: { meta: loanFootprint, table: table(`institutions/${loanFootprint.file}`) },
      ...incomeAssets(read, bytes, current.dataVersion),
    },
    industry: { banks: banksFileSchema.parse(read(`${current.dataVersion}/institutions/banks.json`)), seeds: { meta: seeds, table: decodeColumns(bytes(`${current.dataVersion}/institutions/${seeds.file}`)) } },
    macro: macroInitialStateSchema.parse(read(`${current.dataVersion}/macro/initial-state.json`)),
    regional: { meta, table: decodeColumns(bytes(`${current.dataVersion}/markets/${meta.file}`)) },
  };
}

const assets = startingData();
if(args["merchant-example"]){
  const {serviceExample}=await import("./service");
  const {example}=await import("./merchant");
  const data=serviceExample(assets);
  console.log(JSON.stringify({counties:data.counties,control:data.totals.find(t=>t.pool==="merchant"),...example()}));
  process.exit(0);
}
if(args["business-demand"]){
  const {serviceExample}=await import("./service");
  console.log(JSON.stringify(serviceExample(assets)));
  process.exit(0);
}
const engine = createEngine(
  bankConfig,
  { checkInvariants: !args['no-check'], assets },
);

function open(): GameState {
  if (args.load) {
    let bytes: Uint8Array;
    try {
      bytes = readFileSync(args.load);
    } catch {
      fail(`cannot read ${args.load}`);
    }
    const header = readSaveHeader(bytes);
    const loaded = engine.load(bytes);
    console.log(`Loaded ${header.bankName}, seed ${header.seed}, at ${engine.calendar.monthLabel(loaded.meta.monthIndex)}.`);
    return loaded;
  }
  const capital = atLeast('capital', args.capital, 1);
  // The home county: the one named by its five-digit code, or the county of the state whose deposits are nearest to --county-deposits.
  const geo = assets.markets?.geo;
  const states = assets.markets?.states?.states;
  const tam = assets.markets?.depositTam.table.columns.tamDeposits;
  let homeCounty = -1;
  if (geo && states && tam) {
    if (args.county) {
      homeCounty = geo.counties.findIndex((county) => county.fips === args.county);
      if (homeCounty < 0) fail(`--county ${args.county} is not a county of the data`);
    } else {
      const wanted = atLeast('county-deposits', args['county-deposits'], 1);
      geo.counties.forEach((county, c) => {
        if (states[county.state]?.abbr !== args.state) return;
        if (homeCounty < 0 || Math.abs((tam[c] as number) - wanted) < Math.abs((tam[homeCounty] as number) - wanted)) homeCounty = c;
      });
    }
  }
  const home = homeCounty >= 0 && geo && tam ? { homeCounty, countyName: geo.counties[homeCounty]?.name ?? '', countyDeposits: tam[homeCounty] as number } : null;
  if (home) console.log(`Home county: ${home.countyName}, ${args.state}, with $${(home.countyDeposits / 1e9).toFixed(2)} billion of deposits.`);
  const commonStock = money.fromDollars(Math.round(capital / 10));
  console.log(`${args.name}: seed ${args.seed}, ${args.state}, ${args.style} style, ${args.volatility} economy, $${(capital / 1e6).toFixed(1)}M of capital.`);
  return engine.newGame({
    seed: args.seed,
    bankName: args.name,
    homeState: args.state,
    countyDeposits: home ? home.countyDeposits : atLeast('county-deposits', args['county-deposits'], 1),
    ...(home ? { homeCounty: home.homeCounty, countyName: home.countyName } : {}),
    commonStock,
    surplus: money.cents(money.fromDollars(capital) - commonStock),
    preOpeningCosts: money.fromDollars(atLeast('pre-opening', args['pre-opening'], 0)),
    style: args.style as ManagementStyle,
    businessModel: args.model as BusinessModel,
    volatility: args.volatility as EconomicVolatility,
    charter: args.charter as Charter,
    ...(args['first-branch'] !== undefined ? { firstBranch: args['first-branch'] as Tenure } : {}),
  });
}

const state = open();
const ratingRuns=args.ratings && engine.industry ? createIndustryRuns(engine.industry,{runs:bankConfig.runs,borrowing:bankConfig.borrowing,capital:bankConfig.capital,loans:bankConfig.loanProducts}):null;
// Staffing: a posture for every function or for those named (function:posture), a hiring freeze, and lenders held by kind of loan (family:count).
if (args.posture !== undefined || args.freeze || args.lenders !== undefined) {
  const postures: Record<string, string> = {};
  for (const entry of (args.posture ?? '').split(',').map((part) => part.trim()).filter(Boolean)) {
    const [first, second] = entry.split(':');
    if (second === undefined) for (const id of STAFF_FUNCTIONS) postures[id] = first as string;
    else postures[first as string] = second;
  }
  const lenders: Record<string, number> = {};
  for (const entry of (args.lenders ?? '').split(',').map((part) => part.trim()).filter(Boolean)) {
    const [family, count] = entry.split(':');
    lenders[family as string] = Number(count);
  }
  // Staffing named here is set by hand: the bank's style would leave it to a department head (Phase 7 stage 9).
  const result = engine.submitDecisions(state, { modes: { staffing: 'manual' }, staffing: { ...(Object.keys(postures).length > 0 ? { postures } : {}), ...(args.freeze ? { hiringFreeze: true } : {}), ...(Object.keys(lenders).length > 0 ? { lenders } : {}) } } as never);
  if (!result.ok) fail(`staffing refused: ${result.issues.map((issue) => `${issue.control} ${issue.code}`).join(', ')}`);
}
// The back office: the functions named are run in-house, the rest bought.
if (args['back-office'] !== undefined) {
  const named = args['back-office'].split(',').map((id) => id.trim()).filter((id) => id !== '');
  for (const id of named) if (!(BACK_OFFICE_FUNCTIONS as readonly string[]).includes(id)) fail(`--back-office names "${id}"; the functions are ${BACK_OFFICE_FUNCTIONS.join(', ')}`);
  const result = engine.submitDecisions(state, { modes: { technology: 'manual' }, backOffice: Object.fromEntries(named.map((id) => [id, 'inHouse'])) });
  if (!result.ok) fail(`the back office was refused: ${result.issues.map((issue) => `${issue.control} ${issue.code}`).join(', ')}`);
}
// Technology: platforms on another tier, and upgrades ordered, from the first month.
if (args.tiers !== undefined || args.upgrades !== undefined) {
  const tiers: Record<string, string> = {};
  for (const entry of (args.tiers ?? '').split(',').map((part) => part.trim()).filter((part) => part !== '')) {
    const [platform = '', tier = ''] = entry.split(':');
    if (!(PLATFORMS as readonly string[]).includes(platform) || !(PLATFORM_TIERS as readonly string[]).includes(tier)) fail(`--tiers takes platform:tier, the platforms ${PLATFORMS.join(', ')} and the tiers ${PLATFORM_TIERS.join(', ')}`);
    tiers[platform] = tier;
  }
  const upgrades = (args.upgrades ?? '').split(',').map((id) => id.trim()).filter((id) => id !== '');
  // Set by hand, as the back office named is: a department head would keep the tiers in force and order by size.
  const result = engine.submitDecisions(state, { modes: { technology: 'manual' }, platformTiers: tiers, upgrades: Object.fromEntries(upgrades.map((id) => [id, true])) } as never);
  if (!result.ok) fail(`the technology was refused: ${result.issues.map((issue) => `${issue.control} ${issue.code}`).join(', ')}`);
}
if (args.program !== undefined || args.dispose !== undefined) {
  // The program and the way of disposing, for every loan type each is for.
  const { programs, dispositions } = workoutsConfig;
  const k = programs.findIndex((program) => program.id === args.program);
  const d = dispositions.findIndex((way) => way.id === args.dispose);
  if (args.program !== undefined && k < 0) fail(`--program must be one of ${programs.map((program) => program.id).join(', ')}`);
  if (args.dispose !== undefined && d < 0) fail(`--dispose must be one of ${dispositions.map((way) => way.id).join(', ')}`);
  const chosen = (applies: readonly (readonly boolean[])[], at: number, id: string | undefined) => Object.fromEntries(engine.catalog.loans.flatMap((product, p) => (id !== undefined && applies[at]?.[p] ? [[product.id, id]] : [])));
  // A program or a way of selling named here is set by hand: the bank's style would leave both to a department head.
  const result = engine.submitDecisions(state, { modes: { creditAdministration: 'manual' }, workouts: { program: chosen(engine.catalog.programApplies, k, args.program), disposition: chosen(engine.catalog.dispositionApplies, d, args.dispose) } });
  if (!result.ok) fail(`the workouts were refused (${result.issues.map((issue) => `${issue.control}: ${issue.code}`).join(', ')})`);
}
// Loans made for sale, approvals and the search for partners, as the options ask.
const refused = (what: string, result: { readonly issues: readonly { readonly control: string; readonly code: string }[] }) => fail(`${what} refused (${result.issues.map((issue) => `${issue.control}: ${issue.code}`).join(', ')})`);
// Products are added and dropped before the patch, which may set a rate on one of them.
if (args.offer !== undefined || args.drop !== undefined) {
  const ids = (list: string | undefined) => (list ?? '').split(',').map((id) => id.trim()).filter((id) => id !== '');
  const result = engine.submitDecisions(state, { depositOffered: Object.fromEntries([...ids(args.offer).map((id) => [id, true] as const), ...ids(args.drop).map((id) => [id, false] as const)]) });
  if (!result.ok) refused('the deposit products were', result);
}
if (args.patch !== undefined) {
  let patch: unknown;
  try {
    patch = JSON.parse(args.patch);
  } catch {
    fail('--patch is not JSON');
  }
  const result = engine.submitDecisions(state, patch as Parameters<typeof engine.submitDecisions>[1]);
  if (!result.ok) refused('the patch was', result);
}
// Fees and features named here are set by hand: a policy would cut them under its floor on satisfaction, a department head keep the house's preset (Phase 7 stage 9).
if (args.fees !== undefined) {
  // A preset for every family, or controls by family as JSON.
  const asked = args.fees.trim();
  const patch = { modes: { fees: 'manual' as const }, ...(asked.startsWith('{') ? { feeSchedules: JSON.parse(asked) as Record<string, Record<string, number | string>> } : { feeLevels: Object.fromEntries(bankConfig.fees.families.map((family) => [family.id, asked])) }) };
  const result = engine.submitDecisions(state, patch as Parameters<typeof engine.submitDecisions>[1]);
  if (!result.ok) refused('the fees were', result);
}
// Marketing named here is set by hand: a policy would hold its budget to the ceiling on payback, a department head run the house's (Phase 7 stage 9).
{
  const change: { mode?: 'simple' | 'advanced'; budget?: number; emphasis?: string; focus?: number[]; lines?: unknown[] } = {};
  if (args.budget !== undefined) change.budget = atLeast('budget', args.budget, 0);
  if (args.emphasis !== undefined) change.emphasis = args.emphasis.trim();
  if (args.focus !== undefined) {
    const counties = engine.markets?.assets.geo.counties ?? [];
    change.focus = args.focus.split(',').filter((entry) => entry.trim() !== '').map((fips) => {
      const county = counties.findIndex((entry) => entry.fips === fips.trim());
      return county < 0 ? fail(`--focus names the county ${fips}, which is not a county of the data`) : county;
    });
  }
  if (args['marketing-lines'] !== undefined) {
    try {
      change.lines = JSON.parse(args['marketing-lines']) as unknown[];
    } catch {
      fail('--marketing-lines is not JSON');
    }
    change.mode = 'advanced';
  }
  if (Object.keys(change).length > 0) {
    const result = engine.submitDecisions(state, { modes: { marketing: 'manual' }, marketing: change } as Parameters<typeof engine.submitDecisions>[1]);
    if (!result.ok) refused('the marketing was', result);
  }
}
if (args.features !== undefined) {
  const result = engine.submitDecisions(state, { modes: { fees: 'manual' }, features: Object.fromEntries(args.features.split(',').filter((id) => id !== '').map((id) => [id.trim(), true])) });
  if (!result.ok) refused('the features were', result);
}
{
  const certificates: Record<string, { termMonths?: number; renew: boolean }> = {};
  const orders: { product: string; amount: number }[] = [];
  for (const [option, product] of [['brokered', 'brokered_cd'], ['listing', 'listing_service_cd']] as const) {
    const asked = args[option];
    if (asked === undefined) continue;
    const [dollars, term] = asked.split(':');
    certificates[product] = { renew: true, ...(term !== undefined ? { termMonths: atLeast(option, term, 1) } : {}) };
    orders.push({ product, amount: Math.round(atLeast(option, dollars ?? '', 1) * 100) });
  }
  const bid = args.bid !== undefined ? Number(args.bid) : null;
  if (bid !== null && !Number.isFinite(bid)) fail('--bid is a rate over the federal funds rate, such as -0.005');
  if (orders.length > 0 || bid !== null || args.reciprocal) {
    const result = engine.submitDecisions(state, { wholesale: { ...(orders.length > 0 ? { certificates } : {}), ...(bid !== null ? { publicFunds: { bid: true, spread: bid } } : {}), ...(args.reciprocal ? { reciprocal: true } : {}) }, ...(orders.length > 0 ? { depositOrders: orders } : {}) });
    if (!result.ok) refused('what was to be raised in Treasury was', result);
  }
}
// An advance is asked for in the month named (dollars:months@month, counted from the first month played): a new bank has nothing to pledge in its first.
const advance = (() => {
  if (args.advance === undefined) return null;
  const [rest = '', at] = args.advance.split('@');
  const [dollars, term] = rest.split(':');
  return { after: at !== undefined ? atLeast('advance', at, 0) : 0, order: { amount: Math.round(atLeast('advance', dollars ?? '', 1) * 100), termMonths: term !== undefined ? atLeast('advance', term, 1) : bankConfig.liquidity.waterfall.advanceMonths } };
})();
// Wholesale funding: membership of the Home Loan Bank, an advance, the waterfall and what spare cash does.
if (args.join || args.advance !== undefined || args.waterfall !== undefined || args.spare !== undefined) {
  const used = (args.waterfall ?? '').split(',').map((id) => id.trim()).filter((id) => id !== '') as FundingStep[];
  for (const step of used) if (!FUNDING_STEPS.includes(step)) fail(`--waterfall names "${step}"; the steps are ${FUNDING_STEPS.join(', ')}`);
  if (args.spare !== undefined && !(SPARE_CASH_USES as readonly string[]).includes(args.spare)) fail(`--spare must be one of ${SPARE_CASH_USES.join(', ')}`);
  const result = engine.submitDecisions(state, {
    ...(args.join || args.advance !== undefined ? { homeLoanBank: true } : {}),
    // The steps named, in their order, are those the bank turns to; the rest follow, unused.
    ...(args.waterfall !== undefined ? { waterfall: [...used.map((step) => ({ step, use: true })), ...FUNDING_STEPS.filter((step) => !used.includes(step)).map((step) => ({ step, use: false }))] } : {}),
    ...(args.spare !== undefined ? { spareCash: args.spare as SpareCashUse } : {}),
  });
  if (!result.ok) refused('the funding was', result);
}
// The rule that invests spare cash: what it buys and how. It is the bank's policy in the Balanced style, and is made so where a style would not use it.
if (args.invest !== undefined || args.method !== undefined || args.maturity !== undefined || args.step !== undefined || args.duration !== undefined || args.held) {
  if (args.method !== undefined && !(INVEST_METHODS as readonly string[]).includes(args.method)) fail(`--method must be one of ${INVEST_METHODS.join(', ')}`);
  const bought = (args.invest ?? '').split(',').map((entry) => entry.trim()).filter((entry) => entry !== '').map((entry) => entry.split(':'));
  const mix = Object.fromEntries(bought.map(([id, share]) => [id ?? '', share === undefined ? 1 / bought.length : atLeast('invest', share, 0)]));
  const result = engine.submitDecisions(state, {
    modes: { securities: 'policy' },
    securitiesPolicy: {
      ...(bought.length > 0 ? { mix } : {}),
      ...(args.method !== undefined ? { method: args.method as (typeof INVEST_METHODS)[number] } : {}),
      ...(args.maturity !== undefined ? { maturityMonths: atLeast('maturity', args.maturity, 1) } : {}),
      ...(args.step !== undefined ? { ladderStepMonths: atLeast('step', args.step, 1) } : {}),
      ...(args.duration !== undefined ? { durationYears: atLeast('duration', args.duration, 0) } : {}),
      ...(args.held ? { heldToMaturityShare: 1 } : {}),
    },
  });
  if (!result.ok) refused('the investing rule was', result);
}
// Securities trades, each placed in its month.
const trades: { readonly after: number; readonly order: SecurityOrder }[] = (() => {
  if (args.trades === undefined) return [];
  let list: unknown;
  try {
    list = JSON.parse(args.trades);
  } catch {
    fail('--trades is not JSON');
  }
  if (!Array.isArray(list)) fail('--trades is a JSON list of orders');
  return (list as Record<string, unknown>[]).map((entry) => {
    const { at, class: id, ...order } = entry;
    const classIndex = id === undefined ? undefined : engine.catalog.securities.findIndex((c) => c.id === id);
    if (classIndex !== undefined && classIndex < 0) fail(`--trades names the class "${String(id)}"; the classes are ${engine.catalog.securities.map((c) => c.id).join(', ')}`);
    return { after: typeof at === 'number' ? at : 0, order: { ...order, ...(classIndex !== undefined ? { classIndex } : {}) } as unknown as SecurityOrder };
  });
})();
// Hedges, each ordered in its month.
const hedging: { readonly after: number; readonly order: HedgeOrder }[] = (args.hedge ?? '')
  .split(',')
  .filter((entry) => entry.trim() !== '')
  .map((entry) => {
    const [rest = '', at] = entry.trim().split('@');
    const after = at !== undefined ? atLeast('hedge', at, 0) : 0;
    const [what = '', amount, term, struck] = rest.split(':');
    if (what === 'close') return { after, order: { kind: 'close' as const, hedge: atLeast('hedge', amount ?? '', 1) } };
    if (!(HEDGE_INSTRUMENTS as readonly string[]).includes(what)) return fail(`--hedge names "${what}"; the hedges are ${HEDGE_INSTRUMENTS.join(', ')}, and close`);
    return { after, order: { kind: 'open' as const, instrument: what as HedgeInstrument, notional: Math.round(atLeast('hedge', amount ?? '', 1) * 100), termMonths: atLeast('hedge', term ?? '', 1), ...(struck !== undefined ? { strike: atLeast('hedge', struck, 0) } : {}) } };
  });
if (args.forward !== undefined) {
  const result = engine.submitDecisions(state, { mortgageForwardShare: atLeast('forward', args.forward, 0) });
  if (!result.ok) refused('the forward sales were', result);
}
if (args.sell !== undefined) {
  const share = atLeast('sell', args.sell, 0);
  if (share > 1) fail('--sell is a share, from 0 to 1');
  // The share is set by hand: the bank's style would sell by a rule.
  const result = engine.submitDecisions(state, { modes: { mortgageSales: 'manual' }, loanSales: { mortgageShare: Object.fromEntries(engine.catalog.loans.flatMap((product, p) => (engine.catalog.loanSale[p] ? [[product.id, share]] : []))) } });
  if (!result.ok) refused('the sales were', result);
}
if (args.apply !== undefined) {
  const result = engine.submitDecisions(state, { approvals: args.apply.split(',').map((id) => id.trim()).filter((id) => id !== '') });
  if (!result.ok) refused('the applications were', result);
}
if (args.partners !== undefined) {
  const result = engine.submitDecisions(state, { partners: { development: args.partners } });
  if (!result.ok) refused('the search for partners was', result);
}
if (args.buy !== undefined && !programsConfig.participations.diligence.some((level) => level.id === args.buy)) fail(`--buy must be one of ${programsConfig.participations.diligence.map((level) => level.id).join(', ')}`);
/** What the options above came to over the run, dollars. */
const digest = new Map<string, number>();
/** With --funding: what borrowing cost and earned over the run, and the months in which each source was owed, dollars. */
const funded = { fedFunds: 0, advances: 0, repurchase: 0, discountWindow: 0, lent: 0, dividends: 0, monthsFedFunds: 0, monthsAdvances: 0, monthsRepurchase: 0, monthsWindow: 0, certificates: 0 };
/** With --securities: what the portfolio's pools repaid, the interest exempt from federal tax, the gains realized and what moved into and out of held to maturity, over the run, dollars. */
const held = { scheduled: 0, prepaid: 0, exempt: 0, realized: 0, transferred: 0, reclassified: 0 };
/** With --hedges: what the hedges settled, cost in premiums and brought when closed, the interest on the cash posted for them, and what forward sales of mortgages delivered and came to, over the run and over the year so far, dollars. */
const hedged = { game: { interest: 0, premiums: 0, released: 0, collateral: 0, closed: 0, delivered: 0, forwardGain: 0 }, year: { interest: 0, premiums: 0, released: 0, collateral: 0, closed: 0, delivered: 0, forwardGain: 0 } };
const dealt = { made: 0, sold: 0, gain: 0, partnerLent: 0, partnerFees: 0, guaranteeFees: 0, bought: 0, declined: 0, diligence: 0, servicing: 0 };
const millions = (cents: number) => (cents / 1e8).toFixed(1).padStart(10);
const percent = (ratio: number) => `${(ratio * 100).toFixed(1)}%`.padStart(10);
const headings = ['Assets', 'Loans', 'Deposits', 'Equity', 'NI (12m)', 'Leverage', 'Fed funds', '10-year', 'Unemploy.'].map((h) => h.padStart(10)).join('');
const series = (name: string): string => {
  const at = engine.catalog.macro.layout.index[name];
  return state.macro && at !== undefined ? `${((state.macro.values[at] as number) * 100).toFixed(2)}%`.padStart(10) : ''.padStart(10);
};
console.log(`\n${'Month'.padEnd(16)}${headings}   $ millions`);

// Offices to open, by the month (counted from the first month played) in which each is decided.
const openings: { readonly after: number; readonly order: OfficeOrder }[] = (args.open ?? '')
  .split(',')
  .filter((entry) => entry.trim() !== '')
  .map((entry) => {
    const found = /^(branch|lpo|inStore|limited|atm):(home|\d{5})@(\d+)(?::(lease|buy|build))?$/.exec(entry.trim());
    if (!found) return fail(`--open takes kind:county@month[:tenure] entries such as branch:06069@12:buy, got "${entry}"`);
    const counties = engine.markets?.assets.geo.counties ?? [];
    const county = found[2] === 'home' ? (state.setup.homeCounty ?? -1) : counties.findIndex((entry) => entry.fips === found[2]);
    if (county < 0) return fail(`--open names the county ${found[2]}, which is not a county of the data (or the game has no home county)`);
    return { after: Number(found[3]), order: { county, kind: found[1] as OfficeOrder['kind'], ...(found[4] ? { tenure: found[4] as Tenure } : {}) } };
  });
// What to do with offices, by id, by the month in which it is decided.
const officeActions: { readonly after: number; readonly order: OfficeActionOrder }[] = (args.office ?? '')
  .split(',')
  .filter((entry) => entry.trim() !== '')
  .map((entry) => {
    const found = /^(close|sell|relocate|remodel|convert):(\d+)@(\d+)(?::(lease|buy|build))?$/.exec(entry.trim());
    if (!found) return fail(`--office takes action:id@month[:tenure] entries such as close:1@36, got "${entry}"`);
    return { after: Number(found[3]), order: { office: Number(found[2]), action: found[1] as OfficeActionOrder['action'], ...(found[4] ? { tenure: found[4] as Tenure } : {}) } };
  });
// Head office space ordered, by month.
const headOfficeOrders: { readonly after: number; readonly order: HeadOfficeOrder }[] = (args.hq ?? '')
  .split(',')
  .filter((entry) => entry.trim() !== '')
  .map((entry) => {
    const found = /^(lease|buy|build):(\d+)@(\d+)$/.exec(entry.trim());
    if (!found) return fail(`--hq takes tenure:seats@month entries such as buy:30@24, got "${entry}"`);
    return { after: Number(found[3]), order: { tenure: found[1] as Tenure, seats: Number(found[2]) } };
  });
if (args['head-office'] !== undefined) {
  // Set by hand: a department head grows the head office by lease (Phase 7 stage 9).
  const result = engine.submitDecisions(state, { modes: { branchNetwork: 'manual' }, headOffice: args['head-office'] as HeadOfficeGrowth });
  if (!result.ok) fail(`--head-office takes lease or hold, got "${args['head-office']}"`);
}

/**
 * With --credit: month ends summed over a span, dollars. Each share printed is a sum over a sum,
 * so a month counts by the loans the bank then had.
 */
interface CreditTally {
  months: number;
  loans: number;
  late30: number;
  noncurrent: number;
  foreclosure: number;
  modified: number;
  property: number;
  nonperforming: number;
  chargedOff: number;
}
const noTally = (): CreditTally => ({ months: 0, loans: 0, late30: 0, noncurrent: 0, foreclosure: 0, modified: 0, property: 0, nonperforming: 0, chargedOff: 0 });
const tallies = { year: noTally(), game: noTally(), seasoned: noTally() };
/** Months before a bank's loans are old enough to set beside a bank that has been lending for years. */
const SEASONED_AFTER = 36;
const tally = (into: CreditTally): void => {
  const quality = engine.creditQuality(state);
  const worked = engine.workouts(state).totals;
  into.months += 1;
  into.loans += quality.loans;
  into.late30 += quality.days30 + quality.days60;
  into.noncurrent += quality.days90 + quality.nonaccrual;
  into.foreclosure += worked.inForeclosure;
  into.modified += worked.modified;
  into.property += worked.carrying;
  into.nonperforming += worked.nonperformingAssets;
  into.chargedOff += quality.netChargeOffs;
};
const creditLine = (t: CreditTally): string => {
  const of = (amount: number, over: number) => over > 0 ? `${((amount / over) * 100).toFixed(2)}%` : 'n/a';
  return `30 to 89 days late ${of(t.late30, t.loans)}, 90 days or not accruing ${of(t.noncurrent, t.loans)}, in foreclosure ${of(t.foreclosure, t.loans)}, on modified terms ${of(t.modified, t.loans)}, property held ${of(t.property, t.loans + t.property)}, nonperforming assets ${of(t.nonperforming, t.loans + t.property)}, net charged off ${of(t.chargedOff * MONTHS_PER_YEAR, t.loans)} a year`;
};

// A year of rising rates forced on the game, and the month depositors everywhere take fright in.
const rise = (() => {
  if (args.rise === undefined) return null;
  const [at = '', points = ''] = args.rise.split(':');
  return { after: atLeast('rise', at, 0), points: atLeast('rise', points, 0) };
})();
/** How long the economy is made to follow the path, months: the year of the rise and a year at its end. */
const RISE_MONTHS = 24;
const alarmAfter = args.alarm !== undefined ? atLeast('alarm', args.alarm, 0) : -1;
let driven: MacroPath | null = null;
let drivenLeft = 0;
/** With --runs: over the game, the months the bank was run on and what the runs took, dollars; and runs begun at other banks. */
const ranOn = { months: 0, fled: 0, begunElsewhere: 0, worstElsewhere: 0 };
/** Net income of the quarter that ends in the month of game.json's profit check, dollars, and how many of its months were played. */
const profitQuarter = { income: 0, months: 0 };

const started = performance.now();
let aside = 0;
let worstQuarter = 0;
const checkpoints = { quarter36: 0, release45: 0, year5Income: 0, year5Assets: 0, year7Provision: 0, provision: 0, pretax: 0, income: 0 };
let ran = 0;
let alerts = 0;
/** Over the game, dollars: certificates broken early, the penalties kept, and money moved between the bank's own kinds of account. */
const moved = { broken: 0, penalties: 0, shifted: 0 };
/** Fees on deposits over the game and over the year so far, dollars: service charges, interchange, and what the cards and the reciprocal network cost. */
const fees = { game: { charges: 0, interchange: 0, cardCosts: 0, network: 0 }, year: { charges: 0, interchange: 0, cardCosts: 0, network: 0 } };
const alertsByKind = new Map<string, number>();
while (ran < months && state.status === 'active') {
  for (const {after,entity,action} of ratingOrders) if(after===ran) {
    const result=engine.submitDecisions(state,{rating:{entity,action,authorized:true}});
    if(!result.ok) console.log('Rating refused',ran,result.issues);
  }
  for(const {disclosure,after} of disclosures)if(after===ran){
    const preview=engine.previewDisclosure(state,disclosure);
    console.log('Disclosure preview',JSON.stringify({disclosure,result:preview.result,baseline:preview.baseline?.trading?.[0],changed:preview.forecast?.trading?.[0]}));
    if(!engine.submitDecisions(state,{disclosure}).ok)fail('Disclosure refused');
  }
  for(const {common,after} of commonOrders)if(after===ran){
    if(common.action!=='cancel'&&String(common.price)==='quote'){
      common.price=engine.common(state,common.shares).prices.find(p=>p.action===common.action)?.quote?.price??0;
    }
    const preview=engine.previewCommon(state,common);
    console.log('Common preview',JSON.stringify({common,result:preview.result,comparison:preview.comparison,
      baseline:preview.baseline?.common?.at(-1),changed:preview.forecast?.common?.at(-1)}));
    if(!engine.submitDecisions(state,{common}).ok)fail('Common instruction refused');
  }
  for(const order of instrumentOrders)if(order.after===ran){
    const result=engine.submitDecisions(state,{instrument:order.instrument});
    if(!result.ok) fail('Instrument refused '+JSON.stringify(result.issues));
  }
  for (const order of dividends) if (order.after === ran) {
    const result = engine.submitDecisions(state,{ dividend:order.dividend });
    if (!result.ok) console.log('Dividend refused',ran,result.issues);
  }
  const requests = fed.filter(f => f.after === ran);
  if (requests.length || conversion?.after === ran) {
    const result = engine.submitDecisions(state, { filings: { ...(conversion?.after === ran ? { charter: conversion.charter } : {}),
      ...Object.fromEntries(requests.map(f => [f.kind, true])) } });
    if (!result.ok) console.log(`Month ${ran}: the filing was refused (${result.issues.map((issue) => `${issue.control}: ${issue.code}`).join(', ')}).`);
  }
  const due = openings.filter((opening) => opening.after === ran).map((opening) => opening.order);
  if (due.length > 0) {
    const result = engine.submitDecisions(state, { offices: due });
    if (!result.ok) console.log(`Month ${ran}: the offices were refused (${result.issues.map((issue) => `${issue.control}: ${issue.code}`).join(', ')}).`);
  }
  const acted = officeActions.filter((entry) => entry.after === ran).map((entry) => entry.order);
  if (acted.length > 0) {
    const result = engine.submitDecisions(state, { officeActions: acted });
    if (!result.ok) console.log(`Month ${ran}: what was asked of the offices was refused (${result.issues.map((issue) => `${issue.control}: ${issue.code}`).join(', ')}).`);
  }
  const space = headOfficeOrders.filter((entry) => entry.after === ran).map((entry) => entry.order);
  if (space.length > 0) {
    const result = engine.submitDecisions(state, { headOfficeOrders: space });
    if (!result.ok) console.log(`Month ${ran}: the head office's space was refused (${result.issues.map((issue) => `${issue.control}: ${issue.code}`).join(', ')}).`);
  }
  // With --partners every offer is accepted; with --buy every part of a loan offered is bought, as far as the bank's limit on one borrower allows.
  if (args.partners !== undefined || args.buy !== undefined || args.apply !== undefined) {
    const offers = args.partners !== undefined ? engine.programs(state) : null;
    const parts = args.buy !== undefined ? engine.participations(state) : null;
    // A product an approval has opened is added once the approval is given.
    const opened = args.apply !== undefined ? engine.programs(state).approvals.flatMap((approval) => approval.products.filter((product) => product.standing === 'available').map((product) => product.id)) : [];
    const result = engine.submitDecisions(state, {
      ...(offers && offers.offers.length > 0 ? { partnerActions: offers.offers.slice(0, offers.room).map((offer) => ({ kind: 'accept' as const, offer: offer.id })) } : {}),
      ...(parts && parts.offers.length > 0 ? { participationOrders: parts.offers.filter((offer) => offer.most >= 1).map((offer) => ({ offer: offer.id, amount: Math.round(offer.most * 100), diligence: args.buy as string })) } : {}),
      ...(opened.length > 0 ? { loanOffered: Object.fromEntries(opened.map((id) => [id, true])) } : {}),
    });
    if (!result.ok) console.log(`Month ${ran}: refused (${result.issues.map((issue) => `${issue.control}: ${issue.code}`).join(', ')}).`);
  }
  {
    const placed = trades.filter((trade) => trade.after === ran).map((trade) => trade.order);
    if (placed.length > 0) {
      const result = engine.submitDecisions(state, { orders: placed });
      if (!result.ok) console.log(`Month ${ran}: the trades were refused (${result.issues.map((issue) => `${issue.control}: ${issue.code}`).join(', ')}).`);
    }
  }
  {
    const placed = hedging.filter((entry) => entry.after === ran).map((entry) => entry.order);
    if (placed.length > 0) {
      const result = engine.submitDecisions(state, { hedgeOrders: placed });
      if (!result.ok) console.log(`Month ${ran}: the hedges were refused (${result.issues.map((issue) => `${issue.control}: ${issue.code}`).join(', ')}).`);
    }
  }
  if (advance && advance.after === ran) {
    const result = engine.submitDecisions(state, { advanceOrders: [advance.order] });
    if (!result.ok) console.log(`Month ${ran}: the advance was refused (${result.issues.map((issue) => `${issue.control}: ${issue.code}`).join(', ')}).`);
  }
  if (rise && rise.after === ran && state.macro) {
    driven = scenarioPath(engine.catalog.macro, state.macro, { month: state.meta.monthIndex, monthOfYear: engine.calendar.monthOfYear(state.meta.monthIndex) }, RISE_MONTHS, { rates: { move: { kind: 'ramp', shift: rise.points, months: 12 }, twist: bankConfig.rateRisk.twist } });
    drivenLeft = RISE_MONTHS;
    console.log(`${engine.calendar.monthLabel(state.meta.monthIndex).padEnd(16)}from here rates rise ${(rise.points * 100).toFixed(1)} points over a year and stay there a year (the economy is made to follow that path)`);
  }
  if (alarmAfter === ran) {
    state.runs.panic = 1;
    console.log(`${engine.calendar.monthLabel(state.meta.monthIndex).padEnd(16)}depositors everywhere take fright (the alarm is set to its full height)`);
  }
  const reserved = state.bank.tax.valuationAllowanceInPlace;
  const turnStart = performance.now();
  if(ratingRuns && state.industry?.agency){
    const banks=state.industry;
    const f=state.industry.agency;
    for(let b=0;b<f.grade.length;b++){
      const traits=ratingRuns.traits(banks,b);
      if(traits.assets>=1e11 && traits.uninsuredShare>=0.9 && (ran%3===0||Number(banks.runScore[b])>=1.2||f.shock[b])){
        console.log('Uninsured exposure',JSON.stringify({ran,b,grade:f.grade[b],target:f.target[b],age:f.age[b],shock:f.shock[b],priorScore:banks.runScore[b],...traits}));
      }
    }
  }
  const turn = driven && drivenLeft > 0 ? (engine.playAlong(state, driven, 1, { runs: true })[0] as ReturnType<typeof engine.advanceMonth>) : engine.advanceMonth(state);
  if (turn.quarterEnd) worstQuarter = Math.max(worstQuarter, performance.now() - turnStart);
  if (drivenLeft > 0) drivenLeft -= 1;
  {
    const summary = state.summaries[state.summaries.length - 1];
    const last = gameConfig.profit.byMonth - 1;
    if (summary && summary.month <= last && summary.month > last - 3) {
      profitQuarter.income += summary.netIncome / 100;
      profitQuarter.months += 1;
    }
  }
  {
    const own = state.runs.player;
    if (own.fled > 0) {
      ranOn.months += 1;
      ranOn.fled += own.fled / 100;
    }
    ranOn.begunElsewhere += state.runs.begun;
    ranOn.worstElsewhere = Math.max(ranOn.worstElsewhere, state.runs.running);
    for (const alert of turn.alerts) {
      const label = engine.calendar.monthLabel(monthIndex(turn.month)).padEnd(16);
      if (alert.kind === 'depositRun') console.log(`${label}RUN: $${((alert.amount ?? 0) / 1e8).toFixed(2)}M of deposits left (${((alert.ratio ?? 0) * 100).toFixed(0)}% of what is uninsured); month ${own.months} of the run`);
      if (alert.kind === 'depositRunEnded') console.log(`${label}the run is over: it took $${((alert.amount ?? 0) / 1e8).toFixed(2)}M in all`);
      if (alert.kind === 'runRiskElevated') console.log(`${label}depositors are uneasy: run score ${(alert.ratio ?? 0).toFixed(2)}`);
      if (alert.kind === 'emergencyFacilityOpened') console.log(`${label}the emergency facility opens for ${alert.ratio ?? 0} months`);
      if (alert.kind === 'banksRunOn') console.log(`${label}runs begin at ${alert.ratio ?? 0} other bank(s) with $${((alert.amount ?? 0) / 1e11).toFixed(2)}B of deposits`);
    }
  }
  for (const change of turn.changes) {
    if (change.mode === 'manual') continue;
    // One line for each area, who decided, the kind of control and why.
    const key = `${change.area} (${change.mode}): ${change.control.split('.').slice(0, change.kind === 'mode' ? 1 : change.control.startsWith('loan.') ? 2 : 1).join('.')}${change.reason ? `, ${change.reason.code}` : ''}`;
    digest.set(key, (digest.get(key) ?? 0) + 1);
  }
  {
    const sales = engine.loanSales(state).totals;
    const partners = engine.programs(state).totals;
    const parts = engine.participations(state);
    dealt.made += sales.made;
    dealt.sold += sales.sold;
    dealt.gain += sales.gain;
    dealt.partnerLent += partners.partnerLent;
    dealt.partnerFees += partners.partnerFees;
    dealt.guaranteeFees += partners.guaranteeFees;
    dealt.bought += parts.bought.month.bought;
    dealt.declined += parts.bought.month.declined;
    dealt.diligence += parts.bought.month.diligence;
    dealt.servicing += parts.sold.feesLastMonth;
  }
  for (const change of turn.changes) if (change.control.startsWith('approval.')) console.log(`${engine.calendar.monthLabel(monthIndex(turn.month)).padEnd(16)}${change.control.replace('approval.', 'approval ').replace('.', ': ')}`);
  for (const change of turn.changes) if (change.control.startsWith('office.')) console.log(`${engine.calendar.monthLabel(monthIndex(turn.month)).padEnd(16)}${change.control.replace('office.', '').replace('.', ' a ').replace('lpo', 'loan production office')} in ${String(change.to)}`);
  ran += 1;
  if (args.checkpoints) {
    const s = turn.summary;
    if (ran > 33 && ran <= 36) checkpoints.quarter36 += s.netIncome;
    if (ran === 45) checkpoints.release45 = releaseBenefit(reserved, state.bank.tax);
    if (ran > 48 && ran <= 60) {
      checkpoints.year5Income += s.netIncome;
      checkpoints.year5Assets += s.totalAssets;
    }
    if (ran > 72 && ran <= 84) checkpoints.year7Provision += s.provision;
    checkpoints.provision += s.provision;
    checkpoints.pretax += s.pretaxIncome;
    checkpoints.income += s.netIncome;
    if (ran === 120) console.log('Default replay checkpoints (cents, decimal ROA)', JSON.stringify({
      ...checkpoints, roa: annualized(checkpoints.year5Income, 12) / (checkpoints.year5Assets / 12),
      assets: s.totalAssets, loans: s.loans, cet1: state.bank.capital?.cet1,
    }));
  }
  if (args.checkpoints && (ran === 24 || ran === 120)) {
    const start = performance.now();
    console.log(`Replay ${state.meta.seed} ${assets.dataVersion} ${ran} ${engine.hash(state)}`);
    if(!state.businesses.cases.length) {
      const {beforeCommunity,beforeInsurance,beforeUnderwriting,beforeSyndications,beforeSwaps,beforeTrust}=await import("../test/previous-books");
      const plain=beforeCommunity(state);
      console.log("Without community development accounts",ran,engine.hash(plain));
      const uninsured=beforeInsurance(plain);
      console.log("Without insurance accounts",ran,engine.hash(uninsured));
      const prior=beforeUnderwriting(uninsured);
      console.log("Without underwriting accounts",ran,engine.hash(prior));
      const idle=beforeSyndications(prior);
      console.log("Without syndication accounts",ran,engine.hash(idle));
      console.log("Without swap accounts",ran,engine.hash(beforeSwaps(idle)));
      console.log("Without trust accounts",ran,engine.hash(beforeTrust(beforeSwaps(idle))));
    }
    if (!state.businesses.cases.length) {
      const prior = { ...state };
      Reflect.deleteProperty(prior,"management");console.log("Without management",ran,engine.hash(prior));
      Reflect.deleteProperty(prior, "businesses");
      console.log("Without business register", ran, engine.hash(prior));
    }
    if(args.valuation)console.log("Placement history",ran,state.industry?.placements?.length??0);
    if(args.valuation){const prior={...state}; Reflect.deleteProperty(prior,"trading"); console.log("Without trading",ran,engine.hash(prior)); Reflect.deleteProperty(prior,"access"); console.log("Without access",ran,engine.hash(prior)); Reflect.deleteProperty(prior,"common"); console.log("Without private capital",ran,engine.hash(prior)); Reflect.deleteProperty(prior,"valuation"); console.log("Without valuation",ran,engine.hash(prior));}
    aside += performance.now() - start;
  }
  for (let i = 0; i < state.bank.deposits.balance.length; i++) {
    moved.broken += (state.bank.deposits.brokenEarly[i] as number) / 100;
    moved.penalties += (state.bank.deposits.penalties[i] as number) / 100;
    moved.shifted += (state.bank.deposits.movedOut[i] as number) / 100;
  }
  {
    const book = state.bank.borrowings;
    funded.fedFunds += book.month.fedFundsInterest / 100;
    funded.advances += book.month.advancesInterest / 100;
    funded.repurchase += book.month.repurchaseInterest / 100;
    funded.discountWindow += book.month.discountWindowInterest / 100;
    funded.lent += book.month.fedFundsSoldInterest / 100;
    funded.dividends += book.month.dividends / 100;
    funded.certificates += book.month.certificatesSold / 100;
    if (state.bank.borrowed > 0) funded.monthsFedFunds += 1;
    if (book.overnightAdvances > 0 || book.month.advancesInterest > 0) funded.monthsAdvances += 1;
    if (book.repurchase > 0) funded.monthsRepurchase += 1;
    if (book.discountWindow > 0) funded.monthsWindow += 1;
  }
  {
    const month = state.bank.securities.month;
    held.scheduled += month.scheduled / 100;
    held.prepaid += month.prepaid / 100;
    held.exempt += (month.exemptQualified + month.exemptOther) / 100;
    held.realized += month.realized / 100;
    held.transferred += month.transferred / 100;
    held.reclassified += month.reclassified / 100;
  }
  for (const tally of [hedged.game, hedged.year]) {
    const month = state.bank.hedges.month;
    const sales = state.bank.loans.sales.month;
    tally.interest += (month.assetInterest + month.fundingInterest) / 100;
    tally.premiums += month.premiumExpensed / 100;
    tally.released += month.released / 100;
    tally.collateral += month.collateralInterest / 100;
    tally.closed += month.closeProceeds / 100;
    tally.delivered += sales.forwardDelivered.reduce((sum, amount) => sum + amount, 0) / 100;
    tally.forwardGain += sales.forwardGain.reduce((sum, amount) => sum + amount, 0) / 100;
  }
  for (const tally of [fees.game, fees.year]) {
    tally.charges += state.bank.fees.serviceCharges.reduce((sum, amount) => sum + amount, 0) / 100;
    tally.interchange += state.bank.fees.interchange / 100;
    tally.cardCosts += state.bank.fees.cardCosts / 100;
    tally.network += state.bank.fees.networkFees / 100;
  }
  if (args.credit) {
    // Reading the month is not part of its pace.
    const reading = performance.now();
    tally(tallies.year);
    tally(tallies.game);
    if (ran > SEASONED_AFTER) tally(tallies.seasoned);
    aside += performance.now() - reading;
  }
  alerts += turn.alerts.length;
  for (const alert of turn.alerts) alertsByKind.set(alert.kind, (alertsByKind.get(alert.kind) ?? 0) + 1);
  if (turn.yearEnd || ran === months || turn.failed) {
    const s = turn.summary;
    const trailing = trailingYear(state.summaries);
    const period = financialPeriod(trailing.map(m => reportingMonth(engine.catalog, state.bank.ledger, m)));
    const income = period.netIncome;
    const label = engine.calendar.monthLabel(monthIndex(turn.month)).padEnd(16);
    const mark = state.macro?.inRecession ? '  recession' : '';
    console.log(`${label}${millions(s.totalAssets)}${millions(s.loans)}${millions(s.deposits)}${millions(s.equity)}${millions(income)}${percent(s.leverageRatio)}${series('fedFundsEffective')}${series('treasury10y')}${series('unemploymentRate')}${mark}`);
    const rateText = (rate: number | null) => rate === null ? 'n/a' : `${(100 * rate).toFixed(3)}%`;
    console.log(`${''.padEnd(16)}last ${trailing.length} mo, annualized: tax-equivalent margin ${rateText(period.netInterestMargin)}, ROA ${rateText(period.returnOnAssets)}, net charge-offs / average loans ${rateText(period.chargeOffRate)}`);
    const tax = state.bank.tax;
    console.log(`${''.padEnd(16)}closing month tax: combined ${rateText(s.taxRate)}, current $${(tax.currentExpense / 100).toFixed(2)}, deferred $${(tax.deferredExpense / 100).toFixed(2)}, payable $${(tax.payable / 100).toFixed(2)}, receivable $${(tax.receivable / 100).toFixed(2)}, federal/state losses $${(tax.nol / 100).toFixed(2)}/$${(tax.stateNol / 100).toFixed(2)}, valuation allowance $${(tax.valuationAllowance / 100).toFixed(2)}`);
    // With --funnel: the month's applications, approvals and loans, and how much of what its lenders can close was used.
    if (args.funnel) {
      const view = engine.lending(state);
      const total = (pick: (p: (typeof view.products)[number]) => number) => view.products.reduce((sum, p) => sum + pick(p), 0);
      const add = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0);
      const use = view.capacity.filter((entry) => entry.closed > 0 || entry.waiting > 0).map((entry) => `${entry.family} ${((entry.closed / entry.perMonth) * 100).toFixed(0)}%`).join(', ');
      const m = (dollars: number) => `${(dollars / 1e6).toFixed(2)}M`;
      console.log(`${''.padEnd(16)}the funnel: applied ${m(total((p) => add(p.applications)))}, approved ${m(total((p) => add(p.approved)))}, taken ${m(total((p) => add(p.booked)))}, closed ${m(total((p) => p.closed))}, waiting ${m(total((p) => p.waiting))}, left ${m(total((p) => p.waitedOut))}; lenders in use: ${use || 'none'}`);
    }
    // With --staff: the bank's people by function, its lenders and what they are paid.
    if (args.staff) {
      const view = engine.staff(state);
      const people = view.functions.map((entry) => `${entry.id} ${entry.onStaff.toFixed(1)}`).join(', ');
      const lenders = view.lenders.filter((entry) => entry.onStaff > 0).map((entry) => `${entry.family} ${entry.onStaff.toFixed(1)} of ${entry.required.toFixed(1)} needed (${entry.use === null ? 'idle' : `${(entry.use * 100).toFixed(0)}% used`})`).join(', ');
      console.log(`${''.padEnd(16)}staff: ${view.total.people.toFixed(1)} people (${view.total.perMillionAssets === null ? '–' : view.total.perMillionAssets.toFixed(3)} for each $1M of assets), $${(view.total.annual / 1e6).toFixed(2)}M a year, $${((view.total.payEach ?? 0) / 1e3).toFixed(0)}K each; pay index ${view.payIndex.toFixed(3)}, prices ${view.prices.toFixed(3)}, wage index ${view.wageIndex.head.toFixed(2)}`);
      console.log(`${''.padEnd(16)}       ${people}; lenders: ${lenders || 'none'}; last month commissions $${(view.month.commission / 1e3).toFixed(0)}K, severance $${(view.month.severance / 1e3).toFixed(0)}K`);
    }
    // With --costs: the year's operating costs by line over its average assets, and its efficiency ratio.
    if (args.costs) {
      const from = Math.max(0, turn.month - trailing.length + 1);
      const year = incomeStatement(engine.catalog.chart, state.bank.ledger, from, turn.month);
      const share = (amount: number) => period.averageAssets > 0 ? `${((annualized(amount, trailing.length) / period.averageAssets) * 100).toFixed(2)}%` : 'n/a';
      const lines = year.noninterestExpense.filter((line) => line.amount !== 0 && line.code.length === 4).map((line) => `${line.code} ${share(line.amount)}`).join(', ');
      console.log(`${''.padEnd(16)}annualized costs: ${share(period.expense)} of average assets ($${(period.expense / 1e8).toFixed(2)}M in period), TE efficiency ${rateText(period.efficiencyRatio)}; ${lines}`);
      const view = engine.operations(state);
      const k = (dollars: number) => `$${(dollars / 1e3).toFixed(0)}K`;
      console.log(`${''.padEnd(16)}       a year at the month's pace: ${view.parts.filter((part) => part.annual > 0).map((part) => `${part.id} ${k(part.annual)}`).join(', ')}; head office ${view.headOffice.seats} seats for ${view.headOffice.people.toFixed(1)} people${view.headOffice.coming.length > 0 ? ` (${view.headOffice.coming.reduce((sum, lease) => sum + lease.seats, 0)} more leased)` : ''}, space at ${view.headOffice.spaceIndex.toFixed(2)} of the nation's price; ${Math.round(view.platforms.accounts)} accounts, ${view.platforms.origination.map((entry) => `${entry.family} ${entry.applications.toFixed(0)} applications`).join(', ')}; board of ${view.board.directors}; ${view.backOffice.map((entry) => `${entry.id} ${entry.sourcing === 'inHouse' ? `in-house (${entry.people.toFixed(1)} people)` : 'bought'} ${k(entry.annual)}`).join(', ')}`);
    }
    // With --network: the bank's offices, each one's deposits, contribution after transfer pricing and break-even, and the books of its premises.
    if (args.network) {
      const view = engine.network(state);
      const m = (dollars: number) => `$${(dollars / 1e6).toFixed(1)}M`;
      const k = (dollars: number) => `$${(dollars / 1e3).toFixed(0)}K`;
      const ops = engine.operations(state);
      const hq = `head office ${ops.headOffice.seats} seats leased and ${ops.headOffice.owned} owned for ${ops.headOffice.people.toFixed(1)} people (${(ops.headOffice.crowding * 100).toFixed(0)}% over)`;
      if (view) {
        console.log(`${''.padEnd(16)}network: ${view.branches} branches, ${view.limited} in-store or limited, ${view.loanOffices} loan offices, ${view.atms} ATM sites in ${view.states} states; premises ${m(view.books.premises)} at cost, ${m(view.books.premisesNet)} net, depreciation ${k(view.books.depreciation)} a year; software ${m(view.books.software)} at cost, ${m(view.books.softwareNet)} net, amortization ${k(view.books.amortization)}; deposits earn ${view.margin ? `${(view.margin.spread * 100).toFixed(2)}% over their transfer price and ${(view.margin.fees * 100).toFixed(2)}% in fees` : 'nothing yet'}; ${hq}`);
        for (const office of view.offices) console.log(`${''.padEnd(16)}         ${office.id} ${office.kind} ${office.label}${office.main ? ' (main)' : ''}, ${office.tenure}${office.leaseEnds !== null ? ` to ${engine.calendar.monthLabel(monthIndex(office.leaseEnds))}` : ''}, ${office.age.toFixed(1)} years, condition ${office.condition.toFixed(2)}, book ${k(office.bookValue)}: deposits ${m(office.deposits)} (${office.depositShare === null ? 'n/a' : `${(office.depositShare * 100).toFixed(2)}%`} of the county), margin ${k(office.margin)}, fees ${k(office.fees)}, people ${k(office.staff)}, space ${k(office.occupancy)}, accounts ${k(office.accountCosts)}, contribution ${k(office.contribution)}, breaks even at ${office.breakEven === null ? 'n/a' : m(office.breakEven)}${office.closes !== null ? `; closes ${engine.calendar.monthLabel(monthIndex(office.closes))}` : ''}`);
        for (const entry of view.past.filter((past) => engine.calendar.year(monthIndex(past.month)) === engine.calendar.year(monthIndex(turn.month)))) console.log(`${''.padEnd(16)}         ${entry.id} ${entry.kind} ${entry.label} ${entry.how} in ${engine.calendar.monthLabel(monthIndex(entry.month))}: ${m(entry.deposits)} of deposits, ${k(entry.gain)} gained`);
      } else console.log(`${''.padEnd(16)}network: one office; ${hq}`);
    }
    // With --customers: the bank's customers by kind at the year's end, and the year's flows.
    if (args.customers) {
      const view = engine.customers(state);
      const k = (dollars: number) => `$${(dollars / 1e3).toFixed(0)}K`;
      const kinds = view.kinds.filter((entry) => entry.customers > 0.5).map((entry) => `${entry.id} ${Math.round(entry.customers)} (${entry.productsEach.toFixed(2)} each, ${(entry.primaryShare * 100).toFixed(0)}% primary, won ${Math.round(entry.wonYear)}, lost ${Math.round(entry.lostYear)}, attrition x${entry.attritionEffect.toFixed(2)}, worth ${entry.valueEach === null ? 'n/a' : k(entry.valueEach)})`);
      const sold = view.kinds.map((entry) => entry.holdings.reduce((sum, holding) => sum + holding.sold, 0)).reduce((sum, value) => sum + value, 0);
      console.log(`${''.padEnd(16)}customers: ${Math.round(view.total.customers)}, ${view.total.productsEach === null ? '-' : view.total.productsEach.toFixed(2)} products each; ${kinds.join('; ') || 'none'}`);
      console.log(`${''.padEnd(16)}           sold last month ${sold.toFixed(1)} products, bringing ${k(view.bring.deposits.reduce((sum, value) => sum + value, 0))} of deposits and ${k(view.bring.loans)} of loans asked; card spending x${view.cardSpending.toFixed(2)}; selling at x${(view.kinds[0]?.capacity ?? 1).toFixed(2)} for households${view.counties ? `; ${view.counties.length} counties, households there ${view.counties.map((county) => `${Math.round(county.customers[0] ?? 0)} of ${Math.round((county.customers[0] ?? 0) + (county.others[0] ?? 0))}`).join(', ')}` : ''}`);
    }
    // With --satisfaction: the scores at the year's end, what drives their targets, and what they do.
    if (args.satisfaction) {
      const view = engine.satisfaction(state);
      const fees = engine.deposits(state).fees;
      const scores = view.scores.map((score) => `${score.id} ${score.score.toFixed(1)} toward ${score.target.toFixed(1)} (${score.drivers.filter((driver) => Math.abs(driver.points) >= 0.05).map((driver) => `${driver.id} ${driver.points >= 0 ? '+' : ''}${driver.points.toFixed(1)}`).join(', ') || 'nothing'}; attrition x${score.effects.attrition.toFixed(2)}, pull x${score.effects.attraction.toFixed(2)}, cross-sell x${score.effects.crossSell.toFixed(2)})`);
      console.log(`${''.padEnd(16)}satisfaction: ${scores.join('; ')}; a run x${view.runSeverity.toFixed(2)}, ${view.complaints.toFixed(1)} complaints a year for each 1,000 checking accounts`);
      const bought = fees.features.filter((feature) => feature.bought).map((feature) => feature.id);
      console.log(`${''.padEnd(16)}              fees: ${fees.families.map((family) => `${family.id} ${family.presetInForce}, $${family.effect.perAccountPerYear.toFixed(0)} an account a year (${family.accounts} accounts, ${family.openedLastMonth.toFixed(0)} opened last month)`).join('; ')}; reimbursed $${fees.reimbursedLastMonth.toFixed(0)}, bonuses $${fees.bonusesLastMonth.toFixed(0)} and features $${fees.featuresLastMonth.toFixed(0)} last month${bought.length > 0 ? `; features ${bought.join(', ')}` : ''}`);
    }
    // With --technology: each platform's tier, age and any conversion, the upgrades and what they do.
    if (args.technology) {
      const view = engine.technology(state);
      const platforms = view.platforms.map((platform) => `${platform.id} ${platform.tier}${platform.converting ? ` (to ${platform.converting} in month ${platform.ready ?? 0})` : ''}, ${(platform.ageMonths / 12).toFixed(1)} years old (fees x${platform.agingCost.toFixed(2)}, odds x${platform.agingHazard.toFixed(2)})`);
      const upgrades = view.upgrades.filter((upgrade) => upgrade.status !== 'none').map((upgrade) => `${upgrade.id} ${upgrade.status} ($${(upgrade.yearly / 1e3).toFixed(0)}K a year)`);
      const e = view.effects;
      console.log(`${''.padEnd(16)}technology: ${platforms.join('; ')}; upgrades ${upgrades.join(', ') || 'none'}; staff ${e.staff.map((entry) => `${entry.id} x${entry.multiple.toFixed(2)}`).join(', ') || 'as basic'}, lenders ${e.lenders.filter((entry) => entry.closes !== 1 || entry.pullThrough !== 1).map((entry) => `${entry.family} closes x${entry.closes.toFixed(2)}, pull-through x${entry.pullThrough.toFixed(2)}`).join(', ') || 'as basic'}, cross-sell x${e.crossSell.toFixed(2)}, outage odds x${e.outage.toFixed(2)}, cyber odds x${e.cyber.toFixed(2)}${e.incremental ? ', marketing sees its true incremental results' : ''}`);
    }
    // With --incidents: the year's operational losses, each kind's odds and those met, and what examiners read.
    if (args.incidents) {
      const view = engine.incidents(state);
      const kinds = view.kinds.map((kind) => `${kind.id} ${(kind.annual * 100).toFixed(1)}%${kind.met > 0 ? ` (${kind.met} met)` : ''}`).join(', ');
      const year = view.history.filter((entry) => entry.month > turn.month - 12).map((entry) => `${entry.kind}${entry.family ? ` ${entry.family}` : ''} ${entry.loss > 0 ? `$${(entry.loss / 1e3).toFixed(0)}K` : `${entry.lenders.toFixed(1)} lenders`} in month ${entry.month}`);
      console.log(`${''.padEnd(16)}incidents: the year $${(view.year / 1e3).toFixed(0)}K (base expected $${(view.expectedYear / 1e3).toFixed(0)}K a year now: errors x${view.factors.errors.toFixed(2)}, growth x${view.factors.growth.toFixed(2)}); odds a year ${kinds}; ${year.join(', ') || 'no incident in the year'}; examiners read staffing ${view.staffing === null ? '-' : `${(view.staffing * 100).toFixed(1)}% short`}, controls ${view.controls.toFixed(2)}`);
    }
    // With --marketing: the year's spend and what it won, each target's cost to win a customer, the brand and the compliance overlay.
    if (args.marketing) {
      const view = engine.marketing(state);
      const money = (dollars: number | null) => (dollars === null ? '-' : `$${dollars.toFixed(0)}`);
      const year = view.targets.reduce((sum, target) => sum + target.yearSpent, 0);
      const won = view.targets.reduce((sum, target) => sum + target.yearWon, 0);
      const targets = view.targets.filter((target) => target.yearSpent > 0).map((target) => `${target.id} ${target.yearWon.toFixed(0)} won at ${money(target.cac)} (seen ${money(target.observedCac)}, margin ${money(target.marginalCac)}, organic ${target.yearOrganic.toFixed(0)}, payback ${target.paybackMonths === null ? '-' : `${target.paybackMonths.toFixed(0)} months`})`);
      const brand = view.brand.counties.map((county) => `${(county.awareness * 100).toFixed(0)}% (offices ${(county.presence * 100).toFixed(0)}%, county ${(county.local * 100).toFixed(0)}%, market ${(county.market * 100).toFixed(0)}%)`);
      const prices = view.channels.filter((channel) => channel.spent > 0 && channel.prices.length > 0).map((channel) => `${channel.id} x${(channel.prices[0]?.index ?? 1).toFixed(2)}`);
      console.log(`${''.padEnd(16)}marketing: ${view.mode} ${view.mode === 'simple' ? `${(view.budget * 100).toFixed(2)}% of assets, ${view.emphasis}` : `${view.lines.length} lines`}; last month at $${(view.spentYear / 1e3).toFixed(0)}K a year (${(view.spentShare * 100).toFixed(2)}% of assets${view.peers ? `; peers ${(view.peers.p25 * 100).toFixed(2)}%, ${(view.peers.median * 100).toFixed(2)}%, ${(view.peers.p75 * 100).toFixed(2)}%` : ''}); the year $${(year / 1e3).toFixed(0)}K for ${won.toFixed(0)} customers; ${targets.join('; ') || 'nothing spent'}`);
      console.log(`${''.padEnd(16)}           brand ${brand.join(', ') || 'none'}, nation ${(view.brand.national * 100).toFixed(1)}%; prices ${prices.join(', ') || 'none'}; retention $${view.retention.perCustomer.toFixed(2)} a customer, cross-sell x${view.retention.crossSell.toFixed(2)}, attrition x${view.retention.attrition.toFixed(2)}; disclosure $${view.compliance.disclosure.toFixed(0)} a month, reach into low- and moderate-income counties x${view.compliance.lowModerate.toFixed(2)}${view.compliance.flagged ? ' (flagged)' : ''}, teasers ${(view.compliance.teaser * 100).toFixed(0)}%, consumer odds x${view.compliance.odds.toFixed(2)}`);
    }
    // With --deposits: whose the bank's deposits are at the year's end, and what of them is over the insurance limit.
    if (args.deposits) {
      const view = engine.deposits(state);
      const held = view.segments.filter((segment) => segment.balance > 0).map((segment) => `${segment.id} ${(segment.share * 100).toFixed(0)}%`).join(', ');
      console.log(`${''.padEnd(16)}deposits: ${held || 'none'}; uninsured ${((view.uninsuredShare ?? 0) * 100).toFixed(1)}%, ${view.accounts} accounts`);
      const k = (dollars: number) => `$${(dollars / 1e3).toFixed(0)}K`;
      const raised = engine.wholesale(state);
      const funds = raised.publicFunds;
      const wholesale = [...raised.certificates.filter((entry) => entry.balance > 0).map((entry) => `${entry.id} $${(entry.balance / 1e6).toFixed(1)}M at ${(entry.paid * 100).toFixed(2)}%`), ...(funds && (funds.balance > 0 || funds.bidding) ? [`public funds $${(funds.balance / 1e6).toFixed(1)}M at ${(funds.rate * 100).toFixed(2)}% (their market ${(funds.marketRate * 100).toFixed(2)}%), $${(funds.pledged / 1e6).toFixed(1)}M pledged, room for $${(funds.room / 1e6).toFixed(1)}M more`] : []), ...(raised.reciprocal && raised.reciprocal.balance > 0 ? [`reciprocal $${(raised.reciprocal.balance / 1e6).toFixed(1)}M`] : [])];
      console.log(`${''.padEnd(16)}          fees in the year: service charges ${k(fees.year.charges)} on ${view.fees.families.map((family) => `${family.accounts} ${family.id} accounts`).join(' and ')}, interchange ${k(fees.year.interchange)} less ${k(fees.year.cardCosts)} of card costs${view.fees.interchange.covered ? ' (capped)' : ''}${fees.year.network > 0 ? `, ${k(fees.year.network)} to the reciprocal network` : ''}`);
      if (wholesale.length > 0) console.log(`${''.padEnd(16)}          raised in Treasury: ${wholesale.join('; ')}; brokered ${((raised.brokeredShare ?? 0) * 100).toFixed(1)}% of deposits`);
      fees.year = { charges: 0, interchange: 0, cardCosts: 0, network: 0 };
      const b = view.betas;
      console.log(`${''.padEnd(16)}          paid ${(b.costInterestBearing * 100).toFixed(2)}% on what bears interest; beta ${b.realized === null ? 'not yet measured' : b.realized.toFixed(2)} since ${b.sinceMonth < 0 ? 'opening' : engine.calendar.monthLabel(monthIndex(b.sinceMonth))} (policy rate ${b.policyMove >= 0 ? '+' : ''}${(b.policyMove * 100).toFixed(2)}); projected ${b.projectedRising.toFixed(2)} up, ${b.projectedFalling.toFixed(2)} down; ${((view.noninterestShare ?? 0) * 100).toFixed(0)}% in checking that pays nothing, ${((view.forRateShare ?? 0) * 100).toFixed(0)}% came for the rate`);
    }
    // With --funding: the bank's liquidity at the year's end, what it has borrowed and what more it could.
    if (args.funding) {
      const view = engine.funding(state);
      const m = (dollars: number) => `$${(dollars / 1e6).toFixed(1)}M`;
      const share = (value: number | null) => (value === null ? 'n/a' : `${(value * 100).toFixed(0)}%`);
      const bank = view.homeLoanBank;
      const owed = [view.fedFunds.owed > 0 ? `federal funds ${m(view.fedFunds.owed)}` : '', bank.overnight > 0 ? `overnight advances ${m(bank.overnight)}` : '', bank.term > 0 ? `advances for a term ${m(bank.term)} at ${(bank.termRate * 100).toFixed(2)}%` : '', view.repurchase.owed > 0 ? `repurchase agreements ${m(view.repurchase.owed)}` : '', view.discountWindow.owed > 0 ? `the discount window ${m(view.discountWindow.owed)}` : ''].filter((part) => part !== '');
      console.log(`${''.padEnd(16)}funding: liquid assets ${share(view.measures.liquidityRatio)} of assets, loans ${share(view.measures.loansToDeposits)} of deposits, wholesale ${share(view.measures.wholesaleShare)} of liabilities, uninsured ${share(view.measures.uninsuredShare)}; ${view.survival.outlasts ? `outlasts ${view.survival.days} days` : `lasts ${view.survival.days} days`} of stress; could lend ${m(view.lendingCapacity)}`);
      console.log(`${''.padEnd(16)}         borrowed: ${owed.join(', ') || 'nothing'}; lines ${m(view.fedFunds.line)}${view.fedFunds.line < view.fedFunds.ordinaryLine ? ` (cut from ${m(view.fedFunds.ordinaryLine)})` : ''}; ${bank.member ? `Home Loan Bank stock ${m(bank.membershipStock + bank.activityStock)}, room ${m(bank.room)}` : 'not a member of the Home Loan Bank'}; the window would lend ${m(view.discountWindow.room)}${view.spareCash.lent > 0 ? `; ${m(view.spareCash.lent)} lent overnight` : ''}${view.collateral.short > 0 ? `; collateral short by ${m(view.collateral.short)}` : ''}`);
    }
    // With --rate-risk: what a move in rates would do to a year's net interest income and to the economic value of equity, and how much reprices within the year.
    if (args['rate-risk']) {
      const view = engine.rateRisk(state);
      const share = (value: number | null | undefined) => (value === null || value === undefined ? 'n/a' : `${value >= 0 ? '+' : ''}${(value * 100).toFixed(1)}%`);
      const at = (id: string) => view.scenarios.find((entry) => entry.id === id);
      const income = (id: string) => share(at(id)?.income[0]?.changeShare);
      const value = (id: string) => share(at(id)?.value?.changeShare);
      const year = view.buckets.findIndex((bucket) => bucket.toMonths === 12);
      const outside = view.limits.filter((limit) => limit.outside).map((limit) => limit.id);
      console.log(`${''.padEnd(16)}rate risk: a year's net interest income $${(((view.base.income[0] ?? 0)) / 1e6).toFixed(2)}M with rates unmoved; ${income('down200')} / ${income('down100')} / ${income('up100')} / ${income('up200')} at -200 / -100 / +100 / +200; economic value $${(view.base.value / 1e6).toFixed(1)}M, ${value('down200')} / ${value('up200')} at -200 / +200; gap to a year ${share(view.gap.cumulativeShare[year])} of assets (${share(view.gapByContract.cumulativeShare[year])} by contract); ${view.judged ? (outside.length > 0 ? `OUTSIDE ${outside.join(', ')}` : 'inside every limit') : 'limits not judged yet'}`);
    }
    // With --runs: where the bank stands with its depositors at the year's end, the alarm among depositors everywhere, and the other banks being run on.
    if (args.runs) {
      const view = engine.runs(state);
      const others = view.otherBanks;
      console.log(`${''.padEnd(16)}runs: score ${view.score.toFixed(2)} (${view.standing}; uneasy from ${view.watch}, a run may begin from ${view.threshold}), $${(view.exposed / 1e6).toFixed(1)}M uninsured and unsecured${view.run ? `; RUN month ${view.run.months}, $${(view.run.fledInRun / 1e6).toFixed(1)}M gone so far` : ''}; alarm ${view.alarmUnchecked.toFixed(2)}${view.facility.open ? `, the emergency facility open ${view.facility.monthsLeft} more months` : ''}${others ? `; other banks: ${others.running} being run on ($${(others.runningDeposits / 1e9).toFixed(1)}B of deposits, $${(others.fled / 1e9).toFixed(2)}B gone last month), ${others.uneasy} uneasy, ${others.onEmergency} on emergency borrowing ($${(others.emergencyOwed / 1e9).toFixed(2)}B)` : ''}`);
    }
    // With --regulation: the bank's capital at the year's end against the rules and its own targets, and how the other banks stand.
    if (args.regulation) {
      const view = engine.capital(state);
      const pct = (value: number | null) => (value === null ? 'n/a' : `${(value * 100).toFixed(2)}%`);
      const ratioOf = (id: string) => pct(view.ratios.find((entry) => entry.id === id)?.value ?? null);
      const others = view.industry ? view.industry.byCategory.map((entry) => `${entry.banks} ${entry.category}`).join(', ') + `; ${view.industry.payoutLimited} held in what they pay out by the buffer; under their own capital target ${view.industry.planPayout} paying out less, ${view.industry.planGrowth} of them growing more slowly` : null;
      const exams = engine.supervision(state);
      const label = (month: number) => engine.calendar.monthLabel(monthIndex(month));
      const rated = exams.ratings ? `composite ${exams.ratings.composite} (${CAMELS_COMPONENTS.map((id) => exams.ratings?.[id]).join('')}) from the exam of ${label(exams.ratedAt ?? 0)}` : 'not yet rated';
      const today = exams.today ? `, today scoring ${exams.today.scores.composite.toFixed(2)}` : '';
      const next = exams.reportDue !== null ? `the report of the exam of ${label(exams.lastExam ?? 0)} due ${label(exams.reportDue)}` : `next exam ${label(exams.nextExam ?? 0)} (${exams.examiner})`;
      console.log(`${''.padEnd(16)}exams: ${rated}${today}; ${next}${exams.industry ? `; ${exams.industry.problemBanks} problem banks with $${(exams.industry.problemAssets / 1e9).toFixed(1)}B of assets` : ''}`);
      const programs = engine.compliance(state);
      const standing = exams.findings.standing.map((finding) => `${finding.kind}${finding.status === 'pastDue' ? ' PAST DUE' : finding.status === 'found' ? ' (to be reported)' : ''}`);
      console.log(`${''.padEnd(16)}compliance: ${programs.programs.map((entry) => `${entry.id} ${entry.level.toFixed(2)} (stands ${entry.strength.toFixed(2)}, odds ${(entry.findingOdds * 100).toFixed(0)}%)`).join(', ')}; $${(programs.totals.cost / 1e3).toFixed(0)}K a year against $${(programs.totals.need / 1e3).toFixed(0)}K called for; findings ${standing.length > 0 ? standing.join(', ') : 'none open'}, ${exams.findings.met.length} met${programs.penalties.length > 0 ? `; penalties $${(programs.penalties.reduce((total, entry) => total + entry.amount, 0) / 1e3).toFixed(0)}K` : ''}`);
      const enforced = engine.enforcement(state);
      const r = enforced.restrictions;
      const holds = [r.growthCap !== null ? `assets held to $${(r.growthCap / 1e6).toFixed(1)}M (${r.growthBy})` : '', r.wholesaleCap !== null ? `wholesale funding for a term to ${(r.wholesaleCap * 100).toFixed(0)}% of assets (plan)` : '', r.activitiesBarredBy ? `new activities barred (${r.activitiesBarredBy})` : '', r.prevailingRates ? 'deposits at the prevailing rate' : '', r.capitalDirective ? 'a capital directive' : ''].filter((part) => part !== '');
      const publicActions = enforced.industry ? `; other banks: ${enforced.industry.byAction.informal} informal, ${enforced.industry.byAction.formal} formal agreements, ${enforced.industry.byAction.consent} consent orders` : '';
      console.log(`${''.padEnd(16)}enforcement: ${enforced.action}${enforced.since !== null ? ` since ${label(enforced.since)}` : ''}${enforced.problemBank ? ', ON THE PROBLEM BANK LIST' : ''}; ${holds.length > 0 ? holds.join(', ') : 'nothing held'}${enforced.penalties.length > 0 ? `; penalties with orders $${(enforced.penalties.reduce((total, entry) => total + entry.amount, 0) / 1e3).toFixed(0)}K` : ''}${publicActions}`);
      const cra = engine.cra(state);
      const ratedCra = cra.ratings ? `${cra.ratings.rating} (${Object.entries(cra.ratings.tests).map(([test, rating]) => `${test} ${testRatingFor(cra.ratedSize ?? 'small', rating)}`).join(', ')}) as ${cra.ratedSize} from the evaluation of ${label(cra.ratedAt ?? 0)}` : 'not yet evaluated';
      const craToday = cra.today ? `, today ${cra.today.result.rating} as ${cra.size} (${CRA_MEASURES.filter((id) => cra.today?.figures[id] !== null && cra.today?.result.measures[id] !== undefined).map((id) => `${id} ${(cra.today?.figures[id] as number).toFixed(2)}`).join(', ')})` : '';
      const craNext = cra.reportDue !== null ? `the report of the evaluation of ${label(cra.lastExam ?? 0)} due ${label(cra.reportDue)}` : `next evaluation ${label(cra.nextExam ?? 0)}`;
      const craOthers = cra.industry ? `; other banks: ${CRA_RATINGS.map((id) => `${cra.industry?.[id]} ${id}`).join(', ')}` : '';
      console.log(`${''.padEnd(16)}cra: ${ratedCra}${craToday}; ${craNext}; area ${cra.area.length} ${cra.area.length === 1 ? 'county' : 'counties'}, ${(cra.areaLowModerate * 100).toFixed(0)}% of households in low- and moderate-income geographies; outreach ${cra.programs.outreach.toFixed(2)}, development ${cra.programs.development.toFixed(2)}${craOthers}`);
      const plan = engine.businessPlan(state);
      const reported = plan.quarters.filter((quarter) => quarter.actual !== null);
      const lastQuarter = reported[reported.length - 1];
      // The plan's line while the year held a quarter end of the de novo period.
      if (plan.approved && lastQuarter?.departure && lastQuarter.endsAt > state.meta.monthIndex - 13) console.log(`${''.padEnd(16)}plan: assets $${((lastQuarter.actual?.assets ?? 0) / 1e6).toFixed(1)}M against $${(lastQuarter.planned.assets / 1e6).toFixed(1)}M planned (${lastQuarter.departure.assets >= 0 ? '+' : ''}${(lastQuarter.departure.assets * 100).toFixed(0)}%), wholesale ${((lastQuarter.actual?.wholesale ?? 0) * 100).toFixed(1)}% against ${(lastQuarter.planned.wholesale * 100).toFixed(1)}%${lastQuarter.outside ? ' OUTSIDE the band' : ''}; ${plan.monthsLeft > 0 ? `${plan.monthsLeft} months of the de novo period left` : 'the de novo period is over'}`);
      const applied = engine.applications(state);
      const yearAgo = state.meta.monthIndex - 12;
      const decidedYear = applied.decided.filter((entry) => entry.decided >= yearAgo);
      const stock = applied.charter.reserveStock;
      console.log(`${''.padEnd(16)}applications: ${applied.pending.length > 0 ? applied.pending.map((entry) => `${entry.kind}${entry.label ? ` ${entry.label}` : ''} pending to ${label(entry.decides)} (odds ${(entry.odds * 100).toFixed(0)}%)`).join(', ') : 'none pending'}; decided in the year: ${decidedYear.length > 0 ? decidedYear.map((entry) => `${entry.kind} ${entry.granted ? 'granted' : 'REFUSED'} (${(entry.odds * 100).toFixed(0)}%)`).join(', ') : 'none'}; a branch today ${(applied.kinds.branch.odds * 100).toFixed(0)}%; charter ${applied.charter.charter} (${applied.charter.examiner}), fees $${(applied.charter.fees / 1e3).toFixed(0)}K a year ($${(applied.charter.beyondLines / 1e3).toFixed(0)}K beyond the lines)${stock ? `, Reserve Bank stock $${(stock.held / 1e6).toFixed(2)}M` : ''}; the window lends on ${applied.window} credit${applied.waiver.until !== null ? `; a waiver to take brokered deposits to ${label(applied.waiver.until)}` : ''}`);
      const insured = engine.insurance(state);
      const fund = insured.fund;
      const thresholds = engine.thresholds(state);
      const overThresholds = thresholds.thresholds.filter((entry) => entry.over);
      const nextThreshold = thresholds.thresholds.find((entry) => !entry.over);
      console.log(`${''.padEnd(16)}insurance: ${(insured.rate * 1e4).toFixed(1)} bp (${insured.pricing}${insured.riskCategory > 0 ? `, category ${['I', 'II', 'III', 'IV'][insured.riskCategory - 1]}` : ''}), $${(insured.yearly / 1e3).toFixed(0)}K a year on a base of $${(insured.base / 1e6).toFixed(1)}M; today ${insured.today.priced.total.toFixed(1)} bp${fund ? `; the fund $${(fund.balance / 1e9).toFixed(1)}B, ${(insured.reserveRatio * 100).toFixed(3)}% of $${(fund.insured / 1e12).toFixed(2)} trillion insured (schedule ${fund.schedule}${fund.restoring ? ', RESTORING' : ''}), every bank's assessments $${(fund.assessments / 1e9).toFixed(2)}B a year` : ''}; thresholds: ${overThresholds.length > 0 ? `over ${overThresholds.map((entry) => entry.id).join(', ')} ($${(thresholds.yearly / 1e3).toFixed(0)}K a year)` : 'none crossed'}${nextThreshold ? `, ${(nextThreshold.below ?? 0) * 100 < 100 ? `${((nextThreshold.below ?? 0) * 100).toFixed(0)}% under ${nextThreshold.id}` : ''}` : ''}${thresholds.bunching ? `; other banks slowing under ${thresholds.bunching.map((entry) => `${entry.id} ${entry.banks}`).join(', ')}` : ''}`);
      const failed = engine.failures(state);
      if (failed && state.industry) {
        // The months since the last of these lines: the year to this month.
        const inYear = state.industry.failures.filter((entry) => entry.month > state.meta.monthIndex - 13);
        const kinds = [...new Set(inYear.map((entry) => entry.kind))].map((kind) => `${inYear.filter((entry) => entry.kind === kind).length} ${kind}`);
        console.log(`${''.padEnd(16)}failures: ${inYear.length} banks closed in the year ($${(inYear.reduce((total, entry) => total + entry.assets, 0) / 1e9).toFixed(2)}B of assets, costing the fund $${(inYear.reduce((total, entry) => total + entry.cost, 0) / 1e6).toFixed(1)}M)${kinds.length > 0 ? `: ${kinds.join(', ')}` : ''}; ${failed.open} open, ${failed.closed} closed since the start${failed.exceptionMonths > 0 ? `; the systemic risk exception for ${failed.exceptionMonths} more months` : ''}${failed.special.quartersLeft > 0 ? `; a special assessment of ${(failed.special.rate * 1e4).toFixed(1)} bp for ${failed.special.quartersLeft} more quarters ($${(failed.special.playerYearly / 1e3).toFixed(0)}K a year of the bank's)` : ''}`);
      }
      console.log(`${''.padEnd(16)}capital: CET1 ${ratioOf('cet1')}, tier 1 ${ratioOf('tier1')}, total ${ratioOf('total')}, leverage ${ratioOf('leverage')} (${view.category}); risk-weighted $${(view.riskWeighted.total / 1e6).toFixed(1)}M (${((view.riskWeighted.total / Math.max(1, view.riskWeighted.totalAssets)) * 100).toFixed(0)}% of assets, $${(view.riskWeighted.offBalance / 1e6).toFixed(1)}M off the balance sheet); buffer ${view.buffer.value === null ? 'not held' : `${pct(view.buffer.value)}, payout up to ${(view.buffer.maxPayoutShare * 100).toFixed(0)}%`}; leverage framework ${view.cblr.status}${view.cblr.graceQuartersInWindow > 0 ? ` (${view.cblr.graceQuartersInWindow} quarters of grace in ${view.cblr.windowQuarters})` : ''}; ${view.targets.missed.length > 0 ? `UNDER its targets for ${view.targets.missed.join(', ')}` : `room for $${(view.targets.assetsRoom / 1e6).toFixed(1)}M more assets at its targets`}${others ? `; other banks: ${others}` : ''}`);
    }
    // With --hedges: the hedges held at the year's end, what they are worth, and what they did to the year's income.
    if (args.hedges) {
      const view = engine.hedges(state);
      const m = (dollars: number) => `$${(dollars / 1e6).toFixed(1)}M`;
      const k = (dollars: number) => `${dollars < 0 ? '-' : ''}$${(Math.abs(dollars) / 1e3).toFixed(0)}K`;
      const by = view.instruments.filter((entry) => entry.held > 0).map((entry) => `${entry.id} ${m(entry.held)}`).join(', ');
      const y = hedged.year;
      console.log(`${''.padEnd(16)}hedges: ${by || 'none'}${view.hedges.length > 0 ? `; worth ${k(view.totals.value)} (${k(view.totals.adjustment)} set against loans, ${k(view.totals.otherComprehensiveIncome)} in equity), ${k(view.totals.collateral)} posted` : ''}; in the year: settled ${k(y.interest)}, premiums ${k(-y.premiums)}, from hedges closed ${k(y.released)}, interest on what is posted ${k(y.collateral)}${y.delivered > 0 ? `; ${m(y.delivered)} of mortgages delivered into forward sales, ${k(y.forwardGain)} against the day's price` : ''}`);
      hedged.year = { interest: 0, premiums: 0, released: 0, collateral: 0, closed: 0, delivered: 0, forwardGain: 0 };
    }
    // With --securities: the portfolio at the year's end, its marks and the bank's capital with them.
    if (args.securities) {
      const view = engine.securities(state);
      const m = (dollars: number) => `$${(dollars / 1e6).toFixed(1)}M`;
      const pct = (value: number) => `${(value * 100).toFixed(2)}%`;
      const t = view.totals;
      const all = view.allIn;
      console.log(`${''.padEnd(16)}securities: ${m(t.marketValue)} at market (${m(t.par)} at par, ${t.shareOfAssets === null ? 'n/a' : `${(t.shareOfAssets * 100).toFixed(0)}%`} of assets), yield ${pct(t.bookYield)}, duration ${t.durationYears.toFixed(2)} years, convexity ${t.convexity.toFixed(1)}; for sale ${m(t.availableForSale.cost)} marked ${m(t.availableForSale.unrealized)}, held to maturity ${m(t.heldToMaturity.carried)} marked ${m(t.heldToMaturity.unrealized)}${view.heldToMaturity.open ? '' : ` (closed until ${engine.calendar.monthLabel(monthIndex(view.heldToMaturity.opensMonth ?? 0))})`}`);
      if (all) console.log(`${''.padEnd(16)}            capital all in: common equity tier 1 ${pct(all.cet1Ratio)} by the rules, ${pct(all.cet1AllInRatio)} with the marks; tangible equity ${pct(all.tangibleEquityRatio)} and ${pct(all.tangibleEquityAllInRatio)}${view.policy.breaches.length > 0 ? `; outside the investment policy: ${view.policy.breaches.join(', ')}` : ''}`);
    }
    // With --credit: the year's month ends, as shares of the loans the bank had.
    if (args.credit) {
      console.log(`${''.padEnd(16)}credit: ${creditLine(tallies.year)}`);
      tallies.year = noTally();
    }
    // With --industry: what the other banks earned over the year, all together.
    if (args.industry && state.industry && engine.industry) {
      const banks = industryResults(engine.industry, state.industry);
      const totals = industryTotals(engine.industry, state.industry);
const held = industryDeposits(engine.industry, state.industry);
            console.log(`${''.padEnd(16)}the other banks: margin ${(banks.netInterestMargin * 100).toFixed(2)}%, community banks ${(banks.communityBankNetInterestMargin * 100).toFixed(2)}%, return on assets ${(banks.returnOnAssets * 100).toFixed(2)}%, efficiency ${(banks.efficiencyRatio * 100).toFixed(1)}%, loans $${(totals.loans / 1e12).toFixed(2)}T, deposits $${(totals.deposits / 1e12).toFixed(2)}T, equity $${(totals.equity / 1e12).toFixed(2)}T; ${((held.noninterest / held.domestic) * 100).toFixed(1)}% of their deposits in checking that pays nothing, ${((held.uninsured / held.domestic) * 100).toFixed(1)}% uninsured`);
      const marks = industrySecurities(engine.industry, state.industry, 0.04);
      console.log(`${''.padEnd(16)}                 their securities: $${(marks.cost / 1e12).toFixed(2)}T at cost, marked ${marks.unrealized >= 0 ? '+' : '-'}$${(Math.abs(marks.unrealized) / 1e9).toFixed(0)}B (${((marks.unrealized / marks.cost) * 100).toFixed(1)}%); ${marks.thinBanks} banks with equity under 4% of assets all in`);
      const costs = engine.industryCosts(state);
      if (costs?.built) {
        const sizes = costs.groups.filter((group) => group.banks > 0 && group.efficiency !== null && group.filedEfficiency !== null).map((group) => `${group.label.replace(/ million/g, 'M').replace(/ billion/g, 'B').replace('Under ', '<').replace(' and over', '+').replace(' to ', '-')} ${(((group.efficiency as number) * 100).toFixed(1))}% (${(((group.filedEfficiency as number) * 100).toFixed(1))}%)`);
        const middle = costs.groups.filter((group) => group.posture !== null).map((group) => group.posture as number).sort((a, b) => a - b);
        console.log(`${''.padEnd(16)}                 their costs a year: salaries $${(costs.salaries / 1e9).toFixed(0)}B, premises $${(costs.premises / 1e9).toFixed(0)}B, the rest $${(costs.other / 1e9).toFixed(0)}B, marketing $${(costs.marketing / 1e9).toFixed(0)}B; ${(costs.employees / 1e6).toFixed(2)}M people; pay ${((costs.pay - 1) * 100).toFixed(1)}% and prices ${((costs.prices - 1) * 100).toFixed(1)}% over the start; spending postures by size ${(middle[0] ?? 1).toFixed(2)} to ${(middle[middle.length - 1] ?? 1).toFixed(2)}`);
        console.log(`${''.padEnd(16)}                 their efficiency by size (as filed): ${sizes.join(', ')}`);
      }
    }
  }
}
const elapsed = performance.now() - started - aside;

console.log('');
if (state.failure) {
  console.log(`The bank failed in ${engine.calendar.monthLabel(monthIndex(state.failure.month))} (${state.failure.reason}).`);
  // Its post-mortem (10 §10): where its equity went over the months kept, what went wrong, and what the record shows happened.
  const post = engine.postMortem(state);
  if (post) {
    const m = (dollars: number) => `${dollars < 0 ? '-' : ''}$${(Math.abs(dollars) / 1e6).toFixed(2)}M`;
    console.log(`  Equity over its last ${post.path.length} months: ${m(post.equity.start)} to ${m(post.equity.end)}; net interest income ${m(post.equity.netInterestIncome)}, provisions ${m(post.equity.provision)}, operating costs ${m(post.equity.noninterestExpense)}, the rest ${m(post.equity.other)}.`);
    console.log(`  What went wrong: ${post.causes.map((entry) => `${entry.cause} ${m(entry.amount)}`).join(', ') || 'nothing the record names'}.`);
    console.log(`  Its record: ${post.timeline.map((entry) => `${engine.calendar.monthLabel(monthIndex(entry.month))} ${entry.event} ${entry.detail}`).join('; ')}.`);
  }
}
console.log(`${ran} months, ${alerts} alerts, ${(elapsed / ran).toFixed(2)} ms a month${args['no-check'] ? '' : ', every invariant checked'}.`);
if (alerts > 0) console.log(`Alerts, by kind (months): ${[...alertsByKind.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([kind, count]) => `${kind} ${count}`).join(', ')}.`);
if (state.industry && engine.industry) {
  const offers=state.industry.placements??[];
  if(args.industry)console.log('Capital outcomes',JSON.stringify({closures:state.industry.failures.map(x=>[x.bank,x.month,x.reason]),attempts:offers.length,
    denied:offers.filter(x=>!x.gross).map(x=>x.reason),initial:offers.filter(x=>x.filed===12).map(x=>[x.bank,x.gross]),
    failedIssuers:offers.filter(x=>x.gross&&Number(state.industry?.closed[x.bank])>=0).map(x=>x.bank)}));
  console.log("Industry placements (dollars)",JSON.stringify({attempts:offers.length,filled:offers.filter(o=>o.gross).length,partial:offers.filter(o=>o.gross&&o.gross<o.requested).length,gross:offers.reduce((n,o)=>n+o.gross,0),fees:offers.reduce((n,o)=>n+o.fee,0),issuers:new Set(offers.filter(o=>o.gross).map(o=>o.bank)).size,largest:offers.toSorted((a,b)=>b.gross-a.gross)[0]}));
  const market = args.industry ? engine.loanMarket(state) : null;
  if (market) {
    const m = (dollars: number) => `$${(dollars / 1e6).toFixed(1)}M`;
    const sum = (rows: typeof market.held) => rows.reduce((n, x) => n + x.own, 0);
    console.log(`The loan market: ${market.outstanding.titles} loans held by title with ${m(market.outstanding.balance)} owed on them; last month's trades: ${market.trades.map((x) => `${x.count} of ${x.book} (${m(x.face)} at ${(x.price * 100).toFixed(2)})`).join(', ') || 'none'}; ${market.listed.count} on offer to the bank (${m(market.listed.amount)}); it holds ${market.held.length} it bought (${m(sum(market.held))}) and has sold ${market.sold.length} other banks still hold.`);
    for (const x of market.results) console.log(`  ${x.side === 'buy' ? 'to buy' : 'to sell'} ${x.borrower} (${x.productName}): ${m(x.asked)} asked, ${m(x.filled)} filled${x.price === null ? '' : ` at ${(x.price * 100).toFixed(2)}`}, ${x.reason}`);
  }
  const totals = industryTotals(engine.industry, state.industry);
  console.log(`${totals.banks} other banks with $${(totals.assets / 1e12).toFixed(2)} trillion of assets, each checked every month.`);
}
if (state.markets && engine.markets) {
  const totals = marketTotals(engine.markets, state.markets);
  console.log(`${engine.markets.counties} county markets with $${(totals.deposits / 1e12).toFixed(2)} trillion of deposits among ${engine.markets.holders} holders, each checked every month.`);
}
const network = networkView(engine.catalog, engine.markets, state);
if (network && (network.counties.length > 1 || network.loanOffices > 0 || network.branches > 1)) {
  console.log(`Offices: ${network.branches} branches and ${network.loanOffices} loan production offices in ${network.states} state(s).`);
  for (const county of network.counties) console.log(`  ${county.label.padEnd(34)}${String(county.branches).padStart(3)} br${String(county.loanOffices).padStart(3)} lpo   deposits ${(county.deposits / 1e6).toFixed(1).padStart(8)}   loans ${(county.loans / 1e6).toFixed(1).padStart(8)}`);
}
if (state.franchise) console.log(`Rate survey of its counties: ${Object.keys(state.franchise.survey).sort().map((kind) => `${kind} ${(((state.franchise?.survey[kind] as number) ?? 0) * 100).toFixed(2)}%`).join(', ')}.`);
const workouts = engine.workouts(state).totals;
const thousands = (dollars: number) => `$${(dollars / 1e3).toFixed(0)}K`;
console.log(`Workouts: ${thousands(workouts.inForeclosure)} of loans in foreclosure, ${thousands(workouts.modified)} on modified terms, ${thousands(workouts.carrying)} of property held; nonperforming assets ${(workouts.nonperformingAssetsRatio * 100).toFixed(2)}% of loans and property.`);
{
  const sales = engine.loanSales(state);
  const programs = engine.programs(state);
  const parts = engine.participations(state);
  console.log(`Loan sales: $${(dealt.made / 1e6).toFixed(1)}M of mortgages made for sale, $${(dealt.sold / 1e6).toFixed(1)}M sold for a gain of ${thousands(dealt.gain)}; ${thousands(sales.totals.heldForSale)} held for sale; margin today ${(sales.market.margin * 1e4).toFixed(0)} bp.`);
  console.log(`Programs: ${programs.approvals.filter((approval) => approval.standing === 'held').map((approval) => approval.label).join(', ') || 'no approval'}; guarantors paid ${thousands(dealt.guaranteeFees)}; ${programs.programs.length} partner programs, $${(dealt.partnerLent / 1e6).toFixed(1)}M lent through them for ${thousands(dealt.partnerFees)} in fees (${thousands(programs.totals.feesNotExpensed)} not yet expensed).`);
  for (const program of programs.programs) console.log(`  ${program.name.padEnd(34)}${program.productName.padEnd(30)} lent $${(program.lent / 1e6).toFixed(1)}M; early defaults reported ${program.history.toFixed(2)}, seen ${program.seen === null ? 'none yet' : program.seen.toFixed(2)}`);
  console.log(`Participations: $${(dealt.bought / 1e6).toFixed(1)}M bought (${thousands(dealt.declined)} walked away from, ${thousands(dealt.diligence)} spent looking), $${(parts.bought.total / 1e6).toFixed(1)}M held; other banks hold ${thousands(parts.sold.othersHold)} of loans the bank services, for ${thousands(dealt.servicing)} in fees.`);
}
if (args.deposits) {
  const view = engine.deposits(state);
  console.log(`Deposits: $${(view.total / 1e6).toFixed(1)}M in ${view.accounts} accounts, $${(view.uninsured / 1e6).toFixed(1)}M of it uninsured (${((view.uninsuredShare ?? 0) * 100).toFixed(1)}%); ${((view.largeAccountShare ?? 0) * 100).toFixed(1)}% held by the two kinds of depositor with the largest accounts.`);
  for (const segment of view.segments) if (segment.balance > 0) console.log(`  ${segment.name.padEnd(38)}$${(segment.balance / 1e6).toFixed(1).padStart(7)}M ${(segment.share * 100).toFixed(1).padStart(5)}%  ${String(segment.accounts).padStart(6)} accounts  uninsured ${(segment.uninsuredShare * 100).toFixed(0)}%`);
  for (const product of view.products) if (product.balance > 0 || product.offered) console.log(`  ${product.id.padEnd(38)}$${(product.balance / 1e6).toFixed(1).padStart(7)}M${product.type === 'nib' ? '' : `  offers ${(product.rate * 100).toFixed(2)}%, pays ${(product.paid * 100).toFixed(2)}%`}${product.forRate > 0 ? `, $${(product.forRate / 1e6).toFixed(1)}M for the rate` : ''}${product.offered ? '' : '  (no longer offered)'}`);
  const raised = engine.wholesale(state);
  console.log(`Fees over the game: $${(fees.game.charges / 1e6).toFixed(2)}M of service charges (${view.fees.families.map((family) => `${family.name.toLowerCase()} ${family.presetInForce}`).join(', ')}), $${(fees.game.interchange / 1e6).toFixed(2)}M of interchange less $${(fees.game.cardCosts / 1e6).toFixed(2)}M of card costs, $${(fees.game.network / 1e3).toFixed(0)}K to the reciprocal network.`);
  console.log(`Raised in Treasury: $${(raised.wholesale / 1e6).toFixed(1)}M (${((raised.wholesaleShare ?? 0) * 100).toFixed(1)}% of deposits), $${(raised.brokered / 1e6).toFixed(1)}M of it brokered; securities worth $${((raised.collateral.availableForSale + raised.collateral.heldToMaturity) / 1e6).toFixed(1)}M, $${(raised.collateral.required / 1e6).toFixed(1)}M pledged for deposits; brokered deposits ${raised.brokeredAllowed ? 'open to the bank' : 'closed to the bank on its capital'}.`);
  console.log(`Over the game: $${(moved.broken / 1e6).toFixed(2)}M of certificates broken early for $${(moved.penalties / 1e3).toFixed(0)}K in penalties; $${(moved.shifted / 1e6).toFixed(2)}M moved between the bank's own kinds of account.`);
}
if (args.funding) {
  const view = engine.funding(state);
  const m = (dollars: number) => `$${(dollars / 1e6).toFixed(1)}M`;
  const k = (dollars: number) => `$${(dollars / 1e3).toFixed(0)}K`;
  console.log(`Funding: ${m(view.borrowed)} borrowed; securities worth ${m(view.collateral.securities)}, ${m(view.collateral.forDeposits)} held for deposits, ${m(view.collateral.forRepurchase + view.collateral.forAdvances + view.collateral.forDiscountWindow)} for lenders, ${m(view.collateral.free)} free; loans would secure ${m(view.collateral.loansAtHomeLoanBank)} at the Home Loan Bank and ${m(view.collateral.loansAtDiscountWindow)} at the discount window.`);
  console.log(`The waterfall, in the bank's order (what each could raise today): ${view.waterfall.map((step) => `${step.id}${step.use ? '' : ' (not used)'}${step.closed ? ` (closed: ${step.closed})` : ''} ${m(step.room)}${step.rate === null ? '' : ` at ${(step.rate * 100).toFixed(2)}%`}`).join('; ')}.`);
  console.log(`Limits: ${view.limits.map((limit) => `${limit.id} ${limit.value === null ? 'not judged yet' : limit.id === 'survivalDays' ? `${limit.value} days` : `${(limit.value * 100).toFixed(0)}%`} (${limit.floor ? 'at least' : 'at most'} ${limit.id === 'survivalDays' ? limit.limit : `${(limit.limit * 100).toFixed(0)}%`}${limit.breached ? ', OUTSIDE' : ''})`).join('; ')}. Estimates: liquidity coverage ${view.measures.liquidityCoverage === null ? 'n/a' : `${(view.measures.liquidityCoverage * 100).toFixed(0)}%`}, stable funding ${view.measures.stableFunding === null ? 'n/a' : `${(view.measures.stableFunding * 100).toFixed(0)}%`}.`);
  console.log(`Over the game: interest of ${k(funded.fedFunds)} on federal funds (${funded.monthsFedFunds} months), ${k(funded.advances)} on advances (${funded.monthsAdvances}), ${k(funded.repurchase)} on repurchase agreements (${funded.monthsRepurchase}) and ${k(funded.discountWindow)} at the discount window (${funded.monthsWindow}); ${k(funded.dividends)} of dividends on Home Loan Bank stock, ${k(funded.lent)} earned lending overnight; ${m(funded.certificates)} of brokered certificates sold by the waterfall.`);
}
if (args.securities) {
  const view = engine.securities(state);
  const m = (dollars: number) => `$${(dollars / 1e6).toFixed(1)}M`;
  const k = (dollars: number) => `$${(dollars / 1e3).toFixed(0)}K`;
  console.log(`Securities: ${m(view.totals.marketValue)} at market in ${view.lots.length} holdings; ${m(view.totals.pledged)} pledged, ${m(view.totals.freeToSell)} free to sell; spreads at ${view.spreadMultiple.toFixed(2)} times their rest.`);
  for (const c of view.classes) if (c.marketValue > 0) console.log(`  ${c.id.padEnd(16)}${m(c.availableForSale).padStart(9)} for sale${m(c.heldToMaturity).padStart(9)} held  ${(c.share * 100).toFixed(0).padStart(3)}%  yield ${(c.bookYield * 100).toFixed(2)}%  marked ${m(c.unrealized)}${c.allowed ? '' : '  (not allowed by the investment policy)'}`);
  console.log(`  New issues today: ${view.classes.map((c) => `${c.id} ${((c.quotes.at(-1)?.yield ?? 0) * 100).toFixed(2)}% at ${c.quotes.at(-1)?.maturityMonths ?? 0}m`).join(', ')}.`);
  console.log(`Investment policy: ${view.policy.limits.map((limit) => (limit.id === 'duration' ? `duration ${limit.value.toFixed(2)} years (at most ${limit.limit})` : `${limit.id.replace('sector.', '')} ${(limit.value * 100).toFixed(0)}% (at most ${(limit.limit * 100).toFixed(0)}%)`) + (limit.breached ? ' OUTSIDE' : '')).join('; ')}.`);
  console.log(`Over the game: pools repaid ${m(held.scheduled)} on schedule and ${m(held.prepaid)} ahead of it; ${k(held.exempt)} of interest exempt from federal tax; ${k(held.realized)} of gains less losses realized; ${m(held.transferred)} moved to held to maturity and ${m(held.reclassified)} out of it.`);
  if (view.allIn) console.log(`Marks before tax: ${m(view.allIn.availableForSaleGain)} on securities for sale, ${m(view.allIn.frozenGain)} frozen on those moved to held to maturity, ${m(view.allIn.heldToMaturityGain)} unrecorded on those held to maturity${view.allIn.hedgeGain !== 0 ? `, ${m(view.allIn.hedgeGain)} on cash-flow hedges` : ''}: ${(view.allIn.lossShareOfCapital * 100).toFixed(1)}% of common equity tier 1 after tax.`);
}
if (args['rate-risk']) {
  // The forecast's own figures too, where the bank is still open: a forecast on the consensus and on each scenario's economy.
  const view = engine.rateRisk(state, { dynamic: state.status === 'active' });
  const m = (dollars: number) => `${(dollars / 1e6).toFixed(1)}`;
  const share = (value: number | null | undefined, digits = 1) => (value === null || value === undefined ? 'n/a' : `${value >= 0 ? '+' : ''}${(value * 100).toFixed(digits)}%`);
  console.log(`Interest-rate risk. The gap report, $M: what reprices or comes due in each span (deposits without a term as the bank assumes of them).`);
  console.log(`  ${''.padEnd(22)}${'total'.padStart(8)}${view.buckets.map((bucket) => bucket.id.padStart(10)).join('')}`);
  for (const line of view.lines) if (line.amount > 0) console.log(`  ${line.id.padEnd(22)}${m(line.amount).padStart(8)}${line.byBucket.map((amount) => m(amount).padStart(10)).join('')}   at ${(line.rate * 100).toFixed(2)}%`);
  console.log(`  ${'gap'.padEnd(30)}${view.gap.gap.map((amount) => m(amount).padStart(10)).join('')}`);
  console.log(`  ${'cumulative, of assets'.padEnd(30)}${view.gap.cumulativeShare.map((value) => share(value, 0).padStart(10)).join('')}`);
  console.log(`  ${'the same by contract'.padEnd(30)}${view.gapByContract.cumulativeShare.map((value) => share(value, 0).padStart(10)).join('')}`);
  console.log(`  Not moved by rates: $${m(view.notSensitive.assets)}M of assets, $${m(view.notSensitive.liabilities)}M of liabilities; equity $${m(view.equity)}M.`);
  const spans = view.horizons.map((months) => `${months}m`);
  console.log(`Net interest income with the balance sheet held (${spans.join(', ')}), and the economic value of equity; then as the forecast has the bank grow:`);
  const closure = (path?: ForecastOutcome) => path?.failure ? `   closed in forecast month ${path.simulatedMonths} (${path.failure.reason})` : '';
  const dynamicBase = view.base.dynamic ? `   forecast ${view.base.dynamic.map((amount) => (amount === null ? 'closed' : `$${m(amount)}M`)).join(', ')}` : '';
  console.log(`  ${'rates unmoved'.padEnd(22)}${view.base.income.map((amount) => `$${m(amount)}M`).join(', ')}   value $${m(view.base.value)}M${dynamicBase}${closure(view.outcomes?.base)}`);
  for (const [i, scenario] of view.scenarios.entries()) console.log(`  ${scenario.id.padEnd(22)}${scenario.income.map((figure) => share(figure.changeShare).padStart(8)).join('')}   value ${(scenario.value ? share(scenario.value.changeShare) : 'n/a').padStart(7)}${scenario.dynamic ? `   forecast ${scenario.dynamic.map((figure) => (figure ? share(figure.changeShare) : 'n/a').padStart(8)).join('')}` : ''}${closure(view.outcomes?.moved[i])}`);
  console.log(`Limits over ${view.limitMonths} months${view.judged ? '' : ' (not judged yet)'}: ${view.limits.map((limit) => `${limit.id} ${share(limit.worst)} (no worse than -${(limit.limit * 100).toFixed(0)}%${limit.outside ? ', OUTSIDE' : ''})`).join('; ')}.`);
  const i = view.indicator;
  console.log(`Asset sensitivity: ${share(i.changeShare)} of a year's net interest income for ${i.scenario} ($${(i.change / 1e3).toFixed(0)}K); ${(i.loansWithinYear * 100).toFixed(0)}% of loans, ${(i.assetsWithinYear * 100).toFixed(0)}% of what earns and ${(i.liabilitiesWithinYear * 100).toFixed(0)}% of what costs reprice within a year; deposit betas average ${i.depositBeta.toFixed(2)}.`);
  const a = view.assumptions;
  console.log(`Deposits without a term: ${a.segments.filter((segment) => segment.balance > 0).map((segment) => `${segment.id} $${m(segment.balance)}M for ${segment.lifeYears.toFixed(1)} years, beta ${segment.betaRising.toFixed(2)}/${segment.betaFalling.toFixed(2)}`).join('; ') || 'none'}; $${m(a.rateMoney.balance)}M came for the rate.`);
  console.log(`  Assumed beta ${a.assumedBeta.toFixed(2)}, realized ${a.realizedBeta === null ? 'not yet measured' : a.realizedBeta.toFixed(2)}${a.betaOff ? ' (OFF)' : ''}; assumed to leave ${(a.assumedDecay * 100).toFixed(1)}% a year, ${a.realizedDecay === null ? 'not yet measured' : `${(a.realizedDecay * 100).toFixed(1)}% did`}${a.decayOff ? ' (OFF)' : ''}.`);
}
if (args.hedges) {
  const view = engine.hedges(state);
  const m = (dollars: number) => `$${(dollars / 1e6).toFixed(1)}M`;
  const k = (dollars: number) => `${dollars < 0 ? '-' : ''}$${(Math.abs(dollars) / 1e3).toFixed(0)}K`;
  const pct = (rate: number) => `${(rate * 100).toFixed(2)}%`;
  console.log(`Hedges: ${view.hedges.length} held, ${m(view.totals.notional)} of notional, worth ${k(view.totals.value)}; ${k(view.totals.collateral)} posted with the dealer at ${pct(view.totals.collateralRate)}; the index (${view.index.id}) at ${pct(view.index.rate)}; a dealer ${view.open ? `takes ${(view.dealerSpread * 1e4).toFixed(0)} bp a year` : 'will write the bank nothing new on its capital'}.`);
  for (const hedge of view.hedges) console.log(`  ${String(hedge.id).padStart(3)} ${hedge.instrument.padEnd(18)}${m(hedge.notional).padStart(8)} at ${pct(hedge.rate)}, ${hedge.monthsLeft} of ${hedge.termMonths} months left (to ${engine.calendar.monthLabel(monthIndex(hedge.endsMonth))}); worth ${k(hedge.value)}, ${k(hedge.closeValue)} if closed; paid ${k(hedge.settled)} last month${hedge.premium > 0 ? `; premium ${k(hedge.premium)}, ${k(hedge.premiumLeft)} not yet expensed` : ''}`);
  for (const entry of view.deferred) console.log(`      closed early (${entry.instrument}): ${k(entry.amount)} still to come into income over ${entry.monthsLeft} months`);
  console.log(`  What there is to hedge: ${view.items.map((item) => `${item.id} ${m(item.amount)} at ${pct(item.rate)}, ${m(item.hedged)} hedged${item.beyond ? ' (BEYOND IT)' : ''}`).join('; ')}.`);
  console.log(`  A dealer would write today: ${view.instruments.map((entry) => `${entry.id} ${entry.quotes.filter((quote) => quote.termMonths === 36 || quote.termMonths === 60).map((quote) => `${quote.termMonths}m ${pct(quote.rate)}${quote.premiumShare > 0 ? ` for ${pct(quote.premiumShare)}` : ''}`).join(', ')}`).join('; ')}.`);
  const g = hedged.game;
  console.log(`  Over the game: settled ${k(g.interest)}, premiums expensed ${k(g.premiums)}, ${k(g.closed)} brought by hedges closed early (${k(g.released)} of it in income so far), ${k(g.collateral)} of interest on what was posted.`);
  const forward = engine.loanSales(state).forward;
  console.log(`  Mortgages: ${(forward.share * 100).toFixed(0)}% of those made for sale are sold forward, at a cost of ${(forward.cost * 1e4).toFixed(1)} bp; ${m(g.delivered)} delivered over the game, ${k(g.forwardGain)} against the prices of the days they were sold; ${k(forward.sold)} sold forward now${forward.sold > 0 ? ` at ${(forward.price * 100).toFixed(2)}` : ''}.`);
}
if (args.runs) {
  const view = engine.runs(state);
  const m = (dollars: number) => `$${(dollars / 1e6).toFixed(1)}M`;
  const pct = (share: number) => `${(share * 100).toFixed(1)}%`;
  console.log(`Runs: the bank's run score is ${view.score.toFixed(2)} (${view.standing}): depositors are uneasy from ${view.watch}, a run may begin from ${view.threshold} and is certain at ${view.certain}; the chance of one next month is ${pct(view.chance)}.`);
  console.log(`  ${view.terms.map((term) => `${term.id} ${term.adds >= 0 ? '+' : ''}${term.adds.toFixed(2)} (${pct(term.measure)} of ${term.weight})`).join(', ')}.`);
  const t = view.traits;
  console.log(`  What depositors see: ${pct(t.uninsuredShare)} of deposits uninsured and unsecured (${m(view.exposed)}), equity ${pct(t.equityToAssets)} of assets by the books and ${pct(t.equityAllInToAssets)} all in, a year's losses ${pct(t.lossShareOfEquity)} of equity, accounts of $${Math.round(t.averageAccount).toLocaleString('en-US')} on average, ${pct(t.relationshipShare)} of deposits come with a relationship. The worst run would take ${m(view.worstFirstMonth)} in its first month.`);
  console.log(`  Over the game: run on in ${ranOn.months} months, ${m(ranOn.fled)} gone${view.run ? `; a run is under way (month ${view.run.months}, ${pct(view.run.rate)} of what is uninsured this month)` : ''}. Alarm ${view.alarmUnchecked.toFixed(2)}; the emergency facility is ${view.facility.open ? `open for ${view.facility.monthsLeft} more months` : 'closed'}.`);
  const others = view.otherBanks;
  if (others) {
    console.log(`  The other banks: ${ranOn.begunElsewhere} runs began over the game, ${ranOn.worstElsewhere} at once at the most; now ${others.running} being run on, ${others.uneasy} uneasy, ${others.onEmergency} kept open on emergency borrowing of $${(others.emergencyOwed / 1e9).toFixed(2)}B.`);
    for (const bank of others.largest) console.log(`    ${bank.name.padEnd(40)}deposits $${(bank.deposits / 1e9).toFixed(2)}B, ${pct(bank.uninsuredShare)} uninsured, score ${bank.score.toFixed(2)}${bank.months > 0 ? `, month ${bank.months} of a run, $${(bank.fled / 1e6).toFixed(0)}M gone last month` : ''}${bank.emergency > 0 ? `, $${(bank.emergency / 1e6).toFixed(0)}M of emergency borrowing` : ''}`);
  }
}
if (args.regulation) {
  const view = engine.capital(state);
  const sizes = engine.thresholds(state).industry;
  if (sizes) console.log('Other open banks by supervisory size (IDI thresholds)', JSON.stringify(sizes));
  const m = (dollars: number) => `$${(dollars / 1e6).toFixed(1)}M`;
  const groups = new Map<string, { exposure: number; weighted: number }>();
  for (const item of view.riskWeighted.items) {
    const entry = groups.get(item.group) ?? { exposure: 0, weighted: 0 };
    entry.exposure += item.exposure;
    entry.weighted += item.weighted;
    groups.set(item.group, entry);
  }
  console.log(`Capital at the end: CET1 ${m(view.components.cet1)}, tier 2 ${m(view.components.tier2)}, total ${m(view.components.totalCapital)}; risk-weighted assets ${m(view.riskWeighted.total)}: ${m(view.riskWeighted.onBalance)} on the balance sheet, ${m(view.riskWeighted.offBalance)} off it.`);
  console.log(`  By group (exposure, weighted): ${[...groups.entries()].map(([group, entry]) => `${group} ${m(entry.exposure)} ${m(entry.weighted)}`).join('; ')}.`);
  const exams = engine.supervision(state);
  if (exams.today) {
    const { figures, scores } = exams.today;
    console.log(`  An exam today would measure: ${EXAM_METRICS.filter((id) => figures[id] !== null).map((id) => `${id} ${(figures[id] as number).toFixed(3)} (${scores.metrics[id]?.toFixed(1)})`).join(', ')}; components ${CAMELS_COMPONENTS.map((id) => `${id} ${scores.components[id].toFixed(2)}`).join(', ')}; composite ${scores.composite.toFixed(2)}.`);
  }
  console.log(`  Reports: ${exams.history.map((entry) => `${engine.calendar.monthLabel(monthIndex(entry.month))} ${entry.ratings.composite}`).join(', ') || 'none'}.`);
  const label = (month: number | null) => (month === null ? '-' : engine.calendar.monthLabel(monthIndex(month)));
  const findings = [...exams.findings.met, ...exams.findings.standing];
  console.log(`  Findings: ${findings.map((finding) => `${finding.kind} (found ${label(finding.found)}, due ${label(finding.deadline)}, ${finding.status === 'met' ? `met ${label(finding.closed)}` : finding.status})`).join('; ') || 'none'}${exams.findings.wouldFind.length > 0 ? `; an exam today would find ${exams.findings.wouldFind.join(', ')}` : ''}.`);
  const programs = engine.compliance(state);
  const k = (dollars: number) => `$${(dollars / 1e3).toFixed(0)}K`;
  console.log(`  Compliance programs: ${programs.programs.map((entry) => `${entry.id} at ${entry.level.toFixed(2)}, standing ${entry.strength.toFixed(2)}, ${k(entry.cost)} a year (${k(entry.need)} called for, ${k(entry.fromPartners)} of it for partners)`).join('; ')}. Penalties: ${programs.penalties.map((entry) => `${entry.program} ${k(entry.amount)} in ${label(entry.month)}`).join(', ') || 'none'}.`);
  const c = programs.concentration;
  console.log(`  Concentration: construction ${c.construction.toFixed(2)} and commercial real estate ${c.commercialRealEstate.toFixed(2)} times total capital (guidance ${c.lines.construction} and ${c.lines.commercialRealEstate}, with growth of ${(c.lines.growth * 100).toFixed(0)}% over ${c.lines.growthQuarters} quarters; grown ${c.growth === null ? 'from nothing' : `${(c.growth * 100).toFixed(0)}%`}): ${c.past ? `PAST the guidance, heightened risk management ${k(c.stepUpCost)} a year` : 'within the guidance'}. Partners: ${programs.partners.programs} programs, ${m(programs.partners.lentYear)} sent in the last year against ${m(programs.partners.overseen)} overseen. Property past the limit ${m(programs.property.pastLimit)}, the oldest held ${programs.property.longestMonths} months of ${programs.property.limitMonths}. Allowance overlay ${(programs.allowance.overlay * 100).toFixed(0)}%${programs.allowance.buildRequired ? ' (a build required)' : ''}; capital all in ${programs.capitalAllIn.ratio === null ? 'n/a' : `${(programs.capitalAllIn.ratio * 100).toFixed(2)}%`} against ${(programs.capitalAllIn.line * 100).toFixed(0)}%.`);
  const enforced = engine.enforcement(state);
  console.log(`  Enforcement: ${enforced.history.map((entry) => `${entry.action} ${label(entry.month)} (${entry.reason})`).join(', ') || 'no action over the game'}${enforced.orderCapital ? `; the consent order requires leverage ${(enforced.orderCapital.leverage * 100).toFixed(0)}% and total capital ${(enforced.orderCapital.total * 100).toFixed(0)}%, ${enforced.orderCapital.met ? 'met' : 'NOT met'}` : ''}${enforced.restrictions.restorationSince !== null ? `; a capital restoration plan called for since ${label(enforced.restrictions.restorationSince)}` : ''}.`);
  if (enforced.industry) console.log(`  The other banks under public actions: ${enforced.industry.public.length}, with $${(enforced.industry.public.reduce((total, entry) => total + entry.assets, 0) / 1e9).toFixed(1)}B of assets; the largest ${enforced.industry.public.slice(0, 3).map((entry) => `${entry.name} (${entry.action}, $${(entry.assets / 1e9).toFixed(1)}B)`).join(', ') || 'none'}.`);
  const cra = engine.cra(state);
  const craLabel = (month: number | null) => (month === null ? '-' : engine.calendar.monthLabel(monthIndex(month)));
  console.log(`  CRA reports: ${cra.history.map((entry) => `${craLabel(entry.month)} ${entry.ratings.rating} as ${entry.size}`).join(', ') || 'none'}.`);
  if (cra.today) {
    const { figures, result } = cra.today;
    console.log(`  A CRA evaluation today (${cra.months} months of record, as ${result.size}) would measure: ${CRA_MEASURES.filter((id) => result.measures[id] !== undefined).map((id) => `${id} ${(figures[id] as number).toFixed(3)} (${result.measures[id]?.toFixed(1)})`).join(', ')}; tests ${Object.entries(result.tests).map(([test, score]) => `${test} ${score.toFixed(2)} (${result.testRatings[test as keyof typeof result.testRatings]})`).join(', ')}${result.points !== null ? `; ${result.points} points` : ''}; rating ${result.rating}.`);
  }
  console.log(`  CRA area: ${cra.area.map((county) => `${county.label} (${county.branches} branches, income ${county.relativeIncome === null ? 'n/a' : `${(county.relativeIncome * 100).toFixed(0)}%`} of its area's, ${(county.lowModerate * 100).toFixed(0)}% of households in low- and moderate-income geographies)`).join('; ')}${cra.outside.length > 0 ? `; outside it, lending from loan production offices in ${cra.outside.map((county) => county.label).join(', ')}` : ''}. Outreach ${cra.programs.outreach.toFixed(2)} (${k(cra.programs.outreachCost)} a year, lending reaching such neighborhoods and borrowers ${cra.programs.lean.toFixed(2)} times the market's), community development ${cra.programs.development.toFixed(2)} (${m(cra.programs.developmentHeld)} held, ${k(cra.programs.developmentCost)} a year).${cra.industry ? ` The other banks: ${CRA_RATINGS.map((id) => `${cra.industry?.[id]} ${id}`).join(', ')}.` : ''}`);
  const plan = engine.businessPlan(state);
  if (plan.approved) console.log(`  De novo plan, quarter by quarter (assets actual/planned, wholesale share): ${plan.quarters.map((quarter) => `${label(quarter.endsAt)} ${quarter.actual ? `${m(quarter.actual.assets)}/${m(quarter.planned.assets)} ${(quarter.actual.wholesale * 100).toFixed(0)}%${quarter.outside ? ' OUTSIDE' : ''}` : m(quarter.planned.assets)}`).join(', ')}; kinds of lending covered: ${plan.loanProducts.length} products${plan.partners ? ', partners' : ''}.`);
  const applied = engine.applications(state);
  console.log(`  Applications decided: ${applied.decided.map((entry) => `${entry.kind}${entry.label ? ` ${entry.label}` : ''} filed ${label(entry.filed)}, ${entry.granted ? 'granted' : 'REFUSED'} ${label(entry.decided)} at odds of ${(entry.odds * 100).toFixed(0)}%`).join('; ') || 'none'}${applied.pending.length > 0 ? `; pending: ${applied.pending.map((entry) => `${entry.kind} to ${label(entry.decides)}`).join(', ')}` : ''}. Today the odds of a branch ${(applied.kinds.branch.odds * 100).toFixed(0)}%, of membership of the Home Loan Bank ${(applied.kinds.homeLoanBank.odds * 100).toFixed(0)}%, of a charter conversion ${(applied.kinds.charter.odds * 100).toFixed(0)}% (the regulator reads composite ${applied.standing.composite ?? 'none'}, ${applied.standing.category}, CRA ${applied.standing.cra ?? 'none'}, action ${applied.standing.action}). Charter ${applied.charter.charter}, examined next by ${applied.charter.examiner}, $${(applied.charter.fees / 1e3).toFixed(0)}K of assessments a year${applied.charter.reserveStock ? `, Reserve Bank stock $${(applied.charter.reserveStock.held / 1e6).toFixed(2)}M paying ${(applied.charter.reserveStock.dividendRate * 100).toFixed(2)}%` : ''}; the discount window lends on ${applied.window} credit.`);
  const insured = engine.insurance(state);
  const priced = insured.today.priced;
  const bp = (value: number) => `${value.toFixed(2)} bp`;
  console.log(`  Deposit insurance: ${(insured.rate * 1e4).toFixed(2)} bp in force (${insured.pricing}${insured.riskCategory > 0 ? `, risk category ${insured.riskCategory}` : ''}${insured.newlyInsuredMonthsLeft !== null ? `, newly insured ${insured.newlyInsuredMonthsLeft} more months` : ''}); today ${priced.pricing}: ${Object.entries(priced.terms).map(([id, term]) => `${id} ${(term as number).toFixed(2)}`).join(', ') || 'by its risk category'}${priced.computed !== null ? `, computed ${priced.computed.toFixed(2)}` : ''}, initial ${bp(priced.initial)} within ${priced.bounds[0]} to ${priced.bounds[1]}, brokered ${bp(priced.brokeredAdjustment)}, unsecured debt -${bp(priced.unsecuredAdjustment)}, restoration ${bp(priced.restoration)}: ${bp(priced.total)}.`);
  if (insured.fund) console.log(`  The fund by quarter (balance, reserve ratio, assessments, income, costs): ${insured.fund.history.filter((_, i, all) => i % 4 === (all.length - 1) % 4).map((entry) => `${engine.calendar.monthLabel(monthIndex(entry.month))} $${(entry.balance / 1e9).toFixed(1)}B ${(entry.reserveRatio * 100).toFixed(3)}% +$${(entry.assessed / 1e9).toFixed(2)}B +$${(entry.income / 1e9).toFixed(2)}B -$${(entry.costs / 1e9).toFixed(2)}B`).join('; ')}. Banks by pricing: ${Object.entries(insured.fund.banksByPricing).map(([id, count]) => `${count} ${id}`).join(', ')}.`);
  const thresholds = engine.thresholds(state);
  console.log(`  Thresholds (assets $${(thresholds.assets / 1e6).toFixed(1)}M at the last quarter end): ${thresholds.thresholds.map((entry) => `${entry.id} $${entry.assets >= 1e9 ? `${(entry.assets / 1e9).toFixed(entry.assets >= 1e10 ? 0 : 3)}B` : `${(entry.assets / 1e6).toFixed(0)}M`} (${entry.basis}) ${entry.over ? 'OVER' : entry.crossed ? 'crossed, under now' : `${((entry.below ?? 0) * 100).toFixed(0)}% under`}, $${(entry.oneTime / 1e3).toFixed(0)}K once and $${(entry.yearly / 1e3).toFixed(0)}K a year`).join('; ')}${thresholds.bunching ? `. The other banks slowing just under: ${thresholds.bunching.map((entry) => `${entry.id} ${entry.banks}`).join(', ')}` : ''}.`);
  const failed = engine.failures(state);
  if (failed) {
    console.log(`  Failures: ${failed.closed} banks closed (${Object.entries(failed.byKind).map(([kind, count]) => `${count} ${kind}`).join(', ')}), by year of the game ${failed.byYear.map((entry) => `${entry.year + 1}: ${entry.banks} ($${(entry.assets / 1e9).toFixed(1)}B, cost $${(entry.cost / 1e6).toFixed(0)}M)`).join(', ') || 'none'}. The latest: ${failed.latest.slice(0, 5).map((entry) => `${entry.name}, ${label(entry.month)}, ${entry.reason}, ${entry.kind}${entry.buyer ? ` to ${entry.buyer.name}` : ''}${entry.lossShare ? ' with loss share' : ''}, $${(entry.assets / 1e6).toFixed(0)}M of assets, cost $${(entry.cost / 1e6).toFixed(1)}M (a payoff $${(entry.payoffCost / 1e6).toFixed(1)}M)`).join('; ') || 'none'}.`);
  }
  console.log(`  Leverage framework ${view.cblr.elected ? 'elected' : 'not elected'} (${view.cblr.status}): assets ${view.cblr.tests.assets.pass ? 'under' : 'over'} the limit, unused commitments ${(view.cblr.tests.offBalance.value * 100).toFixed(1)}% of assets (no more than ${(view.cblr.tests.offBalance.limit * 100).toFixed(0)}%), trading ${(view.cblr.tests.trading.value * 100).toFixed(1)}% (no more than ${(view.cblr.tests.trading.limit * 100).toFixed(0)}%), leverage ${(view.cblr.tests.leverage.value * 100).toFixed(2)}% (over ${(view.cblr.tests.leverage.limit * 100).toFixed(0)}%, grace over ${(view.cblr.tests.leverage.grace * 100).toFixed(0)}%). Targets: ${view.targets.byTarget.map((entry) => `${entry.id} ${(entry.ratio * 100).toFixed(2)}% against ${(entry.target * 100).toFixed(2)}% (room ${m(entry.room)})`).join(', ')}.`);
}
if (args.credit) {
  console.log(`Credit over the game: ${creditLine(tallies.game)}.`);
  if (tallies.seasoned.months > 0) console.log(`Credit from the bank's fourth year on: ${creditLine(tallies.seasoned)}.`);
}
if (args.digest) {
  // Where the treasury's policies stand as the game ends: what each rule works to, and what it would do if the coming month were decided now.
  const { modes, policies, securitiesPolicy } = decisionsView(engine.catalog, state, engine.policySignals(state));
  const pct = (share: number, digits = 0) => `${(share * 100).toFixed(digits)}%`;
  const m = (cents: number) => `$${(cents / 1e8).toFixed(1)}M`;
  const d = policies.depositPricing;
  console.log(`Policies of the treasury as the game ends (deposit pricing ${modes.depositPricing}, funding ${modes.funding}, securities ${modes.securities}, interest-rate risk ${modes.rateRisk}, mortgage sales ${modes.mortgageSales}):`);
  console.log(`  Deposits: ${Object.entries(d.posture).map(([kind, posture]) => `${kind} at ${posture}`).join(', ')}; what funding adds is paid on ${d.newMoneyOnly ? `new money alone, for ${d.newMoneyMonths} months` : 'every balance'}.${Object.keys(d.market).length > 0 ? ` Its markets: ${Object.entries(d.market).map(([kind, range]) => `${kind} ${pct(range.p10, 2)} / ${pct(range.median, 2)} / ${pct(range.p90, 2)} (by balances ${pct(range.surveyed, 2)})`).join('; ')}.` : ''}`);
  const f = policies.funding;
  const calls = f.calls;
  console.log(`  Funding: the rule ${f.inForce.rule.joinHomeLoanBank ? 'joins' : 'does not join'} the Home Loan Bank, ${f.inForce.rule.useNetwork ? 'uses' : 'does not use'} the reciprocal network and ${f.inForce.rule.bidForPublicFunds ? 'bids' : 'does not bid'} for public funds; lending is ${f.inForce.limitsBind ? 'held to the board’s limits' : 'not held to the board’s limits'}.${calls ? ` Now it would ${calls.why === null ? 'do nothing' : [calls.join ? 'join the Home Loan Bank' : '', calls.network ? 'join the network' : '', calls.advance > 0 ? `take an advance of ${m(calls.advance)}` : '', calls.certificates > 0 ? `sell ${m(calls.certificates)} of certificates for ${calls.certificateMonths} months` : ''].filter((part) => part !== '').join(', ') + ` (${calls.why})`}.` : ''}`);
  console.log(`  Securities: the rule holds no more than ${pct(securitiesPolicy.targetShareOfAssets)} of assets in securities and ${pct(securitiesPolicy.heldToMaturityShare)} of them to maturity${policies.securities.heldToPolicy ? ', inside the investment policy' : '; it is not in use'}.`);
  const r = policies.rateRisk;
  const call = r.call;
  console.log(`  Interest-rate risk: the rule hedges ${pct(r.inForce.hedgeBand.low)} to ${pct(r.inForce.hedgeBand.high)} of what there is to hedge with swaps of ${r.inForce.swapMonths} months, reviewed every ${r.everyMonths} months (next in ${r.nextReviewInMonths}).${call ? ` Now it would ${call.why === null ? 'do nothing' : `${call.open ? `write a ${call.open.instrument} of ${m(call.open.notional)}` : `close ${call.close.length} swap(s)`} (${call.why}${call.item ? `: ${call.item}` : ''})`}.` : ''}`);
  console.log(`  Mortgages: ${pct(policies.mortgageSales.forwardShareInForce)} of those made for sale are sold forward.`);
  // The growth gate (10 §4.5) and the compliance rule (10 §12).
  const g = policies.lending.gate;
  const room = g.capitalRoom;
  console.log(`  Growth gate (loan pricing ${modes.loanPricing}): ${g.inForce ? `new loans held to ${pct(g.inForce.concentrationCap)} of the guidance on construction and commercial real estate, and to the bank's capital targets` : 'none: the bank lends as far as its money goes'}. It stands at ${pct(g.construction)} of the guidance on construction and ${pct(g.commercialRealEstate)} on commercial real estate${room ? `; it could grow ${m(room.leverage)} of average assets before its leverage target binds, and ${m(Math.min(room.cet1, room.total))} of risk-weighted assets before a risk-based one does` : ''}.`);
  const c = policies.compliance;
  const raised = Object.entries(c.programs).filter(([, program]) => program.call !== 'none');
  console.log(`  Compliance (${modes.compliance}): ${c.inForce ? `the rule ${c.inForce.restorePrograms ? 'restores' : 'does not restore'} a program under the standard, ${c.inForce.coverPartners ? 'covers' : 'does not cover'} lending through partners, to at most ${c.inForce.most}` : 'run by hand'}. Programs: ${Object.entries(c.programs).map(([id, program]) => `${id} ${program.inForce.toFixed(2)} (standing ${program.strength.toFixed(2)})`).join(', ')}${raised.length > 0 ? `; raised: ${raised.map(([id, program]) => `${id} (${program.call})`).join(', ')}` : ''}.`);
  // Phase 7's areas (26 §2): staffing, fees, marketing, the branch network, technology and the back office.
  const st = policies.staffing;
  console.log(`  Staffing (${modes.staffing}): ${st.inForce ? `${st.inForce.leanWhileLosing ? 'every function but lending runs lean while the bank loses money past its de novo period' : 'no rule on losses'}; now ${st.lean ? 'lean' : 'at its postures'}` : 'run by hand'} (the last year ${st.yearIncome === null ? '-' : m(st.yearIncome)}). Postures in force: ${Object.entries(st.postures).map(([id, entry]) => `${id} ${entry.inForce}`).join(', ')}.`);
  const fe = policies.fees;
  console.log(`  Fees (${modes.fees}): ${fe.inForce ? `a floor of ${fe.inForce.floor} on satisfaction, reviewed every ${fe.everyMonths} months (next in ${fe.nextReviewInMonths})` : 'run by hand'}; ${Object.entries(fe.families).map(([id, family]) => `${id} ${family.inForce} (own ${family.own}, cut ${family.cut}; ${family.score} ${family.standing.toFixed(1)})`).join(', ')}.`);
  const mk = policies.marketing;
  console.log(`  Marketing (${modes.marketing}): ${mk.inForce ? `a ceiling of ${mk.inForce.paybackCeiling} months on payback at the margin, last month ${mk.payback === null ? '-' : `${mk.payback.toFixed(1)} months`}` : 'run by hand'}; budget ${pct(mk.budget.inForce, 3)} of assets (own ${pct(mk.budget.own, 3)}, ${pct(mk.budget.share)} of the budget set); weights ${Object.entries(mk.weights).filter(([, weight]) => weight !== 1).map(([target, weight]) => `${target} x${weight.toFixed(2)}`).join(', ') || 'as the emphasis'}${mk.refreshes.length > 0 ? `; would refresh ${mk.refreshes.join(', ')}` : ''}.`);
  const nw = policies.branchNetwork;
  console.log(`  Branch network (${modes.branchNetwork}): ${nw.inForce ? `branches open ${nw.openMonths} months flagged under $${(nw.inForce.minimumContribution / 1e3).toFixed(0)}K a year, every ${nw.everyMonths} months; offices remodelled under ${pct(nw.inForce.remodelAt)} of new${nw.remodels.length > 0 ? ` (would remodel ${nw.remodels.join(', ')})` : ''}` : 'run by hand'}; the head office grows by ${nw.headOffice.inForce === 'lease' ? 'lease' : 'nothing (held)'}.`);
  const te = policies.technology;
  console.log(`  Technology (${modes.technology}): ${te.inForce ? `refresh ${te.inForce.refresh}, sourcing ${te.inForce.sourcing}${te.refreshes.length > 0 ? `; would refresh ${te.refreshes.join(', ')}` : ''}${te.order ? `; would order ${te.order.kind === 'tier' ? `${te.order.platform} on ${te.order.tier}` : te.order.upgrade} (past $${(te.order.size / 1e6).toFixed(0)}M)` : ''}` : 'run by hand'}; assets $${(te.assets / 1e6).toFixed(1)}M of the opening's dollars; back office ${Object.entries(te.backOffice).map(([fn, entry]) => `${fn} ${entry.inForce} (in-house ${entry.inHouse.toFixed(2)} against ${entry.vendor.toFixed(2)})`).join(', ')}.`);
  console.log('Done by policies and department heads, by area, control and reason (times):');
  for (const [key, count] of [...digest.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) console.log(`  ${key}: ${count}`);
}
if(args.profitability){
  const span=args.span;
  if(span!=="month"&&span!=="quarter"&&span!=="year"&&span!=="ytd"&&span!=="trailing")fail("Unknown profitability span");
  const to=args.through===undefined?state.meta.monthIndex-1:atLeast("through",args.through,0);
  console.log("Business health (cents)",JSON.stringify(engine.profitability(state,{span,to})));
}
if (args.statements) {
  const scope = args.statements;
  const span = args.span;
  if (scope !== 'bank' && scope !== 'parent' && scope !== 'consolidated' && scope !== 'company') fail('unknown statement scope');
  if (span !== 'month' && span !== 'quarter' && span !== "year" && span !== "ytd" && span !== "trailing") fail('unknown statement span');
  const to = args.through === undefined ? state.meta.monthIndex - 1 : atLeast('through', args.through, 0);
  console.log('Statements (cents)', JSON.stringify(engine.statements(state, { scope, span, to })));
}
if(args.valuation)console.log("Private valuation",JSON.stringify(engine.valuation(state)));
if(args.valuation)console.log("Valuation timing",profileValuation(engine,state));
if(args.access){
  const view=engine.common(state);
  console.log('Public access (cents)',JSON.stringify({rules:view.rules,listing:state.organization.listing,
    holders:view.count,eligibility:view.eligibility,history:view.access}));
}
if(args.planning)console.log('Capital plan (cents)',JSON.stringify(engine.capitalPlanning(state)));
if(args.trading||disclosures.length)console.log('Public trading (cents)',JSON.stringify(engine.trading(state)));
if(args.private||commonOrders.length)console.log('Common capital (cents)',JSON.stringify(engine.common(state)));
if(args.instruments||instrumentOrders.length)console.log('Instruments (cents)',JSON.stringify(engine.instruments(state)));
if(args.ratings||ratingOrders.length) console.log('Ratings (cents)',JSON.stringify(engine.ratings(state)),state.industry?industrySummary(state.industry):null);
if (args.distributions || dividends.length) console.log('Distributions (cents)',JSON.stringify(engine.distributions(state)));
if (args.governance) console.log('Governance (cents)', JSON.stringify(engine.governance(state)));
if (state.status === 'removed') console.log('CEO removed by the board in month ' + state.governance.removed);
if (args.organization || fed.length) console.log('Organization (books in cents)', JSON.stringify(engine.organization(state)));
console.log(`State hash ${engine.hash(state)}`);
let saved: Uint8Array | null = null;
if (args.save) {
  const began = performance.now();
  const bytes = engine.save(state);
  const packed = performance.now() - began;
  writeFileSync(args.save, bytes);
  const reopened = performance.now();
  engine.load(bytes);
  console.log(`Saved ${args.save} (${(bytes.length / 1024).toFixed(0)} KB) in ${packed.toFixed(0)} ms; it opens in ${(performance.now() - reopened).toFixed(0)} ms.`);
  saved = bytes;
}
if (profitQuarter.months === 3 || args.profit) {
  // The owner's check (game.json, profit): net income in the quarter that ends in the game's 36th month.
  const end = engine.calendar.monthLabel(monthIndex(gameConfig.profit.byMonth - 1));
  if (profitQuarter.months === 3) console.log(`Net income in the quarter to ${end}, the game's month ${gameConfig.profit.byMonth}: $${(profitQuarter.income / 1e6).toFixed(2)}M${profitQuarter.income > 0 ? '' : ', no profit'}.`);
  if (args.profit && profitQuarter.months < 3) fail(`the game did not play the quarter to ${end}, which --profit checks`);
  if (args.profit && !(profitQuarter.income > 0)) fail(`no profit in the quarter to ${end}`);
}
if (args.checkpoints && !args.budgets) {
  const bytes = engine.save(state);
  console.log(`Compressed save: ${bytes.length} bytes`);
  if (bytes.length > gameConfig.budgets.saveBytes) fail('over budget: compressed save');
}
if (args.budgets) {
  // The game as it ends, against the budgets of game.json: a forecast, a preview of a change as the app makes one, a month and the save.
  // At a stage each timed figure is held to its budget times the stage's allowance; with --strict (a phase's acceptance) to the budget itself, over more runs (the owner, 2026-12-12). The save is held to its budget either way.
  const { budgets } = gameConfig;
  const strict = args.strict;
  const allowance = strict ? 1 : budgets.stageAllowance;
  const runs = strict ? budgets.acceptanceRuns : budgets.stageRuns;
  const middle = (times: number[]): number => [...times].sort((a, b) => a - b)[Math.floor(times.length / 2)] as number;
  const timed = (run: () => void): number => {
    run();
    const times: number[] = [];
    for (let i = 0; i < runs; i++) {
      const began = performance.now();
      run();
      times.push(performance.now() - began);
    }
    if (strict) console.log('  Samples (ms):', times.map(t => t.toFixed(2)).join(', '));
    return middle(times);
  };
  const over: string[] = [];
  const line = (what: string, measured: number, budget: number, unit: string, digits: number, held = budget) => {
    const ceiling = held !== budget ? `, held to ${held.toFixed(digits)} ${unit} at a stage` : '';
    console.log(`  ${what.padEnd(58)}${measured.toFixed(digits).padStart(8)} ${unit}   budget ${budget.toFixed(digits)} ${unit}${ceiling}${measured > held ? '   OVER' : ''}`);
    if (measured > held) over.push(what);
  };
  console.log(`Budgets (game.json), on the game as it ends, ${strict ? `as at a phase's acceptance: forecast and preview each the middle of ${runs} runs` : `as at a stage: forecast and preview each the middle of ${runs} runs, held to ${budgets.stageAllowance} times its budget`}:`);
  line('Slowest quarter-end month', worstQuarter, budgets.quarterEndMs, 'ms', 0, budgets.quarterEndMs * allowance);
  line('Mean month, every bank and county market', elapsed / ran, budgets.monthMs, 'ms', 0, budgets.monthMs * allowance);
  if (state.status === 'active') {
    const months = state.macro ? Math.min(budgets.forecastMonths, outlookConfig.pathMonths) : budgets.forecastMonths;
    line(`A forecast of ${months} months`, timed(() => engine.forecast(state, { months })), budgets.forecastMs, 'ms', 0, budgets.forecastMs * allowance);
    // What the app does when a control moves: a copy of the game with the change, and a forecast of each (apps/web engine/host.ts, previewImpact).
    const other = policiesConfig.lending.appetites.find((_, at) => at !== state.settings.lendingPolicy.appetite)?.id ?? '';
    const held = engine.forecastState(state);
    line(`A preview of a change (two forecasts of ${budgets.previewMonths} months)`, timed(() => {
      const copy = structuredClone(held);
      if (!engine.submitDecisions(copy, { lendingPolicy: { appetite: other } }).ok) fail('the change to preview was refused');
      const request = { months: budgets.previewMonths };
      impactBetween(engine.forecast(held, request), engine.forecast(copy, request));
    }), budgets.previewMs, 'ms', 0, budgets.previewMs * allowance);
  } else {
    console.log('  The bank has failed: there is nothing to forecast.');
  }
  saved ??= engine.save(state);
  if (args.checkpoints) console.log(`Compressed save: ${saved.length} bytes`);
  line(`The save after ${ran} months`, saved.length / 1e6, budgets.saveBytes / 1e6, 'MB', 1);
  if (over.length > 0) fail(`over budget: ${over.join('; ')}`);
}
