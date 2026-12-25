import {FILE_KINDS,type BankConfig,type BusinessTerms,type ClosingPrice,type DeskPolicy} from '@denovo/config';
import {exp,log} from '../core/dmath';
import {roundHalfAway as round} from '../core/money';

/**
 * A title company's month on files alone (catalog 38), without books or state: what the bank's own home loans did,
 * which of them the company was chosen for, which closed, and what was earned and got wrong. Every month is worked
 * again from its record when a game is loaded.
 */
export type Pair=[number,number];
export type Channel=DeskPolicy['channel'];
/** New applications of a month by the channel they came through: cents, and the part that refinances an older loan. */
export interface Lot {channel:Channel;amount:number;refi:number}
/** What the bank's own first-lien home loans did in a month, cents: applications taken on, loans closed, and what is still on its way. */
export interface Flow {lots:Lot[];closed:number;left:number}
/** The applications of one month: how much the bank took on (`of`), how much of it is still to close or fall through (`bank`), and the files the company was given on them. */
export interface Vintage {month:number;of:number;bank:number;files:Pair}
/** A mistake the company answers for. `memo` is the part the title insurer bears, never on the company's books. */
export interface Claim {due:number;amount:number;memo:number}
/** What a month hands to the next. `won` holds dollars not yet a whole file, by kind, in cents; `through` the parts of a file by which closings were rounded down. */
export interface Book {vintages:Vintage[];won:Pair;through:Pair;claims:Claim[];/** The insurer's part of premiums, taken in and not yet sent on. */held:number}
export const emptyBook=():Book=>({vintages:[],won:[0,0],through:[0,0],claims:[],held:0});

const add=(a:Pair,b:Pair):Pair=>[a[0]+b[0],a[1]+b[1]];
export const sum=(xs:readonly number[])=>xs.reduce((a,b)=>a+b,0);
/** Files of an application month that are still open: none leaves before its share of the bank's loans has. */
const openOf=(v:Vintage,k:0|1)=>v.of?Math.ceil(v.files[k]*v.bank/v.of):0;
export const openFiles=(b:Book|undefined):Pair=>(b?.vintages??[]).reduce<Pair>((n,v)=>add(n,[openOf(v,0),openOf(v,1)]),[0,0]);
export const reserveOf=(b:Book|undefined)=>sum((b?.claims??[]).map(x=>x.amount));
/** Mistakes past their date and not paid, for want of cash. */
export const lateOf=(b:Book|undefined,month:number)=>sum((b?.claims??[]).filter(x=>x.due<=month).map(x=>x.amount));

/** The part of the bank's borrowers who choose the company, by how they came to the bank, at a price, and never over the player's own bound. */
export const chosen=(c:BankConfig,channel:Channel,price:ClosingPrice,most:number)=>Math.min(most,c.titleCompany.reach[channel]*c.titleCompany.pull[price]);

/**
 * Files opened, closed and cancelled. `licensed` is the part of the bank's home lending in states where the company
 * may work; `room` the files its people can open. Loans leave oldest first, as the bank closes them; a file closes
 * with its loan and is cancelled with it.
 */
export function moveFiles(c:BankConfig,month:number,x:{licensed:number;price:ClosingPrice;share:number;room:number},flow:Flow,prior:Book|undefined,before:number){
 const {ticket}=c.mortgage,taken=sum(flow.lots.map(l=>l.amount)),won:Pair=prior?[...prior.won]:[0,0],through:Pair=prior?[...prior.through]:[0,0];
 let eligible=0;
 for(const l of flow.lots){
  const here=x.licensed>=1?l.amount:Math.floor(l.amount*x.licensed),ours=Math.floor(here*chosen(c,l.channel,x.price,x.share)),again=round(ours*l.refi);
  eligible+=here;won[0]+=ours-again;won[1]+=again;
 }
 const asked:Pair=[Math.floor(won[0]/ticket),Math.floor(won[1]/ticket)];
 won[0]-=asked[0]*ticket;won[1]-=asked[1]*ticket;
 // Files over what its people can open go to another provider. The bank's loans never wait for them.
 const purchase=Math.min(asked[0],x.room),opened:Pair=[purchase,Math.min(asked[1],x.room-purchase)],outside=sum(asked)-sum(opened);
 const vintages=(prior?.vintages??(before?[{month:month-1,of:before,bank:before,files:[0,0] as Pair}]:[])).map(v=>({...v}));
 const total=sum(vintages.map(v=>v.bank))+taken,start=openFiles({...emptyBook(),vintages});
 if(taken)vintages.push({month,of:taken,bank:taken,files:opened});
 const done=Math.min(flow.closed,total-flow.left),gone=total-flow.left,held=openFiles({...emptyBook(),vintages});
 let leaving=gone;
 for(const v of vintages){const part=Math.min(v.bank,leaving);v.bank-=part;leaving-=part;}
 const book=vintages.filter(v=>v.bank),open=openFiles({...emptyBook(),vintages:book});
 const closed:Pair=[0,0];
 for(const k of [0,1] as const){
  const left=held[k]-open[k];
  if(done===gone){closed[k]=left;continue;}
  if(!done)continue;
  const n=left*(done/gone)+through[k];
  closed[k]=Math.min(left,Math.floor(n+1e-9));through[k]=Math.max(0,n-closed[k]);
 }
 const cancelled:Pair=[held[0]-open[0]-closed[0],held[1]-open[1]-closed[1]];
 return {vintages:book,won,through,start,opened,outside,eligible,closed,cancelled,open,bank:{before:total-taken,taken,closed:done,fell:gone-done,left:flow.left}};
}
export type Moved=ReturnType<typeof moveFiles>;

/** What closings pay: the company's fee, the premium the borrower pays for a policy, the part the company keeps for selling it, and what it owes the title insurer. */
export function earn(c:BankConfig,closed:Pair,price:ClosingPrice,sells:boolean){
 const q=c.titleCompany,fees=sum(closed)*q.fee[price];
 const premium=sells?sum(FILE_KINDS.map((k,i)=>Number(closed[i])*round(c.mortgage.ticket*q.premium[k]))):0,commission=round(premium*q.agent);
 return {fees,premium,commission,owed:premium-commission,income:fees+commission};
}

/** The company's own part of a mistake: up to the deductible on a policy it sold, and all of it where it sold none. Never over the loan. */
export function ownPart(c:BankConfig,loss:number,sells:boolean){
 return Math.min(loss,sells?c.titleCompany.errors.deductible:c.mortgage.ticket);
}
/** The same on average, for a file with a mistake. */
export function meanPart(c:BankConfig,sells:boolean){
 const {mean,deductible}=c.titleCompany.errors;
 return mean*(1-exp(-(sells?deductible:c.mortgage.ticket)/mean));
}
/** Mistakes in a month's closings, each at its whole size. */
export function drawErrors(c:BankConfig,closed:number,odds:()=>number,size:()=>number){
 const {odds:chance,mean}=c.titleCompany.errors,out:number[]=[];
 for(let i=0;i<closed;i++)if(odds()<chance)out.push(Math.max(1,Math.min(c.mortgage.ticket,round(-mean*log(1-size())))));
 return out;
}
/** Books the month's mistakes and pays what has come due, as far as the cash goes. Without draws, a forecast's month, what they cost on average. */
export function answer(c:BankConfig,month:number,closed:number,losses:readonly number[]|null,sells:boolean,prior:readonly Claim[],cash:number){
 const due=month+c.titleCompany.errors.delay,{mean,odds}=c.titleCompany.errors;
 const fresh:Claim[]=losses?losses.map(n=>({due,amount:ownPart(c,n,sells),memo:n-ownPart(c,n,sells)}))
  :closed?[{due,amount:round(closed*odds*meanPart(c,sells)),memo:round(closed*odds*(mean*(1-exp(-c.mortgage.ticket/mean))-meanPart(c,sells)))}].filter(x=>x.amount):[];
 let left=Math.max(0,cash);
 const claims:Claim[]=[];
 let paid=0;
 for(const x of prior){
  const pay=x.due<=month?Math.min(x.amount,left):0;
  left-=pay;paid+=pay;
  if(x.amount-pay)claims.push({...x,amount:x.amount-pay});
 }
 return {incurred:sum(fresh.map(x=>x.amount)),insured:sum(fresh.map(x=>x.memo)),mistakes:losses?losses.length:null,paid,claims:[...claims,...fresh]};
}
/** A partner does the work of its files and keeps its part of what they pay. */
export const partnerPart=(route:BusinessTerms['route'],income:number)=>route.mode==='partner'?income-round(income*route.bankShare):0;
