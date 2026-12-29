/**
 * What the law and a line's own rules hold the bank's businesses to, beside what each has, and when each license runs out
 * (Stage 35, F2): for the Risk screens, which show the bank's limits in one place. Every figure is the family's own
 * (`family-views.ts`): none is reckoned here a second time. A read model: nothing in the month reads it.
 */
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import type { MarketModel } from '../markets/model';
import type { RegionalModel } from '../regional/model';
import { licenseExpiry } from './agency';
import { openingPaid, discharged } from './companies';
import { familyView, type FamilyView } from './family-views';

/** What a limit is on. The first two are of what a lending desk has promised, the next two of all a bank may stand to lose at client banks. */
export const LINE_LIMITS = ['promisedOne', 'promisedAll', 'clientOne', 'clientAll', 'issues', 'welfare', 'swapsYear', 'ledOne', 'boughtParts'] as const;
export type LineLimitKind = (typeof LINE_LIMITS)[number];
export interface LineLimit {
  readonly id: number;
  readonly line: string;
  readonly kind: LineLimitKind;
  /** Cents. */
  readonly limit: number;
  readonly stands: number;
  /** What the bank has lent and promised of it, where the limit counts a line at more than that; without it the two are one. */
  readonly atRisk?: number;
  /** The least a new borrower or issue would add, by the line's terms; nothing where any sum may be taken. */
  readonly each: number;
  /** Whether what it is a share of is the capital of its own company, and not the bank's. */
  readonly company: boolean;
  /** It takes nothing new: what it has runs off, whatever the limit. */
  readonly closing: boolean;
}
export interface LineLicense {
  readonly id: number;
  readonly line: string;
  readonly state: string;
  /** The first month without it. */
  readonly until: number;
}
export interface LineRules { readonly month: number; readonly limits: readonly LineLimit[]; readonly licenses: readonly LineLicense[] }

type Held = Pick<LineLimit, 'kind' | 'limit' | 'stands' | 'atRisk' | 'each'>;
const row = (kind: LineLimitKind, limit: number, stands: number, each = 0): Held => ({ kind, limit, stands, each });
/** Nothing where a family has no such limit, or has closed no month that measured it. */
function limitsOf(view: FamilyView): readonly Held[] {
  switch (view.family) {
    case 'files': return view.months.length === 0 ? [] : [{ ...row('promisedOne', view.single, view.largest, view.limit), atRisk: view.promisedOne }, { ...row('promisedAll', view.aggregate, view.counted, view.limit), atRisk: view.promised }];
    case 'correspondent': return view.aggregate > 0 || view.exposed > 0 ? [row('clientOne', view.single, view.largest, view.limit + view.placement), row('clientAll', view.aggregate, view.exposed, Math.min(view.limit, view.placement))] : [];
    case 'underwriting': return view.months.length === 0 ? [] : [row('issues', view.limits.total, view.limits.held, view.limits.least)];
    case 'community': return view.limit.binds ? [row('welfare', view.limit.cap, view.limit.total)] : [];
    case 'swaps': return [row('swapsYear', view.year + view.headroom, view.year)];
    case 'syndications': return [
      ...(view.house > 0 ? [row('ledOne', view.house, Math.max(0, ...view.credits.map((one) => one.kept)))] : []),
      ...(view.rule.most > 0 || view.rule.outstanding > 0 ? [row('boughtParts', view.rule.most, view.rule.outstanding)] : []),
    ];
    default: return [];
  }
}

export function lineRules(c: Catalog, s: GameState, markets: MarketModel | null, regional: RegionalModel | null): LineRules {
  const month = s.meta.monthIndex, limits: LineLimit[] = [], licenses: LineLicense[] = [];
  // A business that is over has neither.
  for (const b of s.businesses.cases) {
    if (!['effective', 'suspended', 'runoff'].includes(b.status) || b.terms.route.mode === 'buy' || (b.status === 'runoff' && discharged(s, b, month))) continue;
    const { id, terms: t } = b, { line } = t;
    const view = openingPaid(s, b) ? familyView(c, s, id, markets, regional) : null;
    if (view) limits.push(...limitsOf(view).map((one) => ({ id, line, ...one, company: one.kind === 'issues' && !!s.entityBooks?.children.some((x) => x.scope === id), closing: b.status === 'runoff' })));
    if (t.agency || t.insurer || t.titleCompany) licenses.push({ id, line, state: b.jurisdiction, until: licenseExpiry(b, month) });
    // A title company is licensed state by state: of those granted, the last it has in each.
    for (const one of s.entityBooks?.titleCompanies?.find((d) => d.id === id)?.licenses ?? []) if (one.granted && one.expires !== null && one.expires > month) licenses.push({ id, line, state: one.state, until: one.expires });
  }
  return { month, limits, licenses };
}
