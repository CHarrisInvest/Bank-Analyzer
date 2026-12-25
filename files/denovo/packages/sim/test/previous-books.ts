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

// 23 December 2026, 9.28. Prove all five underwriting columns idle: inventory, coupons exempt and taxable, fees, gains.
// They stand just before the two of the syndication desk, which stay the chart's last.
export function beforeUnderwriting(s: GameState) {
  const shrink=(v:Float64Array)=>{
    const at=v.length-7,out=new Float64Array(v.length-5);
    if(v.slice(at,at+5).some(n=>n!==0))throw Error('Nonzero underwriting ledger');
    out.set(v.slice(0,at));out.set(v.slice(at+5),at);
    return out;
  };
  if(s.entityBooks?.underwriters||s.bank.underwriting)throw Error('Unexpected underwriting desk');
  const {ledger}=s.bank;
  return {...s,bank:{...s.bank,ledger:{...ledger,balances:shrink(ledger.balances),
    periods:ledger.periods.map(p=>({...p,activity:shrink(p.activity),closing:shrink(p.closing)}))}}};
}

// 24 December 2026, 9.29. Prove all eleven insurance columns idle: what agents, reinsurers and prepaid cover owe, premiums not earned,
// reserves, what reinsurers are owed, premiums earned and ceded, claims and what reinsurers bear of them, commissions.
// They stand just before the five of the capital markets desks.
export function beforeInsurance(s: GameState) {
  const shrink=(v:Float64Array)=>{
    const at=v.length-18,out=new Float64Array(v.length-11);
    if(v.slice(at,at+11).some(n=>n!==0))throw Error('Nonzero insurance ledger');
    out.set(v.slice(0,at));out.set(v.slice(at+11),at);
    return out;
  };
  if(s.entityBooks?.insurers)throw Error('Unexpected insurer');
  const {ledger}=s.bank;
  return {...s,bank:{...s.bank,ledger:{...ledger,balances:shrink(ledger.balances),
    periods:ledger.periods.map(p=>({...p,activity:shrink(p.activity),closing:shrink(p.closing)}))}}};
}

// 25 December 2026, 9.30. Prove the seven community development columns idle: deposits at such banks, loans to such funds, shares of tax credit funds with their impairment and amortization, and the interest on the first two.
// They stand just before the eleven of the insurer: apply this first.
export function beforeCommunity(s: GameState) {
  const shrink=(v:Float64Array)=>{
    const at=v.length-25,out=new Float64Array(v.length-7);
    if(v.slice(at,at+7).some(n=>n!==0))throw Error('Nonzero community development ledger');
    out.set(v.slice(0,at));out.set(v.slice(at+7),at);
    return out;
  };
  if(s.entityBooks?.communities||s.bank.community)throw Error('Unexpected community development desk');
  const {ledger}=s.bank;
  return {...s,bank:{...s.bank,ledger:{...ledger,balances:shrink(ledger.balances),
    periods:ledger.periods.map(p=>({...p,activity:shrink(p.activity),closing:shrink(p.closing)}))}}};
}
