import { asOf } from './agreement';
import { struckOf } from '../shocks/effects';
import { interrupted } from '../shocks/interrupted';
import {lockMerchant,closeMerchant,riskInput,heldByBank} from './merchant';
import {lockProgram,placeProgram} from './baas';
import type {Rng} from '../core/rng';
import {lockNdfi,competeNdfi} from './ndfi';
import {lockAbl,competeAbl} from './abl';
import {lockWarehouse,competeWarehouse} from './warehouse';
import {lockBanks,competeBanks,product} from './correspondent';
import {dealerFlows,transferPositions} from './dealer';
import {brokerProgram} from '@denovo/config';
import {activeInsurance,annuityRoute,creditFiles,insuranceClose,lockAgency,survival,ticketDensity} from './agency';
import {brokerInputs,placeSweep} from './brokerage-books';
import {wealthEvidence} from './wealth-validation';
import {lockWealth,closeWealth,householdsPerUnit} from './wealth';
import {lockTrust,closeTrust} from './trust';
import {lockIssue,openIssue,underwriting} from './issuing';
import {cardContest,closeCards,newFunnel} from './cards';
import { cardDesk, replacedByOwn } from './card-desks';
import {lockTreasury,lockHandoff} from './treasury';
import {asKnown,companyFor} from './insurer-policies';
import { MONTHS_PER_YEAR } from '../core/time';
import { CUSTOMER_KINDS, type ServicePool } from '@denovo/config';
import { credit, debit, openPeriod, post } from '../accounting/ledger';
import { cents, roundHalfAway } from '../core/money';
import type { EngineParts, MonthWork } from '../game/month/parts';
import { attractionEffect, crossSellEffect } from '../game/satisfaction';
import { technologyEffects } from '../game/technology';
import type { GameState } from '../game/state';
import { GROWTH_AT } from '../regional/state';
import { countyCustomers } from '../game/customers';
import { distribute, clearPool, countyPools, nationalAdvisers, noWins, recordWins, replacements } from './demand';
import { deskCash, plan, serviceCosts, type ServiceClose, type Services } from './service';
import type { Catalog } from '../bank/catalog';

function customers(count: ArrayLike<number>, pool: ServicePool) {
  let base = 0;
  for (const [k, kind] of CUSTOMER_KINDS.entries()) {
    if (
      pool==='insurance'?!['households','wealth','smallBusinesses','commercial'].includes(kind):pool === 'cards' ? kind!=='households' : pool === 'treasury'
        ? kind !== 'commercial'
        : pool === 'merchant'
          ? kind !== 'commercial' && kind !== 'smallBusinesses'
          : kind !== 'households' && kind !== 'wealth'
    )
      continue;
    base += Number(count[k]);
  }
  return base;
}

export function refresh(parts: EngineParts, s: GameState, services: Services) {
  const { markets, industry, config } = parts;
  if (!markets || !industry || !s.industry) return;
  for (const county of s.franchise?.counties ?? []) {
    const fresh = countyPools(config.service, markets, industry, s.industry, county, services.desks.some(d=>d.pool==='cards')?
      {...config.cards,households:parts.media?.households[county]??0}:undefined);
    for (const p of fresh) {
      const prior = services.markets.find((m) => m.county === county && m.pool === p.pool);
      if (prior) {
        prior.reach = p.reach;
        if (p.pool !== 'wealth') {
          if (!p.providers.length) {
            prior.unserved += prior.ai;
            prior.ai = 0;
          }
          prior.providers = distribute(prior.providers, p.providers, prior.ai, 0);
        }
      } else services.markets.push(asKnown(parts.catalog,s,p));
    }
  }
}

// Run once on the prior close. The recurring rule cannot submit any
// capital order, application, restart, acquisition or licensing instruction.
export function lock(parts: EngineParts, s: GameState, book: Services, month: number) {
  const {
    catalog: c,
    config: { service: cfg },
  } = parts;
  let reserved = 0, reservedRisk=0;
  // Prior signed obligations at later desks must rank ahead of new bids
  // even when the warehouse desk comes first in the signing order.
  const hasSecuredDesk=book.desks.some(d=>(d.pool==='ndfi'||d.pool==='abl')&&d.completed===undefined);
  const competing=book.desks.some(d=>(d.pool==='programs'||d.pool==='ndfi'||d.pool==='abl'||d.pool==='warehouse')&&d.completed===undefined);
  const priorClaims=(d:typeof book.desks[number])=>{
    const h=d.history.at(-1),x=h?.interbank;
    return (h?.ndfi?.unused??0)+(h?.abl?.unused??0)+(h?.warehouse?.unused??0)+(x?.unused??0)+(x?.payable??0)+(x?.accrued??0);
  };
  let later=competing?book.desks.reduce((n,d)=>n+priorClaims(d),0):0;
  let platformReserved = false;
  // Protect continuing service at every signed bank desk before testing
  // optional transfers. Restore the original order for bids and postings.
  const order = book.desks.map((d, index) => ({ d, index }));
  order.sort((l, r) => Number(!!l.d.transfer) - Number(!!r.d.transfer));
  const locked = order.map(({ d, index }) => {
    const b = s.businesses.cases.find((b) => b.id === d.id);
    if (!b) throw Error('No mandate for service team');
    const last = d.history.at(-1);
    const shared = d.bank && platformReserved ? 0 : cfg.sharedCents;
    const t = d.fiduciary?c.config.trust.team:cfg.pools[d.pool];
    const netCash = deskCash(c, s, d);
    const available = netCash - (d.bank ? reserved : 0) - shared;
    const a = plan(c, parts.markets, s, d, b, month, available);
    if(competing)later-=priorClaims(d);
    const platform=b.terms.platform&&d.completed===undefined?lockProgram(c,s,d,a,available-later):null;
    if(platform)reserved+=platform.reserve;
    const ndfi=b.terms.ndfi?lockNdfi(parts,s,d,b,a,netCash,reserved+shared+later,reservedRisk+later):null;
    if(ndfi&&b.terms.ndfi){
      const room=(last?.ndfi?.unused??0)+a.room*b.terms.ndfi.limit;
      reserved+=room+Math.round((a.opening+a.room)*c.config.ndfi.audit*a.prices);
      reservedRisk+=room;
    }
    const abl=b.terms.abl?lockAbl(parts,s,d,b,a,netCash,reserved+shared+later,reservedRisk+later):null;
    if(abl&&b.terms.abl){
      const room=(last?.abl?.unused??0)+a.room*b.terms.abl.limit;
      reserved+=room+Math.round((a.opening+a.room)*c.config.abl.audit*a.prices);
      reservedRisk+=room;
    }
    const warehouse=b.terms.warehouse?lockWarehouse(parts,s,d,b,a,netCash,reserved+shared+later,reservedRisk+later):null;
    if(warehouse&&b.terms.warehouse){
      const room=(last?.warehouse?.unused??0)+a.room*b.terms.warehouse.limit;
      reserved+=room;
      reservedRisk+=room;
    }
    const banks=b.terms.correspondent?lockBanks(c,s,d,b,a,available-later,hasSecuredDesk?reservedRisk+later:0):null;
    const release=d.release,incident=interrupted(s, d.id);
    const files=b.terms.agency?creditFiles(s,b.terms.agency):[];
    if(d.pool==='insurance'){
      const cost=lockAgency(c.config,s,d,a,b,available);
      const transfer=lockHandoff(s,d,a,available,cost);
      if(d.bank)reserved+=cost+transfer;
    }
    const trust=d.fiduciary?lockTrust(c,s,d,a,available):null;
    const wealth=b.terms.wealth?lockWealth(c,s,d,a,asOf(b.terms.wealth,b),available):null;
    if(wealth&&d.bank)reserved+=wealth.reserve;
    if(trust)reserved+=trust.reserve;
    const disrupted=d.pool==='cards' && interrupted(s, d.id);
    const policy=d.issuing&&lockIssue(c,d.issuing,a.policy.mode,a.price,last);
    if(policy){
      const q=c.config.issuing;
      a.room=Math.min(a.room,Math.max(0,available-a.fixed-a.payroll-a.severance)/(q.issue+q.conversion+c.config.cards.review)/a.prices);
      if(JSON.stringify(policy)!==JSON.stringify(last?.issuing?.policy)){
        const message='Issue up to tier '+policy.tier+', prime + '+(100*policy.spread).toFixed(2)+'%, '+policy.review+' lines, '+policy.reward.kind+' rewards';
        s.changes.push({month,area:'loanPricing',mode:a.policy.mode,kind:'action',control:'business.ownCards.terms',to:message,unit:'text'});
        s.businesses.events.push({month,id:d.id,message});
      }
    }
    if(replacedByOwn(book.desks,b))a.room=0;
    if(d.pool==='cards'){
      if(disrupted){
        a.limit*=c.config.cards.incidentCapacity;
        a.room=0;
        a.operational=false;
        a.portable=0;
        a.transferred=!!last?.transferred;
      }
      reserved+=lockHandoff(s,d,a,available,0);
    }
    if(d.pool==='merchant'){
      const cost=lockMerchant(c,d,a,b,s,available-later);
      if(d.bank)reserved+=cost;
    }
    if (d.pool === 'treasury') reserved += lockTreasury(c, s, d, a, available);
    if(banks&&b.terms.correspondent){
      const unit=b.terms.correspondent.limit+b.terms.correspondent.placement;
      if(competing&&!hasSecuredDesk)banks.room=Math.max(0,banks.room-Math.ceil((reservedRisk+later)/c.config.correspondent.weight));
      reservedRisk+=Math.min(banks.room,Math.floor(a.room)*unit)+(last?.interbank?.unused??0);
      reserved+=(last?.interbank?.payable??0)+(last?.interbank?.accrued??0)+(last?.interbank?.unused??0)+Math.floor(a.room)*(b.terms.correspondent.limit+b.terms.correspondent.placement);
    }
    if (d.bank) {
      reserved += a.payroll + a.severance + a.termination;
      if (a.fixed) {
        platformReserved = true;
        reserved += shared + a.fixed;
        if (!a.handoff)
          reserved += roundHalfAway(t.step * a.prices) +
            roundHalfAway((a.opening + a.room + a.backlog) * t.each * a.prices);
      }
    }
    if (
      !last ||
      !!a.room !== !!last.room ||
      JSON.stringify(a.policy) !== JSON.stringify(last.policy) ||
      a.goal !== last.goal ||
      a.price !== last.price ||
      a.growth !== last.growth ||
      a.funding !== last.funding
    ) {
      const reason = a.backlog ? 'pipelineFull' : !a.funding ? 'cashBelowMinimum' : 'pipelineCleared';
      const cause = a.backlog
        ? 'service backlog'
        : !a.funding
          ? 'cash short'
          : !a.authority
            ? 'intake stopped'
            : !a.operational
              ? 'controls pending'
              : !a.staffing
                ? 'hiring'
                : 'staff and utilization limits';
      const message =
        b.terms.line + ' ' + cause + ' → ' + a.goal + ' producers, ' + a.price + ', intake room ' + a.room.toFixed(2);
      s.changes.push({
        month,
        area: 'staffing',
        mode: d.policy.mode,
        kind: 'action',
        control: 'business.' + b.terms.line + '.service',
        reason: { code: reason, value: a.opening + a.backlog, limit: a.limit },
        to: message,
        unit: 'text',
      });
      s.businesses.events.push({ month, id: b.id, message });
    }
    return { d, b, a, platform, ndfi,abl,warehouse,banks,last, files,release,incident, index, disrupted,trust,wealth,policy };
  });
  return locked.sort((l, r) => l.index - r.index);
}

export function compete(
  parts: EngineParts,
  work: MonthWork,
  s: GameState,
  book: Services,
  locked: ReturnType<typeof lock>,
  risk:Rng|null=null,
  warehouseRisk:Rng|null=null,
  ablRisk:Rng|null=null,
  ndfiRisk:Rng|null=null,
  merchantRisk:Rng|null=null,
) {
  const { config, catalog: c, industry } = parts,
    cfg = config.service;
  // The bank's own cards, where they are its last card business: a program of another company's that came after them is not theirs to replace.
  const newest=cardDesk(book.desks),own=locked.find(l=>l.d===newest&&l.policy);
  const funnel = newFunnel(!!own);
  const credit=own?.policy&&underwriting(c,own.policy);
  let converted=0;
  const transfer=own?.b.terms.issuing?.conversion;
  const agent=locked.find(l=>l.d.id===transfer?.agent);
  const invite=agent&&agent.b.status==='effective'&&!agent.b.pending&&own&&!own.last?.issuing?.invited&&own.a.room&&credit
    ? config.issuing.consent*credit.approval*config.cards.completion:0;
  refresh(parts, s, book);
  const advisers = industry && s.industry ? nationalAdvisers(industry, s.industry) : null;
  const digital = technologyEffects(c, s.technology).crossSell;
  const guest = s.franchise;
  const localCounts = countyCustomers(c, parts.markets, s, Array.from(s.customers.count));
  const offices = (county: number) => {
    const k = guest?.counties.indexOf(county) ?? -1;
    return (guest?.branches[k] ?? 0) + (guest?.limited[k] ?? 0) * config.marketDynamics.entrant.limitedOfficeWeight;
  };
  const network = guest?.counties.reduce((n, k) => n + offices(k), 0) ?? 0;
  const adverse=work.cycle.demandMultiple<1;
  const merchantInputs=new Map(locked.flatMap(({b,d,a,incident})=>{
    if(d.pool!=='merchant')return [];
    const x=riskInput(config,d,b,incident,adverse,merchantRisk);
    if(x.provider){a.room=0;a.operational=false;a.portable=0;a.transferred=!!d.history.at(-1)?.transferred;delete a.handoff;}
    return [[d.id,x] as const];
  }));
  const media=new Map<number,number>();
  const taken = work.taken = noWins();
  for (const p of book.markets) {
    const local = offices(p.county),
      share = network ? local / network : 0;
    const relevant = locked.filter((l) => l.d.pool === p.pool);
    const base = customers(s.customers.count, p.pool);
    const here = customers(localCounts?.find((k) => k.county === p.county)?.customers ?? [], p.pool);
    // New-to-bank cardholders are now customers too. Exclude the entire
    // county opening card stock, including inactive cards and this month's exits.
    // Only linked introductions consume a bank household. A provider's
    // standalone accounts are already excluded from the bank customer base.
    const committed = p.pool === 'wealth' ? relevant.reduce((n, {b, last}) => {
      const relationships = b.terms.wealth?.network||b.terms.wealth?.dealer ? last?.wealth?.linked : last?.wealth?.accounts;
      return n + (last?.trust?.accounts ?? relationships ?? last?.attached ?? 0);
    }, 0) : 0;
    const eligible = p.pool==='wealth'?Math.max(0,here-committed*share):p.pool==='cards'?Math.max(0,here-p.awards.reduce((n,w)=>n+w.stock,0)):base
      ? here * Math.max(0, 1 - relevant.reduce((n, l) => n + (l.last?.attached ?? 0), 0) / base)
      : 0;
    // Exclude linked customers in proportion to each local opening book.
    // External merchants do not own an operating account by default.
    const localAvailable=p.pool==='merchant'?Math.max(0,here-relevant.reduce((n,l)=>{
      const stock=p.awards.find(w=>w.id===l.d.id)?.stock??0;
      return n+(l.last?.stock?stock*l.last.attached/l.last.stock:0);
    },0)):eligible;
    // In a forecast the card market of a program paid for this month is there from the start, and its desk a month later: it waits, as in the game it is not there yet.
    if (p.pool === 'cards' && !relevant.length) continue;
    const active = relevant.filter((l) => l.a.room > 0).length;
    const bankScore = Number(s.satisfaction.score[p.pool === 'insurance' || p.pool==='cards' ? 0 : 1]);

    const synergy = locked.some((l) => l.d.pool!=='programs'&&l.d.pool!=='ndfi'&&l.d.pool!=='abl'&&l.d.pool!=='warehouse' && l.d.pool !== p.pool && l.a.opening > 0) ? 1 + cfg.synergy : 1;
    const bids = relevant.map(({ d, b, a, last,files }) => {
      const stock = p.awards.find((r) => r.id === d.id)?.stock ?? 0;
      const t=b.terms.agency;
      const previous=last?.agency;
      // The month's report may have taken its standing away since the month was locked: that is settled before its policies are asked who stays.
      if (b.status !== 'effective' || b.pending) {
        a.authority = false;
        a.room = 0;
      }
      const insured=t?survival(config,t,a,previous,files,p.county):null;
      const geography=parts.markets?.assets;
      const home=geography?.states?.states[geography.geo.counties[p.county]?.state??-1]?.abbr;
      const allowed=!t||((p.county===s.setup.homeCounty?(!home||home===t.state):home===t.state)&&
        (!t.loans||!!insured?.available.length));
      const score=t?previous?.score??config.satisfaction.start:b.terms.wealth?last?.wealth?.score??config.satisfaction.start:bankScore;
      const pull=attractionEffect(config.satisfaction,score);
      const service = b.terms.wealth?1:last?.trust&&!last.operational?0:last?.workload ? last.done / last.workload : 1;
      const appeal=b.terms.issuing&&own?.policy?
        config.issuing.lift*(Number(!!b.terms.issuing.coBrand)+Number(own.policy.reward.kind!=='none')-own.policy.annual/config.issuing.income[0]-(own.policy.spread/config.issuing.premiumPrice-1)*config.issuing.step):0;
      const value=last?.treasury?.value??0;
      const weight =
        allowed && a.authority && a.operational && local && !(own&&b.terms.cards)
          ? (local * (1+appeal) * (p.pool==='cards'?work.cycle.demandMultiple:1) * pull * (1+config.treasury.appeal*value) * service * digital * (1 + Math.max(0, s.marketing.national))) / cfg.pricing[a.price]
          : 0;
      const churn = insured?insured.churn:a.handoff?1:
        b.status === 'runoff'
          ? stock < 1
            ? 1
            : Math.max(cfg.runoff, p.rate)
          : (last?.trust?.attrition??last?.wealth?.attrition??0)+(p.rate * (1 + cfg.servicePenalty * (1 - service))) / (pull*(1+config.treasury.appeal*value));
      const localCustomers=localCounts?.find(k=>k.county===p.county)?.customers??[];
      const potential=t?t.mix.reduce((n,x)=>{
        const business=['commercial','benefits','credit','debt'].includes(x.product);
        const count=customers(localCustomers,business?'merchant':'wealth');
        const linked=relevant.reduce((v,l)=>{
          const last=l.last?.agency;
          return v+(last?.accounts?last.linked*(business?last.business:last.households)/last.accounts:0);
        },0);
        return n+x.share*Math.max(0,count-linked*share);
      },0):p.pool==='merchant'&&b.terms.merchant?Math.min(localAvailable,eligible):eligible;
      const cross =
        active && a.room && weight
          ? (Math.min(
              1,
              (p.pool==='cards'?config.cards.crossSell:cfg.crossSell) *
                crossSellEffect(config.satisfaction, score) *
                work.marketing.crossSell *
                digital *
                synergy *
                work.cycle.demandMultiple,
            ) *
              potential) /
            active
          : 0;
      const density = t?ticketDensity(config,t,cfg.pricing[a.price]):b.terms.wealth ? householdsPerUnit(b.terms.wealth.large, config.wealth.largeTicket) : 1;
      const campaign = t?work.marketing.agency?.find(x=>x.id===d.id):b.terms.wealth ? work.marketing.wealth?.find(x => x.id === d.id)
        : work.marketing.trust?.id === d.id ? work.marketing.trust : undefined;
      const mediaUnits = weight ? (campaign?.leads.get(p.county) ?? 0) / density : 0;
      return {
        id: d.id,
        stock,
        churn:p.pool==='merchant'&&last?.merchant?.defaulted?
          Math.max(churn,last.merchant.defaulted/last.merchant.capture):churn,
        weight,
        room: !allowed||d.delivery?.order.accepted?0:Math.min(a.room*share,t?.loans?(insured?.available.length??0)/density:Infinity),
        cross: cross / density,
        referrals: weight * cfg.referral / density + mediaUnits,
        portable: allowed?a.portable * share / density:0,
        mediaUnits,
      };
    });
    if (s.industry)
      p.aiWeight = p.pool === 'wealth' ? (advisers?.book ? (p.reach * advisers.weight) / advisers.book : 0) : p.reach;
    const growth = s.regional
      ? Number(s.regional.growth[GROWTH_AT.income * (parts.markets?.counties ?? 0) + p.county] ?? 0)
      : 0;
    if (p.pool === 'wealth' && advisers && !advisers.book) {
      p.unserved += p.ai;
      p.ai = 0;
    }
    const market={...p,outsideWeight:cfg.outsideWeight};
    const change=Math.max(-1,growth/MONTHS_PER_YEAR);
    const prior=bids.find(b=>b.id===transfer?.agent),issuer=bids.find(b=>b.id===own?.d.id);
    const move=prior&&issuer?Math.min(issuer.room,prior.stock*invite*Math.min(1,1+change)*(1-Math.min(1,prior.churn))):0;
    if(issuer)issuer.room-=move;
    Object.assign(p,p.pool==='cards'
      ?cardContest(c,market,bids,change,work.marketing.cardLeads?.get(p.county)??[],funnel,credit?.approval)
      :clearPool(market,bids,change));
    recordWins(taken, cfg, p, change);
    if(p.pool==='merchant')for(const w of p.awards){
      const bid=relevant.find(l=>l.d.id===w.id);
      if(!bid?.b.terms.merchant)continue;
      // Declined files return to the unserved pool, never to a second funnel.
      const q=config.merchant;
      const acceptance=q.acceptance/(adverse?q.stress:1)/(bid.a.policy.posture==='generous'?q.stress:1);
      const declined=w.won*(1-acceptance);
      w.won*=acceptance;w.stock=w.opening-w.lost+w.won;
      w.refused=w.asked-w.won;p.unserved+=declined;
      w.competitive*=acceptance;w.referrals*=acceptance;w.cross*=acceptance;w.portable*=acceptance;
    }
    for(const campaign of [work.marketing.trust,...(work.marketing.wealth??[])])if(campaign&&p.pool==='wealth'){
      const bid=bids.find(x=>x.id===campaign.id);
      if(bid?.referrals){
        const won=p.awards.find(w=>w.id===campaign.id)?.referrals??0;
        media.set(bid.id,(media.get(bid.id)??0)+won*bid.mediaUnits/bid.referrals);
      }
    }
    if(move){
      const old=p.awards.find(a=>a.id===prior?.id),next=p.awards.find(a=>a.id===issuer?.id);
      if(!old||!next)throw Error('Missing conversion legs');
      old.stock-=move;old.lost+=move;
      next.stock+=move;next.won+=move;next.asked+=move;next.cross+=move;
      converted+=move;
    }
    if(p.pool==='insurance')for(const bid of bids){
      const won=p.awards.find(w=>w.id===bid.id)?.referrals??0;
      if(bid.referrals)media.set(bid.id,(media.get(bid.id)??0)+won*bid.mediaUnits/bid.referrals);
    }
    if (p.pool !== 'wealth') p.providers = distribute(p.providers, p.providers, p.ai - p.aiWon, p.aiWon);
  }
  if (advisers) {
    const result = replacements(advisers, book.markets, cfg.pools.wealth.unit, book.advisers ?? []);
    book.advisers = result.providers;
    if (locked.some((l) => l.d.pool === 'wealth')) work.fiduciary = result.map;
  }
  const delivery=transferPositions(s,book,locked);
  let bankPlatform = false;
  for (const { d, b, a,ndfi,abl,warehouse,banks, last, disrupted,trust,wealth,policy } of locked) {
    const awards = book.markets.flatMap((p) => p.awards.filter((w) => w.id === d.id));
    const sum = (k: keyof (typeof awards)[number]) => awards.reduce((n, w) => n + w[k], 0);
    const interbank=banks?competeBanks(c,s,work,d,b,a,banks,risk):undefined;
    const funds=ndfi?competeNdfi(c,s,b,a,last?.ndfi?.book,ndfi,ndfiRisk):undefined;
    const creditLine=abl?competeAbl(c,s,b,a,last?.abl?.book,abl,work.loanPlan,ablRisk):undefined;
    const pool=warehouse?competeWarehouse(c,s,b,a,last?.warehouse?.book,warehouse,warehouseRisk):undefined;
    const program=work.programs?.get(d.id);
    const stock = program?.stock??funds?.stock??creditLine?.stock??pool?.stock??interbank?.stock??sum('stock'),
      lost = program?.lost??funds?.lost??creditLine?.lost??pool?.lost??interbank?.lost??sum('lost'),
      cross = sum('cross');
    const attached = Math.min(
      stock,
      customers(s.customers.count, d.pool),
      (last?.attached ?? 0) * (a.opening ? Math.max(0, 1 - lost / a.opening) : 0) + cross,
    );
    const share = b.terms.route.mode === 'partner' ? b.terms.route.bankShare : 1;
    const costs = serviceCosts(
      cfg, d.fiduciary?config.trust.team:cfg.pools[d.pool], stock, a.backlog, a.limit, share, a.price, a.prices, d.pool!=='programs'&&d.pool!=='ndfi'&&d.pool!=='abl'&&d.pool!=='warehouse'&&d.pool!=='insurance'&&d.pool!=='wealth' && d.pool !== 'treasury' && d.pool!=='cards',
    );
    const shared = a.fixed && (!d.bank || !bankPlatform) ? cfg.sharedCents : 0;
    if (d.bank && shared) bankPlatform = true;
    const h: ServiceClose = {
      ...a,
      ...costs,
      stock,
      lost,
      cross,
      attached,
      asked: sum('asked'),
      won: sum('won'),
      refused: sum('refused'),
      referrals: sum('referrals'),
      moved: sum('portable'),
      shared,
      unpaid: 0,
    };
    const merchant=merchantInputs.get(d.id);
    if(merchant){
      closeMerchant(c,s,d,b,h,merchant);
      if(b.terms.merchant&&a.portable)h.transferred=!!last?.transferred||h.moved>0;
    }
    if(program){
      placeProgram(c,s,work,b,program);
      h.program=program;
      h.gross=h.revenue=program.gross;h.won=program.won;h.lost=program.lost;
      h.asked=program.asked;h.refused=h.asked-h.won;h.moved=program.moved;
      h.transferred=!!last?.transferred||h.moved>0;
    }
    if(funds){
      h.ndfi=funds;
      h.transferred=!!last?.transferred||funds.moved>0;
      h.won=funds.won;h.moved=funds.moved;h.asked=funds.asked;h.refused=h.asked-h.won;
    }
    if(creditLine){
      h.abl=creditLine;
      // Portability describes actual wins inside the same finite funnel.
      h.transferred=!!last?.transferred||creditLine.moved>0;
      h.won=creditLine.won;h.moved=creditLine.moved;h.asked=creditLine.asked;h.refused=h.asked-h.won;
    }
    if(pool){
      h.warehouse=pool;
      h.won=pool.won;h.moved=pool.moved;h.asked=pool.asked;h.refused=h.asked-h.won;
    }
    if(interbank){
      const t=cfg.pools.correspondent;
      h.interbank=interbank;
      h.won=interbank.won;h.asked=interbank.asked;h.refused=h.asked-h.won;
      h.moved=interbank.moved;h.referrals=interbank.referrals;
      h.gross=roundHalfAway(interbank.transactions*t.fee*cfg.pricing[h.price]/config.correspondent.transactions);
      h.revenue=roundHalfAway(h.gross*share);
      h.payout=roundHalfAway(h.revenue*t.payout);
    }
    if(trust){
      const campaign=work.marketing.trust;
      closeTrust(c,s,h,b,last?.trust,{...trust.terms,mediaWins:media.get(d.id)??0,media:campaign?.id===d.id?campaign.media+campaign.disclosure:0},share);
    }
    if(wealth&&b.terms.wealth){
      const campaign=work.marketing.wealth?.find(x=>x.id===d.id);
      const move=delivery?.movement;
      if(move&&(d.id===move.target||d.id===move.order.source))h.movement=move;
      const inputs=brokerInputs(c,s,d,h,work);
      if(inputs&&delivery){
        if(delivery.pause&&d.id===delivery.source)inputs.settlingOnly=true;

      }
      const election=brokerProgram(b.terms.wealth)?.annuity;
      if(election?.agencyId && inputs){
        const host=locked.find(l=>l.d.id===election.agencyId);
        inputs.placing=host?.b.terms.agency && host.b.status==='effective' && !host.b.pending && activeInsurance(host.a)
          ?annuityRoute(host.b.terms.agency,election,h.month):null;
      }
      closeWealth(c,s,d,h,asOf(b.terms.wealth,b),share,wealth.inputs,campaign?campaign.media+campaign.disclosure:0,media.get(d.id)??0,inputs);
      if(h.wealth&&b.terms.wealth.dealer){
        h.dealer=dealerFlows(h.wealth);
        if(h.dealer.charged||h.dealer.recovered)s.businesses.events.push({month:h.month,id:d.id,message:'Margin charged '+h.dealer.charged+', recovered '+h.dealer.recovered+' cents'});
      }
      if(h.wealth?.broker)placeSweep(c,s,d,h,work);
    }
    // The month's applications and campaigns are the last card business's: any other has a month with none.
    const idle=()=>({...work.marketing,won:work.marketing.won.slice(),more:work.marketing.more.slice(),cardCosts:{id:d.id,level:work.marketing.cardCosts?.level??1,media:0,disclosure:0}});
    if(policy&&b.terms.issuing){
      const mine=d===newest;
      h.issuing=openIssue(c,h,last,b.terms.issuing,policy,mine?funnel:newFunnel(true),mine?work.marketing:idle(),mine?converted:0,disrupted,share,mine&&!!invite);
      if(mine&&converted||!last||disrupted!==last.issuing?.disrupted||!!last.stock!==!!h.stock){
        const message=disrupted?'Processor unavailable. Spending paused.':'Issued '+h.won.toFixed(2)+', converted '+(mine?converted:0).toFixed(2)+'. Partner keeps all prior receivables.';
        s.businesses.events.push({month:h.month,id:d.id,message});
        s.alerts.push({month:h.month,kind:'organization',severity:disrupted?'red':'amber',policy:message});
      }
    }
    if(b.terms.cards){
      h.cards=closeCards(c,h,last,b.terms.cards,d===newest?funnel:newFunnel(),d===newest?work.marketing:idle(),disrupted);
      if(disrupted!==!!last?.cards?.disrupted || !!h.cards.activated!==!!last?.cards?.activated){
        const message=disrupted?'Issuer disrupted. Intake and settlement paused.':
          'Agent cards activated '+h.cards.activated.toFixed(2)+', compensation '+h.revenue+' cents';
        s.businesses.events.push({month:h.month,id:d.id,message});
        s.alerts.push({month:h.month,kind:'organization',severity:disrupted?'red':'amber',policy:message});
      }
    }
    if(h.wealth)(d.wealthBasis??=[]).push(wealthEvidence(h,h.wealth));
    d.history.push(h);
    if (!!last?.queue !== !!h.queue || !!last?.refused !== !!h.refused || (!h.funding && last?.funding)) {
      const message =
        b.terms.line +
        ' queue ' +
        h.queue.toFixed(2) +
        ', refused ' +
        h.refused.toFixed(2) +
        (h.funding ? '' : ' — cash short');
      s.businesses.events.push({ month: h.month, id: d.id, message });
      s.alerts.push({
        month: h.month,
        kind: 'organization',
        severity: h.queue || !h.funding ? 'red' : 'amber',
        policy: message,
      });
    }
  }
  // Settle after all contests so the brokerage principal is only observed once.
  for(const {d,b,last,files,release,incident} of locked){
    const t=b.terms.agency,h=d.history.at(-1);
    if(!t||!h)continue;
    const source=locked.findLast(l=>brokerProgram(l.b.terms.wealth)?.annuity?.agencyId===d.id);
    const network=source?.d.history.at(-1)?.wealth;
    const broker=network?.broker, placing=network?.inputs.broker?.placing;
    const election=brokerProgram(source?.b.terms.wealth)?.annuity;
    const campaign=work.marketing.agency?.find(x=>x.id===d.id);
    const route=b.terms.route;
    const counties=book.markets.flatMap(p=>p.awards.filter(w=>w.id===d.id).map(w=>({county:p.county,won:w.won,stock:w.stock})));
    const company=companyFor(s,d.id);
    const struck=struckOf(s,h.month,counties);
    const x=insuranceClose(config,t,h,last?.agency,{files,counties,...(h.handoff?{release}:{}),...(company?{company}:{}),...(struck.length?{struck}:{}),interrupted:incident,
      leads:media.get(d.id)??0,media:campaign?campaign.media+campaign.disclosure:0,
      annuity:source&&broker?{source:source.d.id,premium:broker.premium,principal:broker.annuity,gross:broker.direct,
        carrier:t.carrier,replacement:election?.replacement??null,
        placing:placing==='primary'?t.carrier:placing==='alternate'?election?.replacement??null:null,
        primaryPrincipal:broker.primaryPrincipal??0,primaryGross:placing==='primary'?broker.direct:0}:null
    },route.mode==='partner'?route.bankShare:1);
    h.agency=x;
    h.attached=x.linked;
    h.revenue=x.income;
    h.payout=x.payout;
    h.gross=x.gross;
    if(!!x.placed!==!!last?.agency?.placed||!!x.complaints!==!!last?.agency?.complaints||x.terminatedLoans||x.replaced){
      const message='Agency placed '+x.placed+' cents, renewals '+x.renewals.toFixed(2)+', refunds '+x.refund+' cents, complaints '+x.complaints.toFixed(2);
      s.businesses.events.push({month:h.month,id:b.id,message});
      s.changes.push({month:h.month,area:'staffing',mode:h.policy.mode,kind:'action',control:'business.agency.placement',to:message,unit:'text'});
      if(x.complaints)s.alerts.push({month:h.month,kind:'organization',severity:'red',policy:message});
    }
  }
}

export function postService(c: Catalog, s: GameState, month: number, phase: 'feesAndCustomers' | 'opex') {
  for (const d of s.entityBooks?.services?.desks ?? []) {
    const h = d.history.at(-1),
      sub = s.entityBooks?.children.find((x) => x.scope === d.id);
    const ledger = (sub ?? s.bank).ledger;
    if (!h || h.month !== month || openPeriod(ledger) !== month || (!sub && !d.bank))
      throw Error('Missing service close');
    const entry = (dr: string, cr: string, n: number,source = 'business.' + d.pool) => {
      if (!n) return;
      const dims = { line: 'business.' + d.id };
      post(c.chart, ledger, {
        period: month,
        phase,
        source,
        lines: [debit(dr, cents(n), dims), credit(cr, cents(n), dims)],
      });
    };
    if (phase === 'feesAndCustomers') {
      if(h.merchant){
        const x=h.merchant,{investment,pickup}=c.config.authority.books;
        const payable=c.roles.accruedExpenses;
        // Collected directly into the processor's restricted account.
        // Settling principal and applying security never touches free cash.
        entry(investment,payable,x.received,'merchant.settlement');
        entry(investment,payable,x.withheld,'merchant.reserve');
        entry(payable,investment,x.paid,'merchant.settled');
        entry(payable,investment,x.released,'merchant.release');
        entry(payable,investment,x.applied,'merchant.claim');
        entry(c.roles.cash,pickup,x.residual,'merchant.residual');
        entry(c.roles.cash,pickup,x.bounty,'merchant.bounty');
        if(x.recovered){
          const expense=c.config.opex.lines.find(l=>l.id===c.config.operations.lines.platforms)?.account;
          if(!expense)throw Error('Missing processing account');
          entry(c.roles.cash,expense,x.recovered,'merchant.recovery');
        }
        if(d.bank)s.bank.merchantPayable=heldByBank(s.entityBooks?.services,month);
        continue;
      }
      if(h.program){
        entry(c.roles.cash,c.config.authority.books.pickup,h.program.fees);
        entry(c.roles.cash,c.roles.interchangeIncome,h.program.interchange);
        continue;
      }
      if(h.interbank){
        const x=h.interbank,q=c.config.correspondent,loan=c.loans.find(p=>p.id===product);
        if(!loan)throw Error('Missing bank line');
        const collect=(account:string,income:number,received:number)=>{
          const ar=c.roles.accruedInterestReceivable;
          if(income<0)entry(account,ar,-income);
          else entry(ar,account,income);
          entry(c.roles.cash,ar,received);
        };
        collect(q.income,x.earned,x.placementCash);
        collect(loan.ledger.interestIncome,x.interest,x.loanCash);

      }
      if(h.dealer){
        const {principal,interest}=c.config.dealer;
        const {cash,provision}=c.roles;
        entry(principal,cash,h.dealer.draw,'dealer.principal');
        entry(cash,principal,h.dealer.paid,'dealer.principal');
        entry(provision,principal,h.dealer.charged,'loans.provision');
        entry(cash,provision,h.dealer.recovered,'dealer.principal');
        entry(cash,interest,h.dealer.interest,'dealer.interest');
      }
      if(h.agency)entry(c.config.authority.books.pickup,c.roles.accruedExpenses,h.agency.clawback);
      const t=h.agency??h.trust??h.wealth;
      if(t){
        const {investment,pickup}=c.config.authority.books;
        entry(c.roles.cash,investment,t.collected);
        entry(pickup,investment,t.reversal);
        entry(investment,pickup,t.billed);
        entry(c.roles.cash,investment,t.immediate);
        continue;
      }
      if(h.issuing){
        const r=h.issuing;
        entry(c.roles.cash,c.config.authority.books.pickup,r.interchange);
        entry(c.roles.cash,c.config.authority.books.pickup,r.annual);
        entry(c.roles.accruedExpenses,c.roles.cash,r.settled);
        continue;
      }
      if(h.cards){
        const {investment,pickup}=c.config.authority.books;
        entry(c.roles.cash,investment,h.cards.settled);
        entry(investment,pickup,h.cards.bounty);
        entry(investment,pickup,h.cards.share);
        continue;
      }
      entry(c.roles.cash, c.config.authority.books.pickup, h.treasury?.hard??h.revenue);
      if(h.treasury?.increment){
        entry(c.roles.cash,c.roles.serviceCharges,h.treasury.increment);
        // Same bank receipt in the family selector, never another posting.
        const f=c.config.fees.families.findIndex(x=>x.id==='business');
        s.bank.fees.serviceCharges[f]=Number(s.bank.fees.serviceCharges[f])+h.treasury.increment;
      }
      continue;
    }
    const pay = h.payroll + h.severance + h.payout,
      cost = (h.merchant?.cost??0)+(h.program?.cost??0)+(h.ndfi?.cost??0)+(h.abl?.cost??0)+(h.interbank?.cost??0)+(h.agency?.administration??0)+(h.wealth?h.wealth.oversight+h.wealth.referrals:0)+(h.trust?h.trust.oversight+h.trust.referrals:0)+(h.issuing?.cost??0)+(h.cards?h.cards.review+h.cards.commission:0)+h.termination + h.fixed + h.unitCost + h.step + h.shared + (h.handoff?.cost??0)
       +(h.treasury?h.treasury.notice+h.treasury.partner+h.treasury.processing+h.treasury.interfaces:0);
    const salary = c.config.opex.lines.find((l) => l.id === c.config.staffing.line)?.account;
    if (!salary) throw Error('Missing payroll account');
    // Accrue the full obligation. Subsidiaries cannot draw on bank cash
    // or use the secured advance to discharge it. Clear arrears first.
    const due = (d.history.at(-2)?.unpaid ?? 0) + pay + cost+(h.agency?.clawback??0);
    const free = sub ? deskCash(c, s, d) + (d.history.at(-2)?.unpaid ?? 0) : due;
    const paid = Math.min(due, Math.max(0, free));
    const payable = c.roles.accruedExpenses;
    entry(salary, payable, pay);
    const processing = c.config.opex.lines.find((l) => l.id === c.config.operations.lines.platforms)?.account;
    if (!processing) throw Error('Missing processing expense');
    if(h.merchant){
      entry(processing,payable,h.merchant.loss,'merchant.shortfall');
      entry(processing,payable,h.merchant.fraud,'merchant.fraud');
      entry(processing,payable,h.merchant.monitoring,'merchant.monitor');
    }
    entry(processing, payable, cost-(h.merchant?.cost??0));
    if(h.issuing)entry(processing,payable,h.issuing.rewards);
    entry(payable, c.roles.cash, roundHalfAway(paid));
    h.unpaid = due - paid;
    if (d.exit !== undefined) {
      const finished = !h.merchant?.outstanding&&!h.program?.due&&!h.program?.book.programs.length&&!h.interbank?.outstanding&&!h.dealer?.charged&&!h.dealer?.margin&&!h.dealer?.pending&&!h.dealer?.sweep&&!h.agency?.claim&&!h.custody?.outstanding && !h.wealth?.claim && !h.trust?.claim && !h.issuing?.outstanding && !h.cards?.receivable && !h.stock && !h.queue && !h.unpaid && !h.fixed && !h.payroll;
      const message = h.termination
        ? 'Runoff, contract termination ' + h.termination + ' cents'
        : finished && !d.completed
          ? 'Service duties discharged, no sale proceeds'
          : null;
      if(finished&&h.ndfi&&d.completed===undefined)delete s.bank.loans.grid.ndfi;
      if(finished&&h.abl&&d.completed===undefined)delete s.bank.loans.grid.abl;
      if(finished&&h.warehouse&&d.completed===undefined)delete s.bank.loans.grid.warehouse;
      if (finished) d.completed ??= month;
      if (message) {
        s.businesses.events.push({ month, id: d.id, message });
        s.changes.push({
          month,
          area: 'corporate',
          mode: 'manual',
          kind: 'action',
          control: 'business.exit',
          to: message,
          unit: 'text',
        });
      }
    }
  }
}
