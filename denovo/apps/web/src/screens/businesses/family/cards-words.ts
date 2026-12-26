/** What the screens of the card programs and of merchant services say (`ui/families/cards.json`; Stage 35, E2). Pure, so that each is tested. */
import { cardsUi, companyName, tiersConfig } from '@denovo/config';
import type { CardMonth, CardTier, MerchantMonth } from '@denovo/sim';
import { formatMoney, formatMoneyFull, formatPercent } from '@denovo/ui';
import { share } from '../../../figures';
import type { FamilyFigure } from '../FamilyFigures';

const words = cardsUi, { figures } = words;
export const short = (cents: number): string => formatMoney(cents / 100);
export const count = (value: number): string => (Math.abs(value) >= 10 ? Math.round(value) : Number(value.toFixed(1))).toLocaleString('en-US');
export const nameOf = (company: string): string => (/^[a-z]/.test(company) ? companyName(company) : company);
export const tierName = (tier: number): string => tiersConfig.consumer.names[tier - 1] ?? `Tier ${String(tier)}`;
/** "85% of those who ask", or that none is taken. */
export const tierText = ({ accepted, approves }: CardTier): string => (accepted ? `${share(approves)} of those who ask` : 'Not accepted');

type Id = keyof typeof figures;
/** One figure over the last month and the last twelve. */
function rower<M>(months: readonly M[]) {
  const last = months.slice(-1), year = months.slice(-12), add = (rows: readonly M[], f: (m: M) => number) => rows.reduce((sum, m) => sum + f(m), 0);
  const row = (id: Id, text: (rows: readonly M[]) => string, from?: string, sum = false): FamilyFigure => ({ id, name: figures[id].name, how: figures[id].how, last: text(last), year: text(year), ...(from ? { from } : {}), ...(sum ? { sum } : {}) });
  return {
    row,
    money: (id: Id, f: (m: M) => number, from?: string, sum = false) => row(id, (rows) => short(add(rows, f)), from, sum),
    /** What stands at a month's end: the last one's, and the average of the year. */
    standing: (id: Id, f: (m: M) => number, write: (value: number) => string, from?: string): FamilyFigure => ({ ...row(id, () => write(add(last, f)), from), year: `${write(add(year, f) / Math.max(1, year.length))} on average` }),
    ratio: (id: Id, top: (m: M) => number, bottom: (m: M) => number, none: string, write: (value: number) => string, from?: string) => row(id, (rows) => { const under = add(rows, bottom); return under > 0 ? write(add(rows, top) / under) : none; }, from),
  };
}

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
    ratio('cost', (m) => m.winning, (m) => m.gained, 'Nobody won so', (value) => formatMoneyFull(value / 100, { cents: false }), now.gained > 0 ? `${short(now.winning)} for ${count(now.gained)}.` : undefined),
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
