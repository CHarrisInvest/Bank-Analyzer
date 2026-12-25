import { parseConfig, type AccountClass, type BankConfig } from '@denovo/config';
import { businessLineSchema, type BusinessLine, type LaunchMode } from '@denovo/config/businesses';
import type { ChartOfAccounts } from '../accounting/coa';
import { businessId } from '../core/ids';
import { INSURANCE } from './insurer-capital';

/** The family owns the permitted combinations. A route here never implies legal clearance. */
export interface BusinessEngine {
  family: string;
  entities: readonly BusinessLine['entity'][];
  modes: readonly LaunchMode[];
  metric: BusinessLine['volumeMetric'];
  products: readonly string[];
  accounts: Readonly<Record<string, AccountClass>>;
  effects: readonly string[];
  kpis: readonly string[];
  validate(line: BusinessLine): void;
}

export interface BusinessReferences {
  engines: ReadonlyMap<string, BusinessEngine>;
  templates: ReadonlyMap<string, readonly string[]>;
  approvals: readonly string[];
  macro: readonly string[];
}

function checkAddons(line: BusinessLine, engine: BusinessEngine) {
  const nodes = new Map(line.addons.map(a => [a.id, a]));
  if (nodes.size !== line.addons.length) throw new Error(line.id + ': duplicate add-on');
  const visiting = new Set<string>();
  const complete = new Set<string>();
  function visit(id: string) {
    if (complete.has(id)) return;
    if (visiting.has(id)) throw new Error(line.id + ': add-on cycle at ' + id);
    const node = nodes.get(id);
    if (!node) throw new Error(line.id + ': unknown prerequisite ' + id);
    visiting.add(id);
    node.prereqs.forEach(visit);
    visiting.delete(id);
    for (const effect of node.effects) {
      if (!engine.effects.includes(effect.id)) throw new Error(line.id + ': unknown effect ' + effect.id);
    }
    complete.add(id);
  }
  for (const node of line.addons) visit(node.id);
}

/** Parse copies. Resolve references before any tick, retaining declared catalog order. */
export function businessCatalog(raw: readonly unknown[], bank: BankConfig, chart: ChartOfAccounts, refs: BusinessReferences) {
  const lines = raw.map((entry, index) => parseConfig('businesses[' + index + ']', businessLineSchema, entry));
  const ids = new Set(lines.map(l => l.id));
  if (ids.size !== lines.length) throw new Error('duplicate business id');
  const products = new Set([...bank.loanProducts, ...bank.depositProducts].map(p => p.id));
  const securities = new Set(bank.securities.classes.map(x => x.id));
  return lines.map((line, index) => {
    const error = (reason: string) => new Error(line.id + ': ' + reason);
    const engine = refs.engines.get(line.revenueModel.engine);
    if (!engine || engine.family !== line.family) throw error('unknown engine or incompatible family');
    if (!engine.entities.includes(line.entity)) throw error('unsupported entity');
    if (engine.metric !== line.volumeMetric) throw error('incompatible volume unit');
    for (const mode of Object.keys(line.launchModes).sort()) {
      if (!engine.modes.some(m => m === mode)) throw error('unsupported route ' + mode);
    }
    for (const id of line.products) {
      if ((!products.has(id) && !(line.id==="brokerDealer" && id===bank.dealer.product) && !(line.family==="capitalMarkets" && securities.has(id))) || !engine.products.includes(id)) throw error('unknown or incompatible product ' + id);
    }
    const fields = Object.keys(engine.accounts).sort();
    if (Object.keys(line.accounts).length !== fields.length) throw error('wrong account set');
    for (const field of fields) {
      const code = line.accounts[field];
      const at = code && chart.leafByCode.get(code);
      if (typeof at !== 'number' || chart.leaves[at]?.class !== engine.accounts[field]) throw error('invalid account ' + field);
    }
    const roles = refs.templates.get(line.staffing.templateId);
    if (!roles?.length) throw error('missing staffing template');
    for (const role of roles) if (!Object.hasOwn(bank.staffing.roles, role)) throw error('unknown role ' + role);
    for (const id of line.approvals) if (!refs.approvals.includes(id)) throw error('unknown approval ' + id);
    for (const gate of line.legalGates) {
      if (gate.kind === 'approval' && !line.approvals.some(id => id === gate.value)) throw error('unknown approval gate');
      if (gate.kind === 'license' && !line.licenses.some(l => l.name === gate.value)) throw error('unknown license gate');
    }
    for (const { variable } of line.macroFactors) if (!refs.macro.includes(variable)) throw error('unknown driver ' + variable);
    for (const link of line.synergies) {
      if (!ids.has(link.business) || link.business === line.id || !engine.effects.includes(link.effect.id)) throw error('invalid synergy');
    }
    for (const id of line.kpis) if (!engine.kpis.includes(id)) throw error('unknown KPI ' + id);
    checkAddons(line, engine);
    engine.validate(line);
    return { id: businessId(index), line };
  });
}

/** Resolve the live contracts against the same chart, roles and products as
 * the lending engine. Signed launch prices and ramps replace the empty
 * quote, never an additional charge on the books. */
export function registerMortgages(bank:BankConfig,chart:ChartOfAccounts){
 const authority=bank.authority,q=bank.mortgage;
 const roles=bank.coa.roles;
 const products=['res_1st_fixed30','res_1st_fixed15','res_fha_va'];
 const accounts={cash:roles.cash,principal:roles.loansHeldForSale,gain:roles.loanSaleGains,commission:roles.loanOfficerCommissions};
 const kpis=['locked','hedged','fallout','closed','bought','delivered','gain','claim'];
 const approvals=['gse','fhaVaLender','usda','ginnie'];
 const lines=authority.profiles.filter(p=>p.id==='mortgage'||p.id==='mortgageOffice').map(p=>{
 const licensed=p.entity==='bhc_sub';
 return {schemaVersion:1,id:p.id,name:licensed?'Mortgage sourcing office':'Mortgage banking',family:'mortgage',entity:p.entity,
 legalGates:licensed?[{kind:'license',value:'home',message:'Home-state license required'}]:[],approvals,
 licenses:licensed?[{name:'home',cost:q.cost.license,delayMonths:authority.licenseMonths}]:[],
 recommendation:{note:p.note},launchModes:Object.fromEntries(p.modes.map(mode=>[mode,{oneTimeCost:0,delayMonths:mode==='partner'?authority.shortMonths:authority.newMonths,rampMonths:0}])),
 products,accounts,volumeMetric:'loans',revenueModel:{engine:'secondary',params:{}},staffing:{templateId:'mortgage'},
 costs:{fixed:{desk:q.fixed/100},perUnit:{retail:q.retail/100},steps:[{trigger:'review',oneTime:0,ongoing:q.step/100}]},
 capital:{method:'rwa',riskWeight:bank.loanProducts.find(p=>p.id===products[0])?.riskWeight},
 macroFactors:[{variable:'mortgage30y',type:'linear',coef:q.response}],synergies:[],addons:[],kpis,
 exit:{valuationBasis:'revenue',cycleSensitivity:bank.profit.cycleDiscount}};
 });
 return businessCatalog(lines,bank,chart,{templates:new Map([['mortgage',['mortgageOfficer','opsSpecialist']]]),approvals,macro:['mortgage30y'],
 engines:new Map([['secondary',{family:'mortgage',entities:['bank','bhc_sub'],modes:['partner','build','liftout','buy'],metric:'loans',
 products,accounts:{cash:'asset',principal:'asset',gain:'noninterestIncome',commission:'noninterestExpense'},effects:[],kpis,
 validate(line){
 if(line.products.some(p=>!bank.sales.mortgage.products[p])||bank.funnel.closingMonths.residential!==1)throw Error('Unsupported lock or delivery');
 }}]])});
}

/** Catalog 11. A servicing approval conveys neither seller nor issuer powers. */
export function registerServicing(bank:BankConfig,chart:ChartOfAccounts){
 const {authority,servicing:q}=bank;
 const roles=bank.coa.roles;
 const products=['res_1st_fixed30','res_1st_fixed15','res_fha_va'];
 const accounts={cash:roles.cash,rights:authority.books.investment,fees:roles.loanServicingFees,cost:roles.amortizationExpense};
 const kpis=['stock','late','fees','right','advances','cost','escrow'];
 const approvals=['servicer','governmentServicer'];
 const lines=authority.profiles.filter(p=>p.id==='servicing'||p.id==='servicingOffice').map(p=>{
   const licensed=p.entity==='bhc_sub';
   return {schemaVersion:1,id:p.id,name:licensed?'Licensed subservicing':'Mortgage servicing',family:'servicing',entity:p.entity,
    legalGates:[{kind:'approval',value:'servicer',message:'Servicer approval required'},...(licensed?[{kind:'license',value:'home',message:'Home-state license required'}]:[])],approvals,
    licenses:licensed?[{name:'home',cost:bank.mortgage.cost.license/100,delayMonths:authority.licenseMonths}]:[],
    recommendation:{minCustomers:q.scale,note:p.note},launchModes:Object.fromEntries(p.modes.map(mode=>[mode,{oneTimeCost:0,delayMonths:mode==='partner'?authority.shortMonths:authority.newMonths,rampMonths:0}])),
    products,accounts,volumeMetric:'loans',revenueModel:{engine:'servicing',params:{conventional:q.conventional,ginnie:q.ginnie}},staffing:{templateId:'servicing'},
    costs:{fixed:{platform:q.platform/100},perUnit:{performing:q.performing/100,delinquent:q.delinquent/100},steps:[{trigger:'files',oneTime:0,ongoing:q.step/100}]},
    capital:{method:'rwa',riskWeight:bank.capital.riskWeights.deferredTaxAssets},
    macroFactors:[{variable:'mortgage30y',type:'linear'}],synergies:[],addons:[],kpis,
    exit:{valuationBasis:'revenue',cycleSensitivity:bank.profit.cycleDiscount}};
 });
 if(lines.length!==2)throw Error('Missing servicing authority');
 return businessCatalog(lines,bank,chart,{templates:new Map([['servicing',['servicer','opsSpecialist']]]),approvals,macro:['mortgage30y'],
 engines:new Map([['servicing',{family:'servicing',entities:['bank','bhc_sub'],modes:['partner','build','liftout','buy'],metric:'loans',
 products,accounts:{cash:'asset',rights:'asset',fees:'noninterestIncome',cost:'noninterestExpense'},effects:[],kpis,
 validate(line){
 if(line.products.some(p=>!bank.sales.mortgage.products[p])||(line.id==='servicing')!==(line.entity==='bank'))throw Error('Unsupported servicing contract');
 }}]])});
}

/** Catalog 24. Fund allocations and custody are fiduciary records. Only
 * the unpaid fee belongs to the bank. */
export function registerTrust(bank:BankConfig,chart:ChartOfAccounts){
 const {authority,trust:q}=bank;
 const p=authority.profiles.find(p=>p.id==='trust');
 if(!p||p.power!=='fiduciary'||q.team.unit!==bank.service.pools.wealth.unit)throw Error('Missing powers or mismatched county unit');
 const accounts={cash:bank.coa.roles.cash,claim:authority.books.investment,income:authority.books.pickup};
 const kpis=['accounts','participants','managed','custodial','income','claim'];
 const approvals=['powers'];
 const macro=['equityReturn','treasury10y'];
 const team=q.team;
 const addons=authority.profiles.filter(a=>a.addonOf==='trust'||a.addonOf==='custody').map(a=>({
   id:a.id,name:a.id,prereqs:a.addonOf==='trust'?[]:['custody'],delayMonths:authority.shortMonths,cost:0,effects:[{id:'eligibility',value:1}]
 }));
 return businessCatalog([{schemaVersion:1,id:p.id,name:'Trust department',family:'trust',entity:p.entity,
 legalGates:[{kind:'approval',value:'powers',message:'Trust powers and a qualified officer required'}],approvals,licenses:[],
 recommendation:{minAssets:q.assets,note:p.note},launchModes:Object.fromEntries(p.modes.map(mode=>[mode,{oneTimeCost:0,delayMonths:mode==='partner'?authority.shortMonths:authority.newMonths,rampMonths:0}])),
 products:[],accounts,volumeMetric:'clients',revenueModel:{engine:'fiduciary',params:{minimum:q.minimum}},staffing:{templateId:'trust'},
 costs:{fixed:{desk:team.fixed/100},perUnit:{administration:team.each/100},steps:[{trigger:'units',oneTime:0,ongoing:team.step/100}]},
 capital:{method:'rwa',riskWeight:bank.capital.riskWeights.otherAssets},
 macroFactors:macro.map(variable=>({variable,type:'linear'})),synergies:[],addons,kpis,
 exit:{valuationBasis:'revenue',cycleSensitivity:bank.profit.cycleDiscount}}],bank,chart,{
 templates:new Map([['trust',[team.producer,team.support,team.manager]]]),approvals,macro,
 engines:new Map([['fiduciary',{family:'trust',entities:['bank'],modes:['partner','build','liftout','buy'],metric:'clients',products:[],
 accounts:{cash:'asset',claim:'asset',income:'noninterestIncome'},effects:['eligibility'],kpis,
 validate(line){if(line.addons.length!==Object.keys(q.mix).length)throw Error('Incomplete trust services');}}]])});
}

import {facilities} from './brokerage';
import {wealthLines} from '@denovo/config';
export function registerWealth(bank:BankConfig,chart:ChartOfAccounts){
 const {authority,wealth:q}=bank, team=bank.service.pools.wealth;
 const accounts={cash:bank.coa.roles.cash,claim:authority.books.investment,income:authority.books.pickup};
 const brokerageProducts=['sweep_brokerage','securities_based'];
 const kpis=['accounts','managed','providerAssets','score','income','claim'];
 const macro=['equityReturn','treasury10y'];
 const lines=wealthLines.map(id=>{
  const p=authority.profiles.find(x=>x.id===id);
  if(!p||bank.trust.team.unit!==team.unit||bank.trust.mediaShare+q.mediaShare>1)throw Error('Invalid wealth platform');
  const approvals=p.entity==='bank'?[]:id==='brokerDealer'?['license','finra']:['license'];
  return {schemaVersion:1,id,name:p.note,family:'wealth',entity:p.entity,
   legalGates:approvals.map(value=>({kind:'approval',value,message:id==='brokerDealer'?'FINRA approval and funded net capital required':'Registered subsidiary required'})),approvals,licenses:id==='brokerDealer'?[{name:'FINRA',cost:bank.dealer.filing/100,delayMonths:bank.dealer.membership}]:[],
   recommendation:{note:p.note,...(id==='brokerDealer'?{minAssets:bank.dealer.assets/100}:{})},launchModes:Object.fromEntries(p.modes.map(mode=>[mode,{oneTimeCost:0,delayMonths:mode==='partner'?authority.shortMonths:authority.newMonths,rampMonths:0}])),
   products:id==='networking'?brokerageProducts:id==='brokerDealer'?['sweep_brokerage',bank.dealer.product]:[],accounts,volumeMetric:'clients',revenueModel:{engine:'wealth',params:{blended:q.blended}},staffing:{templateId:'wealth'},
   costs:{fixed:{desk:team.fixed/100},perUnit:{administration:team.each/100},steps:[{trigger:'units',oneTime:0,ongoing:team.step/100}]},
   capital:id==='brokerDealer'?{method:'statutory'}:{method:'rwa',riskWeight:bank.capital.riskWeights.otherAssets},macroFactors:macro.map(variable=>({variable,type:'linear'})),
   synergies:[],addons:id==='networking'||id==='brokerDealer'?facilities.filter(f=>id==='networking'||f!=='credit').map(feature=>({id:feature,name:feature==='annuity'?'28 Licensed annuity desk':feature,prereqs:feature==='margin'?['options']:[],cost:0,delayMonths:bank.brokerage.lead,effects:[{id:feature,value:1}]})):[],kpis,exit:{valuationBasis:'revenue',cycleSensitivity:bank.profit.cycleDiscount}};
 });
 return businessCatalog(lines,bank,chart,{templates:new Map([['wealth',[team.producer,team.support,team.manager]]]),approvals:['license','finra'],macro,
 engines:new Map([['wealth',{family:'wealth',entities:['bank','financial_sub','bhc_sub'],modes:['partner','build','liftout','buy'],metric:'clients',products:[...brokerageProducts,bank.dealer.product],
 accounts:{cash:'asset',claim:'asset',income:'noninterestIncome'},effects:facilities,kpis,
 validate(line){if((line.id==='networking')!==!!line.launchModes.partner)throw Error('Invalid provider route');}}]])});
}

import {agencyLines} from '@denovo/config';
export function registerAgency(bank:BankConfig,chart:ChartOfAccounts){
 const {authority,agency:q}=bank, team=bank.service.pools.insurance;
 const kpis=['accounts','premium','placed','score','income','claim','renewals'];
 const lines=agencyLines.map(id=>{
  const p=authority.profiles.find(x=>x.id===id);
  if(!p)throw Error('Missing agency authority');
  return {schemaVersion:1,id,name:p.note,family:'insurance',entity:p.entity,
   legalGates:[],approvals:['license'],licenses:[{name:'Home producer class',cost:q.filing,delayMonths:authority.licenseMonths}],
   recommendation:{note:p.note},launchModes:Object.fromEntries(p.modes.map(mode=>[mode,{oneTimeCost:0,delayMonths:mode==='partner'?authority.shortMonths:authority.newMonths,rampMonths:0}])),
   products:[],accounts:{claim:authority.books.investment,income:authority.books.pickup},volumeMetric:'policies',revenueModel:{engine:'insurance',params:{blended:q.blended}},staffing:{templateId:'insurance'},
   costs:{fixed:{desk:team.fixed/100,controls:q.oversight/100},perUnit:{service:team.each/100},steps:[{trigger:'units',oneTime:0,ongoing:team.step/100}]},
   capital:{method:'rwa',riskWeight:bank.capital.riskWeights.otherAssets},macroFactors:[],
   synergies:[],addons:[],kpis,exit:{valuationBasis:'revenue',cycleSensitivity:bank.profit.cycleDiscount}};
 });
 return businessCatalog(lines,bank,chart,{templates:new Map([['insurance',[team.producer,team.support,team.manager]]]),approvals:['license'],macro:[],
 engines:new Map([['insurance',{family:'insurance',entities:['bank','bhc_sub','fhc_sub'],modes:['partner','build','liftout','buy'],metric:'policies',products:[],
 accounts:{claim:'asset',income:'noninterestIncome'},effects:[],kpis,
 validate(line){if((line.id==='protection'&&line.entity!=='bank')||(line.id==='limitedAgency'&&line.entity!=='bhc_sub'))throw Error('Invalid insurance owner');}}]])});
}

export function registerEquipment(bank:BankConfig,chart:ChartOfAccounts){
 const q=bank.equipment;
 const p=bank.loanProducts.find(x=>x.id==='equipment_lease');
 if(!p||p.rate.type!=='fixed'||p.riskWeight!==1||p.ledger.balance!=='1471'||p.ledger.interestIncome!=='4150')throw Error('Invalid lease product');
 const products=[p.id],kpis=['utilization','residual','investment','yield','loss'];
 const lines=['equipment','leasing','leasingCompany'].map((id,i)=>{
  const a=bank.authority.profiles.find(x=>x.id===id);
  if(!a||a.entity!==['bank','bank_sub','bhc_sub'][i])throw Error('Invalid lease owner');
  return {schemaVersion:1,id,name:a.note,family:'equipment',entity:a.entity,legalGates:[],approvals:[],licenses:[],
   recommendation:{minAssets:q.scale/100,note:a.note},
   launchModes:Object.fromEntries(a.modes.map(mode=>[mode,{oneTimeCost:0,delayMonths:mode==='partner'?bank.authority.shortMonths:bank.authority.newMonths,rampMonths:0}])),
   products,accounts:p.ledger,volumeMetric:'loans',revenueModel:{engine:'equipment',params:{vendor:q.vendorFee}},staffing:{templateId:'equipment'},
   costs:{fixed:{desk:q.platform/100},perUnit:{service:q.service/100},steps:[{trigger:'files',oneTime:0,ongoing:q.supportCost/100}]},
   capital:{method:'rwa',riskWeight:p.riskWeight},macroFactors:[],synergies:[],addons:[],kpis,
   exit:{valuationBasis:'book',cycleSensitivity:bank.profit.cycleDiscount}};
 });
 return businessCatalog(lines,bank,chart,{templates:new Map([['equipment',['relationshipSupport','opsSpecialist']]]),approvals:[],macro:[],
 engines:new Map([['equipment',{family:'equipment',entities:['bank','bank_sub','bhc_sub'],modes:['partner','build','liftout','buy'],metric:'loans',products,
 accounts:{balance:'asset',interestIncome:'interestIncome'},effects:[],kpis,validate(line){if(line.products[0]!==p.id)throw Error('Missing equipment product');}}]])});
}

export function registerCorrespondent(bank: BankConfig, chart: ChartOfAccounts) {
  const id='correspondent_banking', q=bank.correspondent, team=bank.service.pools.correspondent;
  const a=bank.authority.profiles.find(x=>x.id===id);
  const loan=bank.loanProducts.find(x=>x.id==='loans_to_depositories');
  const dep=bank.depositProducts.find(x=>x.id==='correspondent_due_to');
  if(!a||a.entity!=='bank'||!loan||loan.rate.type!=='floating'||loan.rate.benchmark!=='fedFunds'||
    loan.riskWeight!==q.weight||!dep||dep.source!=='correspondent'||!dep.ledger.interestExpense||
    [loan,dep].some(p=>p.offered.through!=='business'||p.offered.business!==id))throw Error('Invalid correspondent products');
  const products=[loan.id,dep.id], kpis=['respondents','transactions','withdrawals','undrawn','availability'];
  const accounts={...loan.ledger,dueTo:dep.ledger.balance,expense:dep.ledger.interestExpense,
    dueFrom:q.asset,interest:q.income,service:bank.authority.books.pickup};
  return businessCatalog([{schemaVersion:1,id,name:a.note,family:'correspondent',entity:'bank',legalGates:[],approvals:[],licenses:[],
    recommendation:{minAssets:q.scale/100,note:a.note},
    launchModes:Object.fromEntries(a.modes.map(mode=>[mode,{oneTimeCost:0,delayMonths:mode==='partner'?bank.authority.shortMonths:bank.authority.newMonths,rampMonths:0}])),
    products,accounts,volumeMetric:'clients',revenueModel:{engine:'interbank',params:{usage:q.usage}},staffing:{templateId:id},
    costs:{fixed:{desk:team.fixed/100},perUnit:{service:team.each/100},steps:[{trigger:'clients',oneTime:0,ongoing:team.step/100}]},
    capital:{method:'rwa',riskWeight:q.weight},macroFactors:[],synergies:[],addons:[],kpis,
    exit:{valuationBasis:'book',cycleSensitivity:bank.profit.cycleDiscount}}],
    bank,chart,{templates:new Map([[id,[team.producer,team.support,team.manager]]]),approvals:[],macro:[],
      engines:new Map([['interbank',{family:'correspondent',entities:['bank'],modes:['partner','build','liftout','buy'],metric:'clients',products,
        accounts:{balance:'asset',interestIncome:'interestIncome',dueTo:'liability',expense:'interestExpense',dueFrom:'asset',interest:'interestIncome',service:'noninterestIncome'},
        effects:[],kpis,validate(line){if(line.products.length!==2)throw Error('Incomplete domestic bank products');}}]])});
}

export function registerWarehouse(bank: BankConfig, chart: ChartOfAccounts) {
  const id='warehouse_lending', q=bank.warehouse, team=bank.service.pools.warehouse;
  const a=bank.authority.profiles.find(x=>x.id===id);
  const loan=bank.loanProducts.find(x=>x.id==='ndfi_warehouse');
  if(!a||a.entity!=='bank'||!loan||loan.rate.type!=='floating'||loan.rate.benchmark!=='sofr'||
    loan.term.months!==3||loan.riskWeight!==1||loan.collateral!=='closedMortgages'||
    loan.ledger.balance!=='1473'||loan.ledger.interestIncome!=='4140'||loan.callReport.rcLine!=='RC-C 9.a'||
    loan.callReport.y9cLine!=='HC-C 9.a'||loan.offered.through!=='business'||loan.offered.business!==id)
    throw Error('Invalid warehouse product');
  const products=[loan.id], kpis=['commitments','eligible','haircut','days','drawn','unused','deficiency'];
  return businessCatalog([{schemaVersion:1,id,name:a.note,family:'warehouse',entity:'bank',legalGates:[],approvals:[],licenses:[],
    recommendation:{minAssets:q.scale/100,note:a.note},
    launchModes:Object.fromEntries(a.modes.map(mode=>[mode,{oneTimeCost:0,delayMonths:mode==='partner'?bank.authority.shortMonths:bank.authority.newMonths,rampMonths:0}])),
    products,accounts:loan.ledger,volumeMetric:'clients',revenueModel:{engine:'warehouse',params:{advance:q.advance}},staffing:{templateId:id},
    costs:{fixed:{desk:team.fixed/100},perUnit:{service:team.each/100},steps:[{trigger:'clients',oneTime:0,ongoing:team.step/100}]},
    capital:{method:'rwa',riskWeight:loan.riskWeight},macroFactors:[],synergies:[],addons:[],kpis,
    exit:{valuationBasis:'book',cycleSensitivity:bank.profit.cycleDiscount}}],
    bank,chart,{templates:new Map([[id,[team.producer,team.support,team.manager]]]),approvals:[],macro:[],
      engines:new Map([['warehouse',{family:'warehouse',entities:['bank'],modes:['partner','build','liftout','buy'],metric:'clients',products,
        accounts:{balance:'asset',interestIncome:'interestIncome'},effects:[],kpis,
        validate(line){if(line.products.length!==1)throw Error('Incomplete warehouse product');}}]])});
}

export function registerAbl(bank: BankConfig, chart: ChartOfAccounts) {
  const id='abl', q=bank.abl, team=bank.service.pools.abl;
  const a=bank.authority.profiles.find(x=>x.id===id);
  const loan=bank.loanProducts.find(x=>x.id==='abl');
  if(!a||a.entity!=='bank'||!loan||loan.rate.type!=='floating'||loan.rate.benchmark!=='sofr'||
    loan.term.months!==36||loan.term.ioMonths!==36||loan.term.amortMonths!==60||!loan.term.balloon||loan.riskWeight!==1||loan.collateral!=='borrowingBase'||
    loan.ledger.balance!=='1423'||loan.ledger.interestIncome!=='4120'||loan.callReport.rcLine!=='RC-C 4'||
    loan.callReport.y9cLine!=='HC-C 4'||loan.offered.through!=='business'||loan.offered.business!==id)
    throw Error('Invalid abl product');
  const products=[loan.id], kpis=['commitments','eligible','dilution','audits','drawn','unused','deficiency'];
  return businessCatalog([{schemaVersion:1,id,name:a.note,family:'abl',entity:'bank',legalGates:[],approvals:[],licenses:[],
    recommendation:{minAssets:q.scale/100,note:a.note},
    launchModes:Object.fromEntries(a.modes.map(mode=>[mode,{oneTimeCost:0,delayMonths:mode==='partner'?bank.authority.shortMonths:bank.authority.newMonths,rampMonths:0}])),
    products,accounts:loan.ledger,volumeMetric:'clients',revenueModel:{engine:'abl',params:{receivable:q.receivable,inventory:q.inventory}},staffing:{templateId:id},
    costs:{fixed:{desk:team.fixed/100},perUnit:{service:team.each/100},steps:[{trigger:'clients',oneTime:0,ongoing:team.step/100}]},
    capital:{method:'rwa',riskWeight:loan.riskWeight},macroFactors:[],synergies:[],addons:[],kpis,
    exit:{valuationBasis:'book',cycleSensitivity:bank.profit.cycleDiscount}}],
    bank,chart,{templates:new Map([[id,[team.producer,team.support,team.manager]]]),approvals:[],macro:[],
      engines:new Map([['abl',{family:'abl',entities:['bank'],modes:['partner','build','liftout','buy'],metric:'clients',products,
        accounts:{balance:'asset',interestIncome:'interestIncome'},effects:[],kpis,
        validate(line){if(line.products.length!==1)throw Error('Incomplete abl product');}}]])});
}

export function registerNdfi(bank: BankConfig, chart: ChartOfAccounts) {
  const id='fund_finance', q=bank.ndfi, team=bank.service.pools.ndfi;
  const a=bank.authority.profiles.find(x=>x.id===id);
  const loan=bank.loanProducts.find(x=>x.id==='ndfi_fund_finance');
  if(!a||a.entity!=='bank'||!loan||loan.rate.type!=='floating'||loan.rate.benchmark!=='sofr'||
    loan.term.months!==24||loan.term.ioMonths!==24||loan.term.amortMonths!==60||!loan.term.balloon||loan.riskWeight!==1||loan.collateral!=='capitalCommitments'||
    loan.ledger.balance!=='1474'||loan.ledger.interestIncome!=='4140'||loan.callReport.rcLine!=='RC-C 9.a'||
    loan.callReport.y9cLine!=='HC-C 9.a'||loan.offered.through!=='business'||loan.offered.business!==id)
    throw Error('Invalid ndfi product');
  const products=[loan.id], kpis=['commitments','eligible','calls','collections','drawn','unused','deficiency'];
  return businessCatalog([{schemaVersion:1,id,name:a.note,family:'ndfi',entity:'bank',legalGates:[],approvals:[],licenses:[],
    recommendation:{minAssets:q.scale/100,note:a.note},
    launchModes:Object.fromEntries(a.modes.map(mode=>[mode,{oneTimeCost:0,delayMonths:mode==='partner'?bank.authority.shortMonths:bank.authority.newMonths,rampMonths:0}])),
    products,accounts:loan.ledger,volumeMetric:'clients',revenueModel:{engine:'ndfi',params:{advance:q.advance}},staffing:{templateId:id},
    costs:{fixed:{desk:team.fixed/100},perUnit:{service:team.each/100},steps:[{trigger:'clients',oneTime:0,ongoing:team.step/100}]},
    capital:{method:'rwa',riskWeight:loan.riskWeight},macroFactors:[],synergies:[],addons:[],kpis,
    exit:{valuationBasis:'book',cycleSensitivity:bank.profit.cycleDiscount}}],
    bank,chart,{templates:new Map([[id,[team.producer,team.support,team.manager]]]),approvals:[],macro:[],
      engines:new Map([['ndfi',{family:'ndfi',entities:['bank'],modes:['partner','build','liftout','buy'],metric:'clients',products,
        accounts:{balance:'asset',interestIncome:'interestIncome'},effects:[],kpis,
        validate(line){if(line.products.length!==1)throw Error('Incomplete ndfi product');}}]])});
}

export function registerPrograms(bank:BankConfig,chart:ChartOfAccounts){
  const team=bank.service.pools.programs;
  return ['baas_sponsor','prepaid_payroll','hsa_custodian'].map(id=>{
    const hsa=id==='hsa_custodian', a=bank.authority.profiles.find(x=>x.id===id);
    const p=bank.depositProducts.find(x=>x.id===(hsa?'hsa':'baas_program'));
    if(!a||!p||p.offered.through!=='business'||p.offered.business!==(hsa?id:'baas_sponsor')||
       p.source!==(hsa?'customers':'program')||p.type!==(hsa?'savings':'nib')||
       p.callReport.rcELine!==(hsa?'RC-E M.2.a.(2)':'RC-E 7')||
       p.ledger.balance!==(hsa?'2130':'2110')||p.ledger.interestExpense!==(hsa?'5120':undefined))
      throw Error('Invalid custody product');
    const products=[p.id],kpis=['registered','funded','active','insured','brokered','settlement'];
    const accounts:Record<string,AccountClass>={balance:'liability',fees:'noninterestIncome'};
    if(hsa)accounts.interestExpense='interestExpense';
    return businessCatalog([{schemaVersion:1,id,name:a.note,family:'programs',entity:'bank',legalGates:[],approvals:[],licenses:[],
      recommendation:{...(id==='baas_sponsor'?{minAssets:bank.baas.assets/100}:{minCustomers:bank.baas.accounts}),note:a.note},
      launchModes:Object.fromEntries(a.modes.map(mode=>[mode,{oneTimeCost:0,delayMonths:hsa||mode==='partner'?bank.authority.shortMonths:bank.authority.newMonths,rampMonths:0}])),
      products,accounts:{...p.ledger,fees:bank.authority.books.pickup},volumeMetric:'accounts',revenueModel:{engine:'programs',params:{}},staffing:{templateId:id},
      costs:{fixed:{desk:team.fixed/100},perUnit:{service:team.each/100},steps:[{trigger:'accounts',oneTime:0,ongoing:team.step/100}]},
      capital:{method:'none'},macroFactors:[],synergies:[],addons:[],kpis,
      exit:{valuationBasis:'revenue',cycleSensitivity:bank.profit.cycleDiscount}}],
      bank,chart,{templates:new Map([[id,[team.producer,team.support,team.manager]]]),approvals:[],macro:[],
        engines:new Map([['programs',{family:'programs',entities:['bank'],modes:a.modes,metric:'accounts',products,
          accounts,effects:[],kpis,validate(line){if(line.products.length!==1)throw Error('Missing program deposit');}}]])});
  });
}

/** Catalog 4. The common merchant pool is annual dollars. Gates attach
 * to the signed operating model, independently of the legal owner. */
export function registerMerchants(bank:BankConfig,chart:ChartOfAccounts){
  const team=bank.service.pools.merchant;
  const products=['dda_business'],kpis=['active','volume','charges','net','reserve','chargebacks'];
  const accounts={cash:bank.coa.roles.cash,restricted:bank.authority.books.investment,
    obligation:bank.coa.roles.accruedExpenses,income:bank.authority.books.pickup};
  const lines=['merchant','merchantSub','merchantCompany'].map(id=>{
    const p=bank.authority.profiles.find(p=>p.id===id);
    if(!p)throw Error('Missing merchant route');
    return {schemaVersion:1,id,name:p.note,family:'merchant',entity:p.entity,legalGates:[],approvals:[],licenses:[],
      recommendation:{note:p.note},launchModes:Object.fromEntries(p.modes.map(mode=>[mode,{oneTimeCost:0,
        delayMonths:mode==='partner'?bank.authority.shortMonths:bank.authority.newMonths,rampMonths:0}])),
      products,accounts,volumeMetric:'dollars',revenueModel:{engine:'merchant',params:{reference:bank.merchant.reference}},
      staffing:{templateId:'merchant'},costs:{fixed:{desk:team.fixed/100},perUnit:{file:team.each/100},
        steps:[{trigger:'accounts',oneTime:0,ongoing:team.step/100}]},
      capital:{method:'rwa',riskWeight:bank.capital.riskWeights.otherAssets},macroFactors:[],synergies:[],addons:[],kpis,
      exit:{valuationBasis:'revenue',cycleSensitivity:bank.profit.cycleDiscount}};
  });
  return businessCatalog(lines,bank,chart,{templates:new Map([['merchant',[team.producer,team.manager,team.support]]]),
    approvals:[],macro:[],engines:new Map([['merchant',{family:'merchant',entities:['bank','bank_sub','bhc_sub'],
      modes:['partner','build','liftout','buy'],metric:'dollars',products,
      accounts:{cash:'asset',restricted:'asset',obligation:'liability',income:'noninterestIncome'},effects:[],kpis,
      validate(line){
        if(line.accounts.income!=='7190'||!bank.depositProducts.find(d=>d.id==='dda_business')?.segments.includes('commercial'))
          throw Error('Missing merchant income or operating account');
      }}]])});
}

import {pools} from './trust-pool';
import {absLines} from '@denovo/config';
export function registerTrustPools(bank:BankConfig,chart:ChartOfAccounts){
 const q=bank.securitization,products=Object.keys(pools),kpis=['volume','proceeds','retention','loss','rwa'];
 const accounts={cash:bank.coa.roles.cash,notes:'1340',financing:'2235',income:'7185'};
 const lines=absLines.map(id=>{
  const p=bank.authority.profiles.find(p=>p.id===id);
  if(!p)throw Error('Missing securitization authority');
  return {schemaVersion:1,id,name:p.note,family:'securitization',entity:p.entity,legalGates:[],approvals:[],licenses:[],
   recommendation:{note:p.note},launchModes:Object.fromEntries(p.modes.map(mode=>[mode,{oneTimeCost:0,
   delayMonths:mode==='partner'?bank.authority.shortMonths:bank.authority.newMonths,rampMonths:0}])),
   products,accounts,volumeMetric:'dollars',revenueModel:{engine:'securitization',params:{minimum:q.minimum}},
   staffing:{templateId:'placement'},costs:{fixed:{desk:q.fixed/100},perUnit:{trust:q.monitor/100},
   steps:[{trigger:'accounts',oneTime:0,ongoing:q.step/100}]},capital:{method:'rwa',riskWeight:q.floor},
   macroFactors:[],synergies:[],addons:[],kpis,exit:{valuationBasis:'revenue',cycleSensitivity:bank.profit.cycleDiscount}};
 });
 return businessCatalog(lines,bank,chart,{templates:new Map([['placement',['financeOfficer','opsSpecialist']]]),
  approvals:[],macro:[],engines:new Map([['securitization',{family:'securitization',entities:['bank','bank_sub'],
  modes:['partner','build','liftout','buy'],metric:'dollars',products,accounts:{cash:'asset',notes:'asset',financing:'liability',income:'noninterestIncome'},
  effects:[],kpis,validate(line){if(line.accounts.income!=='7185')throw Error('Expected RI 5.g');}}]])});
}
import {swapLines} from '@denovo/config';
export function registerSwaps(bank:BankConfig,chart:ChartOfAccounts){
 const q=bank.swaps,products=q.products,kpis=['volume','margin','exposure','loss','rwa'];
 const accounts={cash:bank.coa.roles.cash,marks:'1345',posted:'1645',owed:'2375',income:'7186'};
 const lines=swapLines.map(id=>{
  const p=bank.authority.profiles.find(p=>p.id===id);
  if(!p)throw Error('Missing swaps authority');
  return {schemaVersion:1,id,name:p.note,family:'swaps',entity:p.entity,legalGates:[],approvals:[],licenses:[],
   recommendation:{note:p.note},launchModes:Object.fromEntries(p.modes.map(mode=>[mode,{oneTimeCost:0,
   delayMonths:mode==='partner'?bank.authority.shortMonths:bank.authority.newMonths,rampMonths:0}])),
   products,accounts,volumeMetric:'dollars',revenueModel:{engine:'swaps',params:{initial:q.initial}},
   staffing:{templateId:'execution'},costs:{fixed:{desk:q.platform/100},perUnit:{swap:q.monitor/100},
   steps:[{trigger:'accounts',oneTime:0,ongoing:q.step/100}]},capital:{method:'rwa',riskWeight:q.creditWeight},
   macroFactors:[],synergies:[],addons:[],kpis,exit:{valuationBasis:'revenue',cycleSensitivity:bank.profit.cycleDiscount}};
 });
 return businessCatalog(lines,bank,chart,{templates:new Map([['execution',['financeOfficer','opsSpecialist']]]),
  approvals:[],macro:[],engines:new Map([['swaps',{family:'swaps',entities:['bank','bank_sub'],
  modes:['partner','build','liftout','buy'],metric:'dollars',products,accounts:{cash:'asset',marks:'asset',posted:'asset',owed:'liability',income:'noninterestIncome'},
  effects:[],kpis,validate(line){if(line.accounts.income!=='7186')throw Error('Expected RI 5.l');}}]])});
}
import {syndicationLines} from '@denovo/config';
/** Catalog 20. The desk leads and services; the credit it keeps stays with the loan products. Size is advice. */
export function registerSyndications(bank:BankConfig,chart:ChartOfAccounts){
 const q=bank.syndications,products=q.products,kpis=['placed','fee','stock','retained','loss'];
 const roles=bank.coa.roles;
 const accounts={cash:roles.cash,custody:'2377',fees:'7187',servicing:roles.loanServicingFees};
 const lines=syndicationLines.map(id=>{
  const p=bank.authority.profiles.find(p=>p.id===id);
  if(!p)throw Error('Missing syndications authority');
  return {schemaVersion:1,id,name:'Loan syndications and participations',family:'syndications',entity:p.entity,legalGates:[],approvals:[],licenses:[],
   recommendation:{minAssets:q.advice/100,note:p.note},launchModes:Object.fromEntries(p.modes.map(mode=>[mode,{oneTimeCost:0,
   delayMonths:mode==='partner'?bank.authority.shortMonths:bank.authority.newMonths,rampMonths:0}])),
   products,accounts,volumeMetric:'dollars',revenueModel:{engine:'syndications',params:{fee:q.fees[1],servicing:bank.sales.participations.servicingFee}},
   staffing:{templateId:'agency'},costs:{fixed:{desk:q.platform/100},perUnit:{credit:q.administer/100},
   steps:[{trigger:'accounts',oneTime:0,ongoing:q.step/100}]},capital:{method:'rwa',riskWeight:1},
   macroFactors:[],synergies:[],addons:[],kpis,exit:{valuationBasis:'revenue',cycleSensitivity:bank.profit.cycleDiscount}};
 });
 return businessCatalog(lines,bank,chart,{templates:new Map([['agency',['commercialLender','creditAnalyst','opsSpecialist']]]),
  approvals:[],macro:[],engines:new Map([['syndications',{family:'syndications',entities:['bank'],
  modes:['partner','build','liftout','buy'],metric:'dollars',products,accounts:{cash:'asset',custody:'liability',fees:'noninterestIncome',servicing:'noninterestIncome'},
  effects:[],kpis,validate(line){
   if(line.accounts.fees!=='7187'||bank.coa.accounts.find(a=>a.code==='7187')?.callReport?.line!=='RI 5.l')throw Error('Expected RI 5.l');
   // The purchase rule's bounds name levels of looking and credit tiers the game has, the house's own inside what a policy may do.
   const looks=bank.programs.participations.diligence,levels=looks.map(x=>x.id),buy=q.purchase;
   const least=levels.indexOf(buy.diligence.least),standard=levels.indexOf(buy.diligence.standard);
   if(least<0||standard<least||buy.grade.most>=bank.tiers.labels.length)throw Error('Unsupported purchase rule bounds');
   // The rule reads a level's place in the list as how hard it looks: each level must find at least as much as the one before it.
   if(looks.some((x,k)=>k>0&&x.catches<Number(looks[k-1]?.catches)))throw Error('Levels of looking must be listed from the lightest to the hardest');
   for(const id of line.products){
    const p=bank.loanProducts.find(x=>x.id===id);
    // A led credit is repaid by level payments and recovered from collateral: nothing drawn later, no pooled collections.
    if(!p||!bank.material.sizes[id]||p.credit.line!==undefined||p.credit.draw!==undefined||(p.term.ioMonths??0)!==0||
      bank.credit.delinquency[p.credit.delinquencyModel]?.recovery!=='collateral')throw Error('Unsupported syndicated product '+id);
   }
  }}]])});
}
import {bankingLine,municipalLines} from '@denovo/config';
/** Catalog 33. A desk of its own registration sells clients' municipal issues; the class of the bank's own bonds prices and weighs them. Size is advice. */
export function registerUnderwriters(bank:BankConfig,chart:ChartOfAccounts){
 const q=bank.capitalMarkets,products=Object.values(q.securities),kpis=['mandates','underwritten','fee','inventory','loss'];
 const accounts={cash:bank.coa.roles.cash,inventory:'1350',fees:'7188',gains:'7189',coupons:'4227'};
 const lines=municipalLines.map(id=>{
  const p=bank.authority.profiles.find(p=>p.id===id);
  if(!p||p.power!=='registered')throw Error('Missing municipal dealer registration');
  return {schemaVersion:1,id,name:'Municipal underwriting',family:'capitalMarkets',entity:p.entity,
   legalGates:[{kind:'license',value:'municipal',message:'Municipal securities dealer registration required'}],approvals:[],
   licenses:[{name:'municipal',cost:q.filing/100,delayMonths:q.registration}],
   recommendation:{minAssets:q.advice/100,note:p.note},launchModes:Object.fromEntries(p.modes.map(mode=>[mode,{oneTimeCost:0,
   delayMonths:mode==='partner'?bank.authority.shortMonths:bank.authority.newMonths,rampMonths:0}])),
   products,accounts,volumeMetric:'dollars',revenueModel:{engine:'capitalMarkets',params:{payout:q.payout,placed:q.distribution.placed}},
   staffing:{templateId:'underwriting'},costs:{fixed:{desk:q.platform/100},perUnit:{position:q.monitor/100},steps:[]},
   capital:{method:'rwa',riskWeight:bank.securities.classes.find(x=>x.id===q.securities.go)?.riskWeight??1},
   macroFactors:[],synergies:[],addons:[],kpis,exit:{valuationBasis:'revenue',cycleSensitivity:bank.profit.cycleDiscount}};
 });
 return [...businessCatalog(lines,bank,chart,{templates:new Map([['underwriting',['financeOfficer','opsSpecialist']]]),
  approvals:[],macro:[],engines:new Map([['capitalMarkets',{family:'capitalMarkets',entities:['bank','bhc_sub'],
  modes:['partner','build','liftout','buy'],metric:'dollars',products,accounts:{cash:'asset',inventory:'asset',fees:'noninterestIncome',gains:'noninterestIncome',coupons:'interestIncome'},
  effects:[],kpis,validate(line){
   const at=(code:string)=>bank.coa.accounts.find(a=>a.code===code)?.callReport?.line;
   if(at(String(line.accounts.fees))!=='RI 5.d.(2)'||at(String(line.accounts.inventory))!=='RC 5')throw Error('Expected RI 5.d.(2) and RC 5');
   for(const id of line.products){
    const x=bank.securities.classes.find(x=>x.id===id);
    if(!x||x.sector!=='municipal'||x.tax==='taxable'||q.flow.months.some(n=>n<x.minMaturityMonths||n>x.maxMaturityMonths))throw Error('Unsupported municipal class '+id);
   }
  }}]])}),...investmentBank(bank,chart)];
}
/** Catalog 32. A broker-dealer of a financial holding company underwrites bonds and shares, places debt as agent and advises on sales of companies. Size is advice. */
function investmentBank(bank:BankConfig,chart:ChartOfAccounts){
 const q=bank.investmentBank,products=[q.bond],kpis=['mandates','underwritten','placed','advised','fee','inventory','loss','netCapital'];
 const p=bank.authority.profiles.find(p=>p.id===bankingLine),accounts={cash:bank.coa.roles.cash,inventory:'1350',fees:'7188',gains:'7189',coupons:'4228'};
 if(!p||p.power!=='registered'||p.entity!=='fhc_sub')throw Error('Missing broker-dealer registration');
 return businessCatalog([{schemaVersion:1,id:p.id,name:'Investment banking',family:'capitalMarkets',entity:p.entity,
  legalGates:[{kind:'structure',value:'fhc',message:'Financial holding company required'},{kind:'license',value:'finra',message:'Broker-dealer registration required'}],approvals:[],
  licenses:[{name:'finra',cost:bank.dealer.filing/100,delayMonths:bank.dealer.membership}],
  recommendation:{minAssets:q.advice/100,note:p.note},launchModes:Object.fromEntries(p.modes.map(mode=>[mode,{oneTimeCost:0,
  delayMonths:mode==='partner'?bank.authority.shortMonths:bank.authority.newMonths,rampMonths:0}])),
  products,accounts,volumeMetric:'dollars',revenueModel:{engine:'investmentBanking',params:{payout:q.payout,completion:q.completion.likely}},
  staffing:{templateId:'banking'},costs:{fixed:{desk:q.platform/100},perUnit:{position:q.monitor/100},steps:[]},capital:{method:'statutory'},
  macroFactors:[],synergies:[],addons:[],kpis,exit:{valuationBasis:'revenue',cycleSensitivity:bank.profit.cycleDiscount}}],bank,chart,{
  templates:new Map([['banking',['financeOfficer','opsSpecialist']]]),approvals:[],macro:[],engines:new Map([['investmentBanking',{family:'capitalMarkets',entities:['fhc_sub'],
  modes:['partner','build','liftout','buy'],metric:'dollars',products,accounts:{cash:'asset',inventory:'asset',fees:'noninterestIncome',gains:'noninterestIncome',coupons:'interestIncome'},
  effects:[],kpis,validate(line){
   const x=bank.securities.classes.find(x=>x.id===q.bond),at=(code:string)=>bank.coa.accounts.find(a=>a.code===code)?.callReport?.line;
   if(at(String(line.accounts.fees))!=='RI 5.d.(2)'||at(String(line.accounts.coupons))!=='RI 1.e')throw Error('Expected RI 5.d.(2) and RI 1.e');
   if(!x||x.sector!=='corporate'||x.tax!=='taxable'||q.flow.kinds.some(k=>k.kind==='underwriting'&&k.security==='corporate'&&k.months.some(n=>n<x.minMaturityMonths||n>x.maxMaturityMonths)))throw Error('Unsupported corporate class '+q.bond);
  }}]])});
}
import {insurerLine} from '@denovo/config';
/** Catalog 31. An insurer of a financial holding company, licensed by its home state and held to statutory capital. Its scale is advice in words: no number is invented for it. */
export function registerInsurers(bank:BankConfig,chart:ChartOfAccounts){
 const q=bank.insurer,p=bank.authority.profiles.find(p=>p.id===insurerLine),kpis=['policies','earned','lossRatio','expenseRatio','combinedRatio','surplus','statutory'];
 if(!p||p.power!=='insurance'||p.entity!=='fhc_sub')throw Error('Missing insurer authority');
 // A bond's yield is read from the Treasury's curve and the credit spread of its month alone, and its interest has an account of its own.
 const bonds=Object.values(q.float.classes).map(id=>bank.securities.classes.find(x=>x.id===id));
 if(bonds.some(x=>!x||x.pool||x.yield.benchmark||x.tax!=='taxable')||bonds[0]?.interestIncome===bonds[1]?.interestIncome)throw Error('Invalid classes of an insurer’s bonds');
 const accounts={cash:bank.coa.roles.cash,bonds:bank.securities.ledger.availableForSale,recoverable:INSURANCE.recoverable,ceded:INSURANCE.ceded,borne:INSURANCE.borne,unearned:INSURANCE.unearned,reserves:INSURANCE.reserves,earned:INSURANCE.earned,claims:INSURANCE.claims,commissions:INSURANCE.commissions};
 return businessCatalog([{schemaVersion:1,id:p.id,name:'Insurance underwriting',family:'insurer',entity:p.entity,
  legalGates:[{kind:'structure',value:'fhc',message:'Financial holding company required'},{kind:'license',value:'insurance',message:'State insurance license and statutory capital required'}],approvals:[],
  licenses:[{name:'insurance',cost:q.license.filing/100,delayMonths:q.license.months}],
  recommendation:{note:p.note},launchModes:Object.fromEntries(p.modes.map(mode=>[mode,{oneTimeCost:0,
  delayMonths:mode==='partner'?bank.authority.shortMonths:bank.authority.newMonths,rampMonths:0}])),
  products:[],accounts,volumeMetric:'policies',revenueModel:{engine:'insurer',params:{}},
  staffing:{templateId:'insurer'},costs:{fixed:{platform:q.platform.own/100},perUnit:{},steps:[]},capital:{method:'statutory'},
  macroFactors:[],synergies:[],addons:[],kpis,exit:{valuationBasis:'book',cycleSensitivity:bank.profit.cycleDiscount}}],bank,chart,{
  templates:new Map([['insurer',['riskOfficer','opsSpecialist']]]),approvals:[],macro:[],engines:new Map([['insurer',{family:'insurer',entities:['fhc_sub'],
  modes:['partner','build','liftout','buy'],metric:'policies',products:[],
  accounts:{cash:'asset',bonds:'asset',recoverable:'asset',ceded:'noninterestIncome',borne:'noninterestExpense',unearned:'liability',reserves:'liability',earned:'noninterestIncome',claims:'noninterestExpense',commissions:'noninterestExpense'},
  effects:[],kpis,validate(line){
   const at=(code:string)=>bank.coa.accounts.find(a=>a.code===code)?.y9c?.line;
   if(at(String(line.accounts.earned))!=='HI 5.d.(4)'||at(String(line.accounts.claims))!=='HI 7.d')throw Error('Expected HI 5.d.(4) and HI 7.d');
  }}]])});
}
import {communityLines} from '@denovo/config';
/** Catalog 37. Loans to community development funds and deposits at community development banks, at the bank or in a corporation. Any scale. The public welfare limit is the one legal gate, and it is the bank's. */
export function registerCommunity(bank:BankConfig,chart:ChartOfAccounts){
 const q=bank.community,kpis=['held','promised','yield','lossRate','toLimit'],accounts={cash:bank.coa.roles.cash,...q.accounts,allowance:bank.coa.roles.allowance};
 const lines=communityLines.map(id=>{
  const p=bank.authority.profiles.find(p=>p.id===id);
  if(!p||p.power!=='ordinary')throw Error('Missing community development authority');
  return {schemaVersion:1,id,name:'Community development',family:'community',entity:p.entity,
   legalGates:p.entity==='bhc_sub'?[]:[{kind:'structure',value:'publicWelfare',message:'Public welfare investments within '+Math.round(100*q.limit)+'% of capital and surplus'}],approvals:[],licenses:[],
   recommendation:{note:p.note},launchModes:Object.fromEntries(p.modes.map(mode=>[mode,{oneTimeCost:0,
   delayMonths:mode==='partner'?bank.authority.shortMonths:bank.authority.newMonths,rampMonths:0}])),
   products:[],accounts,volumeMetric:'dollars',revenueModel:{engine:'community',params:{limit:q.limit}},
   staffing:{templateId:'community'},costs:{fixed:{desk:q.platform.own/100},perUnit:{holding:q.monitor/100},steps:[]},
   capital:{method:'rwa',riskWeight:1},macroFactors:[],synergies:[],addons:[],kpis,exit:{valuationBasis:'book',cycleSensitivity:bank.profit.cycleDiscount}};
 });
 return businessCatalog(lines,bank,chart,{templates:new Map([['community',['financeOfficer','opsSpecialist']]]),approvals:[],macro:[],engines:new Map([['community',{family:'community',
  entities:['bank','bank_sub','bhc_sub'],modes:['partner','build','liftout','buy'],metric:'dollars',products:[],
  accounts:{cash:'asset',loans:'asset',deposits:'asset',funds:'asset',allowance:'asset',loanInterest:'interestIncome',depositInterest:'interestIncome',impairment:'noninterestExpense',amortization:'incomeTax'},effects:[],kpis,validate(line){
   const at=(code:string)=>bank.coa.accounts.find(a=>a.code===code)?.callReport?.line;
   if(at(String(line.accounts.loans))!=='RC 4.b'||at(String(line.accounts.deposits))!=='RC 1.b'||at(String(line.accounts.funds))!=='RC 11'||at(String(line.accounts.loanInterest))!=='RI 1.a.(6)'||at(String(line.accounts.depositInterest))!=='RI 1.c')throw Error('Expected RC 4.b, RC 1.b, RC 11, RI 1.a.(6) and RI 1.c');
  }}]])});
}
import {settlementLine,titleCompanyLines,titleLine} from '@denovo/config';
/** Catalog 38. Closings of the bank's own home loans, with an outside title insurer's policies where a financial holding company owns the company. "Mortgage scale" is advice in words: no number is invented for it. */
export function registerTitleCompanies(bank:BankConfig,chart:ChartOfAccounts){
 const q=bank.titleCompany,books=bank.authority.books,kpis=['opened','closed','cancelled','income','mistakes','held'];
 for(const id of q.products){const p=bank.loanProducts.find(p=>p.id===id);if(!p||p.family!=='residential')throw Error('Invalid home loan of a title company '+id);}
 const accounts={cash:bank.coa.roles.cash,owed:bank.coa.roles.accruedExpenses,income:books.pickup,mistakes:bank.coa.roles.operationalLosses};
 return businessCatalog(titleCompanyLines.map(id=>{
  const p=bank.authority.profiles.find(p=>p.id===id),sells=id===titleLine;
  if(!p||p.power!=='registered'||p.entity!==(sells?'fhc_sub':'bhc_sub'))throw Error('Missing title company authority');
  return {schemaVersion:1,id,name:sells?'Title insurance agency and closings':'Closing services',family:'titleCompany',entity:p.entity,
   legalGates:[...(sells?[{kind:'structure',value:'fhc',message:'Financial holding company required'}]:[]),{kind:'license',value:'title',message:'State title license required'}],approvals:[],
   licenses:[{name:'title',cost:q.state.filing/100,delayMonths:q.state.months}],
   recommendation:{note:p.note},launchModes:Object.fromEntries(p.modes.map(mode=>[mode,{oneTimeCost:0,
   delayMonths:mode==='partner'?bank.authority.shortMonths:bank.authority.newMonths,rampMonths:0}])),
   products:q.products,accounts,volumeMetric:'transactions',revenueModel:{engine:'titleCompany',params:{agent:sells?q.agent:0}},
   staffing:{templateId:'closers'},costs:{fixed:{platform:q.platform.own/100,review:q.review/100},perUnit:{search:q.search/100,closing:q.closing/100},steps:[]},
   capital:{method:'rwa',riskWeight:bank.capital.riskWeights.otherAssets},macroFactors:[],synergies:[],addons:[],kpis,exit:{valuationBasis:'revenue',cycleSensitivity:bank.profit.cycleDiscount}};
 }),bank,chart,{templates:new Map([['closers',['opsSpecialist']]]),approvals:[],macro:[],engines:new Map([['titleCompany',{family:'titleCompany',entities:['bhc_sub','fhc_sub'],
  modes:['partner','build','liftout','buy'],metric:'transactions',products:q.products,accounts:{cash:'asset',owed:'liability',income:'noninterestIncome',mistakes:'noninterestExpense'},
  effects:[],kpis,validate(line){
   const at=(code:string)=>bank.coa.accounts.find(a=>a.code===code)?.y9c?.line;
   if((line.id===settlementLine)!==(line.entity==='bhc_sub')||at(String(line.accounts.income))!=='HI 5.l'||at(String(line.accounts.mistakes))!=='HI 7.d')throw Error('Expected HI 5.l and HI 7.d');
  }}]])});
}
