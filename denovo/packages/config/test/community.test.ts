import {describe,expect,it} from 'vitest';
import {authority,bankConfig,businessCommandSchema,communityConfig,communityLines,communityOrder,communitySchema} from '../src/index';

const raw=(o:object)=>communitySchema.safeParse({...communityConfig,...o}).success;
const community={source:'Example network',welfare:true,accepted:true,approved:true,expires:60} as const,route={mode:'build',producers:1,platformCents:1,rampMonths:1} as const;
const launches=(terms:object)=>businessCommandSchema.safeParse({month:1,id:1,action:'launch',terms}).success;
describe('community development config',()=>{
 it('holds the public welfare limit at 15% and explains every figure once',()=>{
  expect(communityConfig.limit).toBe(.15);
  expect(communityConfig.source).toContain('frozen on 25 December 2026');
  expect(bankConfig.community).toBe(communityConfig);
 });
 it('refuses figures that contradict one another',()=>{
  const {loan,deposit,flow,house}=communityConfig;
  expect(raw({})).toBe(true);
  for(const bad of [{limit:0},{limit:1},{loan:{...loan,sizes:[2,1]}},{loan:{...loan,severity:.9}},{loan:{...loan,draws:[1,6]}},{loan:{...loan,sizes:[150]}},{deposit:{...deposit,spread:[.01,-.01]}},
   {flow:{...flow,monthly:5}},{house:{...house,each:.6}},{accounts:{...communityConfig.accounts,deposits:communityConfig.accounts.loans}},{extra:1}])expect(raw(bad),JSON.stringify(bad)).toBe(false);
 });
 it('has a desk at the bank, a corporation of the bank and one of the holding company, and no gate of its own',()=>{
  const p=communityLines.map(id=>authority.profiles.find(x=>x.id===id));
  expect(p.map(x=>x?.entity)).toEqual(['bank','bank_sub','bhc_sub']);
  for(const x of p){expect(x?.power).toBe('ordinary');expect(x?.modes).toEqual(['partner','build','liftout','buy']);expect(x?.note).toContain('A lift-out brings a team and no borrowers.');}
 });
 it('has its accounts just before the insurer’s, and leaves the chart’s last ones where they were',()=>{
  const {accounts}=bankConfig.coa,at=(code:string)=>accounts.findIndex(a=>a.code===code);
  expect([at('1132'),at('1476'),at('1478'),at('8391'),at('9030'),at('4142'),at('4216')].map(n=>n-at('1660'))).toEqual([-7,-6,-5,-4,-3,-2,-1]);
  expect(accounts.slice(-2).map(a=>a.code)).toEqual(['2377','7187']);
 });
 it('signs a launch only with its own agreement',()=>{
  for(const line of communityLines){expect(launches({line,route,community})).toBe(true);expect(launches({line,route})).toBe(false);}
  expect(launches({line:'treasury',route,community})).toBe(false);
  expect(launches({line:'cdc',route:{...route,producers:501},community})).toBe(false);
  expect(launches({line:'cdc',route,community:{...community,welfare:false}})).toBe(false);
 });
 it('takes one instruction at a time, each offer once',()=>{
  const take={offer:1001,kind:'loan',amount:1,rate:.04,months:60,draws:1,approved:true},policy={mode:'manual',review:true,total:0,each:0,spread:0,loans:true,deposits:true},at={month:1,id:1};
  expect(communityOrder.safeParse({...at,takes:[take]}).success).toBe(true);
  expect(communityOrder.safeParse({...at,policy}).success).toBe(true);
  for(const bad of [at,{...at,takes:[take],policy},{...at,takes:[take,take]},{...at,takes:[]},{...at,takes:[{...take,approved:false}]},{...at,policy:{...policy,total:-1}}])expect(communityOrder.safeParse(bad).success).toBe(false);
 });
});
