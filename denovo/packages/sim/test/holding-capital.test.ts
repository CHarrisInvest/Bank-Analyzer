import { bankConfig, groupConfig, groupConfigSchema } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { example, exampleRunner, schedule, unrestricted } from '../bin/group-example';
import { createCalendar } from '../src/core/time';
import { monthIndex } from '../src/core/ids';
import { cents } from '../src/core/money';
import { groupCatalog, groupStatements } from '../src/corporate/books';
import { affiliateRoom, checkCovered, type Covered } from '../src/corporate/affiliates';
import { capitalPlan, consolidatedCapital, debtGuidance, nextWindow, requirements, sizeRules } from '../src/corporate/capital';
import { reviewClose, supportNeed, supportOrder } from '../src/corporate/supervision';
import { settle, type Instruction } from '../src/corporate/settlement';
import { regulatoryBase } from '../src/bank/capital';
import { determineFailure } from '../src/game/month/bank';

const catalog = groupCatalog(bankConfig);
const { supervision: rules } = groupConfig;
const billion = 1e11;
const targets = bankConfig.capital.targets.default;
const size = (assets: number, funding = 0, bucket = 0) => sizeRules(catalog,assets,Array(4).fill(assets),funding,bucket);
const month = (m: number) => ({ month: monthIndex(m), phase: 'corporate', config: catalog, calendar: createCalendar(bankConfig.game.startDate) } as const);
function first(orders: Instruction[] = schedule) {
  const s = example(catalog);
  exampleRunner(catalog,orders,[0]).advanceMonth(s);
  const books = groupStatements(catalog,s.bank.ledger,s.parent.ledger,0);
  const bank = s.bank.capital;
  const basis = s.bank.capitalBasis;
  if (!bank || !basis) throw Error('missing fixture');
  const capital = consolidatedCapital(catalog,books,bank,basis,{ lossCarryforward:0, timing:0 },books.consolidated.assets,targets);
  return { s, bank, basis, books, capital };
}

describe('holding company thresholds and capital', () => {
  it.each([3,10,50,100,250,700])('tests both sides and equality at $%iB', n => {
    const covered = (amount: number) => {
      const a = size(amount);
      switch (n) {
        case 3: return !a.small;
        case 10: return a.large;
        case 50: return a.resolutionPlan;
        case 100: return !!a.category;
        case 250: return a.category === 'III';
        default: return a.category === 'II';
      }
    };
    expect([-1,0,1].map(delta => covered(n*billion+delta))).toEqual([false,true,true]);
  });

  it('keeps December, consecutive quarters and averages on distinct clocks through reversals', () => {
    let w = { december:billion, quarters: [] as number[], short: [] as number[] };
    for (let q=0; q<3; q++) w = nextWindow(w,130*billion,0,true,false);
    expect(requirements(catalog,w)).toMatchObject({small:true,large:false,category:null});
    const interim = nextWindow(w,999*billion,0,false,false);
    expect(interim).toEqual(w);
    w = nextWindow(w,10*billion,0,true,true);
    expect(requirements(catalog,w)).toMatchObject({small:false,large:true,category:'IV'});
    w = nextWindow(w,billion,0,true,false);
    expect(requirements(catalog,w)).toMatchObject({small:false,large:false,category:null});
    w = nextWindow(w,billion,0,true,true);
    expect(requirements(catalog,w).small).toBe(true);
  });

  it('uses short wholesale funding and an explicit systemic designation, never size alone', () => {
    for (const delta of [-1,0,1]) {
      expect(size(100*billion,50*billion+delta).liquidityFloor).toBe(delta < 0 ? null : 0.7);
      expect(size(250*billion,75*billion+delta).liquidityFloor).toBe(delta < 0 ? 0.85 : 1);
    }
    expect(size(700*billion)).toMatchObject({category:'II',surcharge:0});
    expect(size(700*billion,0,2)).toMatchObject({category:'I',surcharge:0.015,liquidityFloor:1});
    expect(() => size(700*billion,0,100)).toThrow();
    expect(groupConfigSchema.safeParse({...groupConfig,supervision:{...rules,single:0.3}}).success).toBe(false);
  });

  it('counts only external capital, recalculates DTA limits and caps the allowance', () => {
    const {bank,books,capital} = first();
    expect(bank.cet1).toBe(1_200_000);
    expect(capital.cet1).toBe(1_000_000);
    expect(capital.leverageAssets).toBe(1_200_000);
    expect(capital.tier2).toBe(0);
    expect(books.investment).toBe(bank.cet1);
    const result = regulatoryBase(bankConfig.capital,100_000,{lossCarryforward:20_000,timing:30_000},50_000,
      (_,kept) => [{id:'deferredTaxAssets',exposure:kept,weight:2.5},{id:'otherAssets',exposure:50_000,weight:1}]);
    expect(result).toMatchObject({cet1:70_000,deducted:30_000,riskWeightedAssets:100_000,tier2:1_250});
  });

  it('retests on schedule, with a floor instead of adding the IDI buffer again', () => {
    const c = { ...first().capital, cet1:100_000, cet1Ratio:0.1, riskWeightedAssets:1_000_000, buffer:0.025 };
    const initial = capitalPlan(catalog,size(100*billion),c,null);
    expect(initial.stress?.scb).toBeCloseTo(0.043);
    expect(initial.required).toBe(initial.stress?.scb);
    expect(initial.bufferShort).toBe(true);
    const later = (period: number) => capitalPlan(catalog,size(100*billion),{...c,period},initial.stress);
    expect(later(23).stress).toEqual(initial.stress);
    expect(later(24).stress?.month).toBe(24);
    expect(capitalPlan(catalog,size(700*billion,0,1),c,null).required).toBeCloseTo(0.053);
    expect(capitalPlan(catalog,size(billion),c,null).required).toBeNull();
    expect(bankConfig.capital.buffer.conservation).toBe(0.025);
  });

  it('distinguishes guidance, milestones, double leverage and nonpositive equity', () => {
    const {books} = first();
    const read = (debt:number,m=0,equity=1_000_000) => debtGuidance({...books,debt,parent:{...books.parent,equity:cents(equity)}},true,m,0);
    expect(read(1_000_000)).toMatchObject({excessive:false,headroom:0,doubleLeverage:1.2});
    expect(read(1_000_001).excessive).toBe(true);
    expect(read(300_001,143).late).toBe(false);
    expect(read(300_001,144).late).toBe(true);
    expect(read(300_000,144).late).toBe(false);
    expect(read(1,300).late).toBe(true);
    expect(read(0,0,0)).toMatchObject({debtToEquity:null,headroom:0,excessive:true});
  });
});

describe('gross affiliate exposure before reciprocal elimination', () => {
  const security = {type:'other',value:13_000,perfected:true,affiliateIssued:false} as const;
  const credit: Covered = {affiliate:2,amount:10_000,kind:'credit',marketTerms:true,lowQuality:false,security};
  it('rejects collateral, quality, market and concentration violations', () => {
    const second = {...credit,affiliate:3};
    expect(checkCovered(100_000,[credit],second)).toMatchObject({all:20_000,remaining:0});
    expect(() => checkCovered(100_000,[credit],credit)).toThrow(/limit/);
    expect(() => checkCovered(100_000,[credit,second],{...credit,affiliate:4,amount:1})).toThrow(/limit/);
    for (const terms of [{marketTerms:false},{lowQuality:true},{security:{...security,value:12_999}},
      {security:{...security,perfected:false}},{security:{...security,affiliateIssued:true}}])
      expect(() => checkCovered(100_000,[],{...credit,...terms})).toThrow();
    expect(affiliateRoom(90_000,[credit],2).breach).toBe(true);
  });
  it('never rounds a single affiliate limit up', () => {
    fc.assert(fc.property(fc.integer({min:10,max:1e9}), base => {
      const amount = Math.floor(base/10);
      const asset = {...credit,kind:'purchase' as const,amount};
      expect(checkCovered(base,[],asset).remaining).toBe(0);
      expect(() => checkCovered(base,[],{...asset,amount:amount+1})).toThrow(/limit/);
    }));
  });
  it('settles a secured advance once, eliminates both legs, blocks circular support and collects it', () => {
    const {s} = first([]);
    const dates = {authorized:0,approved:1,execute:1};
    const loan: Instruction = {...dates,kind:'affiliateCredit',terms:credit,amount:cents(10_000)};
    const before = structuredClone(s);
    expect(() => settle(s,month(1),[loan,{...dates,amount:cents(1),kind:'downstream'}],unrestricted)).toThrow(/parent cash/);
    expect(s).toEqual(before);
    const runner = exampleRunner(catalog,[loan,{...dates,execute:2,kind:'affiliateRepayment',amount:loan.amount}],[]);
    runner.advanceMonth(s);
    expect(groupStatements(catalog,s.bank.ledger,s.parent.ledger,1)).toMatchObject({advance:10_000,
      parent:{cash:10_000},bank:{cash:990_000},consolidated:{cash:1_000_000,assets:1_000_000}});
    runner.advanceMonth(s);
    expect(s.parent.affiliates).toEqual([]);
    expect(groupStatements(catalog,s.bank.ledger,s.parent.ledger,2).advance).toBe(0);
  });
});

describe('source of strength and the final bank deadline', () => {
  it('separates notice, response, non-objection and funded execution', () => {
    const funding: Instruction = {kind:'debt',authorized:0,approved:0,execute:0,amount:cents(100_000)};
    const {s,bank,basis,books} = first([funding]);
    const low = {...bank, directive:true,tier1:40_000,leverageRatio:0.04};
    const need = supportNeed(catalog,low);
    expect(need).toBeGreaterThan(50_000);
    const input = { opening:{december:100*billion,quarters:Array(4).fill(100*billion),short:[50*billion]},
      failed:false,unpaid:0,overdue:false,wholesale:50*billion,lcr:0.6,nsfr:1,bankLcr:1,bankNsfr:1,targets,response:null };
    const request = reviewClose(catalog,books,low,basis,null,input,false);
    expect(request).toMatchObject({capacity:100_000,liquidityShort:true,request:{status:'requested',due:2}});
    const response = reviewClose(catalog,books,{...low,period:1},basis,request,{...input,response:need},false);
    expect(response.request?.status).toBe('pending');
    const approved = reviewClose(catalog,books,{...low,period:2},basis,response,input,false);
    expect(approved.request?.status).toBe('approved');
    expect(supportOrder(approved.request,2,100_000)).toEqual([]);
    expect(supportOrder(approved.request,3,need-1)).toEqual([]);
    const orders = supportOrder(approved.request,3,100_000);
    expect(orders).toHaveLength(1);
    const runner = exampleRunner(catalog,orders,[]);
    runner.advanceMonth(s);
    runner.advanceMonth(s);
    expect(s.bank.capital?.cet1).toBe(1_000_000);
    runner.advanceMonth(s);
    expect(s.bank.capital?.cet1).toBe(1_000_000+need);
    expect(groupStatements(catalog,s.bank.ledger,s.parent.ledger,3).consolidated.equity).toBe(1_000_000);
  });

  it('keeps the three-month deadline despite a pending request and refuses late execution', () => {
    const {s,bank} = first();
    const critical = {...bank,category:'criticallyUndercapitalized' as const,tangibleEquity:1,tangibleEquityRatio:0.01};
    for (const m of [0,1,2]) {
      determineFailure(s,monthIndex(m),critical,1,3,()=>{});
      expect(s.status).toBe(m === 2 ? 'failed':'active');
    }
    expect(() => settle(s,month(1),[],unrestricted)).toThrow(/window/);
  });
});
