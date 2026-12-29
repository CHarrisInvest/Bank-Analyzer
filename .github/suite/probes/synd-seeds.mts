/** Item 155 by play: a syndications desk among invented banks for many months, asked for loans at, over and under the market's rate, with borrowers that miss, are eased, fail and leave,
 *  parts of kept pieces sold on, banks that fail, the three who decide, and a save opened every fourth month. The books are reckoned apart each month (own-books.ts), and each led loan from
 *  its first cent to its last here.  synd-seeds.mts TREE FIRST LAST [months] — run from packages/sim. Prints PLAY and BAD lines; ends with a code other than 0 after a BAD. */
import {resolve} from 'node:path';
const T=resolve(process.argv[2]!),P=T+'/packages/sim/',first=Number(process.argv[3]??1),end=Number(process.argv[4]??4),months=Number(process.argv[5]??96);
const {agent,quiet}=await import(P+'test/loan-live-fixture.ts'),{benchmarkRate}=await import(P+'src/bank/market-rates.ts'),{ownBooks}=await import(P+'bin/own-books.ts'),{positionBalances}=await import(P+'src/industry/matched-loans.ts'),{bankConfig}=await import(T+'/packages/config/src/index.ts');
type S=any;let bad=0;const BAD=(x:string)=>{if(bad++<40)console.log('BAD '+x);},usd=(v:number)=>'$'+Math.round(v/100).toLocaleString('en-US');
const all={led:0,short:0,refused:0,passed:0,fee:0,missed:0,cured:0,noted:0,sold:0,failed:0,paidOff:0,lost:0,months:0,kept:0,putOff:0,earned:0};
/** A plain generator of its own, so that the player's choices are the seed's alone. */
const dice=(seed:number)=>{let x=(seed*2654435761)>>>0||1;return ()=>{x^=x<<13;x>>>=0;x^=x>>>17;x^=x<<5;x>>>=0;return x/4294967296;};};
for(let seed=first;seed<=end;seed++){
 const roll=dice(seed),at='seed '+seed;
 try{
  const x=agent({config:quiet(bankConfig),seed:'TERM-16134',county:roll()<.7}),{engine,c}=x,own=ownBooks(engine,bankConfig,x.s);let s:S=x.s;
  const sum=(v:number[])=>v.reduce((a,b)=>a+b,0),p=x.product,slots=c.pipelineSlots,l=c.loans[p];
  const follow=new Map<string,{placed:number;passed:number;gone:number;back:number;month:number;later:boolean}>();
  // What waits on the product by hand: closing fees and what the desk put off, less what was earned and what went with parts sold.
  let waits=Number(s.bank.loans.deferredFees[p]);const codes=c.chart.leaves.map((y:S)=>y.code),at1480=codes.indexOf('1480');
  const sell=(patch:S,g=s)=>engine.submitDecisions(g,patch).ok;
  for(let m=0;m<months&&s.status==='active';m++){
   const legal=Math.floor(Number(s.bank.capital.totalCapital)*.15),over=(roll()-.55)*.008,files=s.bank.loans.material.loans.filter((f:S)=>f.agent!==undefined);
   // One month in three a borrower too large for the bank.
   const asks=roll()<.34;if(asks){
    const {pipeline,material}=s.bank.loans;
    for(let t=0;t<c.tiers;t++)for(let i=(p*c.tiers+t)*slots;i<(p*c.tiers+t+1)*slots;i++)if(Number(pipeline.volume[i])>0)pipeline.coupon[i]=benchmarkRate(s.rates,l.rate.benchmark)+l.rate.spread+Number(c.config.tiers[l.credit.tiers].rateAdd[t])+over;
    const asked=Math.max(1,Math.floor(legal*(.52+roll()*3.5)));material.forming[p]=asked;material.pending[p]=Math.floor(asked*(.3+roll()));
   }
   for(const f of files){const r=roll();f.health=r<.06?30:r<.7?-1:f.health;}
   const mode=(['manual','policy','delegated'] as const)[Math.floor(roll()*3)];
   if(roll()<.15)sell({syndications:{month:s.meta.monthIndex,id:1,policy:{mode,lead:true,hold:[.1,.25,.5,1][Math.floor(roll()*4)],fee:[.0025,.005,.01][Math.floor(roll()*3)]}}});
   const acts=files.flatMap((f:S)=>{const r=roll();return f.stage>=0&&r<.25?[{loan:f.id,action:'restructure',program:r<.12?'abNote':'forgiveness'}]:f.stage===-1&&r<.06?[{loan:f.id,action:'participate',share:.2}]:f.stage===-1&&r<.08?[{loan:f.id,action:'secure'}]:[];});
   sell({modes:{materialLoans:'manual'}});if(!sell({loanActions:acts}))sell({loanActions:[]});
   if(s.businesses.cases[0]?.status==='suspended')sell({business:{month:s.meta.monthIndex,id:1,action:'restart'}});
   if(roll()<.012){const b=4+Math.floor(roll()*3);if(s.industry.closed[b]===-1){x.ruin(b,s);all.failed++;}}
   if(m%4===3){const copy=engine.load(engine.save(s));if(engine.hash(copy)!==engine.hash(s))BAD(at+' month '+m+': a save opens as another game');engine.advanceMonth(copy);engine.advanceMonth(s);if(engine.hash(copy)!==engine.hash(s))BAD(at+' month '+m+': a save goes on differently');s=copy;}
   else engine.advanceMonth(s);
   all.months++;for(const w of own.close(s))BAD(at+' '+w);
   const h=s.entityBooks.syndications[0].history.at(-1),rights=s.industry.matched?.rights??[],now=s.meta.monthIndex-1;
   if(asks&&!h.led.length)all.refused++;
   const putOff=(h.deferred??[]).reduce((a:number,y:S)=>a+y.amount,0);all.kept+=h.fee-(h.passed??0)-h.partner-putOff;all.putOff+=putOff;
   if((h.fee-(h.passed??0)-h.partner-putOff)<0)BAD(`${at} month ${now}: more put off than is left of the fee`);
   for(const e of s.bank.ledger.journal)if(e.period===now)for(const y of e.lines)if(y.account===at1480){
    const mine=y.dims?.product===l.id;if(e.source==='syndications.putOff'){waits-=y.amount;continue;}if(!mine)continue;
    if(e.source==='loans.feesEarned')all.earned+=y.amount;if(y.dims?.kind!=='discount')waits-=y.amount;}
   // The month's entry of what was earned names the products on the side of the interest.
   for(const e of s.bank.ledger.journal)if(e.period===now&&e.source==='loans.feesEarned')for(const y of e.lines)if(y.dims?.product===l.id){waits+=y.amount;all.earned-=y.amount;}
   if(waits!==Number(s.bank.loans.deferredFees[p]))BAD(`${at} month ${now}: ${s.bank.loans.deferredFees[p]} of fees wait on ${l.id}, by hand ${waits}`);
   for(const e of h.tape.events)if(e.kind==='cured')all.cured++;else if(e.kind==='forgiven')all.noted++;
   for(const {loan} of rights)if(loan.primary){
    const parts=loan.shares.slice(1,loan.placements?.[0]?.first??loan.shares.length),held=positionBalances(loan);
    if(loan.listing.month===now&&!follow.has(loan.id)){
     const placed=sum(parts.map((y:S)=>y.face)),passed=sum(parts.map((y:S)=>y.face-y.cost)),fee=Math.round(placed*h.policy.fee);
     follow.set(loan.id,{placed,passed,gone:0,back:0,month:now,later:false});all.led++;all.fee+=fee;all.passed+=passed;if(passed)all.short++;
     if(passed>fee||passed<0||placed!==loan.listing.lot.partial)BAD(`${at} month ${now}: ${passed} of a fee of ${fee} paid on`);
     for(const y of parts)if(y.face-y.cost>y.face*h.policy.fee)BAD(`${at} month ${now}: a bank was paid ${y.face-y.cost} on ${y.face}`);
     const lot=loan.listing.lot;if(lot.principal-lot.partial>Math.min(h.legal,h.house))BAD(`${at} month ${now}: the bank kept over its limit`);
    }
    const f=follow.get(loan.id);if(!f)continue;if(loan.placements)f.later=true;
    const left=-sum(parts.map((y:S)=>y.basis));if(left<0||left>f.passed)BAD(`${at} month ${now}: ${left} of a discount of ${f.passed} left`);
    loan.shares.forEach((y:S,i:number)=>{if(i&&!held[i]&&y.basis)BAD(`${at} month ${now}: a discount on nothing`);});
   }
   for(const r of h.rows){const f=[...follow.entries()].find(([id])=>id.endsWith(':loan:'+r.loan+':part'))?.[1];if(f&&!f.later)f.gone+=r.principal+r.proceeds+r.loss+r.forgiven+r.inKind+r.recovered;all.lost+=r.loss+r.forgiven;}
   for(const [id,f] of follow)if(!rights.some((y:S)=>y.loan.id===id)){if(!f.later&&f.gone!==f.placed)BAD(`${at} month ${now}: ${f.placed} placed of ${id} and ${f.gone} accounted for`);follow.delete(id);all.paidOff++;}
   if(h.resold)all.sold++;
   for(const f of s.bank.loans.material.loans)if(f.agent!==undefined&&f.stage===0)all.missed++;
  }
  console.log(`PLAY ${at}: ${s.meta.monthIndex} months, ${s.status}, open ${follow.size}`);
 }catch(e:any){BAD(at+': '+String(e.stack).slice(0,900));}
}
console.log(`PLAY all: ${all.months} months, ${all.led} loans led, ${all.short} of them with a bank short of face; fees ${usd(all.fee)}, of them to the banks ${usd(all.passed)}, kept by the bank at once ${usd(all.kept)}, put off ${usd(all.putOff)}, fees earned with the product ${usd(all.earned)}; asked and not led ${all.refused}; missed ${all.missed}, caught up ${all.cured}, eased ${all.noted}, parts sold later ${all.sold}, ended ${all.paidOff}, lost by the banks ${usd(all.lost)}, banks failed ${all.failed}; ${bad} bad`);
process.exit(bad?1:0);
