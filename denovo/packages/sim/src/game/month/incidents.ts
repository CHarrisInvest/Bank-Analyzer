/**
 * Operational losses and incidents through the month (13_costs_staffing_operations.md §9;
 * appendix B §13): with the month's costs, once the staff are paid, the base losses (expected in a
 * forecast and in a game that follows a given economy, drawn around it in the game) and, in the game
 * alone, the incidents drawn at their odds,
 * posted before the month's tax and capital are reckoned; at its end, in the game, the month's
 * losses and how far each function stood short of its work are kept for examiners.
 */
import { credit, debit, post } from '../../accounting/ledger';
import { cents } from '../../core/money';
import { officeDamage } from '../../shocks/offices';
import { recordIncidentsMonth, stepIncidents, type IncidentDraws } from '../incidents';
import { shockSatisfactionBy } from '../satisfaction';
import { decisionsOf, type EngineParts, type MonthSteps, type MonthWork } from './parts';

/** Entities of the events stream: the base losses' draw, then one generator for each kind of incident and one for each business line's producers (the emergency facility and the systemic risk exception take 0 and 1). */
export const BASE_LOSSES = 2;
export const INCIDENT_DRAWS = 16;
export const KEY_PERSON_DRAWS = 32;

export function incidentSteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const { catalog } = parts;
  return {
    opex: [
      (state, ctx) => {
        // Drawn in the game alone: a forecast takes what is expected, and so does a game made to follow a given economy (a replay, a forced recession), whose bank draws nothing.
        const drawn = ctx.mode === 'stochastic' && !work.driven;
        const draws: IncidentDraws | null = drawn ? { base: ctx.rngFor('events', BASE_LOSSES), kind: (k) => ctx.rngFor('events', INCIDENT_DRAWS + k), line: (f) => ctx.rngFor('events', KEY_PERSON_DRAWS + f) } : null;
        const alerts = stepIncidents(catalog, state, decisionsOf(state), ctx.month, draws);
        for (const alert of alerts) state.alerts.push(alert);
        // What the month's storms did to the bank's own offices: an operational loss like the others, and an outage to the customers of those that shut. No program of the bank's could have kept it away, so examiners count nothing.
        const offices = officeDamage(catalog, state, ctx.month);
        work.stormLoss = offices ? offices.repairs + offices.cleanUp : 0;
        if (!offices) return;
        if (work.stormLoss > 0) post(catalog.chart, state.bank.ledger, { period: ctx.month, phase: 'opex', source: 'operations.storms', lines: [debit(catalog.roles.operationalLosses, cents(work.stormLoss)), credit(catalog.roles.cash, cents(work.stormLoss))] });
        const { retail, commercial } = catalog.config.incidents.kinds.outage.satisfaction;
        if (offices.customers > 0) shockSatisfactionBy(catalog, state.satisfaction, retail * offices.customers, commercial * offices.customers);
        state.alerts.push({ kind: 'officesStruck', severity: 'amber', month: ctx.month, amount: work.stormLoss, ratio: offices.shut, assumed: offices.months });
      },
    ],
    reports: [
      (state, ctx) => {
        // Examiners come in the game alone: a forecast keeps nothing for them.
        if (ctx.mode === 'stochastic') recordIncidentsMonth(state, work.stormLoss);
      },
    ],
  };
}
