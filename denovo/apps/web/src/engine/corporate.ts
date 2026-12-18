import type { DecisionPatch, Engine, Forecast, GameState } from '@denovo/sim';
import { impactBetween } from '@denovo/sim';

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
  return {
    ...terms,
    projection: {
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
