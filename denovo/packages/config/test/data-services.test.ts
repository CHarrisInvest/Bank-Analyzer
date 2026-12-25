import {expect,it} from 'vitest';
import raw from '../data/businesses/data-services.json' with {type:'json'};
import {atMarket,businessCommandSchema,dataServices,dataServicesSchema,servicesMandate,servicesOrder,type BusinessTerms} from '../src/index';

const mandate={licensor:'Licensor',people:2,person:900000,platform:1000000,accepted:true,approved:true} as const;
const launch=(terms:unknown)=>businessCommandSchema.safeParse({month:1,id:1,action:'launch',terms}).success;
const build={mode:'build',producers:2,rampMonths:1,platformCents:dataServices.platform.launch} as const satisfies BusinessTerms['route'];

it('reads its own figures strictly: a stray key, odds over one, bands of clients that do not add up or a step dearer than the opening are refused',()=>{
 expect(dataServices.source.length).toBeGreaterThan(500);
 const ok=(x:object)=>dataServicesSchema.safeParse({...raw,...x}).success;
 expect(ok({})).toBe(true);
 expect(ok({stray:1})).toBe(false);
 expect(ok({growth:1.2})).toBe(false);
 expect(ok({flow:{...raw.flow,sizes:raw.flow.sizes.slice(1)}})).toBe(false);
 expect(ok({flow:{...raw.flow,monthly:4.1}})).toBe(false);
 expect(ok({outage:{...raw.outage,free:24}})).toBe(false);
 expect(ok({platform:{...raw.platform,setup:raw.platform.launch}})).toBe(false);
 expect(ok({people:{...raw.people,accounts:0}})).toBe(false);
 expect(ok({people:{...raw.people,role:'nobody'}})).toBe(false);
 expect(ok({advice:5e11})).toBe(false);
});
it('names no bank: a client is a number',()=>{
 expect(JSON.stringify({...raw,source:''})).not.toMatch(/bank/i);
});
it('takes the agreement at the market’s price or up to twice it, with this line alone',()=>{
 expect(servicesMandate.safeParse(mandate).success).toBe(true);
 // To the cent at opening prices, and where prices have risen by three tenths: $11,700 and $13,000.
 const at=(prices:number,x:object={})=>atMarket(dataServices,{...mandate,...x},prices);
 for(const x of [{person:899999},{person:1800001},{platform:999999},{platform:2000001}])expect(at(1,x),JSON.stringify(x)).toBe(false);
 expect([at(1),at(1,{person:1800000,platform:2000000}),at(1.3),at(1.3,{person:1170000}),at(1.3,{person:1170000,platform:1300000}),at(1.3,{person:1169999,platform:1300000}),at(1.3,{person:2340000,platform:2600000}),at(1.3,{person:2340001,platform:2600000})]).toEqual([true,true,false,false,true,false,true,false]);
 for(const x of [{people:0},{accepted:false},{approved:false},{licensor:' '}])expect(servicesMandate.safeParse({...mandate,...x}).success,JSON.stringify(x)).toBe(false);
 expect(launch({line:'processing',route:build,dataServices:mandate})).toBe(true);
 expect(launch({line:'processing',route:{...build,platformCents:build.platformCents-1},dataServices:mandate})).toBe(false);
 expect(launch({line:'processing',route:{...build,producers:501},dataServices:mandate})).toBe(false);
 expect(launch({line:'leasing',route:build,dataServices:mandate})).toBe(false);
 expect(launch({line:'processing',route:{mode:'partner',counterparty:'other',bankShare:.5,setupCents:1},dataServices:mandate})).toBe(false);
 // With none the line stays what it was.
 expect(launch({line:'processing',route:{...build,platformCents:1}})).toBe(true);
});
it('takes a hired team with no more clients than its people and its price can answer for, and never without the agreement',()=>{
 const {lift}=dataServices,team={mode:'liftout',producers:4,rampMonths:1,signingCents:3*lift.price,guaranteesCents:lift.price,portableClients:4,disputeRisk:0,attrition:0} as const;
 const go=(x:object,agreed=true)=>launch({line:'processing',route:{...team,...x},...(agreed?{dataServices:mandate}:{})});
 expect(go({})).toBe(true);
 // One client a person, and its price to the cent.
 expect(go({portableClients:5,signingCents:1e9})).toBe(false);
 expect(go({signingCents:3*lift.price-1})).toBe(false);
 expect(go({producers:60,portableClients:130,signingCents:1})).toBe(false);
 // Twelve at most, whatever the team.
 expect([12,13].map(portableClients=>go({producers:60,portableClients,signingCents:13*lift.price}))).toEqual([true,false]);
 expect(go({signingCents:0,guaranteesCents:0,portableClients:0})).toBe(true);
 expect(go({},false)).toBe(false);
});
it('takes an order that says something, each client once',()=>{
 const ok=(x:object)=>servicesOrder.safeParse({month:1,id:1,...x}).success,paper={client:1,accounts:1,transactions:1,price:1,minimum:1,term:1,notice:1,target:0,deposit:0,approved:true};
 expect(ok({})).toBe(false);expect(ok({step:true})).toBe(true);expect(ok({step:false})).toBe(false);
 expect(ok({signs:[paper]})).toBe(true);expect(ok({signs:[paper,paper]})).toBe(false);expect(ok({signs:[{...paper,accounts:1.5}]})).toBe(false);
 expect(ok({stop:[1,1]})).toBe(false);expect(ok({policy:{mode:'policy',people:2,most:501,steps:0}})).toBe(false);
});
