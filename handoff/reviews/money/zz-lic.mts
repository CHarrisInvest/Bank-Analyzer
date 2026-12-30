import { mandate, openAgency } from './bin/agency';
import { engine, play, sign } from './bin/treasury';
import { stormAssets } from './bin/insurer-market';
import { priceLevel } from './src/game/compliance';
const s=openAgency({...mandate,expires:26} as any);play(s,2);
for(let k=0;k<20;k++){
 const l=(engine.familyView(s,1) as any).license;
 if(l.open){const m=s.meta.monthIndex;console.log('month',m,'quote on the license panel $',l.cost,'classes',l.classes);
  sign(s,{business:{action:'relicense',id:1,month:m,evidence:l.evidence}} as any);
  const minute=s.governance.minutes.at(-1)!;console.log('board asked for',minute.proposal.cost/100);
  play(s);console.log('paid (applications list)',engine.applications(s).business.at(-1),'businesses view',(engine.businesses(s).cases[0] as any).filingCosts.relicensing,'level',priceLevel(engine.catalog,m));break;}
 play(s);
}
process.exit(0);
