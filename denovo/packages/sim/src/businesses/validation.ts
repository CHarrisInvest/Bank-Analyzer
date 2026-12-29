import { asOf, invalidRenewals } from './agreement';
import {invalidSwaps} from './swaps';
import {bankerBars,invalidUnderwriting} from './capital-markets';
import {invalidInsurers} from './insurer';
import {invalidCommunity,invalidCredits} from './community-validation';
import {invalidTitleCompanies} from './title-company';
import {standingOf} from './insurer-capital';
import {invalidDataServices,offMarket} from './data-services';
import {invalidSyndications} from './syndications';
import {invalidTrusts} from './securitization';
import {dealerStanding} from './dealer';
import {brokerProgram} from '@denovo/config';
import {supervisedPrograms} from '../game/compliance';
import {invalidEquipment} from './lease-validation';
import {invalidLicenses} from './agency-license';
import {discharged} from './companies';
import {matchesCarriers} from './agency';
import {invalidSba} from './sba-validation';
import {mortgageProblem} from './mortgage';
import {managementProblem} from './profit';
import { entityProblem } from './entity-validation';
import { businessBookSchema, type BusinessCase } from '@denovo/config';
import { openPeriod } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { AGREEMENTS, agreedUntil, available, mandate, proposal } from './lifecycle';
import { servicesOpen } from './line-history';
import { schedule } from './powers';

/** Keep the active contract and its review evidence, plus outstanding
 * refusal waits. Never put the full event archive on the worker path. */
export function compactBusinesses(catalog: Catalog, state: GameState) {
  const book = state.businesses;
  if (!book.cases.length) return book;
  return { ...book, events: [], cases: book.cases.filter(c => c.status !== 'cancelled' &&
    (c.status !== 'refused' || c.reviews.some(r => r.granted === false &&
      r.due + catalog.config.applications.reapplyMonths > state.meta.monthIndex))).map(c=>{
        if(!c.relicensing)return c;
        const from=state.entityBooks?.services?.desks.find(d=>d.id===c.id)?.history[0]?.month??state.meta.monthIndex;
        const anchor=c.relicensing.findLastIndex(r=>r.granted&&r.due<from);
        return {...c,relicensing:c.relicensing.filter((r,i,history)=>i===anchor||r.due>=from||i===history.length-1)};
      }) };
}

export function businessProblem(catalog: Catalog, state: GameState, projection = false, tick = false) {
  if(invalidSyndications(catalog,state,projection,tick))return 'Invalid syndication close';
  if(invalidUnderwriting(catalog,state,projection,tick))return 'Invalid underwriting close';
  if(invalidInsurers(catalog,state,projection,tick))return 'Invalid insurer close';
  if(invalidCommunity(catalog,state,projection,tick))return 'Invalid community development close';
  if(invalidCredits(catalog,state,projection,tick))return 'Invalid tax credits';
  if(invalidTitleCompanies(catalog,state,projection,tick))return 'Invalid title company close';
  if(invalidDataServices(catalog,state,projection,tick))return 'Invalid processing close';
  if(invalidSwaps(catalog,state,projection,tick))return 'Invalid customer swap close';
  if(invalidTrusts(catalog,state,projection,tick))return 'Invalid trust assignment, placement or distribution';
  if(invalidEquipment(catalog,state,projection,tick))return 'Invalid lease schedules, settlement or mandate';
  if(state.entityBooks?.leases&&supervisedPrograms(state)>catalog.config.programs.partners.mostPrograms)return "Partner limit exceeded";
  if((state.entityBooks?.sba||state.bank.loans.sba)&&invalidSba(catalog,state,projection,tick))return 'Invalid SBA loan, servicing or settlement';
  if(state.bank.loans.sales.execution!==undefined&&!state.mortgages)return 'Missing mortgage mandate';
  if(state.mortgages!==undefined&&mortgageProblem(catalog,state,projection,tick))return 'Invalid mortgage commitments';
  const issue=managementProblem(catalog,state,projection,tick); if(issue)return issue;
  const b = state.businesses;
  const invalid = 'Invalid business mandate, review or effective date';
  if (tick && !state.entityBooks && b?.next === 1 && b.cases.length === 0) return null;
  if (!businessBookSchema.safeParse(b).success || !Array.isArray(state.governance?.minutes) ||
    !Array.isArray(state.applications?.pending) || !Array.isArray(state.applications.decided) ||
    !Array.isArray(state.organization?.cases)) return invalid;
  const next = openPeriod(state.bank.ledger);
  const ids = new Set(state.applications.pending.map(r => r.id));
  for (const r of state.applications.decided) ids.add(r.id);
  for (const r of state.organization.cases) ids.add(r.id);
  const lines = new Set<string>();
  /** Whether nothing was left, as this one was signed, of any the bank had in its line before. */
  const clear = (c: BusinessCase) => !b.cases.some(x => x.id < c.id && x.terms.line === c.terms.line && !['cancelled','refused'].includes(x.status) && (!discharged(state, x, projection ? next : c.signed) || servicesOpen(catalog, state, x).length > 0));
  let last = 0;
  for (const c of b.cases) {
    const p = catalog.config.authority.profiles.find(p => p.id === c.terms.line);
    if (!p?.modes.includes(c.terms.route.mode) || c.id <= last || c.id >= b.next || (!projection && !tick && c.id !== last+1)
      || c.jurisdiction !== state.setup.homeState || c.signed < 1 || c.consent < c.signed || c.consent > next
      || (c.pending && !available(c, c.pending, next))) return invalid;
    if(c.terms.agency&&c.terms.agency.state!==c.jurisdiction)return invalid;
    if(offMarket(catalog,state,c))return invalid;
    if(c.terms.insurer&&c.terms.insurer.state!==c.jurisdiction)return invalid;
    if(c.relicensing&&invalidLicenses(catalog,state,c,next,ids))return invalid;
    if(invalidRenewals(state,c,next,projection||tick))return invalid;
    if(c.terms.wealth?.dealer&&c.status==='effective'&&(dealerStanding(catalog,state,c.id)?.excess??0)<0)return invalid;
    if(c.status==='effective'&&bankerBars(catalog,state,c).length)return invalid;
    if(c.status==='effective'&&(standingOf(catalog,state.entityBooks,c.id)?.excess??0)<0)return invalid;
    const election=brokerProgram(c.terms.wealth)?.annuity;
    const direct=election?.agencyId;
    if(direct&&!b.cases.some(x=>x.id===direct&&x.id<c.id&&x.terms.agency&&matchesCarriers(x.terms.agency,election)&&x.effective!==null))return invalid;
    if(c.officer!==undefined&&(c.terms.trust?.engagement!=='qualified'||c.filed===null||c.officer<c.filed+catalog.config.staffing.hiring.producerMonths||c.officer>=next))return invalid;
    if(c.terms.trust&&c.reviews.some(r=>r.kind==='powers'&&r.granted&&(c.officer===undefined||c.officer>r.due)))return invalid;
    last = c.id;
    if (c.offer) {
      const desk = state.entityBooks?.communities?.find(d=>d.id===c.id)??
        state.entityBooks?.titleCompanies?.find(d=>d.id===c.id)??
        state.entityBooks?.dataServices?.find(d=>d.id===c.id)??
        state.entityBooks?.services?.desks.find(d => d.id === c.id)??state.entityBooks?.syndications?.find(d=>d.id===c.id)??state.entityBooks?.underwriters?.find(d=>d.id===c.id)??state.entityBooks?.insurers?.find(d=>d.id===c.id)??state.entityBooks?.swaps?.find(d=>d.id===c.id)??state.entityBooks?.trusts?.find(d=>d.id===c.id)??state.entityBooks?.leases?.find(d=>d.id===c.id)??state.entityBooks?.sba?.find(d=>d.id===c.id)??state.mortgages?.find(d=>d.id===c.id)??state.entityBooks?.servicing?.find(d=>d.id===c.id);
      const o = c.offer;
      if (!desk || desk.paid === undefined || o.month <= desk.paid + 1 || o.month > next) return invalid;
      if ((!projection && !tick) || o.month === next) {
        const h = desk.history.find(row => row.month === o.month - 1);
        if (!h || h.stock !== o.stock || h.queue !== o.queue || h.unpaid !== o.unpaid) return invalid;
      }
    }
    if(c.terms.merchant?.upgradeFrom&&c.converts===undefined)return invalid;
    if(c.converts!==undefined){
      const source=b.cases.find(x=>x.id===c.converts);
      const upgrade=c.terms.merchant?.upgradeFrom;
      if(upgrade&&(upgrade!==source?.id||c.terms.route.mode==='buy'||
        source.terms.merchant?.model!==(c.terms.merchant?.model==='iso'?'referral':'iso')))return invalid;
      if(!source||source.id>=c.id||(source.terms.line!==p.id&&!(source.terms.line==='privateBanking'&&p.id==='networking'&&clear(c)))||(!upgrade&&(source.terms.route.mode==='partner'||c.terms.route.mode!=='partner'||(source.terms.merchant&&c.terms.merchant?.model!=='referral')))||
        ![...(state.entityBooks?.communities??[]),
          ...(state.entityBooks?.titleCompanies??[]),
          ...(state.entityBooks?.services?.desks.filter(d=>d.bank||source.terms.merchant||source.terms.agency)??[]),...(state.entityBooks?.syndications??[]),...(state.entityBooks?.underwriters??[]),...(state.entityBooks?.insurers??[]),...(state.entityBooks?.swaps??[]),...(state.entityBooks?.trusts??[]),...(state.entityBooks?.leases??[]),...(state.entityBooks?.sba??[]),...(state.mortgages??[]),...(state.entityBooks?.servicing??[])].some(d=>d.id===source.id&&(d.exit===c.signed||source.pending==='runoff'&&c.signed===next))||
        b.cases.some(other=>other.id<c.id&&other.converts===source.id))return invalid;
      if(source.terms.trust&&JSON.stringify(c.terms.trust)!==JSON.stringify(asOf(source.terms.trust,source,c.signed)))return invalid;
      // The partner's application carries the desk's agreement as it stood: a renewal given in the month of the conversion is seen only until that month is played.
      const kind=AGREEMENTS.find(k=>source.terms[k]),from=kind&&source.terms[kind],held=kind&&c.terms[kind],until=agreedUntil(state,source);
      if(from&&(!held||JSON.stringify({...held,expires:0})!==JSON.stringify({...from,expires:0})||
        held.expires<until||c.signed===next&&held.expires!==until))return invalid;
    // A business of a line comes after another only once nothing was left of that one, nor of a service of it (`heldBy`).
    }else if (lines.has(p.id)&&!clear(c)) return invalid;
    if (!['cancelled','refused'].includes(c.status)) lines.add(p.id);
    if (c.filed === null) {
      if (c.status !== 'queued' && c.status !== 'cancelled') return invalid;
      if (c.earliest !== null || c.reviews.length || (c.status === 'queued' && c.signed !== next)) return invalid;
    } else {
      if (c.filed !== c.signed || c.filed >= next || c.status === 'queued') return invalid;
      const expected = schedule(catalog, p, c.terms, c.filed, c.extended);
      if (c.earliest !== expected.earliest || c.reviews.length !== expected.filings.length) return invalid;
      for (const [i,r] of c.reviews.entries()) {
        const f = expected.filings[i];
        if (ids.has(r.id) || r.id >= state.applications.nextId || f?.kind !== r.kind || f.due !== r.due || f.cost !== r.cost ||
          (r.granted === null) !== (r.odds === null) || (r.granted && !r.odds) || (r.granted !== null && r.due >= next)) return invalid;
        ids.add(r.id);
      }
      const failed = c.reviews.some(r => r.granted === false) ||
        (((!!c.terms.community&&(!c.terms.community.accepted||!c.terms.community.approved||c.effective===null&&c.terms.community.expires<=Math.max(c.consent,expected.earliest)&&c.consent<next))||
          (!!c.terms.titleCompany&&!c.terms.titleCompany.accepted)||
          (!!c.terms.syndication&&(!c.terms.syndication.accepted||!c.terms.syndication.approved||c.effective===null&&c.terms.syndication.expires<=Math.max(c.consent,expected.earliest)&&c.consent<next))||(!!c.terms.underwriter&&(!c.terms.underwriter.accepted||!c.terms.underwriter.approved||c.effective===null&&c.terms.underwriter.expires<=Math.max(c.consent,expected.earliest)&&c.consent<next))||(!!c.terms.swap&&(!c.terms.swap.accepted||!c.terms.swap.approved||c.effective===null&&c.terms.swap.expires<=Math.max(c.consent,expected.earliest)&&c.consent<next))||(!!c.terms.arranger&&(!c.terms.arranger.accepted||!c.terms.arranger.approved||c.effective===null&&c.terms.arranger.expires<=Math.max(c.consent,expected.earliest)&&c.consent<next))||(!!c.terms.merchant&&!c.terms.merchant.accepted)||(!!c.terms.platform&&!c.terms.platform.accepted)||(!!c.terms.ndfi&&!c.terms.ndfi.accepted)||(!!c.terms.abl&&!c.terms.abl.accepted)||(!!c.terms.warehouse&&!c.terms.warehouse.accepted)||(!!c.terms.correspondent&&!c.terms.correspondent.accepted)||(!!c.terms.lease?.vendor&&(!c.terms.lease.vendor.accepted||c.effective===null&&c.terms.lease.vendor.expires<=Math.max(c.consent,expected.earliest)&&c.consent<next))||(!!c.terms.agency&&!c.terms.agency.accepted)||(!!c.terms.insurer&&!c.terms.insurer.accepted)||(!!c.terms.wealth?.dealer&&!c.terms.wealth.dealer.accepted)||(!!c.terms.wealth?.network&&!c.terms.wealth.network.accepted)||(!!c.terms.issuing&&!c.terms.issuing.accepted)||(!!c.terms.cards && !c.terms.cards.accepted)) && expected.earliest<next && c.status!=='cancelled');
      if (failed !== (c.status === 'refused')) return invalid;
      if (!failed && c.status !== 'cancelled') {
        if (c.reviews.some(r => r.granted === null && r.due < next) ||
          c.reviews.some(r => r.granted === null) !== (c.status === 'review')) return invalid;
        if (['marketplace','expired','effective','suspended','runoff'].includes(c.status) && c.earliest >= next) return invalid;
        if (c.status === 'building' && c.earliest < next) return invalid;
      }
    }
    const live = ['effective','suspended','runoff'].includes(c.status);
    if(c.terms.syndication&&c.effective!==null&&c.terms.syndication.expires<=c.effective)return invalid;
    if(c.terms.underwriter&&c.effective!==null&&c.terms.underwriter.expires<=c.effective)return invalid;
    if(c.terms.insurer&&c.effective!==null&&c.terms.insurer.expires<=c.effective)return invalid;
    if(c.terms.community&&c.effective!==null&&c.terms.community.expires<=c.effective)return invalid;
    if(c.terms.swap&&c.effective!==null&&c.terms.swap.expires<=c.effective)return invalid;
    if(c.terms.arranger&&c.effective!==null&&c.terms.arranger.expires<=c.effective)return invalid;
    if(c.terms.lease?.vendor&&c.effective!==null&&c.terms.lease.vendor.expires<=c.effective)return invalid;
    if (live !== (c.effective !== null) || (live && c.terms.route.mode === 'buy') ||
      (c.status === 'marketplace' && c.terms.route.mode !== 'buy') ||
      (c.effective !== null && (c.earliest === null || c.effective < c.earliest || c.effective >= next))) return invalid;
    if (c.status !== 'cancelled') {
      // A renewal can extend time, never change the scope that was reviewed.
      const signed = proposal(catalog, c);
      if (!state.governance.minutes.some(m => m.month === c.signed && m.accepted && m.authorized &&
        !m.withdrawn && m.proposal.kind === signed.kind && m.proposal.terms === signed.terms &&
        m.proposal.cost === signed.cost)) return invalid;
      if (live && !state.governance.minutes.some(m => m.effective === c.effective &&
        m.proposal.terms === signed.terms && m.accepted && !m.withdrawn)) return invalid;
      const m = mandate(catalog, state, c);
      if (!m || !m.authorized || m.decision !== 'approved' || (c.vote && !m.vote?.passed)) return invalid;
      if (c.pending === 'restart' || c.pending === 'renew') {
        if (m.effective !== null || c.consent !== next) return invalid;
      } else if (live || c.status === 'marketplace') {
        if (m.effective === null || m.effective < (c.effective ?? c.earliest ?? next) || m.effective >= next) return invalid;
      } else if (m.effective !== null) return invalid;
    }
  }
  if (!projection && !tick && b.next !== last+1) return invalid;
  if (b.events.some(e => e.month >= next || !b.cases.some(c => c.id === e.id))) return invalid;
  return entityProblem(catalog,state,projection,tick);
}
