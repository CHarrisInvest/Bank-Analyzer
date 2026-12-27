/**
 * What Home, the digest and Delegation say of the businesses, of the board and of the company's stock and debt (`ui/home.json`; Stage
 * 35, G2): what waits for the player and what is dated, which news needs an answer, the board's minutes in words, and each
 * business's own mode. The engine's sentences stay as they were written and are said again here. Pure, so that each is tested.
 */
import { bankConfig, homeUi, type ControlMode, type DecisionArea } from '@denovo/config';
import type { Alert, DecisionPatch, DeskTerms, MonthRef, TermsPlan } from '@denovo/sim';
import { formatMoneyFull } from '@denovo/ui/format';
import { plain, tell } from './business-words';
import { monthNameAt } from './figures';
import type { EngineApi } from './engine/api';
import { alertText, AREA_NAMES } from './labels';
import { closingOwes, dollars, lineName, pageLink, waitsOf, type BusinessesView } from './screens/businesses/words';

const words = homeUi;
const fill = (text: string, values: Readonly<Record<string, string>>): string => text.replace(/\{([a-z]+)\}/g, (all, key: string) => values[key] ?? all);
const capital = (text: string): string => text.replace(/^./, (first) => first.toUpperCase());
const lowered = (text: string): string => text.replace(/^./, (first) => first.toLowerCase());
const ended = (text: string): string => (text === '' || /[.!?]$/.test(text) ? text : `${text}.`);

/* ---- what waits, and what is dated ---- */

export interface Waiting {
  readonly id: number;
  readonly name: string;
  readonly link: string;
  readonly what: string;
  /** A company that winds down is one thing from month to month, whatever it owes and whatever its page asks for. */
  readonly closing?: true;
}
export interface Ahead extends Waiting {
  readonly month: number;
}
/** The month an approval is to be renewed in before it is found to have run out: the one its business could open in, where it does not last beyond that (`renewable` of the engine). */
const renewalOf = ({ status, pending, consent, earliest }: BusinessesView['cases'][number], now: number): number | null =>
  status === 'building' && !pending && earliest !== null && earliest >= now && consent + bankConfig.governance.expires <= earliest ? earliest : null;
/** Of every business: what goes on only when the player signs, and the dates ahead, the first one first. */
export function waitingOf(view: BusinessesView): { readonly answers: Waiting[]; readonly dates: Ahead[] } {
  const answers: Waiting[] = [], dates: Ahead[] = [];
  for (const c of view.cases) {
    const about = { id: c.id, name: lineName(c.terms.line), link: pageLink(c.id) };
    // A company its state winds up asks nothing of anybody.
    if (c.standing.seized) continue;
    const renewal = renewalOf(c, view.month);
    if (renewal !== null) dates.push({ ...about, what: words.waits.renewal, month: renewal });
    // No sum is asked for here: only the page plays the closing forward and knows what this month needs.
    const owes = closingOwes(c);
    if (owes !== null) answers.push({ ...about, what: owes > 0 ? fill(words.waits.owes, { amount: dollars(owes) }) : words.waits.clear, closing: true });
    for (const { what, month } of waitsOf(view, c, view.month, null, false)) {
      if (month === null) answers.push({ ...about, what });
      else if (!c.pending || month > view.month) dates.push({ ...about, what, month });
    }
  }
  return { answers, dates: dates.sort((a, b) => a.month - b.month || a.id - b.id) };
}

/** An answer by the business and by what is asked of it, whatever the sum: money owed that grows from month to month is one thing. */
export const answerKey = ({ id, what, closing }: Pick<Waiting, 'id' | 'what' | 'closing'>): string => closing ? `${String(id)} closing` : `${String(id)} ${what.replace(/(?:the )?\$[\d,]+(?: it owes)?/g, '$')}`;

export type AlertKindOfNews = keyof typeof words.alerts;
export interface AlertLine {
  readonly kind: AlertKindOfNews;
  readonly says: string;
  /** The page of the business where the answer is given. */
  readonly link: { readonly to: string; readonly name: string } | null;
}
const ORDER: readonly AlertKindOfNews[] = ['serious', 'answer', 'notice', 'news'];
/** The month's alerts by what they ask of the player, the gravest first. News of a business needs an answer only while something of it waits for one. */
export function alertLines(alerts: readonly Alert[], view: BusinessesView | null): AlertLine[] {
  const waits = new Map((view ? waitingOf(view).answers : []).map((one) => [one.id, one]));
  return alerts
    .map((alert): AlertLine => {
      const id = alert.kind === 'organization' ? /^[A-Za-z_]+ #(\d+) /.exec(alert.policy ?? '')?.[1] : undefined, waiting = id === undefined ? undefined : waits.get(Number(id));
      const kind = alert.severity === 'red' ? 'serious' : waiting ? 'answer' : alert.kind === 'organization' && tell(alert.policy ?? '').about !== null ? 'news' : 'notice';
      return { kind, says: alertText(alert), link: waiting ? { to: waiting.link, name: waiting.name } : null };
    })
    .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}

/* ---- the board, the stock and the debt ---- */

type Briefing = ReturnType<EngineApi['briefing']>;
/** What the board made of a proposal, in a sentence or two. */
export function minuteText({ kind, decision, reason, accepted, withdrawn }: Pick<Briefing['decisions'][number], 'kind' | 'decision' | 'reason' | 'accepted' | 'withdrawn'>): string {
  const { board } = words, what = board.what[kind], known = board.reasons.find((one) => one.code === reason);
  if (withdrawn) return fill(board.withdrawn, { what });
  const says = fill(accepted ? board.agreed : decision === 'counter' ? board.counter : decision === 'refused' ? board.refused : board.lost, { what });
  return [says, known ? known.says : ended(capital(plain(reason)))].filter(Boolean).join(' ');
}
const money = (cents: number | null | undefined): string => formatMoneyFull((cents ?? 0) / 100);
const companyOf = (entity: number | string | null | undefined): string => (entity === 2 || entity === 'Parent' ? 'holding company' : 'bank');
const statusText = (status: string): string => words.company.status[status] ?? (words.company.status.other as string);
/** A key of the engine's as words: "exchangeOffer" is "exchange offer". */
export const keyText = (key: string): string => key.replace(/_|(?=[A-Z])/g, ' ').toLowerCase();
const because = (reason: string | null | undefined): string => (reason ? ` ${ended(capital(plain(reason)))}` : '');

export interface CompanyLine {
  readonly says: string;
  readonly to: string | null;
}
const CAPITAL = '#/play/corporate/capital', DEBT = '#/play/corporate/debt';
/** What became of the company's own dealings since the last month: dividends, the board, ratings, shares and debt, and what still waits. */
export function companyLines(v: Briefing, now: MonthRef): CompanyLine[] {
  const { company } = words, at = (month: number | null | undefined) => (typeof month === 'number' ? monthNameAt(now, month) : 'the opening'), text = (says: string, to: string | null = null): CompanyLine => ({ says, to });
  return [
    ...v.mandates.map((x) => text(x.action === 'policy' ? fill(company.dividend, { entity: capital(companyOf(x.entity)), mode: capital(x.mode), kind: capital(keyText(x.policy.kind)), most: money(x.limit) }) : fill(company.special, { entity: capital(companyOf(x.entity)) }))),
    ...v.events.map((x) => text(`${fill(company.event, { month: at(x.month), amount: money(x.amount), entity: companyOf(x.entity), status: statusText(x.status) })}${because(x.reason)}`)),
    ...v.decisions.map((x) => text(`${at(x.month)}: ${lowered(minuteText(x))}`)),
    ...v.ratings.map((x) => text(fill(company.rating[x.action], { month: at(x.month), entity: companyOf(x.issuer), amount: money(x.cents) }))),
    ...v.commonOutcomes.map((x) => text(`${fill(company.order, { month: at(x.month), what: `the order of shares (${keyText(x.action)})`, status: statusText(x.status) })}${because(x.reason)}${x.net === undefined ? '' : ` ${fill(company.net, { net: money(x.net) })}`}`, CAPITAL)),
    ...v.financeOutcomes.map((x) => text(`${fill(company.order, { month: at(x.month), what: `the ${companyOf(x.entity)}’s order of debt (${keyText(x.action)})`, status: statusText(x.status) })}${because(x.reason)}`, DEBT)),
    ...v.pending.map((x) => text(fill(company.pending, { what: `An order of shares (${keyText(x.action)})`, month: at(x.settle) }), CAPITAL)),
    ...v.financing.map((x) => text(fill(company.financing, { what: `The ${companyOf(x.entity)}’s order of debt (${keyText(x.action)})`, amount: money(x.amount) }), DEBT)),
    ...(v.support ? [text(fill(company.support, { amount: money(v.support.need), month: at(v.support.due) }), '#/play/corporate/structure')] : []),
  ];
}
export const stockText = ({ issuer, listing }: Pick<Briefing, 'issuer' | 'listing'>): string => fill(words.company.stock, { issuer: companyOf(issuer), listing: words.company.listings[listing] });

/* ---- each business's own mode ---- */

export const MODE_LABELS: Readonly<Record<ControlMode, string>> = { manual: 'Manual', policy: 'Policy', delegated: 'Delegated' };
export type BusinessModes = Readonly<Partial<Record<number, ControlMode>>>;
export interface ModeRow {
  readonly id: number;
  readonly name: string;
  readonly link: string;
  /** The mode in force; null where it has none of its own. */
  readonly saved: ControlMode | null;
  /** The mode on screen: drafted here, or that of staffing where staffing is to change hands. */
  readonly mode: ControlMode | null;
  /** Why it cannot be set here now; null where it can. */
  readonly why: string | null;
  /** The area whose mode decides on it, for a line that has none of its own. */
  readonly area: 'loanPricing' | 'mortgageSales' | null;
}
/** Every business that is not over, with who decides on it. */
export function modeRows(view: BusinessesView, terms: readonly DeskTerms[], draft: BusinessModes, modes: Readonly<Record<DecisionArea, ControlMode>>, staffing: ControlMode): ModeRow[] {
  const moves = modes.staffing !== staffing;
  return view.cases.filter((c) => !c.standing.finished).flatMap((c): ModeRow[] => {
    const row = terms.find((one) => one.id === c.id), about = { id: c.id, name: lineName(c.terms.line), link: pageLink(c.id) };
    if (!row) return [];
    if (c.standing.seized) return [{ ...about, saved: row.mode, mode: row.mode, area: null, why: words.delegation.seized }];
    if (row.follows) return [{ ...about, saved: null, mode: null, area: row.follows, why: fill(words.delegation.area, { area: AREA_NAMES[row.follows], mode: MODE_LABELS[modes[row.follows]] }) }];
    if (row.mode === null || row.takes.mode !== null) return [{ ...about, saved: row.mode, mode: row.mode, area: null, why: row.takes.mode }];
    return [{ ...about, saved: row.mode, mode: moves ? staffing : (draft[c.id] ?? row.mode), area: null, why: moves ? words.delegation.following : null }];
  });
}
/** The businesses whose drafted mode is another than the one in force, by that mode. */
export function modesAsked(rows: readonly ModeRow[]): { readonly mode: ControlMode; readonly ids: number[] }[] {
  return (['manual', 'policy', 'delegated'] as const).flatMap((mode) => { const ids = rows.filter((row) => row.why === null && row.mode === mode && row.saved !== mode).map((row) => row.id); return ids.length > 0 ? [{ mode, ids }] : []; });
}
export interface JoinedPlans {
  readonly patch: DecisionPatch | null;
  /** The businesses that would not take it, each with the reason. */
  readonly refused: readonly { readonly id: number; readonly why: string }[];
}
/** The plans of several modes as one order. Two that write the same order cannot both be held by it: the later is told to wait. */
export function joinPlans(plans: readonly TermsPlan[]): JoinedPlans {
  let patch: DecisionPatch = {};
  const refused: { id: number; why: string }[] = [];
  for (const plan of plans) {
    for (const line of plan.lines) for (const { what, why } of line.cannot) if (what === 'mode') refused.push({ id: line.id, why });
    const { service, ...own } = plan.patch ?? {};
    if (service) patch = { ...patch, service: { ...service, lines: [...(patch.service?.lines ?? []), ...service.lines] as unknown as typeof service.lines } };
    for (const [key, order] of Object.entries(own)) {
      if (key in patch) refused.push({ id: (order as { readonly id: number }).id, why: words.delegation.kind });
      else patch = { ...patch, [key]: order };
    }
  }
  return { patch: Object.keys(patch).length > 0 ? patch : null, refused };
}
