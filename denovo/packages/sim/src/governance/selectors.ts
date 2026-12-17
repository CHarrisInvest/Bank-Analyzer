import { totalAssets } from '../bank/measures';
import type { Catalog } from '../bank/catalog';
import { parentCosts } from '../corporate/operations';
import type { GameState } from '../game/state';
import { appetite } from './model';
import { directorCount } from '../game/operations';
import { priceLevel } from '../game/compliance';

/** Overlapping private boards, with separate legal duties. Outside directors
 * chair every committee. An issuer may add requirements without changing the IDI. */
export function boards(catalog: Catalog, state: GameState, listed = !!state.access.at(-1)?.charges.committees) {
  const g = state.governance,
    r = catalog.config.governance;
  const assets = totalAssets(catalog, state.bank.ledger.balances) / 100;
  const n = state.decisions
    ? g.seats
    : directorCount(catalog.config.operations, assets / priceLevel(catalog, state.meta.monthIndex));
  return state.organization.entities.map((e) => {
    const parent = e.kind === 'holdingCompany';
    const publicIssuer = listed && e.id === state.organization.issuer;
    const enhanced =
      publicIssuer ||
      state.enforcement.action > 0 ||
      !!state.organization.parent?.review?.order ||
      !!state.organization.parent?.review?.restricted;
    const outside = Array.from({ length: n - 1 }, (_, i) => i + 2);
    const committee = (index: number) => Array.from({ length: 3 }, (_, k) => outside[(index + k) % outside.length]);
    const committees = {
      audit: committee(0),
      risk: enhanced || assets >= r.riskCommittee ? committee(1) : null,
      compensation: enhanced || assets >= r.compCommittee ? committee(2) : null,
      nominating: publicIssuer ? committee(3) : null,
    };
    const duties = parent
      ? ['consolidated capital', 'parent liquidity', 'source of strength', 'owner votes']
      : ['deposits and credit', 'balance sheet risk', 'bank capital', 'examinations'];
    const directors = [
      { seat: 1, role: 'CEO' },
      ...outside.map((seat) => ({ seat, role: seat === 2 ? 'independent chair' : 'outside' })),
    ];
    const fees = parent
      ? parentCosts(catalog, Math.max(e.since, state.meta.monthIndex - 1), false).find((c) => c.kind === 'administration')?.amount
      : g.fees;
    return {
      entity: e.id,
      kind: e.kind,
      directors: publicIssuer ? directors.map((d,i)=>({...d,incumbent:state.trading.meetings.at(-1)?.terms[i]??1})) : directors,
      committees,
      duties,
      fees,
      fullBoard: Object.entries(committees)
        .filter(([, v]) => !v)
        .map(([k]) => k),
    };
  });
}
export function boardPackage(catalog: Catalog, state: GameState) {
  const g = state.governance;
  return structuredClone({
    ...g,
    boards: boards(catalog, state),
    limits: appetite(state.settings, g.creditLimit),
    exam: state.supervision.ratings,
    findings: state.supervision.findings,
    capital: state.bank.capital,
    group: state.organization.parent?.review ?? null,
    applications: state.applications.pending,
    prompts: g.quarters.at(-1)?.breaches.map((b) => 'How will management restore ' + b + ' compliance?') ?? [],
  });
}
export function projectedBoard(state: GameState) {
  const g = state.governance;
  return {
    sentiment: g.sentiment,
    near: g.near,
    review: g.quarters.at(-1)?.review ?? false,
    paid: g.evaluations.at(-1)?.settled === state.meta.monthIndex - 1 ? (g.evaluations.at(-1)?.paid ?? 0) : 0,
  };
}
