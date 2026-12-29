/** What the screens of the desks that serve clients for a fee say alike (`ui/families/clients.json`; Stage 35, E7 and E8): what moved clients' assets, their months, and the handing on of clients. Pure, so that each is tested. */
import { CLIENT_FIGURES, clientsUi, companyName, FLOW_FIGURES } from '@denovo/config';
import type { AssetFlows, BreakEvenRow, ClientMonth, Handing, MonthAhead, MonthRef } from '@denovo/sim';
import { formatMoney } from '@denovo/ui';
import { monthNameAt } from '../../../figures';
import type { FamilyFigure } from '../FamilyFigures';
import { distanceShort } from '../health-words';
import { dollars } from '../words';

const words = clientsUi;
/** Cents, written short. */
export const short = (cents: number): string => formatMoney(cents / 100);
/** Clients: to the tenth under a hundred, since one on the way counts for a part. */
export const clientsText = (count: number): string => count.toLocaleString('en-US', { maximumFractionDigits: count < 100 ? 1 : 0 });
/** People of a team: those who support count for the part of their time they give. */
export const headsText = (count: number, one: string, many = `${one}s`): string => `${count.toLocaleString('en-US', { maximumFractionDigits: 1 })} ${count === 1 ? one : many}`;
/** Whether anybody was ever served, in the months kept: "none yet" is said of a business that never had a client. */
export const hadClients = (months: readonly Pick<ClientMonth, 'clients' | 'won'>[]): boolean => months.some((m) => m.clients > 0 || m.won > 0);
export const capital = (text: string): string => text.replace(/^./, (first) => first.toUpperCase());

const OUT = ['paid', 'withdrawn', 'left', 'spent'] as const;
/** What moved clients' assets, each line with its sign, so that they add up. A line that was nothing in either span is left out, but for the first and the last. */
export function flowRows({ last, year }: { readonly last: AssetFlows; readonly year: AssetFlows }): FamilyFigure[] {
  const signed = (flows: AssetFlows, key: (typeof FLOW_FIGURES)[number]) => (OUT.some((one) => one === key) ? -flows[key] : flows[key]);
  return FLOW_FIGURES.filter((key) => key === 'opening' || key === 'ending' || Math.round(last[key] / 100) !== 0 || Math.round(year[key] / 100) !== 0).map((key) => ({
    id: key, name: words.flows[key].name, how: words.flows[key].how, last: short(signed(last, key) || 0), year: short(signed(year, key) || 0), ...(key === 'ending' ? { sum: true } : {}),
  }));
}

const add = (rows: readonly ClientMonth[], key: Exclude<keyof ClientMonth, 'month'>): number => rows.reduce((sum, row) => sum + row[key], 0);
export type FigureWords = Partial<typeof words.figures>;
/** The desk's figures over its last month and its last twelve: income less costs, line by line, in the words of `figures`. */
export function monthRows(months: readonly ClientMonth[], figures: FigureWords = words.figures): FamilyFigure[] {
  const last = months.slice(-1), year = months.slice(-12), lends = year.some((m) => m.lending !== 0), costs = ['people', 'office', 'work'];
  if (last.length === 0) return [];
  return CLIENT_FIGURES.filter((key) => key !== 'lending' || lends).map((key) => {
    const count = key === 'clients' || key === 'won' || key === 'lost', text = (rows: readonly ClientMonth[]) => (key === 'clients' ? clientsText(rows.at(-1)?.clients ?? 0) : count ? clientsText(add(rows, key)) : short((costs.includes(key) ? -1 : 1) * add(rows, key) || 0));
    return { id: key, ...(figures[key] ?? words.figures[key]), last: text(last), year: text(year), ...(key === 'result' ? { sum: true } : {}) };
  });
}
export const spanText = (months: readonly unknown[]): string => (months.length >= 12 ? 'Last 12 months' : `Its ${String(months.length)} ${months.length === 1 ? 'month' : 'months'}`);

/** How far it has to go to cover its costs, where the engine has an answer. */
export function breakEvenText(row: BreakEvenRow | undefined): string | null {
  if (!row) return null;
  const { says, unit } = distanceShort(row);
  return unit ? `${says}, in ${unit.replace(/^./, (first) => first.toLowerCase())}` : says;
}

/** As the service desks of the bank say it (`FamilyFigures.tsx`): what the study counts and the figures under it do not. */
const COUNTED = 'It counts the business’s part of the bank’s common costs, and what money costs or earns the bank. The figures below leave both out.';
/** The same as a line over its figures, with what it counts beside them where it tells a volume, or that there is none. */
export function breakEvenLine(row: BreakEvenRow | undefined): string | null {
  const pays = breakEvenText(row);
  return pays === null ? null : `Break-even: ${pays}.${row?.common && (row.why === null || row.why === 'never') ? ` ${COUNTED}` : ''}`;
}

/** What handing its clients on costs. */
export const paysText = ({ key, cost, each, clients }: Handing): string => (clients > 0 ? words.handing[key === 'agencyTransfer' ? 'policies' : 'pays'].replace('{cost}', dollars(cost)).replace('{each}', dollars(each)).replace('{clients}', clientsText(Math.ceil(clients))) : words.handing.free);
/** What the coming month would make of the order, as `monthAhead` plays it: whether the clients go, or why they stay. */
export function goesText(ahead: MonthAhead | null, now: MonthRef, agency = false): { readonly says: string; readonly goes: boolean } | null {
  const h = ahead?.month?.service;
  if (!h || h.month !== now.period) return null;
  const month = monthNameAt(now, now.period), { goes, stays, because } = words.handing;
  if (h.handoff) return { says: goes.replace('{month}', month), goes: true };
  return { says: `${stays.replace('{month}', month)}${because[!h.staffing ? 'people' : !h.operational ? (agency ? 'agency' : 'systems') : 'cash']}`, goes: false };
}
/** Who could take them over: invented companies of one kind, each named by a number, but for the one they are with. */
export const successors = (kind: string, but: string | null = null): readonly string[] => Array.from({ length: 5 }, (_, i) => `${kind} ${String(i + 1)}`).filter((name) => name !== (but && companyName(but)));
