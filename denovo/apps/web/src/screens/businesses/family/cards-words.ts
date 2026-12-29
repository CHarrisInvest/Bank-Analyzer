/** What the screens of the card programs and of merchant services say (`ui/families/cards.json`; Stage 35, E2). Pure, so that each is tested. */
import { cardsUi, companyName, tiersConfig } from '@denovo/config';
import type { CardMonth, CardTier, MerchantMonth } from '@denovo/sim';
import { formatMoneyFull, formatPercent } from '@denovo/ui';
import { share } from '../../../figures';
import type { FamilyFigure } from '../FamilyFigures';
import { count, rowsOf, short } from './rows';

export { count, short };

const words = cardsUi, { figures } = words;
export const nameOf = (company: string): string => (/^[a-z]/.test(company) ? companyName(company) : company);
export const tierName = (tier: number): string => tiersConfig.consumer.names[tier - 1] ?? `Tier ${String(tier)}`;
/** "85% of those who ask", or that none is taken. */
export const tierText = ({ accepted, approves }: CardTier): string => (accepted ? `${share(approves)} of those who ask` : 'Not accepted');

const rower = <M>(months: readonly M[]) => rowsOf(figures, months);

/** Who of the month's new customers the spending brought: "$3,000 for 25, of whom 10 came because of it." */
export const cameText = ({ winning, won, gained }: Pick<CardMonth, 'winning' | 'won' | 'gained'>): string =>
  `${short(winning)} for ${count(won)}. ${gained > 0.05 ? `${count(gained)} of them came because of it, and the rest by themselves.` : 'They would all have come by themselves.'}`;
const own = (m: CardMonth) => m.own;
const own0 = (f: (o: NonNullable<CardMonth['own']>) => number) => (m: CardMonth) => { const o = own(m); return o ? f(o) : 0; };
export const cardIncome = (m: CardMonth): number => m.share + m.bounty + own0((o) => o.interchange + o.yearly + o.interest)(m);
export const cardCosts = (m: CardMonth): number => m.partner + m.payroll + m.payout + m.running + own0((o) => o.rewards + o.provision)(m);
export function cardRows(months: readonly CardMonth[]): FamilyFigure[] {
  const now = months.at(-1);
  if (!now) return [];
  const { row, money, standing, ratio } = rower(months), o = now.own, won = `${count(now.won)} won and ${count(now.lost)} lost in the month.`;
  const people = money('people', (m) => -(m.payroll + m.payout)), winning = money('winning', (m) => -m.winning), running = money('running', (m) => -(m.running - m.winning)), result = money('result', (m) => cardIncome(m) - cardCosts(m), undefined, true);
  return [
    standing('customers', (m) => m.customers, count, won), standing('active', (m) => m.active, count, now.customers > 0 ? `${share(Math.min(1, now.active / now.customers))} of the cards out.` : undefined),
    row('applications', (rows) => `${count(rows.reduce((n, m) => n + m.approved, 0))} of ${count(rows.reduce((n, m) => n + m.applications, 0))}`),
    ratio('cost', (m) => m.winning, (m) => m.won, 'Nobody won', (value) => formatMoneyFull(value / 100, { cents: false }), now.won > 0 ? cameText(now) : undefined),
    money('spend', (m) => m.spend, now.active > 0 ? `${formatMoneyFull(now.spend / now.active / 100, { cents: false })} for each card in use.` : undefined),
    ...(o ? [money('interchange', own0((x) => x.interchange)), money('yearly', own0((x) => x.yearly)), money('interest', own0((x) => x.interest)), money('rewards', own0((x) => -x.rewards)), money('partner', (m) => -m.partner)] : [money('share', (m) => m.share, now.spend > 0 ? `${formatPercent(now.share / now.spend, { kind: 'ratio', decimals: 2 })} of what was spent.` : undefined), money('bounty', (m) => m.bounty)]),
    winning, people, running,
    ...(o ? [money('provision', own0((x) => -x.provision), `${short(o.written)} written off and ${short(o.recovered)} recovered in the month.`)] : []),
    result,
    ...(o ? [standing('balances', own0((x) => x.balances), short, o.limits > 0 ? `${share(o.balances / o.limits)} of ${short(o.limits)} of lines.` : undefined), ratio('late', own0((x) => x.late), own0((x) => x.balances), 'Nothing owed', (value) => share(value, 1), `${short(o.late)} in the month.`)] : []),
  ];
}

export const merchantIncome = (m: MerchantMonth): number => m.residual + m.bounty + m.recovered;
export const merchantCosts = (m: MerchantMonth): number => m.payroll + m.payout + m.running;
export function merchantRows(months: readonly MerchantMonth[]): FamilyFigure[] {
  const now = months.at(-1);
  if (!now) return [];
  const { money, standing } = rower(months), part = (value: number) => (now.sales > 0 ? `${formatPercent(value / now.sales, { kind: 'ratio', decimals: 2 })} of the sales.` : undefined);
  return [
    standing('merchants', (m) => m.customers, count, `${count(now.won)} won and ${count(now.lost)} lost in the month.`), money('sales', (m) => m.sales, `${short(now.refunds)} of it was given back to customers.`), money('passed', (m) => m.passed, part(now.passed)), money('kept', (m) => m.kept, part(now.kept)),
    money('residual', (m) => m.residual, now.kept > 0 ? `${share(now.residual / now.kept)} of it.` : undefined), money('bounties', (m) => m.bounty), money('losses', (m) => m.recovered - m.fraud - m.loss), money('checks', (m) => -m.checks),
    money('people', (m) => -(m.payroll + m.payout)), money('running', (m) => -(m.running - m.checks - m.fraud - m.loss)), money('result', (m) => merchantIncome(m) - merchantCosts(m), undefined, true), standing('held', (m) => m.held, short),
  ];
}
/** What moving these customers usually costs, cents. */
export const usualMove = (customers: number, each: 'card' | 'merchant'): number => Math.ceil(customers) * words.handover[each];
