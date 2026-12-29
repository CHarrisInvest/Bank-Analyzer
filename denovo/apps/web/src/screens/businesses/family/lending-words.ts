/** What the screens of mortgage banking, mortgage servicing and guaranteed lending say (`ui/families/lending.json`; Stage 35, E4), and the orders their drafts come to. Pure, so that each is tested. */
import {
  ADVANCE_FIGURES, bankConfig, GUARANTEED_FIGURES, GUARANTEED_LOANS, lendingUi, MORTGAGE_FIGURES, MORTGAGE_LOANS, RIGHTS_FIGURES, SERVICED_LOANS, SERVICING_FIGURES, SOLD_FIGURES,
  type DeskPolicy, type MortgageMonth, type SbaDesk, type SbaMonth, type Servicer, type ServicingMonth,
} from '@denovo/config';
import type { GuaranteedView, LendingMonth, LendingTeam, MonthAhead, MonthRef, MortgageView, ServicingView } from '@denovo/sim';
import { readPercent } from '../../../components/NumberField';
import { monthNameAt, readWhole, share } from '../../../figures';
import type { FamilyFigure } from '../FamilyFigures';
import { dollars, reasonText } from '../words';
import { headsText, short } from './clients-words';

const { mortgage, servicing, guaranteed } = lendingUi;
const MOST = 100_000_000_000;
/** Writes what the screen knows into a sentence. */
export const fill = (text: string, values: Readonly<Record<string, string>>): string => text.replace(/\{([a-z]+)\}/g, (all, key: string) => values[key] ?? all);
/** A share of a point or more, as "0.5 points". */
export const pointsText = (value: number): string => { const n = Math.round(Math.abs(value) * 1e4) / 100; return `${n.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${n === 1 ? 'point' : 'points'}`; };
export const loansText = (count: number): string => count.toLocaleString('en-US', { maximumFractionDigits: count < 100 ? 1 : 0 });
const lowered = (text: string) => text.replace(/^./, (first) => first.toLowerCase());
const why = (reason: string): string => lowered(reasonText(reason) ?? reason);
/** Dollars as typed into cents; null where they are not whole dollars in bounds. */
export function readDollars(text: string, least = 0, most = MOST): number | null {
  const typed = text.replace(/[$,\s]/g, ''), cents = /^\d+$/.test(typed) ? Number(typed) * 100 : NaN;
  return cents >= least && cents <= most ? cents : null;
}
export const asDollars = (cents: number): string => (cents / 100).toLocaleString('en-US', { maximumFractionDigits: 0 });

/* ---- figures ---- */

type Reads<K extends string, H> = Readonly<Record<K, (h: H) => number>>;
type Named<K extends string> = Readonly<Record<K, { readonly name: string; readonly how: string }>>;
/**
 * A table of what the desk's months came to, each line with its sign, so that they add up. A stock is read at its two ends, a flow
 * summed. A line that was nothing in either span is left out, but for those of `always`.
 */
function rowsOf<K extends string, H>(keys: readonly K[], names: Named<K>, reads: Reads<K, H>, months: readonly LendingMonth<H>[], { always, sums, counts = [] }: { readonly always: readonly K[]; readonly sums: readonly K[]; readonly counts?: readonly K[] }): FamilyFigure[] {
  const year = months.slice(-12).map((m) => m.record), last = year.at(-1), first = year[0];
  if (!last || !first) return [];
  return keys.flatMap((key) => {
    const read = reads[key], span = key === 'opening' ? read(first) : key === 'ending' ? read(last) : year.reduce((n, h) => n + read(h), 0), one = read(last), write = (value: number) => (counts.includes(key) ? loansText(value) : short(value || 0));
    if (!always.includes(key) && Math.round(one / 100) === 0 && Math.round(span / 100) === 0) return [];
    return [{ id: key, name: names[key].name, how: names[key].how, last: write(one), year: write(span), ...(sums.includes(key) ? { sum: true } : {}) }];
  });
}
/** Turned away for another reason: all who would have come through its door, whatever it bought beside (`capacityLost` takes that off). Its own borrowers found no room: its door was open to them, and its people or its limit ran short. */
const forWant = ({ channel, reason }: Pick<MortgageMonth, 'channel' | 'reason'>): boolean => channel !== 'correspondent' && (reason === '' || reason === 'Waiting for processing');
export const mortgageLoans = (months: MortgageView['months']): FamilyFigure[] =>
  rowsOf(MORTGAGE_LOANS, mortgage.loans, {
    applications: (h: MortgageMonth) => h.applications, promised: (h) => h.locked, lost: (h) => (forWant(h) ? h.capacityLost : 0), away: (h) => (forWant(h) ? 0 : h.refiDemand + h.purchaseDemand), due: (h) => h.due, fell: (h) => -h.fallout, made: (h) => h.closed + h.bought, kept: (h) => h.hfi, forSale: (h) => h.hfs, sold: (h) => h.delivered,
  }, months, { always: ['promised', 'due', 'made', 'forSale', 'sold'], sums: ['made'] });
export const mortgageFigures = (months: MortgageView['months']): FamilyFigure[] =>
  rowsOf(MORTGAGE_FIGURES, mortgage.figures, {
    gain: (h: MortgageMonth) => h.gain, marked: (h) => -h.marked, hedge: (h) => h.tba, interest: (h) => h.interest, loss: (h) => -h.loss, partner: (h) => -h.partner, commission: (h) => -h.commission, files: (h) => -h.variable, office: (h) => h.variable - h.expense,
    result: (h) => h.gain - h.marked + h.tba + h.interest - h.loss - h.partner - h.commission - h.expense,
  }, months, { always: ['gain', 'result'], sums: ['result'] });
export const servicedLoans = (months: ServicingView['months']): FamilyFigure[] =>
  rowsOf(SERVICED_LOANS, servicing.loans, {
    opening: (h: ServicingMonth) => h.beginning, added: (h) => h.added, external: (h) => h.external, scheduled: (h) => -h.scheduled, prepaid: (h) => -h.prepaid, defaults: (h) => -h.defaults, handed: (h) => -h.transferred, ending: (h) => h.stock,
  }, months, { always: ['opening', 'ending'], sums: ['ending'] });
export const rightsRows = (months: ServicingView['months']): FamilyFigure[] =>
  rowsOf(RIGHTS_FIGURES, servicing.rights, {
    opening: (h: ServicingMonth) => h.right - h.initial + h.amortization + h.impairment - h.mark, initial: (h) => h.initial, amortization: (h) => -h.amortization, impairment: (h) => -h.impairment, mark: (h) => h.mark, ending: (h) => h.right,
  }, months, { always: ['opening', 'ending'], sums: ['ending'] });
export const advanceRows = (months: ServicingView['months']): FamilyFigure[] =>
  rowsOf(ADVANCE_FIGURES, servicing.advances, {
    opening: (h: ServicingMonth) => h.advances - h.advanced + h.recovered + h.writtenOff, advanced: (h) => h.advanced, recovered: (h) => -h.recovered, lost: (h) => -h.writtenOff, ending: (h) => h.advances,
  }, months, { always: ['opening', 'ending'], sums: ['ending'] });
const extra = (h: ServicingMonth) => h.penalty + h.exitCost;
export const servicingFigures = (months: ServicingView['months']): FamilyFigure[] =>
  rowsOf(SERVICING_FIGURES, servicing.figures, {
    fees: (h: ServicingMonth) => h.fees, contract: (h) => h.contractFees, float: (h) => h.float, small: (h) => h.ancillary, rights: (h) => h.mark - h.amortization - h.impairment, losses: (h) => -h.loss - h.writtenOff, care: (h) => -h.variable, partner: (h) => -h.partner, extra: (h) => -extra(h),
    office: (h) => h.variable + h.partner + extra(h) - h.cost, result: (h) => h.fees + h.contractFees + h.float + h.ancillary + h.mark - h.amortization - h.impairment - h.loss - h.writtenOff - h.cost,
  }, months, { always: ['result'], sums: ['result'] });
export const guaranteedLoans = (months: GuaranteedView['months']): FamilyFigure[] =>
  rowsOf(GUARANTEED_LOANS, guaranteed.loans, {
    made: (h: SbaMonth) => h.files + h.estimatedFiles, gross: (h) => h.gross, covered: (h) => h.covered, sold: (h) => h.sold, kept: (h) => h.retained, others: (h) => h.first + h.usda,
  }, months, { always: ['made', 'gross', 'covered', 'sold', 'kept'], sums: [], counts: ['made'] });
export const soldRows = (months: GuaranteedView['months']): FamilyFigure[] =>
  rowsOf(SOLD_FIGURES, guaranteed.stock, {
    opening: (h: SbaMonth) => h.opening, sold: (h) => h.sold, repaid: (h) => -h.scheduled - h.prepaid, defaulted: (h) => -h.defaulted, handed: (h) => -h.transferred, ending: (h) => h.stock,
  }, months, { always: ['opening', 'ending'], sums: ['ending'] });
export const guaranteedFigures = (months: GuaranteedView['months']): FamilyFigure[] =>
  rowsOf(GUARANTEED_FIGURES, guaranteed.figures, {
    gain: (h: SbaMonth) => h.gain, fees: (h) => h.servicing, written: (h) => -h.amortization, yearly: (h) => -h.annualFee, partner: (h) => -h.partner, closing: (h) => -h.exitCost, work: (h) => h.partner + h.exitCost - h.cost, result: (h) => h.gain + h.servicing - h.amortization - h.annualFee - h.cost,
  }, months, { always: ['gain', 'fees', 'result'], sums: ['result'] });

/* ---- what is said beside them ---- */

export function rateText({ fall }: Pick<MortgageView, 'fall'>): string {
  const moved = Math.abs(fall) >= 0.0005;
  return moved ? fill(mortgage.rates[fall > 0 ? 'fallen' : 'risen'], { points: pointsText(fall) }) : mortgage.rates.flat;
}
export const salesText = ({ sold, forward, leaves }: Pick<MortgageView, 'sold' | 'forward' | 'leaves'>): string => (sold > 0 ? fill(mortgage[leaves ? 'weakest' : 'sales'], { sold: share(sold), forward: share(forward) }) : mortgage.unsold);
export const issuerText = ({ needs, has }: NonNullable<MortgageView['issuer']>): string => fill(mortgage.issuer[has < needs ? 'poor' : 'good'], { needs: short(needs) });
export const answersText = ({ until }: NonNullable<MortgageView['answers']>, now: MonthRef): string => fill(mortgage.answers, { month: monthNameAt(now, until) });
/** What a door costs, and what a way of selling brings beside an investor. */
export function channelHint({ channels }: Pick<MortgageView, 'channels'>, channel: DeskPolicy['channel']): string {
  const each = channels.find((one) => one.channel === channel)?.each ?? 0;
  return `${mortgage.channels[channel].how} ${dollars(each)} for each loan.`;
}
export function routeHint({ routes }: Pick<MortgageView, 'routes'>, route: DeskPolicy['execution']): string {
  const over = routes.find((one) => one.route === route)?.over ?? 0;
  return `${mortgage.routes[route].how}${over > 0 ? ` It brings ${share(over, 2)} of the loan more than an investor, after the guarantee.` : ''}`;
}
/** People at work, those on their way, and who brings them; as it winds down, those who are still there. */
export function peopleText({ seats, wanted, joins, partner, winding }: Pick<MortgageView, 'seats' | 'wanted' | 'joins' | 'partner' | 'winding'>, now: MonthRef): string {
  if (partner) return 'The outside company brings them.';
  if (winding) return lendingUi.leaving[seats > 0 ? 'there' : 'gone'];
  const asked = `${String(wanted)} ${wanted === 1 ? 'is' : 'are'} asked for.`;
  return joins !== null ? `${asked} Those missing start in ${monthNameAt(now, Math.max(joins, now.period))}.` : seats < wanted ? asked : 'As many as are asked for.';
}

/** Of a business that services nothing now: before its first loans, and after its last. */
export const noServicedText = ({ office, winding, months }: Pick<ServicingView, 'office' | 'winding' | 'months'>): string => (winding || months.some((m) => m.record.stock > 0 || m.record.beginning > 0) ? servicing.gone : servicing[office ? 'noneOffice' : 'none']);
export const advancesText = ({ due }: Pick<ServicingView, 'due'>, now: MonthRef): string => (due[0] ? fill(servicing.advance, { amount: short(due[0].amount), month: monthNameAt(now, due[0].month) }) : servicing.noAdvance);
export const moveText = (move: number): string => (move === 0 ? servicing.rates.now : fill(servicing.rates[move < 0 ? 'down' : 'up'], { points: pointsText(move) }));

export const trustedText = ({ trusted, sells, track }: Pick<GuaranteedView, 'trusted' | 'sells' | 'track'>): string =>
  trusted ? guaranteed.trusted[sells ? 'sells' : 'holds'] : fill(guaranteed.trusted.not, { needs: String(track.needs), window: `${String(track.window)} months`, months: `${String(track.months)} months` });

/* ---- drafts and orders ---- */

export interface Drafted<P> {
  readonly policy: P;
  readonly problems: Readonly<Record<string, string>>;
  readonly changed: boolean;
}
type Draft<K extends string> = Readonly<Partial<Record<K, string>>>;
const PERCENT = 'Enter a share from 0% to 100%.', DOLLARS = `Enter whole dollars, ${short(MOST)} at most.`, PEOPLE = 'Enter a whole number from 0 to 1,000.';
/** Reads each figure typed into the terms as they stand: one that cannot be read leaves them as they are, and says so. */
function drafted<P extends object>(policy: P, reads: Readonly<Record<string, readonly [value: unknown, problem: string] | null>>): Drafted<P> {
  const next = { ...policy } as Record<string, unknown>, problems: Record<string, string> = {};
  for (const [key, read] of Object.entries(reads)) if (read) { if (read[0] === null) problems[key] = read[1]; else next[key] = read[0]; }
  return { policy: next as P, problems, changed: JSON.stringify(next) !== JSON.stringify(policy) };
}
const typed = <T>(text: string | undefined, read: (text: string) => T | null, problem: string): readonly [T | null, string] | null => (text === undefined ? null : [read(text), problem]);
const part = (text: string) => readPercent(text, { min: 0, max: 100 });

export type MortgageDraft = Draft<'hedge' | 'limit' | 'processors'> & { readonly channel?: DeskPolicy['channel']; readonly execution?: DeskPolicy['execution'] };
export const draftMortgage = (view: Pick<MortgageView, 'policy'>, draft: MortgageDraft): Drafted<DeskPolicy> =>
  drafted(view.policy, {
    channel: draft.channel ? [draft.channel, ''] : null, execution: draft.execution ? [draft.execution, ''] : null, hedge: typed(draft.hedge, part, PERCENT), limit: typed(draft.limit, (text) => readDollars(text), DOLLARS),
    processors: typed(draft.processors, (text) => { const n = readWhole(text); return n !== null && n <= 1000 ? n : null; }, PEOPLE),
  });
/** A purchase, with the door it needs open where it is not. */
export function purchaseOf(view: Pick<MortgageView, 'id' | 'policy'>, text: string) {
  const { id, policy } = view, purchase = readDollars(text, 100, policy.limit), sets = policy.channel !== 'correspondent';
  if (text.trim() === '') return { order: null, problem: null, purchase: null, sets };
  if (purchase === null) return { order: null, problem: `Enter whole dollars, up to the ${short(policy.limit)} it may take on in a month.`, purchase: null, sets };
  return { order: { mortgage: { id, purchase, ...(sets ? { policy: { ...policy, channel: 'correspondent' as const } } : {}) } }, problem: null, purchase, sets };
}
export const purchaseText = (purchase: number, { ticket, channels }: Pick<MortgageView, 'ticket' | 'channels'>): string =>
  fill(mortgage.purchase.cost, { premium: share(bankConfig.mortgage.purchasePremium, 2), fee: dollars(channels.find((one) => one.channel === 'correspondent')?.each ?? 0), loans: headsText(Math.max(1, Math.round(purchase / ticket)), 'loan') });

export type ServicingDraft = Draft<'limit' | 'utilization'> & { readonly retain?: boolean };
export const draftServicing = (view: Pick<ServicingView, 'policy'>, draft: ServicingDraft): Drafted<Servicer['policy']> =>
  drafted(view.policy, { retain: draft.retain === undefined ? null : [draft.retain, ''], limit: typed(draft.limit, (text) => readDollars(text), DOLLARS), utilization: typed(draft.utilization, part, PERCENT) });
/** A contract with an outside owner, with the limit raised where the terms leave less. */
export function contractOf(view: Pick<ServicingView, 'id' | 'policy' | 'carries' | 'ticket'>, text: string) {
  const { id, policy, carries, ticket } = view, most = Math.max(carries, 1) * ticket, contract = readDollars(text, ticket, most);
  if (text.trim() === '') return { order: null, problem: null, contract: null, opens: null };
  if (contract === null) return { order: null, problem: `Enter whole dollars from ${short(ticket)}, one loan, to ${short(most)}, all its people can carry.`, contract: null, opens: null };
  const raise = contract > policy.limit;
  return { order: { servicing: { id, contract, ...(raise ? { policy: { ...policy, limit: contract } } : {}) } }, problem: null, contract, opens: raise ? fill(servicing.contract.opens, { limit: short(policy.limit), new: short(contract) }) : null };
}
export const contractText = (contract: number, ticket: number): string => fill(servicing.contract.earns, { loans: headsText(contract / ticket, 'loan'), fee: dollars(Math.round((contract / ticket) * bankConfig.servicing.subfee)) });

export type GuaranteedDraft = Draft<'share' | 'fee' | 'utilization'>;
export const draftGuaranteed = (view: Pick<GuaranteedView, 'policy' | 'leastFee' | 'mostFee'>, draft: GuaranteedDraft): Drafted<SbaDesk['policy']> =>
  drafted(view.policy, { share: typed(draft.share, part, PERCENT), fee: typed(draft.fee, (text) => readFee(text, view), `Enter a fee from ${share(view.leastFee, 2)} to ${share(view.mostFee, 2)} a year.`), utilization: typed(draft.utilization, part, PERCENT) });
function readFee(text: string, { leastFee, mostFee }: Pick<GuaranteedView, 'leastFee' | 'mostFee'>): number | null {
  const n = /^\d*\.?\d+%?$/.test(text.trim()) ? Math.round(parseFloat(text) * 1e4) / 1e6 : NaN;
  return n >= leastFee && n <= mostFee ? n : null;
}

/* ---- what the coming month would make of it ---- */

export interface Told {
  readonly says: string;
  readonly bad: boolean;
}
const UNORDERED = 'Dated purchase and sale authority required';
/** What it could take on, or why nothing. `purchase`: what is to be bought. */
export function mortgageAhead(ahead: MonthAhead | null, view: Pick<MortgageView, 'sold' | 'seats' | 'partner'>, wanted: number, purchase: number | null, now: MonthRef): Told | null {
  const h = ahead?.month?.mortgage;
  if (!h || h.month !== now.period) return null;
  const month = monthNameAt(now, now.period), { ahead: words } = mortgage, starts = !view.partner && wanted > view.seats ? ` ${fill(words.hires, { month: monthNameAt(now, now.period + bankConfig.staffing.hiring.producerMonths) })}` : '';
  if (h.reason === UNORDERED) return { says: view.sold < 1 ? fill(mortgage.partSold, { sold: view.sold > 0 ? share(view.sold) : 'None' }) : fill(words.unordered, { month }), bad: true };
  if (h.reason) return { says: `${fill(words.none, { month, why: why(h.reason) })}${starts}`, bad: true };
  if (purchase !== null) return { says: fill(words[h.bought < purchase * 0.999 ? 'less' : 'buys'], { month, amount: short(h.bought) }), bad: h.bought < purchase * 0.999 };
  return { says: `${fill(words.room, { month, amount: short(h.capacity) })}${starts}`, bad: h.capacity === 0 };
}
export function servicingAhead(ahead: MonthAhead | null, contract: number | null, now: MonthRef): Told | null {
  const h = ahead?.month?.servicing, month = monthNameAt(now, now.period);
  if (!h || h.month !== now.period) return null;
  if (contract !== null) {
    if (h.reason && h.admitted === 0) return { says: fill(servicing.contract.none, { month, why: why(h.reason) }), bad: true };
    return { says: fill(servicing.contract[h.admitted < contract ? 'less' : 'admits'], { month, amount: short(h.admitted) }), bad: h.admitted < contract };
  }
  if (h.reason && h.added === 0) return { says: fill(servicing.keeps.none, { month, why: why(h.reason) }), bad: true };
  return h.added > 0 ? { says: fill(servicing.keeps.kept, { month, amount: short(h.added) }), bad: false } : { says: fill(servicing.keeps.ready, { month, amount: short(h.room) }), bad: h.room === 0 };
}
export function guaranteedAhead(ahead: MonthAhead | null, now: MonthRef): Told | null {
  const h = ahead?.month?.sba, month = monthNameAt(now, now.period), { ahead: words } = guaranteed;
  if (!h || h.month !== now.period) return null;
  if (h.reason) return { says: fill(words.none, { month, why: why(h.reason) }), bad: true };
  if (!h.lender) return { says: fill(words.approval, { month }), bad: true };
  return { says: fill(words[h.secondary ? 'room' : 'holds'], { month, loans: headsText(h.capacity, 'loan'), share: share(h.share) }), bad: h.capacity === 0 };
}
/** What handing the loans on would come to. */
export function servicingHandover(view: Pick<ServicingView, 'transferCost' | 'groups'>, ahead: MonthAhead | null, now: MonthRef): Told[] {
  const { transferCost: cost, groups } = view, right = groups.reduce((n, one) => n + one.right, 0), loans = Math.max(1, groups.reduce((n, one) => n + one.loans, 0)), h = ahead?.month?.servicing;
  return [
    { says: fill(servicing.transfer[right > 0 ? 'cost' : 'free'], { cost: dollars(cost), each: dollars(Math.round(cost / loans)), right: short(right) }), bad: false },
    ...(h && h.month === now.period && h.transfer ? [{ says: fill(servicing.transfer.goes, { month: monthNameAt(now, now.period), amount: short(h.transferred) }), bad: false }] : []),
  ];
}
/** Whether a borrower falls behind before the month is over is chance: it is said, and no month played on a copy stands for it. */
/** What the projection beside the order leaves out: it takes the handover for refused, and so shows no cost of it. */
export function handoverUntold({ transferCost, months }: Pick<GuaranteedView, 'transferCost' | 'months'>): string {
  return fill(guaranteed.transfer.untold, { cost: dollars(transferCost), right: short(months.at(-1)?.record.right ?? 0) });
}
export function guaranteedHandover(view: Pick<GuaranteedView, 'transferCost' | 'months'>, now: MonthRef): Told[] {
  const last = view.months.at(-1)?.record, { transfer: words } = guaranteed;
  return [{ says: fill(words.cost, { cost: dollars(view.transferCost), amount: short(last?.stock ?? 0), right: short(last?.right ?? 0) }), bad: false }, { says: fill(words.chance, { month: monthNameAt(now, now.period) }), bad: false }];
}

/* ---- a launch ---- */

/** What the people of a launch cost and can do, a sentence each. */
export function lendingTeamTexts(team: LendingTeam, { partner, line }: { readonly partner: boolean; readonly line: string }): string[] {
  const words = lendingUi[team.kind].launch, who = team.kind === 'mortgage' ? headsText(team.people, 'processor') : headsText(team.people, 'person', 'people');
  const put = (text: string) => fill(text, { people: who, payroll: short(team.payroll), running: short(team.running), loans: loansText(team.loans), amount: short(team.amount), each: dollars(team.each) });
  const own = lendingUi.servicing.launch, more = team.kind === 'mortgage' ? [mortgage.launch.each, mortgage.launch.terms] : team.kind === 'servicing' ? [...(partner ? [] : [own.each]), line === 'servicingOffice' ? own.office : own.own] : [guaranteed.launch.each, guaranteed.launch.record];
  return [...(partner ? [words.outside] : [words.people, words.running]), words.capacity, ...more].map(put);
}
