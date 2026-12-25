import {processingLine,servicesMarket,type BankConfig,type BusinessCase} from '@denovo/config';
import type {ChartOfAccounts} from '../accounting/coa';
import type {Catalog} from '../bank/catalog';
import {totalAssets} from '../bank/measures';
import {roundHalfAway as round} from '../core/money';
import {MONTHS_PER_YEAR as YEAR} from '../core/time';
import type {EngineParts} from '../game/month/parts';
import type {GameState} from '../game/state';
import {businessCatalog} from './catalog';
import {bookOf,requestsOf,servicesCharge,servicesDebts,ownerFree,sharedCosts,shareOf,wageOf,weakness,weakPrograms,type Close,type Desk} from './data-services';
import {accountsOf,conversion,conversionCost,conversionDue,creditOf,live,minimumOf,spoken} from './data-services-book';
import {affiliateRoom} from '../corporate/affiliates';
import {indication} from './economics';
import {allocate,unpack} from './profit';

const sum=<T>(xs:readonly T[],f:(x:T)=>number)=>xs.reduce((n,x)=>n+f(x),0);
/** Catalog 40 in the register of lines (appendix A): one subsidiary, accounts as volume, 5.l income, no license. Size is advice. */
export function registerDataServices(bank:BankConfig,chart:ChartOfAccounts){
 const q=bank.dataServices,p=bank.authority.profiles.find(p=>p.id===processingLine),books=bank.authority.books;
 if(p?.entity!=='bhc_sub'||p.power!=='ordinary')throw Error('Missing processing authority');
 const accounts={cash:bank.coa.roles.cash,bills:books.investment,owed:bank.coa.roles.accruedExpenses,fees:books.pickup},kpis=['accounts','transactions','clients','largest','credits','queue','margin'];
 return businessCatalog([{schemaVersion:1,id:p.id,name:'Data processing for other banks',family:'processing',entity:p.entity,
  legalGates:[{kind:'structure',value:'bhc',message:'Holding company required'}],approvals:[],licenses:[],recommendation:{minAssets:q.advice/100,note:p.note},
  launchModes:Object.fromEntries(p.modes.map(mode=>[mode,{oneTimeCost:mode==='buy'?0:q.platform.launch/100,delayMonths:bank.authority.newMonths,rampMonths:0}])),
  products:[],accounts,volumeMetric:'accounts',revenueModel:{engine:'processing',params:{price:q.price.account/100}},staffing:{templateId:'processing'},
  costs:{fixed:{platform:q.platform.monthly/100},perUnit:{account:q.platform.each/100,transaction:q.platform.transaction/100},steps:[{trigger:'accounts',oneTime:q.platform.setup/100,ongoing:q.platform.step/100}]},
  capital:{method:'rwa',riskWeight:bank.capital.riskWeights.otherAssets},macroFactors:[],synergies:[],addons:[],kpis,exit:{valuationBasis:'revenue',cycleSensitivity:bank.profit.cycleDiscount}}],bank,chart,{
  templates:new Map([['processing',[q.people.role]]]),approvals:[],macro:[],engines:new Map([['processing',{family:'processing',entities:['bhc_sub'],modes:['partner','build','liftout','buy'],metric:'accounts',products:[],
   accounts:{cash:'asset',bills:'asset',owed:'liability',fees:'noninterestIncome'},effects:[],kpis,validate(line){
    if(bank.coa.accounts.find(a=>a.code===line.accounts.fees)?.callReport?.line!=='RI 5.l'||line.launchModes.partner)throw Error('Expected RI 5.l and no partner route');
   }}]])});
}

/** External revenue less credits and direct cost, apart from what the bank charges it (12 §6). Bills lost are a direct cost. */
export const marginOf=(h:Close)=>({revenue:h.gross+h.fees,credits:h.credit,direct:h.cost+h.lost,margin:h.gross+h.fees-h.credit-h.cost-h.lost,charge:h.charge-h.struck});

/** Where a processor would stand. Cents by the month; `shared` is what the bank's shared costs come to beyond the charge the processor pays for them. */
export interface Resources {readonly wage:number;readonly prices:number;readonly charge:number;readonly shared:number;readonly setup:number;readonly least:number}
export interface ServiceQuote {readonly price:number;readonly requests:number;readonly stress:boolean}
/**
 * What the business would earn at any volume, on stated conditions, and the path to recovering its opening
 * (9.P1 common contract; 9.32). Clients come in the shares of the flow, each at its own minimum or bill. The
 * year at a volume holds that volume all year: outages, failures and their lost bills cost what they do on
 * average. The path signs the year's requests evenly once a team is there, converts them, loses some, and
 * rents steps and hires people as they come. The stressed case has half the requests and more who leave.
 */
export function studyServices(c:Catalog,r:Resources,x:ServiceQuote){
 const q=c.config.dataServices,{study,flow,platform,outage}=q,price=round(q.price.account*r.prices*x.price),at=(cents:number)=>cents*r.prices;
 const mean=(f:(z:(typeof flow.sizes)[number])=>number)=>sum(flow.sizes,z=>z.weight*f(z)),size=mean(z=>z.accounts);
 const billed=(z:{accounts:number})=>Math.max(minimumOf(q,z.accounts,price,r.prices),z.accounts*price),bill=mean(billed)/size;
 const down=outage.annual/YEAR,credit=down*mean(z=>creditOf(q,billed(z),(outage.least+outage.most)/2,outage.free))/size,lost=(q.failure.annual+(x.stress?q.failure.stress*study.stress:0))/YEAR*bill;
 const busy=sum(flow.transactions,v=>v)/flow.transactions.length,each=at(platform.each+busy*platform.transaction)+down*at(outage.each),unit=bill-credit-lost-each;
 const people=(n:number)=>Math.max(r.least,Math.ceil(n/q.people.accounts)),steps=(n:number)=>Math.max(1,Math.ceil(n/platform.accounts));
 const fixed=(n:number,held=steps(n),staff=people(n))=>at(platform.monthly+held*platform.step)+staff*r.wage+down*at(outage.fixed)+r.charge+r.shared;
 const year=(n:number)=>round(YEAR*(n*unit-fixed(n)));
 const most=study.steps*platform.accounts,crossings:number[]=[];
 // Costs stand still from one person or one step to the next, and the year moves one way between them: at most one change of sign, found by halving.
 const multiples=(by:number)=>Array.from({length:Math.ceil(most/by)},(_,k)=>k*by),blocks=[...new Set([...multiples(q.people.accounts),...multiples(platform.accounts)])].sort((a,b)=>a-b);
 let was=year(0)>=0;
 for(const [k,from] of blocks.entries()){
  const to=blocks[k+1]??most;
  for(const n of [from+1,to])if(year(n)>=0!==was){
   let low=n===to?from+1:from,high=n;
   while(high-low>1){const mid=Math.floor((low+high)/2);if(year(mid)>=0===was)low=mid;else high=mid;}
   crossings.push(high);was=!was;
  }
 }
 const first=crossings[0]??null;
 // Each step at its last account and at the next one's first, and where inside it the year first pays.
 const ladder=Array.from({length:study.steps},(_,k)=>{
  const from=k*platform.accounts+1,to=(k+1)*platform.accounts,inside=year(from)>=0?from:crossings.find(n=>n>=from&&n<=to&&year(n)>=0)??null;
  return {step:k+1,from,to,first:inside,full:year(to),next:k+1<study.steps?year(to+1):null};
 });
 // The path. A client of the middle size converts in `need` months; nobody signs before the team is hired.
 const start=1+c.config.staffing.hiring.staffMonths,need=conversion(q,size),monthly=x.requests*(x.stress?study.stress:1)*size/YEAR,cost=at(mean(z=>conversionCost(q,z.accounts))/size);
 const leaving=(q.leave.term*YEAR/(sum(flow.terms,v=>v)/flow.terms.length)+q.failure.annual+(x.stress?study.leaving+q.failure.stress*study.stress:0))/YEAR;
 let value=-r.setup,trough=value,last=0,n=0,held=1,losses=0;
 const signed:number[]=[];
 for(let m=1;m<=study.horizon;m++){
  const waiting=sum(signed.slice(-need),v=>v),room=most-n-waiting,now=m>=start?Math.min(monthly,Math.max(0,room)):0;
  const arriving=signed[m-1-need]??0;
  n=n*(1-leaving)+arriving;signed.push(now);
  const converting=signed.slice(-need),spokenFor=n+sum(converting,v=>v),wanted=Math.max(held,Math.ceil(spokenFor/platform.accounts));
  const staff=m<start?0:Math.max(r.least,Math.ceil(n/q.people.accounts)+q.convert.people*Math.ceil(sum(converting,v=>v)/size));
  const income=n*unit-fixed(n,held,staff)-sum(converting,v=>v)*cost/need*(1+q.convert.slip)-(wanted-held)*at(platform.setup);
  held=wanted;
  if(income<0)losses-=income;
  value+=income;trough=Math.min(trough,value);
  if(value<0)last=m;
 }
 const sustained=last<study.horizon&&year(Math.floor(n))>0?last+1:null;
 return {x,unit:YEAR*unit,bill,size,fixed:round(fixed(0)),crossings,first,ladder,reached:Math.floor(n),atReached:year(Math.floor(n)),distance:first===null?null:first-Math.floor(n),
  losses:round(losses),trough:round(trough),value:round(value),sustained};
}
export type Study=ReturnType<typeof studyServices>;
export function againstBands(c:Catalog,z:Pick<Study,'first'|'sustained'>){
 const {bands}=c.config.dataServices,within=(v:number|null,[low,high]:readonly [number,number])=>v===null?null:v<low?'below':v>high?'above':'within';
 return {accounts:within(z.first,bands.accounts),months:within(z.sustained,bands.months)};
}

/** What the bank's shared costs come to beyond the charge the processor pays for them, a month over the last year, on one basis of the management accounts. */
export function sharedCost(c:Catalog,s:GameState,id:number,method:'revenue'|'rwa'){
 const rows=s.management.history.slice(-YEAR).flatMap(h=>allocate(unpack(c,h),method)).filter(f=>f.entity===1&&f.product==='affiliate.'+id&&f.noninterestIncome);
 return Math.round(sum(rows,f=>f.allocated+f.overhead-f.noninterestIncome)/Math.max(1,rows.length));
}
/** The break-even at three prices, calm and stressed, at the pace the flow expects: from the desk as it stands, or before there is one from the bank's pay today and what the bank would charge now for the study's two shared people at the market's quotes. */
export function servicesQuote(parts:Pick<EngineParts,'catalog'|'markets'>,s:GameState,b?:BusinessCase,d?:Desk){
 const c=parts.catalog,q=c.config.dataServices,h=d?.history.at(-1),route=b?.terms.route,signed=b?.terms.dataServices,cost=sharedCosts(parts,s),market=servicesMarket(q,s.staff.prices);
 const terms=signed??{licensor:'',people:q.study.people,...market,accepted:true as const,approved:true as const};
 const r:Resources={wage:wageOf(parts,s),prices:s.staff.prices,charge:shareOf(c,terms,b?s.meta.monthIndex-b.signed:0,cost,s.staff.prices).charge,shared:b&&h?sharedCost(c,s,b.id,s.management.method):0,setup:round(q.platform.launch*s.staff.prices),least:route&&'producers' in route?route.producers:q.study.team};
 return {recommended:q.advice,resources:r,market:{...market,most:q.affiliate.most},basis:'Per year, all accounts priced alike. A person serves so many accounts and a step of the platform holds so many: each is a step in the costs and may undo a profit. The path signs the requests a processor hears of, converts them for months at its own cost, and loses some.',
  cases:q.study.prices.flatMap(price=>[false,true].map(stress=>{const z=studyServices(c,r,{price,requests:q.study.requests[1],stress});return {...z,bands:againstBands(c,z)};}))};
}

/** What the business might fetch on its last twelve closes (12 §7). Signed contracts, clients' deposits and unpaid bills are no part of it, and there is no buyer. */
export function servicesValuation(c:Catalog,s:GameState,b:BusinessCase,d:Desk|undefined){
 const history=d?.history.slice(-YEAR)??[],now=history.at(-1),first=history[0],annual=YEAR/Math.max(1,history.length),yearly=(f:(h:Close)=>number)=>Math.round(annual*sum(history,f));
 const facts=history.flatMap(h=>{const a=s.management.history[h.month];return a?allocate(unpack(c,a),a.method).filter(f=>f.entity>0&&(f.product==='business.'+b.id||f.product==='affiliate.'+b.id)):[];});
 const revenue=yearly(h=>marginOf(h).revenue-h.credit),pretax=Math.round(annual*sum(facts,f=>f.pretax)),volume=sum(history,h=>h.accounts),quality=volume?sum(history,h=>h.served)/volume:0;
 const growth=first?.accounts&&now?now.accounts/first.accounts-1:0,worth=(stress:boolean)=>indication(c.config.profit,revenue,pretax,quality,growth,stress);
 const kept=revenue&&now?Math.round((revenue-yearly(h=>h.cost+h.lost+h.charge))/revenue*1e4)/1e4:null;
 return {months:history.length,revenue,pretax,quality,growth,
  sale:{indication:worth(false),adverse:worth(true),offer:b.offer??null,buyer:null,proceeds:0,basis:'An indication only. There is no buyer, and nothing is paid or handed over before a closing on the marketplace. Contracts, deposits held and bills stay with the subsidiary.'},
  // What a partner would have to leave of each bill for the owner to be no worse off without the platform.
  conversion:{evenShare:kept,available:false,proceeds:0,basis:'Not available: handing clients to another processor for a share of its bills is that firm’s contract with them, not this business. The share is what the subsidiary keeps of its bills now.'},
  obligations:{deposits:now?.held??0,bills:now?.bills??0,unpaid:now?.unpaid??0,owedToBank:now?.owed??0}};
}

const guidance=(c:Catalog,prices:number)=>{
 const q=c.config.dataServices,n=(v:number)=>v.toLocaleString('en-US'),market=servicesMarket(q,prices),usd=(cents:number)=>'$'+n(Math.ceil(cents/100));
 return 'Other banks ask each month for a processor and wait one month for an answer. They are outside banks: none is a bank of this game, and none of their accounts becomes a deposit, a customer or a loan of yours. A contract sets the price of an account a month, a monthly minimum, the term, the notice either side gives and how long an outage may last before the client gets money back. You sign each one yourself, in every mode. '+
  'A conversion takes '+q.convert.months+' months or more and costs money every month before the first bill: the subsidiary must have its whole cost in cash, at today’s prices, as you sign. Each step of the platform holds '+n(q.platform.accounts)+' accounts: a contract that does not fit is refused, and a new step takes '+q.platform.lag+' months. Too few people leave work waiting, which is not billed and gives clients a reason to leave. '+
  'A client that leaves in a downturn owes a fee for the months left of the term it signed, and none past its end. An outage gives each client a credit up to its contract’s cap and costs a repair. The bank’s own outages change nothing here, and this platform’s change nothing at the bank. '+
  'The subsidiary pays the bank each month for shared people and platform. The charge recovers what the bank itself pays its operations and technology people and for its core and digital platforms, and no more. A person’s time is billed at the highest of three prices: the market’s today, the market’s as the game opened raised '+Math.round(100*q.price.raise)+'% for each full year since you signed, and what the person costs the bank. It is never billed over the price you signed, raised the same way, nor for more people than the bank has. After many years the second can stand well over the market’s. The platform is billed at the signed price, up to what the bank pays for it. An agreement signed today asks at least '+usd(market.person)+' a month for a person and '+usd(market.platform)+' for the platform, and at most '+q.affiliate.most+' times that. A person who costs the bank less than is charged leaves it a gain on the hours it lends. The charge is on both books and in none of the group’s, nor is that gain. The subsidiary pays its other bills first. What it cannot pay the bank stands only as far as Regulation W and its clients’ bills cover it. The bank takes the rest back off its income and lends no more people until it can pay. Clients’ deposits are kept apart from its own cash: neither a bill nor its tax is paid with them, and while it holds one, or owes anybody, the bank makes it no loan. '+
  'Four things stop new clients: a bill left unpaid (give it capital, then restart), a hold by the bank’s supervisors, capital that would not pass before the step is taken, and no people yet. A compliance program under its line warns and stops nothing by itself. A policy or a department head hires people and rents steps inside the bounds set here and signs nothing. '+
  'To close the business, stop its intake: conversions are cancelled and their deposits returned, live clients get their notice, and the team and contracts are paid off once at the end. What is left can then go home on a new order. Size advice locks nothing. Forecasts bring no new clients, no failures and no outages, only what outages cost on average.';
};
/** Catalog 40 as the player sees it: who is asking, who is served, how full the platform is, the margin, and how much rests on one client. */
export function servicesView(parts:Pick<EngineParts,'catalog'|'markets'>,s:GameState,b:BusinessCase,d:Desk|undefined){
 const c=parts.catalog,q=c.config.dataServices,month=s.meta.monthIndex-1,current=d?.history.at(-1),book=d?bookOf(d):null,name=(client:number)=>'Client bank '+client;
 const lines=current?.lines??[],most=lines.reduce((n,l)=>Math.max(n,l.gross-l.credit),0),billed=sum(lines,l=>l.gross-l.credit),largest=lines.find(l=>l.gross-l.credit===most&&most>0),capacity=book?(book.steps+book.building.length)*q.platform.accounts:0;
 const trailing=(d?.history.slice(-YEAR)??[]).map(marginOf),margin=(['revenue','credits','direct','margin','charge'] as const).reduce((o,k)=>({...o,[k]:sum(trailing,m=>m[k])}),{} as ReturnType<typeof marginOf>);
 return {current,policy:d?.policy,requests:(d?requestsOf(d):[]).map(x=>({...x,name:name(x.client),months:conversion(q,x.accounts),conversion:conversionDue(q,x.accounts,s.staff.prices),fits:x.accounts<=capacity-spoken(q,book?.clients??[],month+1)})),
  clients:(book?.clients??[]).map(x=>({...x,name:name(x.client),volume:live(x,month)?accountsOf(q,x,month):0,share:billed?(lines.filter(l=>l.client===x.client).reduce((n,l)=>n+l.gross-l.credit,0))/billed:0})),
  capacity:{accounts:capacity,spoken:book?spoken(q,book.clients,month+1):0,steps:book?.steps??0,building:book?.building??[],people:book?.people??0,hires:book?.hires??[],carry:current?.carry??0},
  // One client's share of the month's bills, and the month without it: its bill gone, the costs it leaves behind still there.
  largest:largest&&current?{name:name(largest.client),share:most/billed,without:marginOf(current).margin-most+round(current.input.prices*(largest.served*q.platform.each+largest.served*(book?.clients.find(x=>x.client===largest.client)?.transactions??0)*q.platform.transaction))}:null,
  margin:{month:current?marginOf(current):null,trailing:margin},
  // What the bank lends and recovers now beside what was agreed, and the credit a charge left unpaid may come to.
  affiliate:b.terms.dataServices?{agreed:b.terms.dataServices.people,has:sharedCosts(parts,s),now:shareOf(c,b.terms.dataServices,s.meta.monthIndex-b.signed,sharedCosts(parts,s),s.staff.prices),charged:current?servicesCharge(s.entityBooks,b.id,month):0,lent:current?.input.lent??0,owed:current?.owed??0,takenBack:current?.struck??0,
   limit:affiliateRoom(s.bank.capital?.totalCapital??0,[],1).single}:null,
  // Under the line a program is a warning with what it may cost. It stops nothing.
  controls:{least:c.config.service.compliance,weak:weakPrograms(c,s),consequence:weakPrograms(c,s).length?weakness(c):null},
debts:d?servicesDebts(s,d.id):0,free:ownerFree(c,s),advice:q.advice,recommended:totalAssets(c,s.bank.ledger.balances)>=q.advice,
  breakEven:servicesQuote(parts,s,b,d),valuation:servicesValuation(c,s,b,d),guidance:guidance(c,s.staff.prices),
  partner:'Partner is not offered: selling another firm’s processing is that firm’s contract with the client. Buying a processor is a proposal only until the marketplace opens.'};
}
