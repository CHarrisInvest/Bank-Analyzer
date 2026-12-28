import { DEALER_FAILED, dealersFailed } from '../shocks/companies';
import { interrupted, stopped } from '../shocks/interrupted';
import {brokerProgram} from '@denovo/config';
import {withdrawn} from './equipment';
import {submitLicense,reviewLicense} from './agency-license';
import {agencyBars,creditFiles,terminated,annuityRoute,licenseExpiry} from './agency';
import {providerDue,wealthBars} from './wealth';
import {officerReview,trustBars} from './trust-office';
import {asOf,endsIn,extended,extendedNow,extensionBar,told} from './agreement';
import {offMarket} from './data-services';
import {processorEnds} from './merchant';
import {hostGoing,stopsOf,wouldStop} from './intake';
import {deskAt,openingPaid} from './companies';
import {bankerBars} from './capital-markets';
import {insurerBars,seizedAt} from './insurer';
import {nameTaken} from './insurer-policies';
import {titleCompanyBars} from './title-company';
import {FINDINGS,type Finding} from './findings';
import {discharged} from './companies';
import {barMet,closedAbove,heldBy,leftBar,NEEDS} from './line-history';
import {issuerBars} from './mortgage';
import { businessCommandSchema, type BusinessCase, type BusinessCommand } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { privateOwners } from '../corporate/access';
import type { Rng } from '../core/rng';
import { businessOdds } from '../game/applications';
import type { ValidationResult } from '../game/decisions';
import { restrictionsOf } from '../game/enforcement';
import type { GameState } from '../game/state';
import { currentConsent, deliberate, type Proposal } from '../governance/consent';
import type { RegionalModel } from '../regional/model';
import { exposure, isParent, powers, profile, schedule } from './powers';
import { ANOTHER_MONTH, NOT_FILLED_IN, NOT_YET_OPEN, refused } from './refusals';

export function proposal(catalog: Catalog, c: BusinessCase): Proposal {
  const p = profile(catalog, c.terms.line);
  const { id, terms, jurisdiction } = c;
  return {
    kind: terms.route.mode === 'buy' ? 'acquisition' : p.entity === 'fhc_sub' ? 'fhcActivity' : 'business',
    terms: JSON.stringify({ id, terms, jurisdiction }),
    cost: exposure(terms.route), shareholderVote: c.vote,
    ...(isParent(p) ? { issuer: 2 as const } : {}),
  };
}

export function mandate(catalog: Catalog, state: GameState, c: BusinessCase) {
  const expected = proposal(catalog, c);
  return state.governance.minutes.findLast(m => m.month === c.consent && m.accepted && !m.withdrawn &&
    JSON.stringify(m.proposal) === JSON.stringify(expected));
}

/** The lines whose agreement the desk itself renews: the new date is kept on the desk, and the signed terms stay as they were. */
export const AGREEMENTS = ['syndication', 'underwriter', 'swap', 'arranger', 'insurer',
  'community',
  'titleCompany'] as const;
/** When a desk's agreement runs out: as signed, or as renewed since. A renewal given this month counts, though a conversion signed after it ends the desk first. */
export function agreedUntil(state: GameState, b: BusinessCase) {
  // An insurer's is its state license, renewed by a new filing of its own.
  if (b.terms.insurer || b.terms.titleCompany) return licenseExpiry(b, state.meta.monthIndex);
  if (b.terms.community) { const d = state.entityBooks?.communities?.find(x => x.id === b.id); return d?.pending?.renew?.expires ?? d?.expires ?? b.terms.community.expires; }
  const e = state.entityBooks, { syndication, underwriter, swap, arranger } = b.terms;
  const desks = syndication ? e?.syndications : underwriter ? e?.underwriters : swap ? e?.swaps : arranger ? e?.trusts : undefined;
  const d = [...(desks ?? [])].find(x => x.id === b.id);
  return d?.pending?.renew?.expires ?? d?.expires ?? (syndication ?? underwriter ?? swap ?? arranger)?.expires ?? 0;
}

const needsVote = (state: GameState, c: BusinessCase) =>
  c.terms.route.mode === 'buy' && !privateOwners(state.organization.listing);

export function available(c: BusinessCase, action: Exclude<BusinessCommand['action'], 'launch'|'relicense'|'extend'>, month: number) {
  switch (action) {
    case 'cancel': return c.effective === null && !['refused','cancelled'].includes(c.status);
    case 'offer': return ['effective','suspended','runoff'].includes(c.status) && c.offer?.month !== month;
    case 'convert': return c.status==='effective'&&c.terms.route.mode!=='partner';
    case 'runoff': return c.status === 'effective' || c.status === 'suspended';
    case 'renew': return c.status === 'expired' || (c.status === 'building' && c.earliest === month);
    case 'restart': return c.status === 'suspended';
  }
}

const NOT_THERE = 'The bank has no such business.';
const PENDING = 'Another order for it is signed this month. Give this one next month.';
const RUN_OUT = 'The agreement it rests on has run out, or runs out this month.';
/** Why each order is not open to a business where it stands. */
const NOT_NOW: Record<Exclude<BusinessCommand['action'], 'launch' | 'relicense' | 'convert' | 'offer' | 'extend'>, string> = {
  cancel: 'It has been approved, or was refused or withdrawn. A business that has been approved is closed instead, whether or not it is set up.',
  runoff: 'Only a business that is at work or stopped can be closed.',
  renew: 'Only an approval that has run out can be renewed.',
  restart: 'Only a business that has been stopped can be restarted.',
};

export function submitBusiness(catalog: Catalog, regional: RegionalModel | null, state: GameState, command: BusinessCommand): ValidationResult | null {
  const parsed = businessCommandSchema.safeParse(command);
  const reject = (reason: string, control = 'business') => refused(control, reason);
  const month = state.meta.monthIndex;
  if (!parsed.success) return reject(NOT_FILLED_IN);
  if (parsed.data.month !== month) return reject(ANOTHER_MONTH);
  if (!state.decisions) return reject(NOT_YET_OPEN);
  // A company its state has taken over takes no more orders.
  if(parsed.data.action!=='launch'&&seizedAt(state,parsed.data.id)!==undefined)return reject('Taken over by its state');
  if(parsed.data.action==='relicense')return submitLicense(catalog,regional,state,parsed.data)?null:reject('A new license can be filed for once the old one has run out and the business has stopped for it, with papers that outlast the review, and not while another filing or order of it is open.','business.license');
  // Only a dated, non-binding proposal. Record the prior close, never a
  // fictional buyer or prospective cash. Keep ordinary intake and duties.
  if (parsed.data.action === 'offer') {
    const { id, share, askingCents } = parsed.data;
    const prior = state.businesses.cases.find(b => b.id === id);
    const h = (state.entityBooks?.communities?.find(d=>d.id===id)??
      state.entityBooks?.titleCompanies?.find(d=>d.id===id)??
      state.entityBooks?.dataServices?.find(d=>d.id===id)??
      state.entityBooks?.services?.desks.find(d => d.id === id)??state.entityBooks?.syndications?.find(d=>d.id===id)??state.entityBooks?.underwriters?.find(d=>d.id===id)??state.entityBooks?.insurers?.find(d=>d.id===id)??state.entityBooks?.swaps?.find(d=>d.id===id)??state.entityBooks?.trusts?.find(d=>d.id===id)??state.entityBooks?.leases?.find(d=>d.id===id)??state.entityBooks?.sba?.find(d=>d.id===id)??state.mortgages?.find(d=>d.id===id)??state.entityBooks?.servicing?.find(d=>d.id===id))?.history.at(-1);
    if (!prior) return reject(NOT_THERE);
    if (prior.pending) return reject(PENDING);
    if (prior.offer?.month === month) return reject('A price has been asked for it this month already.');
    if (!available(prior, 'offer', month) || !h || h.month !== month - 1 || !h.stock) return reject('There is nothing to sell: it is not at work, or it closed the last month without customers.');
    const offer = { month, share, askingCents, stock: h.stock, queue: h.queue, unpaid: h.unpaid };
    state.businesses = { ...state.businesses, cases: state.businesses.cases.map(b => b === prior ? { ...b, offer } : b) };
    return null;
  }
  // The agreement of a card program, a trust department or a wealth business to a later month, on the terms it has. Nobody is asked: the board approved the terms.
  if (parsed.data.action === 'extend') {
    const order = parsed.data, prior = state.businesses.cases.find(b => b.id === order.id);
    if (!prior) return reject(NOT_THERE);
    const bar = extensionBar(state, prior, order, b => partnerGone(state, b));
    if (bar) return reject(bar);
    state.businesses = { ...state.businesses, cases: state.businesses.cases.map(b => b === prior ? extended(b, order) : b) };
    return null;
  }
  const conversion=parsed.data.action==='convert'?parsed.data:null;
  const upgrade=parsed.data.action==='launch'?parsed.data.terms.merchant?.upgradeFrom:undefined;
  // A processor's renewal waits for a desk that goes on: a runoff, a conversion or an upgrade would end it the same month.
  const ending=conversion?.id??upgrade??(parsed.data.action==='runoff'?parsed.data.id:undefined);
  if(ending!==undefined&&state.entityBooks?.services?.desks.find(d=>d.id===ending)?.merchant?.action==='renew')return reject('Its agreement with the card processor is being renewed this month. Close or convert it another month.');
  const longer=ending===undefined?undefined:state.businesses.cases.find(b=>b.id===ending);
  if(longer&&extendedNow(longer,month)!==null)return reject('Its agreement is being renewed this month. Close it or hand it over another month.');
  const priorDesk=state.businesses.cases.find(b=>b.id===(conversion?.id??upgrade));
  if(upgrade&&(parsed.data.action!=='launch'||!priorDesk||priorDesk.pending||priorDesk.status!=='effective'||
    state.entityBooks?.pending.some(o=>o.id===upgrade)||!state.entityBooks?.services?.desks.some(d=>d.id===upgrade)||
    priorDesk.terms.line!==parsed.data.terms.line||parsed.data.terms.route.mode==='buy'||
    priorDesk.terms.merchant?.model!==(parsed.data.terms.merchant?.model==='iso'?'referral':'iso')))return reject('Only a referral or an agent agreement that is at work, with no other order this month, can be raised to the next step.');
  if(conversion&&(priorDesk?.terms.issuing||priorDesk?.terms.cards||!priorDesk||!available(priorDesk,'convert',month)||priorDesk.pending||state.entityBooks?.pending.some(o=>o.id===priorDesk.id)||
    !(state.entityBooks?.communities?.some(d=>d.id===priorDesk.id)||
      state.entityBooks?.titleCompanies?.some(d=>d.id===priorDesk.id)||
      state.entityBooks?.services?.desks.some(d=>(d.bank||!!priorDesk.terms.merchant||!!priorDesk.terms.agency)&&d.id===priorDesk.id)||state.entityBooks?.syndications?.some(d=>d.id===priorDesk.id)||state.entityBooks?.underwriters?.some(d=>d.id===priorDesk.id)||state.entityBooks?.insurers?.some(d=>d.id===priorDesk.id&&d.paid!==undefined)||state.entityBooks?.swaps?.some(d=>d.id===priorDesk.id)||state.entityBooks?.trusts?.some(d=>d.id===priorDesk.id)||state.entityBooks?.leases?.some(d=>d.id===priorDesk.id)||state.entityBooks?.sba?.some(d=>d.id===priorDesk.id)||state.mortgages?.some(d=>d.id===priorDesk.id)||priorDesk.terms.line==='servicing'&&state.entityBooks?.servicing?.some(d=>d.id===priorDesk.id))))return reject('Only a desk of the bank’s own that is set up and at work, with no other order this month, can be handed to a partner.');
  if(conversion && (!!conversion.merchant!==!!priorDesk?.terms.merchant ||
    (conversion.merchant&&(conversion.merchant.model!=='referral'||conversion.merchant.processor!==conversion.counterparty||
     conversion.bankShare<.1||conversion.bankShare>.25))||!!conversion.wealth!==!!priorDesk?.terms.wealth ||
    (conversion.wealth&&(!conversion.wealth.network||conversion.wealth.fund||conversion.wealth.model||
      conversion.bankShare<0.3||conversion.bankShare>0.4))))return reject('The partner’s terms do not fit this business: its kind of agreement, or the share the bank keeps.');
  // The partner's application carries the desk's agreement as it stands, not as it was first signed.
  const asRenewed=<T extends object>(t:T)=>({...t,expires:priorDesk?agreedUntil(state,priorDesk):0});
  // A conversion signs a runoff and a separately reviewed referral mandate.
  // No buyer, transfer, commitment or proceeds are presumed.
  const request=parsed.data.action==='convert'?{
    action:'launch' as const,id:state.businesses.next,month,
    terms:{...(priorDesk?.terms.community?{community:asRenewed(priorDesk.terms.community)}:{}),
      ...(priorDesk?.terms.titleCompany?{titleCompany:asRenewed(priorDesk.terms.titleCompany)}:{}),
      ...(priorDesk?.terms.syndication?{syndication:asRenewed(priorDesk.terms.syndication)}:{}),...(priorDesk?.terms.underwriter?{underwriter:asRenewed(priorDesk.terms.underwriter)}:{}),...(priorDesk?.terms.swap?{swap:asRenewed(priorDesk.terms.swap)}:{}),...(priorDesk?.terms.insurer?{insurer:asRenewed(priorDesk.terms.insurer)}:{}),...(priorDesk?.terms.arranger?{arranger:asRenewed(priorDesk.terms.arranger)}:{}),...(parsed.data.merchant?{merchant:parsed.data.merchant}:{}),...(priorDesk?.terms.platform?{platform:priorDesk.terms.platform}:{}),...(priorDesk?.terms.ndfi?{ndfi:priorDesk.terms.ndfi}:{}),...(priorDesk?.terms.abl?{abl:priorDesk.terms.abl}:{}),...(priorDesk?.terms.warehouse?{warehouse:priorDesk.terms.warehouse}:{}),...(priorDesk?.terms.correspondent?{correspondent:priorDesk.terms.correspondent}:{}),...(priorDesk?.terms.lease?{lease:{...priorDesk.terms.lease,vendor:parsed.data.vendor}}:{}),...(priorDesk?.terms.agency?{agency:{...priorDesk.terms.agency,expires:licenseExpiry(priorDesk,month)}}:{}),...(priorDesk?.terms.trust?{trust:asOf(priorDesk.terms.trust,priorDesk)}:{}),...(priorDesk?.terms.servicing?{servicing:priorDesk.terms.servicing}:{}),...(priorDesk?.terms.mortgage?{mortgage:{...priorDesk.terms.mortgage,agency:'aggregator' as const}}:{}),...(parsed.data.wealth?{wealth:parsed.data.wealth}:{}),line:parsed.data.wealth?'networking':priorDesk?.terms.line??'',route:{mode:'partner' as const,counterparty:parsed.data.counterparty,bankShare:parsed.data.bankShare,setupCents:parsed.data.setupCents}}
  }:parsed.data;
  const book = state.businesses;
  let c: BusinessCase;
  if (request.action === 'launch') {
    const { terms, id } = request;
    // The bank's own past in the line comes first: whatever else stands in the way, that is what the player is to know.
    const held = heldBy(catalog, state, terms, priorDesk);
    if (held) return reject(held.why);
    if(conversion&&!!priorDesk?.terms.lease!==!!conversion.vendor)return reject('A vendor is named for equipment leasing, and for nothing else.');
    if(terms.merchant&&terms.merchant.expires<=month)return reject(RUN_OUT);
    if(terms.swap&&dealersFailed(state).has(terms.swap.dealer))return reject(DEALER_FAILED);
    if(terms.lease&&(terms.lease.vendor&&terms.lease.vendor.expires<=month||
      conversion&&terms.lease.vendor?.name!==conversion.counterparty))return reject('The vendor’s agreement must run beyond this month and be with the company named.');
    if(terms.ndfi&&terms.ndfi.expires<=month)return reject(RUN_OUT);
    if(terms.abl&&terms.abl.expires<=month)return reject(RUN_OUT);
    if(terms.warehouse&&terms.warehouse.expires<=month)return reject(RUN_OUT);
    if(terms.correspondent&&terms.correspondent.expires<=month)return reject(RUN_OUT);
    const transfer=terms.issuing?.conversion;
    if(transfer && (!book.cases.some(x=>x.id===transfer.agent&&x.status==='effective'&&!x.pending&&x.terms.cards?.issuer===transfer.issuer)||
      !state.entityBooks?.services?.desks.some(d=>d.id===transfer.agent&&d.history.at(-1)?.stock)))return reject('Cards can be taken over only from the bank’s own agent card program, with the same issuer, at work and with cards out.');
    const insurance=terms.agency;
    if(nameTaken(state,terms,priorDesk?.id))return reject('An insurance company of that name is already one the group sells for or owns. Choose another name.');
    if(conversion&&insurance?.loans)return reject('Credit insurance on the bank’s loans cannot be handed to a partner.');
    if(insurance){
      const loans=insurance.loans??[];
      if(insurance.state!==state.setup.homeState||insurance.expires<=month||
       creditFiles(state,insurance).filter(l=>l.eligible).length!==loans.length||
       book.cases.some(other=>other!==priorDesk&&!discharged(state,other,month)&&!['cancelled','refused','marketplace'].includes(other.status)&&
        other.terms.agency?.loans?.some(id=>loans.includes(id))))return reject('The agency must be licensed in the bank’s home state beyond this month, and each loan it is to insure must be open to it and insured by no other.');
    }
    const election=brokerProgram(terms.wealth)?.annuity;
    const direct=election?.agencyId;
    if(direct&&book.cases.some(x=>brokerProgram(x.terms.wealth)?.annuity?.agencyId===direct&&!['refused','cancelled'].includes(x.status)&&!discharged(state,x,month)))return reject('That agency already places annuities for another business.');
    if(direct&&!book.cases.some(x=>x.id===direct&&x.terms.agency&&annuityRoute(x.terms.agency,election,month)&&!agencyBars(state,x).length&&x.status==='effective'&&!x.pending&&
      state.entityBooks?.services?.desks.some(d=>d.id===direct)))return reject('Annuities can be placed only through an agency of the group that is at work and licensed for them.');
    if(terms.wealth&&terms.wealth.expires<=month)return reject(RUN_OUT);
    if(terms.trust&&terms.trust.expires<=month)return reject(RUN_OUT);
    const p = catalog.config.authority.profiles.find(p => p.id === terms.line);
    if(terms.mortgage && terms.route.mode==='partner'&&terms.mortgage.agency!=='aggregator')return reject('A mortgage business run by a partner sells its loans to an investor, not to an agency.');
    if (id !== book.next) return reject('Another business was proposed since these terms were drawn up. Draw them up again.');
    if (!p?.modes.includes(terms.route.mode)) return reject('This line of business cannot be entered in that way.');
    c = { id, terms,...(priorDesk?{converts:priorDesk.id}:{}), jurisdiction: state.setup.homeState, vote: false, signed: month, consent: month, filed: null,
      earliest: null, effective: null, reviews: [], extended: false, status: 'queued', pending: null };
    if (offMarket(catalog, state, c)) return reject('Its charges to the bank must be near what the market asks, as rules on dealings inside a group require.');
  } else {
    const prior = book.cases.find(x => x.id === request.id);
    if (!prior) return reject(NOT_THERE);
    if (state.entityBooks?.pending.some(o=>o.id===request.id)) return reject('An order for its money is signed this month. Give this one next month.');
    if (prior.pending) return reject(PENDING);
    if (!available(prior, request.action, month)) return reject(NOT_NOW[request.action]);
    const gone=request.action==='restart'||request.action==='renew'?closedAbove(catalog,state,prior):null;
    if(gone!==null)return reject(leftBar(prior,gone),'business.powers');
    if((request.action==='restart'||request.action==='renew')&&hostGoing(catalog,state,prior))return reject('The business it is part of is to be closed or handed over this month, and it would end with it. Withdraw that order first.');
    // What would stop it again at the lock stops the order here, on every line. A license and capital are asked for below, as at a launch.
    const {community,titleCompany,syndication,underwriter,insurer,swap,arranger}=prior.terms,signed=community??syndication??underwriter??swap??arranger;
    // A renewal is locked with the month: but for a corporation's, a restart waits for it.
    const until=!signed||community?agreedUntil(state,prior):(deskAt(state.entityBooks,prior.id) as {expires?:number}|undefined)?.expires??signed.expires;
    if(request.action==='restart'){
      const [first]=[...stopsOf(catalog,state,prior),...(signed&&until<=month?['expired' as Finding]:[]),...((signed||titleCompany||insurer)&&interrupted(state, prior.id)?['interrupted' as Finding]:[])];
      const short=underwriter&&bankerBars(catalog,state,prior)[0];
      if(first==='expired'&&agreedUntil(state,prior)>month)return reject('Its agreement is renewed as the month is played. Start it the month after.');
      if(first||short)return reject(first?FINDINGS[first]:String(short));
    }
    // The month's renewal counts from its lock, and the restart is asked at the same lock: it waits a month, as the other families' does.
    if(request.action==='restart'&&(endsIn(prior,month-1)??Infinity)<=month)return reject(extendedNow(prior,month)===null?RUN_OUT:'Its agreement is renewed as the month is played. Start it the month after.');
    if(prior.terms.ndfi&&request.action==='restart'&&prior.terms.ndfi.expires<=month)return reject(RUN_OUT);
    if(prior.terms.abl&&request.action==='restart'&&prior.terms.abl.expires<=month)return reject(RUN_OUT);
    if(prior.terms.warehouse&&request.action==='restart'&&prior.terms.warehouse.expires<=month)return reject(RUN_OUT);
    if(prior.terms.correspondent&&request.action==='restart'&&prior.terms.correspondent.expires<=month)return reject(RUN_OUT);
    if(prior.terms.merchant&&request.action==='restart'&&(merchantBar(state,prior,month)||interrupted(state, prior.id)))return reject('Processor unavailable or statement unresolved');
    if (request.action === 'restart' && (partnerGone(state,prior) || stopped(state, prior.id))) return reject('The outside company it relies on has left it, or an incident still keeps it from working.');
    if(request.action==='renew'&&swap&&dealersFailed(state).has(swap.dealer))return reject(DEALER_FAILED);
    if (request.action === 'renew' && prior.status === 'building' &&
      prior.consent + catalog.config.governance.expires > month) return reject('Its approval still stands: there is nothing to renew.');
    c = { ...prior, pending: request.action };
  }
  // Copy on write: rejecting another instruction in this patch cannot leave a mandate.
  if (request.action !== 'cancel' && request.action !== 'runoff') {
    const p = profile(catalog, c.terms.line);
    const bars = [...(['restart','renew'].includes(request.action) ? lockBars(catalog, regional, state, c, c.pending) : []), ...titleCompanyBars(state,c),
      ...agencyBars(state,c), ...insurerBars(catalog,state,c), ...issuerBars(catalog,state,c), ...powers(catalog, regional, state, p, c.terms.route.mode),
      ...(state.setup.homeState !== c.jurisdiction ? ['Jurisdiction changed'] : [])];
    if (bars[0]) return reject(request.action === 'launch' ? bars[0] : barMet(catalog, state, c, bars[0]), 'business.powers');
    c.vote = needsVote(state, c);
    c.consent = month;
    const m = deliberate(catalog, state, proposal(catalog, c), true, false, openingPaid(state, c));
    const g = state.governance;
    state.governance = { ...g, minutes: [...g.minutes, { ...m, effective: null, withdrawn: false }] };
    if (!m.accepted) return reject(m.reason, 'board.' + m.proposal.kind);
  }
  state.businesses = request.action === 'launch'
    ? { ...book, next: book.next + 1, cases: [...book.cases.map(x=>x===priorDesk?{...x,pending:'runoff' as const}:x), c] }
    : { ...book, cases: book.cases.map(x => x.id === c.id ? c : x) };
  return null;
}

export function log(state: GameState, c: BusinessCase, message: string, red = false) {
  const month = state.meta.monthIndex;
  const text = c.terms.line + ' #' + c.id + ' ' + message;
  state.businesses.events.push({ id: c.id, month, message: text });
  state.changes.push({ month, area: 'corporate', mode: 'manual', kind: 'action',
    control: 'business.' + c.terms.line, to: text, unit: 'text' });
  state.alerts.push({ month, kind: 'organization', severity: red ? 'red' : 'amber', policy: text });
}

/** Whether the outside company a line depends on has left it: the lock then winds the line down, whatever is signed. */
export const partnerGone=(state: GameState,c: BusinessCase)=>withdrawn(state,c)||providerDue(state,c)||terminated(state,c);
export const settlesForOthers=({terms:t}: BusinessCase)=>!!(t.platform||t.ndfi||t.abl||t.warehouse||t.correspondent);
/** Whether a line that stopped with a company it relies on, or with an incident of the bank's own, waits for the player to start it again (9.33.37): its month or the checks after it suspend it, by its own rules. The others take up their work by themselves. */
export const asksRestart=(c: BusinessCase)=>!!c.terms.merchant||settlesForOthers(c)||AGREEMENTS.some(key=>c.terms[key]);
/** The line at work whose desk an add-on is part of. */
const hostOf=(catalog: Catalog,state: Pick<GameState,'businesses'>,c: Pick<BusinessCase,'terms'>)=>{const {addonOf}=profile(catalog,c.terms.line);return addonOf?state.businesses.cases.find(x=>x.terms.line===addonOf&&x.status==='effective'):undefined;};
/** Whether a line at work is about to stop, for its own sake or for that of the line it is part of. */
function stopping(catalog: Catalog, regional: RegionalModel | null, state: GameState, c: BusinessCase): boolean {
  const host=hostOf(catalog,state,c);
  return partnerGone(state,c)||wouldStop(catalog,state,c)||stopBars(catalog,regional,state,c).length>0||!!host&&stopping(catalog,regional,state,host);
}
/** `powers` asks whether any business of the line above is at work; a service asks for its own, which the next desk of the line is not. */
function hosted(catalog: Catalog,state: GameState,c: BusinessCase,bars: string[]) {
  const needs=NEEDS+String(profile(catalog,c.terms.line).addonOf);
  return bars.includes(needs)||closedAbove(catalog,state,c)===null?bars:[...bars,needs];
}
/** What bars a business as its month is locked. A restart or a renewal is asked the same as it is signed, so that none is taken that is bound to be blocked. */
export function lockBars(catalog: Catalog, regional: RegionalModel | null, state: GameState, c: BusinessCase, action: BusinessCase['pending']) {
  const month = state.meta.monthIndex;
  const bars = [...hosted(catalog, state, c, powers(catalog, regional, state, profile(catalog, c.terms.line), c.terms.route.mode)),...agencyBars(state,c),...issuerBars(catalog,state,c),
    ...titleCompanyBars(state,c)];
  if(c.terms.merchant&&merchantBar(state,c,month))bars.push('Processor unavailable or statement unresolved');
  if(c.terms.ndfi&&month>=c.terms.ndfi.expires)bars.push('NDFI agreement expired');
  if(c.terms.abl&&month>=c.terms.abl.expires)bars.push('ABL agreement expired');
  if(c.terms.warehouse&&month>=c.terms.warehouse.expires)bars.push('Warehouse agreement expired');
  if(c.terms.correspondent&&month>=c.terms.correspondent.expires)bars.push('respondent agreement expired');
  if(c.terms.issuing&&month>=(endsIn(c)??0))bars.push('processor expired');
  if(c.terms.trust&&c.reviews.some(r=>r.kind==='powers'&&r.due<=month))bars.push(...trustBars(catalog,state,c));
  if(c.terms.wealth&&(c.status!=='queued'||action))bars.push(...wealthBars(catalog,state,c));
  bars.push(...bankerBars(catalog,state,c),...insurerBars(catalog,state,c));
  // An add-on works on another line's desk, and stops with it.
  const host=action==='restart'||action==='renew'?hostOf(catalog,state,c):undefined;
  if(host&&stopping(catalog,regional,state,host))bars.push('Requires active '+host.terms.line);
  if(action==='restart'){
    if(c.terms.cards&&month>=(endsIn(c)??0))bars.push('issuer contract expired');
    // Lines that settle for others are stopped again at once by what still stands.
    if(settlesForOthers(c)&&interrupted(state,c.id))bars.push('Settlement interrupted. Review before restarting.');
  }
  return bars;
}

/** Process signed actions once. Activation conveys authority only. No staff,
 * transfer, purchase, sale, draw, customer or revenue is created here. */
export function step(catalog: Catalog, regional: RegionalModel | null, state: GameState, rng: Rng | null) {
  const month = state.meta.monthIndex;
  for (const c of state.businesses.cases) {
    if (c.offer?.month === month) log(state, c, 'sale proposed at ' + c.offer.askingCents + ' cents, no buyer. Book and obligations retained.');
    officerReview(catalog,state,c);
    const longer=extendedNow(c,month);
    if(longer!==null){
      const message=told(c,longer);
      state.businesses.events.push({id:c.id,month,message});
      state.changes.push({month,area:'corporate',mode:'manual',kind:'action',control:'business.'+c.terms.line,to:message,unit:'text'});
    }
    if(c.relicensing){
      const event=reviewLicense(catalog,regional,state,c,rng);
      if(event)log(state,c,event,c.relicensing.at(-1)?.granted===false);
    }
    // An outside withdrawal uses the signed test and last close only. A
    // concurrent bank runoff settles through this same exit exactly once.
    const withdrawal = partnerGone(state,c);
    const taken = c.status!=='runoff'&&seizedAt(state,c.id)!==undefined;
    const action = withdrawal||taken ? 'runoff' : c.pending;
    c.pending = null;
    if (action === 'cancel' || action === 'runoff') {
      if (action === 'cancel') {
        const m = mandate(catalog, state, c);
        if (m && m.effective === null) m.withdrawn = true;
      }
      c.status = action === 'cancel' ? 'cancelled' : 'runoff';
      const agent=state.entityBooks?.syndications?.find(d=>d.id===c.id);
      if(agent){agent.exit=month;delete agent.pending;delete agent.hire;}
      const underwriter=state.entityBooks?.underwriters?.find(d=>d.id===c.id);
      if(underwriter){underwriter.exit=month;delete underwriter.pending;delete underwriter.hire;}
      const insurer=state.entityBooks?.insurers?.find(d=>d.id===c.id);
      if(insurer){insurer.exit=month;delete insurer.hire;/* Cover signed with it stands: people are still covered. */if(!insurer.pending?.cover)delete insurer.pending;}
      const community=state.entityBooks?.communities?.find(d=>d.id===c.id);
      if(community){community.exit=month;delete community.pending;delete community.hire;}
      const closings=state.entityBooks?.titleCompanies?.find(d=>d.id===c.id);
      if(closings){closings.exit=month;delete closings.pending;delete closings.change;}
      const processor=state.entityBooks?.dataServices?.find(d=>d.id===c.id);
      if(processor){processor.exit=month;delete processor.pending;}
      const swap=state.entityBooks?.swaps?.find(d=>d.id===c.id);
      if(swap){swap.exit=month;delete swap.pending;delete swap.hire;}
      const trust=state.entityBooks?.trusts?.find(d=>d.id===c.id);
      if(trust){trust.exit=month;delete trust.pending;delete trust.hire;}
      const lease=state.entityBooks?.leases?.find(d=>d.id===c.id);
      if(lease){lease.exit=month;delete lease.pending;delete lease.hire;}
      const sba=state.entityBooks?.sba?.find(d=>d.id===c.id);
      if(sba){sba.exit=month;delete sba.pending;delete sba.hire;}
      const servicer=state.entityBooks?.servicing?.find(d=>d.id===c.id);
      if(servicer){servicer.exit=month;delete servicer.pending;delete servicer.hire;}
      const office=state.mortgages?.find(d=>d.id===c.id);
      if(office){office.exit=month;delete office.pending;delete office.change;}
      const desk=state.entityBooks?.services?.desks.find(d=>d.id===c.id);
      if(desk){desk.exit=month;desk.hires=[];}
      if (taken)log(state,c,'runoff under its state, to the last claim',true);
      else if (withdrawal && c.terms.route.mode === 'partner')
        log(state,c,c.terms.lease?'Equipment vendor withdrew. Service existing files.':c.terms.agency?'Carrier appointments ended. Runoff with servicing obligations.':'Provider '+c.terms.route.counterparty+' terminated networking at the asset review. Runoff, no new fees.',true);
      else log(state, c, c.status);
      continue;
    }
    if (!action && !['queued','review','building'].includes(c.status)) continue;
    const p = profile(catalog, c.terms.line);
    const bars = lockBars(catalog, regional, state, c, action);
    const m = mandate(catalog, state, c);
    const consent = m && currentConsent(catalog, state, m, proposal(catalog, c), false, openingPaid(state, c)) &&
      c.vote === needsVote(state, c) && c.jurisdiction === state.setup.homeState;
    if (action === 'restart') {
      if (consent && !bars.length) {
        c.status = 'effective';
        m.effective = month;
        const license=c.relicensing?.at(-1);
        if(license?.granted&&license.restarted===null)license.restarted=month;
        log(state, c, 'restarted');
      } else {
        // An intervening charter decision can invalidate a queued restart.
        // Preserve the last effective mandate and the suspended obligations.
        const previous = state.governance.minutes.findLast(x => x.effective !== null &&
          x.proposal.terms === proposal(catalog, c).terms && x.accepted && !x.withdrawn);
        if (!previous) throw Error('Missing prior authority');
        if (m) m.withdrawn = true;
        c.consent = previous.month;
        log(state, c, 'restart blocked', true);
      }
      continue;
    }
    if (c.status === 'queued') {
      if (bars.length || !consent) {
        if (m) m.withdrawn = true;
        c.status = 'cancelled';
        log(state, c, 'filing blocked', true);
        continue;
      }
      c.filed = month;
      c.extended = restrictionsOf(catalog, state, month).action === 'informal' || !!state.organization.parent?.review?.order;
      const { filings, earliest } = schedule(catalog, p, c.terms, month, c.extended);
      c.earliest = earliest;
      c.reviews = filings.map(r => ({ ...r, id: state.applications.nextId++, odds: null, granted: null }));
      c.status = c.reviews.length ? 'review' : 'building';
      log(state, c, filings.length ? 'filed ' + filings.map(r => r.kind).join(', ') : 'launch started');
    }
    for (const r of c.reviews) {
      if (r.granted !== null || r.due !== month) continue;
      const odds = r.odds = bars.length ? 0 : businessOdds(catalog, state, r.kind);
      r.granted = rng ? rng.uniform() < odds : odds > 0 && odds >= catalog.config.applications.odds.likely;
      log(state, c, r.kind + (r.granted ? ' granted' : ' refused'), !r.granted);
    }
    if (c.reviews.some(r => r.granted === false)) {
      c.status = 'refused';
      continue;
    }
    if (c.reviews.some(r => r.granted === null)) continue;
    c.status = 'building';
    if (action === 'renew') log(state, c, 'consent renewed');
    if (c.earliest === null || month < c.earliest) continue;
    if ((c.terms.community&&(!c.terms.community.accepted||!c.terms.community.approved||c.terms.community.expires<=month))||
      (!!c.terms.titleCompany&&!c.terms.titleCompany.accepted)||
      (c.terms.syndication&&(!c.terms.syndication.accepted||!c.terms.syndication.approved||c.terms.syndication.expires<=month))||(c.terms.underwriter&&(!c.terms.underwriter.accepted||!c.terms.underwriter.approved||c.terms.underwriter.expires<=month))||(c.terms.swap&&(!c.terms.swap.accepted||!c.terms.swap.approved||c.terms.swap.expires<=month))||(c.terms.arranger&&(!c.terms.arranger.accepted||!c.terms.arranger.approved||c.terms.arranger.expires<=month))||(c.terms.merchant&&!c.terms.merchant.accepted)||(c.terms.platform&&!c.terms.platform.accepted)||(c.terms.ndfi&&!c.terms.ndfi.accepted)||(c.terms.abl&&!c.terms.abl.accepted)||(c.terms.warehouse&&!c.terms.warehouse.accepted)||(c.terms.correspondent&&!c.terms.correspondent.accepted)||(c.terms.wealth?.dealer&&!c.terms.wealth.dealer.accepted)||(!!c.terms.lease?.vendor&&(!c.terms.lease.vendor.accepted||c.terms.lease.vendor.expires<=month))||(!!c.terms.agency&&!c.terms.agency.accepted)||(!!c.terms.insurer&&!c.terms.insurer.accepted)||(!!c.terms.wealth?.network&&!c.terms.wealth.network.accepted)||(c.terms.issuing&&!c.terms.issuing.accepted)||(c.terms.cards && !c.terms.cards.accepted)) {
      c.status='refused';
      log(state,c,c.terms.community?'Community development agreement declined or expired':
        c.terms.titleCompany?(c.terms.titleCompany.insurer?'Title insurer':'Closing manager')+' declined the agreement':
        c.terms.syndication?'Participation agreement declined or expired':c.terms.underwriter?'Clearing agreement declined or expired':c.terms.insurer?(c.terms.route.mode==='partner'?'Lead insurer':'Named officers')+' declined the agreement':c.terms.swap?'Swap mandate declined or expired':c.terms.merchant?'Merchant processor declined':c.terms.platform?'Processing agreement declined':c.terms.ndfi?'NDFI mandate declined':c.terms.abl?'ABL contract declined':c.terms.warehouse?'Warehouse contract declined':c.terms.correspondent?'Respondent agreement declined':c.terms.wealth?.dealer?'Clearing provider declined':'issuer declined the contract',true);
      continue;
    }
    if (bars.length || !consent) {
      c.status = 'expired';
      log(state, c, bars.join(', ') || 'fresh consent required', true);
      continue;
    }
    m.effective = month;
    if (c.terms.route.mode === 'buy') {
      c.status = 'marketplace';
      log(state, c, 'proposal only. Acquisition closing unavailable');
    } else {
      c.effective = month;
      c.status = 'effective';
      log(state, c, 'authority effective');
    }
  }
}

/** Run again after calendar news and the close. A cure permits a request,
 * never an automatic restart. Parent scopes precede their add-ons. */
export function merchantBar(s:GameState,b:BusinessCase,month:number){
  const desk=s.entityBooks?.services?.desks.find(d=>d.id===b.id);
  return desk?.history.at(-1)?.merchant?.carry.held||month>=processorEnds(b,desk,month);
}
/** Whether the examiners' news or the close suspended a business in the month, by its own log. */
export function suspendedIn(state: GameState, c: BusinessCase, month: number) {
  return c.status === 'suspended' && state.businesses.events.some(e => e.id === c.id && e.month === month && e.message.startsWith(c.terms.line + ' #' + c.id + ' suspended. '));
}
const PROCESSOR = 'Processor suspended. Reconcile or renew and request restart.';
/** What stops a business at work, by what stands now. */
function stopBars(catalog: Catalog, regional: RegionalModel | null, state: GameState, c: BusinessCase, at: number = state.meta.monthIndex) {
  const bars = hosted(catalog, state, c, powers(catalog, regional, state, profile(catalog, c.terms.line)));
  if(c.terms.merchant&&(interrupted(state, c.id, at)||merchantBar(state,c,state.meta.monthIndex)))bars.push(PROCESSOR);
  if(c.terms.ndfi&&c.terms.ndfi.expires<=state.meta.monthIndex)bars.push('NDFI agreement expired');
  if(c.terms.abl&&c.terms.abl.expires<=state.meta.monthIndex)bars.push('ABL agreement expired');
  if(c.terms.warehouse&&c.terms.warehouse.expires<=state.meta.monthIndex)bars.push('Warehouse agreement expired');
  if(settlesForOthers(c)&&interrupted(state, c.id, at))bars.push('Settlement interrupted. Review before restarting.');
  if(c.terms.correspondent&&c.terms.correspondent.expires<=state.meta.monthIndex)bars.push("Correspondent agreement expired");
  bars.push(...titleCompanyBars(state,c));
  bars.push(...agencyBars(state,c),...issuerBars(catalog,state,c),...trustBars(catalog,state,c),...wealthBars(catalog,state,c),...bankerBars(catalog,state,c),...insurerBars(catalog,state,c));
  if(c.terms.issuing&&state.meta.monthIndex>=(endsIn(c)??0))bars.push('processor expired');
  if(c.terms.cards && state.meta.monthIndex>=(endsIn(c)??0))bars.push('issuer contract expired');
  if (c.jurisdiction !== state.setup.homeState) bars.push('Jurisdiction changed');
  return bars;
}
/** What bars a business as it stands: what would stop it at work, or what would block it at its next lock. For the screens. */
export function barsNow(catalog: Catalog, regional: RegionalModel | null, state: GameState, c: BusinessCase) {
  // A processor suspends an open business for one cause alone where nothing is held or interrupted: the end of its agreement this month.
  if (c.status === 'effective' && c.terms.merchant && !interrupted(state, c.id)) {
    const desk = state.entityBooks?.services?.desks.find((d) => d.id === c.id);
    if (!desk?.history.at(-1)?.merchant?.carry.held) return stopBars(catalog, regional, state, c).map((bar) => (bar !== PROCESSOR ? bar : 'processor expired'));
  }
  return c.status === 'effective' || c.status === 'suspended' ? stopBars(catalog, regional, state, c) :
    ['queued', 'review', 'building', 'expired'].includes(c.status) ? lockBars(catalog, regional, state, c, null) : [];
}
export function recheck(catalog: Catalog, regional: RegionalModel | null, state: GameState, at: number = state.meta.monthIndex) {
  if (!state.businesses.cases.length) return;
  for (const c of state.businesses.cases) {
    if (c.status !== 'effective') continue;
    const bars = stopBars(catalog, regional, state, c, at);
    if (bars.length) {
      c.status = 'suspended';
      log(state, c, 'suspended. ' + bars.join(', '), true);
    }
  }
}
