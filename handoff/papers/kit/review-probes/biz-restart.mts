import { application, contract, partner } from '../packages/sim/bin/cards.ts';
import { engine, play, sign } from '../packages/sim/bin/treasury.ts';
const s=application(undefined,{...contract,expires:20});
sign(s,{entityOrders:[{month:11,id:1,action:'commit',amount:partner.setupCents}]});
play(s,10);
const go=(p)=>console.log(engine.submitDecisions(s,{business:{month:s.meta.monthIndex,id:1,...p}}))
const opening=()=>{ console.log(s.meta.monthIndex,s.businesses.cases[0].status,engine.businesses(s).cases[0]?.standing.restart?.open);try{engine.loadForecast(engine.forecastPacket(s));console.log("forecast OK")}catch(e){console.log("forecast failed",e.message)}try{engine.load(engine.save(s));console.log("opened OK")}catch(e){console.log("load failed",e.message)}}
opening();
go({action:'extend',company:'issuer',expires:60,accepted:true}); play(s); opening();
go({action:'extend',company:'issuer',expires:80,accepted:true}); opening();
go({action:'restart'}); opening();
play(s);opening();
