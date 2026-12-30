import { DEALER_FAILED, dealersFailed } from '../shocks/companies';
import { endsIn } from './agreement';
import {swapDesk} from './swaps';
import {ownerBills,ownerFree,servicesCredit,servicesDesk,servicesHeld,servicesOrderBar,servicesSupport} from './data-services';
import {underwritingDesk} from './capital-markets';
import {isDealer} from './dealer';
import {capitalBar,insurerBars,insurerDesk,seizedAt,shortfall,supports} from './insurer';
import {heldForPolicyholders} from './insurer-capital';
import {awaitingCommunity,communityDesk,earmarked,overWelfareLimit,ownerBar,wanting} from './community';
import {insurersMoney,keptFor,placesOf,titleCompanyBars,titleCompanyDesk,titleCompanySupport,titleOrderBar} from './title-company';
import {processorEnds} from './merchant';
import {openingPaid,owedBefore,discharged} from './companies';
import { replacedByOwn } from './card-desks';
import {syndicationDesk} from './syndications';
import {trustDesk} from './securitization';
import {supervisedPrograms} from '../game/compliance';
import {leaseDesk} from './equipment';
import {agencyBars,licenseExpiry} from './agency';
import {wealthBars} from './wealth';
import { openMortgage } from './mortgage';
import {trustHost} from './trust-office';
import {moduleName,canAttach,operating} from './treasury';
import { startDesk } from './service';
import { serviceRoutes } from '@denovo/config';
import { businessesUi, entityBatch, groupConfig, type BusinessCase, type EntityOrder } from '@denovo/config';
import { credit, debit, openPeriod, post, type Ledger } from '../accounting/ledger';
import { ledgerBalance } from '../bank/bank';
import type { Catalog } from '../bank/catalog';
import { fundingMix } from '../bank/liquidity';
import { collateralPosition } from '../bank/pledging';
import { payTaxFromCash, returnSchedule } from '../bank/tax';
import { restrict } from '../bank/limitations';
import { classTotal } from '../bank/measures';
import { cents, roundHalfAway } from '../core/money';
import type { TickCtx } from '../core/tick';
import { createCalendar, MONTHS_PER_QUARTER } from '../core/time';
import { checkCovered, type Covered } from '../corporate/affiliates';
import { adoptLedger, parentCatalog, workingCopy } from '../corporate/books';
import { trial } from '../corporate/payout';
import { emptyFlows } from '../corporate/history';
import type { ValidationResult } from '../game/decisions';
import type { GameState } from '../game/state';
import { currentConsent, deliberate, type Proposal, type Relief } from '../governance/consent';
import type { RegionalModel } from '../regional/model';
import { coverage, closeEntities, form, taxDue, type EntityBooks, type Subsidiary } from './books';
import { log, mandate } from './lifecycle';
import { exposure, isParent, powers, profile, schedule, standingBars } from './powers';
import { ANOTHER_MONTH, NOT_FILLED_IN, NOT_YET_OPEN, refused, worded } from './refusals';

export function fundingProposal(c: Catalog, b: BusinessCase, order: EntityOrder): Proposal {
  const p = profile(c, b.terms.line);
  return {
    kind: p.entity === 'fhc_sub' ? 'fhcActivity' : 'business',
    terms: JSON.stringify({ id: b.id, entityOrder: order, terms: b.terms }),
    cost: order.action === 'capitalize' || order.action === 'advance' ? order.amount : 0,
    ...(isParent(p) && order.action !== 'advance' ? { issuer: 2 as const } : {}),
  };
}

// Equity to clear an existing subsidiary payable is a fresh, voted
// transaction. No advance, new commitments or distribution during runoff.
export function runoffFunding(c:Catalog,s:GameState,b:BusinessCase,o:EntityOrder){
  // Nothing goes into an insurer its state has taken over.
  if(b.terms.insurer&&seizedAt(s,b.id)!==undefined)return false;
  // An insurer may be given capital at any time while it is suspended, and while it winds down as much as it owes or its minimum lacks: people are still covered.
  if(o.action==='capitalize'&&b.terms.insurer&&s.entityBooks?.children.some(x=>x.scope===b.id)&&
    (b.status==='suspended'||b.status==='runoff'&&o.amount<=shortfall(c,s,b.id,o.month)))return true;
  // A broker-dealer may be short of net capital with every bill paid.
  if(o.action==='capitalize'&&isDealer(b.terms)&&b.status==='suspended'&&s.entityBooks?.children.some(x=>x.scope===b.id))return true;
  // A community development corporation still owes its bills, its tax and the draws it promised: its owner may bring any sum while it is suspended, as an insurer's may, and in a runoff what it lacked at the last close.
  if(o.action==='capitalize'&&b.terms.community&&['suspended','runoff'].includes(b.status))return b.status==='suspended'||o.amount<=wanting(c,s,b.id,o.month);
  if(b.terms.titleCompany)return titleCompanySupport(s,b,o);
  // A processor that is behind may be given capital while it is suspended, and one that winds down what it owes; that is paid the month after.
  if(b.terms.dataServices)return servicesSupport(s,b,o);
  // Any other company that owes a bill or tax past its date: any sum while it is suspended, or it could never start again, and what it owes while it winds down.
  if(o.action!=='capitalize'||!['suspended','runoff'].includes(b.status)||!s.entityBooks?.children.some(x=>x.scope===b.id))return false;
  const due=owedBefore(s,b.id,o.month);
  return due>0&&(b.status==='suspended'||o.amount<=due);
}

/**
 * What a company of any line still has once it has wound down goes back to its owner:
 * earnings kept and capital paid in alike, on a fresh order the board approves. By then it holds nothing,
 * owes nothing and works for nobody, so neither its registration nor a holding company's standing is asked
 * for again, and a broker-dealer has no net capital left to protect (9.17.4). Tax it owes stays behind. It goes home past a
 * restriction on the owner, its default, or a bank short of capital: money that comes in makes none of them worse.
 */
export function homeward(s: GameState, b: BusinessCase, o: EntityOrder) {
  return (
    o.action === 'distribute' &&
    b.status === 'runoff' &&
    discharged(s, b, o.month) &&
    seizedAt(s, b.id) === undefined &&
    !!s.entityBooks?.children.some((x) => x.scope === b.id)
  );
}

/** Whether an order would pay for a swap line that is not set up yet, under an agreement whose dealer has failed: it could never sign anything. */
const paysForNothing = (s: GameState, b: BusinessCase, o: EntityOrder) => !!b.terms.swap && (o.action === 'commit' || o.action === 'capitalize') && !s.entityBooks?.swaps?.some((d) => d.id === b.id) && dealersFailed(s).has(b.terms.swap.dealer);
function permitted(c: Catalog, regional: RegionalModel | null, s: GameState, o: EntityOrder, signing = false, quote = Number(s.rates[c.config.authority.books.benchmark])) {
  const b = s.businesses.cases.find((x) => x.id === o.id);
  const home=!!b&&homeward(s,b,o),cure=b&&(home||runoffFunding(c,s,b,o));
  if (
    !b ||
    (!cure&&b.status !== 'effective') ||
    (o.action==='commit'&&b.terms.lease&&b.terms.route.mode==='partner'&&b.terms.line!=='leasingCompany'&&
      supervisedPrograms(s)>=c.config.programs.partners.mostPrograms) ||
    b.pending ||
    (!cure&&b.terms.syndication&&o.action==='commit'&&(!b.terms.syndication.accepted||!b.terms.syndication.approved||
      b.terms.syndication.expires<=o.month+1||s.entityBooks?.syndications?.some(d=>d.id===b.id)))||
    (!cure&&b.terms.underwriter&&o.action==='commit'&&(!b.terms.underwriter.accepted||!b.terms.underwriter.approved||
      b.terms.underwriter.expires<=o.month+1||s.entityBooks?.underwriters?.some(d=>d.id===b.id)))||
    (!cure&&b.terms.insurer&&(!b.terms.insurer.accepted||o.action!=='capitalize'&&insurerBars(c,s,b).length||o.action==='commit'&&s.entityBooks?.insurers?.some(d=>d.id===b.id&&d.paid!==undefined)||
      // A license about to run out is no reason to form a company or to set it up. One at work may still be given money.
      licenseExpiry(b,o.month)<=o.month+1&&(o.action==='commit'||!s.entityBooks?.children.some(x=>x.scope===b.id))))||
    (!cure&&b.terms.community&&o.action==='commit'&&(!b.terms.community.accepted||!b.terms.community.approved||
      b.terms.community.expires<=o.month+1||s.entityBooks?.communities?.some(d=>d.id===b.id)))||
    (!cure&&b.terms.titleCompany&&(!b.terms.titleCompany.accepted||titleCompanyBars(s,b).length>0||
      // A license about to run out is no reason to form a company or to set it up.
      licenseExpiry(b,o.month)<=o.month+1&&(o.action==='commit'||!s.entityBooks?.children.some(x=>x.scope===b.id))))||
    (!cure&&b.terms.swap&&o.action==='commit'&&(!b.terms.swap.accepted||!b.terms.swap.approved||!b.terms.swap.isda||
      !b.terms.swap.csa||b.terms.swap.expires<=o.month+1||s.entityBooks?.swaps?.some(d=>d.id===b.id)))||
    (!cure&&paysForNothing(s,b,o))||
    // An agreement about to run out is no reason to form a company, or to give one more that can no longer be set up. One set up may still be given money.
    (!cure&&b.terms.arranger&&(!b.terms.arranger.accepted||!b.terms.arranger.approved||
      (s.entityBooks?.trusts?.some(d=>d.id===b.id)?o.action==='commit':b.terms.arranger.expires<=o.month+1)))||
    (!cure&&b.terms.merchant&&(!b.terms.merchant.accepted||processorEnds(b,s.entityBooks?.services?.desks.find(d=>d.id===o.id),o.month)<=o.month+1))||
    (b.terms.platform&&(!b.terms.platform.accepted||s.entityBooks?.services?.desks.some(d=>
      d.pool==='programs'&&d.completed===undefined&&s.businesses.cases.some(other=>other.id===d.id&&
      (other.terms.line==='hsa_custodian')===(b.terms.line==='hsa_custodian')))))||
    (b.terms.ndfi&&(!b.terms.ndfi.accepted||b.terms.ndfi.expires<=o.month+1||
      s.entityBooks?.services?.desks.some(d=>d.pool==='ndfi'&&d.completed===undefined)))||
    (b.terms.abl&&(!b.terms.abl.accepted||b.terms.abl.expires<=o.month+1||
      s.entityBooks?.services?.desks.some(d=>d.pool==='abl'&&d.completed===undefined)))||
    (b.terms.warehouse&&(!b.terms.warehouse.accepted||b.terms.warehouse.expires<=o.month+1||
      s.entityBooks?.services?.desks.some(d=>d.pool==='warehouse'&&d.completed===undefined)))||
    (b.terms.correspondent&&(!b.terms.correspondent.accepted||b.terms.correspondent.expires<=o.month+1||
      s.entityBooks?.services?.desks.some(d=>d.pool==='correspondent'&&d.completed===undefined)))||
    b.terms.route.mode === 'buy' ||
    (!cure&&b.terms.lease?.vendor&&b.terms.lease.vendor.expires<=o.month+1)||
    (!cure&&b.terms.agency&&(agencyBars(s,b).length||licenseExpiry(b,o.month)<=o.month+1))||
    (!cure&&b.terms.wealth&&(wealthBars(c,s,b).length||(endsIn(b)??0)<=o.month+1))||
    replacedByOwn(s.entityBooks?.services?.desks,b)||
    (b.terms.issuing && (!b.terms.issuing.accepted||(endsIn(b)??0)<=o.month+1||
      (b.terms.issuing.conversion&&!s.businesses.cases.some(x=>x.id===b.terms.issuing?.conversion?.agent&&x.status==='effective'&&!x.pending&&x.terms.cards?.issuer===b.terms.issuing.conversion.issuer))))||
    (b.terms.cards && (!b.terms.cards.accepted || (endsIn(b)??0)<=o.month+1)) ||
    b.effective === null ||
    b.effective >= o.month ||
    b.reviews.some((r) => !r.granted) ||
    b.jurisdiction !== s.setup.homeState ||
    !mandate(c, s, b)?.authorized ||
    mandate(c, s, b)?.effective === null
  )
    return;
  const p = profile(c, b.terms.line);
  if (b.filed === null) return;
  const expected = schedule(c, p, b.terms, b.filed, b.extended);
  if (
    b.earliest !== expected.earliest ||
    b.effective < expected.earliest ||
    b.reviews.length !== expected.filings.length ||
    b.reviews.some(
      (r, i) => r.kind !== expected.filings[i]?.kind || r.due !== expected.filings[i]?.due || !r.odds,
    )
  )
    return;
  // A parent that has lost its standing may still bring its insurer to the legal minimum, for the people it covers.
  if (!home && powers(c, regional, s, p, b.terms.route.mode).some((bar) => !(standingBars(c, s).includes(bar) && supports(c, s, b, o)))) return;
  if (p.entity === 'bank')
    return o.action === 'commit' &&
      ((b.terms.community||b.terms.syndication||b.terms.underwriter||b.terms.swap||b.terms.arranger||b.terms.lease&&!s.entityBooks?.leases?.some(d=>d.id===o.id))||trustHost(s,b)||canAttach(c,s,b.id,p.id)||serviceRoutes[p.id] || (p.id==='sba'&&!s.entityBooks?.sba?.some(d=>d.id===b.id)) || (b.terms.servicing && !s.entityBooks?.servicing?.some(d=>d.id===b.id)) || (b.terms.mortgage && !s.mortgages?.some((d) => d.id === b.id))) &&
      o.amount === exposure(b.terms.route) &&
      !s.entityBooks?.services?.desks.some((d) => d.id === o.id)
      ? b
      : undefined;
  const x = s.entityBooks?.children.find((x) => x.scope === o.id);
  if (o.action !== 'capitalize' && !x) return;
  if(!home&&capitalBar(c,s,b,o,quote))return;
  if(signing&&titleOrderBar(c,s,b,o))return;
  if(signing&&servicesOrderBar(c,s,b,o))return;
  if(ownerBar(c,s,o))return;
  if(isDealer(b.terms)&&!home){
    if(o.action==='advance'||o.action==='distribute')return;
    const floor=c.config.dealer.minimum;
    if(!x&&o.amount<floor+exposure(b.terms.route))return;
    if(x&&o.action==='commit'&&ledgerBalance(c,x.ledger,c.roles.cash)<floor+o.amount)return;
  }
  if (
    o.action === 'commit' &&
    ((!o.amount && !b.terms.community && !b.terms.titleCompany && !b.terms.syndication && !b.terms.underwriter && !b.terms.insurer && !b.terms.swap && !b.terms.arranger && !b.terms.lease && !serviceRoutes[p.id] && !b.terms.mortgage && !b.terms.servicing) ||
      x?.committed !== null ||
      o.amount !== exposure(b.terms.route))
  )
    return;
  if (o.action === 'capitalize' && !x && o.amount < exposure(b.terms.route)) return;
  return b;
}

/**
 * Why `permitted` turns an order down, read after it has: the plain causes a player can do something about, nearest first.
 * It decides nothing, so an order it can say nothing of gets the sentence for the rest.
 */
function whyNot(c: Catalog, regional: RegionalModel | null, s: GameState, o: EntityOrder): string {
  const b = s.businesses.cases.find((x) => x.id === o.id);
  if (!b) return 'The bank has no such business.';
  const p = profile(c, b.terms.line), x = s.entityBooks?.children.find((x) => x.scope === b.id), month = o.month, cost = exposure(b.terms.route);
  const set = p.entity === 'bank' ? openingPaid(s, b) : !!x && x.committed !== null;
  if (b.pending) return 'Another order for it is signed this month. Give this one next month.';
  if (seizedAt(s, b.id) !== undefined) return 'Taken over by its state';
  if (b.effective === null) return 'It has not been approved yet. Money goes to it once it has.';
  if (b.status === 'suspended' || b.status === 'runoff') {
    if (o.action === 'distribute') return b.status === 'runoff' ? 'It is winding down. What is left goes home once nobody is served, nothing is owed and its people are paid off.' : 'It is stopped, and keeps its cash until it starts again or has wound down.';
    return o.action === 'capitalize' ? 'It is stopped or winding down, and may be given only what it owes or its capital lacks.' : 'It is stopped or winding down: nothing new is set up or lent.';
  }
  if (b.status !== 'effective') return 'It is not at work.';
  if (b.effective >= month) return 'It was approved this month. Money goes to it from the next.';
  if (o.action === 'commit' && set) return 'It is set up already.';
  if (paysForNothing(s, b, o)) return DEALER_FAILED;
  const [bar] = powers(c, regional, s, p, b.terms.route.mode);
  if (bar) return bar;
  if (p.entity === 'bank') return o.action === 'commit' ? (o.amount !== cost ? 'Setting it up is paid in one sum: exactly what was signed.' : (accountsTaken(s, b.terms) ?? NOT_READY)) : 'It is part of the bank, and has no cash or capital of its own.';
  if (!x && o.action !== 'capitalize') return 'The company has no capital yet. Its owner forms it by paying some in.';
  if (o.action === 'commit' && o.amount !== cost) return 'Setting it up is paid in one sum: exactly what was signed.';
  if (!x && o.amount < cost) return 'The first payment must at least cover what setting it up costs.';
  const floor = c.config.dealer.minimum;
  if (isDealer(b.terms) && (o.action === 'advance' || o.action === 'distribute')) return 'A broker-dealer at work keeps its capital: the bank lends it nothing, and it sends nothing home.';
  if (isDealer(b.terms) && !x && o.amount < floor + cost) return 'A broker-dealer needs its legal minimum of capital beside what setting it up costs.';
  return capitalBar(c, s, b, o) || titleOrderBar(c, s, b, o) || servicesOrderBar(c, s, b, o) || (ownerBar(c, s, o) ? 'The company has too little cash of its own that is free, or its work is about to stop.' : NOT_READY);
}
const NOT_READY = 'An agreement or a license it rests on is not in hand, or runs out within a month.';

/** Programs for other companies' customers, prepaid cards among them, all have one kind of deposit account, and health savings another: why a second business on the same one cannot be set up, while the first is there. */
export function accountsTaken(s: GameState, terms: BusinessCase['terms']): string | null {
  const health = terms.line === 'hsa_custodian';
  return terms.platform && s.entityBooks?.services?.desks.some((d) => d.pool === 'programs' && d.completed === undefined && s.businesses.cases.some((other) => other.id === d.id && (other.terms.line === 'hsa_custodian') === health))
    ? 'Another business of the bank uses the same kind of deposit account. This one cannot be set up until that one has wound down for good.' : null;
}

/**
 * The same asked of a proposal as it is drawn up: a business of the bank's in another line on the same kind of account that is only proposed,
 * approved, or signed for this month shuts it out too, since whichever is set up first keeps the other from ever opening. By its line; null where none is there.
 */
export function accountsClaimed(s: GameState, terms: BusinessCase['terms']): string | null {
  const health = terms.line === 'hsa_custodian', over = (b: BusinessCase) => ['cancelled', 'refused'].includes(b.status) || (b.status === 'runoff' && !s.entityBooks?.services?.desks.some((d) => d.id === b.id && d.completed === undefined));
  const other = terms.platform && s.businesses.cases.find((b) => b.terms.platform && b.terms.line !== terms.line && b.terms.route.mode !== 'buy' && (b.terms.line === 'hsa_custodian') === health && !over(b));
  if (!other) return null;
  const name = businessesUi.lines[other.terms.line]?.name ?? 'Another business', open = s.entityBooks?.services?.desks.some((d) => d.id === other.id);
  return `It would use the same kind of deposit account as another business of the bank: ${name}. The bank can have one of the two. ${other.status === 'runoff' ? 'That one is closing: this one can be proposed once nothing is left of it.' : open || other.status === 'effective' ? 'That one would have to be closed first, and to have wound down for good.' : 'That one is proposed already, and would have to be withdrawn first.'}`;
}

// Two different scope IDs may still claim the same deposit product.
// An atomic request must reserve it at most once across all its legs.
export function duplicateProgram(s:GameState,orders:EntityOrder[]){
  const products=new Set<string>();
  for(const order of orders){
    if(order.action!=='commit')continue;
    const terms=s.businesses.cases.find(b=>b.id===order.id)?.terms;
    if(!terms?.platform)continue;
    const product=terms.line==='hsa_custodian'?'hsa':'baas_program';
    if(products.has(product))return true;
    products.add(product);
  }
  return false;
}

export function submitEntities(
  c: Catalog,
  regional: RegionalModel | null,
  s: GameState,
  orders: EntityOrder[],
): ValidationResult | null {
  const reject = (reason: string) => refused('entityOrders', reason);
  const parsed = entityBatch.safeParse(orders);
  if (!parsed.success) return reject(NOT_FILLED_IN);
  if (!s.decisions) return reject(NOT_YET_OPEN);
  if (s.entityBooks?.pending.length) return reject('Orders for the group’s money are signed this month already. Give the rest next month.');
  if (parsed.data[0]?.month !== s.meta.monthIndex) return reject(ANOTHER_MONTH);
  if (duplicateProgram(s, parsed.data)) return reject('Two businesses for the same kind of deposit account cannot be set up.');
  const minutes = s.governance.minutes.slice();
  for (const order of parsed.data) {
    const b = permitted(c, regional, s, order, true);
    if (!b) return reject(whyNot(c, regional, s, order));
    const m = deliberate(c, s, fundingProposal(c, b, order), true, lets(c, s, b, order));
    if (!m.accepted) return reject(m.reason);
    minutes.push({ ...m, effective: null, withdrawn: false });
  }
  if (overWelfareLimit(c, s, parsed.data)) return reject('Public welfare limit');
  s.governance = { ...s.governance, minutes };
  s.entityBooks = { ...s.entityBooks, pending: parsed.data, children: s.entityBooks?.children ?? [] };
  return null;
}

function entry(
  c: Catalog,
  ledger: Ledger,
  id: number,
  source: string,
  dr: string,
  cr: string,
  amount: number,
) {
  const a = cents(amount),
    dims = source === 'business.commit' ? { line: 'business.' + id } : { subsidiary: id };
  post(c.chart, ledger, {
    period: openPeriod(ledger),
    phase: 'corporate',
    source,
    lines: [debit(dr, a, dims), credit(cr, a, dims)],
  });
}

/** Whether an order brings an insurer to its legal minimum while its owner is without its standing, whatever cost it: the bank's own capital is then no reason to refuse it. */
const relieves = (c: Catalog, s: GameState, b: BusinessCase, o: EntityOrder) =>
  standingBars(c, s).length > 0 && supports(c, s, b, o);

/** What the board is asked to look past for an order: a bank short of capital, for an insurer's legal minimum; every restriction on the owner, for what is left in a company that has wound down. */
const lets = (c: Catalog, s: GameState, b: BusinessCase, o: EntityOrder): Relief => (homeward(s, b, o) ? 'home' : relieves(c, s, b, o));

/** What of the holding company's standing at the last close stops every order between it, the bank and their companies, in plain words. */
export function parentBars(s: GameState, relief = false): string[] {
  const review = s.organization.parent?.review;
  if (!review) return [];
  return [
    ...(review.restricted ? [review.input.overdue ? 'The holding company has bills or debts past their date and is restricted until they are paid' : 'The Federal Reserve restricts the holding company'] : []),
    // A bank short of capital has always asked its parent for support by then: that alone is no restriction on the parent.
    ...(!relief && review.request ? ['The bank is short of capital, and the Federal Reserve has asked the holding company to support it'] : []),
    ...(review.plan.deficient ? ['The group is short of capital'] : []),
    ...(review.debt.excessive || review.debt.late ? ['The holding company owes more than the Federal Reserve’s guidance allows'] : []),
    ...(review.liquidityShort || review.bankLiquidityShort ? ['The group is short of liquid assets'] : []),
  ];
}
/** Why money a company could spare would not be let go home now, or nothing: the standing of the holding company and of the bank for one still there, and the board. */
export function homeBar(c: Catalog, s: GameState, b: BusinessCase): string {
  const order: EntityOrder = { month: s.meta.monthIndex, id: b.id, action: 'distribute', amount: 1 }, over = homeward(s, b, order), [group] = over ? [] : parentBars(s), cap = over ? null : s.bank.capital;
  if (group) return group + '. The money waits in the company and goes home once that is cured.';
  if (cap && (!cap.wellCapitalized || cap.deNovoLeverageShortfall)) return 'The bank is under well capitalized. The money waits in the company and goes home once the bank is back.';
  const m = deliberate(c, s, fundingProposal(c, b, order), true, lets(c, s, b, order));
  return m.accepted ? '' : 'The board does not consent: ' + worded(c, s, m.reason) + '.';
}
/**
 * The most the board lets a company's owner put into it in one order now (its rule on size and on its own confidence), and the
 * owner's free cash. A company that lacks more than that each month can only be closed.
 */
export function mostAtOnce(c: Catalog, s: GameState, b: BusinessCase) {
  const { costLimit, concern, remove } = c.config.governance, parent = isParent(profile(c, b.terms.line));
  const m = deliberate(c, s, fundingProposal(c, b, { month: s.meta.monthIndex, id: b.id, action: 'capitalize', amount: 1 }), true);
  const share = m.accepted ? Math.max(0, Math.min(costLimit, (costLimit * (m.sentiment - concern)) / remove)) : 0;
  // It weighs the order again as it settles, with the month's own bills of the holding company off its worth.
  // What the bank itself can let go, as an order signed now is held to it: cash, and liquid assets over its board's floor.
  const purse = parent ? null : purseOf(c, s), most = purse ? Math.max(0, Math.floor(Math.min(purse.cash, purse.liquid))) : ownerFree(c, s);
  return { bar: m.accepted ? '' : m.reason, floor: !!purse && purse.liquid < purse.cash, board: Math.max(0, Math.floor((m.equity - (parent ? ownerBills(c, s) : 0)) * share)), cash: most };
}
export function safe(c: Catalog, s: GameState, month: number, register?: Covered[], relief = false) {
  if (parentBars(s, relief).length) return false;
  const { cap, group } = trial(
    c,
    s,
    month,
    { entity: 1, amount: 0, internal: false },
    false,
    false,
    false,
    !!register,
  );
  if (register)
    for (const item of register) {
      try {
        checkCovered(
          cap.totalCapital,
          [...register.filter((other) => other !== item), ...servicesCredit(s.entityBooks, month)],
          item,
        );
      } catch {
        return false;
      }
    }
  return (
    // Money for an insurer's policyholders goes in past a bank that has slipped to adequately capitalized, by the month's own books, and no further.
    (relief ? cap.wellCapitalized || cap.category === 'adequatelyCapitalized' : cap.wellCapitalized && !cap.deNovoLeverageShortfall) &&
    (!group ||
      (!group.plan.deficient &&
        !group.debt.excessive &&
        !group.debt.late &&
        (group.size.small || group.capital.minimumMet)))
  );
}

/**
 * Desks that settle later in the step have no close of the month yet, and a trial of the group reads one.
 * They stand in it as the month finds them, and those that have closed as they are: what they held at the last close, and what this month's costs
 * left unpaid. Capital markets and swaps desks are only planned until then; a trust desk's row opens at the lock.
 */
function awaiting(books: EntityBooks, month: number): EntityBooks {
  const row = <T,>(history: T[], part: object) => [...history, { ...history.at(-1), month, ...part } as T];
  return {
    ...books,
    ...(books.underwriters
      ? { underwriters: books.underwriters.map((d) => d.plan ? { ...d, history: row(d.history, { unpaid: d.plan.unpaid, interest: 0, sales: [] }) } : d) }
      : {}),
    ...(books.insurers
      ? { insurers: books.insurers.map((d) => d.plan ? { ...d, history: row(d.history, { unpaid: d.plan.unpaid, ...(d.plan.work ? { work: d.plan.work } : {}), ...(d.plan.estate === undefined ? {} : { estate: d.plan.estate, work: undefined }) }) } : d) }
      : {}),
    ...(books.communities ? { communities: books.communities.map((d) => awaitingCommunity(d, month)) } : {}),
    ...(books.swaps
      ? { swaps: books.swaps.map((d) => d.plan ? { ...d, history: row(d.history, { unpaid: d.plan.unpaid }) } : d) }
      : {}),
    ...(books.trusts
      ? { trusts: books.trusts.map((d) => {
          const now = d.history.at(-1), prior = d.history.at(-2);
          // Once it has closed, its own row holds the rights: last month's are only for a trial made before that.
          if (now?.month !== month || !prior || now.receipts.length || now.placed) return d;
          // The servicing rights it kept, as last valued.
          return { ...d, history: [...d.history.slice(0, -1), { ...now, receipts: prior.receipts, ...(prior.placed ? { placed: prior.placed } : {}) }] };
        }) }
      : {}),
  };
}

/**
 * Whether the group's own capital still meets its minimums once `change` is on the open books of its
 * subsidiaries, all of it on copies: the group is closed as the month will close it, taxes included.
 */
export function groupStands(c: Catalog, s: GameState, month: number, change: (copy: GameState) => void) {
  const { parent } = s.organization;
  if (!s.entityBooks || !parent) return true;
  const copy: GameState = {
    ...s,
    bank: { ...s.bank, ledger: workingCopy(s.bank.ledger) },
    organization: { ...s.organization, parent: { ...parent, ledger: workingCopy(parent.ledger) } },
    entityBooks: {
      ...awaiting(s.entityBooks, month),
      children: s.entityBooks.children.map((x) => ({
        ...x,
        ledger: workingCopy(x.ledger),
        tax: structuredClone(x.tax),
        history: [...x.history.slice(0, -1), ...structuredClone(x.history.slice(-1))],
      })),
    },
  };
  for (const x of copy.entityBooks?.children ?? []) if (x.history.at(-1)?.period !== month) stage(c, copy, month, x);
  change(copy);
  closeEntities(c, copy, createCalendar(c.config.game.startDate), month);
  const { group } = trial(c, copy, month, { entity: 1, amount: 0, internal: false }, false, false, false, true);
  return (
    !group ||
    (!group.plan.deficient && !group.debt.excessive && !group.debt.late && (group.size.small || group.capital.minimumMet))
  );
}

/**
 * What the bank can pay out for its businesses in a month: cash over what it owes, and over the board's floor on liquid assets.
 * Settlement reads it on the books of the day. As an order is signed it is read on the last close, for the whole batch:
 * nobody knows yet what the month's customers will pay in, draw or borrow.
 */
export interface Purse {/** Over what the bank owes. */cash:number;/** Over the board's floor on liquid assets. */liquid:number;/** Income tax it owes and does not pay this month: a desk's own setup leaves it be. */tax:number}
/** The bank's purse at its last close, for the orders of the coming month: income tax that falls due in it goes out before any of them. */
export function purseOf(c: Catalog, s: Pick<GameState, 'bank' | 'rates' | 'settings' | 'meta'>): Purse {
  const { payable } = s.bank.tax, due = s.meta.monthIndex % MONTHS_PER_QUARTER === 0;
  if (!due) return { ...bankFree(c, s), tax: payable };
  // Paid out of cash, it leaves the bank that much less in liquid assets, and in the assets its floor is a share of.
  const { cash, liquid } = bankFree(c, s, payable);
  return { cash, liquid: liquid - payable * (1 - s.settings.liquidityLimits.liquidity), tax: 0 };
}
const NO_CASH = 'Cash reserved or insufficient', FLOOR = 'Bank liquidity floor';
export function bankFree(c: Catalog, s: Pick<GameState, 'bank' | 'rates' | 'settings'>, tax = 0): { cash: number; liquid: number } {
  const balance = (code: string) => ledgerBalance(c, s.bank.ledger, code), mix = fundingMix(c, s.bank, s.rates, collateralPosition(c, s.bank, s.rates));
  return {
    cash: balance(c.roles.cash) + balance(groupConfig.dividendPayable) + balance(c.roles.accruedInterestPayable) + balance(c.roles.accruedExpenses) + (s.bank.merchantPayable ?? 0) - tax,
    // A bank still funded by its capital is not held to the limits on its mix of funding.
    liquid: mix.mixJudged ? mix.liquidAssets - mix.totalAssets * s.settings.liquidityLimits.liquidity : Infinity,
  };
}

function apply(
  c: Catalog,
  s: GameState,
  x: Subsidiary,
  o: EntityOrder,
  register: Covered[],
  capital: number,
  home: boolean,
  /** The rate as the month opened, on which the order was signed: a move since then is not the borrower's to pay. */
  rate: number,
  purse: Purse | undefined,
) {
  const { investment, pickup, expense } = c.config.authority.books;
  const { cash, accruedExpenses } = c.roles;
  const { amount, action } = o;
  const row = x.history.at(-1);
  if (!row) throw Error('Missing open entity');
  const own = x.owner === 1 ? s.bank : s.organization.parent;
  if (!own) throw Error('Missing issuer');
  const chart = x.owner === 1 ? c : parentCatalog(c);
  const available =
    ledgerBalance(c, x.ledger, cash) - x.tax.payable + ledgerBalance(c, x.ledger, accruedExpenses) - heldForPolicyholders(c, x.ledger.balances) - earmarked(s.entityBooks, x.scope);
  const ownerEntry = (dr: string, cr: string) =>
    entry(chart, own.ledger, x.id, 'entity.invest', dr, cr, amount);
  if (action === 'capitalize' || action === 'advance') {
    const fromBank = action === 'advance' || x.owner === 1;
    if (fromBank) {
      const free = purse ?? bankFree(c, s);
      if (free.cash < amount) return NO_CASH;
      if (free.liquid < amount) return FLOOR;
      free.cash -= amount;
      free.liquid -= amount;
    } else {
      const balance = (code: string) => ledgerBalance(c, own.ledger, code);
      if (balance(cash) + balance(groupConfig.dividendPayable) + balance(c.roles.accruedInterestPayable) + balance(accruedExpenses) < amount)
        return 'Cash reserved or insufficient';
      if ((s.organization.parent?.review?.capacity ?? 0) < amount) return 'Parent cash unavailable';
    }
  }
  switch (action) {
    case 'capitalize':
      ownerEntry(investment, cash);
      entry(c, x.ledger, x.id, 'entity.equity', cash, c.roles.surplus, amount);
      break;
    case 'commit':
      if (amount > available) return 'Unfunded commitment';
      if (amount) entry(c, x.ledger, x.id, 'entity.commit', expense, cash, amount);
      x.committed = o.month;
      break;
    case 'distribute': {
      // Earnings first. Only a subsidiary that has wound down gives back what was paid in.
      const kept = -Number(x.ledger.balances[c.chart.retainedEarnings]), earned = home ? Math.min(amount, Math.max(0, kept)) : amount;
      if (amount > available || (!home && amount > kept)) return 'Trapped cash or deficit';
      if (earned) entry(c, x.ledger, x.id, 'entity.equity', c.config.coa.closing.retainedEarnings, cash, earned);
      if (amount > earned) entry(c, x.ledger, x.id, 'entity.equity', c.roles.surplus, cash, amount - earned);
      ownerEntry(cash, investment);
      break;
    }
    case 'advance': {
      // Mistakes not yet due and premiums held for the title insurer are no arrears. Both stay out of the collateral.
      if (ledgerBalance(c, x.ledger, accruedExpenses) + keptFor(s.entityBooks, x.scope, o.month) < 0) return 'Outstanding operating arrears';
      // One closed-month quote. Lock pre-existing external cash, never proceeds.
      const fee = roundHalfAway((amount * rate * c.config.authority.books.advanceMonths) / 12);
      if (!(rate > 0) || fee <= 0 || available < fee) return 'No market quote or fee cover';
      const item = coverage(c, x, amount, available - fee);
      try {
        // Charges the bank has not been paid count against what it may lend to affiliates.
        checkCovered(capital, [...register, ...servicesCredit(s.entityBooks, o.month)], item);
      } catch {
        return 'Reg W collateral or limit';
      }
      register.push(item);
      row.rate = rate;
      row.fee = fee;
      row.capital = capital;
      row.collateral = available - fee;
      entry(c, s.bank.ledger, x.id, 'entity.advance', investment, cash, amount);
      entry(c, x.ledger, x.id, 'entity.borrowed', cash, accruedExpenses, amount);
      entry(c, x.ledger, x.id, 'entity.fee', expense, cash, fee);
      entry(c, s.bank.ledger, x.id, 'entity.fee', cash, pickup, fee);
      break;
    }
  }
  row.order = o;
  return null;
}

function stage(c: Catalog, s: GameState, month: number, x: Subsidiary) {
  if (openPeriod(x.ledger) !== month || x.history.at(-1)?.period === month)
    throw Error('Duplicate entity settlement');
  const prior = x.history.at(-1)?.order;
  if (prior?.action === 'advance') {
    entry(c, x.ledger, x.id, 'entity.repaid', c.roles.accruedExpenses, c.roles.cash, prior.amount);
    entry(
      c,
      s.bank.ledger,
      x.id,
      'entity.advance',
      c.roles.cash,
      c.config.authority.books.investment,
      prior.amount,
    );
  }
  // Any company's cash may be elsewhere as its tax falls due: out on claims, lent, in equipment or bonds, or not yet paid by its clients. What cash does not reach waits, and is paid as cash comes.
  // A title insurer's premiums and clients' deposits are not the company's to pay it with.
  const late = payTaxFromCash(c, x, month, taxDue(x, month), insurersMoney(s.entityBooks, x.scope) + servicesHeld(s.entityBooks, x.scope));
  if (x.since < month && s.common.registers.at(-1)?.month === month && s.common.registers.at(-1)?.change)
    restrict(c, x.tax, month, Math.max(0, classTotal(c, x.ledger.balances, 'equity')));
  x.history.push({
    period: month,
    settlement: { federal: { paid: 0, refunded: 0 }, state: { paid: 0, refunded: 0 } },
    tax: returnSchedule(x.tax),
    flows: emptyFlows(),
    order: null,
    rate: 0,
    fee: 0,
    capital: 0,
    collateral: 0,
    ...(late.federal + late.state > 0 ? { late } : {}),
  });
}

/** Mandatory service precedes the optional atomic batch. Only publish
 * open ledgers after the funded trial. No implicit financing on rejection. */
export function settleEntities(
  c: Catalog,
  regional: RegionalModel | null,
  s: GameState,
  ctx: Pick<TickCtx<Catalog>, 'phase' | 'month' | 'calendar'>,
  /** The benchmark rate as the month opened. */
  quote = Number(s.rates[c.config.authority.books.benchmark]),
  /** Set only where an order is tried as it is signed. */
  purse?: Purse,
) {
  const books = s.entityBooks;
  if (!books) return;
  const { month } = ctx;
  if (books.pending.length && (!entityBatch.safeParse(books.pending).success||duplicateProgram(s,books.pending)))
    throw Error('Invalid or repeated order');
  const parent = s.organization.parent;
  if (
    ctx.phase !== 'corporate' ||
    s.status !== 'active' ||
    openPeriod(s.bank.ledger) !== month ||
    (parent && openPeriod(parent.ledger) !== month)
  )
    throw Error('Outside entity settlement window');
  for (const x of books.children) stage(c, s, month, x);
  if (!books.pending.length) return;
  const draft: EntityBooks = {
    ...books,
    pending: [],
    children: books.children.map((x) => ({
      ...x,
      ledger: workingCopy(x.ledger),
      history: [...x.history.slice(0, -1), ...structuredClone(x.history.slice(-1))],
    })),
  };
  const copy = {
    ...s,
    bank: { ...s.bank, ledger: workingCopy(s.bank.ledger) },
    entityBooks: draft,
    organization: { ...s.organization, parent: parent && { ...parent, ledger: workingCopy(parent.ledger) } },
  };
  const register: Covered[] = [...(parent?.affiliates ?? [])];
  const votes = books.pending.map((o) => {
    const b = s.businesses.cases.find((b) => b.id === o.id);
    if (!b) throw Error('Missing business mandate');
    const p = fundingProposal(c, b, o);
    const m = s.governance.minutes.findLast(
      (m) => m.month === month && JSON.stringify(m.proposal) === JSON.stringify(p),
    );
    return { o, b, p, m };
  });
  function attempt() {
    const relief = votes.every(({ o, b }) => relieves(c, s, b, o)), home = votes.every(({ o, b }) => homeward(s, b, o));
    // As an order is signed, the month's own results are nobody's knowledge: it is refused for what the holding company's standing already bars,
    // and for what the order itself would do to capital, never because the month is expected to bring the bank or the group under a line.
    const stands = safe(c, s, month, undefined, relief);
    if (!home && (purse ? parentBars(s, relief).length : !stands)) return 'Pre-action capital or supervisory restriction';
    if (overWelfareLimit(c, s, books?.pending ?? [])) return 'Public welfare limit';
    for (const { o, b, p, m } of votes) {
      const held = m && !homeward(s, b, o) && capitalBar(c, s, b, o, quote);
      if (held) return held;
      if (!m || o.month !== month || !currentConsent(c, s, m, p, lets(c, s, b, o)) || !permitted(c, regional, s, o, false, quote))
        return 'Authority unavailable';
      if (o.action === 'commit') {
        if(b.terms.syndication)draft.syndications=[...(draft.syndications??[]),syndicationDesk(c,b,month,s.settings.modes.staffing,draft.syndications?.find(d=>d.id===b.converts)?.rule)];
        if(b.terms.underwriter)draft.underwriters=[...(draft.underwriters??[]),underwritingDesk(b,month,s.settings.modes.staffing)];
        if(b.terms.insurer)draft.insurers=(draft.insurers??[]).map(d=>d.id===b.id?{...d,paid:month}:d);
        if(b.terms.community)draft.communities=[...(draft.communities??[]),communityDesk(b,month,s.settings.modes.staffing)];
        if(b.terms.titleCompany)draft.titleCompanies=[...(draft.titleCompanies??[]),titleCompanyDesk(b,month,s.settings.modes.staffing,placesOf(null,c,s))];
        if(b.terms.dataServices)draft.dataServices=[...(draft.dataServices??[]),servicesDesk(b,month,s.settings.modes.staffing)];
        if(b.terms.swap)draft.swaps=[...(draft.swaps??[]),swapDesk(b,month,s.settings.modes.staffing,c)];
        if(b.terms.arranger)draft.trusts=[...(draft.trusts??[]),trustDesk(b,month,s.settings.modes.staffing)];
        if(b.terms.lease)draft.leases=[...(draft.leases??[]),leaseDesk(b.id,month)];
        const d = startDesk(c, b, month, s.settings.modes.staffing);
        if(b.terms.line==='sba')draft.sba=[...(draft.sba??[]),{id:b.id,paid:month,seats:0,portable:false,policy:{share:0,fee:c.config.sba.minimum,utilization:1},history:[]}];
        if(b.terms.servicing) draft.servicing=[...(draft.servicing??[]),{
          id:b.id,paid:month,policy:{retain:false,limit:0,utilization:1},seats:0,portable:false,cohorts:[],due:[],history:[]
        }];
        const addon=trustHost(s,b);
        if(addon&&draft.services){
          draft.services={...draft.services,desks:draft.services.desks.map(t=>t.id===addon.host.id?
           {...t,fiduciary:[...(t.fiduciary??[]),{id:b.id,name:addon.name,paid:month}]}:t)};
        }
        const name=moduleName(b.terms.line);
        const host=operating(copy);
        if(name&&host&&draft.services){
          draft.services={...draft.services,desks:draft.services.desks.map(t=>t.id===host.id?
           {...t,modules:[...(t.modules??[]),{id:b.id,name,paid:month}]}:t)};
        }
        if (b.terms.line==="communityDesk" || b.terms.line==="muniDealer" || b.terms.line==="syndications" || b.terms.line==="customerSwaps" || b.terms.line==="securitization" || b.terms.line==="equipment" || d || addon || name || b.terms.line==='sba' || b.terms.line === 'mortgage' || b.terms.line==='servicing') {
          if (d)
            draft.services = {
              ...draft.services,
              markets: draft.services?.markets ?? [],
              desks: [...(draft.services?.desks ?? []), d],
            };
          if (!d || d.bank) {
            const free = purse ?? { ...bankFree(c, copy), tax: copy.bank.tax.payable };
            if (free.cash - free.tax < o.amount) return 'Insufficient free cash';
            if (free.liquid < o.amount) return 'Insufficient free cash: ' + FLOOR;
            free.cash -= o.amount;
            free.liquid -= o.amount;
            if (o.amount)
              entry(
                c,
                copy.bank.ledger,
                addon?.host.id??(name&&host?host.id:b.id),
                'business.commit',
                c.config.authority.books.expense,
                c.roles.cash,
                o.amount,
              );
            continue;
          }
        }
      }
      let x = draft.children.find((x) => x.scope === o.id);
      if (!x) {
        const { entity } = profile(c, b.terms.line);
        if (entity === 'bank' || o.action !== 'capitalize') return 'Missing subsidiary';
        x = form(c, o.id, entity, month);
        stage(c, copy, month, x);
        draft.children.push(x);
        // Its state counts it from the day it has capital, before anybody works there.
        if(b.terms.insurer)draft.insurers=[...(draft.insurers??[]),insurerDesk(c,b.id,s.settings.modes.staffing)];
      }
      const reason = apply(c, copy, x, o, register, s.bank.capital?.totalCapital ?? 0, homeward(s, b, o), quote, purse);
      if (reason) return reason;
    }
    if (home) return null;
    const test = {
      ...copy,
      bank: { ...copy.bank, ledger: workingCopy(copy.bank.ledger) },
      organization: {
        ...copy.organization,
        parent: copy.organization.parent && {
          ...copy.organization.parent,
          ledger: workingCopy(copy.organization.parent.ledger),
        },
      },
      entityBooks: awaiting(structuredClone(draft), month),
    };
    closeEntities(c, test, ctx.calendar, month);
    if ((!purse || stands) && !safe(c, test, month, register, relief)) return 'Funded capital restriction';
    return null;
  }
  const failure = attempt();
  books.pending = [];
  if (!failure) {
    adoptLedger(s.bank.ledger, copy.bank.ledger);
    if (parent && copy.organization.parent) parent.ledger = copy.organization.parent.ledger;
    s.entityBooks = draft;
    for (const { b, o } of votes)
      if (o.action === 'commit' && b.terms.mortgage)
        s.mortgages = [...(s.mortgages ?? []), openMortgage(c, b, month)];
  }
  for (const { b, m, o } of votes) {
    if (m && m.effective === null) {
      if (failure) m.withdrawn = true;
      else m.effective = month;
    }
    log(s, b, o.action + ' ' + o.amount + ' cents ' + (failure ?? 'settled'), !!failure);
  }
}
