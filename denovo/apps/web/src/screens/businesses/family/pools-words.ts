/** What the screens of equipment leasing and of securitization say, and the orders they draw up (`ui/families/pools.json`; Stage 35, E6). Pure, so that each is tested. */
import { bankConfig, poolsUi, tiersConfig, type AbsOrder, type LeaseOrder } from '@denovo/config';
import type { LeaseMonth, LeasesView, MonthAhead, MonthRef, PoolDeal, PoolLot, PoolMonth, PoolStock, PoolsView } from '@denovo/sim';
import { formatPercent } from '@denovo/ui';
import { why } from '../../../business-words';
import { readPercent } from '../../../components/NumberField';
import { monthNameAt, share } from '../../../figures';
import type { FamilyFigure } from '../FamilyFigures';
import { count, rowsOf, short } from './rows';

const words = poolsUi, { figures } = words, rules = bankConfig.securitization;
export const tierNameOf = (scale: PoolStock['scale'], tier: number): string => tiersConfig[scale].names[tier] ?? `Tier ${String(tier + 1)}`;
/** The quarter or the month a lot was made in. Those of before the game have no date in it. */
export const madeText = (lot: Pick<PoolLot, 'made'>, kind: PoolStock['kind'], now: MonthRef): string => (lot.made < 0 ? 'Before the bank opened' : kind === 'equipment' ? monthNameAt(now, lot.made) : `${monthNameAt(now, lot.made)} to ${monthNameAt(now, lot.made + 2)}`);
export const lotKey = ({ tier, made }: Pick<PoolLot, 'tier' | 'made'>): string => `${String(tier)}:${String(made)}`;

/** An issue as it is drawn up; figures as typed. Nothing in it is the engine's until it is signed. */
export interface IssueDraft {
  readonly product?: string;
  readonly lots?: readonly string[];
  readonly part?: string;
  readonly senior?: string;
  readonly mezzanine?: string;
  readonly retain?: string;
  readonly limit?: string;
  readonly rating?: 'AAA' | 'A';
  readonly way?: 'sale' | 'funding';
  readonly servicing?: 'released' | 'retained';
}
/** The draft for loans of another kind: their lots are others, and investors ask another rate of them. */
export const forProduct = (draft: IssueDraft, product: string): IssueDraft => ({ ...Object.fromEntries(Object.entries(draft).filter(([key]) => key !== 'lots' && key !== 'limit')), product });
type IssueField = 'part' | 'senior' | 'mezzanine' | 'retain' | 'limit';
export type Issue = NonNullable<AbsOrder['issue']>;
const eligibleOf = (stock: PoolStock): number => stock.lots.reduce((sum, lot) => sum + lot.eligible, 0);
const typed = (value: number): string => String(Math.round(value * 10_000) / 100);
export interface IssuePlan {
  readonly stock: PoolStock;
  readonly lots: readonly string[];
  readonly shown: Readonly<Record<IssueField, string>>;
  readonly rating: 'AAA' | 'A';
  readonly way: 'sale' | 'funding';
  readonly servicing: 'released' | 'retained';
  readonly amount: number;
  /** What is left for the last notes; null while a figure is wrong. */
  readonly rest: number | null;
  readonly problems: Readonly<Partial<Record<IssueField, string>>>;
  /** Null while nothing is chosen or a figure is wrong. */
  readonly issue: Issue | null;
}
/** What the draft comes to: the loans in it, its notes, and the order. Null where the bank has no loans of a kind that can be sold so. */
export function planIssue(view: Pick<PoolsView, 'stock' | 'trustee' | 'collectsHomeLoans'>, draft: IssueDraft): IssuePlan | null {
  const stock = view.stock.find((one) => one.product === draft.product) ?? [...view.stock].sort((a, b) => eligibleOf(b) - eligibleOf(a))[0];
  if (!stock) return null;
  const { proposed, margin } = words, shown = { part: draft.part ?? typed(proposed.part), senior: draft.senior ?? typed(proposed.senior), mezzanine: draft.mezzanine ?? typed(proposed.mezzanine), retain: draft.retain ?? typed(rules.minimum), limit: draft.limit ?? typed(Math.ceil((stock.asked + margin) * 1_000) / 1_000) };
  const problems: Partial<Record<IssueField, string>> = {};
  const read = (field: IssueField, min: number, max: number): number => {
    const value = readPercent(shown[field], { min, max });
    if (value === null) problems[field] = `Enter a figure from ${String(min)}% to ${String(max)}%.`;
    return value ?? 0;
  };
  const part = read('part', 1, 100), senior = read('senior', 1, 98), mezzanine = read('mezzanine', 1, 98), retain = read('retain', rules.minimum * 100, 99), limit = read('limit', 0.1, 99);
  if (!problems.senior && !problems.mezzanine && senior + mezzanine >= 1) problems.mezzanine = 'Both together have to leave a part for the last notes.';
  const lots = (draft.lots ?? []).filter((key) => stock.lots.some((lot) => lotKey(lot) === key && lot.eligible > 0));
  const picks = stock.lots.filter((lot) => lots.includes(lotKey(lot))).map((lot) => ({ tier: lot.tier, vintage: lot.made, amount: Math.floor(lot.eligible * part) })).filter((pick) => pick.amount > 0), amount = picks.reduce((sum, pick) => sum + pick.amount, 0);
  const home = stock.kind === 'mortgage', servicing = home && !view.collectsHomeLoans ? 'released' : (draft.servicing ?? 'retained'), way = draft.way ?? 'sale', rating = draft.rating ?? 'AAA', wrong = Object.keys(problems).length > 0;
  return {
    stock, lots, shown, rating, way, servicing, amount, problems, rest: wrong ? null : 1 - senior - mezzanine,
    // Investors take as much as the market has for it: what the bank names is no bound of its own.
    issue: wrong || picks.length === 0 ? null : { product: stock.product, picks, senior, mezzanine, retain, limit, isolated: way === 'sale', exchange: true, control: false, fundInstead: way === 'funding', bid: rules.demand, trustee: view.trustee, rating, servicing },
  };
}

type Close = NonNullable<NonNullable<MonthAhead['month']>['securitization']>;
export const closeAhead = (ahead: MonthAhead | null | undefined): Close | null => (ahead?.why === null ? (ahead.month?.securitization ?? null) : null);
/** Why the month would not carry the issue out, in words; null where it would. */
export function failsText({ reason, funding, queue }: Pick<Close, 'reason' | 'funding' | 'queue'>): string | null {
  if (reason === '') return null;
  const known = words.refused[reason as keyof typeof words.refused] as string | undefined;
  if (known) return known;
  return funding && funding.gap > 0 ? `The bank’s cash is ${short(funding.gap)} short of what the issue costs beside what it has to keep.` : reason === 'Capacity' && queue > 0 ? `It is ${short(queue)} more than its people may sell in a month.` : why(reason);
}
/** What an issue the month would carry out comes to. */
export function outcomeRows(close: Close): readonly { readonly name: string; readonly value: string; readonly note: string }[] {
  const { placed, partner } = close;
  if (!placed) return [];
  const { result: { pool, proceeds, cost, gain, sold }, rights } = placed, booked = gain + (rights?.right ?? 0);
  return [
    { name: 'Rating of the safest notes', value: pool.grade, note: '' },
    { name: 'Notes investors buy', value: short(sold), note: 'At their face.' },
    { name: 'Paid by investors', value: short(proceeds), note: '' },
    { name: 'Cost of the issue', value: short(-(cost + partner)), note: partner > 0 ? `${short(partner)} of it is the outside company’s.` : 'Whatever its size, but for a small part.' },
    ...(pool.sale ? [{ name: booked < 0 ? 'Loss as the loans are sold' : 'Gain as the loans are sold', value: short(booked), note: 'Before the cost of the issue.' }] : []),
    { name: 'Capital', value: pool.transfer ? 'Freed' : 'Not freed', note: pool.transfer ? 'Only the notes the bank keeps still take some.' : 'The loans still count in full.' },
  ];
}
export const gradeText = (grade: string): string => (grade === 'none' ? 'No rating' : grade);
export const dealName = (deal: Pick<PoolDeal, 'issued' | 'name'>, now: MonthRef): string => `${deal.name}, ${monthNameAt(now, deal.issued)}`;
/** A price as a part of the face of a note. */
export const priceText = (price: number): string => formatPercent(price, { kind: 'ratio', decimals: 1 });

export type PoolPolicy = NonNullable<AbsOrder['policy']>;
export interface PoolTerms { readonly mode?: PoolPolicy['mode']; readonly utilization?: string; readonly review?: boolean; readonly override?: boolean }
export function planPoolTerms(policy: PoolPolicy, draft: PoolTerms): { readonly policy: PoolPolicy; readonly problem: string | null } {
  const mode = draft.mode ?? policy.mode, value = draft.utilization === undefined ? policy.utilization : readPercent(draft.utilization, { min: 1, max: 100 });
  return { policy: { mode, utilization: value ?? policy.utilization, review: draft.review ?? policy.review, override: mode !== 'manual' && (draft.override ?? false) }, problem: value === null ? 'Enter a figure from 1% to 100%.' : null };
}
export type LeasePolicy = NonNullable<LeaseOrder['policy']>;
export interface LeaseTerms { readonly utilization?: string; readonly review?: boolean; readonly modify?: boolean }
export function planLeaseTerms(policy: LeasePolicy, draft: LeaseTerms): { readonly policy: LeasePolicy; readonly problem: string | null } {
  const value = draft.utilization === undefined ? policy.utilization : readPercent(draft.utilization, { min: 0, max: 100 });
  return { policy: { utilization: value ?? policy.utilization, review: draft.review ?? policy.review, modify: draft.modify ?? policy.modify }, problem: value === null ? 'Enter a figure from 0% to 100%.' : null };
}

export const leaseIncome = (m: LeaseMonth): number => m.interest + m.resale;
export const leaseCosts = (m: LeaseMonth): number => m.commission + m.people + m.running + m.provision;
export function leaseRows(months: readonly LeaseMonth[]): FamilyFigure[] {
  const now = months.at(-1);
  if (!now) return [];
  const { row, money, standing, ratio } = rowsOf(figures, months), add = (rows: readonly LeaseMonth[], f: (m: LeaseMonth) => number) => rows.reduce((sum, m) => sum + f(m), 0);
  return [
    standing('invested', (m) => m.invested, short), standing('leases', (m) => m.leases, count), ratio('yield', (m) => m.interest * 12, (m) => m.invested, 'No leases', (value) => share(value, 2)),
    standing('residual', (m) => m.residual, short, now.invested > 0 ? `${share(now.residual / now.invested)} of what is in leases.` : undefined), { ...row('used', () => share(now.used)), year: share(add(months.slice(-12), (m) => m.used) / Math.max(1, months.slice(-12).length)) },
    money('signed', (m) => m.signed, now.signed > 0 ? `${share(now.fromVendor / now.signed)} of them came through the dealer.` : undefined), money('left', (m) => m.left, now.disputed > 0 ? `${short(now.disputed)} more was disputed and lost.` : undefined), ratio('behind', (m) => m.behind, (m) => m.invested, 'No leases', (value) => share(value, 1), `${short(now.behind)} in the month.`),
    money('interest', (m) => m.interest), money('resale', (m) => m.resale), money('ended', (m) => m.bought + m.returned + m.renewed, now.bought + now.returned + now.renewed > 0 ? `${short(now.bought)} bought, ${short(now.returned)} given back and ${short(now.renewed)} carried on.` : undefined),
    money('commission', (m) => -m.commission), money('people', (m) => -m.people), money('running', (m) => -m.running), money('losses', (m) => -m.provision, `${short(now.written)} written off and ${short(now.recovered)} recovered in the month.`), money('leaseResult', (m) => leaseIncome(m) - leaseCosts(m), undefined, true),
  ];
}

export const poolIncome = (m: PoolMonth): number => m.gain + m.kept + m.marks + m.fees + m.borrowed;
export const poolCosts = (m: PoolMonth): number => m.issue + m.partner + m.failed + m.people + m.running + m.handling;
export function poolRows(months: readonly PoolMonth[]): FamilyFigure[] {
  if (months.length === 0) return [];
  const { money, standing } = rowsOf(figures, months);
  return [
    money('sold', (m) => m.sold), money('raised', (m) => m.raised), standing('outstanding', (m) => m.outstanding, short), money('gain', (m) => m.gain), money('kept', (m) => m.kept), money('marks', (m) => m.marks), money('fees', (m) => m.fees), money('borrowed', (m) => m.borrowed),
    money('issue', (m) => -(m.issue + m.partner + m.failed)), money('people', (m) => -m.people), money('desk', (m) => -(m.running + m.handling)), money('poolResult', (m) => poolIncome(m) - poolCosts(m), undefined, true),
  ];
}
/** Why the desk could take nothing new in the last month, in words; null where it could. */
export const heldText = ({ reason }: Pick<LeasesView, 'reason'>): string | null => (reason === '' ? null : why(reason));
