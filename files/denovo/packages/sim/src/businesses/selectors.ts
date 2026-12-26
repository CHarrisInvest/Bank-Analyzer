import { interrupted } from '../shocks/interrupted';
import {inventory as swapInventory,registration} from './swap-book';
import {volumes} from './swaps';
import {bankerStanding,bookOf,engagementsOf,offersOf,team,capitalOf,type Desk as UnderwritingDesk} from './capital-markets';
import {closing,isBanking} from './investment-bank';
import {insurerBars,insurerTeam,overdueTax,seizedAt,type Desk as InsurerDesk} from './insurer';
import {heldForPolicyholders,netStorm,standingOf} from './insurer-capital';
import {insurerValuation,studyInsurer} from './insurer-economics';
import {bears,estimate,factorOf,policiesOf,sum,ticketOf} from './insurer-book';
import {inForce,labelOf} from './insurer-cover';
import {bondMarket,floatOf,valueOf,yieldsOf} from './insurer-float';
import {appointable,asReported,grossAndNet,premiumByCounty,ratios,yearlyCost,type Book,type Work} from './insurer-policies';
import {processingLine} from '@denovo/config';
import {ownerFree,servicesAhead,servicesBehind,servicesCeiling,servicesOwed} from './data-services';
import {servicesQuote,servicesView} from './data-services-economics';
import {underwritingValuation} from './capital-markets-economics';
import {communityView} from './community-view';
import {dividendRoom,earmarked,wanting} from './community';
import {costAt,deskAt,owedBefore,woundDown} from './companies';
import {homeBar,mostAtOnce} from './settle';
import {closersOf,dividendCeiling,dueOf,owedAt,titleCompanyBars,type Desk as TitleCompanyDesk} from './title-company';
import {openFiles,sum as total} from './title-company-book';
import {studyTitleCompany,titleValuation} from './title-company-economics';
import {allotment,feeOf,permits} from './capital-markets-book';
import {retainedPieces,purchaseProposals,purchaseBounds,governingDesk} from './syndications';
import {syndicationRoutes,syndicationValuation} from './syndication-routes';
import {held} from './syndication-book';
import {inventory} from './trust-inventory';
import {pools} from './trust-pool';
import {shortLaunch} from './powers';
import {equipmentLines} from '@denovo/config';
import {leaseQuote,leaseCurves,installation} from './lease-economics';
import {agencyBars,appointments,licenseExpiry} from './agency';
import {brokerProgram,type BusinessCase} from '@denovo/config';
import {dealerStanding,isDealer} from './dealer';
import {commissioning} from './brokerage';
import {providerDue,wealthBars} from './wealth';
import {totalAssets} from '../bank/measures';
import {CUSTOMER_KINDS} from '@denovo/config';
import {allocate,unpack} from './profit';
import {indication} from './economics';
import {sweep} from './sba-economics';
import {servicingEconomics,servicingQuote} from './servicing-economics';
import { mortgageQuote } from './mortgage-economics';
import type { MarketModel } from '../markets/model';
import { acquisition, deskEconomics, templateQuote } from './economics';
import { loanTotals } from '../kernels/loan-kernels';
import type { Catalog } from '../bank/catalog';
import { titledLoans } from '../bank/loan-book';
import type { GameState } from '../game/state';
import type { RegionalModel } from '../regional/model';
import { exposure, liquidity, powers, profile, readiness } from './powers';
import { standing } from './standing';

import { leafOf, type ChartOfAccounts } from '../accounting/coa';
import { periodRecord, type Ledger } from '../accounting/ledger';
import { cents } from '../core/money';

export interface MortgageAccounts {
  cash: string;
  principal: string;
  right: string;
  gain: string;
  commission: string;
  fee: string;
}

/** The isolated fixture has one loan and no tax. Read posted balances, never re-price the sale. */
export function mortgageClose(
  chart: ChartOfAccounts,
  ledger: Ledger,
  accounts: MortgageAccounts,
  month: number,
) {
  const { closing, activity, netIncome } = periodRecord(ledger, month);
  const at = (key: keyof MortgageAccounts) => leafOf(chart, accounts[key]);
  return {
    month,
    cash: cents(closing[at('cash')] as number),
    held: cents(closing[at('principal')] as number),
    right: cents(closing[at('right')] as number),
    commission: cents(activity[at('commission')] as number),
    gain: cents(-(activity[at('gain')] as number)),
    netServicing: cents(-(activity[at('fee')] as number)),
    pretax: netIncome,
  };
}

/** What a stopped company lacks, what its owner may bring in one order, and what follows if it never comes: nobody closes it but the player. */
function supportFor(c: Catalog, s: GameState, b: BusinessCase, lacks: number) {
  const { bar, floor, board, cash } = mostAtOnce(c, s, b), cost = costAt(s.entityBooks, b.id);
  return { lacks, board, cash, monthly: cost, note: !lacks ? '' :
    (b.status === 'suspended' ? 'It cannot start again until what it lacks is paid. ' : 'It cannot finish winding down until what it owes is paid. ') +
    (bar ? 'The board lets nothing go in now: ' + bar + '. ' : lacks > board ? 'That is more than the board allows in one order' + (cost >= board ? ', and each month costs it as much again: it is too large for its owner, and can only be closed. ' : ', so it takes several, one a month. ') : '') +
    (floor && lacks > cash ? (cash ? 'The bank can spare only part of that' : 'The bank can spare nothing') + ' now: its liquid assets may not fall under the floor its board sets. ' : '') +
    (b.status === 'suspended' ? 'Nobody closes it for you: until it is given capital or closed, its unpaid bills grow with each month’s costs, all of it the group’s loss.' : '') };
}

function subsidiary(c: Catalog, s: GameState, id: number, markets?: MarketModel | null) {
  const x = s.entityBooks?.children.find((x) => x.scope === id);
  if (!x) return null;
  const row = x.history.at(-1);
  const cash = Number(x.ledger.balances[leafOf(c.chart, c.roles.cash)]);
  const due = row?.order?.action === 'advance' ? row.order.amount : 0;
  const retained = -Number(x.ledger.balances[c.chart.retainedEarnings]);
  // A title company also holds what is the title insurer's and what its mistakes will cost; a processor's debts are beside it.
  const month = s.meta.monthIndex, b = s.businesses.cases.find((x) => x.id === id);
  const unpaid = b?.terms.titleCompany ? owedAt(s.entityBooks, id, month - 1) : b?.terms.dataServices ? 0 : deskAt(s.entityBooks, id)?.history.at(-1)?.unpaid ?? 0;
  const processing = servicesOwed(s.entityBooks, id, s.meta.monthIndex - 1);
  const available = Math.max(0, cash - x.tax.payable - due - unpaid - processing - (row?.collateral ?? 0) - heldForPolicyholders(c, x.ledger.balances) - earmarked(s.entityBooks, id));
  const community = s.businesses.cases.some(b=>b.id===id&&b.terms.community);
  const closings = s.businesses.cases.find((b) => b.id === id && b.terms.titleCompany);
  const company = standingOf(c, s.entityBooks, id), margin = s.entityBooks?.insurers?.find((d) => d.id === id)?.policy.margin ?? 1;
  // A processor's room allows for the month ahead, once the markets are there to price its people by.
  const processor = s.businesses.cases.find((b) => b.id === id && b.terms.dataServices), served = s.entityBooks?.dataServices?.find((d) => d.id === id);
  // An insurer pays out only what is over the player's own margin on its required minimum.
  const spare = company?.required ? Math.max(0, company.surplus - Math.ceil(margin * company.required)) : Infinity;
  const seized = seizedAt(s, id) !== undefined, wound = !!b && !seized && woundDown(s, b, month);
  // At work it needs its cash for the month ahead first: as much as the last one cost where the line has no closer reckoning of its own.
  const ahead = b?.status === 'effective' ? costAt(s.entityBooks, id) : 0;
  // A company that has wound down gives back all it has; a broker-dealer at work, nothing.
  const spareNow = community ? dividendRoom(c, s, id) : closings ? dividendCeiling(c, s, closings) : processor ? servicesCeiling(c, s, processor, served && markets !== undefined ? servicesAhead({ catalog: c, markets }, s, served) : 0) :
    !b || seized || b.pending || x.since >= month ? 0 : wound ? available : b.status !== 'effective' || isDealer(b.terms) ? 0 : Math.max(0, Math.min(available - ahead, retained, spare - ahead));
  const homeBound = spareNow > 0 && b ? homeBar(c, s, b) : '';
  const why = seized ? 'Its state has taken it over: nothing comes home.' : b?.status === 'runoff' && !wound ? 'It is winding down. What is left goes home once nobody is served, nothing is owed and its people are paid off.' :
    b?.status === 'suspended' ? 'It is suspended: it keeps its cash until it starts again or has wound down.' : isDealer(b?.terms) && !wound ? 'A broker-dealer at work keeps its capital.' :
    x.since >= month ? 'It was formed this month.' : wound ? '' : 'It has no earnings kept that the month ahead does not need.';
  const support = b && !seized && ['suspended', 'runoff'].includes(b.status) && !wound ? supportFor(c, s, b, community ? wanting(c, s, id) : closings ? dueOf(s, id, month) : owedBefore(s, id, month)) : null;
  return {
    cash,
    available,
    due,
    retained,
    // The most an order signed now can send home, to the cent; why that is nothing; and what waits in the company meanwhile.
    distributionCeiling: homeBound ? 0 : spareNow,
    distributionBar: spareNow ? homeBound : why,
    waiting: homeBound ? spareNow : 0,
    support,
    id: x.id,
    owner: x.owner,
    since: x.since,
    kind: x.kind,
    committed: x.committed,
    income: x.ledger.periods.at(-1)?.netIncome,
    loss: x.tax.nol,
    reserve: x.tax.valuationAllowance,
    capital: row?.capital,
    fee: row?.fee,
    collateral: row?.collateral,
    order: row?.order,
  };
}

const BANKING = 'Clients ask each month for one of four things and wait one month for an answer. They are outside companies: the desk never works for the bank, its holding company or their subsidiaries, and none of what it does changes their own shares, debt or acquisitions. Bonds and shares are a firm commitment: the desk buys the whole issue with its own cash at the price of the last close, sells what investors take and carries the rest at market, where it loses value when rates or spreads rise or share prices fall. Now and then a company fails while the desk still holds its securities: its bonds are then worth 40 cents on the dollar and its shares nothing. A placement finds investors for a company’s debt: the desk buys nothing, lends nothing and is paid for what it places, and nothing if the client finds less than half and withdraws. A sale of a company takes half a year to a year, ties up part of the team, and pays 1% to 3% of the price only if it closes; some never do. Closing costs are spent either way. Municipal issues need the municipal dealer’s registration. Before it signs, the subsidiary must have its minimum net capital left after a haircut on everything it holds and has signed for: 7% of bonds and 15% of shares. If its net capital falls under the minimum it takes no new work until it is given capital and restarted. For the same reason it neither borrows from the bank nor pays out. It needs a financial holding company in good standing, and a loss of that standing stops new work while what is signed is seen through. The team is paid with a mandate or without one. A lift-out brings a signed team and no clients. A policy or a department head signs commitments only inside the largest commitment, the inventory limit and the least fee set here, shares only where they are included, and placements and advice only where those are. One issue may take a quarter of the subsidiary’s own equity, and all of them half. Size advice locks nothing. To close the business, stop its intake: what is held is sold, sales in hand are seen out, the team is paid three months’ severance once, and what the subsidiary has left can then be sent back to the holding company on a new order. Forecasts bring no new clients and no failures, and close a sale where that is likelier than not.';
/** Catalog 32 as the player sees it: four kinds of mandate, sales of companies in hand, and the net capital that carries the rest. */
function bankingView(c: Catalog, s: GameState, b: BusinessCase, d: UnderwritingDesk | undefined) {
  const q = c.config.investmentBank, { route, line } = b.terms, partner = route.mode === 'partner', share = partner ? route.bankShare : 1;
  const current = d?.history.at(-1);
  return {
    current, policy: d?.policy, expires: d?.expires, positions: d ? bookOf(d) : [],
    offers: (d ? offersOf(d) : []).map((x) => { const n = allotment(c, x, share); return { ...x, client: 'Client ' + x.issuer, allotment: n, fee: feeOf(c, x, n, partner), permitted: permits(c, line, x.kind, x.security, true) }; }),
    // What each sale would pay, and the chance the last close gives it.
    engagements: (d ? engagementsOf(d) : []).map((x) => ({ ...x, client: 'Client ' + x.issuer, fee: feeOf(c, { kind: 'advice', security: 'company', spread: x.spread }, x.par, partner), chance: current ? closing(c, current.rates, x.index) : null })),
    netCapital: bankerStanding(c, s, b), team: team(c, partner, d?.seats ?? 0, line), limits: q.limits, capital: d ? capitalOf(c, s, b.id) : null,
    advice: q.advice, recommended: totalAssets(c, s.bank.ledger.balances) >= q.advice, valuation: underwritingValuation(c, s, b, d), guidance: BANKING,
  };
}
/** Catalog 33 as the player sees it: who is asking, what the line may take, what is held and inside which bounds. */
function underwritingView(c: Catalog, s: GameState, b: BusinessCase, d: UnderwritingDesk | undefined) {
  const q = c.config.capitalMarkets, route = b.terms.route, partner = route.mode === 'partner';
  const share = partner ? route.bankShare : 1, well = !!s.bank.capital?.wellCapitalized;
  return {
    current: d?.history.at(-1), policy: d?.policy, expires: d?.expires, positions: d ? bookOf(d) : [],
    offers: (d ? offersOf(d) : []).map((x) => ({ ...x, client: 'Municipal issuer ' + x.issuer, allotment: allotment(c, x, share),
      fee: feeOf(c, x, allotment(c, x, share), partner), permitted: permits(c, b.terms.line, x.kind, x.security, well) })),
    eligible: { always: q.eligible.always, revenue: well }, team: team(c, partner, d?.seats ?? 0),
    limits: q.limits, capital: d ? capitalOf(c, s, b.id) : null,
    advice: q.advice, recommended: totalAssets(c, s.bank.ledger.balances) >= q.advice, valuation: underwritingValuation(c, s, b, d),
    guidance: 'Clients ask each month and wait one month for an answer. Taking a mandate is a firm commitment: the desk buys the whole issue at the coupon fixed when it signs and sells what investors take. Bonds left over stay on the books of the entity that signed, at market, and lose value when rates or spreads rise. Rarely, an issuer fails while the desk still holds its bonds, which are then worth 60 cents on the dollar. General obligations are always allowed, revenue issues only while the bank is well capitalized, and nothing else. The spread is earned once, at closing. The team is paid with a mandate or without one. A lift-out brings a signed team and no clients: it joins after the usual hiring lag, hears of the same market as a team the bank hires, and the portable clients, disputes and attrition of its terms add nothing here. A policy or a department head signs only inside the largest commitment, the inventory limit and the least spread set here, and nothing while they are zero. One issue may take a quarter of the capital of the entity that signs, and all of them half: the bank’s total capital, or a subsidiary’s own equity. Size advice locks nothing. Renew the clearing agreement separately and restart after a suspension. To close the business, stop its intake: what is held is sold and the team is paid three months’ severance once. What a subsidiary has left can then be sent back to the holding company on a new order. Forecasts bring no new clients and no failures.',
  };
}
/** The board weighs one payment against the holding company's equity (`governance/consent.ts`): at its limit it also needs confidence to spare. */
function firstPayment(c: Catalog, b: BusinessCase) {
  if (b.terms.route.mode === 'buy') return '';
  const { costLimit, concern, remove } = c.config.governance, amount = c.config.insurer.license.surplus + exposure(b.terms.route);
  const millions = (cents: number) => '$' + (Math.ceil(cents / 1e7) / 10).toFixed(1) + ' million';
  return ' The board turns down any one payment over ' + Math.round(100 * costLimit) + '% of the holding company’s equity, and the first may not be split: on these terms it is ' + millions(amount) + ', so a group needs at least ' + millions(amount / costLimit) + ' of equity to form the company, and more while the board’s confidence is under ' + (concern + remove) + '. This is the board’s own rule, not a condition of the license.';
}
/** Catalog 31 as the player sees it: the license, the capital a state asks of the company itself, and what the group's own capital gives up for it. */
function insurerView(c: Catalog, s: GameState, b: BusinessCase, d: InsurerDesk | undefined) {
  const q = c.config.insurer, partner = b.terms.route.mode === 'partner', deducted = s.organization.parent?.review?.capital.insurance;
  return {
    current: asReported(d?.history.at(-1)), policy: d?.policy, company: b.terms.insurer?.company, state: b.terms.insurer?.state,
    ...(d?.book ? { book: insurerBook(c, s, d, d.book) } : {}),
    license: { expires: licenseExpiry(b, s.meta.monthIndex), months: q.license.months, filing: q.license.filing, bars: insurerBars(c, s, b) },
    statutory: standingOf(c, s.entityBooks, b.id), levels: q.capital.levels, minimumSurplus: q.license.surplus,
    group: deducted ? { ...deducted, small: !!s.organization.parent?.review?.size.small } : null,
    team: insurerTeam(c, partner, d?.officers ?? 0, d?.seats ?? 0, d?.exit !== undefined),
    advice: 'Very large groups only', guidance: INSURER + firstPayment(c, b),
  };
}
/** Its policies and claims as the company sees them: nobody knows yet what the open claims will come to. */
function insurerBook(c: Catalog, s: GameState, d: InsurerDesk, book: Book) {
  const month = s.meta.monthIndex - 1, ticket = ticketOf(c.config), last = d.history.at(-1)?.work;
  const own = premiumByCounty(s, d, book, month), market = book.pool.reduce((n, x) => n + x, 0), cohorts = [...book.outside, ...book.agency];
  const base = sum(cohorts, (x) => x.base), named = (xs: typeof cohorts) => xs.map((x) => ({ month: x.month, policies: x.base / ticket, premium: x.premium, unearned: x.unearned }));
  return {
    policies: base / ticket, premium: sum(cohorts, (x) => x.premium), market, share: market ? sum(cohorts, (x) => x.premium) / market : 0,
    counties: book.counties.map((county, k) => ({ county, market: Number(book.pool[k]), premium: Number(own[k]) })),
    room: last ? { price: last.price, held: last.cause, ceiling: last.ceiling, /* Read by examiners; it binds only what is not run by hand. */ watched: Math.floor(c.config.insurer.policies.leverage * Math.max(0, standingOf(c, s.entityBooks, d.id)?.surplus ?? 0)) + yearlyCost(d.history.at(-1)), room: last.room, offered: last.offered, waiting: last.waiting, refused: last.refused } : null,
    outside: named(book.outside), agency: named(book.agency), appointment: d.appointment ?? null,
    appointments: s.businesses.cases.filter((x) => x.terms.agency && appointable(s, d, { agency: x.id, share: 1 })).map((x) => x.id),
    claims: book.accidents.map((a) => {
      const now = estimate(c.config, a, month), first = estimate(c.config, a, a.month);
      return { line: a.line, month: a.month, ...(a.storm ? { storm: true } : {}), first, estimate: now, developed: now - first, paid: a.paid, reserve: now - a.paid };
    }),
    month: ratios(d.history.slice(-1)), year: ratios(d.history.slice(-12)), cover: insurerCover(c, d, book, month), bonds: insurerBondsView(c, s, d, book, month),
  };
}
/** Its cover against storms and what its reinsurers owe, storm by storm; gross of them, their part, and net. */
function insurerCover(c: Catalog, d: InsurerDesk, book: Book, month: number) {
  const x = d.history.at(-1)?.work?.cession, { cover } = d;
  return {
    inForce: cover && inForce(cover, month + 1) ? { ...cover, label: labelOf(cover.reinsurer), last: cover.from + 11 } : null, delay: c.config.insurer.cover.delay,
    owed: x?.recoverable ?? 0, paidAhead: x?.prepaid ?? 0, payable: x?.payable ?? 0, failed: (d.failed ?? []).map(labelOf),
    storms: book.accidents.flatMap((a) => {
      if (!a.cover) return [];
      const claims = estimate(c.config, a, month), borne = bears(a.cover, claims);
      return [{ month: a.month, label: labelOf(a.cover.reinsurer), claims, borne, kept: claims - borne, received: a.cover.received, owed: borne - a.cover.received }];
    }),
    month: grossAndNet(d.history.slice(-1)), year: grossAndNet(d.history.slice(-12)),
  };
}
/** What it holds for policyholders, and the bonds that money is in, at cost and at the last close's market. */
function insurerBondsView(c: Catalog, s: GameState, d: InsurerDesk, book: Book, month: number) {
  const w = d.history.at(-1)?.work, y = yieldsOf(c, s.rates.curveMonths, w?.float?.market ?? bondMarket(c, s.rates)), rows = d.history.slice(-12), of = (f: (x: NonNullable<Work['float']>) => number) => sum(rows, (h) => (h.work?.float ? f(h.work.float) : 0));
  return {
    float: w ? floatOf({ ...w, recoverable: w.cession?.recoverable ?? 0 }) : 0, held: sum(book.ladder, (b) => b.par), terms: d.policy.invest ?? null,
    rows: book.ladder.map((b) => ({ ...b, value: sum(valueOf(y, [b], month), (n) => n) })),
    year: { interest: of((f) => f.coupons[0] + f.coupons[1]), realized: of((f) => f.sold[1] - f.sold[0]), sold: of((f) => f.sold[0]) },
  };
}
const INSURER = 'A company of its own that covers homes, cars and small businesses in the bank’s home state. Only a financial holding company may own one, and an insurance agency’s license does not allow it. Life and health cover need another license and money set aside for decades, and are not offered. Launch: the board’s consent, notice to the Federal Reserve, a business plan review while the bank is new, and a state license that takes six months; then six months to build the company or hire a competitor’s team, or three with a lead insurer. A purchase is a proposal only. The holding company funds it with cash it already has: the first payment must cover the minimum surplus the license asks for and the setup. Its money is kept apart from the bank’s: premiums and reserves are never deposits, never count as the bank’s liquidity, and the bank pays none of its claims. An advance from the bank is a secured loan inside the limits on dealings with affiliates, and adds nothing to the company’s capital. It writes nothing until you give it a bound on premium. Its customers are already insured with somebody: the counties’ premium is one market, and outside agents bring it a small part of those who change companies each month. You may appoint your own agency to place a share of its new home, car and business policies with it; the commission between the two is then no income of the group’s, and what the agency places is sold at the agency’s own price, not at the one set here. An agency that belongs to the bank itself cannot be appointed: the company would owe the bank commission without security. Premium is earned a twelfth a month over the year, commission and premium tax are paid as a policy is sold, and claims are booked at an estimate that is corrected as they come in, for up to a year on property and three on casualty. What it may cover is the least of your bound, the 5,000 policies each team can look after, and what the state’s formula still allows. Examiners also watch premium over three times a company’s surplus. That is a mark and no law: by hand you may pass it and are told when you do; a policy or a department head stays within it. Customers over that wait one month and are then turned away. A lower price brings more customers for the same claims. By hand your price stands; a policy charges a step more after a year in which claims, commissions and tax took over 90% of premium; a department head charges the dearest price over 100%, and keeps the company over the level at which the state asks for a plan. Neither goes under your price or over your bound. Cover against storms is yours to sign, in every mode: for a year, one of three outside reinsurers bears what each storm costs over the amount you keep, up to a limit you choose. The dearer ones are the less likely to fail. The premium is paid by the quarter in advance, and rises if the company grows past the premium it was priced for. A storm’s claims stay whole on the books; the reinsurer’s part is money it owes the company, paid as claims are paid and from the third month on, and lost if the reinsurer fails. Without cover, or once it has ended, every storm is the company’s own cost. Hurricanes, floods, fires, hail and earthquakes strike the counties of the state as often and as hard as they have in the past, in their season, and the worst strike neighboring counties together. All the homes the company covers there are hit at once: one storm may cost more than years of premium. Forecasts draw no storm and count their average instead, less what your cover would bear of it. Nothing renews by itself. You may put a share of what the company holds for policyholders in bonds of the Treasury and of sound companies, up to three years long. They pay interest every month. When rates rise they are worth less, which the group’s equity shows at once and the company’s income only if it must sell before they come due, to pay claims or because you lower the share. You may put a share of the company’s own surplus over its required minimum in the same bonds; the minimum itself stays in cash. Three months of claims and costs always stay in cash, and cash earns nothing. A policy buys no companies’ bonds, and a department head no bonds at all, while the company’s capital is under a level at which the state asks for a plan. The state asks for statutory capital reckoned from the company’s own assets, reserves, premiums and the storm it could face, and never less than the minimum surplus. Under that required minimum it takes on no new policies until capital is added and you restart it. The two levels above it are warnings with a plan and lock nothing. If a month ends with less than 70% of the level the formula calls the authorized control level, the state takes the company over for good. That share is of the formula alone, not of the minimum surplus. It then covers nobody new, pays the claims it has, takes no money from you and sends none home. If it cannot pay what is due, the state’s guaranty fund takes over its policies, claims and bills with all it still has, an income tax refund due to it included, and the company ends. Income tax that falls due while its cash is out on claims waits, without interest: it is paid as cash comes, after claims and before its people, and no new policies are written until it is. Losing the license or the holding company’s standing stops new policies too; those in force and their claims go on. While the standing is lost the holding company may still add capital to the insurer, and to no other subsidiary, but only what brings it to its required minimum. That holds whatever cost the standing, but for three cases: a consent order on the bank, a bank that is undercapitalized or worse, and a supervisor’s restriction on the holding company itself. A bank that has only slipped from well to adequately capitalized does not stop it. A dividend may use only what is over your own margin on the minimum. The group does not count the required minimum as its own regulatory capital: half comes out of Tier 1 and half out of Tier 2, shown on a line of its own. A holding company under $3 billion is still judged by its debt and not by those ratios; owning an insurer does not end that exemption here. To close the company, stop its intake: its underwriters leave at once, the officers and the claims adjusters stay until the last claim is paid, each paid three months’ severance once, and it can then send home all it has left on a new order. While it winds down the holding company may pay in what is due and unpaid, bills and claims alike and tax past its date, or what its capital lacks. An order for the company and an order to end it, given together, are refused as a whole: give one and then the other.';
/** What a company of the usual size comes to on the rates of the day: the size at which it covers its own costs, what its owner puts in, and how long that takes to come back. No storm is drawn, and none of the bank's common costs are in it: those the management accounts give its line stand there. */
function insurerOutlook(c: Catalog, s: GameState, b: BusinessCase, d: InsurerDesk | undefined) {
  const { study, agents } = c.config.insurer, free = ownerFree(c, s), changing = d?.book?.rate ?? s.entityBooks?.services?.markets.find((m) => m.pool === 'insurance')?.rate;
  if (changing === undefined || b.terms.route.mode === 'partner' || b.terms.route.mode === 'buy') return null;
  const z = studyInsurer(c, { cash: free, headroom: Infinity, shared: 0, setup: exposure(b.terms.route), changing: 12 * changing, rates: s.rates }, { price: 'standard', volume: 1, storms: study.storms[Math.floor(study.storms.length / 2)] as [number, number], teams: study.teams[Math.floor(study.teams.length / 2)] as number, stress: false });
  return { teams: z.x.teams, agencies: z.x.teams * agents.own, breakEven: z.breakEven, premium: z.premium, yearly: z.atOffer, capital: z.capital, losses: -z.trough, months: z.sustained };
}
/** The same in words, for the guidance. */
function outlookWords(x: ReturnType<typeof insurerOutlook>) {
  if (!x) return '';
  const millions = (cents: number) => '$' + (cents / 1e8).toFixed(1) + ' million', teams = ['', 'one team', 'two teams', 'three teams'][x.teams] ?? x.teams + ' teams';
  return ' On today’s interest rates a usual company, with ' + teams + ' at standard rates and cover against storms, covers its own costs ' + (x.breakEven === null ? 'at no size it can reach' : 'once it has about ' + millions(x.breakEven) + ' of premium in force') +
    '. Its owner puts in about ' + millions(x.capital) + ' in all, of which ' + millions(x.losses) + ' is lost on the way' + (x.months === null ? ', and does not earn it back in ten years.' : ', and earns it back in about ' + x.months + ' months.') + ' How large a company with one team must be to cover its costs, and whether it can, moves with the same rates: at low ones no single team does. Below any of these sizes nothing is locked.';
}
/** The same company beside the storm it could face, what it might fetch, and what one of the usual size comes to. */
function insurerWithOutlook(c: Catalog, s: GameState, b: BusinessCase, d: InsurerDesk | undefined) {
  const view = insurerView(c, s, b, d), outlook = insurerOutlook(c, s, b, d), force = d?.history.at(-1)?.work?.force ?? 0;
  return {
    ...view, guidance: view.guidance + outlookWords(outlook), outlook, valuation: insurerValuation(c, s, b, d), takenOver: d?.seized ?? null, taxLate: d ? overdueTax(s, d.id, s.meta.monthIndex - 1) : 0,
    storm: d?.book ? { hundredYears: netStorm(c, d.book.worst, d.cover, force), beforeCover: netStorm(c, d.book.worst, undefined, force) } : null,
  };
}
const TITLE_COMPANY = 'A company of the holding company’s that closes the bank’s own first-lien home loans. Any holding company may own one that closes files and nothing more. Selling title insurance beside it needs a financial holding company in good standing. It then sells the policy of an outside title insurer, keeps 80% of the premium and passes the rest on the month after. That insurer’s money is never spent on anything else. Launch: the board’s consent, notice to the Federal Reserve, a business plan review while the bank is new and the home state’s license; then six months to build it or hire a team, or three with a partner’s office. A lift-out brings a team and no clients. A purchase is a proposal only. The holding company funds it with cash it already has. Its files come from the bank’s own closings alone. A file opens when the bank takes on an application, closes in the month the loan closes and is cancelled if the loan falls through; a cancelled file pays nothing and its search is lost. It brings no loan and no customer of its own, and changes nothing in what the bank earns. Loans bought already closed bring it nothing. Borrowers may always choose another company. About half do so at a branch, more online and most through brokers. No fee is paid to the bank or its officers for sending them. You set the largest part of borrowers it may take, the fee and the number of closers. A lower fee draws a few more; the price of a policy is the state’s and does not move with it. Files its people cannot open go to another company at once, and the bank’s loan never waits. By hand your terms stand. A policy hires for the files of the last three months and charges a step more after a quarter at a loss; a department head hires for the busiest of them and may go a second step after a losing half-year. Neither goes under your fee or over your closers. Terms you sign by hand in the month you hand staffing over leave the company run by hand until the next change. Hiring takes three months and letting go two, with three months’ pay: when rates rise and refinancing dries up, the people and their cost stay a while. A hiring freeze holds a hire until it ends. While the company is stopped it hires nobody: by hand those over your number are let go, and a policy or a department head keeps one. It works in its home state. Where the bank lends in another state you may sign for that state’s license, in every mode: three months, a fee, and two years before it must be asked for again. Until then its files there go to others. If the home license runs out, new files stop until a new filing is granted and you restart. A restart is taken only once nothing would stop the company again: its file reviews are on, the bank’s compliance programs are strong enough, no incident is open and nothing is overdue. Now and then a closing goes wrong. The company pays for its own mistakes six months later: up to $10,000 of each where it sold the policy, the title insurer bearing the rest, and all of it where it sells none. Money borrowers pay in for a closing is theirs, stays at an outside bank and is on nobody’s books here. It may send home what it has earned and kept, as far as its cash goes once the coming month’s bills are set aside, and nothing while it is stopped. A costly mistake found in the month can still stand in the way. Bills, mistakes or income tax it cannot pay wait for cash and stop new files. The holding company may pay them in, except where this company sells policies and the holding company has lost its standing as a financial one: then nothing may be paid in, winding down included, until the standing is back. The bank may lend to it for a month inside the limits on affiliates. Advice: it pays with mortgage scale. The size at which it covers its costs is reckoned here on its own costs. The accounts by line also charge its line a share of the bank’s common costs, by its people and its work; with that share it needs several times the files. Nothing is locked by size. Changing between the two kinds of company is a new launch after the first has closed. To close it, stop its intake: open files are finished, its people are paid off once, the last mistake is paid, and it can then send home all it has left on a new order. A forecast draws no mistakes and counts their average.';
/** Catalog 38 as the player sees it: the files, what they pay, whom it may take them from, and the size at which it covers its costs. */
function titleCompanyView(c: Catalog, s: GameState, b: BusinessCase, d: TitleCompanyDesk | undefined) {
  const q = c.config.titleCompany, sells = !!b.terms.titleCompany?.insurer, current = d?.history.at(-1), free = ownerFree(c, s);
  return {
    current, history: d?.history.slice(-12) ?? [], policy: d?.policy, sells, insurer: b.terms.titleCompany?.insurer ?? null, change: d?.change ?? null, open: total(openFiles(d?.book)), claims: d?.book.claims ?? [], held: d?.book.held ?? 0, due: d ? dueOf(s, d.id, s.meta.monthIndex) : 0,
    advised: d ? closersOf(c, { ...d.policy, mode: 'policy' }, d.seats, d.history, b.status !== 'effective') : null,
    licenses: { home: { state: b.jurisdiction, expires: licenseExpiry(b, s.meta.monthIndex), bars: titleCompanyBars(s, b) }, others: d?.licenses ?? [], places: d?.places ?? [], ...q.state },
    fees: q.fee, premium: sells ? q.premium : null, agent: sells ? q.agent : 0, recommended: 'With mortgage scale',
    study: b.terms.route.mode === 'partner' || b.terms.route.mode === 'buy' ? null : (() => { const { x, breakEven, annual, payback, need, cashGap } = studyTitleCompany(c, { shared: 0, setup: exposure(b.terms.route), cash: free }, { files: q.study.files[Math.floor(q.study.files.length / 2)] ?? 1, refi: q.study.refi[0] ?? 0, price: d?.policy.price ?? 'standard', sells, stress: false }); return { x, breakEven, annual, payback, need, cashGap }; })(),
    valuation: titleValuation(c, s, b, d), guidance: TITLE_COMPANY,
  };
}
export function projectedBusinesses(catalog: Catalog, s: GameState) {
  return s.businesses.cases
    .filter((c) => !['cancelled', 'refused'].includes(c.status))
    .map((c) => ({
      ...(c.terms.syndication?{syndications:s.entityBooks?.syndications?.find(d=>d.id===c.id)?.history.at(-1)??null}:{}),
      ...(c.terms.underwriter?{underwriting:s.entityBooks?.underwriters?.find(d=>d.id===c.id)?.history.at(-1)??null}:{}),
      ...(c.terms.insurer?{insurer:asReported(s.entityBooks?.insurers?.find(d=>d.id===c.id)?.history.at(-1))??null,statutory:standingOf(catalog,s.entityBooks,c.id)}:{}),
      ...(c.terms.community?{community:s.entityBooks?.communities?.find(d=>d.id===c.id)?.history.at(-1)??null}:{}),
      ...(c.terms.titleCompany?{titleCompany:s.entityBooks?.titleCompanies?.find(d=>d.id===c.id)?.history.at(-1)??null}:{}),
      ...(c.terms.dataServices?{dataServices:s.entityBooks?.dataServices?.find(d=>d.id===c.id&&(d.completed===undefined||d.completed>=s.meta.monthIndex-1))?.history.at(-1)??null}:{}),
      ...(c.terms.swap?{swaps:s.entityBooks?.swaps?.find(d=>d.id===c.id)?.history.at(-1)??null}:{}),
      ...(c.terms.arranger?{securitization:s.entityBooks?.trusts?.find(d=>d.id===c.id)?.history.at(-1)??null}:{}),
      interbank:s.entityBooks?.services?.desks.find(d=>d.id===c.id)?.history.at(-1)?.interbank??null,
      equipment:s.entityBooks?.leases?.find(d=>d.id===c.id)?.history.at(-1)??null,
      sba:s.entityBooks?.sba?.find(d=>d.id===c.id)?.history.at(-1)??null,
      servicing:s.entityBooks?.servicing?.find(d=>d.id===c.id)?.history.at(-1)??null,
      mortgage: s.mortgages?.find((d) => d.id === c.id)?.history.at(-1) ?? null,
      service: s.entityBooks?.services?.desks.find((d) => d.id === c.id)?.history.at(-1) ?? null,
      entity: subsidiary(catalog, s, c.id),
      ...(c.terms.wealth?.dealer?{netCapital:dealerStanding(catalog,s,c.id)}:{}),
      id: c.id,
      line: c.terms.line,
      status: c.status,
      earliest: c.earliest,
      effective: c.effective,
      ...(c.relicensing?{relicensing:c.relicensing}:{}),
      reviews: c.reviews.map((r) => ({ kind: r.kind, due: r.due, granted: r.granted })),
    }));
}

import {cardYears} from './cards';
export function businessView(
  catalog: Catalog,
  regional: RegionalModel | null,
  state: GameState,
  markets: MarketModel | null = null,
) {
  const book = state.businesses;
  return structuredClone({
    month: state.meta.monthIndex,
    next: book.next,
    markets: state.entityBooks?.services?.markets ?? [],
    advisers: state.entityBooks?.services?.advisers ?? [],
    templates: catalog.config.service.pools,
    trust:{config:catalog.config.trust,
      recommended:totalAssets(catalog,state.bank.ledger.balances)>=catalog.config.trust.assets*100||
        (state.franchise?.counties??[]).reduce((sum,k)=>sum+Number(markets?.assets.loanTam.table.columns[markets.assets.loanTam.meta.fees.find(f=>f.id==='wealth')?.poolColumn??'']?.[k]??0),0)>=catalog.config.trust.potential,
      peerBasis:'Only paired filing income and balances identify yield. No client mix from flags.'},
    treasury:{config:catalog.config.treasury,boxes:state.entityBooks?.boxes??[],
      recommended:totalAssets(catalog,state.bank.ledger.balances)>=catalog.config.treasury.thresholdAssets*100||
        Number(state.customers.count[CUSTOMER_KINDS.indexOf('commercial')])>=catalog.config.treasury.thresholdClients},

    syndications:syndicationRoutes(catalog,regional,state),
    allocation: { method: state.management.method, pending: state.management.pending },
    products: productAttribution(catalog, state),
    guidance: {
      cards:'Sign a bank distribution contract and fund it separately. Issuer approval and first activation earn one bounty. Net purchases earn 10–20 bp. Compensation settles next month. Expiry stops intake only. Use growth, utilization and staffing to limit volume. Discount positioning buys more application assistance. Premium spends less and draws fewer leads. A paid lead can replace an organic win. Compare opening-dollar cost per incremental account from year two. Transfer only during runoff. Own conversion requires separate authority.',
      treasury:'Sign and fund the desk, then each interface. Enable basic remote deposit for advanced capture and domestic wires for international processing. Mandates alone earn no fees. Delivered items for checking customers drive relationship benefits. Missing prerequisites stop affected items and fees while signed access costs continue. Middle-market activity raises volume and uses processing room. Discounts reduce charges before the earnings credit, which offsets analysis only. Sweeps reduce collected checking. A repo needs collateral and pays SOFR plus the spread. Fund units earn outside the bank. Set zero to unwind. Automated limits pause rolls on stress. Stop intake before transferring clean contracts. Reserve platform, staffing, notice and interface obligations before pricing a transfer.',
      boxes:'Reserve space in an open full branch. Monthly rent competes for occupancy. Automatic rent stays below your ceiling. Reducing capacity or closing pays for releases.',
      sba:'Apply for SBA lender approval and enable 7(a) separately. Fund specialists after review. Set utilization, maximum sale share and annual servicing spread. PLP speeds new approvals. Loans over the house limit stay outside secondary sales. Projected files can maintain earned PLP only. Runoff transfers require performing loans and no outstanding claim at both request and settlement. A refusal keeps servicing with the bank. Retained credit continues.',
      programs:'Review and bid on a quarterly offer before expiry. Sign the agency arrangement and verify ownership and linked balances before relying on insurance. Renew explicitly on the end date. National search competes for the same county balances. Staffing, compliance, runs and signed fees limit activity. Verify the retained statement and owner count independently before release.',
      ndfi:'$5B is advice. Keep a funded team. Price applies to new or renewed spreads. Review each unique LP pledge, call uncalled capital and watch failed collections. Cash-flow lines have no LP support. Verify cures, releases and final estate proceeds separately.',
      abl:'$2B is scale advice. Limit caps each commercial file. Lower advance rates reduce availability. Monthly certificates and field audits protect first liens. Premium pricing loses bids. Utilization reserves staff, growth caps intake. Automatic intake pauses on blocked or impaired files. Verify cures, lien repairs, withdrawal, liquidation proceeds and discharge separately. A held correction waits for field review. Use a review dated to failure to repair title on an open claim. Verify a zero sale explicitly if no proceeds are supported. Renew at maturity only. Transfer servicing after exit, retaining credit. RC-C and HC-C 4, unused RC-L and HC-L, fees earned with interest. No separate filing yield.',
      warehouse:'$1B assets is advice. Sign the limit, advance and lien evidence before funding the team. Standard SOFR +225 bp. Discounts reduce new spreads and attract more files. Growth limits new lenders, utilization reserves staff. Automatic modes pause on deficiencies, losses and pending draws. Renew explicitly at expiry before any exit order. Waiting tenders stay inside unused and must pass the current mark before 90 days. Verify withdrawals by parcel and failed-line discharges by failure month. Releases wait through interruption. Stop new commitments before service transfer. Existing draws and liens stay with the bank. RC-C / HC-C 9.a, RC-L / HC-L unused, RI / HI loan interest including earned fees. No identified filing yield.',
      correspondent:'Domestic bank files only. Review aggregate limits before signing. A discount raises deposit rates and lowers service fees. Recall requests persist until paid or written off. Watch alone moves no cash. Release a named hold separately. Pending draws remain inside unused credit. Estate claims stay gross. Notices identify actual withdrawal, watch, default or receipts. Transfer on runoff relinquishes service only. Keep committed credit to maturity. RC/HC 1.b and 4.b, RC-E 4, RC-L, RI/HI 1.c, loan interest, deposit expense and 5.l. No collateral or insurance assumed.',
      servicing:'Set retention and a monthly principal limit in cents. Utilization reserves room for arrears. Automatic modes pause on prior losses. External contracts require separate signatures. Surrender on runoff transfers custody without proceeds and writes off remaining rights. Advances still settle.',
      mortgage:
        'Choose a channel and approved delivery route. The limit caps monthly processing in cents. Processors join after hiring and need existing lenders to close. Hedge covers expected eligible locks until closing. Closing forwards cover only funded sales. Purchases need a fresh order each month. Uncommitted swaps retain pass-throughs. Release is the default. An approved, funded servicer can retain instead.',
      allocation:
        'Allocate corporate costs by positive revenue after FTP or by risk-weighted assets next month. Both views leave reported income and cash unchanged.',
      convert:
        'Sign runoff and file a separate referral partnership. Intake stops even if consent fails. Wait for review and commit the new quote. Existing clients and queues stay with the original desk.',
      sale: 'Indications include quality and cycle discounts. No cash, transfer or release until a marketplace closing.',
      service:
        'A dated policy changes staffing and intake at the next lock. Growth is a monthly client ceiling. Utilization reserves service room. Manual producer overrides still incur local pay and hiring delays.',
      pricing:
        'Discounts draw more requests at a lower unit price. Partner receipts use the signed share. A delegated team stops growth under stress.',
      queue:
        'Backlog consumes service before new work. Unserved switches return to competition. Existing duties survive suspension.',
      funding:
        'After effectiveness, sign a separate capital order. Commit the exact quoted cost once. Cash stays with its owner.',
      advance:
        'A one-month bank advance costs prime at settlement. Existing cash secures it. Repayment survives runoff.',
      distribute:
        'Return only available cash from closed retained earnings. Existing obligations take priority.',
      launch:
        'Sign exact terms for board review and filing. Reviews overlap, then allow six months or three for partners and add-ons.',
      renew: 'Request fresh consent for unchanged terms. To change terms, cancel and file again.',
      restart: 'After curing a restriction, request authority to resume. Existing duties continue.',
      cancel: 'Withdraw before effectiveness. Filed costs are not refunded.',
      runoff: 'Stop intake and keep servicing obligations. No sale proceeds.',
      forecast:
        'Conditional on likely approvals, frozen rivals and current ratings. Holds rivals and county growth flat. Reviews are conditional. Omits new examinations, marketing reviews, automatic hedge changes and new runs.',
    },
    profiles: catalog.config.authority.profiles.map((p) => ({
      ...p,
      bars: powers(catalog, regional, state, p),
      modesWithConditions: p.modes.map((mode) => ({
        mode,
        bars: powers(catalog, regional, state, p, mode),
        leadMonths:
          shortLaunch(p) || mode === 'partner'
            ? catalog.config.authority.shortMonths
            : catalog.config.authority.newMonths,
      })),
      breakEven: p.id===processingLine?servicesQuote({catalog,markets},state):equipmentLines.includes(p.id)?leaseCurves(catalog,installation(catalog)):p.id==="sba"?sweep(catalog):p.id==="servicing"?servicingQuote(catalog.config.servicing):templateQuote(catalog, state, p, markets),
      basis:
        'If available, minimum team at local pay or reference partner, including a dedicated platform. Signed price, ramp, overhead and payback belong to the funded desk.',
    })),
    cases: book.cases.map((c) => {
      const program=brokerProgram(c.terms.wealth);
      const p = profile(catalog, c.terms.line);
      const cash = liquidity(catalog, state, p);
      const bars = powers(catalog, regional, state, p, c.terms.route.mode);
      bars.push(...agencyBars(state,c),...insurerBars(catalog,state,c),...wealthBars(catalog,state,c));
      if (providerDue(state,c)) bars.push('Outside provider will terminate at the next lock');
      const entity = subsidiary(catalog, state, c.id, markets);

      const constraints = readiness(c, cash);
      if((c.terms.merchant||c.terms.platform||c.terms.ndfi||c.terms.abl||c.terms.warehouse||c.terms.correspondent)&&!state.entityBooks?.services?.desks.some(d=>d.id===c.id))constraints.funding=false;
      if (entity) constraints.funding = entity.committed !== null || exposure(c.terms.route) === 0;
      const agent=state.entityBooks?.syndications?.find(d=>d.id===c.id);
      if(c.terms.syndication){
        const h=agent?.history.at(-1);
        constraints.funding=!!agent;
        constraints.staffing=!!h?.seats;
        constraints.operational=!!h&&!h.reason&&!interrupted(state, c.id);
        // Credits the desk can still take on: the month's leading capacity as last locked, inside the room its seats have left
        // to administer after what that month led. Nothing while it may not lead.
        constraints.capacity=h&&agent&&!h.reason?Math.max(0,Math.min(h.capacity,h.seats*catalog.config.syndications.span-agent.book.credits.length)):0;
        constraints.intake=constraints.authority&&constraints.operational&&constraints.funding&&constraints.capacity>0;
      }
      const swaps=state.entityBooks?.swaps?.find(d=>d.id===c.id);
      if(c.terms.swap){
        const h=swaps?.history.at(-1);
        constraints.funding=!!h&&!h.unpaid&&!h.gap&&!h.arrears&&h.tape.cash>0;
        constraints.staffing=!!h?.seats;
        constraints.operational=!!h&&!h.reason&&!interrupted(state, c.id);
        constraints.capacity=h?.capacity??0;
        constraints.intake=constraints.authority&&constraints.operational&&constraints.funding&&constraints.capacity>0;
      }
      const underwriter=state.entityBooks?.underwriters?.find(d=>d.id===c.id);
      if(c.terms.underwriter){
        const h=underwriter?.history.at(-1);
        constraints.funding=!!underwriter&&!h?.unpaid&&!h?.failed;
        constraints.staffing=!!h?.seats;
        constraints.operational=!!h&&!h.evidence.reason&&!interrupted(state, c.id);
        constraints.capacity=h?.evidence.slots??0;
        constraints.intake=constraints.authority&&constraints.operational&&constraints.funding&&constraints.capacity>0;
      }
      const insurer=state.entityBooks?.insurers?.find(d=>d.id===c.id);
      if(c.terms.insurer){
        const h=insurer?.history.at(-1);
        constraints.funding=insurer?.paid!==undefined&&!h?.unpaid&&!overdueTax(state,c.id,state.meta.monthIndex-1)&&(standingOf(catalog,state.entityBooks,c.id)?.excess??-1)>=0;
        constraints.staffing=!!h?.seats;
        constraints.operational=!!h&&!h.reason&&!interrupted(state, c.id);
        // Premium it could still take on at the last lock, in policies.
        constraints.capacity=h?.work?policiesOf(catalog.config,h.work.room/factorOf(catalog.config,h.work.price)):0;
        constraints.intake=constraints.authority&&constraints.operational&&constraints.funding&&constraints.capacity>0;
      }
      const community=state.entityBooks?.communities?.find(d=>d.id===c.id);
      if(c.terms.community){
        const h=community?.history.at(-1);
        constraints.funding=!!community&&!h?.unpaid&&!h?.missed;
        constraints.staffing=!!h?.seats;
        constraints.operational=!!h&&!h.evidence.reason&&!interrupted(state, c.id);
        constraints.capacity=h?.evidence.slots??0;
        constraints.intake=constraints.authority&&constraints.operational&&constraints.funding&&constraints.capacity>0;
      }
      const closings=state.entityBooks?.titleCompanies?.find(d=>d.id===c.id);
      if(c.terms.titleCompany){
        const h=closings?.history.at(-1);
        constraints.funding=!!closings&&!dueOf(state,c.id,state.meta.monthIndex);
        constraints.staffing=!!h?.seats;
        constraints.operational=!!h&&!h.reason&&!interrupted(state, c.id);
        // Files it could open at the last lock.
        constraints.capacity=h?.room??0;
        constraints.intake=constraints.authority&&constraints.operational&&constraints.funding&&constraints.capacity>0;
      }
      const processor=state.entityBooks?.dataServices?.find(d=>d.id===c.id),service=c.terms.dataServices?servicesView({catalog,markets},state,c,processor):null;
      if(service){
        const h=processor?.history.at(-1);
        constraints.funding=!!processor&&!servicesBehind(state,c.id);
        constraints.staffing=!!h?.book.people;
        constraints.operational=!!h&&!h.input.reason;
        constraints.capacity=Math.max(0,service.capacity.accounts-service.capacity.spoken);
        constraints.intake=constraints.authority&&constraints.operational&&constraints.funding&&constraints.staffing&&constraints.capacity>0;
      }
      const trust=state.entityBooks?.trusts?.find(d=>d.id===c.id);
      if(c.terms.arranger){
        const h=trust?.history.at(-1);
        constraints.funding=!!trust&&!h?.unpaid;
        constraints.staffing=!!h?.seats;
        constraints.operational=!!h&&!h.reason&&!interrupted(state, c.id);
        constraints.capacity=h?.capacity??0;
        constraints.intake=constraints.authority&&constraints.operational&&constraints.funding&&constraints.capacity>0;
      }
      const lease=state.entityBooks?.leases?.find(d=>d.id===c.id);
      if(c.terms.lease){
        const h=lease?.history.at(-1);
        constraints.funding=!!lease&&!h?.unpaid;
        constraints.staffing=!!h?.seats;
        constraints.operational=!!h&&!h.reason&&!interrupted(state, c.id);
        constraints.capacity=h?.capacity??0;
        constraints.intake=constraints.authority&&constraints.operational&&constraints.funding&&constraints.capacity>0&&!c.pending;
      }
      const sba=state.entityBooks?.sba?.find(d=>d.id===c.id);
      if(sba){
        const h=sba.history.at(-1);
        constraints.staffing=!!h?.seats;
        constraints.funding=(cash??0)>0&&h?.reason!=='Liquidity';
        constraints.operational=!!h&&!h.reason;
        constraints.capacity=h?.capacity??0;
        constraints.intake=constraints.authority&&!!h?.capacity&&!h.reason&&h.lender;
      }
      const servicing=state.entityBooks?.servicing?.find(d=>d.id===c.id);
      if(servicing){
        const h=servicing.history.at(-1);
        constraints.staffing=!!h?.seats;
        constraints.funding=!!h&&!h.unpaid&&h.reason!=='Advance liquidity';
        constraints.operational=!!h&&!h.reason;
        constraints.capacity=h?.capacity??0;
        constraints.intake=constraints.authority&&!!h?.room;
      }
      const swapValue=()=>{
        const history=swaps?.history.slice(-12)??[],now=history.at(-1);
        const facts=history.flatMap(h=>{
          const a=state.management.history[h.month];
          return a?allocate(unpack(catalog,a),a.method).filter(f=>f.entity>0&&f.product==='business.'+c.id):[];
        });
        const annual=12/Math.max(1,history.length),first=history[0]?.stock;
        const quality=now?.stock&&!now.gap&&!now.arrears?
          now.book.pairs.reduce((sum,x)=>sum+(x.hedge&&!x.detached?x.client.notional:0),0)/now.stock:0;
        const price=(stress:boolean)=>indication(catalog.config.profit,
          Math.round(annual*facts.reduce((v,f)=>v+f.noninterestIncome+f.ftp,0)),
          Math.round(annual*facts.reduce((v,f)=>v+f.pretax,0)),quality,first&&now?now.stock/first-1:0,stress);
        return {quality,indication:price(false),adverse:price(true),offer:c.offer??null,proceeds:0};
      };
      const estimate=()=>{
        const history=sba?.history.slice(-12)??[];
        const facts=history.flatMap(h=>{
          const a=state.management.history[h.month];
          return a?allocate(unpack(catalog,a),a.method).filter(f=>f.entity===1&&f.line==='sba'):[];
        });
        const annual=12/Math.max(1,history.length);
        const latest=history.at(-1),initial=history[0]?.held;
        const value=(stress:boolean)=>indication(catalog.config.profit,
          Math.round(annual*facts.reduce((v,f)=>v+f.interestIncome+f.noninterestIncome+f.ftp,0)),
          Math.round(annual*facts.reduce((v,f)=>v+f.pretax,0)),
          latest?.held?1-latest.arrears/latest.held:0,initial&&latest?latest.held/initial-1:0,stress);
        return {advice:catalog.config.sba.advice,indication:value(false),adverse:value(true),offer:c.offer??null,proceeds:0,
          curves:sweep(catalog,c,sba,facts.length?Math.round(annual*facts.reduce((v,f)=>v+f.allocated+f.overhead,0)):undefined)};
      };
      const mortgage = state.mortgages?.find((d) => d.id === c.id);
      if (mortgage) {
        const h = mortgage.history.at(-1);
        constraints.funding = (cash ?? 0) > 0;
        constraints.staffing = !!h?.processors;
        constraints.operational = !!h && !h.reason;
        constraints.capacity = h?.capacity ?? 0;
        constraints.intake =
          constraints.authority &&
          constraints.funding &&
          constraints.staffing &&
          constraints.operational &&
          constraints.capacity > 0;
      }
      const desk = state.entityBooks?.services?.desks.find((d) => d.id === c.id);
      if (desk) {
        const h = desk.history.at(-1);
        constraints.funding = h?.funding ?? true;
        constraints.staffing = h?.staffing ?? false;
        constraints.operational = h?.operational ?? false;
        constraints.capacity = h?.limit ?? 0;
        constraints.intake = constraints.authority && !bars.length && (h?.room ?? 0) > 0;
        if(h?.program)constraints.intake=constraints.intake&&!h.program.input.stopped&&!interrupted(state, c.id)&&
          h.program.book.programs.some(p=>!p.held&&!p.leaving&&(!p.brokered||h.program?.input.permitted));
        if(h?.ndfi){
          constraints.funding=h.funding&&h.ndfi.input.cash>=(c.terms.ndfi?.limit??0);
          constraints.intake=constraints.intake&&h.ndfi.input.eligible&&h.ndfi.input.flow>0;
        }
        if(h?.abl){
          constraints.funding=h.funding&&h.abl.input.cash>=(c.terms.abl?.limit??0);
          constraints.intake=constraints.intake&&h.abl.input.eligible&&h.abl.input.flow>0;
        }
        if(h?.warehouse){
          constraints.funding=h.funding&&h.warehouse.input.cash>=(c.terms.warehouse?.limit??0);
          constraints.intake=constraints.intake&&h.warehouse.input.eligible&&h.warehouse.input.flow>0;
        }
        if ((c.terms.merchant||c.terms.ndfi||c.terms.abl||c.terms.warehouse||c.terms.agency||c.terms.wealth) && (interrupted(state, c.id)||bars.length||!constraints.authority)){
          constraints.intake=false;
          constraints.operational=false;
          constraints.capacity=0;
        }
      }
      return {
        ...c,
        ...(c.terms.syndication?{syndications:{current:agent?.history.at(-1),policy:agent?.policy,expires:agent?.expires,
          credits:(agent?.book.credits??[]).map(x=>({...x,holding:held(x,x.balance)})),
          retained:agent?retainedPieces(catalog,state,agent.id):[],
          advice:catalog.config.syndications.advice,recommended:totalAssets(catalog,state.bank.ledger.balances)>=catalog.config.syndications.advice,
          dependency:{line:catalog.config.syndications.dependency,active:state.businesses.cases.some(x=>x.terms.line===catalog.config.syndications.dependency&&x.status==='effective'&&!x.pending),lock:false},
          bounds:{hold:catalog.config.syndications.hold,skin:catalog.config.syndications.skin,fees:catalog.config.syndications.fees},
          valuation:syndicationValuation(catalog,state,c,agent),
          // The rule proposes terms for what is on offer and says where a signed order lies outside it (`judged`). It advises: a purchase is the player's own order for that part, every month, in every mode, and the rule stops none.
          purchase:agent&&agent.completed===undefined?{governs:governingDesk(state)?.id===agent.id,own:agent.rule??null,bounds:purchaseBounds(catalog),
            levels:catalog.config.programs.participations.diligence.map(x=>x.id),...purchaseProposals(catalog,state,agent),
            signed:(state.settings.participationOrders??[]).map(x=>({...x})),month:agent.history.at(-1)?.purchase??null,
            authority:'The rule advises. It orders nothing: each purchase needs the player’s own order for that part in that month, in every mode. It refuses nothing: an order the player signs outside the rule is carried out as signed, and the rule says which limit it lies outside.'}:null,
          guidance:'The desk leads a credit larger than the bank will hold. The bank keeps its hold out of the legal lending limit and the panel takes the rest at closing. The agent fee is earned once on what is placed. The piece kept stays a loan of the bank, with its allowance and capital. The desk collects for the participants and remits each month less the servicing fee. Losses are shared in proportion. A smaller hold places more and earns more fees on less balance sheet. Size advice and the customer derivatives link lock nothing. Renew the agreement separately and restart after a suspension. The purchase rule proposes terms for parts of other banks’ loans on offer, inside its limits: how much of one part, how weak a credit, how hard a look and how much in all. It proposes nothing while the desk is suspended or running off. Nothing is bought without an order for that part in that month, in any mode. The order is the player’s own: one outside the rule is carried out as signed, and the rule says which limit it lies outside. Forecasts lead no new credit and buy only what is already signed. A led credit that pays is projected repaid with its cohort. One that is behind is held where it stands: a forecast projects neither its cure nor its loss, and sells only collateral already awaiting sale. A forecast has no other banks in it: a part of another bank’s loan is bought only as the month is played, and one already held is projected to pay on its terms.'}}:{}),
        ...(service?{dataServices:service}:{}),
        ...(c.terms.underwriter&&!isBanking(c.terms.line)?{underwriting:underwritingView(catalog,state,c,underwriter)}:{}),
        ...(isBanking(c.terms.line)?{banking:bankingView(catalog,state,c,underwriter)}:{}),
        ...(c.terms.insurer?{insurer:insurerWithOutlook(catalog,state,c,insurer)}:{}),
        ...(c.terms.community?{community:communityView(catalog,state,c)}:{}),
        ...(c.terms.titleCompany?{titleCompany:titleCompanyView(catalog,state,c,closings)}:{}),
        ...(c.terms.swap?{swaps:{current:swaps?.history.at(-1),valuation:swapValue(),
          recommended:totalAssets(catalog,state.bank.ledger.balances)>=catalog.config.swaps.advice,policy:swaps?.policy,book:swaps?.book,
          inventory:swapInventory(catalog,state),advice:catalog.config.swaps.advice,
          registration:registration(catalog,volumes(state,state.meta.monthIndex),state.meta.monthIndex,0,0),
          guidance:'Review owned floating loans, remaining term and credit. Sign both sides at a firm quote. Price and utilization cap intake. Keep monitoring active and reserve cash for dealer calls. Renew separately and restart after cure. Participations change ownership. Only principal repayment can amortize a linked swap. Sales leave both contracts and borrower risk outstanding. Credit covers all desks. The dealer ask passes through the fixed rate. A missing offset during suspension or runoff requires fresh authority and monthly resets. Forecasts omit fresh defaults and approvals.'}}:{}),
        ...(c.terms.arranger?{securitization:{current:trust?.history.at(-1),deals:trust?.deals,policy:trust?.policy,
          advice:catalog.config.securitization.advice,inventory:Object.keys(pools).map(product=>({product,...inventory(catalog,state,product)})),
          guidance:'Select current owned cents by tier and vintage. Review staffing, monitoring, demand, rating, trustee and funding before signing. 5% vertical minimum. A failed transfer can fund only with explicit fallback. Rated notes need projected principal and coupon coverage. Retained private servicing requires an active host. Its duties last through runoff or verified handoff and final advances. Renew mandates and restart separately. Runoff preserves outstanding duties.'}}:{}),
        equipment:leaseQuote(catalog,state,c,lease),
        sba:sba??null,
        sbaQuote:c.terms.line==='sba'?estimate():null,
        servicing:servicing??null,
        servicingQuote:c.terms.servicing?servicingEconomics(catalog,state,c,servicing):null,
        mortgage: mortgage ?? null,
        mortgageQuote: mortgageQuote(catalog, state, c, mortgage),
        agency:c.terms.agency?{
          statement:desk?.history.at(-1)?.agency,licenseExpiry:licenseExpiry(c,state.meta.monthIndex),appointments:appointments(c.terms.agency,state.meta.monthIndex),
          recommended:(desk?.history.at(-1)?.agency?.premium??0)>=catalog.config.agency.scale,
          config:catalog.config.agency,
          guidance:'Quote a home-state product mix and carrier appointments. Consent and licensing precede placement. County population is a proxy only. Growth and utilization are in $2,000 premium units. Prices affect admissions only. Hire before renewing. Partner supplies capacity. A credit contract needs individual retained borrowers and cannot be transferred. After expiry, submit same-state replacement evidence for every signed class. Restart after approval. A discharged desk requires a new launch. Annual lapses leave old receivables payable.',
          reporting:'Carrier premiums, benefits, refunds and annuity principal stay outside the bank. Net distribution commissions in 5.d.(5), licensed annuity distribution only in 5.d.(3).',
          proposal:c.terms.route.mode==='buy'?{basis:'Annual agency revenue',multiple:c.terms.route.priceCents/c.terms.route.incomingBookCents,benchmark:catalog.config.agency.multiple,settled:0}:null
        }:null,
        wealth:c.terms.wealth?{
          statement:desk?.history.at(-1)?.wealth,
          ...(c.terms.wealth.dealer?{dealer:{capital:dealerStanding(catalog,state,c.id),flows:desk?.history.at(-1)?.dealer,
            finra:c.reviews.find(r=>r.kind==='finra'),clearing:c.terms.wealth.dealer.clearing,
            movement:desk?.history.at(-1)?.movement,bankInterest:desk?.history.at(-1)?.dealerExpense}}:{}),
          ...(program?{brokerage:{
            ownership:desk?.ownership??null,
            policy:desk?.brokerage??program.policy,
            schedule:desk?commissioning(catalog.config,program,desk.paid).map(a=>({...a,
              remaining:Math.max(0,a.ready-desk.paid-1-(desk.history.at(-1)?.wealth?.inputs.broker?.operating??0)-Number(!!desk.history.at(-1)?.wealth?.broker?.enabled))
            })):[],
            bank:desk?.history.at(-1)?.custody,
            ...(desk&&c.terms.wealth.dealer?{sensitivities:(['revenue','rwa'] as const).map(method=>({method,curves:deskEconomics(catalog,state,desk,method)?.curves}))}:{}),
            provider:c.terms.route.mode==='partner'?c.terms.route.counterparty:null,
            guidance:c.terms.wealth.dealer?'Start with equities. Elect options before margin. Only dealer cash funds advances. Provide both ownership files at delivery. Renew linked deposit evidence monthly. Transferred basic tickets keep their signed sweep only. Check funding shortfalls before relying on conditional payback. Higher sweep rates protect balances but reduce bank spread. Free research trades fees for retention. Policy caps the rate at prior SOFR times the competition factor. Delegation also sets research. Credit LTV applies only at the bank.': 'Elect programs at signature. Equities first. Options precede margin. Only the licensed partner holds securities, crypto and margin debt. Higher sweep rates improve retention at a funding cost. Refresh linkedDeposits each month after the initial sweep. Without a current ownership file, linked balances have no proven coverage. Free data forgoes subscriptions. Higher bank LTV increases draw and call risk. Policy caps rates at the previous SOFR target. Delegation also adjusts research and credit. Separate bank advice can build or lift out a team. Buy remains a proposal. No internal dealer.'
          }}:{}),
          providerWithdrawal:providerDue(state,c),
          recommended:c.terms.wealth.dealer?(desk?.history.at(-1)?.wealth?.total??0)>=catalog.config.dealer.assets:(desk?.history.at(-1)?.wealth?.managed??0)>=catalog.config.wealth.advice,
          registered:c.reviews.some(r=>r.kind==='license'&&r.granted),
          guidance:c.terms.wealth.dealer?'Compare $500M in client assets. Complete FINRA, renew consent and fund the subsidiary before commitment. Size the team and utilization for signed orders. A capital breach requires new equity or runoff and a separate restart. Delivery requires a fresh matched release. Recover only documented prior deficiencies.': 'The $100M target is advice. Sign first, renew expired consent, then capitalize subsidiaries and commit separately. Growth and utilization bound intake. Hire qualified staff before delivery. Pricing affects new mandates only. Fund and model weights apply to new RIA accounts after three months. Runoff stops fees. Transfer needs consent and a qualified successor. Provider assets stay outside the bank. A missed signed asset minimum ends introductions at the following lock. Claims and runoff duties continue.',
          reporting:c.terms.wealth.dealer?'HI 5.d.(1) brokerage. 5.d.(2) reserved at zero. Research in 5.l, annuities in 5.d.(3). Margin on dealer books only.':c.terms.wealth.network?.brokerage?'Partner share in 5.d.(1), annuities in 5.d.(3), research in 5.l. Sweep deposits in E and revolving loans in C 9.b. No RC-T.':'Networking share only in 5.d.(1). Nonfiduciary advice in 5.l. Only unpaid claims enter other assets. RC-T excludes these accounts.'
        }:null,
        trust:c.terms.trust?{
          examiner:state.setup.charter==='national'?'OCC':'Home state and federal supervisor',
          officer:c.officer,modules:desk?.fiduciary,statement:desk?.history.at(-1)?.trust,
          guidance:'Sign a qualified engagement. Review takes three to six months before build. Renew expired consent and fund the desk, then each service separately. Price changes affect only new mandates. Service failures stop intake and billing. Runoff keeps client duties and prior claims. Transfers require consent and a qualified successor.',
          reporting:'RC-T managed and custody include internal funds once. RI and HI 5.a net earned. RC and HC other assets include only unpaid fees. Missing filed balances remain unknown.',
        }:null,
        issuing:c.terms.issuing?{
          years:cardYears(catalog.config.cards,desk?.history??[]),
          guidance:'Processor and co-brand terms require a signed proposal. Set the weakest admitted tier, income multiple, six-month review, fee on activation and anniversary, annual prime spread and reward. Larger lines absorb funding. Rewards attract spend but settle next month. Policy adjusts spread for positioning. Delegation tightens after credit or service stress. Runoff stops purchases and retains collection and reward duties. A service transfer cannot sell bank loans.',
          reporting:'RC-C / HC-C 6.a consumer, 4 business. RC-L / HC-L cancellable unused. RI / HI loan interest and 5.l fees. Combined filing income unidentified.'
        }:null,
        cards: c.terms.cards ? {
          conversion:'Separate own-issuer authority and customer consent required. No credit transfers.',
          transferable: c.status==='runoff'&&!!desk?.history.at(-1)?.stock&&!desk.history.at(-1)?.queue&&!interrupted(state, c.id)&&!state.runs.player.months,
          evidence:'Combined RI 5.l cannot establish agent volumes or pricing. Unmatched filing income retained.',
          years:cardYears(catalog.config.cards,desk?.history??[])
        }:null,
        desk: desk ?? null,
        ...(c.terms.merchant?{acquiring:{
          statement:desk?.history.at(-1)?.merchant??null,
          methods:desk?(['revenue','rwa'] as const).map(method=>({method,...deskEconomics(catalog,state,desk,method)})):[],
          recommended:c.terms.merchant.model!=='own'||(desk?.history.slice(-12).reduce((v,h)=>v+(h.merchant?.volume??0),0)??0)>=catalog.config.merchant.annualAdvice*100,
          guidance:'Choose a referral or ISO partner, or build or lift out a sponsored PCI operation. Buy remains a proposal. Fund setup after approval. Growth caps files, higher prices reduce bids, generous review declines more applicants. Monitor delayed claims and verify the held balance before restart. Renew explicitly before expiry. Transfer in runoff leaves claims and restricted funds with the signer.',
          reporting:'RI and HI 5.l net residual plus bounty. Restricted processor funds RC and HC 11 offset merchant obligations in 20. Only cleared commercial account wins count as customer deposits. No identifiable filing yield.'
        }}:{}),
        ...(c.terms.platform?{program:{
          statement:desk?.history.at(-1)?.program??null,
          methods:desk?(['revenue','rwa'] as const).map(method=>({method,...deskEconomics(catalog,state,desk,method)})):[],
          recommended:c.terms.line==='baas_sponsor'?totalAssets(catalog,state.bank.ledger.balances)>=catalog.config.baas.assets:(desk?.history.at(-1)?.stock??0)>=catalog.config.baas.accounts,
          reporting:'Bank deposits only. RC-E 7 for program balances, M.2.a.(2) for HSA savings. Program fees and interchange in RI/HI 5.l. No trust AUM.',
          routes:'The bank retains owner records, settlement and compliance under every processor route. One card platform. Buy and sale are proposals only.'
        }}:{}),
        ...(c.terms.ndfi?{ndfi:{
          statement:desk?.history.at(-1)?.ndfi??null,
          policyCapacity:desk?Math.floor((desk.history.at(-1)?.limit??0)*desk.policy.utilization):0,
          reserves:desk?.history.at(-1)?.reserves??null,
          recommended:totalAssets(catalog,state.bank.ledger.balances)>=catalog.config.ndfi.scale,
          methods:desk?(['revenue','rwa'] as const).map(method=>({method,...deskEconomics(catalog,state,desk,method)})):[],
        }}:{}),
        ...(c.terms.abl?{abl:{
          statement:desk?.history.at(-1)?.abl??null,
          files:desk?.history.at(-1)?.abl?.book.lines.map(f=>({
            borrower:f.borrower,pledge:f.pledge,material:f.material,reviewed:f.audited,expires:f.expires,
            ...(f.estate || f.verificationAt!==undefined || f.cureAt!==undefined ? { settlement:{
              failedAt:f.failedAt, claim:f.estate, defect:f.defect, proceeds:f.proceeds, proceedsAt:f.proceedsAt,
              verificationAt:f.verificationAt, cureAt:f.cureAt
            }}:{}),
            rating:f.failedAt!==undefined?'failed':f.late>=catalog.config.abl.stopAfter?'nonaccrual':f.watch?'watch':'current',
            drawn:f.funded,authorized:f.pending,deficiency:f.deficiency,rate:Math.max(0,state.rates.sofr+f.spread)
          }))??[],
          policyCapacity:desk?Math.floor((desk.history.at(-1)?.limit??0)*desk.policy.utilization):0,
          reserves:desk?.history.at(-1)?.reserves??null,
          recommended:totalAssets(catalog,state.bank.ledger.balances)>=catalog.config.abl.scale,
          methods:desk?(['revenue','rwa'] as const).map(method=>({method,...deskEconomics(catalog,state,desk,method)})):[],
        }}:{}),
        ...(c.terms.warehouse?{warehouse:{
          statement:desk?.history.at(-1)?.warehouse??null,
          policyCapacity:desk?Math.floor((desk.history.at(-1)?.limit??0)*desk.policy.utilization):0,
          reserves:desk?.history.at(-1)?.reserves??null,
          recommended:totalAssets(catalog,state.bank.ledger.balances)>=catalog.config.warehouse.scale,
          methods:desk?(['revenue','rwa'] as const).map(method=>({method,...deskEconomics(catalog,state,desk,method)})):[],
        }}:{}),
        correspondent:c.terms.correspondent?{
          statement:desk?.history.at(-1)?.interbank??null,
          policyCapacity:desk?Math.floor((desk.history.at(-1)?.limit??0)*desk.policy.utilization):0,
          reserves:desk?.history.at(-1)?.reserves??null,
          recommended:totalAssets(catalog,state.bank.ledger.balances)>=catalog.config.correspondent.scale,
          methods:desk?(['revenue','rwa'] as const).map(method=>({method,...deskEconomics(catalog,state,desk,method)})):[],
        }:null,
        economics: desk ? deskEconomics(catalog, state, desk) : null,
        acquisition: c.terms.route.mode === 'buy' ? acquisition(c.terms.route,!!c.terms.trust||!!c.terms.wealth||!!c.terms.agency) : null,
        entity,
        expires: c.consent + catalog.config.governance.expires,
        cash,
        exposure: exposure(c.terms.route),
        constraints,
        bars,
        // One shape for every line: what bars it, its next date and its last close.
        standing: standing(catalog, regional, state, c),
      };
    }),
    events: book.events,
    digest: state.changes.filter((e) => e.control.startsWith('business.')),
  });
}

// Memo owners only. Product switches and programs remain the sole intake
// path, including all six family deposit routes. No shadow balances.
export function productAttribution(c: Catalog, s: GameState) {
  const active=s.entityBooks?.services?.desks.some(d=>d.pool==='correspondent'&&d.history.at(-1)?.interbank?.input.renew);
  const card=s.entityBooks?.services?.desks.find(d=>d.pool==='programs'&&d.completed===undefined&&
    s.businesses.cases.some(b=>b.id===d.id&&b.terms.line!=='hsa_custodian'));
  const loan = new Float64Array(c.loans.length);
  loanTotals(s.bank.loans.grid, loan, new Float64Array(loan.length));
  const decisions = s.decisions ?? s.settings;
  return {
    deposits: c.deposits.map((p, i) => ({
      id: p.id,
      through: p.offered.through,
      owner:
        p.offered.through === 'business'
          ? p.source==='program'&&card?s.businesses.cases.find(b=>b.id===card.id)?.terms.line??p.offered.business:p.offered.business
          : p.source === 'customers'
            ? 'deposits'
            : 'funding',
      offered: p.source==='program'||p.id==='hsa'?!!s.entityBooks?.services?.desks.some(d=>d.history.at(-1)?.program&&!d.history.at(-1)?.program?.input.stopped&&s.businesses.cases.some(b=>b.id===d.id&&(b.terms.line==='hsa_custodian')===(p.id==='hsa'))):p.source==='correspondent'?!!active:decisions.depositOffered[i],
      balance: Number(s.bank.deposits.balance[i]),
    })),
    loans: c.loans.map((p, i) => ({
      id: p.id,
      through: p.offered.through,
      owner: p.offered.through === 'business' ? p.offered.business : p.family,
      offered: p.id==='ndfi_fund_finance'?!!s.entityBooks?.services?.desks.some(d=>d.history.at(-1)?.ndfi?.input.eligible):p.id==='abl'?!!s.entityBooks?.services?.desks.some(d=>d.history.at(-1)?.abl?.input.eligible):p.id==='ndfi_warehouse'?!!s.entityBooks?.services?.desks.some(d=>d.history.at(-1)?.warehouse?.input.eligible):p.id==='loans_to_depositories'?!!active:p.id==='equipment_lease'&&s.entityBooks?.leases?s.entityBooks.leases.some(d=>!!d.history.at(-1)?.capacity):decisions.loanOffered[i],
      balance: Number(loan[i])+titledLoans(s.bank.loans,i).owed+(s.bank.loans.grid.ndfi?.product===i?s.bank.loans.grid.ndfi.balance:0)+(s.bank.loans.grid.abl?.product===i?s.bank.loans.grid.abl.balance:0)+(s.bank.loans.grid.warehouse?.product===i?s.bank.loans.grid.warehouse.balance:0)+(s.bank.loans.grid.interbank?.product===i?s.bank.loans.grid.interbank.balance:0)+(p.id==='equipment_lease'?s.bank.loans.equipment?.investment??0:0),
    })),
  };
}
