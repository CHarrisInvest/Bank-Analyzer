import {companyBench} from '../packages/sim/bin/company-lines.ts';
import {launchReview} from '../packages/sim/src/businesses/line-catalog.ts';
const b=companyBench(),{engine}=b;
const s=b.opening();const id=s.businesses.next, m=s.meta.monthIndex;
const {terms}=engine.launchProposal(s,'trust','build');
const quote=launchReview(engine.catalog,engine.regional,s,terms);
console.log("date",m,"quoted",quote.reviews)
b.sign(s,{business:{action:'launch',id,month:m,terms}});b.play(s)
console.log('journal',JSON.stringify(s.bank.ledger.journal.filter(j=>j.period===m&&j.source==='business.powers')))
