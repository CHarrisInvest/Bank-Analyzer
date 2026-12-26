/** A fault found by long-run.mts (seed 2, month 73) on a small invented bank: a regulator's report suspends an agency after the month is locked, in a month in which policies come up for renewal, and the month stops the game.
 *  agency-report.mts TREE  — BAD and code 1 until it is mended; not in play.txt for that reason. */
const R=process.argv[2]!+'/packages/sim/';const {marketBench}=await import(R+'bin/insurer-market.ts');
type S=any;const b=marketBench(),{engine}=b,s:S=b.withAgency(b.opening(true));
const calm=()=>{s.compliance.strength.fill(.95);s.supervision.nextExam=900;s.supervision.reportDue=-1;s.incidents.tail=0;},rows=(x:S)=>x.entityBooks.services.desks.at(-1).history.at(-1)?.agency?.rows??[],due=(x:S)=>rows(x).filter((r:S)=>r.effective+12===x.meta.monthIndex);
for(let k=0;k<40&&!due(s).length;k++){calm();b.play(s);}calm();
let bad=0;const at=engine.save(s),month=s.meta.monthIndex;
for(const [name,change] of [['nothing happens',()=>{}],['the report falls due',(x:S)=>{x.supervision.reportDue=month;x.compliance.strength.fill(.8);}],['its ratings stand as the month opens',(x:S)=>{x.supervision.ratings.fill(4);}]] as [string,(x:S)=>void][]){
 const x:S=engine.load(at);change(x);
 try{engine.advanceMonth(x);const units=rows(x).reduce((n:number,r:S)=>n+r.units,0),{stock}=x.entityBooks.services.desks.at(-1).history.at(-1);console.log(`${name}: played, ${x.businesses.cases[0].status}, ${stock.toFixed(2)} customers and ${units.toFixed(2)} in its policies`);}
 catch(e:any){bad++;console.log(`BAD month ${month}, ${due(engine.load(at)).length} policies up for renewal, ${name}: ${String(e.message).replace(/\s+/g,' ')}`);}
}
console.log(`PLAY agency-report: 3 months, ${bad} bad`);process.exit(bad?1:0);
