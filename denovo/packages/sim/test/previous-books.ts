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
