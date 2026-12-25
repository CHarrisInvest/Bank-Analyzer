import type {CreditProgram,TaxCreditsConfig} from '@denovo/config';
import {roundHalfAway as round} from '../core/money';
import {MONTHS_PER_YEAR as YEAR} from '../core/time';

/**
 * Tax credit funds of catalog 37 (12 §4.7, 17 §2), apart from any state: whether a fund's credits are good,
 * what a month brings, what a failure takes back, when the investment is written down and how its cost runs
 * off in tax expense. A month is a function of the one before, so a save can work it again.
 */
export type FundKind='lihtc'|'nmtc';
/** What a fund shows for its credits: the year they were allocated, the month in service, the county's median income against its area's, and the month the paper was signed. */
export interface Paper {allocated:number;service:number;income:number;signed:number}
/**
 * `credits` and `losses` are what the fund should still pass to the bank, `got` the credits it has had by tax
 * year, less those of a share that failed. `amount` is what was promised, `funded` what is paid, `balance`
 * what the books carry. `service` is the first month that brings anything.
 */
export interface Fund {kind:FundKind;service:number;amount:number;funded:number;balance:number;credits:number;losses:number;got:[year:number,amount:number][]}

/** Why a fund's credits are not good, or nothing. `opened` is the month it is signed and `year` gives a month's calendar year. */
export function unfit(q:TaxCreditsConfig,kind:FundKind,p:Paper|null,opened:number,year:(month:number)=>number){
 if(!p)return 'No evidence of an allocation';
 if(p.signed>opened||opened-p.signed>q.fresh)return 'Evidence out of date';
 if(year(kind==='lihtc'?p.service:opened)>p.allocated+q[kind].within)return 'Allocation lapsed';
 return kind==='nmtc'&&p.income>q.lowIncome?'Not in a low-income community':'';
}

/** What the credit year of month `k` of service (the first is 1) weighs, or nothing in a month without a credit. */
const weight=(p:CreditProgram,k:number)=>k<1||!p.monthly&&(k-1)%YEAR?0:p.years[Math.floor((k-1)/YEAR)]??0;
function weightLeft(p:CreditProgram,k:number){
 let n=0;
 for(let j=Math.max(1,k);j<=p.years.length*YEAR;j++)n+=weight(p,j);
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
 * A month of a fund: the share `failed` of it goes first (all or nothing of a share in the game, what is
 * usual where nothing is drawn), then the investment is written down to what it can still bring, then the
 * month's benefits come and its cost runs off with them. With an installment overdue (`behind`) the month's
 * benefits are lost. A fund is done once its last month is past, or nothing is left of it to come or to be
 * taken back, and the bank owes it nothing.
 */
export function fundMonth(q:TaxCreditsConfig,x:Fund,month:number,year:number,failed:number,behind:boolean,rate:number):FundMonth{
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
 const left=benefits(credits,losses,rate),impaired=Math.max(0,Math.min(x.balance,x.balance+amount-x.funded-left));
 let balance=x.balance-impaired;
 credits-=paid.credit;losses-=paid.loss;
 const amortized=part(balance,left-benefits(credits,losses,rate),left);
 balance-=amortized;
 if(paid.credit)got=got.at(-1)?.[0]===year?got.map((g,i)=>i===got.length-1?[year,g[1]+paid.credit]:g):[...got,[year,paid.credit]];
 const fund:Fund={...x,amount,balance,credits,losses,got};
 const over=k>=p.compliance||!credits&&!losses&&!got.length;
 return {fund:over&&amount===x.funded&&!balance?null:fund,credit:paid.credit,loss:paid.loss,lostCredit,taken,impaired,amortized};
}
