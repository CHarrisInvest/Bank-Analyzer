/**
 * Independent worksheet for the break-even study of community development (catalog 37, Phase 9 stage 30). Every
 * figure is written out here as the frozen config has it, and one share of each fund is followed by sums in
 * dollars that use none of the production formulas; then each case is set beside `studyCommunity`. A difference of
 * more than a few dollars in an amount, or of anything in a count, stops the example.
 */
import type {Catalog} from '../src/bank/catalog';
import {communityBands,studyCommunity,type CommunityQuote,type CommunityStudy,type Resources} from '../src/businesses/community-economics';

const $=100,M=1_000_000*$,SUM=(xs:readonly number[])=>xs.reduce((a,b)=>a+b,0);
/** The cases (community.json, `study`), by hand. */
export const CASES={assets:[1_000*M,3_000*M,10_000*M],volumes:[.5,1,2],prices:[0,.5,1]};
export const BANDS={lihtc:[.04,.07],nmtc:[.05,.09],invested:[6*M,25*M],months:[24,120]} as const;
const TAX=.27,LOADING=1.32,TICKET=2_250_000*$;
const HOMES={price:[.84,.92],service:18,months:180,credits:120,draws:4,losses:1,failure:.01,share:.1},MARKET={price:[.8,.86],service:1,months:84,credits:84,draws:1,losses:0,failure:.005,share:1};
const FIVES=[5,5,5,6,6,6,6];
/** What the accounts add to the curve on whatever a desk holds: 0.35 points for money of a year or longer; and on its loans 0.15 more for the right to repay early. */
const OVER=.0035,EARLY=.0015;
/** A dollar put into a fund: by month, its cash after tax, what it earns, and what is carried or owed. The usual failure takes its odds times its share of everything, and its odds times what a whole failure would write off. */
export function dollar(f:typeof HOMES,price:number,worse:number,yearly:number,following:number){
 const odds=1-Math.pow(1-f.failure*worse,1/12),part=odds*f.share,last=f.service+f.months-1;
 let credits=1/price,losses=f.losses,owed=1-1/f.draws,carried=1/f.draws;
 const got=new Map<number,number>(),cash=[-1/f.draws],earned=[0],held=[1];
 for(let m=1;m<=last;m++){
  const k=m-f.service+1,open=carried,claimed=f.credits===120?Math.max(120,k-1)/180:0;
  const short=Math.max(0,Math.min(carried,carried+owed*(1-f.share)-(1-f.share)*(credits+TAX*losses)));
  credits*=1-part;losses*=1-part;owed*=1-part;
  let back=0;
  for(const [y,v] of got){back+=k-1>=f.months?0:v*part*(1-claimed);got.set(y,v*(1-part));}
  const written=Math.max(odds*short,carried+owed-credits-TAX*losses,0),before=credits+TAX*losses;
  carried-=Math.min(carried,written);
  let credit=0,loss=0;
  if(k>=1){
   if(f.credits===120){if(k<=120)credit=credits/(121-k);loss=losses/(181-k);}
   else if((k-1)%12===0&&k<=73){const i=(k-1)/12;credit=credits*(FIVES[i] as number)/SUM(FIVES.slice(i));}
  }
  credits-=credit;losses-=loss;
  if(credit)got.set(Math.floor((m+6)/12),(got.get(Math.floor((m+6)/12))??0)+credit);
  const ran=before>1e-9?carried*(credit+TAX*loss)/before:0;
  carried-=ran;
  // The installments left share what is still owed, a quarter of the whole at most but for the last.
  const n=m/3,due=f.draws>1&&m%3===0&&n<f.draws?n===f.draws-1?owed:Math.max(0,owed-(f.draws-1-n)*(owed+PAID(f,n))/f.draws):0;
  owed-=due;carried+=due;
  cash.push(credit+TAX*loss-back-due);earned.push(credit+TAX*loss-back-ran-written-(1-TAX)*(open*yearly/12+following/12));held.push(carried+owed);
 }
 return {cash,earned,held};
}
/** What has been paid by the n-th later installment, had none failed before the one at hand. */
const PAID=(f:typeof HOMES,n:number)=>n/f.draws;
/** The rate by trial at a hundredth of a point's hundredth. */
export function rateOf(cash:readonly number[]){
 let r=0;
 for(let step=.001;step>1e-9;step/=10)while(SUM(cash.map((v,m)=>v/Math.pow(1+r+step,m)))>0)r+=step;
 return 12*r;
}
const near=(a:number,b:number,tolerance=.002)=>Math.abs(a-b)<=Math.max(5*$,Math.abs(b)*tolerance);
/** The study and the worksheet at one case, or an error that names what differs. */
export function agree(c:Catalog,r:Resources,yields:(months:number)=>number,x:CommunityQuote){
 const z=studyCommunity(c,r,x),worse=x.stress?2:1,mix=[[HOMES,.6667],[MARKET,.3333]] as const;
 const units=mix.map(([f,w])=>{
  const price=(f.price[0] as number)+((f.price[1] as number)-(f.price[0] as number))*x.price,life=f.service+f.months-1;
  // A partner's desk is charged a quarter of a point of what is carried; an own one $50 a month for each share.
  const u=dollar(f,price,worse,yields(Math.ceil(life/2))+OVER+(x.partner?.0025:0),x.partner?0:600*$/TICKET);
  return {...u,w,life,price,rate:rateOf(u.cash)};
 });
 const of=(v:(u:(typeof units)[number])=>number)=>SUM(units.map(u=>u.w*v(u)));
 const earns=of(u=>SUM(u.earned)/u.life*12),carries=of(u=>SUM(u.held)/u.held.length),years=of(u=>u.life/12);
 const wages=(teams:number)=>Math.round((x.partner?70_000:180_000)*$*teams*LOADING/12),cost=(teams:number)=>(1-TAX)*12*(wages(teams)+(x.partner?500:1_500)*$+1_000*$+r.shared);
 const used=units[0]&&units[1]?.6667/units[0].price/units[0].life*12+.3333/units[1].price/units[1].life*12:0;
 const bounds={offers:12*.3333*.9*x.volume*TICKET*years,limit:r.assets*.12*.15/carries,team:40*TICKET,tax:r.assets*.012*(x.stress?.5:1)*.21*.75/used};
 const available=Math.min(...Object.values(bounds)),need=earns>0?cost(1)/earns:null;
 let value=-r.setup*(1-TAX),last=0;
 const signed:number[]=[];
 for(let m=1;m<=240;m++){
  signed.push((m<=24?available/24:0)+SUM(units.map(u=>m>u.life?u.w*(signed[m-1-u.life] as number):0)));
  for(const u of units)for(let age=0;age<Math.min(m,u.earned.length);age++)value+=u.w*(u.earned[age] as number)*(signed[m-1-age] as number);
  value-=cost(1)/12;
  if(value<0)last=m;
 }
 const paid=value>=0&&last<240?last+1:null,bands=communityBands(c,z),inBand=(v:number|null,[low,high]:readonly [number,number])=>v===null?null:v<low?'below':v>high?'above':'within';
 // Alone, before the desk: a loan a quarter to one and a quarter points over the curve, a deposit a quarter to three quarters under it, $1,000,000 of each $1,850,000 of deposits uninsured.
 const loans=.0125-.01*x.price-OVER-EARLY-.004*worse-(x.partner?.0025:0),deposits=-.0025-.005*x.price-OVER-.001*(1/1.85)*worse-(x.partner?.0025:0);
 const wrong=Object.entries({loans:Math.abs(z.loans.margin-loans)<1e-9&&(loans>1e-12?z.loans.breakEven!==null&&near(z.loans.breakEven,cost(1)/(1-TAX)/loans):z.loans.breakEven===null),deposits:Math.abs(z.deposits.margin-deposits)<1e-9&&z.deposits.breakEven===null,yields:z.units.every((u,i)=>u.yield!==null&&Math.abs(u.yield-(units[i]?.rate??0))<1e-4),earns:Math.abs(z.earns-earns)<2e-5,cost:near(z.cost,cost(1)),
  bounds:Object.entries(bounds).every(([k,v])=>near(z.bounds[k as keyof typeof bounds],v)),available:near(z.available,available),breakEven:need===null?z.breakEven===null:z.breakEven!==null&&near(z.breakEven,need,.005),
  crossings:z.crossings.length===Number(need!==null&&need<=Math.floor(available/(500_000*$))*500_000*$),atAvailable:Math.abs(z.atAvailable-(available*earns-cost(1)))<Math.max(100*$,available*3e-5),path:Math.abs(z.cumulative-value)<Math.max(1000*$,available*1e-3),
  payback:z.payback===paid||Math.abs((z.payback??999)-(paid??999))<=1,bands:bands.lihtc===inBand(units[0]?.rate??null,BANDS.lihtc)&&bands.nmtc===inBand(units[1]?.rate??null,BANDS.nmtc)}).filter(([,ok])=>!ok).map(([k])=>k);
 if(wrong.length)throw Error('Community development study mismatch: '+wrong.join(', ')+' '+JSON.stringify([x,{earns,cost:cost(1),bounds,available,need,value,paid,rates:units.map(u=>u.rate)},{...z,curve:undefined}]));
 return {z,bands};
}
export type Row={assets:number;x:CommunityQuote;z:CommunityStudy;bands:ReturnType<typeof communityBands>};
/** Every case of the study for banks of each size, by an own desk and by a partner's. */
export function sweep(c:Catalog,bank:(assets:number)=>Resources,yields:(months:number)=>number):Row[]{
 return CASES.assets.flatMap(assets=>CASES.prices.flatMap(price=>CASES.volumes.flatMap(volume=>[false,true].flatMap(partner=>[false,true].map(stress=>{const x={price,volume,partner,stress};return {assets,x,...agree(c,bank(assets),yields,x)};})))));
}
/** What the cases of a sweep come to: how many pay, where, and how they stand against the bands. */
export function tally(rows:readonly Row[]){
 const count=(xs:readonly Row[],f:(x:Row)=>boolean)=>xs.filter(f).length,part=(xs:readonly Row[],key:keyof Row['bands'])=>Object.fromEntries(['below','within','above',null].map(v=>[v??'none',count(xs,x=>x.bands[key]===v)]));
 const of=(xs:readonly Row[])=>({cases:xs.length,breakEven:count(xs,x=>x.z.breakEven!==null),attainable:count(xs,x=>x.z.attainable),paidBack:count(xs,x=>x.z.payback!==null),crossings:SUM(xs.map(x=>x.z.crossings.length)),undone:count(xs,x=>x.z.stepped.length>1),lihtc:part(xs,'lihtc'),nmtc:part(xs,'nmtc'),invested:part(xs,'invested'),months:part(xs,'months')});
 const by=<K>(f:(x:Row)=>K)=>[...new Set(rows.map(f))].map(at=>{const xs=rows.filter(x=>f(x)===at);return {at,attainable:count(xs,x=>x.z.attainable),paidBack:count(xs,x=>x.z.payback!==null)};});
 return {...of(rows),ordinary:of(rows.filter(x=>!x.x.stress)),adverse:of(rows.filter(x=>x.x.stress)),byBank:by(x=>x.assets),byPrice:by(x=>x.x.price),byVolume:by(x=>x.x.volume),byRoute:by(x=>x.x.partner?'partner':'own')};
}
/** One case in a few lines, amounts in cents. */
export function inShort({z,bands}:Pick<Row,'z'|'bands'>){
 return {yields:z.units.map(u=>[u.kind,u.price,u.yield===null?null:Math.round(1e4*u.yield)/1e4]),earnedAYearOnADollar:Math.round(1e5*z.earns)/1e5,costAYearAfterTax:z.cost,available:z.available,heldBy:z.binding,breakEven:z.breakEven,crossings:z.crossings,hiring:z.stepped,atAvailable:z.atAvailable,trough:z.trough,payback:z.payback,loansAlone:z.loans,depositsAlone:z.deposits,bands};
}
export const base:CommunityQuote={price:.5,volume:1,partner:false,stress:false};
