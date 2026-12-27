/** What Corporate > Structure says of the group's companies and its money (`ui/group-money.json`; Stage 35, F1b). Pure: every figure and every yes or no is the engine's. */
import { governanceConfig, groupMoneyUi, type EntityOrder } from '@denovo/config';
import type { GroupCompany, GroupMoney, MoneyAct, MonthRef, OwnerDebts, OwnerSigned, OwnerWay } from '@denovo/sim';
import { formatMoneyFull } from '@denovo/ui';
import { stopOf } from './business-words';
import { monthNameAt, share } from './figures';
import { lineName } from './screens/businesses/words';

const words = groupMoneyUi;
/** To the cent where there are cents: an order takes a sum exactly. */
export const exactly = (cents: number): string => formatMoneyFull(cents / 100, { cents: cents % 100 !== 0 });
/** Whole dollars, for what is told and not signed. */
export const about = (cents: number): string => formatMoneyFull(cents / 100, { cents: false });
const put = (text: string, values: Readonly<Record<string, string>>) => text.replace(/\{([a-zA-Z]+)\}/g, (all, key: string) => values[key] ?? all);

export const ownerName = ({ owner }: Pick<GroupCompany, 'owner'>): string => (owner === 'parent' ? words.group.parent : words.group.bank);
export function owesText({ bills, tax, lent }: Pick<GroupCompany, 'bills' | 'tax' | 'lent'>): string {
  const say = words.group.owes, parts = ([['bills', bills], ['tax', tax], ['lent', lent]] as const).flatMap(([key, amount]) => (amount > 0 ? [put(say[key], { amount: about(amount) })] : []));
  return parts.length > 0 ? parts.join('; ') : say.nothing;
}
/** What the holding company owes past its date, in its row of the companies: its bills, and every payment missed on a loan or note. */
export function ownerOwes(owner: Pick<OwnerDebts, 'unpaid' | 'missed'> | null): string {
  const say = words.group.owes, parts = owner ? [...(owner.unpaid > 0 ? [put(say.bills, { amount: about(owner.unpaid) })] : []), ...owner.missed.map((one) => put(say.missed, { amount: about(one.owed), kind: kindName(one.kind) }))] : [];
  return parts.length > 0 ? parts.join('; ') : say.nothing;
}

/** What an order is called for this company: capital paid into one still to be formed is what forms it. */
const kindOf = (act: MoneyAct, { formed }: Pick<GroupCompany, 'formed'>) => (act === 'capitalize' && !formed ? 'form' : act);
export const actName = (act: MoneyAct, company: Pick<GroupCompany, 'formed'>): string => words.money.acts[kindOf(act, company)];
/** What is open for a company now, an order at a time: how much of it, and why none or no more. */
export function roomTexts(company: GroupCompany): { readonly act: MoneyAct; readonly open: boolean; readonly says: string }[] {
  const { money } = words;
  return (Object.keys(company.orders) as MoneyAct[]).flatMap((act): { act: MoneyAct; open: boolean; says: string }[] => {
    const room = company.orders[act], kind = kindOf(act, company);
    if (!room) return [];
    const why = room.why === null ? '' : ` ${stopOf(room.why).says}`;
    if (room.most <= 0) return [{ act, open: false, says: `${money.shut[kind]}${why}` }];
    return [{ act, open: true, says: `${put(money.room[kind], { owner: ownerName(company), most: exactly(room.most), amount: exactly(room.most) })}${why && act === 'distribute' ? why : ''}` }];
  });
}

/** For a dealer too small to sign any issue, what more would let it. */
export const shortText = ({ shortOfIssue }: Pick<GroupCompany, 'shortOfIssue'>): string | null => (shortOfIssue === null ? null : put(words.money.short, { amount: exactly(Math.ceil(shortOfIssue / 100) * 100) }));

/** One line of the form: what is chosen for a company, and the sum as typed. */
export interface Drafted { readonly act: MoneyAct | null; readonly typed: string | null }
export const NOTHING: Drafted = { act: null, typed: null };
/** The sum a line stands at: as typed, or where nothing is typed what the game proposes, or for what is paid in one sum, that. */
export function sumOf(company: GroupCompany, { act, typed }: Drafted): { readonly text: string; readonly cents: number | null; readonly wrong: string | null } {
  const room = act ? company.orders[act] : undefined;
  if (!room) return { text: '', cents: null, wrong: null };
  if (room.exact) return { text: exactly(room.most), cents: room.most, wrong: null };
  const text = typed ?? (room.proposed === null ? '' : (room.proposed / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }));
  const bare = text.replace(/[$,\s]/g, ''), cents = /^\d+(\.\d{1,2})?$/.test(bare) ? Math.round(Number(bare) * 100) : null;
  if (text === '') return { text, cents: null, wrong: null };
  if (cents === null || cents < 1 || cents > room.most) return { text, cents: null, wrong: put(words.money.wrong, { most: exactly(room.most) }) };
  return cents < room.least ? { text, cents: null, wrong: put(words.money.least, { least: exactly(room.least) }) } : { text, cents, wrong: null };
}
export interface Batch {
  /** The orders of the month as one; null while a sum is missing or wrong, or where nothing is chosen. */
  readonly orders: readonly Omit<EntityOrder, 'month'>[] | null;
  /** Where one owner is asked for more than it has to spare, though each order alone is open. */
  readonly over: readonly string[];
}
export function batchOf(view: GroupMoney, drafts: ReadonlyMap<number, Drafted>): Batch {
  const rows = view.companies.flatMap((company) => { const draft = drafts.get(company.id); return draft?.act ? [{ company, act: draft.act, cents: sumOf(company, draft).cents }] : []; });
  // An advance is always the bank's; what sets a desk of the bank's up is too. What sets a company up is its own cash.
  const payer = ({ company, act }: (typeof rows)[number]) => (act === 'advance' || (act === 'commit' && company.desk) ? 'bank' : act === 'capitalize' ? company.owner : null);
  const over = (['bank', 'parent'] as const).flatMap((owner) => {
    const sum = rows.reduce((n, row) => n + (payer(row) === owner ? (row.cents ?? 0) : 0), 0), spare = view.spare[owner];
    return spare !== null && sum > spare ? [put(words.money.over, { sum: exactly(sum), owner: owner === 'bank' ? 'the bank' : 'the holding company', spare: exactly(Math.max(0, spare)) })] : [];
  });
  return { orders: rows.length > 0 && over.length === 0 && rows.every((row) => row.cents !== null) ? rows.map(({ company, act, cents }) => ({ id: company.id, action: act, amount: cents ?? 0 })) : null, over };
}
export function spareTexts({ spare }: Pick<GroupMoney, 'spare'>): string[] {
  const { money } = words;
  return [put(money.spare, { bank: about(spare.bank) }), ...(spare.parent === null ? [] : [put(money.parentSpare, { parent: about(spare.parent) })]), put(money.more, { share: share(governanceConfig.costLimit) })];
}

export const barTexts = ({ bars }: Pick<GroupMoney, 'bars'>): string[] => bars.map((bar) => stopOf(bar).says);
export const waitTexts = ({ companies }: Pick<GroupMoney, 'companies'>): string[] =>
  companies.flatMap((one) => (one.waiting > 0 ? [put(words.standing.waits, { company: lineName(one.line), amount: exactly(one.waiting), why: one.waits === null ? '' : stopOf(one.waits).says }).trim()] : []));
/** What the engine keeps of the group's standing as a financial holding company (`organization`). */
export interface LostStanding {
  readonly since: number | null;
  readonly restrictedSince: number | null;
  readonly cureDue: number | null;
  readonly eligibility: { readonly deficiencies: readonly { readonly capital: boolean; readonly management: boolean; readonly cra: boolean; readonly restricted: boolean }[]; readonly parentCapital: boolean; readonly parentRestricted: boolean };
}
/** That the group has lost its standing, since when, for what, and which of its companies that stops; nothing while it stands. `needing`: the lines it has that need it. */
export function lostTexts(org: LostStanding, needing: readonly string[], now: MonthRef): string[] {
  const { standing } = words, { eligibility: e } = org;
  if (org.since === null || org.restrictedSince === null) return [];
  const any = (key: 'capital' | 'management' | 'cra' | 'restricted') => e.deficiencies.some((one) => one[key]);
  const reasons = [...(['capital', 'management', 'cra', 'restricted'] as const).filter(any), ...(['parentCapital', 'parentRestricted'] as const).filter((key) => e[key])].map((key) => standing.reasons[key]);
  return [
    put(standing.lost, { month: monthNameAt(now, org.restrictedSince), lines: needing.length > 0 ? needing.map(lineName).join(' and ') : standing.noLines, reasons: reasons.join('; ') }),
    ...(org.cureDue === null ? [] : [put(standing.due, { month: monthNameAt(now, org.cureDue) })]),
  ];
}

const kindName = (kind: string): string => words.owed.kinds[kind as keyof typeof words.owed.kinds];
/** What falls due on the holding company in the year ahead, by what it is. */
function yearText({ year }: Pick<OwnerDebts, 'year'>): string {
  const parts = (['bills', 'interest', 'principal', 'dividends'] as const).flatMap((key) => (year[key] > 0 ? [put(words.owed.year[key], { amount: about(year[key]) })] : []));
  return new Intl.ListFormat('en-US').format(parts);
}
/** What the holding company owes past its date, how it is paid, and what follows if it is not. More cash is asked for only while none is signed: what is signed is told with how far it goes. */
export function owedTexts(owner: OwnerDebts, now: MonthRef): string[] {
  const { owed } = words;
  if (owner.unpaid <= 0 && owner.missed.length === 0 && !owner.overdue) return [[put(owed.clear, { year: yearText(owner), cash: about(owner.cash) }), ...(owner.cash < owner.needs && owner.signed.length === 0 ? [owed.reaches] : [])].join(' ')];
  return [
    ...(owner.unpaid > 0 ? [put(owed.bills, { amount: exactly(owner.unpaid), month: monthNameAt(now, owner.since ?? now.period), monthly: about(owner.monthly) })] : []),
    ...owner.missed.map((one) => put(owed.missed, { amount: exactly(one.owed), kind: kindName(one.kind), month: monthNameAt(now, one.since) })),
    [...(owner.overdue ? [owed.over] : []), owner.restricted && owner.overdue ? owed.bars : owed.soon].join(' '),
    [put(owed.how, { needs: about(owner.needs), year: yearText(owner) }), ...(owner.cash > 0 ? [put(owed.holds, { cash: about(owner.cash) })] : [])].join(' '),
  ];
}
/** Every order signed for its cash that has not come yet, and what they come to with what it holds. Nothing where there is no such order and its own cash does not free it. */
export function signedTexts({ signed, settled: { clears, again, dips }, followed }: Pick<OwnerDebts, 'signed' | 'settled' | 'followed'>, companies: readonly Pick<GroupCompany, 'id' | 'line'>[], now: MonthRef): string[] {
  const say = words.owed.signed, at = (month: number) => monthNameAt(now, month);
  const told = signed.map((one: OwnerSigned) => [
    put(say[one.way], { company: nameOf(one.id, companies), amount: exactly(one.amount), shares: (one.shares ?? 0).toLocaleString('en-US'), price: exactly(one.amount / (one.shares ?? 1)) }),
    one.comes === null ? put(say.never, { count: String(followed) }) : put(say.comes, { month: at(one.comes) }),
  ].join(' '));
  if (clears === null) return told.length > 0 ? [...told, put(say.short, { count: String(followed) })] : [];
  // Free from this month on, it owes nothing yet: what is told is how long that lasts.
  const until = (from: number | null, end: number) => put(from === null || from <= now.period ? say.lasts : say.lapses, { month: at(from ?? now.period), again: at(end) });
  if (again !== null) return [...told, ...(dips ? [until(dips.clears, dips.again)] : []), until(clears, again)];
  // Something is unpaid before the last of what is signed comes: that month is told first, and nobody is assured that it pays its own debts.
  if (dips) return [...told, [until(dips.clears, dips.again), put(say.stays, { month: at(clears) })].join(' ')];
  return [...told, put(told.length === 0 ? say.held : clears <= now.period ? say.covers : say.settles, { month: at(clears), count: String(followed) })];
}
const nameOf = (id: number | null, companies: readonly Pick<GroupCompany, 'id' | 'line'>[]) => lineName(companies.find((one) => one.id === id)?.line ?? '');
export const wayName = ({ way, id }: Pick<OwnerWay, 'way' | 'id'>, companies: readonly Pick<GroupCompany, 'id' | 'line'>[]): string => put(words.owed.ways[way].name, { company: nameOf(id, companies) });
/** What a way to the cash is, and what following it comes to, alone or beside what is signed; or why it is shut. */
export function wayTexts(way: OwnerWay, followed: number, now: MonthRef, beside = false): string[] {
  const { owed } = words, [clears, lapses, unclear] = beside ? [owed.besides, owed.besideLapses, owed.besideUnclear] : [owed.clears, owed.lapses, owed.unclear];
  if (way.patch === null) return [way.dry && way.way !== 'dividend' ? owed.dry : way.way === 'dividend' ? owed.ways.dividend.shut : way.way === 'stock' ? (way.why === null ? owed.ways.stock.shut : stopOf(way.why).says) : stopOf(way.why ?? '').says];
  return [
    ...(way.way === 'stock' && way.shares ? [put(owed.ways.stock.says, { shares: way.shares.toLocaleString('en-US'), price: exactly(way.amount / way.shares), amount: about(way.amount) })] : []),
    way.clears === null ? put(unclear, { count: String(followed) }) : way.again === null ? put(clears, { month: monthNameAt(now, way.clears) }) : put(lapses, { month: monthNameAt(now, way.clears), again: monthNameAt(now, way.again) }),
  ];
}

export const { filings } = words;
interface Filings {
  readonly issuer: number;
  readonly since: number | null;
  readonly bhc: { readonly canFile: boolean; readonly application: number; readonly formation: number; readonly months: number; readonly odds: number };
  readonly fhc: { readonly canFile: boolean; readonly days: number };
}
/** What may be asked of the Federal Reserve now, what it costs and takes, or why nothing may: only what is still to be asked for. */
export function filingTexts({ issuer, since, bhc, fhc }: Filings, at: (month: number) => string): string[] {
  const dollars = (amount: number) => formatMoneyFull(amount, { cents: false });
  if (issuer !== 2) return [bhc.canFile ? filings.open : filings.shut, ...(bhc.canFile ? [put(filings.form, { amount: dollars(bhc.application + bhc.formation), filing: dollars(bhc.application), formation: dollars(bhc.formation), months: String(bhc.months), odds: share(bhc.odds) })] : [])];
  if (since !== null) return [put(filings.since, { month: at(since) })];
  return [fhc.canFile ? put(filings.elect, { days: String(fhc.days) }) : filings.barred];
}
