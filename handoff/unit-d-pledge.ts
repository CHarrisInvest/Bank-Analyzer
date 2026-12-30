// One bank, its waterfall as the house has it: lend all the rule allows at one floor, run the month's funding, measure again.
const root = process.argv[2];
const main = async () => {
const I = await import(root + '/packages/sim/src/index.ts');
const { bankConfig } = await import(root + '/packages/config/src/index.ts');
const F = await import(root + '/packages/sim/src/bank/funding.ts'), P = await import(root + '/packages/sim/src/bank/pledging.ts'), L = await import(root + '/packages/sim/src/accounting/ledger.ts');
const $ = I.money.fromDollars;
const rates = I.marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const e = I.createEngine(bankConfig, { checkInvariants: true }), c = e.catalog;
const g0 = e.newGame({ seed: 'FUND-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates });
e.submitDecisions(g0, { homeLoanBank: true }); e.advance(g0, { target: { months: 24 }, stopOn: [] });
for (const member of [true, false]) for (const floor of [0.15, 0.3, 0.45, 0.6]) {
  const g = e.load(e.save(g0)), b = g.bank; b.borrowings.member = member && b.borrowings.member;
  const steps = F.houseWaterfall(c), pos = P.collateralPosition(c, b, rates), min = Math.round(I.totalDeposits(c, b.ledger.balances) * 0.03);
  const src = F.lendingSources(c, b, rates, min, I.ORDINARY_STANDING, steps, pos), mix = I.fundingMix(c, b, rates, pos);
  const { capacity, held } = I.lendingWithinLimits(mix, { liquidity: floor, wholesale: 1 }, src.cash, src.borrowed, F.fundingAhead(c, b, rates, min, I.ORDINARY_STANDING, steps, P.holdingsOf(c, b, rates)));
  const p = L.openPeriod(b.ledger);
  L.post(c.chart, b.ledger, { period: p, phase: 'funding', source: 'probe', lines: [L.debit('1690', capacity), L.credit(c.roles.cash, capacity)] });
  F.fundBank(c, b, p, rates, I.ORDINARY_STANDING, F.houseFundingPlan(c, min));
  const after = I.fundingMix(c, b, rates, P.collateralPosition(c, b, rates));
  console.log(member ? 'member' : 'not a member', 'floor', floor, 'before', (mix.liquidAssets / mix.totalAssets).toFixed(3), 'own', (src.cash/1e8).toFixed(1), 'lines', (src.borrowed/1e8).toFixed(1), 'may lend', (capacity/1e8).toFixed(1), held, 'after', (after.liquidAssets / after.totalAssets).toFixed(3), 'borrowed', ((b.borrowed + b.borrowings.overnightAdvances)/1e8).toFixed(1));
}
process.exit(0); };
void main();
