import {companyBench,lineOf} from '../packages/sim/bin/company-lines.ts';
const b=companyBench(),{engine}=b;
for(const line of ['securitizationOffice','swapOffice','mortgageOffice','servicingOffice','title','merchantSub']){
try {
 const s=b.opening(), [id]=b.authorize(s,lineOf(line)); b.form(s,id);
 function check(){
 console.log(line,s.meta.monthIndex,b.caseOf(s,id).status,!!b.deskAt(s,id),b.cash(s,id),b.caseOf(s,id).terms.arranger?.expires,engine.submitDecisions(structuredClone(s),b.batch(s,[id,'capitalize',10000000])).issues)
 }
 check();b.open(s,id);check();b.play(s,1);check();
}catch(e){console.log('ERROR',e.message.slice(0,230))}
}
