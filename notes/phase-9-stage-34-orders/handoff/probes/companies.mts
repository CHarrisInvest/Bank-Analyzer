/** Every company line of the group, from every state it reaches, by every order for its money, its life and who decides, alone and beside each other: what is accepted settles as signed.
 *  companies.mts TREE part parts [line,line] */
const R=process.argv[2]!+'/packages/sim/',part=Number(process.argv[3]??0),parts=Number(process.argv[4]??1),only=process.argv[5]?.split(',');
const {companyBench,LINES}=await import(R+'bin/company-lines.ts');const {exposure}=await import(R+'src/businesses/powers.ts');const {owedBefore,woundDown}=await import(R+'src/businesses/companies.ts');
type S=any;const b=companyBench(),{engine}=b,start=engine.save(b.opening());let tried=0,taken=0,bad=0;const never=new Map<string,number>();
const again=(s:S)=>engine.load(engine.save(s)),raw=(s:S,n=1)=>engine.advance(s,{target:{months:n},stopOn:[]});
const say=(x:string)=>{bad++;console.log('BAD',x);};
function states(x:S){
 const out:Record<string,Uint8Array>={},s=engine.load(start),[id]=b.authorize(s,x);out.authorized=engine.save(s);
 b.form(s,id);out.formed=engine.save(s);
 // Closed before it was ever set up.
 {const t=again(s);b.sign(t,b.act(t,'runoff',id));b.play(t);out.unopened=engine.save(t);}
 b.open(s,id);out.first=engine.save(s);
 {const t=again(s);b.sign(t,b.act(t,'runoff',id));b.play(t);out.leavingFirst=engine.save(t);b.wind(t,id);out.woundFirst=engine.save(t);}
 b.play(s,5);out.working=engine.save(s);
 // The bank's compliance falls short for a month: every line that asks for it is stopped.
 {const t=again(s);b.calm(t);t.compliance.strength.fill(.3);raw(t);b.play(t);out['after weak compliance']=engine.save(t);}
 {const t=again(s);b.sign(t,b.act(t,'runoff',id));b.play(t);out.leaving=engine.save(t);b.wind(t,id);out.wound=engine.save(t);}
 // Formed on little more than its setup, so that its bills soon go unpaid.
 if(!x.terms.insurer&&!x.terms.wealth?.dealer&&x.id!=='investmentBank'){
  const t=engine.load(start),[j]=b.authorize(t,x);b.form(t,j,exposure(x.terms.route)+3000000);b.open(t,j);
  for(let k=0;k<30&&!(b.deskAt(t,j)?.history.at(-1)?.unpaid>0);k++)b.play(t);
  if(b.deskAt(t,j)?.history.at(-1)?.unpaid>0){out.behind=engine.save(t);b.play(t);out['behind, a month on']=engine.save(t);const u=again(t);if(engine.submitDecisions(u,b.act(u,'runoff',j)).ok){b.play(u);out['leaving, behind']=engine.save(u);}}
 }
 return {id,out};
}
for(const [i,x] of LINES.entries()){
 if(only?.[0]?!only.includes(x.id):i%parts!==part)continue;
 let made;try{made=states(x);}catch(e:any){say(x.id+' states: '+String(e.stack).slice(0,400));continue;}
 const {id,out}=made,money=(f:(s:S)=>number,action:string)=>(s:S)=>{const n=Math.floor(f(s));return n>0||action==='commit'?b.batch(s,[id,action,Math.max(0,n)]):null;};
 const child=(s:S)=>s.entityBooks?.children.find((y:S)=>y.scope===id),cash=(s:S)=>child(s)?b.cash(s,id):0,view=(s:S)=>child(s)?b.entity(s,id):null;
 const O:Record<string,(s:S)=>any>={
  'a cent in':money(()=>1,'capitalize'),'a large sum in':money(()=>150000000,'capitalize'),'what it owes in':money(s=>owedBefore(s,id,s.meta.monthIndex),'capitalize'),'a cent over it in':money(s=>owedBefore(s,id,s.meta.monthIndex)+1,'capitalize'),
  commit:money(()=>exposure(x.terms.route),'commit'),'a small advance':money(()=>1000000,'advance'),'an advance on half its cash':money(s=>cash(s)/2,'advance'),'an advance on all its cash':money(cash,'advance'),
  'a cent home':money(()=>1,'distribute'),'all it may send home':money(s=>view(s)?.distributionCeiling??0,'distribute'),'a cent more home':money(s=>(view(s)?.distributionCeiling??0)+1,'distribute'),'all its cash home':money(cash,'distribute'),
  runoff:s=>b.act(s,'runoff',id),restart:s=>b.act(s,'restart',id),'staffing to a policy':()=>({modes:{staffing:'policy'}}),'staffing to a department head':()=>({modes:{staffing:'delegated'}}),'staffing by hand':()=>({modes:{staffing:'manual'}})};
 for(const [at,save] of Object.entries(out)){
  const names=Object.keys(O);
  for(const p of names)for(const q of ['',...names.slice(-6)]){
   if(p===q)continue;const s=engine.load(save),label=`${x.id}, ${at}: ${p}${q?' + '+q:''}`;tried++;
   try{
    const one=O[p]!(s);if(!one||!engine.submitDecisions(s,one).ok)continue;
    if(q){const two=O[q]!(s);if(!two||!engine.submitDecisions(s,two).ok)continue;}
    taken++;never.set(p,(never.get(p)??0)+1);
    const order=one.entityOrders?.[0],restarts=[p,q].includes('restart'),leaves=[p,q].includes('runoff');
    if(taken%5===0)engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:2});
    const t=again(s);b.play(s);b.play(t);if(engine.hash(s)!==engine.hash(t))say(label+': a save goes on differently');
    if(order){const done=b.settled(s,id);if(done?.action!==order.action||done?.amount!==order.amount)say(label+': signed and not settled: '+s.businesses.events.at(-1)?.message);}
    if(restarts&&b.caseOf(s,id).status!=='effective')say(label+': restarted and stopped');
    if(leaves&&b.caseOf(s,id).status!=='runoff')say(label+': told to close and open');
    if(child(s)&&cash(s)<0)say(label+': cash under nothing');
    again(s);b.play(s);again(s);
   }catch(e:any){say(label+': '+String(e.message).slice(0,260));}
  }
  // What it may send home is that sum and not a cent more, once it has wound down.
  const s=engine.load(save);if(child(s)&&woundDown(s,b.caseOf(s,id),s.meta.monthIndex)){const v=view(s);if(v.distributionCeiling+v.waiting!==cash(s)-child(s).tax.payable)say(`${x.id}, ${at}: ${cash(s)} left and ${v.distributionCeiling} may go`);
   if(v.distributionCeiling){b.sign(s,b.batch(s,[id,'distribute',v.distributionCeiling]));b.play(s);if(cash(s)!==child(s).tax.payable)say(`${x.id}, ${at}: ${cash(s)} cents stay`);}}
 }
}
console.log(`PLAY companies part ${part+1}/${parts}: ${tried} tried, ${taken} taken and played, ${bad} bad`,JSON.stringify([...never]));process.exit(bad?1:0);
