import { fedFundsRate } from '../bank/borrowing';
import { worth, runoffCurve } from '../kernels/cash-flows';
import { addLoans, rateMoneyAssumptions, type Position } from '../bank/rate-positions';
import { treasuryYield, type MarketRates } from '../bank/market-rates';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { roundHalfAway as round } from '../core/money';

// Principal-weighted time to next reset or repayment. The area under
// surviving principal is the premium in worth() at zero discount / coupon.
export function duration(p: Pick<Position, 'floats' | 'until' | 'payments' | 'quiet' | 'rate' | 'smm'>) {
  if (p.floats || p.until <= 1) return 1;
  if (p.rate > 0) return Math.max(1, ((worth(p.rate, 0, p.payments, p.quiet, p.smm, p.until) - 1) * 12) / p.rate);
  const n = Math.ceil(Math.min(p.until, p.payments + p.quiet));
  return Math.max(
    1,
    runoffCurve(0, p.payments, p.quiet, p.smm, p.until, n, new Float64Array(n + 1)).reduce((a, b) => a + b, 0),
  );
}
export function transferRate(r: MarketRates, months: number, shortSpread: number, termSpread: number) {
  const long = Math.min(1, (months - 1) / (12 - 1));
  const base = months < 3 ? r.sofr + ((treasuryYield(r, 3) - r.sofr) * (months - 1)) / 2 : treasuryYield(r, months);
  return base + shortSpread + (termSpread - shortSpread) * long;
}
export function closingMatch(c: Catalog, s: GameState) {
  const { profit, borrowing } = c.config;
  const short = fedFundsRate(c, s.rates, s.bank.borrowings.grade) - s.rates.fedFunds;
  // The sweep and every overnight reset use the same closing observation.
  const overnight = transferRate(s.rates, 1, short, borrowing.homeLoanBank.termSpread);
  const curve = (m: number) => m === 1 ? overnight : transferRate(s.rates, m, short, borrowing.homeLoanBank.termSpread);
  const loans = c.loans.map(() => ({ amount: 0, charge: 0, months: 0 }));
  function observeLoan(p: Position, i: number) {
    const l = loans[i];
    if (!l) throw Error('Unknown loan');
    const m = duration(p);
    l.amount += p.amount;
    l.months += p.amount * m;
    l.charge += p.amount * (curve(m) + (p.smm > 0 && !p.floats ? profit.optionLoan : 0));
  }
  const book = s.bank.deposits,
    a = (s.decisions ?? s.settings).depositAssumptions;
  const shopper = rateMoneyAssumptions(c);
  const deposits = c.deposits.map((_, i) => {
    const rung = Number(c.ladderOf[i]),
      ladder = book.ladder;
    let money = 0,
      time = 0;
    if (rung >= 0)
      for (let k = 0; k < Number(ladder.months[rung]); k++) {
        const b = Number(ladder.balance[Number(ladder.offsets[rung]) + k]),
          m = Math.max(1, k);
        if (!b) continue;
        money += b * curve(m);
        time += b * m;
      }
    return c.depositSegments.map((seg, j) => {
      const pos = i * c.depositSegments.length + j,
        amount = Number(book.segmentBalance[pos]);
      if (!amount) return null;
      if(c.deposits[i]?.source==='program'||c.deposits[i]?.source==='correspondent'||c.deposits[i]?.id==='sweep_brokerage')return {amount,months:1,ftp:round(amount*(curve(1)-profit.optionDeposit)/12)};
      if (rung >= 0)
        return {
          amount,
          months: time / Number(book.balance[i]),
          ftp: round((amount * money) / Number(book.balance[i]) / 12),
        };
      const quick = Math.min(amount, Number(book.rateBalance[pos])),
        life = Number(a.lifeYears[j]);
      const term = (years: number) => Math.min(c.config.rateRisk.nonMaturity.longestMonths, Math.max(1, 12 * years));
      const regular = term(life),
        hot = term(Math.min(life, shopper.lifeYears));
      const credit = (m: number) => curve(m) + profit.stability * (1 - 1 / m) - profit.optionDeposit;
      return {
        amount,
        months: ((amount - quick) * regular + quick * hot) / amount,
        ftp: round(((amount - quick) * credit(regular) + quick * credit(hot)) / 12),
      };
    });
  });
  return { loans, deposits, observeLoan, curve, overnight };
}

export function vintageBalances(c: Catalog, s: GameState, month: number) {
  const loans = c.loans.map(() => new Map<number, number>());
  addLoans(c, s.bank, s.rates, month + 1, (p, i, k) => {
    const ages = loans[i];
    if (ages && k >= 0) ages.set(k, (ages.get(k) ?? 0) + p.amount);
  });
  return loans.flatMap((ages, i) =>
    Array.from(ages, ([ageQuarter, performing]) => ({ product: c.loans[i]?.id, ageQuarter, performing })),
  );
}
