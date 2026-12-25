// The same California bank on Stage 30's code, with a holding company and no title company: does it stop too?
import {readFileSync} from 'node:fs';import {resolve} from 'node:path';const root=resolve(process.argv[2]!),args=process.argv.slice(3),at=(p:string)=>import(root+'/packages/sim/'+p);const E=await at('src/index.ts');const V=await at('bin/servicing.ts');
const D=root,R=D+'/apps/web/public/data/';
const S=await import(D+'/packages/data-schema/src/index.ts'),C=await import(D+'/packages/config/src/index.ts');const {incomeAssets}=await at('bin/income-assets.ts');
const bytes=(f:string)=>readFileSync(R+f),read=(f:string)=>JSON.parse(bytes(f).toString('utf8'));const v=read('current.json').dataVersion;const table=(f:string)=>S.decodeColumns(bytes(v+'/'+f));
const meta=S.regionalMetaSchema.parse(read(v+'/markets/regional.json')),seeds=S.bankSeedsMetaSchema.parse(read(v+'/institutions/seeds.json')),dt=S.depositTamMetaSchema.parse(read(v+'/markets/deposit-tam.json')),lt=S.loanFeeTamMetaSchema.parse(read(v+'/markets/loan-fee-tam.json')),lf=S.loanFootprintMetaSchema.parse(read(v+'/institutions/loan-footprint.json'));
const assets:any={dataVersion:v,markets:{geo:S.geoIndexSchema.parse(read(v+'/geo/geo-index.json')),states:S.geoStatesSchema.parse(read(v+'/geo/states.json')),branches:table('institutions/branches.bin'),depositModels:S.depositModelsFileSchema.parse(read(v+'/institutions/deposit-models.json')),creditUnions:S.creditUnionsFileSchema.parse(read(v+'/institutions/credit-unions.json')),depositTam:{meta:dt,table:table('markets/'+dt.file)},loanTam:{meta:lt,table:table('markets/'+lt.file)},loanFootprint:{meta:lf,table:table('institutions/'+lf.file)},...incomeAssets(read,bytes,v)},
 industry:{banks:S.banksFileSchema.parse(read(v+'/institutions/banks.json')),seeds:{meta:seeds,table:table('institutions/'+seeds.file)}},macro:S.macroInitialStateSchema.parse(read(v+'/macro/initial-state.json')),regional:{meta,table:table('markets/'+meta.file)}};
const {counties}=assets.markets.geo,abbr=(k:number)=>assets.markets.states.states[counties[k].state].abbr,tam=assets.markets.depositTam.table.columns.tamDeposits;
const find=(n:string,st:string)=>counties.findIndex((c:any,k:number)=>String(c.name).startsWith(n)&&abbr(k)===st),t0=Date.now(),limit=Number(args[1]??200)*1000;
const home=find('San Bernardino','CA'),nv=find('Clark','NV'),mp=counties.findIndex((_:any,k:number)=>abbr(k)==='MP');console.log('counties',home,nv,mp);

const e=E.createEngine(C.bankConfig,{assets,checkInvariants:true}),$=E.money.fromDollars;const p=e.catalog.loans.findIndex((x:any)=>x.id==='construction_1to4');
for(const how of (args[1]??'tool,charter,hand,parent').split(',')){
 const {rates,...rest}=V.setup;const s=e.newGame({...rest,seed:'SUP-2',homeCounty:home,countyName:'x',countyDeposits:tam[home],...(how==='tool'?{style:'balanced',businessModel:'consumer',charter:'national'}:how==='commercial'?{businessModel:'commercial'}:how==='consumer'?{businessModel:'consumer'}:{})});let first='';
 if(how==='hand'||how==='parent')e.submitDecisions(s,{modes:{securities:'manual',funding:'manual'},spareCash:'reserves',securitiesPolicy:{targetCashShareOfAssets:.25},...(how==='parent'?{filings:{bhc:true}}:{})});
 if(how!=='tool')console.log('offers it by order',JSON.stringify(e.submitDecisions(s,{loanOffered:{construction_1to4:true}})).slice(0,160));
 try{while(s.meta.monthIndex<36&&s.status==='active'){e.advance(s,{target:{months:1},stopOn:[]});const l=s.bank.loans.material.loans.find((l:any)=>l.product===p);if(l&&!first)first=s.meta.monthIndex+' '+JSON.stringify([l.lent,l.balance]);}console.log(how,'to',s.meta.monthIndex,s.status,'first construction loan',first,'cap',s.bank.capital.totalCapital);}
 catch(x:any){console.log(how,'BAD',s.meta.monthIndex,String(x.message).slice(0,220));}
}
process.exit(0);
