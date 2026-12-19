import type { BankConfig, CardContract } from '@denovo/config';
import { roundHalfAway as round } from '../core/money';
import { sweep, type Model } from './economics';
import type { CardClose } from './cards';

function base(c: BankConfig) {
  const q = c.cards,
    s = q.study;
  return {
    bounty: s.bounty[1],
    bps: s.bps[1],
    utilization: q.utilization,
    activation: q.activation,
    approval: q.approval,
    attrition: q.attrition,
    applicationCost: s.applicationCost[1],
    paid: 0,
    distribution: 0,
    ftpRate: 0,
  };
}

// Independent replacement-volume budget. During ramp, acquire the growth
// as well as replacing lost accounts. Never earn a second opening bounty.
function curve(
  c: BankConfig,
  m: Model,
  x: ReturnType<typeof base>,
  stress: boolean,
  price: 'discount' | 'standard' | 'premium',
) {
  const t = c.service.pools.cards,
    q = c.cards;
  const cost = stress ? c.profit.stressCost : 1;
  const demand = stress ? c.profit.stressVolume : 1;
  const at = (n: number, prior = n) => {
    const wins = n - prior * (1 - x.attrition);
    const applications = wins / (x.approval * q.completion);
    const bounty = round(wins * x.activation * x.bounty);
    const spend = round(n * x.activation * q.opportunity * x.utilization * m.prices * (1 - q.returns));
    const revenue = bounty + round((spend * x.bps) / 10000);
    const running =
      m.fixed +
      m.prices *
        (n * t.each + (n >= t.stepAt ? t.step : 0) + applications * (q.review + x.paid * x.applicationCost));
    return (
      revenue -
      round(revenue * t.payout) -
      round(bounty * x.paid * x.distribution) -
      round(cost * running) -
      round(revenue * x.ftpRate)
    );
  };
  const result = sweep(c.service, t, m, price, cost, c.profit.paybackMonths, demand, at, at);
  // A front-loaded bounty can leave positive cash for the entire study
  // despite negative steady earnings. That surplus must eventually run out.
  for (const path of result.cases) if (path.pretax < 0) path.payback = null;
  return {
    ...result,
    attainable:
      result.crossings.some((row) => row.after >= 0 && row.volume <= m.capacity * demand) ||
      result.first === 0,
  };
}

export function cardCurves(c: BankConfig, m: Model, contract?: CardContract, h?: CardClose, ftp = 0) {
  const input = base(c);
  if (contract) Object.assign(input, { bounty: contract.bounty, bps: contract.bps });
  if (h) {
    input.utilization = h.utilization;
    input.paid = h.applications
      ? Math.min(1, h.attributed / (h.applications * c.cards.approval * c.cards.completion))
      : 0;
    input.applicationCost = input.paid
      ? (h.media + h.disclosure) / (m.prices * input.paid * h.applications)
      : 0;
    input.distribution = h.bounty && input.paid ? h.commission / (h.bounty * input.paid) : 0;
    input.ftpRate = h.receivable ? -ftp / h.receivable : 0;
  }
  return (['discount', 'standard', 'premium'] as const).flatMap((price, i) =>
    [false, true].map((stress) => {
      const bps = price === 'standard' ? input.bps : Number(c.cards.study.bps[i]);
      return { ...curve(c, m, { ...input, bps }, stress, price), bps };
    }),
  );
}

export function cardStudy(c: BankConfig) {
  const s = c.cards.study;
  const baseModel = {
    current: 0,
    capacity: s.scale[1],
    fixed: s.fixed,
    prices: 1,
    share: 1,
    upfront: s.upfront,
    ramp: s.ramp,
  };
  const scenarios = [{ vary: 'organic', x: base(c) }];
  for (const key of [
    'bounty',
    'bps',
    'activation',
    'utilization',
    'approval',
    'attrition',
    'applicationCost',
    'paid',
  ] as const)
    for (const v of s[key]) scenarios.push({ vary: key, x: { ...base(c), paid: s.paid[1], [key]: v } });
  for (const channel of ['partnership', 'coBrand'] as const) {
    scenarios.push({
      vary: channel,
      x: {
        ...base(c),
        paid: 1,
        distribution: c.cards[channel],
        applicationCost: c.marketing.channels[channel].costPerAccount * 100,
      },
    });
  }
  return scenarios.flatMap(({ vary, x }) =>
    s.scale.flatMap((capacity) =>
      [false, true].map((stress) => ({
        vary,
        x,
        stress,
        ...curve(c, { ...baseModel, capacity }, x, stress, 'standard'),
      })),
    ),
  );
}
