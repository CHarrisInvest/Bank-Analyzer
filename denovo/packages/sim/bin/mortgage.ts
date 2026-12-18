import { bankConfig } from '@denovo/config';
import { mortgageCurves } from '../src/businesses/mortgage-economics';
import { tba, buyout, executionPrice } from '../src/businesses/mortgage';
export function mortgageExample() {
  const q = bankConfig.mortgage;
  const curves = mortgageCurves(bankConfig, {
    policy: { channel: 'retail', processors: 2, execution: 'aggregator', hedge: 1, limit: 640000000 },
    product: 'res_1st_fixed30',
    share: 1,
    ramp: 4,
    upfront: 10000000,
    forward: 1,
    current: 320000000,
    overhead: null,
  });
  const high = curves.find((x) => !x.stress && x.margin === q.prices[2]);
  const crossing = high?.crossings[0]?.n;
  const perFile = Number(high?.cases.at(-1)?.allIn) / 16;
  if (!crossing || crossing < q.band[0] || crossing > q.band[1] || perFile < 1100000 || perFile > 1300000)
    throw Error('Investigate mortgage economics');
  return {
    basis: 'Invented cents, 16 files, $400,000 each. SRP and guarantee inside bid. No servicing retained.',
    perFile,
    curves,
    short: [-0.01, 0.01].map((move) => tba(10000000, 5, move, q.tbaCost)),
    routes: (['aggregator', 'cash', 'swap', 'ginnie'] as const).map((route) => ({
      route,
      ...executionPrice(q, route),
    })),
    buyout: buyout(q, 10000000, 1, 0.75),
  };
}
