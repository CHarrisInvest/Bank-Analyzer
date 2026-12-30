import {launchCards} from '../packages/sim/bin/cards.ts';
import { engine, play, sign } from '../packages/sim/bin/treasury.ts';
import { processor as issuing,route } from '../packages/sim/bin/issuing.ts';
const s=launchCards();play(s,12);const month=s.meta.monthIndex;const id=1;
const acts={offer:{business:{month,id,action:'offer',askingCents:10_000_000,share:0.50}},renew:{business:{action:'extend',company:'issuer',month,id,accepted:true,expires:135}},runoff:{business:{action:'runoff',id,month}},sign:{service:{month,lines:[{id,policy:{...s.entityBooks.services.desks[0].policy,growth:25}}]}}, transfer:{cardTransfer:{month,id,action:'transfer',counterparty:'issuer',cost:80000}},launch:{business:{action:'launch',month,id:2,terms:{line:'ownCards',route,issuing:{...issuing, conversion:{agent:1,issuer:'issuer',release:true}}}}},cancel:{business:{month,id:2,action:'cancel'}}};
const check=(s,path)=>{
try{engine.load(engine.save(s));engine.loadForecast(engine.forecastPacket(s));}
catch(e){console.log('SAVE ERROR',path,e.message)}
try{play(s);engine.load(engine.save(s));}
catch(e){console.log('TURN ERROR',path,e.message)}
}
let n=0;
for(const [k,act] of Object.entries(acts)){
 const copy=structuredClone(s); const res=engine.submitDecisions(copy,act);
 if(!res.ok)continue;
 for(const [l,act2] of Object.entries(acts)){
  const copy2=structuredClone(copy); const res2=engine.submitDecisions(copy2,act2);
  if(!res2.ok)continue;
  check(copy2,[k,l]);n++;
 }
}
console.log(n)
