// f1-texas.mts TREE: the same on the supplied data, by ordinary orders but for the platform tier set by hand. Some minutes. TREE is the `denovo` folder; run from packages/sim.
import { readFileSync } from 'node:fs';import { resolve } from 'node:path';
const T=process.argv[2]!+'/packages/';const D=await import(T+'data-schema/src/index.ts');const {incomeAssets}=await import(T+'sim/bin/income-assets.ts');
const { bankSeedsMetaSchema, banksFileSchema, creditUnionsFileSchema, currentDataSchema, decodeColumns, depositModelsFileSchema, depositTamMetaSchema, geoIndexSchema, geoStatesSchema, loanFeeTamMetaSchema, loanFootprintMetaSchema, macroInitialStateSchema, regionalMetaSchema }=D as any;
const args:any={data:process.argv[2]+'/apps/web/public/data'};const fail=(x:string):never=>{throw Error(x)};type EngineAssets=any;
function startingData(): EngineAssets {
  
  const root = resolve(args.data);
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
const assets:any=startingData(),R=T+'sim/',cfg=await import(T+'config/src/index.ts'),{createEngine,money}=await import(R+'src/index.ts'),{LINES}=await import(R+'bin/company-lines.ts'),{exposure}=await import(R+'src/businesses/powers.ts');
const {counties}=assets.markets.geo,state=assets.markets.states.states.findIndex((x:any)=>x.abbr==='TX'),tam=assets.markets.depositTam.table.columns.tamDeposits;
let home=-1;counties.forEach((x:any,i:number)=>{if(x.state===state&&(home<0||Math.abs(tam[i]-8e9)<Math.abs(tam[home]-8e9)))home=i;});
const engine=createEngine(cfg.bankConfig,{checkInvariants:true,assets}),$=money.fromDollars;
const s:any=engine.newGame({seed:'LONG-1',bankName:'Example',homeState:'TX',homeCounty:home,countyName:counties[home].name,countyDeposits:tam[home],commonStock:$(15e6),surplus:$(135e6),preOpeningCosts:$(1.5e6),style:'balanced',charter:'national'} as any);
const month=(n=1)=>{for(let i=0;i<n;i++)engine.advanceMonth(s);},take=(p:any)=>engine.submitDecisions(s,p).ok,must=(p:any)=>{const r=engine.submitDecisions(s,p);if(!r.ok)throw Error(JSON.stringify([s.meta.monthIndex,p,r]));};
/** Asked each month until it is taken, then played. */
const until=(what:string,p:()=>any,most=40)=>{for(let k=0;k<most;k++){const ok=take(p());month();if(ok){console.log(what,'by month',s.meta.monthIndex);return;}}throw Error('Never: '+what);};
must({filings:{bhc:true}});month(5);
const price=engine.common(s).prices.find((p:any)=>p.action==='placement').quote.price;
must({common:{action:'placement',authorized:true,issuer:2,shares:45000000,price,minimum:1,settle:s.meta.monthIndex+2}});month(4);
until('financial holding company',()=>({filings:{fhc:true}}));month();
// The agency runs on a digital platform of the standard tier: set by hand, as the benches do.
s.technology.tiers[cfg.PLATFORMS.indexOf('digital')]=cfg.PLATFORM_TIERS.indexOf('standard');
const of=(id:number)=>s.businesses.cases.find((x:any)=>x.id===id),terms=(id:string)=>JSON.parse(JSON.stringify(LINES.find((x:any)=>x.id===id).terms).replaceAll('"CA"','"TX"')),order=(id:number,action:string,amount:number)=>({entityOrders:[{id,month:s.meta.monthIndex,action,amount}]});
for(const x of ['insurer','agency'])must({business:{id:s.businesses.next,month:s.meta.monthIndex,action:'launch',terms:terms(x)}});
for(let k=0;k<30&&![1,2].every(id=>of(id).status==='effective');k++){month();for(const id of [1,2])if(of(id).status==='expired')take({business:{id,month:s.meta.monthIndex,action:'renew'}});}
until('insurer formed',()=>order(1,'capitalize',800000000));until('insurer opened',()=>order(1,'commit',exposure(of(1).terms.route)));month();until('agency formed',()=>order(2,'capitalize',100000000));
let bad=0;const packet=(when:string)=>{engine.load(engine.save(s));try{engine.loadForecast(engine.forecastPacket(s));console.log('PLAY',when,'month',s.meta.monthIndex,'packet loads');}catch(e:any){bad++;console.log('BAD',when,'month',s.meta.monthIndex,e.message);}};
packet('before the order');must(order(2,'commit',exposure(of(2).terms.route)));packet('with the opening signed');month();packet('the month after');
process.exit(bad?1:0);
