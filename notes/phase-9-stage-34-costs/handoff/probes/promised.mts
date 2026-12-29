/** The default style, a community development desk that promises draws and installments, random months: whatever the rule puts away, what falls due within a quarter stays. Arguments: the tree's `denovo` folder; a seed, months. */
import {random} from './probe.mts';
const D=process.argv[2]!+'/packages/sim/',seed=Number(process.argv[3]??1),months=Number(process.argv[4]??36);
const {bench,terms,takes,last,bounds}=await import(D+'bin/community.ts'),{setup}=await import(D+'bin/servicing.ts'),{totalAssets,totalDeposits}=await import(D+'src/bank/measures.ts');
const b=bench(),{engine:e}=b,c=e.catalog,CASH=c.chart.leafByCode.get('1120'),g=e.newGame({...setup,charter:'national',seed:'PROMISED-'+seed});b.play(g,1+(seed*5)%24);const s=b.working(terms,undefined,g);
let kept=0,waited=0,out=0;
const due=(h:any,by:number)=>{let paid=0,n=0;for(let k=0;k<h.draws;k++){const part=k===h.draws-1?h.amount-paid:Math.floor(h.amount/h.draws);paid+=part;if(h.opened+3*k<=by)n+=part;}return h.late?0:Math.max(0,n-h.funded);};
function after(s:any){
 const m=s.meta.monthIndex-1,h=last(s);out+=h.drawn+h.invested;if(h.missed)waited++;
 if(!s.changes.some((x:any)=>x.month===m&&/securities\.invested|billsBought|lentOvernight$/.test(x.control)))return;
 const owed=h.book.reduce((n:number,x:any)=>n+due(x,m+3),0),l=s.bank.ledger.balances,least=Math.round(totalDeposits(c,l)*s.settings.minimumCashShareOfDeposits);
 // Interest of the month is posted after the rule has run: a hundredth of the cash.
 if(owed&&Number(l[CASH])<(owed+least)*.99)throw Error('Promised '+owed+' and left '+l[CASH]);
 if(owed)kept++;
}
const O:any={take:(s:any)=>b.order(s,takes(...last(s).offers.slice(0,1))),two:(s:any)=>b.order(s,takes(...last(s).offers.slice(0,2))),bounds:(s:any)=>b.order(s,{policy:bounds}),target:(s:any)=>({securitiesPolicy:{targetCashShareOfAssets:(s.meta.monthIndex%5)/50}}),renew:(s:any)=>b.act(s,'renew'),restart:(s:any)=>b.act(s,'restart')};
const ok=random(b,s,O,{seed,months,chance:.4,after});
console.log(`PLAY promised seed ${seed}: ${kept} months kept back beside a purchase, ${waited} with a draw waiting, ${out/100} dollars paid out`);process.exit(ok?0:1);
