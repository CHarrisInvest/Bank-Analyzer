/** What the screens of the desks that lend against collateral say, and the orders they draw up (`ui/families/files.json`; Stage 35, E5). Pure, so that each is tested. */
import { filesUi } from '@denovo/config';
import type { FileAct, FileRow, FilesMonth, FilesPool, MonthRef, OpenOrder } from '@denovo/sim';
import { formatMoneyFull } from '@denovo/ui';
import { monthNameAt, share } from '../../../figures';
import type { FamilyFigure } from '../FamilyFigures';
import { count, rowsOf, short } from './rows';

const words = filesUi, { figures } = words;
const exact = (cents: number): string => formatMoneyFull(cents / 100, { cents: false });
export const fileName = ({ kind, id }: Pick<FileRow, 'kind' | 'id'>): string => `${words.kinds[kind]} ${String(id)}`;
/** What is wrong with a line comes first, then its end. */
export function fileStands(f: FileRow, now: MonthRef): string {
  const { stands } = words;
  if (f.failed !== null) return stands.failed.replace('{month}', monthNameAt(now, f.failed));
  return f.late > 0 ? stands.late : f.short > 0 ? stands.short : f.expires < now.period ? stands.past : f.expires === now.period ? stands.ends : stands.running;
}
/** What stands behind a line, in a few words. */
export function behindText(f: FileRow, now: MonthRef): string {
  if (f.kind === 'finance') return 'What it earns';
  if (f.kind === 'fund') return `${short(f.collateral)} promised by investors${f.called > 0 ? `, and ${short(f.called)} asked for` : ''}`;
  if (f.loans) return f.loans.count === 0 && f.collateral === 0 ? 'No home loans now' : `${short(f.collateral)} of home loans${f.loans.count > 0 ? `, the oldest held ${String(f.loans.days)} days` : ''}`;
  return `${short(f.collateral)} of bills and goods${f.audited === null ? '' : `, looked at in ${monthNameAt(now, f.audited)}`}`;
}
export const actName = ({ act, sum }: Pick<OpenOrder, 'act' | 'sum'>, { claim }: Pick<FileRow, 'claim'>): string => words.acts[act].name.replace('{sum}', sum === null ? '' : exact(sum)).replace('{owed}', exact(claim));

/** The orders drafted, by borrower: one each, or none. */
export type Draft = Readonly<Record<number, FileAct>>;
/** The draft with this order for one borrower, or with none for it. */
export const withOrder = (draft: Draft, id: number, act: FileAct | null): Draft => ({ ...Object.fromEntries(Object.entries(draft).filter(([key]) => Number(key) !== id)), ...(act ? { [id]: act } : {}) });
/** The kinds of order open to any borrower, in the order the engine lists them. */
export const actsOpen = (files: readonly FileRow[]): readonly FileAct[] => (Object.keys(words.acts) as FileAct[]).filter((act) => files.some((f) => f.acts.some((one) => one.act === act)));
/** The same order given to every borrower it is open to, beside those drafted for others; taken from them all where they have it. */
export function setAll(draft: Draft, files: readonly FileRow[], act: FileAct): Draft {
  const open = files.filter((f) => f.acts.some((one) => one.act === act)), all = open.every((f) => draft[f.id] === act), kept = Object.fromEntries(Object.entries(draft).filter(([id]) => !open.some((f) => f.id === Number(id))));
  return all ? kept : { ...draft, ...Object.fromEntries(open.map((f) => [f.id, act])) };
}
const chosen = (draft: Draft, files: readonly FileRow[]): readonly OpenOrder[] => files.flatMap((f) => f.acts.filter((one) => one.act === draft[f.id]));
/** The month's order for its borrowers, each as the engine made it out; null while none is drafted. */
export function filesOrder(id: number, pool: FilesPool, policy: object, draft: Draft, files: readonly FileRow[]) {
  const notices = chosen(draft, files).map((one) => one.notice);
  return notices.length === 0 ? null : { service: { lines: [{ id, policy, [pool]: { notices } }] } };
}
const brings = (orders: readonly OpenOrder[]) => orders.reduce((sum, one) => sum + (one.sum ?? 0), 0);
/** What is drafted, in a sentence: "2 to renew, $40,000 to be repaid." */
export function planText(draft: Draft, files: readonly FileRow[]): string {
  const orders = chosen(draft, files), parts = actsOpen(files).flatMap((act) => {
    const mine = orders.filter((one) => one.act === act);
    return mine.length === 0 ? [] : [words.acts[act].plan.replace('{count}', String(mine.length)).replace('{sum}', exact(brings(mine))).replace('{lost}', exact(files.reduce((sum, f) => sum + (draft[f.id] === act ? f.claim : 0), 0) - brings(mine)))];
  });
  return parts.length === 0 ? 'Nothing is ordered yet.' : `${parts.join(', ')}.`;
}

export const filesIncome = (m: FilesMonth): number => m.interest + m.earned;
export const filesCosts = (m: FilesMonth): number => m.payroll + m.payout + m.running + m.provision;
export function filesRows(months: readonly FilesMonth[], pool: FilesPool): FamilyFigure[] {
  const now = months.at(-1);
  if (!now) return [];
  const { money, standing, ratio } = rowsOf(figures, months);
  return [
    standing('customers', (m) => m.customers, count, `${count(now.won)} won, ${count(now.lost)} lost and ${count(now.renewed)} renewed in the month.`),
    standing('drawn', (m) => m.drawn, short, now.drawn + now.unused > 0 ? `${share(now.drawn / (now.drawn + now.unused))} of what is promised.` : undefined), standing('unused', (m) => m.unused, short),
    standing('headroom', (m) => Math.max(0, m.carried + m.short - m.drawn), short, `The collateral carries ${short(now.carried)}.`), standing('short', (m) => m.short, short), ratio('late', (m) => m.late, (m) => m.drawn, 'Nothing drawn', (value) => share(value, 1)),
    money('draws', (m) => m.draws), money('repaid', (m) => m.repaid), ...(pool === 'ndfi' ? [money('calls', (m) => m.collected, `${short(now.called)} more was called in the month.`)] : []),
    money('interest', (m) => m.interest), money('fees', (m) => m.earned, now.partner > 0 ? `An outside company keeps ${short(now.partner)} of the fees paid in the month.` : undefined), money('people', (m) => -(m.payroll + m.payout)), ...(pool === 'warehouse' ? [] : [money('audits', (m) => -m.audits)]), money('running', (m) => -(m.running - m.audits)),
    money('losses', (m) => -m.provision, `${short(now.written)} written off and ${short(now.recovered)} recovered in the month.`), money('result', (m) => filesIncome(m) - filesCosts(m), undefined, true),
  ];
}
