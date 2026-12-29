import {describe,expect,it} from 'vitest';
import {open} from '../bin/loan-market';
import {booksOf,COUPONS,filed,print,salesOf,table,tally,type Sale} from '../bin/loan-market-filings';

/** The table of the loan market beside the filings (Stage 34, B10): its sums against the sellers' own books, on invented banks, and by hand. */
const sale=(x:Partial<Sale>):Sale=>({month:0,slice:'a',seller:1,book:0,coupon:.03,face:100_000_00,paid:91_000_00,outside:0,...x});
describe('what the banks sold one another',()=>{
 it('is, slice by slice, what left each seller’s book and what each buyer paid, and reading it changes nothing',()=>{
  const {engine,s,journals,sold:settled,model}=open(),bookOf=booksOf(engine);
  let sold=0,parts=0;const all:Sale[]=[];
  for(let k=0;k<12;k++){
   const month=s.meta.monthIndex;engine.advanceMonth(s);
   const hash=engine.hash(s),rows=salesOf(settled[0]??[],bookOf),journal=journals[0]??[];
   expect(rows.every(r=>r.month===month)).toBe(true);
   expect(engine.hash(s)).toBe(hash);
   for(const bank of new Set([...rows.map(r=>r.seller),...journal.filter(r=>r.removed).map(r=>r.bank)]))for(const [book] of model.books.entries()){
    const face=rows.filter(r=>r.seller===bank&&r.book===book).reduce((n,r)=>n+r.face,0);
    // The seller's journal of the month: the principal that left its book, less the piece of a loan sold in part that it keeps by title.
    const kept=(s.industry?.matched?.rights??[]).filter(r=>r.book===book&&r.loan.listing.month===month&&r.loan.listing.lot.owner===bank&&r.loan.listing.right==='part').reduce((n,r)=>n+Number(r.loan.shares[0]?.face),0);
    expect(face,bank+' '+book).toBe(journal.filter(r=>r.bank===bank&&r.book===book).reduce((n,r)=>n+r.removed,0)-kept);
    sold+=face;parts+=kept;
   }
   // And what every buyer's journal says it paid.
   expect(rows.reduce((n,r)=>n+(r.outside?0:r.paid),0)).toBe(journal.reduce((n,r)=>n+r.spent,0));
   all.push(...rows);
   journals.length=0;settled.length=0;
  }
  expect(sold).toBeGreaterThan(0);expect(parts).toBeGreaterThan(0);
  // Investors outside took some of it: they hold no title, and are in the table all the same.
  expect(tally(all).toOutside).toBeGreaterThan(0);
  expect(tally(all).face).toBeCloseTo(sold/100,2);
  expect(table(model,all,1).reduce((n,k)=>n+k.face,0)).toBeCloseTo(sold/100,2);
 },40_000);
});
describe('the sums, on paper',()=>{
 const books=[{id:'home',label:'Home loans'},{id:'ci',label:'Business loans'}] as never;
 const sales=[sale({}),sale({slice:'b',seller:2,coupon:.05,face:300_000_00,paid:303_000_00,month:13}),sale({slice:'c',book:1,coupon:.07,paid:100_000_00,outside:100_000_00})];
 it('weigh the price by principal, and keep gains apart from losses',()=>{
  const x=tally(sales.slice(0,2));
  // $100,000 for $91,000 and $300,000 for $303,000: $6,000 less than $400,000.
  expect(x).toMatchObject({slices:2,sellers:2,face:400_000,gain:-6000,gained:3000,lost:-9000,toOutside:0});
  expect(x.overFace).toBeCloseTo(-.015,12);expect(x.least).toBeCloseTo(-.09,12);expect(x.most).toBeCloseTo(.01,12);
  expect(tally([])).toMatchObject({slices:0,face:0,overFace:null,least:null,most:null});
 });
 it('stand by kind, coupon and year, and beside what was filed',()=>{
  const [home,ci]=table({books},sales,2);
  expect(COUPONS.map(c=>c[0])).toEqual([0,.04,.06]);
  expect(home?.byCoupon.map(c=>c.face)).toEqual([100_000,300_000,0]);
  expect(home?.byYear.map(y=>y.face)).toEqual([100_000,300_000]);
  expect(ci).toMatchObject({face:100_000,toOutside:100_000,overFace:0});
  const f=filed({count:4,column:()=>Float64Array.of(5e6,2e6,0,1e6)},sales);
  expect(f).toEqual({all:8e6,filers:3,sellers:2e6});
  const text=print({years:2,seed:'X',hash:'h',filedMortgageBanking:f,all:tally(sales),kinds:table({books},sales,2)});
  expect(text).toContain('Filed as mortgage banking income over the latest year: $8.0M by 3 banks, $2.0M of it');
  expect(text).toMatch(/Home loans +2 +2 +\$0\.2M/);
 });
});
