import {describe,expect,it} from 'vitest';
import {authority,bankerMandate,bankingLine,capitalMarkets,coaConfig,dealerConfig,investmentBank as q,investmentBankSchema,municipalLines,securitiesConfig,underwriterLines,underwriterMandate,underwriterOrder} from '../src/index';
import {authoritySchema,businessCommandSchema} from '../src/authority';

const ok=(x:unknown)=>investmentBankSchema.safeParse(x).success;
const kinds=(f:(k:(typeof q.flow.kinds)[number])=>object)=>({...q,flow:{...q.flow,kinds:q.flow.kinds.map(k=>({...k,...f(k)}))}});
describe('investment bank config',()=>{
 it('is strict and versioned, and lets no figure contradict another',()=>{
  expect(ok(q)).toBe(true);
  for(const x of [{...q,schemaVersion:2},{...q,extra:1},{...q,advice:5e11},{...q,payout:1},{...q,slots:0},{...q,limits:{...q.limits,issue:.6}},
   {...q,distribution:{...q.distribution,bonds:{...q.distribution.bonds,bid:.02}}},{...q,completion:{...q.completion,least:.7}},{...q,study:{...q.study,fees:[1,1,1.2]}},
   {...q,flow:{...q.flow,draws:0}},{...q,flow:{...q.flow,kinds:[...q.flow.kinds,q.flow.kinds[0]]}},{...q,flow:{...q.flow,most:50}},{...q,study:{...q.study,ramp:120}}])expect(ok(x)).toBe(false);
 });
 it('pays 1% to 3% of the deal for advice, whatever the variation, and no more in stress',()=>{
  const advice=q.flow.kinds.filter(k=>k.kind==='advice');
  expect(advice).toHaveLength(1);
  // The figures as typed: 2.6%, 1.8% and 1.25%, a tenth either way.
  expect(advice[0]?.sizes.map(z=>[z.spread*.9,z.spread*1.1].map(n=>Number(n.toFixed(6))))).toEqual([[.0234,.0286],[.0162,.0198],[.01125,.01375]]);
  const spread=(n:number)=>kinds(k=>k.kind==='advice'?{sizes:[{par:100000,weight:1,spread:n}]}:{});
  expect([spread(.0274),spread(.0112),spread(.027)].map(ok)).toEqual([false,true,true]);
  expect([spread(.0275),spread(.011)].map(ok)).toEqual([false,false]);
  expect(ok(kinds(k=>k.kind==='advice'?{widening:.1}:{}))).toBe(false);
 });
 it('underwrites bonds and shares, places debt, sells companies, and nothing municipal',()=>{
  expect(q.flow.kinds.map(k=>[k.kind,k.security])).toEqual([['underwriting','corporate'],['underwriting','equity'],['placement','corporate'],['advice','company']]);
  for(const security of ['go','revenue','conduit','company'])expect(ok(kinds(k=>k.security==='equity'?{security}:{}))).toBe(false);
  expect(ok(kinds(k=>k.kind==='placement'?{security:'equity'}:{}))).toBe(false);
  // Shares have no term; everything else has one.
  expect(ok(kinds(k=>k.security==='equity'?{months:[12]}:{}))).toBe(false);
  expect(ok(kinds(k=>k.kind==='advice'?{months:[0]}:{}))).toBe(false);
 });
 it('takes pay from appendix B, bonds from the bank’s own corporate class, and the membership from the other broker-dealer',()=>{
  expect([q.team.director,q.team.associate,q.team.analyst]).toEqual([50000000,20000000,15000000]);
  // 12 §4.6: a floor of a director, associates and analysts.
  expect(q.team.own.map((n,i)=>n>=Number([1,2,2][i]))).toEqual([true,true,true]);
  const bond=securitiesConfig.classes.find(x=>x.id===q.bond);
  expect(bond).toMatchObject({sector:'corporate',tax:'taxable',riskWeight:1});
  // Appendix B §5: A +90 and BBB +130.
  expect(bond?.yield.spread).toBeGreaterThanOrEqual(.009);expect(bond?.yield.spread).toBeLessThanOrEqual(.013);
  expect([dealerConfig.membership,dealerConfig.minimum]).toEqual([6,25000000]);
  expect([capitalMarkets.limits.haircut,q.shares.haircut]).toEqual([.07,.15]);
  expect(coaConfig.accounts.find(a=>a.code==='4228')?.y9c?.line).toBe('HI 1.e');
 });
});
describe('investment bank authority',()=>{
 const profile=authority.profiles.find(p=>p.id===bankingLine);
 it('belongs to a financial holding company, registered, by any route',()=>{
  expect(profile).toMatchObject({entity:'fhc_sub',power:'registered',modes:['partner','build','liftout','buy']});
  expect(underwriterLines).toEqual([...municipalLines,bankingLine]);
  const other=(change:object)=>authoritySchema.safeParse({...authority,profiles:authority.profiles.map(p=>p===profile?{...p,...change}:p)}).success;
  expect([other({}),other({power:'ordinary'}),other({power:'smallPlace'}),other({power:'fiduciary'})]).toEqual([true,false,false,false]);
 });
 it('asks a broker-dealer’s agreement of this line and the municipal one of the other two',()=>{
  const banker={clearing:'a',principal:true,sec:true,sipc:true,expires:9,accepted:true,approved:true},municipal={clearing:'a',principal:true,msrb:true,expires:9,accepted:true,approved:true};
  expect([bankerMandate.safeParse(banker).success,underwriterMandate.safeParse(banker).success,bankerMandate.safeParse(municipal).success,bankerMandate.safeParse({...banker,sipc:false}).success]).toEqual([true,false,false,false]);
  const launch=(line:string,underwriter?:object)=>businessCommandSchema.safeParse({month:1,id:1,action:'launch',terms:{line,route:{mode:'build',producers:1,platformCents:1,rampMonths:1},...(underwriter?{underwriter}:{})}}).success;
  expect([launch('investmentBank',banker),launch('investmentBank',municipal),launch('investmentBank'),launch('muniDealer',banker),launch('muniDealer',municipal),launch('treasury',banker)]).toEqual([true,false,false,false,true,false]);
 });
 it('takes an order that names the kind of each mandate',()=>{
  const take={issuer:2001,kind:'advice',security:'company',par:2500000000,spread:.026,approved:true};
  expect(underwriterOrder.safeParse({month:1,id:1,takes:[take]}).success).toBe(true);
  expect(underwriterOrder.safeParse({month:1,id:1,takes:[{...take,kind:'loan'}]}).success).toBe(false);
 });
});
