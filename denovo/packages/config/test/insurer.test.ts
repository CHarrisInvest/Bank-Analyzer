import {describe,expect,it} from 'vitest';
import {authority,coaConfig,insurerConfig as q,insurerLine,insurerMandate,insurerOrder,insurerSchema,staffingConfig} from '../src/index';
import {authoritySchema,businessCommandSchema} from '../src/authority';

const ok=(x:unknown)=>insurerSchema.safeParse(x).success;
describe('insurer config',()=>{
 it('is strict and versioned, and lets no figure contradict another',()=>{
  expect(ok(q)).toBe(true);
  for(const x of [{...q,schemaVersion:2},{...q,extra:1},{...q,review:0},{...q,license:{...q.license,surplus:0}},{...q,license:{...q.license,months:.5}},{...q,team:{...q.team,own:[0,1,1]}},
   {...q,capital:{...q.capital,cash:-1}},{...q,capital:{...q.capital,authorized:0}},{...q,capital:{...q.capital,margin:.5}},{...q,capital:{...q.capital,reserves:{property:.2}}},
   {...q,capital:{...q.capital,levels:{company:1.5,regulatory:2}}},{...q,capital:{...q.capital,levels:{company:2,regulatory:1}}}])expect(ok(x)).toBe(false);
 });
 it('says why each figure stands as it does, and gives no size a number: very large is advice in words',()=>{
  for(const word of ['six months','$25,000','$5,000,000','0.3%','20% for property','30% for casualty','25% for property','20% for casualty','once in a hundred','half the total','Margin','three officers','$50,000','$15,000','$6,000'])expect(q.source).toContain(word);
  expect(JSON.stringify(q)).not.toContain('"advice"');
  expect(authority.profiles.find(p=>p.id===insurerLine)?.note).toContain('very large groups only');
 });
 it('takes its people’s pay from appendix B',()=>{
  const pay=(id:'underwriter'|'opsSpecialist'|'riskOfficer')=>Number(staffingConfig.roles[id]?.salary)*100;
  expect([q.team.underwriter,q.team.adjuster]).toEqual([pay('underwriter'),pay('opsSpecialist')]);
  expect(q.team.officer).toBeGreaterThan(pay('riskOfficer'));expect(q.team.officer).toBeLessThan(35000000);
 });
 it('keeps its accounts just before the capital markets desks’, and the chart’s last two where they were',()=>{
  const codes=coaConfig.accounts.map(a=>a.code),at=codes.indexOf('1350'),own=['1660','1662','1664','2380','2382','2384','7192','7193','8396','8397','8398'];
  expect(codes.slice(at-11,at)).toEqual(own);
  expect(codes.slice(-7)).toEqual(['1350','4227','4228','7188','7189','2377','7187']);
  const lines=own.map(code=>coaConfig.accounts.find(a=>a.code===code)?.y9c?.line);
  expect(lines).toEqual(['HC 11','HC 11','HC 11','HC 20','HC 20','HC 20','HI 5.d.(4)','HI 5.d.(4)','HI 7.d','HI 7.d','HI 7.d']);
 });
});
describe('insurer authority',()=>{
 const profile=authority.profiles.find(p=>p.id===insurerLine);
 it('belongs to a financial holding company, by a power no other line has',()=>{
  expect(profile).toMatchObject({entity:'fhc_sub',power:'insurance',modes:['partner','build','liftout','buy']});
  expect(authority.profiles.filter(p=>p.power==='insurance')).toEqual([profile]);
  const other=(id:string,change:object)=>authoritySchema.safeParse({...authority,profiles:authority.profiles.map(p=>p.id===id?{...p,...change}:p)}).success;
  expect(other(insurerLine,{})).toBe(true);
  for(const entity of ['bank','bank_sub','financial_sub','bhc_sub'])expect(other(insurerLine,{entity})).toBe(false);
  for(const power of ['agency','registered','ordinary','smallPlace'])expect(other(insurerLine,{power})).toBe(false);
  for(const id of ['agency','limitedAgency','localAgency','protection','investmentBank','advisory'])expect(other(id,{power:'insurance'})).toBe(false);
 });
 it('asks the insurer’s own agreement of this line and of no other',()=>{
  const signed={company:'A',state:'CA',actuary:true,expires:9,accepted:true};
  expect(insurerMandate.safeParse(signed).success).toBe(true);
  for(const x of [{...signed,actuary:false},{...signed,state:'California'},{...signed,company:' '},{...signed,expires:0},{...signed,life:true}])expect(insurerMandate.safeParse(x).success).toBe(false);
  const launch=(line:string,insurer?:object,producers=1)=>businessCommandSchema.safeParse({month:1,id:1,action:'launch',terms:{line,route:{mode:'build',producers,platformCents:1,rampMonths:1},...(insurer?{insurer}:{})}}).success;
  expect([launch('insurer',signed),launch('insurer'),launch('treasury',signed),launch('insurer',signed,500),launch('insurer',signed,501)]).toEqual([true,false,false,true,false]);
 });
 it('takes one instruction at a time, and no margin under the minimum itself',()=>{
  const policy={mode:'manual',review:true,margin:2},order=(p?:object)=>insurerOrder.safeParse({month:1,id:1,...(p?{policy:p}:{})}).success;
  expect([order(policy),order(),order({...policy,margin:1}),order({...policy,margin:.99}),order({...policy,margin:10}),order({...policy,margin:10.1}),order({...policy,dividend:1})]).toEqual([true,false,true,false,true,false,false]);
 });
});
