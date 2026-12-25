import {args,sound,tally,T,root} from './kit.mts';
import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';
/** territory.mts DENOVO MONTHS : a bank with an office in each of the five Pacific places outside the table of foreclosures, before its title company and after, licensed there when it can be. */
const at=(p:string)=>import(pathToFileURL(resolve(root,p)).href),K=await at('packages/sim/bin/insurer-market.ts'),C=await at('packages/config/src/index.ts'),months=Number(args[0]??30);
for(const name of ['MP','AS','FM','MH','PW'])for(const first of ['office','company']){
 const assets=K.marketAssets();assets.markets.states.states[1].abbr=name;
 const b=T.titleBench({...C.bankConfig,marketDynamics:C.marketDynamicsConfig,mortgage:{...C.bankConfig.mortgage,ticket:400000}},true,assets),office={offices:[{county:2,kind:'lpo'}]};
 let s:any;
 try{
  if(first==='company'){s=b.open();b.play(s,3);b.sign(s,office);}
  else{s=b.licensed();b.sign(s,office);b.play(s);b.sign(s,b.fund(s,'capitalize',60000000));b.play(s);b.sign(s,b.fund(s,'commit',7500000));b.play(s);}
  for(let i=0;i<months;i++){if(b.allowed(s,b.license(s,name)))b.sign(s,b.license(s,name));b.play(s);b.engine.load(b.engine.save(s));tally(b,s);if(i%6===0)sound(b,s);}
  console.log('PLAY territory',name,first,'first, states',T.last(s).states.join('+'));
 }catch(e){console.log('BAD',name,first,s?.meta.monthIndex,String(e).slice(0,300));}
}
process.exit(0);
