import { CAMELS_COMPONENTS, ENFORCEMENT_ACTIONS } from '@denovo/config';
import { RATING_SLOTS } from '../bank/camels';
import { MONTHS_PER_QUARTER as Q, MONTHS_PER_YEAR as Y } from '../core/time';
import type { IndustryModel } from './model';
import { capitalPlan, type IndustryCapital } from './capital';
import { RESULT_AT, RESULT_LINES, RESULT_MONTHS, type IndustryState } from './state';

export interface Placement {
  bank: number;
  filed: number;
  target: number;
  leverage: number;
  requested: number;
  closed: number | null;
  gross: number;
  fee: number;
  dilution: number;
  reason: string;
}
/** Annual strategy review, one quarter to market. The closing book sees
 * only the last completed balance sheet. No shares or quotes are imputed. */
export function placements(
  model: IndustryModel,
  state: IndustryState,
  capital: IndustryCapital,
  m: number,
  tightening: number,
) {
  if (m < Y || m % Q || state.placements?.at(-1)?.filed === m) return;
  const line = model.sheet.columns.indexOf('commonStock');
  if (line < 0) return;
  const r = model.config.behavior.capital.placement;
  for (let i = (state.placements?.length ?? 0) - 1; i >= 0; i--) {
    const o = state.placements?.[i];
    if (!o || o.closed !== null) break;
    const b = o.bank,
      x = capital.measure(state, b);
    o.closed = m;
    if (
      m !== o.filed + Q ||
      !x.reported ||
      x.tier1AllIn <= 0 ||
      x.category === 'criticallyUndercapitalized' ||
      Number(state.enforcement[b]) >= ENFORCEMENT_ACTIONS.indexOf('consent')
    ) {
      o.reason = 'Closed, restricted or no residual capital';
      continue;
    }
    let income = 0;
    for (let j = 0; j < RESULT_MONTHS; j++)
      income += Number(state.results[(j * model.count + b) * RESULT_LINES.length + RESULT_AT.netIncome]);
    const management = Number(state.camels[b * RATING_SLOTS + CAMELS_COMPONENTS.indexOf('management')]);
    const appetite = Math.max(
      0,
      1 -
        r.tightening * Math.max(0, tightening) -
        Math.max(0, management - 2) * r.weakManagement -
        r.loss * Math.max(0, -income / x.totalAssets),
    );
    const gross = Math.min(o.requested, Math.floor(x.tier1AllIn * r.capacity * appetite));
    if (x.leverageRatio >= o.target || gross < x.totalAssets * r.minimum) {
      o.reason = x.leverageRatio >= o.target ? 'Recovered' : 'Insufficient subscriptions';
      continue;
    }
    o.gross = gross;
    o.fee = Math.round(gross * r.fee);
    o.dilution = gross / (gross + x.tier1AllIn * (1 - r.discount));
    o.reason = gross < o.requested ? 'Partial' : 'Filled';
    for (const index of [model.sheet.cash, line]) {
      const at = b * model.sheet.count + index;
      state.sheet[at] = Number(state.sheet[at]) + gross - o.fee;
    }
  }
  if (m % Y) return;
  const plan = capitalPlan(model, capital);
  for (let b = 0; b < model.count; b++) {
    const target = Number(plan.target[b]);
    if (!target || Number(state.closed[b]) >= 0) continue;
    const x = capital.measure(state, b);
    if (!x.reported || target - x.leverageRatio < plan.payoutHeldOver + plan.growthHeldOver) continue;
    const need = (target * x.leverageAssets - x.tier1) / (1 - (target * x.leverageAssets) / x.totalAssets);
    if (!(need > 0 && Number.isFinite(need))) continue;
    (state.placements ??= []).push({
      bank: b,
      filed: m,
      target,
      leverage: x.leverageRatio,
      requested: Math.ceil(need / (1 - r.fee)),
      closed: null,
      gross: 0,
      fee: 0,
      dilution: 0,
      reason: 'Marketing',
    });
  }
}
