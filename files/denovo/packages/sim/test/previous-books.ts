import type { GameState } from '../src/game/state';

/** 17 December 2026, 8.8. Verify every appended leaf is unused before
 * comparing the entire original v64 payload, including its journal. */
export function previousBooks(s: GameState) {
  const shrink = (values: Float64Array) => {
    if (values.slice(-7).some((v) => v !== 0)) throw Error('Nonzero instrument ledger');
    return values.slice(0, -7);
  };
  const { finance, ledger } = s.bank;
  if (
    finance.next !== 1 ||
    finance.holdings.length ||
    finance.issues.length ||
    finance.orders.length ||
    finance.postings.length ||
    finance.events.length
  )
    throw Error('Unexpected financing');
  const bank = {
    ...s.bank,
    ledger: {
      ...ledger,
      balances: shrink(ledger.balances),
      periods: ledger.periods.map((p) => ({ ...p, activity: shrink(p.activity), closing: shrink(p.closing) })),
    },
  };
  Reflect.deleteProperty(bank, 'finance');
  return { ...s, bank };
}

export function beforeCorrespondent(s: GameState) {
  const shrink=(values:Float64Array)=>{
    if(values.slice(-2).some(v=>v!==0))throw Error('Nonzero domestic bank settlement');
    return values.slice(0,-2);
  };
  const {ledger}=s.bank;
  return {...s,bank:{...s.bank,ledger:{...ledger,balances:shrink(ledger.balances),
    periods:ledger.periods.map(p=>({...p,activity:shrink(p.activity),closing:shrink(p.closing)}))}}};
}

// 20 December 2026, 9.24. A comparison is valid only with no trust balances or activity.
export function beforeTrust(s: GameState) {
  const shrink=(v:Float64Array)=>{
    if(v.slice(-3).some(n=>n!==0))throw Error('Nonzero trust ledger');
    return v.slice(0,-3);
  };
  const {ledger}=s.bank;
  return {...s,bank:{...s.bank,ledger:{...ledger,balances:shrink(ledger.balances),
    periods:ledger.periods.map(p=>({...p,activity:shrink(p.activity),closing:shrink(p.closing)}))}}};
}

// 21 December 2026, 9.25. Prove all four appended trading columns idle.
export function beforeSwaps(s: GameState) {
  const shrink=(v:Float64Array)=>{
    if(v.slice(-4).some(n=>n!==0))throw Error('Nonzero swap ledger');
    return v.slice(0,-4);
  };
  const {ledger}=s.bank;
  return {...s,bank:{...s.bank,ledger:{...ledger,balances:shrink(ledger.balances),
    periods:ledger.periods.map(p=>({...p,activity:shrink(p.activity),closing:shrink(p.closing)}))}}};
}

// 21 December 2026, 9.26. Prove both appended syndication columns idle: participants' funds and agent fees.
export function beforeSyndications(s: GameState) {
  const shrink=(v:Float64Array)=>{
    if(v.slice(-2).some(n=>n!==0))throw Error('Nonzero syndication ledger');
    return v.slice(0,-2);
  };
  if(s.entityBooks?.syndications||s.bank.loans.material.loans.some(l=>l.agent!==undefined))throw Error('Unexpected syndication desk');
  const {ledger}=s.bank;
  return {...s,bank:{...s.bank,ledger:{...ledger,balances:shrink(ledger.balances),
    periods:ledger.periods.map(p=>({...p,activity:shrink(p.activity),closing:shrink(p.closing)}))}}};
}

// 23 December 2026, 9.28. Prove all five appended underwriting columns idle: inventory, coupons exempt and taxable, fees, gains.
export function beforeUnderwriting(s: GameState) {
  const shrink=(v:Float64Array)=>{
    if(v.slice(-5).some(n=>n!==0))throw Error('Nonzero underwriting ledger');
    return v.slice(0,-5);
  };
  if(s.entityBooks?.underwriters||s.bank.underwriting)throw Error('Unexpected underwriting desk');
  const {ledger}=s.bank;
  return {...s,bank:{...s.bank,ledger:{...ledger,balances:shrink(ledger.balances),
    periods:ledger.periods.map(p=>({...p,activity:shrink(p.activity),closing:shrink(p.closing)}))}}};
}
