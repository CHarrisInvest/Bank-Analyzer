import type { DecisionPatch, Engine, Forecast, GameState } from '@denovo/sim';
import { impactBetween } from '@denovo/sim';

type Minute = GameState['governance']['minutes'][number];
/** What the board was asked about a business. Every such order goes to it under one kind, and its papers say which it was. */
export interface AskedOfBoard {
  readonly order: 'launch' | 'buy' | 'renew' | 'restart' | 'convert' | 'raise' | 'relicense' | 'capitalize' | 'commit' | 'advance' | 'distribute';
  readonly line: string;
  /** Cents, where the order moves money. */
  readonly amount: number | null;
  /** The board agreed, and nothing came of it as the month was played: nobody took it back. */
  readonly blocked: boolean;
}
interface Papers {
  readonly id: number;
  readonly entityOrder?: { readonly action: 'capitalize' | 'commit' | 'advance' | 'distribute'; readonly amount: number };
  readonly relicense?: object;
  readonly terms?: { readonly line: string; readonly route: { readonly mode: string }; readonly merchant?: { readonly upgradeFrom?: number } };
}
const BUSINESS_KINDS: readonly string[] = ['business', 'fhcActivity', 'acquisition'];
/**
 * Read from the minute's own papers, and from where the business they are of stood that month; null for what is about none.
 * A proposal the board refused leaves its number to the next one signed, so a business is that of a minute only where it
 * was signed on the minute's own terms.
 */
export function askedOfBoard({ businesses: { cases, events } }: Pick<GameState, 'businesses'>, { month, proposal, withdrawn }: Pick<Minute, 'month' | 'proposal' | 'withdrawn'>): AskedOfBoard | null {
  if (!BUSINESS_KINDS.includes(proposal.kind)) return null;
  const { id, entityOrder, relicense, terms } = JSON.parse(proposal.terms) as Papers, numbered = cases.find((b) => b.id === id), line = terms?.line ?? numbered?.terms.line;
  if (line === undefined) return null;
  if (entityOrder) return { order: entityOrder.action, line, amount: entityOrder.amount, blocked: withdrawn };
  const told = (order: AskedOfBoard['order'], of = line, blocked = withdrawn): AskedOfBoard => ({ order, line: of, amount: null, blocked });
  if (relicense) return told('relicense');
  const mine = numbered && JSON.stringify(numbered.terms) === JSON.stringify(terms) ? numbered : undefined;
  if (mine && month > mine.signed) return mine.effective !== null && mine.effective < month ? told('restart') : told('renew', line, false);
  const own = month === mine?.signed ? mine : undefined, before = withdrawn && events.some((e) => e.id === id && e.month === month && e.message.endsWith(' filing blocked'));
  if (terms?.merchant?.upgradeFrom !== undefined) return told('raise', line, before);
  const handed = own ? cases.find((b) => b.id === own.converts) : terms?.route.mode === 'partner' ? cases.find((b) => b.terms.line === line && b.effective !== null && b.effective < month && b.terms.route.mode !== 'partner' && !events.some((e) => e.id === b.id && e.month < month && /runoff/i.test(e.message))) : undefined;
  if (handed) return told('convert', handed.terms.line, before);
  return told(terms?.route.mode === 'buy' ? 'buy' : 'launch', line, before);
}

/**
 * Whether an approval for a business still stands and is waited for: its time is not up, and what it was given for is yet to be
 * carried out on it. Read from the business as the engine has it: a proposal on its way that rests on this very minute, an approval
 * or a restart signed to be played, or an order for the group's money of this month. Of what is about no business nothing is known here.
 */
export function holdsFor({ businesses: { cases }, entityBooks, meta: { monthIndex: now } }: Pick<GameState, 'businesses' | 'entityBooks' | 'meta'>, { month, expires, proposal, accepted, withdrawn, effective }: Pick<Minute, 'month' | 'expires' | 'proposal' | 'accepted' | 'withdrawn' | 'effective'>): boolean {
  if (!accepted || withdrawn || effective !== null || expires <= now || !BUSINESS_KINDS.includes(proposal.kind)) return false;
  const { id, entityOrder, relicense, terms } = JSON.parse(proposal.terms) as Papers, b = cases.find((one) => one.id === id);
  if (!b) return false;
  if (entityOrder) return month === now && !!entityBooks?.pending.some((order) => order.id === id && order.action === entityOrder.action && order.amount === entityOrder.amount);
  if (relicense) return b.status === 'suspended' && b.pending !== 'runoff' && b.relicensing?.at(-1)?.filed === month && b.relicensing.at(-1)?.granted === null;
  if (b.consent !== month || JSON.stringify(b.terms) !== JSON.stringify(terms)) return false;
  return b.pending ? b.pending === 'renew' || b.pending === 'restart' : ['queued', 'review', 'building'].includes(b.status);
}

/** The board's package for its own screen: each minute with the business it is about, by the reading Home gives of it, and whether it still holds for it. */
export function boardOf(engine: Pick<Engine, 'governance'>, state: GameState) {
  const board = engine.governance(state);
  return { ...board, minutes: board.minutes.map((minute) => ({ ...minute, about: askedOfBoard(state, minute), holds: holdsFor(state, minute) })) };
}

// Transfer just the relevant close and event trail, never the forecast game.
export function review(engine: Engine, state: GameState, patch: DecisionPatch, note?: Uint8Array) {
  const draft = note ? engine.loadForecast(note) : structuredClone(state);
  const result = note ? { ok: true, issues: [] } : engine.submitDecisions(draft, patch);
  const minutes = draft.governance.minutes.slice(state.governance.minutes.length);
  const common = patch.common && patch.common.action !== 'cancel' ? draft.common.orders.at(-1) : null;
  const issue = patch.instrument?.action === 'issue' ? engine.quote(state, patch.instrument) : null;
  const dividend = patch.dividend;
  const amount = dividend?.action === 'special' ? dividend.amount : dividend?.action === 'policy' ? dividend.limit : 0;
  const limits =
    dividend && Number.isSafeInteger(amount) && amount >= 0
      ? engine.distributions(state, amount).limits.find((l) => l.entity === dividend.entity)
      : null;
  const terms = {
    result,
    minutes,
    restriction:
      !result.ok && patch.common
        ? engine.accessReason(state, patch.common)
        : patch.instrument?.action === 'issue' && !issue
          ? 'No usable quote. Check the term, denomination, issuer rating spread and facility eligibility.'
          : issue && !issue.available
            ? 'Subscription, net proceeds or available headroom fall short. Check the requested amount and minimum.'
            : null,
    subscription: result.ok ? common?.quote : null,
    issue: issue ? { ...issue, marketYield: issue.coupon - issue.margin } : null,
    limits,
  };
  if (!result.ok) return { ...terms, projection: null };
  const request = { months: 12 };
  const offering = patch.common ? engine.previewCommon(state, patch.common, request) : null;
  const paired = offering ?? (patch.disclosure ? engine.previewDisclosure(state, patch.disclosure, request) : null);
  const base = paired?.baseline ?? engine.forecast(state, request);
  const changed = paired?.forecast ?? engine.forecast(draft, request);
  function close(path: Forecast) {
    const owner = path.common?.at(-1);
    const group = path.organization.at(-1);
    return {
      months: path.simulatedMonths,
      failure: path.failure,
      bankCash: owner?.bankCash,
      bankCet1: owner?.bankCet1,
      leverage: owner?.leverage,
      eps: owner?.eps,
      tbvps: owner?.tbvps,
      shares: owner?.shares,
      downstream: owner?.downstream,
      doubleLeverage: owner?.doubleLeverage,
      structure: group?.structure,
      status: group?.status,
      liquidity: group?.liquidity,
      books: group?.books,
      board: path.governance.at(-1),
      rating: path.ratings.at(-1),
      payments: path.distributions.flat(),
      service: path.instruments?.flatMap((m) => m.orders.map((x) => ({ ...x, month: m.month }))),
      financing: path.instruments?.at(-1),
      market: path.trading?.at(-1),
    };
  }
  /** One month of a path, by what a decision on capital turns on. */
  const point = (path: Forecast, at: number) => {
    const x = path.common?.find((one) => one?.month === at);
    return x ? { cash: x.bankCash, capital: x.bankCet1, leverage: x.leverage, spare: x.downstream } : null;
  };
  const last = Math.max(...[base, changed].flatMap((path) => (path.common ?? []).flatMap((x) => (x ? [x.month] : []))));
  return {
    ...terms,
    projection: {
      /** Each month of both paths side by side; a path that ends earlier has nothing after that. */
      path: (last >= state.meta.monthIndex ? Array.from({ length: last - state.meta.monthIndex + 1 }, (_, i) => state.meta.monthIndex + i) : []).map((month) => ({ month, applied: point(base, month), proposed: point(changed, month) })),
      impact: impactBetween(base, changed),
      applied: close(base),
      proposed: close(changed),
      comparison: offering?.comparison,
      transactions: changed.common?.flatMap((v) => (v?.transaction ? [{ month: v.month, ...v.transaction }] : [])),
      disclosure: patch.disclosure
        ? changed.trading?.map((x) => ({
            month: x?.month,
            consensus: x?.consensus,
            credibility: x?.credibility,
            guidanceEffect: x?.guidanceEffect,
          }))
        : null,
    },
  };
}

export function briefing(s: GameState) {
  const m = s.meta.monthIndex;
  const events = s.distributions.events
    .filter((e) => e.month >= m - 1)
    .map((e) => {
      const order = s.distributions.orders.find((o) => o.id === e.id);
      const command = order?.mandate.command;
      return {
        ...e,
        entity: order?.entity,
        amount: order?.amount,
        mode: command?.action === 'policy' ? command.mode : 'manual',
      };
    });
  return structuredClone({
    issuer: s.organization.issuer,
    listing: s.organization.listing,
    sentiment: s.governance.sentiment,
    mandates: s.distributions.mandates.map((x) => x.command),
    events,
    decisions: s.governance.minutes
      .filter((x) => x.month >= m - 1)
      .map((x) => ({
        month: x.month,
        kind: x.proposal.kind,
        decision: x.decision,
        reason: x.reason,
        accepted: x.accepted,
        withdrawn: x.withdrawn,
        about: askedOfBoard(s, x),
      })),
    commonOutcomes: s.common.orders
      .filter((o) => o.closed !== null && o.closed >= m - 1)
      .map((o) => ({
        action: o.terms.action,
        month: o.closed,
        status: o.status,
        reason: o.reason,
        net: o.final?.net,
        id: o.id,
      })),
    financeOutcomes: s.bank.finance.orders
      .filter((o) => o.due >= m - 1 && o.status !== 'pending')
      .map((o) => ({
        entity: o.command.entity,
        id: o.id,
        action: o.command.action,
        month: o.due,
        status: o.status,
        reason: o.reason,
      })),
    pending: s.common.orders.filter((o) => o.status === 'pending').map((o) => o.terms),
    financing: s.bank.finance.orders.filter((o) => o.status === 'pending').map((o) => o.command),
    support: s.organization.parent?.review?.request,
    ratings: [
      ...s.ratings.bank.events.map((event) => ({ ...event, issuer: 'Bank' })),
      ...s.ratings.parent.events.map((event) => ({ ...event, issuer: 'Parent' })),
    ].filter((e) => e.month >= m - 1),
  });
}
