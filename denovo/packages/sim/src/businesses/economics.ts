import { asOf } from './agreement';
import { interrupted } from '../shocks/interrupted';
import {merchantCurves,outlook} from './merchant-economics';
import {programCurves,type ProgramQuote} from './baas-economics';
import {kept} from './kept';
import {interchangePerPurchase} from '../bank/fees';
import {ndfiCurves} from './ndfi-economics';
import {ablCurves} from './abl-economics';
import {warehouseCurves} from './warehouse-economics';
import {interbankCurves} from './interbank-economics';
import {closingMatch} from './transfer';
import {dealerStanding} from './dealer';
import {licenseExpiry} from './agency';
import {insuranceCurves} from './agency-economics';
import {wealthCurves} from './wealth-economics';
import {liveTrust, trustQuote} from './trust-economics';
import {assumptions,issueCurves} from './issuing-economics';
import {cardCurves} from './card-economics';
import {liveTreasuryCurves} from './treasury-economics';
import { serviceRoutes, type AuthorityProfile, type TrustModule } from '@denovo/config';
import { rolePay, wageIndexes } from '../game/staffing';
import { totalAssets } from '../bank/measures';
import type { MarketModel } from '../markets/model';
import type { BusinessTerms, ServicePool, ServiceConfig, ServiceTemplate, BankConfig } from '@denovo/config';
import { roundHalfAway as round } from '../core/money';
import { deskCash, serviceCosts, type Desk } from './service';
import { exposure } from './powers';
import { allocate, unpack } from './profit';
import type { GameState } from '../game/state';
import type { Catalog } from '../bank/catalog';

export interface Model {
  integerRamp?: boolean;
  capacity: number;
  current: number;
  fixed: number;
  share: number;
  prices: number;
  upfront: number;
  ramp: number;
}
export function sweep(
  cfg: ServiceConfig,
  t: ServiceTemplate,
  model: Model,
  price: keyof ServiceConfig['pricing'],
  cost: number,
  horizon: number,
  demand = 1,
  contribution?: (volume:number)=>number,
  duringRamp?: (volume:number,prior:number,month:number)=>number,
) {
  const { share, current, fixed, prices, upfront, ramp } = model;
  const capacity = Math.floor(model.capacity);
  const result = (n: number) => {
    if(contribution)return contribution(n);
    const x = serviceCosts(cfg, t, n, 0, capacity, share, price, prices * cost);
    return x.revenue - x.payout - x.unitCost - x.step - round(fixed * cost);
  };
  // Discrete clients. Include both sides of each step and zero as solvent.
  const crossings: { volume: number; before: number; after: number }[] = [];
  let last = result(0);
  let first: number | null = last >= 0 ? 0 : null;
  for (let n = 1; n <= capacity; n++) {
    const after = result(n);
    if (last < 0 !== after < 0) {
      crossings.push({ volume: n, before: last, after });
      if (first === null) first = n;
    }
    last = after;
  }
  const at = Math.min(capacity, Math.floor(current));
  const cases = [0.5, 0.75, 1].map((use) => {
    const volume = Math.floor(capacity * use * demand);
    let balance = -upfront,
      recovery: number | null = null;
    for (let m = 1; m <= horizon; m++) {
      const installed=(month:number)=>model.integerRamp?Math.floor(volume*Math.min(month,Math.max(1,ramp))/Math.max(1,ramp)):Math.floor(volume*Math.min(1,month/Math.max(1,ramp)));
      balance += duringRamp?duringRamp(installed(m),installed(m-1),m):result(installed(m));
      if (balance < 0) recovery = null;
      else recovery ??= m;
    }
    return { volume, pretax: result(volume), payback: recovery };
  });
  const next = crossings.find((x) => x.volume > at && x.after >= 0);
  return {
    price,
    cost,
    demand,
    capacity,
    crossings,
    first,
    current: at,
    contribution: result(at),
    distance: result(at) >= 0 ? 0 : next ? next.volume - at : null,
    cases,
  };
}
export function curves(c: BankConfig, pool: ServicePool, model: Model) {
  const t = c.service.pools[pool];
  return (['discount', 'standard', 'premium'] as const).flatMap((price) =>
    [false, true].map((stress) =>
      sweep(
        c.service,
        t,
        model,
        price,
        stress ? c.profit.stressCost : 1,
        c.profit.paybackMonths,
        stress ? c.profit.stressVolume : 1,
      ),
    ),
  );
}
export function indication(
  cfg: BankConfig['profit'],
  annualRevenue: number,
  annualProfit: number,
  quality: number,
  growth: number,
  stress: boolean,
) {
  const sales = cfg.salesMultiple * annualRevenue;
  const income = cfg.earningsMultiple * Math.max(0, annualProfit);
  const going = annualProfit > 0 ? (sales + income) / 2 : sales * cfg.distress;
  const factor = 1 + Math.min(cfg.growthCap, Math.max(-cfg.growthCap, growth));
  return Math.max(0, round(going * factor * quality * (stress ? 1 - cfg.cycleDiscount : 1)));
}
export function acquisition(route: Extract<BusinessTerms['route'], { mode: 'buy' }>,fiduciary=false) {
  const cost = route.priceCents + route.integrationCents;
  const cases = [0, route.integrationRisk, 1].map((loss) => {
    const lost = round(route.incomingBookCents * loss);
    return {
      loss,
      lost,
      retained: route.incomingBookCents - lost,
      cost,
      netBookLessCost: fiduciary?null:route.incomingBookCents - lost - cost,
      ...(fiduciary?{clientAssets:route.incomingBookCents-lost,bankAssets:0}:{}),
    };
  });
  return {
    seller: route.seller,
    incoming: route.incomingBookCents,
    cost,
    cases,
    settled: 0,
    available: false,
    earnings: null,
  };
}
export function deskEconomics(c: Catalog, s: GameState, d: Desk, sensitivity?:'revenue'|'rwa') {
  const b = s.businesses.cases.find((x) => x.id === d.id),
    h = d.history.at(-1);
  if (!b || !h) return null;
  const route = b.terms.route;
  const records = d.history.slice(-12);
  const earning = records.map((r) => {
    const close = s.management.history[r.month];
    if (!close) return null;
    const rows=allocate(unpack(c,close),sensitivity??close.method);
    const service=rows.find(x=>x.entity>0&&x.product==='business.'+d.id);
    if(service&&(r.agency||r.wealth)&&!d.bank){
      const referral=rows.find(x=>x.product==='referrals.'+d.id);
      if(referral){
        service.pretax+=referral.pretax;
        service.noninterestExpense+=referral.noninterestExpense;
        service.allocated+=referral.allocated;
        service.overhead+=referral.overhead;
      }
    }
    // What a company's people and work carry of the bank's common costs, where its line has no other row at the bank (`allocate`).
    const carried=d.bank?undefined:rows.find(x=>x.entity===1&&x.product==='business.'+d.id);
    if(service&&carried){
      service.pretax+=carried.pretax;
      service.allocated+=carried.allocated;
      service.overhead+=carried.overhead;
    }
    if(service&&(r.program||r.ndfi||r.abl||r.warehouse||r.custody||r.dealer||r.interbank))for(const f of rows.filter(x=>r.program?x.line===b.terms.line&&['hsa','baas_program'].includes(x.product):r.ndfi?x.product==='ndfi_fund_finance':r.abl?x.product==='abl':r.warehouse?x.product==='ndfi_warehouse':r.interbank?x.line==='correspondent_banking'&&['correspondent_due_to','loans_to_depositories'].includes(x.product):x.line===(r.dealer?'brokerDealer':'networking')&&['securities_based','sweep_brokerage'].includes(x.product))){
      service.pretax+=f.pretax;
      service.allocated+=f.allocated;
      service.overhead+=f.overhead;
      service.ftp+=f.ftp;
      service.interestIncome+=f.interestIncome;
      service.interestExpense+=f.interestExpense;
      service.provision+=f.provision;
    }
    if(service&&r.issuing)for(const loan of rows.filter(x=>x.line==='ownCards'&&x.product.startsWith('credit_card_'))){
      service.pretax+=loan.pretax;
      service.allocated+=loan.allocated;
      service.overhead+=loan.overhead;
    }
    return service;
  });
  const last = earning.at(-1);
  if (!last) return null;
  const annual = (n: number) => round((n * 12) / records.length);
  const revenue = annual(records.reduce((n, r) => n + r.revenue-(r.program?.interest??0)+(r.ndfi?r.ndfi.interest+r.ndfi.earned:0)+(r.abl?r.abl.interest+r.abl.earned:0)+(r.warehouse?r.warehouse.interest+r.warehouse.earned:0)+(r.interbank?r.interbank.interest+r.interbank.earned-r.interbank.expense:0)+(r.dealer?r.dealer.interest-(r.dealerExpense??0):0)+(r.custody?r.custody.interest-r.custody.expense:0)+(r.issuing?.books.reduce((v,b)=>v+b.interest,0)??0), 0)),
    profit = annual(earning.reduce((v, r) => v + (r?.pretax ?? 0), 0));
  const first = records[0]?.opening ?? 0;
  const growth = first ? h.stock / first - 1 : 0;
  const quality = (h.workload ? h.done / h.workload : 1) * (h.opening ? 1 - h.lost / h.opening : 1);
  const quote = (stress: boolean) => indication(h.agency?{...c.config.profit,salesMultiple:c.config.agency.multiple,earningsMultiple:c.config.agency.ebitda}:c.config.profit, revenue, profit, quality, growth, stress);
  const share = route.mode === 'partner' ? route.bankShare : 1;
  const overhead = last.allocated + last.overhead;
  const model = {
    capacity: h.limit,
    current: h.stock,
    fixed: h.payroll + h.fixed + (d.bank ? 0 : h.shared) + overhead,
    share,
    prices: h.prices,
    upfront: exposure(route)+(b.terms.wealth?.dealer?c.config.dealer.filing:0),
    ramp: 'rampMonths' in route ? route.rampMonths : 1,
  };
  const sub = s.entityBooks?.children.find((x) => x.scope === d.id);
  const claim = sub?.history.at(-1)?.order;
  const dealer=h.dealer?dealerStanding(c,s,d.id):null;
  const opening=dealer&&h.dealer&&h.wealth?{liquid:deskCash(c,s,d),equity:dealer.equity,debit:h.dealer.margin,claim:h.wealth.claim}:undefined;
  return {
    month: h.month,
    model,
    curves:h.merchant&&b.terms.merchant?merchantCurves(c.config,model,outlook(b.terms.merchant,h)):h.program?programCurves(c.config,model,{
      kind:h.program.book.programs[0]?.kind??(b.terms.line==='hsa_custodian'?'hsa':b.terms.line==='prepaid_payroll'?'prepaid':'wallet'),
      share:h.program.book.programs[0]?.share??c.config.baas.share,live:h.program,
      rate:b.terms.line==='hsa_custodian'?Number(s.bank.deposits.rate[c.deposits.findIndex(p=>p.id==='hsa')]):0,
      ftp:closingMatch(c,s).overnight-c.config.profit.optionDeposit,interchange:interchangePerPurchase(c,s.bank.fees.covered,h.prices)*100,
      growth:h.growth,utilization:h.policy.utilization,heightened:!!b.terms.platform?.heightened
    }):h.ndfi&&b.terms.ndfi?ndfiCurves(c.config,model,{...b.terms.ndfi,live:h.ndfi,sofr:s.rates.sofr,ftp:closingMatch(c,s).overnight,
      growth:h.growth,utilization:h.policy.utilization,months:Math.max(0,b.terms.ndfi.expires-h.month-1)
    }):h.abl&&b.terms.abl?ablCurves(c.config,model,{...b.terms.abl,live:h.abl,sofr:s.rates.sofr,ftp:closingMatch(c,s).overnight,
      growth:h.growth,utilization:h.policy.utilization,months:Math.max(0,b.terms.abl.expires-h.month-1)
    }):h.warehouse&&b.terms.warehouse?warehouseCurves(c.config,model,{
      limit:b.terms.warehouse.limit,advance:b.terms.warehouse.advance,live:h.warehouse,sofr:s.rates.sofr,ftp:closingMatch(c,s).overnight,
      growth:h.growth,utilization:h.policy.utilization,months:Math.max(0,Math.min(c.config.warehouse.term,b.terms.warehouse.expires-h.month-1))
    }):h.interbank&&b.terms.correspondent?interbankCurves(c.config,{...model,capacity:h.interbank.input.renew?h.limit:0},{
      funds:h.interbank.input.funds,ftp:closingMatch(c,s).overnight,deposit:c.config.correspondent.deposit,
      placement:b.terms.correspondent.placement,commitment:b.terms.correspondent.limit,usage:c.config.correspondent.usage,fee:1,
      months:Math.max(0,b.terms.correspondent.expires-h.month-1),pace:Math.min(h.growth,c.config.correspondent.contacts/(1+c.config.service.outsideWeight))
    }):h.agency&&b.terms.agency?insuranceCurves(c.config,model,{t:{...b.terms.agency,expires:licenseExpiry(b,h.month)},h,active:b.status==='effective'&&!b.pending&&!interrupted(s, b.id),expense:last.noninterestExpense+overhead,ftp:last.ftp}):h.wealth&&b.terms.wealth?wealthCurves(c.config,model,{paid:d.paid,h,w:h.wealth,terms:asOf(b.terms.wealth,b),...(h.dealer&&opening?{close:h,opening,dealerNet:last.interestIncome-last.interestExpense-last.provision}:h.custody?{close:h,bank:{...h.custody,net:last.interestIncome-last.interestExpense-last.provision}}:{}),expense:last.noninterestExpense+overhead,ftp:last.ftp,active:b.status==='effective'&&!b.pending&&!interrupted(s, b.id)}):h.trust && b.terms.trust ? liveTrust(c.config,model,asOf(b.terms.trust,b),h,h.trust,last.ftp,
        last.noninterestExpense+overhead, b.status==='effective' && !b.pending,
        (d.fiduciary??[]).filter(m=>s.businesses.cases.some(x=>x.id===m.id && x.status==='effective' && !x.pending)).map(m=>m.name)):h.issuing?issueCurves(c,model,assumptions(c,b.terms.issuing,h.issuing)): h.cards ? cardCurves(c.config,model,b.terms.cards,h.cards,last.ftp) : h.treasury
      ? liveTreasuryCurves(c, model, h.treasury, h.done, last.ftp, c.config.service.pricing[h.price])
      : curves(c.config, d.pool, d.pool === 'treasury' ? { ...model, share: 0 } : model),
    overhead,
    sale: {
      months: records.length,
      revenue,
      profit,
      quality,
      growth: first ? growth : null,
      normal: quote(false),
      adverse: quote(true),
      buyer: null,
      availableProceeds: 0,
      settled: 0,
      proposal: b.offer
        ? {
            ...b.offer,
            through: b.offer.month - 1,
            offered: b.offer.stock * b.offer.share,
            excluded: b.offer.stock * (1 - b.offer.share),
            status: b.offer.month === s.meta.monthIndex ? 'pending' : 'no buyer',
          }
        : null,
      released: 0,
      transferred: d.history.findLast(x=>x.ndfi?.transfer)?.opening??d.history.findLast(x=>x.abl?.transfer)?.opening??d.history.findLast(x=>x.warehouse?.transfer)?.opening??d.history.findLast(x=>x.interbank?.transfer)?.opening??d.history.findLast(x=>x.handoff)?.opening??0,
      retained: h.stock,
      queue: h.queue,
      unpaid: h.unpaid,
      advance: claim?.action === 'advance' ? claim.amount : 0,
      completed: d.completed ?? null,
    },
    referral: b.converts ? { from: b.converts, received: h.revenue } : null,
    payout: h.payout,
    fixed: h.fixed+(h.agency?.administration??0)+(h.wealth?.oversight??0)+(h.trust?.oversight??0)+(h.treasury?.interfaces??0),
    payroll: h.payroll,
    unitCost:h.unitCost+(h.program?.cost??0)+(h.ndfi?.cost??0)+(h.abl?.cost??0)+(h.interbank?.cost??0)+(h.agency?.inputs.media??0)+(h.wealth?h.wealth.referrals+h.wealth.inputs.media:0)+(h.trust?.referrals??0)+(h.issuing?h.issuing.cost+h.issuing.rewards+h.issuing.media+h.issuing.disclosure:0)+(h.cards?h.cards.commission+h.cards.review+h.cards.disclosure+h.cards.media:0)+(h.treasury?.processing??0),
    step: h.step,
    shared: h.shared,
    severance: h.severance,
    termination: h.termination+(h.treasury?.notice??0),
    basis:h.merchant?'Replacement installation. Monthly processing from annual tickets after refunds. Fixed measured allocations. Reserve principal cannot fund invoices. Conditional renewal paths lose funded status on expiry, authority, funding or capital gaps.':h.program?'First signed program as a replacement cohort. Annual reviews assume explicit renewals. Hold search, rates, team and allocated costs fixed. Ring-fence all principal. Require cash and leverage room before receipts and sustained cash recovery.':h.ndfi?'Replacement lines at constant utilization conditional on eligible LP capital or specialty cash flow. Reserve commitments before receipts. Stop funded recovery on a cash or capital gap.':h.abl?'Equal signed ceilings with one month to draw, matched reset, fixed team and allocations. Ramp reserves all commitments before receipts and stops funded credit at the first gap. Only verified estate proceeds count.':h.warehouse?'Two equal parcels per month, 30/360. Fixed current team and allocations. Replacement installation from free cash and RWA room only. No funding credit for FTP. Stop at one year or mandate expiry. Check service, line limits and retained duties before admission.':h.interbank?'Conditional replacement book at physical capacity through contract expiry. Check utilization, churn, funded cash, retained commitments and approvals separately. Matched overnight funding and fixed allocations. Replacement credit loss over twelve months. Stress assumes full draws and no placement yield. No insurance, sale or collateral assumed.':h.agency?'Annual premiums per $2,000 unit, signed rates, actual payout terms and administration. Media cost per paid policy at the observed paid share and quoted product tickets. Constant team, overhead, retention and current claim FTP. Excludes annuity introductions. Stop before an unresolved appointment, failure or expiry.':h.dealer?'Signed positions and custody costs. Operating crossings assume capacity. Track dealer-only pretax cash and capital separately. Payback requires no shortfall. Conditional results assume additional player equity before the first shortfall. No automatic restart or proceeds.':h.custody?'Signed brokerage mix and current orders, fee share, utilization and sweep rate. Hold signed recurring fees and matched spreads per unit. Price new tickets with partial admissions, data costs and one-time commissions. Constant team and overhead. Stop before expiry or unresolved review.':h.wealth?'Signed holdings and actual service costs. Incremental prices on new mandates. Next-month capacity. Ramp payback stops before expiry or an unresolved provider review. Only new awards after commissioning earn management fees. Bank claim FTP only. Subsidiary funding on its own books.':h.trust ?
      'Original county units at current staffing. Keep signed fees, client assets and participants at the close. Price additional eligible mandates only. Capacity scenarios assume demand and hold current allocations fixed. No buyer or closing assumed.' :
      'Whole clients at current capacity and mix. Hold allocated costs and local pay fixed. Ramp from signing. Stress raises running costs and reduces demand. No buyer or closing assumed.',
  };
}

// A planning quote, never activation. Only quote a route the authority
// profile actually offers. No payroll is booked from a minimum-team quote.
/** The slowest of the catalog's studies, and the same for three of its lines until rates, prices or pay move. */
const keptPrograms=(config:BankConfig,model:Model,quote:ProgramQuote)=>kept(config,'programs',[model,quote],()=>programCurves(config,model,quote));
/** These parts of what a launch signed, where it signed any. */
const only=<T extends object,K extends keyof T>(terms:T|undefined,...keys:K[])=>(terms?Object.fromEntries(keys.map(k=>[k,terms[k]])):{}) as Partial<Pick<T,K>>;
export function templateQuote(c: Catalog, s: GameState, p: Pick<AuthorityProfile, 'id' | 'modes'>, markets: MarketModel | null, /** The services of a trust department beside personal trusts. */ modules?: TrustModule[],
  /** A launch's own terms, where they are no longer the usual ones: its team, the bank's share, and what the pool's agreement says of price and size. */ signed?: BusinessTerms) {
  const pool = serviceRoutes[p.id];
  if (!pool) return null;
  const cfg = c.config.service,
    t = p.id==='trust'?c.config.trust.team:cfg.pools[pool],
    prices = s.staff.prices, route = signed?.route,
    // A desk opens with the least its template asks for, whatever smaller team is signed.
    minimum = Math.max(t.minimum, route && 'producers' in route ? route.producers : 0);
  const choices = p.modes.filter((m) => m === 'build' || m === 'partner');
  const assets = totalAssets(c, s.bank.ledger.balances) / 100;
  const pay = (id: string) => rolePay(c.config.staffing, id, assets);
  const salary = round(
    (minimum *
      (pay(t.producer) + t.supportRatio * pay(t.support) + t.managerRatio * pay(t.manager)) *
      s.staff.payIndex *
      wageIndexes(c.config.staffing, markets, s).head *
      100) /
      12,
  );
  return choices.map((mode) => {
    const partner = mode === 'partner';
    const model = {
      capacity: partner&&pool!=='programs'&&pool!=='ndfi'&&pool!=='abl'&&pool!=='warehouse'&&pool!=='correspondent'&&p.id!=='trust' ? pool==='cards'?c.config.cards.partnerCapacity:cfg.partnerCapacity : minimum * t.capacity,
      current: 0,
      fixed: (partner&&pool!=='programs'&&pool!=='ndfi'&&pool!=='abl'&&pool!=='warehouse'&&pool!=='correspondent'&&p.id!=='trust' ? 0 : salary) + round(t.fixed * (partner ? cfg.partnerCost : 1) * prices) + cfg.sharedCents,
      share: route?.mode==='partner' ? route.bankShare : partner ? pool==='merchant'?c.config.merchant.residual:(t.bankShare ?? (p.id==='networking'?c.config.wealth.partnerShare:c.config.trust.partnerShare)) : 1,
      prices,
      ramp: 1,
      upfront: 0,
    };
    return {
      mode,
      model,
      feeCents: pool==='merchant'?round(t.unit*100/12*(1-c.config.merchant.refund)*c.config.merchant.reference):p.id==='brokerDealer'?c.config.brokerage.commission*c.config.brokerage.orders:pool==='insurance'?round(t.unit*100*c.config.agency.blended/12):pool==='wealth'&&p.id!=='trust'?round(t.unit*100*c.config.wealth.blended/12):t.fee,
      ticket: t.unit,
      curves: (pool==='merchant'?merchantCurves(c.config,model,{
        model:partner?'referral':'own',margin:signed?.merchant?.margin??c.config.merchant.reference,concentration:1,growth:cfg.defaults.growth,
        utilization:cfg.defaults.utilization,offers:cfg.defaults.growth,cash:0,room:0,target:s.settings.capitalTargets.cet1,
        months:0,open:false
      }):pool==='programs'?keptPrograms(c.config,model,{
        kind:p.id==='hsa_custodian'?'hsa':p.id==='prepaid_payroll'?'prepaid':'wallet',ftp:closingMatch(c,s).overnight-c.config.profit.optionDeposit,
        rate:p.id==='hsa_custodian'?Number(s.bank.deposits.rate[c.deposits.findIndex(v=>v.id==='hsa')]):0,
        growth:c.config.baas.growth,utilization:cfg.defaults.utilization,share:c.config.baas.share,
        interchange:interchangePerPurchase(c,s.bank.fees.covered,prices)*100,heightened:p.id==='baas_sponsor'
      }):pool==='ndfi'?ndfiCurves(c.config,model,{...c.config.ndfi,segment:'fund',limit:(c.config.material.sizes.ndfi_fund_finance?.median??0)*100,...only(signed?.ndfi,'segment','limit','advance'),months:c.config.profit.paybackMonths,
        growth:cfg.defaults.growth,utilization:cfg.defaults.utilization,sofr:s.rates.sofr,ftp:closingMatch(c,s).overnight}):pool==='abl'?ablCurves(c.config,model,{...c.config.abl,limit:(c.config.material.sizes.abl?.median??0)*100,...only(signed?.abl,'limit','receivable','inventory'),months:c.config.profit.paybackMonths,
        growth:cfg.defaults.growth,utilization:cfg.defaults.utilization,sofr:s.rates.sofr,ftp:closingMatch(c,s).overnight}):pool==='warehouse'?warehouseCurves(c.config,model,{limit:c.config.warehouse.limit,advance:c.config.warehouse.advance,...only(signed?.warehouse,'limit','advance'),
        sofr:s.rates.sofr,ftp:closingMatch(c,s).overnight,months:c.config.warehouse.term,growth:cfg.defaults.growth,utilization:cfg.defaults.utilization}):pool==='correspondent'?interbankCurves(c.config,model,{funds:s.rates.fedFunds,ftp:closingMatch(c,s).overnight,deposit:c.config.correspondent.deposit,placement:signed?.correspondent?.placement??c.config.correspondent.placement,commitment:signed?.correspondent?.limit??c.config.correspondent.line,usage:c.config.correspondent.usage,fee:1,months:c.config.profit.paybackMonths,pace:c.config.correspondent.contacts/(1+cfg.outsideWeight)}):p.id==='brokerDealer'?dealerQuote(c.config,model):pool==='insurance'?insuranceCurves(c.config,model):pool==='wealth'&&p.id!=='trust'?wealthCurves(c.config,model):p.id==='trust'?trustQuote(c.config,model,modules):p.id==='ownCards'?issueCurves(c,model):pool==='cards'?cardCurves(c.config,model,signed?.cards):curves(c.config, pool, model)).map((x) => ({
        ...x,
        cases: x.cases.map(({ volume, pretax }) => ({ volume, pretax })),
      })),
    };
  });
}

// The base contract permits equity orders only. Never quote advisory
// income before a managed-account election.
function dealerQuote(c:BankConfig,m:Model){
  const q=c.brokerage,t=c.service.pools.wealth;
  return (['discount','standard','premium'] as const).flatMap(price=>[1,c.profit.stressCost].map(cost=>
    sweep(c.service,t,m,price,cost,0,1,n=>{
      const orders=q.orders*n;
      const book=t.unit*100*n*(1-q.cash);
      const income=orders*q.commission*c.service.pricing[price]+book*q.turnover*c.dealer.execution;
      return round(income*(1-t.payout))-round(cost*(m.fixed+c.wealth.review+n*t.each+
        orders*c.dealer.clearing+book*c.dealer.custody/12+(n>=t.stepAt?t.step:0)));
    })));
}
