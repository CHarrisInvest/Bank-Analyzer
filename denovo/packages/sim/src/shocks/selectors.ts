import type { Alert, GameState } from '../game/state';
import type { Catalog } from '../bank/catalog';
import type { ShockModel } from './disasters';
import { officeDamage, shutOffices } from './offices';
import { register, dealersFailed } from './companies';
import { aidIn, aidOf, destroyed, dipOf, hitsOf, rebuildingIn } from './effects';

const CENTS = 100;

/** What the player is told in a month that struck the bank's counties; null where none was struck. */
export function shocksAlert(state: GameState, month: number): Alert | null {
  const counties = state.franchise?.counties ?? (state.setup.homeCounty === null ? [] : [state.setup.homeCounty]);
  const rows = state.shocks?.struck.filter((row) => row.month === month && counties.includes(row.county)) ?? [];
  if (!rows.length) return null;
  const hits = hitsOf({ struck: rows });
  return {
    kind: 'disasterStruck',
    severity: 'amber',
    month,
    policy: [...new Set(rows.map((row) => row.hazard))].join(','),
    amount: Math.round(hits.reduce((sum, hit) => sum + destroyed(hit), 0) * CENTS),
    ratio: Math.max(...hits.map((hit) => hit.damage)),
    assumed: hits.length,
  };
}

/** One month's storms in one county, and what is still to come of them. Dollars. */
export interface StruckView {
  readonly month: number;
  readonly county: number;
  readonly hazards: readonly string[];
  readonly damage: number;
  readonly destroyed: number;
  /** Points added to the county's unemployment rate, and the share taken off its income, in that month: both fade since. */
  readonly unemployment: number;
  readonly income: number;
  /** Money to the county's accounts: in all, come so far, and still there. */
  readonly aid: number;
  readonly aidCome: number;
  readonly aidThere: number;
  /** What the county borrows to rebuild: in all, and so far. */
  readonly rebuilding: number;
  readonly rebuildingSoFar: number;
}

export interface ShocksView {
  /** False where the game draws no storms: it has no counties, or they are switched off. */
  readonly drawn: boolean;
  /** The last month played: how many counties of the nation were struck, and what was destroyed, dollars. */
  readonly nation: { readonly counties: number; readonly destroyed: number };
  /** The nation's counties struck over the months the record covers. */
  readonly strikes: number;
  /** The bank's own counties, latest first. */
  readonly own: readonly StruckView[];
  /** The bank's offices still shut in the coming month, and the month each opens again; and what the last month's storms cost its offices, dollars. */
  readonly shut: readonly { readonly office: number; readonly opens: number }[];
  readonly officeCost: number;
  /** The month the head office’s people are back at work, where a storm shut the main office: until then every business stands still, a month longer than the office itself is shut. Null while they work. */
  readonly headOffice: number | null;
  /** Who the bank and its open lines rely on, which lines, and the month a company that failed is replaced (null while it works). */
  readonly suppliers: readonly { readonly name: string; readonly platform: string | null; readonly lines: readonly number[]; readonly back: number | null; /** A swap dealer that failed by its line's own draw, where another line names it too: its successor serves that line. */ readonly failed?: true }[];
}

const last = (state: GameState) => state.meta.monthIndex - 1;

export function shocksView(model: ShockModel | null, catalog: Catalog, state: GameState): ShocksView {
  const { config } = catalog;
  const offices = last(state) >= 0 ? officeDamage(catalog, state, last(state)) : null;
  const hits = hitsOf(state.shocks);
  const now = hits.filter((hit) => hit.month === last(state));
  const counties = state.franchise?.counties ?? [];
  return {
    drawn: model !== null && state.regional !== null,
    nation: { counties: now.length, destroyed: now.reduce((sum, hit) => sum + destroyed(hit), 0) },
    strikes: hits.length,
    shut: [...shutOffices(config.shocks, state, state.meta.monthIndex)].map(([office, opens]) => ({ office, opens })),
    suppliers: register(state, state.meta.monthIndex).map(({ name, platform, lines }) => ({ name, platform, lines, back: state.shocks?.suppliers?.find((row) => row.name === name && state.meta.monthIndex < row.until)?.until ?? null, ...(dealersFailed(state).has(name) ? { failed: true as const } : {}) })),
    headOffice: Math.max(0, ...(state.shocks?.headOffice ?? []).flatMap((row) => (row.month < state.meta.monthIndex && state.meta.monthIndex < row.until ? [row.until] : []))) || null,
    officeCost: offices ? (offices.repairs + offices.cleanUp) / CENTS : 0,
    own: hits
      .filter((hit) => counties.includes(hit.county))
      .reverse()
      .map((hit) => {
        const dip = dipOf(config.shocks, hit.damage);
        const played = Array.from({ length: Math.max(0, last(state) - hit.month) }, (_, k) => hit.month + 1 + k);
        const flows = played.map((month) => aidIn(config, hit, month));
        return {
          month: hit.month,
          county: hit.county,
          hazards: [...new Set((state.shocks?.struck ?? []).filter((row) => row.month === hit.month && row.county === hit.county).map((row) => row.hazard))],
          damage: hit.damage,
          destroyed: destroyed(hit),
          unemployment: dip.unemployment,
          income: Math.min(config.shocks.jobs.income.most, config.shocks.jobs.income.perShare * hit.damage),
          aid: aidOf(config, hit),
          aidCome: flows.reduce((sum, flow) => sum + Math.max(0, flow), 0),
          aidThere: flows.reduce((sum, flow) => sum + flow, 0),
          rebuilding: destroyed(hit) * config.shocks.rebuilding.borrowed,
          rebuildingSoFar: played.reduce((sum, month) => sum + rebuildingIn(config, hit, month), 0),
        };
      }),
  };
}
