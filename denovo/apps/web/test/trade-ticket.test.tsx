import { bankConfig } from '@denovo/config';
import { createEngine, decisionsView, marketRatesFromMacro, money, type SecurityOrder } from '@denovo/sim';
import { formatMoney } from '@denovo/ui/format';
import { describe, expect, it, vi } from 'vitest';
import { changeLine } from '../src/labels';
import { TradeTicketScreen } from '../src/screens/TradeTicket';
import { words } from './figure-table';

/** The trade ticket over a game, read as a player reads it: the engine answers at once, as its worker would a moment later. */
const { client } = vi.hoisted(() => ({ client: { current: null as unknown } }));
vi.mock('../src/state/use-view', () => ({ useView: (ask: (from: unknown) => unknown) => ask(client.current) }));
vi.mock('../src/state/use-ask', async (load) => ({ ...(await load<object>()), useAsk: (ask: (from: unknown) => unknown) => ({ value: ask(client.current), pending: false, failed: false, retry: () => undefined }) }));

const $ = money.fromDollars;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const engine = createEngine(bankConfig, { checkInvariants: true });
const note = engine.catalog.securities.findIndex((c) => c.id === 'ust_note');
const buy = (amount: number, designation: 'afs' | 'htm' = 'afs', maturityMonths = 60): SecurityOrder => ({ kind: 'buy', classIndex: note, designation, maturityMonths, amount: $(amount) });
const sell = (designation: 'afs' | 'htm' = 'afs'): SecurityOrder => ({ kind: 'sell', classIndex: note, share: 1, designation });

function bank() {
  const game = engine.newGame({ seed: 'BOND-1', bankName: 'Ladder Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), style: 'handsOn', rates });
  engine.advanceMonth(game);
  expect(engine.submitDecisions(game, { orders: [buy(9_000_000), buy(1_000_000, 'htm', 36)] }).ok).toBe(true);
  engine.advanceMonth(game);
  client.current = { securities: () => engine.securities(game), decisions: () => decisionsView(engine.catalog, game), securityQueue: (orders: SecurityOrder[]) => engine.securityQueue(game, orders) };
  const shown = (...orders: SecurityOrder[]) => {
    expect(engine.submitDecisions(game, { orders }).ok).toBe(true);
    return words(<TradeTicketScreen />);
  };
  return { game, shown };
}

describe('the trade ticket', () => {
  it('prices the queue in the order it runs, and again without an order that is removed', () => {
    const { game, shown } = bank();
    const free = engine.securityQueue(game, []).free;
    expect(free).toBeGreaterThan(17_000_000);
    // The sale pays for the purchase; without it, the ticket says how far the cash goes.
    expect(shown(sell(), buy(25_000_000))).not.toContain('There is cash for');
    expect(shown(buy(25_000_000))).toContain(`There is cash for ${formatMoney(free)} of it.`);
    // Four sales of one lot raise its cash once: the last three have nothing to sell, and the purchase no more to spend.
    const four = shown(sell(), sell(), sell(), sell(), buy(48_000_000), buy(1_000_000));
    expect(four.match(/Nothing is left to sell/g)).toHaveLength(3);
    expect(four.match(/There is cash for \$2[67]\.\d+M of it\./g)).toHaveLength(1);
    expect(four).toContain('There is no cash for it.');
    expect(four).toContain('$0 free for purchases once the orders below are filled');
  });

  it('says that what is bought to hold after held to maturity is given up is bought for sale', () => {
    const { shown } = bank();
    expect(shown(buy(500_000, 'htm'), sell('htm'))).not.toContain('It is bought for sale');
    expect(shown(sell('htm'), buy(500_000, 'htm'))).toContain('It is bought for sale: an order before it gives up held to maturity.');
  });

  it('says how much of the cash there is lent overnight, where any is', () => {
    const { game, shown } = bank();
    expect(shown()).not.toContain('is lent to other banks overnight');
    engine.submitDecisions(game, { modes: { funding: 'manual', securities: 'manual' }, spareCash: 'fedFundsSold', securitiesPolicy: { targetCashShareOfAssets: 0.05 } });
    engine.advanceMonth(game);
    const lent = game.bank.borrowings.fedFundsSold / 100;
    expect(lent).toBeGreaterThan(5_000_000);
    expect(shown()).toContain(`Of it ${formatMoney(lent)} is lent to other banks overnight`);
    expect(shown(buy(48_000_000))).not.toContain('is lent to other banks overnight');
  });

  it('tells in the change list what was not bought', () => {
    const { game } = bank();
    engine.submitDecisions(game, { orders: [buy(48_000_000)] });
    const cut = engine.advanceMonth(game).changes.find((change) => change.control === 'securities.cut.ust_note');
    if (!cut) throw new Error('nothing was cut');
    const line = changeLine(cut, (id) => (id === 'ust_note' ? 'Treasury notes' : id), () => '');
    expect(line.what).toBe('Not bought for want of cash: Treasury notes');
  });
});
