/** late.mts DENOVO WAIT [renewed]: a processor launched after WAIT more months, or signed at once and renewed then, on the least terms the market takes that month. Every month's charge is worked again by hand and the game saved and loaded. */
import {sound} from './probe.mts';
import {D,args,at,month,tally} from './kit.mts';
const wait=Number(args[0]??96),renewed=args[1]==='renewed',b=D.bench(D.QUIET,true),{engine:e,play,sign}=b,{sharedCosts}=await at('src/businesses/data-services.ts');
const s=b.opening(),bad:string[]=[],parts={catalog:e.catalog,markets:null},check=(ok:boolean,w:string)=>{if(!ok)bad.push(w);};
const launch=(t:any,person:number,platform:number)=>e.submitDecisions(t,{business:{id:t.businesses.next,month:month(t),action:'launch',terms:{...D.terms,dataServices:{...D.mandate,person,platform}}}}).ok,copy=()=>e.load(e.save(s));
const least=()=>[Math.round(900000*s.staff.prices),Math.round(1000000*s.staff.prices)] as [number,number];
if(renewed)check(launch(s,...least()),'the least is refused at once');
for(let k=0;k<wait&&s.status==='active';k++)play(s);
const now=least(),signedAt=month(s);
if(renewed)sign(s,{business:{id:1,month:month(s),action:'renew'}});
else{check(!launch(copy(),now[0]-1,now[1])&&!launch(copy(),now[0],now[1]-1)&&!launch(copy(),2*now[0]+1,now[1]),'terms off the market are taken');check(launch(copy(),2*now[0],2*now[1]),'twice the quote is refused');check(launch(s,...now),'the least is refused');}
e.load(e.save(s));play(s);b.clear(s);
const c=()=>s.businesses.cases[0],pay=(action:string,amount:number)=>{sign(s,{entityOrders:[{id:1,month:month(s),action,amount}]});play(s);};
for(let k=0;k<2;k++)pay('capitalize',Math.min(300000000,e.businesses(s).cases[0].dataServices.free));
pay('commit',200000000);
const {person,platform,people}=c().terms.dataServices;let under=0,seen=0;
for(let k=0;k<30&&s.status==='active';k++){
 const cost=sharedCosts(parts,s),{prices}=s.staff,m=month(s);
 try{sound(b,s,1,k%6===0);tally(b,s);}catch(x:any){bad.push('month '+m+': '+x.message);break;}
 const h=D.last(s);if(!h.charge)continue;
 let own=person,quote=900000,place=platform;for(let y=0;y<Math.floor((m-c().signed)/12);y++){own*=1.03;quote*=1.03;place*=1.03;}
 const price=Math.min(Math.round(own),Math.max(Math.round(quote),Math.round(900000*prices),cost.pay/cost.people)),want=Math.min(cost.pay,Math.floor(Math.min(people,cost.people)*price))+Math.min(cost.platform,Math.round(place));
 check(h.charge===want,'month '+m+' charged '+h.charge+', by hand '+want);under=Math.max(under,1-price/(900000*prices));seen++;
}
check(seen>10,'billed in '+seen+' months only');
console.log('LATE signed '+c().signed+(renewed?', renewed '+signedAt:'')+', prices '+s.staff.prices.toFixed(3)+', at '+person+' a person; '+seen+' months billed, at most '+(100*under).toFixed(1)+'% under the market; '+bad.length+' bad');
for(const x of bad)console.log('BAD',x);
process.exit(bad.length?1:0);
