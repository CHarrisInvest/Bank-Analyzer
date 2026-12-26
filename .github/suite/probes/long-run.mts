/** Twenty years on the supplied data with a group at work (Stage 34, D2). Everything is as shipped: no figure of config moved, nothing set in the state, every order signed as a player signs it.
 *  Each month: every invariant; no figure under nothing where none may be; no order for a company's money that was signed and not settled but for news. Each year, and each quarter of the last two: saved, loaded, and a month played on both alike.
 *  Twice, a forecast of a year beside the year as it is then played. At half way and at the end: the time of a month and of a forecast, and the size of the save.
 *  long-run.mts TREE seed months [capital in $M]  — the tree's supplied data is in its apps/web/public/data. */
import {existsSync,readFileSync} from 'node:fs';import {resolve} from 'node:path';
const T=resolve(process.argv[2]!),R=T+'/packages/sim/',seed=process.argv[3]??'1',months=Number(process.argv[4]??240),capital=Number(process.argv[5]??150);
type S=any;const load=(p:string):Promise<any>=>import(T+'/packages/'+p);
const D=await load('data-schema/src/index.ts'),{bankConfig,groupConfig}=await load('config/src/index.ts'),{createEngine,money}=await load('sim/src/index.ts');
const {incomeAssets}=await import(R+'bin/income-assets.ts'),{lineOf}=await import(R+'bin/company-lines.ts'),{today}=await import(R+'bin/data-services.ts');
const {swap,route:swapRoute}=await import(R+'bin/customer-derivatives.ts'),{lease,route:leaseRoute}=await import(R+'bin/equipment.ts');
const {exposure}=await import(R+'src/businesses/powers.ts'),{leafOf}=await import(R+'src/accounting/coa.ts'),{ledgerBalance}=await import(R+'src/bank/bank.ts');
let bad=0;const BAD=(x:string)=>{if(bad++<40)console.log('BAD long-run seed '+seed+' '+x);},SAY=(x:string)=>console.log(x.startsWith('PLAY')?x:'PLAY '+x);
function assets(){
 const root=T+'/apps/web/public/data/';if(!existsSync(root+'current.json')){console.log('BAD long-run: no supplied data under '+root);process.exit(1);}
 const v=JSON.parse(readFileSync(root+'current.json','utf8')).dataVersion,bytes=(f:string)=>readFileSync(root+f),read=(f:string)=>JSON.parse(bytes(f).toString('utf8')),of=(f:string)=>read(v+'/'+f),table=(f:string)=>D.decodeColumns(bytes(v+'/'+f));
 const deposits=D.depositTamMetaSchema.parse(of('markets/deposit-tam.json')),loans=D.loanFeeTamMetaSchema.parse(of('markets/loan-fee-tam.json')),foot=D.loanFootprintMetaSchema.parse(of('institutions/loan-footprint.json')),region=D.regionalMetaSchema.parse(of('markets/regional.json')),seeds=D.bankSeedsMetaSchema.parse(of('institutions/seeds.json'));
 return {dataVersion:v,macro:D.macroInitialStateSchema.parse(of('macro/initial-state.json')),regional:{meta:region,table:table('markets/'+region.file)},industry:{banks:D.banksFileSchema.parse(of('institutions/banks.json')),seeds:{meta:seeds,table:table('institutions/'+seeds.file)}},
  markets:{geo:D.geoIndexSchema.parse(of('geo/geo-index.json')),states:D.geoStatesSchema.parse(of('geo/states.json')),branches:table('institutions/branches.bin'),depositModels:D.depositModelsFileSchema.parse(of('institutions/deposit-models.json')),creditUnions:D.creditUnionsFileSchema.parse(of('institutions/credit-unions.json')),
   depositTam:{meta:deposits,table:table('markets/'+deposits.file)},loanTam:{meta:loans,table:table('markets/'+loans.file)},loanFootprint:{meta:foot,table:table('institutions/'+foot.file)},...incomeAssets(read,bytes,v)}};
}
const data=assets(),engine=createEngine(bankConfig,{checkInvariants:true,assets:data}),c=engine.catalog;
// The county of California whose deposits are nearest to $20 billion: the lines' licenses are that state's.
const {counties}=data.markets.geo,tam=data.markets.depositTam.table.columns.tamDeposits,mine=counties.map((_:S,k:number)=>k).filter((k:number)=>String(counties[k].fips).startsWith('06')),home=mine.reduce((a:number,k:number)=>Math.abs(tam[k]-2e10)<Math.abs(tam[a]-2e10)?k:a);
let s:S=engine.newGame({seed:'LONG-'+seed,bankName:'Long Run Bank',homeState:'CA',homeCounty:home,countyName:counties[home].name,countyDeposits:tam[home],commonStock:money.fromDollars(capital*1e5),surplus:money.fromDollars(capital*9e5),preOpeningCosts:money.fromDollars(1.5e6)});
const count:Record<string,number>={},n=(k:string)=>{count[k]=(count[k]??0)+1;};
const give=(o:S,k:string)=>{let r;try{r=engine.submitDecisions(s,o);}catch(e:any){BAD('month '+s.meta.monthIndex+': '+k+' threw as it was signed: '+String(e.message).slice(0,200));return false;}n((r.ok?'ok ':'no ')+k);return r.ok;};
const LINES:S[]=[lineOf('cdcCompany'),lineOf('settlement'),{...lineOf('ria'),capital:1e8},lineOf('agency'),lineOf('insurer'),lineOf('processing'),lineOf('muniDealerCompany'),{id:'customerSwaps',terms:{line:'customerSwaps',swap,route:swapRoute}},{id:'equipment',terms:{line:'equipment',lease,route:leaseRoute}}].map(x=>({...x,left:x.capital??0,id:x.id}));
const kase=(id:number)=>s.businesses.cases.find((x:S)=>x.id===id),child=(id:number)=>s.entityBooks?.children.find((x:S)=>x.scope===id),cash=(x:S)=>ledgerBalance(c,x.ledger,c.roles.cash);
const NEWS=['Pre-action capital','Funded capital','Bank liquidity','Cash reserved','Insufficient free cash','Statutory capital','Trapped cash'];
/** A month's orders, as a player who wants a group would give them: refused ones are asked again later. */
function orders(){
 const m=s.meta.monthIndex,h=s.organization.holding??s.organization.parent;
 // A bank with this much capital of its own lends more than its deposits: its board's ceiling says so, or examiners find it broken until a formal agreement stops every line.
 if(!m)give({liquidityLimits:{loansToDeposits:1.5}},'ceiling on loans to deposits');
 if(!s.organization.parent){if(m>2&&m%3===0)give({filings:{bhc:true}},'holding company');return;}
 if(m%12===6&&cash(s.organization.parent)<3e9){const p=engine.common(s).prices.find((x:S)=>x.action==='placement')?.quote?.price;if(p)give({common:{action:'placement',authorized:true,issuer:2,shares:Math.max(1,Math.round(3e9/p)),price:p,minimum:1,settle:m+2}},'shares');}
 if(m%6===4&&!h?.fhc)give({filings:{fhc:true}},'financial holding company');
 for(const x of LINES)if(x.case===undefined&&m%4===LINES.indexOf(x)%4){const id=s.businesses.next;if(give({business:{id,month:m,action:'launch',terms:today(s,x.terms)}},'launch '+x.id))x.case=id;}
 const money:S[]=[],add=(o:S)=>{const r=engine.submitDecisions(s,{entityOrders:[...money,o]}).ok;if(r)money.push(o);return r;};
 for(const x of LINES)if(x.case!==undefined){
  const b=kase(x.case),y=child(x.case),at=(action:string,amount:number)=>({id:x.case,month:m,action,amount});
  if(b.status==='refused'||b.status==='cancelled'){x.case=undefined;x.left=x.capital??0;x.paid=undefined;continue;}
  if(b.status==='expired'){if(!give({business:{id:b.id,month:m,action:'renew'}},'renew')&&(x.asked=(x.asked??0)+1)>5&&give({business:{id:b.id,month:m,action:'cancel'}},'cancel'))x.asked=0;}
  else if(b.status==='suspended')give({business:{id:b.id,month:m,action:'restart'}},'restart');
  if(b.status!=='effective'&&b.status!=='suspended'||b.pending)continue;
  if(x.left>0){for(const v of [x.left,3e8,1e8,3e7])if(v<=x.left&&add(at('capitalize',v))){x.wait=v;break;}}
  else if(x.paid===undefined){if(add(at('commit',exposure(b.terms.route))))x.paid=m;}
  // What a company is stopped for want of, or what it runs on.
  else if(y&&(cash(y)<.25*x.capital||b.status==='suspended'&&b.terms.insurer&&m%3===0)){for(const v of [.5,.2,.05])if(add(at('capitalize',Math.round(v*x.capital))))break;}
  else if(y&&m%12===11){const v=engine.businesses(s).cases.find((z:S)=>z.id===x.case)?.entity?.distributionCeiling??0;if(v>0)add(at('distribute',v));}
 }
 if(money.length)n('money signed');
}
const under=(name:string,xs:ArrayLike<number>|undefined|null,least=0)=>{for(let k=0;xs&&k<xs.length;k++)if(!(Number(xs[k])>=least)){BAD(`month ${s.meta.monthIndex-1}: ${name} at ${k} is ${xs[k]}`);return;}};
/** Every leaf that stands on one side of the sheet alone: cash and what is owned, never less than nothing. */
const CASH=leafOf(c.chart,c.roles.cash);
function look(){
 const {grid,allowance}=s.bank.loans,f=s.franchise,i=s.industry,k=s.markets;
 for(const [name,xs] of [['loans',grid.balance],['late loans',grid.late],['collateral',grid.value],['allowance',allowance],['deposits',s.bank.deposits.balance],['county deposits',f?.deposits],['county loans',f?.loans],['incomes',s.regional?.personalIncome],['market deposits',k?.deposits],['market segments',k?.segments],['loans by county',k?.loanLocal],['loans from afar',k?.loanRemote],['other banks’ late loans',i?.late]] as [string,ArrayLike<number>][])under(name,xs,-1e-6);
 for(const [name,l] of [['the bank',s.bank.ledger],['the parent',s.organization.parent?.ledger],...(s.entityBooks?.children??[]).map((x:S)=>[kase(x.scope).terms.line,x.ledger])] as [string,S][])if(l){
  if(!(l.balances[CASH]>=0))BAD(`month ${s.meta.monthIndex-1}: cash of ${name} is ${l.balances[CASH]}`);
  let sum=0;for(const x of l.balances){if(!Number.isSafeInteger(x))BAD(`month ${s.meta.monthIndex-1}: a balance of ${name} is ${x}`);sum+=x;}if(sum)BAD(`month ${s.meta.monthIndex-1}: the books of ${name} are out by ${sum}`);
 }
 const last=s.summaries.at(-1);for(const [key,x] of Object.entries(last))if(typeof x==='number'&&!Number.isFinite(x))BAD(`month ${s.meta.monthIndex-1}: ${key} is ${x}`);
}
const ms=(f:()=>unknown)=>{const t=performance.now();f();return performance.now()-t;},middle=(xs:number[])=>xs.slice().sort((a,b)=>a-b)[Math.floor(xs.length/2)]??0,q=bankConfig.game.budgets;
const why:Record<number,string>={};const took:number[]=[],half=Math.floor(months/2),beside:{from:number;ahead:S}[]=[],starts=[Math.floor(months*.35),Math.floor(months*.8)-1];
const play=(x:S)=>engine.advanceMonth(x);
try{for(let m=0;m<months&&s.status==='active';m++){
 // The forecast is of the game as it stands before the month's orders; the year is played with them.
 if(starts.includes(m)&&m+12<=months)beside.push({from:m,ahead:engine.forecast(s,{months:12})});
 orders();
 const signed=structuredClone(s.entityBooks?.pending??[]),now=m+1,check=m%12===11||months-m<=24&&m%3===2;
 const twin=check?engine.load(engine.save(s)):null;
 took.push(ms(()=>play(s)));look();
 if(twin){play(twin);if(engine.hash(twin)!==engine.hash(s))BAD(`month ${m}: a save goes on differently`);const again=engine.load(engine.save(s));if(engine.hash(again)!==engine.hash(s))BAD(`month ${m}: a save opens as another game`);}
 const settled=signed.filter((o:S)=>child(o.id)?.history.at(-1)?.order?.amount===o.amount||kase(o.id)&&!child(o.id)&&o.action==='commit');
 for(const o of signed){const x=LINES.find(y=>y.case===o.id);if(!settled.includes(o)){const why=s.businesses.events.findLast((e:S)=>e.month===m&&NEWS.some(w=>e.message.includes(w)))?.message;if(why)n('news');else BAD(`month ${m}: signed and not settled: ${JSON.stringify(o)} ${s.businesses.events.at(-1)?.message}`);if(x&&o.action==='commit')x.paid=undefined;}else if(x&&o.action==='capitalize'&&x.left>0)x.left-=o.amount;}
 for(const {from,ahead} of beside)if(m===from+11){
  const mine=ahead.months.at(-1),real=s.summaries.at(-1),of=(xs:S[])=>xs.slice(-12).reduce((a:number,x:S)=>a+x.netIncome,0);
  if(ahead.failure||!mine)BAD(`month ${from}: the forecast fails and the game goes on`);
  else SAY(`forecast of month ${from} beside the year played: assets $${(mine.totalAssets/1e8).toFixed(1)}M beside $${(real.totalAssets/1e8).toFixed(1)}M, deposits $${(mine.deposits/1e8).toFixed(1)}M beside $${(real.deposits/1e8).toFixed(1)}M, income $${(of(ahead.months)/1e8).toFixed(2)}M beside $${(of(s.summaries)/1e8).toFixed(2)}M`);
 }
 for(const e of s.businesses.events)if(e.month===m&&/suspended\. /.test(e.message))why[e.id]=e.message.split('suspended. ')[1];
 if(m%12===11||now===months){const p=s.organization.parent;SAY(`month ${now}: assets $${(s.summaries.at(-1).totalAssets/1e8).toFixed(1)}M, ${p?'parent’s cash $'+(cash(p)/1e8).toFixed(1)+'M':'no parent'}, ${LINES.filter(x=>x.case!==undefined).map(x=>x.id+' '+kase(x.case).status+(x.paid===undefined?'':'*')).join(', ')||'no lines'}`);const held=[...new Set(LINES.filter(x=>x.case!==undefined&&kase(x.case).status==='suspended').map(x=>why[x.case]??'?'))];if(held.length)SAY('  suspended for: '+held.join(' | '));}
 if(now===half||now===months){const bytes=engine.save(s),ahead=Array.from({length:q.stageRuns},()=>ms(()=>engine.forecast(s,{months:q.forecastMonths}))),lately=took.slice(-24);
  SAY(`at month ${now}: a month ${middle(lately).toFixed(0)} ms, the slowest of 24 ${Math.max(...lately).toFixed(0)} ms (budget ${q.monthMs}); a forecast of ${q.forecastMonths} months ${middle(ahead).toFixed(0)} ms (budget ${q.forecastMs}); the save ${(bytes.length/1e6).toFixed(2)} MB (budget ${q.saveBytes/1e6})`);
  if(bytes.length>q.saveBytes)BAD('month '+now+': the save is over its budget');}
}}catch(e:any){BAD('month '+s.meta.monthIndex+': '+String(e.stack).slice(0,700));}
if(s.meta.monthIndex<months&&!bad)SAY(`the game ended in month ${s.meta.monthIndex}: ${s.status} ${JSON.stringify(s.failure)}`);
const open=LINES.filter(x=>x.paid!==undefined).length;
console.log(`PLAY long-run seed ${seed}: ${s.meta.monthIndex} of ${months} months, ${s.status}, ${open} lines opened, ${bad} bad`,JSON.stringify(count));process.exit(bad?1:0);
