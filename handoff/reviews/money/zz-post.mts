import { pathToFileURL } from 'node:url';
const S=(p:string)=>import(pathToFileURL(process.argv[2]+'/'+p).href);
const {companyBench,LINES}=await S('packages/sim/bin/company-lines.ts');
const {authority}=await S('packages/config/src/index.ts');
const b=companyBench(),e=b.engine;const months=Number(process.argv[3]);
const s0=b.opening();b.play(s0,months);
const L=(g:any)=>{let h=0;for(const x of g.bank.ledger.balances)h=(h*31+x)%9007199254740881;for(const j of g.bank.ledger.journal)for(const l of j.lines)h=(h*31+l.amount*7+l.account)%9007199254740881;return h;};
for(const p of authority.profiles){for(const mode of p.modes){const s=structuredClone(s0);const d=e.launchProposal(s,p.id,mode);if(!d){console.log(p.id,mode,'none');continue;}
 const r=e.submitDecisions(s,{business:{action:'launch',id:s.businesses.next,month:s.meta.monthIndex,terms:d.terms}});if(!r.ok){console.log(p.id,mode,'refused');continue;}
 b.play(s,1);console.log(p.id,mode,L(s),e.hash(s));if(mode==='build'){b.play(s,2);console.log(p.id,mode,'+2',L(s),e.hash(s));}}}
process.exit(0);
