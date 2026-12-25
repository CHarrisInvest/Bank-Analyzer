import {FUND_KINDS,type communityConfig,type CreditProgram,type FundKind,type FundPaper,type FundTerms,type TaxCreditsConfig} from '@denovo/config';
import {roundHalfAway as round} from '../core/money';
import {MONTHS_PER_YEAR as YEAR} from '../core/time';

/**
 * Tax credit funds of catalog 37 (12 §4.7, 17 §2), apart from any state: whether a fund's credits are good,
 * what a month brings, what a failure takes back, when the investment is written down and how its cost runs
 * off in tax expense. A month is a function of the one before, so a save can work it again.
 */
export const isFund=(kind:string):kind is FundKind=>FUND_KINDS.some(k=>k===kind);
/** The rules of credits, the calendar year of a month, and the rate a dollar of losses saves tax at. */
export interface FundRules {credits:TaxCreditsConfig;year:(month:number)=>number;rate:number}
/**
 * `credits` and `losses` are what the fund should still pass to the bank, `got` the credits it has had by tax
 * year, less those of a share that failed. `amount` is what was promised, `funded` what is paid, `balance`
 * what the books carry. `service` is the first month that brings anything.
 */
export interface Fund {kind:FundKind;service:number;amount:number;funded:number;balance:number;credits:number;losses:number;got:[year:number,amount:number][]}

/** Why a fund's credits are not good, or nothing. `opened` is the month it is signed and `year` gives a month's calendar year. */
export function unfit(q:TaxCreditsConfig,kind:FundKind,p:FundPaper|null,opened:number,year:(month:number)=>number){
 if(!p)return 'No evidence of an allocation';
 if(p.signed>opened||opened-p.signed>q.fresh)return 'Evidence out of date';
 if(year(kind==='lihtc'?p.service:opened)>p.allocated+q[kind].within)return 'Allocation lapsed';
 return kind==='nmtc'&&p.income>q.lowIncome?'Not in a low-income community':'';
}

/** What the credit year of month `k` of service (the first is 1) weighs, or nothing in a month without a credit. */
const weight=(p:CreditProgram,k:number)=>k<1||!p.monthly&&(k-1)%YEAR?0:p.years[Math.floor((k-1)/YEAR)]??0;
/** The same of month `k` and all after it, by whole years. */
function weightLeft(p:CreditProgram,k:number){
 const at=Math.max(1,k)-1,year=Math.floor(at/YEAR),past=at%YEAR,own=p.years[year]??0;
 let n=p.monthly?own*(YEAR-past):past?0:own;
 for(let y=year+1;y<p.years.length;y++)n+=Number(p.years[y])*(p.monthly?YEAR:1);
 return n;
}
/** `of` × `n` ÷ `d` in whole cents, half up, with no loss in the product. */
function part(of:number,n:number,d:number){
 return d>0?Number((2n*BigInt(of)*BigInt(n)+BigInt(d))/(2n*BigInt(d))):0;
}
/** The credits and losses of month `k` of service, of what is left: the last of either brings all that remains. */
export function monthOf(p:CreditProgram,k:number,credits:number,losses:number){
 const w=weight(p,k);
 return {credit:w?part(credits,w,weightLeft(p,k)):0,loss:p.losses&&k>=1&&k<=p.compliance?part(losses,1,p.compliance-k+1):0};
}
/** Of credits claimed on a share that fails after `m` whole months of service, what is taken back: all, or what was claimed ahead of an even pace over the months watched. */
export function takenBack(p:CreditProgram,m:number,claimed:number){
 return m>=p.compliance?0:p.takenBack==='all'?claimed:part(claimed,p.compliance-Math.max(m,p.years.length*YEAR),p.compliance);
}
/** What the investment should still bring, cents: credits at face, and losses at the rate they save tax. */
export const benefits=(credits:number,losses:number,rate:number)=>credits+round(losses*rate);

export interface FundMonth {
 fund:Fund|null;credit:number;loss:number;
 /** Credits that will never come: of a share that failed, or of a month with an installment overdue. */lostCredit:number;
 /** Credits taken back, by the tax year they were earned in. */taken:[year:number,amount:number][];
 impaired:number;amortized:number;
}
/**
 * A month of a fund: the share `failed` of it goes first, then the investment is written down to what it can still bring, then the
 * month's benefits come and its cost runs off with them. With an installment overdue (`behind`) the month's
 * benefits are lost. Where nothing is drawn (a forecast, or a given economy) `odds` says how likely the failure is:
 * that part of the share goes, and that part of what a whole failure would write down. A fund is done once its last month is past, or nothing is left of it to come or to be
 * taken back, and the bank owes it nothing.
 */
export function fundMonth(q:TaxCreditsConfig,x:Fund,month:number,year:number,share:number,behind:boolean,rate:number,odds:number|null=null):FundMonth{
 const failed=odds===null?share:odds*share,usual=odds===null?0:round(odds*fundMonth(q,x,month,year,share,behind,rate).impaired);
 const p=q[x.kind],k=month-x.service+1,watched=k<=p.compliance?failed:0,cut=(n:number)=>round(n*watched);
 const unpaid=x.amount-x.funded;
 let credits=x.credits-cut(x.credits),losses=x.losses-cut(x.losses),lostCredit=cut(x.credits);
 const amount=x.amount-cut(unpaid),taken:FundMonth['taken']=[];
 let got=x.got.map(([y,n])=>{
  const gone=cut(n),owed=takenBack(p,Math.max(0,k-1),gone);
  if(owed)taken.push([y,owed]);
  return [y,n-gone] as [number,number];
 }).filter(g=>g[1]);
 const due=monthOf(p,k,credits,losses),paid=behind?{credit:0,loss:0}:due;
 if(behind){credits-=due.credit;losses-=due.loss;lostCredit+=due.credit;}
 const left=benefits(credits,losses,rate),impaired=Math.max(0,Math.min(x.balance,Math.max(usual,x.balance+amount-x.funded-left)));
 let balance=x.balance-impaired;
 credits-=paid.credit;losses-=paid.loss;
 const amortized=part(balance,left-benefits(credits,losses,rate),left);
 balance-=amortized;
 if(paid.credit)got=got.at(-1)?.[0]===year?got.map((g,i)=>i===got.length-1?[year,g[1]+paid.credit]:g):[...got,[year,paid.credit]];
 const fund:Fund={...x,amount,balance,credits,losses,got};
 const over=k>=p.compliance||!credits&&!losses&&!got.length;
 return {fund:over&&amount===x.funded&&!balance?null:fund,credit:paid.credit,loss:paid.loss,lostCredit,taken,impaired,amortized};
}

type Rules=typeof communityConfig;
const span=(q:FundRules,kind:FundKind,service:number)=>service+q.credits[kind].compliance-1;
const cent=(x:number)=>Math.round(100*x)/100;
/**
 * A fund's share on offer at the end of `month`, to be signed in the next: its size, its price and its paper. One
 * paper in `bad` is missing, stale, of a lapsed allocation or, for a new markets fund, of a county too well off.
 */
export function offered(q:Rules,x:FundRules,month:number,u:()=>number){
 const {funds:f}=q,kind:FundKind=u()<f.housing?'lihtc':'nmtc',t=f[kind],opened=month+1,law=x.credits[kind];
 const pick=(n:number)=>Math.min(n-1,Math.floor(u()*n)),between=([a,b]:readonly [number,number])=>cent(a+(b-a)*u());
 const amount=t.sizes[pick(t.sizes.length)] as number,service=t.service[pick(t.service.length)] as number,price=between(t.price);
 const fault=u()<f.bad?1+pick(kind==='nmtc'?4:3):0,dated=x.year(kind==='lihtc'?opened+service:opened);
 const paper:FundPaper={allocated:dated-(fault===3?law.within+1:pick(law.within+1)),service:opened+service,income:between(fault===4?f.income.bad:f.income.good),
  signed:opened-(fault===2?x.credits.fresh:0)-1-pick(x.credits.fresh)};
 return {kind,amount,rate:0,months:span(x,kind,service),draws:t.draws,fund:{price,service,paper:fault===1?null:paper} as FundTerms};
}
/** Whether a fund on offer is one that could have been. */
export function possible(q:Rules,x:FundRules,month:number,o:{kind:FundKind;amount:number;rate:number;months:number;draws:number;fund?:FundTerms|undefined}){
 const t=q.funds[o.kind],f=o.fund,p=f?.paper,opened=month+1,{good,bad}=q.funds.income,law=x.credits[o.kind],within=(n:number,[a,b]:readonly [number,number])=>n>=a&&n<=b&&cent(n)===n;
 return !!f&&t.sizes.includes(o.amount)&&t.service.includes(f.service)&&within(f.price,t.price)&&o.rate===0&&o.draws===t.draws&&o.months===span(x,o.kind,f.service)&&
  (!p||p.service===opened+f.service&&p.signed<opened&&p.signed>=opened-2*x.credits.fresh&&(within(p.income,good)||o.kind==='nmtc'&&within(p.income,bad))&&
   within(x.year(o.kind==='lihtc'?p.service:opened)-p.allocated,[0,law.within+1])&&
   Number(opened-p.signed>x.credits.fresh)+Number(x.year(o.kind==='lihtc'?p.service:opened)-p.allocated>law.within)+Number(!within(p.income,good))<=1);
}
/** What the bank is due from a share as it signs it: credits only on a good paper, losses on any. */
export function expected(q:Rules,x:FundRules,kind:FundKind,f:FundTerms,amount:number,opened:number){
 return {credits:unfit(x.credits,kind,f.paper,opened,x.year)?0:round(amount/f.price),losses:round(amount*q.funds[kind].losses)};
}
