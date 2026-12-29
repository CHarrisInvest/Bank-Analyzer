/** Stage 36, A3: one of the six games of games-plan.md, on the supplied data. Everything as shipped; every order signed as a player signs it.
 *  lines-game.mts TREE GAME(1-6) [months] [seed]  — run from packages/sim. Prints PLAY and BAD lines; ends with a code other than 0 after a BAD. */
import {existsSync,readFileSync} from 'node:fs';import {resolve} from 'node:path';
const T=resolve(process.argv[2]!),R=T+'/packages/sim/',game=Number(process.argv[3]??1);
/** Notes each loan request and each refusal of the other banks. It changes two files of the tree it is given, so give it one to throw away; what the game does is the same. */
const {writeFileSync,readFileSync:readText}=await import('node:fs'),G=globalThis as any;G.__draws=[];G.__refused=[];
for(const [file,after,add] of [
 ['src/bank/material.ts',"      let led = offer?.led ? offer : null;\n","      (globalThis as any).__draws?.push({ month, product: product.id, asked, legal, house, desk: !!lead, hold: lead?.hold, offer: offer ? (offer.led ? 'led' : offer.reason) : 'none' });\n"],
 ['src/game/loan-formation.ts',"        refusals.push({ product, asked, reason });\n        return false;","" ],
] as const){const path=T+'/packages/sim/'+file,text=readText(path,'utf8');if(text.includes('globalThis as any).__'))continue;if(text.split(after).length!==2)throw Error('Not found in '+file);
 writeFileSync(path,file.includes('formation')?text.replace(after,"        (globalThis as any).__refused?.push({ month, product: c.loans[product]?.id, asked, agent: file?.agent !== undefined, reason });\n"+after):text.replace(after,after+add));}
type S=any;const load=(p:string):Promise<any>=>import(T+'/packages/'+p);
const D=await load('data-schema/src/index.ts'),{bankConfig}=await load('config/src/index.ts'),{createEngine,money}=await load('sim/src/index.ts');
const {incomeAssets}=await import(R+'bin/income-assets.ts'),{exposure}=await import(R+'src/businesses/powers.ts'),{leafOf}=await import(R+'src/accounting/coa.ts'),{ledgerBalance}=await import(R+'src/bank/bank.ts');
interface Plan {capital:number;state:string;fips:string;near:number;parent:boolean;fhc:boolean;mode:'policy'|'delegated';lines:string[];hold:number;raise:number}
const CA={state:'CA',fips:'06',near:2e10},PLANS:Plan[]=[
 {...CA,capital:150,parent:false,fhc:false,mode:'delegated',lines:['syndications','muniDealer','communityDesk'],hold:.5,raise:0},
 {...CA,capital:100,parent:false,fhc:false,mode:'policy',lines:['syndications'],hold:.1,raise:0},
 {...CA,capital:300,parent:true,fhc:true,mode:'delegated',lines:['investmentBank','muniDealerCompany'],hold:.5,raise:30},
 {...CA,capital:200,parent:true,fhc:true,mode:'delegated',lines:['insurer','mortgage','title'],hold:.5,raise:30},
 {...CA,capital:200,parent:true,fhc:false,mode:'delegated',lines:['processing','cdcCompany','mortgage','settlement'],hold:.5,raise:30},
 {state:'TX',fips:'48',near:4e10,capital:300,parent:true,fhc:true,mode:'policy',lines:['syndications','muniDealer','communityDesk','mortgage','title','insurer','processing'],hold:.1,raise:30},
];
const plan=PLANS[game-1]!,months=Number(process.argv[4]??(plan.fhc?180:144)),seed=process.argv[5]??'ACCEPT-'+game;
let bad=0;const BAD=(x:string)=>{if(bad++<40)console.log(`BAD game ${game}: ${x}`);},SAY=(x:string)=>console.log(`PLAY g${game} ${x}`);
function assets(){
 const root=T+'/apps/web/public/data/';if(!existsSync(root+'current.json')){console.log('BAD no supplied data under '+root);process.exit(1);}
 const v=JSON.parse(readFileSync(root+'current.json','utf8')).dataVersion,bytes=(f:string)=>readFileSync(root+f),read=(f:string)=>JSON.parse(bytes(f).toString('utf8')),of=(f:string)=>read(v+'/'+f),table=(f:string)=>D.decodeColumns(bytes(v+'/'+f));
 const deposits=D.depositTamMetaSchema.parse(of('markets/deposit-tam.json')),loans=D.loanFeeTamMetaSchema.parse(of('markets/loan-fee-tam.json')),foot=D.loanFootprintMetaSchema.parse(of('institutions/loan-footprint.json')),region=D.regionalMetaSchema.parse(of('markets/regional.json')),seeds=D.bankSeedsMetaSchema.parse(of('institutions/seeds.json'));
 return {dataVersion:v,macro:D.macroInitialStateSchema.parse(of('macro/initial-state.json')),regional:{meta:region,table:table('markets/'+region.file)},industry:{banks:D.banksFileSchema.parse(of('institutions/banks.json')),seeds:{meta:seeds,table:table('institutions/'+seeds.file)}},
  markets:{geo:D.geoIndexSchema.parse(of('geo/geo-index.json')),states:D.geoStatesSchema.parse(of('geo/states.json')),branches:table('institutions/branches.bin'),depositModels:D.depositModelsFileSchema.parse(of('institutions/deposit-models.json')),creditUnions:D.creditUnionsFileSchema.parse(of('institutions/credit-unions.json')),
   depositTam:{meta:deposits,table:table('markets/'+deposits.file)},loanTam:{meta:loans,table:table('markets/'+loans.file)},loanFootprint:{meta:foot,table:table('institutions/'+foot.file)},...incomeAssets(read,bytes,v)}};
}
const data=assets(),engine=createEngine(bankConfig,{checkInvariants:true,assets:data}),c=engine.catalog;
const {counties}=data.markets.geo,tam=data.markets.depositTam.table.columns.tamDeposits,mine=counties.map((_:S,k:number)=>k).filter((k:number)=>String(counties[k].fips).startsWith(plan.fips)),home=mine.reduce((a:number,k:number)=>Math.abs(tam[k]-plan.near)<Math.abs(tam[a]-plan.near)?k:a);
const s:S=engine.newGame({seed,bankName:'Acceptance Bank',homeState:plan.state,homeCounty:home,countyName:counties[home].name,countyDeposits:tam[home],commonStock:money.fromDollars(plan.capital*1e5),surplus:money.fromDollars(plan.capital*9e5),preOpeningCosts:money.fromDollars(1.5e6)});
const count:Record<string,number>={},n=(k:string)=>{count[k]=(count[k]??0)+1;},why:Record<string,number>={};
const give=(o:S,k:string,loud=false)=>{let r;try{r=engine.submitDecisions(s,o);}catch(e:any){BAD('month '+s.meta.monthIndex+': '+k+' threw as it was signed: '+String(e.message).slice(0,200));return false;}
 n((r.ok?'ok ':'no ')+k);if(!r.ok){const w=k+': '+(r.issues?.[0]?.reason??JSON.stringify(r.issues)).slice(0,140);why[w]=(why[w]??0)+1;}return r.ok;};
interface Line {line:string;id?:number;first:number;left:number;paid?:number;set?:boolean;asked?:number;restarted?:number}
const LINES:Line[]=plan.lines.map(line=>({line,first:0,left:0})),B=s.entityBooks;
const kase=(id:number)=>s.businesses.cases.find((x:S)=>x.id===id),child=(id:number)=>s.entityBooks?.children.find((x:S)=>x.scope===id),cash=(x:S)=>ledgerBalance(c,x.ledger,c.roles.cash);
const BOOK:Record<string,string>={syndications:'syndications',muniDealer:'underwriters',muniDealerCompany:'underwriters',investmentBank:'underwriters',communityDesk:'communities',cdcCompany:'communities',insurer:'insurers',title:'titleCompanies',settlement:'titleCompanies',processing:'dataServices'};
const KEY:Record<string,string>={syndications:'syndications',underwriters:'underwriting',communities:'community',insurers:'insurer',titleCompanies:'titleCompany',dataServices:'dataServices'};
const deskOf=(x:Line):S=>x.id===undefined||!BOOK[x.line]?undefined:s.entityBooks?.[BOOK[x.line]!]?.find((d:S)=>d.id===x.id);
const bank=(line:string)=>c.config.authority.profiles.find((p:S)=>p.id===line).entity==='bank';
/** The standing bounds of games-plan.md, once a desk is set up. */
function policyOf(x:Line,d:S):S{
 const mode=plan.mode;
 switch(BOOK[x.line]){
  case 'syndications':return {mode,lead:true,hold:plan.hold,fee:.005};
  case 'underwriters':return {mode,review:true,utilization:1,commitment:5e9,inventory:1e10,spread:0,revenue:true,...(x.line==='investmentBank'?{equity:true,services:true}:{}),override:false};
  case 'communities':return {mode,review:true,total:2e9,each:25e7,spread:0,loans:true,deposits:true};
  case 'insurers':return {mode,review:true,margin:c.config.insurer.capital.margin,writing:{price:'standard',premium:1e10,utilization:1},invest:{share:.8,other:.4,months:24}};
  case 'dataServices':return {mode,people:d.policy.people,most:20,steps:6};
  default:return null;
 }
}
/** The orders of a desk at work for the month: one of a kind, the most pressing first. */
function deskOrders(x:Line,d:S,b:S){
 const month=s.meta.monthIndex,kind=BOOK[x.line]!,key=KEY[kind]!,order=(o:S,k:string)=>give({[key]:{id:d.id,month,...o}},x.line+' '+k);
 if(d.exit!==undefined||d.completed!==undefined)return;
 const until=month+60;
 if(d.expires!==undefined&&month>=d.expires-3){
  const renew=kind==='syndications'?{panel:b.terms.syndication.panel}:kind==='underwriters'?{clearing:b.terms.underwriter.clearing}:kind==='communities'?{source:b.terms.community.source}:null;
  if(renew&&order({renew:{...renew,expires:until,accepted:true}},'agreement renewed'))return;
 }
 if(!x.set&&d.history.length){const p=policyOf(x,d);if(!p){x.set=true;}else if(order({policy:p},'terms')){x.set=true;return;}}
 if(kind==='communities'){
  const funds=(d.history.at(-1)?.offers??[]).filter((o:S)=>o.kind==='lihtc'||o.kind==='nmtc');
  // Every fund the order is accepted with: all together, or the first that is.
  if(funds.length&&!order({takes:funds.map((o:S)=>({...o,approved:true}))},'funds taken'))for(const o of funds)if(order({takes:[{...o,approved:true}]},'fund taken'))break;
 }
 if(kind==='dataServices'){
  const asked=d.history.at(-1)?.offers??[],paper=(y:S)=>({client:y.client,accounts:y.accounts,transactions:y.transactions,price:y.price,minimum:y.minimum,term:y.term,notice:y.notice,target:y.target,deposit:y.deposit,approved:true});
  if(asked.length&&!order({signs:asked.map(paper)},'contracts signed'))for(const y of asked)if(order({signs:[paper(y)]},'contract signed'))break;
 }
 if(kind==='insurers'&&d.seats&&!d.cover){
  const l=engine.familyView(s,d.id)?.layer;
  if(l&&l.basis>0){const offers=engine.insurerCover(s,d.id,{retention:l.retention,limit:l.limit}),o=offers.find((y:S)=>y.reinsurer===c.config.insurer.study.cover.reinsurer)??offers[0];if(o)order({cover:o},'storm cover');}
 }
}
const pays:S[]=[];
/** Whether a line's desk stands: what a commitment that settled leaves. */
const stands=(x:Line)=>x.line==='mortgage'?!!s.mortgages?.some((d:S)=>d.id===x.id):!!deskOf(x);
function orders(){
 const m=s.meta.monthIndex;
 // The bank sells every fixed-rate home loan its desk makes: by its own rule it kept them all.
 if(!m&&plan.lines.includes('mortgage'))give({modes:{mortgageSales:'manual'},loanSales:{mortgageShare:{res_1st_fixed30:1}}},'home loans sold');
 // A desk of the bank buys and pays with free cash, which the Balanced style invests to the last dollar: a quarter of assets is kept in cash, as in the lines' own examples.
 if(!m&&plan.lines.some(x=>bank(x)&&x!=='mortgage'))give({modes:{securities:'manual'},spareCash:'reserves',securitiesPolicy:{targetCashShareOfAssets:.25}},'cash kept for desks');
 if(!m){give({liquidityLimits:{loansToDeposits:1.5}},'ceiling on loans to deposits');if(plan.mode!=='delegated')give({modes:{staffing:plan.mode}},'staffing');}
 if(plan.parent){
  const p=s.organization.parent,h=s.organization.holding??p;
  if(!p){if(m>2&&m%3===0)give({filings:{bhc:true}},'holding company');}
  else{
   const owed=LINES.reduce((a,x)=>a+(bank(x.line)?0:x.id===undefined?engine.launchProposal(s,x.line,'build')?.capital??0:x.left),0),want=Math.max(plan.raise*1e8,owed);
   if(m%12===6&&cash(p)<want){const price=engine.common(s).prices.find((x:S)=>x.action==='placement')?.quote?.price;if(price)give({common:{action:'placement',authorized:true,issuer:2,shares:Math.max(1,Math.round(want*1.1/price)),price,minimum:1,settle:m+2}},'shares');}
   if(plan.fhc&&m%6===4&&s.organization.fhcSince===null)give({filings:{fhc:true}},'financial holding company');
  }
 }
 for(const x of LINES)if(x.id===undefined&&(m+LINES.indexOf(x))%3===0&&(bank(x.line)||s.organization.parent)){
  const p=engine.launchProposal(s,x.line,'build');if(!p||p.lacks){n('no terms '+x.line);continue;}
  const id=s.businesses.next;if(give({business:{id,month:m,action:'launch',terms:p.terms}},'launch '+x.line)){x.id=id;x.first=bank(x.line)?0:p.capital;x.left=x.first;delete x.paid;}
 }
 pays.length=0;const add=(o:S)=>{const r=engine.submitDecisions(s,{entityOrders:[...pays,o]});if(r.ok)pays.push(o);else{const w='money '+o.action+': '+(r.issues?.[0]?.reason??'').slice(0,140);why[w]=(why[w]??0)+1;}return r.ok;};
 for(const x of LINES)if(x.id!==undefined){
  const b=kase(x.id),y=child(x.id),at=(action:string,amount:number)=>({id:x.id,month:m,action,amount});
  if(['refused','cancelled'].includes(b.status)){delete x.id;delete x.paid;x.left=0;continue;}
  if(b.status==='expired'){if(!give({business:{id:b.id,month:m,action:'renew'}},'consent renewed')&&(x.asked=(x.asked??0)+1)>5&&give({business:{id:b.id,month:m,action:'cancel'}},'cancel'))x.asked=0;}
  else if(b.status==='suspended'){
   const v=engine.familyView(s,b.id),l=v?.license;
   if(l?.open)give({business:{action:'relicense',id:b.id,month:m,evidence:l.evidence}},x.line+' license filed for');
   else if(give({business:{id:b.id,month:m,action:'restart'}},x.line+' restart'))x.restarted=m;
  }
  if(b.status!=='effective'&&b.status!=='suspended'||b.pending)continue;
  if(x.left>0){for(const v of [x.left,1e9,3e8,1e8,3e7])if(v<=x.left&&add(at('capitalize',v)))break;}
  else if(x.paid===undefined){if(add(at('commit',exposure(b.terms.route))))x.paid=m;}
  else{
   if(y&&m%3===0&&(cash(y)<.25*x.first&&x.line!=='insurer'||b.status==='suspended'))for(const v of [.5,.2,.05])if(add(at('capitalize',Math.round(v*x.first))))break;
   const d=deskOf(x);if(d&&b.status==='effective')deskOrders(x,d,b);else if(d&&d.expires!==undefined&&m>=d.expires-3)deskOrders(x,d,b);
  }
 }
}
const CASH=leafOf(c.chart,c.roles.cash);
function look(){
 for(const [name,l] of [['the bank',s.bank.ledger],['the parent',s.organization.parent?.ledger],...(s.entityBooks?.children??[]).map((x:S)=>[kase(x.scope).terms.line,x.ledger])] as [string,S][])if(l){
  if(!(l.balances[CASH]>=0))BAD(`month ${s.meta.monthIndex-1}: cash of ${name} is ${l.balances[CASH]}`);
  let sum=0;for(const x of l.balances){if(!Number.isSafeInteger(x))BAD(`month ${s.meta.monthIndex-1}: a balance of ${name} is ${x}`);sum+=x;}if(sum)BAD(`month ${s.meta.monthIndex-1}: the books of ${name} are out by ${sum}`);
 }
 for(const [key,x] of Object.entries(s.summaries.at(-1)))if(typeof x==='number'&&!Number.isFinite(x))BAD(`month ${s.meta.monthIndex-1}: ${key} is ${x}`);
}
const usd=(v:number)=>(v<0?'-$':'$')+Math.abs(Math.round(v/100)).toLocaleString('en-US');
interface Tally {work:number;stopped:number;reasons:Record<string,number>}
const tally:Record<string,Tally>={},made:Record<string,number>={},own:Record<string,{run:number;under:number;years:number}>={};
/** The line's volume over twelve closes, in its study's unit. */
function volume(x:Line,from:number):string{
 const d=deskOf(x);if(!d)return 'no desk of its own to read';
 const hs=d.history.filter((h:S)=>h.month>=from),both=(v:any)=>Array.isArray(v)||ArrayBuffer.isView(v)?Array.from(v as number[]).reduce((a,b)=>a+Number(b),0):Number(v)||0,sum=(f:(h:S)=>any)=>hs.reduce((a:number,h:S)=>a+both(f(h)),0),h=hs.at(-1);
 if(!h)return 'no close yet';
 const reasons=Object.entries(hs.reduce((a:S,y:S)=>{const r=y.reason??y.evidence?.reason;if(r)a[r]=(a[r]??0)+1;return a;},{})).map(([k,v])=>k+' x'+v).join(', ');
 const tail=reasons?`; idle for: ${reasons}`:'';
 switch(BOOK[x.line]){
  case 'syndications':{const led=d.book.credits.concat([]).filter((y:S)=>y.opened>=from);return `led ${sum(y=>y.led?.length??0)} credits (asked ${usd(sum(y=>(y.led??[]).reduce((a:number,l:S)=>a+l.asked,0)))}, kept ${usd(sum(y=>(y.led??[]).reduce((a:number,l:S)=>a+l.retained,0)))}, placed ${usd(sum(y=>y.placed))}) of ${made.year??0} loans made one by one; on its book ${d.book.credits.length} (${led.length} of the year), agent fees ${usd(sum(y=>y.fee))}, servicing ${usd(sum(y=>y.skim))}, house hold ${usd(h.house*h.policy.hold)}, legal limit ${usd(h.legal)}, parts bought ${usd(sum(y=>y.purchase?.bought??0))}${tail}`;}
  case 'underwriters':{const kinds:Record<string,number>={};for(const y of hs)for(const q of y.deals){const k=q.mandate.kind??'issue';kinds[k]=(kinds[k]??0)+1;}
   return `asked ${sum(y=>y.offers.length)}, signed ${sum(y=>y.deals.length)} (${Object.entries(kinds).map(([k,v])=>k+' '+v).join(', ')||'none'}), bought ${usd(sum(y=>y.bought))}, fees ${usd(sum(y=>y.fee))}, trading ${usd(sum(y=>y.trading))}, held ${usd(h.inventory)}, bankers ${h.seats}${tail}`;}
  case 'insurers':{const w=(f:(y:S)=>number)=>sum(y=>y.work?f(y.work):0),two=(v:S)=>v?Array.from(v as number[]).reduce((a,b)=>a+Number(b),0):0;return `premium written ${usd(w(y=>y.written))}, earned ${usd(w(y=>y.earned))}, claims incurred ${usd(w(y=>two(y.incurred)))}, storms ${w(y=>y.storms?.length??0)}, policies' premium in force ${usd(h.work?.base??0)} (force ${Math.round(h.work?.force??0)}), teams ${h.seats}, state ${s.setup.homeState}${tail}`;}
  case 'communities':return `lent, placed and drawn ${usd(sum(y=>y.lent+y.placed+y.drawn))}, paid into funds ${usd(sum(y=>y.invested))}, credits ${usd(sum(y=>y.work.credits??0))}, taken back ${usd(sum(y=>y.work.taken??0))}, held ${JSON.stringify(h.stock)}, lost ${usd(sum(y=>y.work.chargedOff+y.work.lost-y.work.recovered))}${tail}`;
  case 'titleCompanies':return `files opened ${sum(y=>y.opened)}, closed ${sum(y=>y.closed)} (${(sum(y=>y.closed)/hs.length).toFixed(1)} a month), cancelled ${sum(y=>y.cancelled)}, elsewhere ${sum(y=>y.outside)}, fees ${usd(sum(y=>y.fees))}, premium kept ${usd(sum(y=>y.commission))}, mistakes ${usd(sum(y=>y.incurred))}, closers ${h.seats}${tail}`;
  case 'dataServices':return `accounts ${h.accounts} at the last close, transactions ${sum(y=>y.transactions)}, contracts signed ${sum(y=>y.order?.signs?.length??0)} of ${sum(y=>y.offers.length)} asked for, clients ${h.book.clients?.length??'?'}, billed ${usd(sum(y=>y.gross))}, credits ${usd(sum(y=>y.credit))}, the bank's charge ${usd(sum(y=>y.charge))}, people ${h.book.people}, steps ${h.book.steps}${tail}`;
  default:return '';
 }
}
function year(){
 const now=s.meta.monthIndex,from=now-12,r=engine.performance(s,{cut:'line',span:'trailing',books:'company'});
 if(r.why!==null){BAD(`month ${now-1}: the management accounts give no year: ${r.why}`);return;}
 const net=r.rows.reduce((a:number,x:S)=>a+x.figures.net,0);if(Math.abs(net-r.statement)>.5||Math.abs(r.totals.net-r.statement)>.5)BAD(`month ${now-1}: the rows' net ${net} and the statement's ${r.statement}`);
 const last=s.summaries.at(-1),turns=engine.breakEvens(s);
 SAY(`month ${now}: assets $${(last.totalAssets/1e8).toFixed(1)}M, deposits $${(last.deposits/1e8).toFixed(1)}M, equity $${((s.bank.capital?.totalCapital??0)/1e8).toFixed(1)}M of total capital, net income of the year $${(r.statement/1e8).toFixed(2)}M, rating ${s.supervision.ratings.at(-1)}, ${s.organization.fhcSince===null?s.organization.parent?'holding company':'no holding company':s.organization.restrictedSince===null?'financial holding company':'financial standing lost'}, action ${JSON.stringify(s.enforcement.action??s.enforcement.current?.kind??null)}`);
 for(const x of LINES){
  if(x.id===undefined){SAY(`  ${x.line}: not launched`);continue;}
  const b=kase(x.id),row=r.rows.find((y:S)=>y.key===x.line),t=tally[x.line]??{work:0,stopped:0,reasons:{}},turn=turns.find((y:S)=>y.id===x.id);
  const f=row?.figures,shared=f?f.revenue-f.provision-f.direct-f.pretax:0;
  const ownResult=f?f.revenue-f.provision-f.direct:0,o=own[x.line]??={run:0,under:-1,years:0};o.run+=ownResult;o.years++;if(o.run<0)o.under=now;
  SAY(`  ${x.line} #${x.id} ${b.status}, ${x.paid===undefined?'not opened':'opened'}, months at work ${t.work}, stopped ${t.stopped} ${JSON.stringify(t.reasons)}: ${volume(x,from)}`);
  if(f)SAY(`    ${x.line} income ${usd(f.revenue)} (fees ${usd(f.fees)}, gains ${usd(f.gains)}, transfer ${usd(f.ftp)}), provision ${usd(f.provision)}, own costs ${usd(f.direct)}, result on own costs ${usd(ownResult)}, common costs as charged ${usd(shared)} (allocated ${usd(f.allocated)}, overhead ${usd(f.overhead)}), before tax ${usd(f.pretax)}, by revenue ${usd(row.either.revenue)}, by risk weight ${usd(row.either.rwa)}, net ${usd(f.net)}, capital ${usd(f.capital)}, months with anything ${row.seen}; own costs since the start ${usd(o.run)}`);
  if(turn)SAY(`    ${x.line} break-even as the page tells it: ${JSON.stringify({measure:turn.measure,now:turn.now,at:turn.at,reached:turn.reached,most:turn.most,why:turn.why,over:turn.over,common:turn.common})}`);
  tally[x.line]={work:0,stopped:0,reasons:{}};
 }
 made.year=0;
}
let ids=0;const t0=Date.now(),stopped:Record<number,string>={};
try{for(let m=0;m<months&&s.status==='active';m++){
 orders();
 const twin=m%12===11?engine.load(engine.save(s)):null,before=s.bank.loans.material.nextId;
 engine.advanceMonth(s);look();
 made.year=(made.year??0)+s.bank.loans.material.nextId-before;ids+=s.bank.loans.material.nextId-before;
 if(twin){engine.advanceMonth(twin);if(engine.hash(twin)!==engine.hash(s))BAD(`month ${m}: a save goes on differently`);if(engine.hash(engine.load(engine.save(s)))!==engine.hash(s))BAD(`month ${m}: a save opens as another game`);}
 // What was signed and did not settle for the month's news is signed again; the reason is told at the end.
 for(const o of pays){const x=LINES.find(y=>y.id===o.id)!,done=o.action==='commit'?stands(x):child(o.id)?.history.at(-1)?.order?.amount===o.amount;
  if(!done){n('unsettled '+o.action+' '+x.line);const w='unsettled '+x.line+': '+(s.businesses.events.findLast((e:S)=>e.month===m&&e.id===o.id)?.message??'?').slice(0,160);why[w]=(why[w]??0)+1;if(o.action==='commit')delete x.paid;}
  else if(o.action==='capitalize'&&x.left>0)x.left-=o.amount;}
 for(const e of s.businesses.events)if(e.month===m&&/suspended/i.test(e.message))stopped[e.id]=e.message.slice(0,160);
 for(const x of LINES)if(x.id!==undefined&&x.paid!==undefined){const t=tally[x.line]??={work:0,stopped:0,reasons:{}},b=kase(x.id);if(b.status==='effective')t.work++;else{t.stopped++;const w=b.status+': '+(stopped[x.id]??'?');t.reasons[w]=(t.reasons[w]??0)+1;}}
 if(m%12===11)year();
}}catch(e:any){BAD('month '+s.meta.monthIndex+': '+String(e.stack).slice(0,900));}
if(s.meta.monthIndex<months&&!bad)SAY(`ended in month ${s.meta.monthIndex}: ${s.status} ${JSON.stringify(s.failure)}`);
for(const x of LINES){const o=own[x.line];SAY(`TOTAL ${x.line}: ${o?`result on own costs over the game ${usd(o.run)}, running total last under nothing at the June of month ${o.under}`:'nothing'}, ${x.id===undefined?'not launched':kase(x.id).status}`);}

{const {unpack,allocate}=await import(R+'src/businesses/profit.ts');
 const usd0=(v:number)=>(v/1e8).toFixed(3)+'M',cat=c;
 for(let y=12;y<=s.meta.monthIndex;y+=12){
  const say=(x:string)=>console.log(`PLAY why g${game} month ${y} ${x}`);
  const near=(a:any)=>a.month>=y-12&&a.month<y,ds=G.__draws.filter(near),lead=ds.filter((d:any)=>d.desk&&d.offer!=='none');
  const count=(xs:any[],k:(x:any)=>string)=>JSON.stringify(xs.reduce((o:any,x:any)=>{o[k(x)]=(o[k(x)]??0)+1;return o;},{}));
  if(ds.length){const over=lead.filter((d:any)=>d.offer!=='Within the hold');
   say(`requests ${ds.length}, with a desk that may lead that product ${lead.length}, over its hold ${over.length} worth ${usd0(over.reduce((a:number,d:any)=>a+d.asked,0))}; answers of the desk ${count(lead,d=>d.offer)}`);
   say(`refused of those over the hold ${count(G.__refused.filter((r:any)=>near(r)&&r.agent),r=>r.reason)}; sizes over the hold ${over.map((d:any)=>(d.asked/1e8).toFixed(1)).join(' ')}`);}
  for(const x of LINES){
   const by:any={};let all=0;
   for(let m=y-12;m<y;m++){const a=s.management.history[m];if(!a)continue;const rows=unpack(cat,a);
    for(const d of new Set(rows.map((r:any)=>r.driver).filter(Boolean)) as Set<string>){
     const part=allocate(rows.map((r:any)=>r.driver&&r.driver!==d?{...r,noninterestExpense:0}:r),a.method).filter((r:any)=>r.entity===1&&r.product.endsWith('.'+x.id)&&!r.driver);
     const got=part.reduce((n:number,r:any)=>n+r.allocated+r.overhead,0),pool=rows.filter((r:any)=>r.driver===d).reduce((n:number,r:any)=>n+r.noninterestExpense,0);
     by[d]??=[0,0];by[d][0]+=got;by[d][1]+=pool;all+=got;}}
   if(all)say(`${x.line} common costs ${usd0(all)}: ${Object.entries(by).map(([d,[a,b]]:any)=>`${d} ${usd0(a)} of ${usd0(b)}`).join(', ')}`);
  }
 }
 for(const e of s.businesses.events)if(/fail|default|suspend/i.test(e.message))console.log(`PLAY why g${game} event ${e.month} ${e.message.slice(0,220)}`);
 for(const x of LINES)if(x.line==='communityDesk')for(let y=12;y<=s.meta.monthIndex;y+=12){const hs=(deskOf(x)?.history??[]).filter((h:any)=>h.month>=y-12&&h.month<y);if(!hs.length)continue;const sum:any={};const add=(o:any,p:string)=>{for(const [k,v] of Object.entries(o??{}))if(typeof v==='number')sum[p+k]=(sum[p+k]??0)+v;};for(const h of hs){add(h,'');add(h.work,'work.');}
  console.log(`PLAY why g${game} community ${y} ${JSON.stringify(Object.fromEntries(Object.entries(sum).filter(([,v])=>v).map(([k,v]:any)=>[k,Math.round(v)])))}`);}
}
SAY(`loans made one by one over the game ${ids}; orders ${JSON.stringify(count)}`);
for(const [w,k] of Object.entries(why).sort((a,b)=>b[1]-a[1]).slice(0,25))SAY(`refused ${k} times: ${w}`);
console.log(`PLAY game ${game} seed ${seed}: ${s.meta.monthIndex} of ${months} months, ${s.status}, ${bad} bad, ${Math.round((Date.now()-t0)/1000)} s`);process.exit(bad?1:0);
