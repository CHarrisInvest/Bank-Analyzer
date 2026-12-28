/**
 * Securities (09 §2): the rule spare cash is invested by, the trades queued for the coming month
 * (purchases, ladders, sales of chosen holdings, transfers into and out of held to maturity), and
 * the investment policy. The policy is the board's: the player's own in every control mode, and
 * what the rule buys is held to it (26 §2). A trade ordered is the player's own, policy or not.
 */
import { INVEST_METHODS, SECURITY_SECTORS, type InvestMethod, type SecuritySector } from '@denovo/config';
import { decideAutoInvest } from '../../agents/assemble';
import type { Catalog, SecurityDesignation } from '../../bank/catalog';
import { houseInvestmentLimits, type InvestmentLimits } from '../../bank/investing';
import { defaultSecuritiesPolicy, type SecuritiesPolicy } from './house';
import type { ControlSet } from './types';

/** Which holdings of a class a sale or a transfer takes: those coming due from month `dueFrom` to month `dueTo` of the game, both included; all of them where neither is given. */
interface Due {
  readonly dueFrom?: number;
  readonly dueTo?: number;
}

/** A one-off securities trade for the coming month. Amounts in cents. */
export type SecurityOrder =
  | { readonly kind: 'buy'; readonly classIndex: number; readonly designation: SecurityDesignation; readonly maturityMonths: number; readonly amount: number }
  /** A purchase spread evenly over a ladder: a rung every `stepMonths` up to `longestMonths`. */
  | { readonly kind: 'ladder'; readonly classIndex: number; readonly designation: SecurityDesignation; readonly stepMonths: number; readonly longestMonths: number; readonly amount: number }
  /** A sale of `share` of the holdings named. Out of held to maturity it taints the rest, unless what is sold is about to come due. */
  | ({ readonly kind: 'sell'; readonly classIndex: number; readonly share: number; readonly designation?: SecurityDesignation } & Due)
  /** `share` of the available-for-sale holdings named, moved into held to maturity at fair value. */
  | ({ readonly kind: 'transfer'; readonly to: 'htm'; readonly classIndex: number; readonly share: number } & Due)
  /** Everything held to maturity made available for sale: the bank may then hold nothing to maturity for a time. */
  | { readonly kind: 'transfer'; readonly to: 'afs' };

export interface SecuritiesSettings {
  securitiesPolicy: SecuritiesPolicy;
  /** Trades queued for the coming month; cleared when it resolves. */
  orders: SecurityOrder[];
  /** The investment policy: the classes the bank may hold, the longest duration of its portfolio and the most of it in each sector. */
  investmentLimits: InvestmentLimits;
}

export interface SecuritiesDecisions {
  readonly orders: readonly SecurityOrder[];
  /** Null when spare cash is left where it is. */
  readonly autoInvest: SecuritiesPolicy | null;
  /** The share of assets kept in cash before any is spare: the player's own, the house's under a department head. What spare cash does when it is not invested by the rule above is a setting of funding. */
  readonly cashTargetShareOfAssets: number;
  readonly investmentLimits: Readonly<InvestmentLimits>;
}

export interface SecuritiesPatch {
  /** `classId` has the rule buy that class alone; `mix` gives every class it buys its share, by id. */
  readonly securitiesPolicy?: Partial<Omit<SecuritiesPolicy, 'mix'>> & { readonly classId?: string; readonly mix?: Readonly<Record<string, number>> };
  /** Replaces the queued trades. */
  readonly orders?: readonly SecurityOrder[];
  /** Only what is named changes: a sector by id, a class by id. */
  readonly investmentLimits?: { readonly durationYears?: number; readonly sectors?: Partial<Record<SecuritySector, number>>; readonly allowed?: Readonly<Record<string, boolean>> };
}

/** A rule's mix as the change list shows it: "ust_note", or "ust_note 60%, agency_mbs_30 40%". */
export function mixText(catalog: Catalog, mix: readonly number[]): string {
  const bought = mix.flatMap((share, c) => (share > 0 ? [{ id: catalog.securities[c]?.id ?? '', share }] : []));
  return bought.length === 1 ? (bought[0]?.id ?? '') : bought.map((entry) => `${entry.id} ${Math.round(entry.share * 10_000) / 100}%`).join(', ');
}

const SHARE_TOLERANCE = 1e-6;

export const securitiesControls: ControlSet<SecuritiesSettings, SecuritiesDecisions> = {
  defaults: (catalog) => ({ securitiesPolicy: defaultSecuritiesPolicy(catalog), orders: [], investmentLimits: houseInvestmentLimits(catalog) }),
  queued: ['orders'],
  patch({ catalog, patch, next, standing, issues, inRange, whole }) {
    const maturity = (control: string, classIndex: number, months: number): boolean => {
      const c = catalog.securities[classIndex];
      if (!c) {
        issues.push({ control, code: 'unknown' });
        return false;
      }
      return whole(control, months, c.minMaturityMonths, c.maxMaturityMonths);
    };
    const designated = (control: string, designation: unknown): designation is SecurityDesignation => {
      if (designation !== 'afs' && designation !== 'htm') {
        issues.push({ control, code: 'unknown' });
        return false;
      }
      // A bank that sold or moved securities out of held to maturity may put nothing into it for a time.
      if (designation === 'htm' && standing !== undefined && !standing.heldToMaturityOpen) {
        issues.push({ control, code: 'notAllowed' });
        return false;
      }
      return true;
    };
    if (patch.securitiesPolicy) {
      const p = patch.securitiesPolicy;
      const policy = next.securitiesPolicy;
      if (p.classId !== undefined) {
        const i = catalog.securities.findIndex((c) => c.id === p.classId);
        if (i < 0) issues.push({ control: 'securitiesPolicy.classId', code: 'unknown' });
        else policy.mix = catalog.securities.map((_, c) => (c === i ? 1 : 0));
      }
      if (p.mix !== undefined) {
        const mix = catalog.securities.map(() => 0);
        let total = 0;
        let valid = true;
        for (const [id, share] of Object.entries(p.mix)) {
          const i = catalog.securities.findIndex((c) => c.id === id);
          if (i < 0) {
            issues.push({ control: `securitiesPolicy.mix.${id}`, code: 'unknown' });
            valid = false;
          } else if (!inRange(`securitiesPolicy.mix.${id}`, share, 0, 1)) valid = false;
          else {
            mix[i] = share;
            total += share;
          }
        }
        // The shares are of what is invested: they add to all of it.
        if (valid && Math.abs(total - 1) > SHARE_TOLERANCE) issues.push({ control: 'securitiesPolicy.mix', code: 'outOfRange', min: 1, max: 1 });
        else if (valid) policy.mix = mix.map((share) => share / total);
      }
      if (p.method !== undefined) {
        if ((INVEST_METHODS as readonly string[]).includes(p.method)) policy.method = p.method as InvestMethod;
        else issues.push({ control: 'securitiesPolicy.method', code: 'unknown' });
      }
      if (p.maturityMonths !== undefined) policy.maturityMonths = p.maturityMonths;
      if (p.ladderStepMonths !== undefined && whole('securitiesPolicy.ladderStepMonths', p.ladderStepMonths, 1, 120)) policy.ladderStepMonths = p.ladderStepMonths;
      if (p.durationYears !== undefined && inRange('securitiesPolicy.durationYears', p.durationYears, 0, 30)) policy.durationYears = p.durationYears;
      if (p.targetShareOfAssets !== undefined && inRange('securitiesPolicy.targetShareOfAssets', p.targetShareOfAssets, 0, 1)) policy.targetShareOfAssets = p.targetShareOfAssets;
      if (p.heldToMaturityShare !== undefined && inRange('securitiesPolicy.heldToMaturityShare', p.heldToMaturityShare, 0, 1)) policy.heldToMaturityShare = p.heldToMaturityShare;
      if (p.targetCashShareOfAssets !== undefined && inRange('securitiesPolicy.targetCashShareOfAssets', p.targetCashShareOfAssets, 0, 1)) policy.targetCashShareOfAssets = p.targetCashShareOfAssets;
      // The maturity is one that a bullet the rule buys comes in; a rule that buys pools alone has no use for it.
      let shortest = Infinity;
      let longest = 0;
      catalog.securities.forEach((c, i) => {
        if (!((policy.mix[i] ?? 0) > 0) || catalog.securityPool[i]) return;
        shortest = Math.min(shortest, c.minMaturityMonths);
        longest = Math.max(longest, c.maxMaturityMonths);
      });
      // A rule may go on holding a share to maturity while that is closed to the bank: what it buys is then bought for sale.
      if (longest > 0) whole('securitiesPolicy.maturityMonths', policy.maturityMonths, shortest, longest);
    }
    if (patch.orders) {
      next.orders = [];
      const due = (control: string, order: Due): Due | null => {
        const from = order.dueFrom;
        const to = order.dueTo;
        const okFrom = from === undefined || whole(`${control}.dueFrom`, from, 0, Number.MAX_SAFE_INTEGER);
        const okTo = to === undefined || whole(`${control}.dueTo`, to, from !== undefined && okFrom ? from : 0, Number.MAX_SAFE_INTEGER);
        return okFrom && okTo ? { ...(from !== undefined ? { dueFrom: from } : {}), ...(to !== undefined ? { dueTo: to } : {}) } : null;
      };
      patch.orders.forEach((order, i) => {
        const control = `orders.${i}`;
        if (order === null || typeof order !== 'object') {
          issues.push({ control, code: 'unknown' });
        } else if (order.kind === 'buy') {
          const okMaturity = maturity(`${control}.maturityMonths`, order.classIndex, order.maturityMonths);
          const okAmount = whole(`${control}.amount`, order.amount, 1, Number.MAX_SAFE_INTEGER);
          const okDesignation = designated(`${control}.designation`, order.designation);
          if (okMaturity && okAmount && okDesignation) next.orders.push({ kind: 'buy', classIndex: order.classIndex, designation: order.designation, maturityMonths: order.maturityMonths, amount: order.amount });
        } else if (order.kind === 'ladder') {
          // A ladder is of bullets: a pool comes at one term.
          const okClass = catalog.securities[order.classIndex] !== undefined && !catalog.securityPool[order.classIndex];
          if (!okClass) issues.push({ control: `${control}.classIndex`, code: catalog.securities[order.classIndex] ? 'notAllowed' : 'unknown' });
          const okLongest = okClass && maturity(`${control}.longestMonths`, order.classIndex, order.longestMonths);
          const okStep = whole(`${control}.stepMonths`, order.stepMonths, 1, 120);
          const okAmount = whole(`${control}.amount`, order.amount, 1, Number.MAX_SAFE_INTEGER);
          const okDesignation = designated(`${control}.designation`, order.designation);
          if (okLongest && okStep && okAmount && okDesignation) next.orders.push({ kind: 'ladder', classIndex: order.classIndex, designation: order.designation, stepMonths: order.stepMonths, longestMonths: order.longestMonths, amount: order.amount });
        } else if (order.kind === 'sell') {
          const okClass = catalog.securities[order.classIndex] !== undefined;
          if (!okClass) issues.push({ control: `${control}.classIndex`, code: 'unknown' });
          const okShare = inRange(`${control}.share`, order.share, 0, 1);
          const from = order.designation ?? 'afs';
          if (from !== 'afs' && from !== 'htm') issues.push({ control: `${control}.designation`, code: 'unknown' });
          const lots = due(control, order);
          if (okClass && okShare && lots && (from === 'afs' || from === 'htm')) next.orders.push({ kind: 'sell', classIndex: order.classIndex, share: order.share, ...(from === 'htm' ? { designation: 'htm' as const } : {}), ...lots });
        } else if (order.kind === 'transfer' && order.to === 'htm') {
          const okClass = catalog.securities[order.classIndex] !== undefined;
          if (!okClass) issues.push({ control: `${control}.classIndex`, code: 'unknown' });
          const okShare = inRange(`${control}.share`, order.share, 0, 1);
          const okOpen = designated(`${control}.to`, 'htm');
          const lots = due(control, order);
          if (okClass && okShare && okOpen && lots) next.orders.push({ kind: 'transfer', to: 'htm', classIndex: order.classIndex, share: order.share, ...lots });
        } else if (order.kind === 'transfer' && order.to === 'afs') {
          next.orders.push({ kind: 'transfer', to: 'afs' });
        } else {
          issues.push({ control, code: 'unknown' });
        }
      });
    }
    if (patch.investmentLimits) {
      const { limits } = catalog.config.investment;
      const p = patch.investmentLimits;
      if (p.durationYears !== undefined && inRange('investmentLimits.durationYears', p.durationYears, limits.durationYears.lowest, limits.durationYears.highest)) next.investmentLimits.durationYears = p.durationYears;
      for (const [sector, value] of Object.entries(p.sectors ?? {})) {
        const range = (SECURITY_SECTORS as readonly string[]).includes(sector) ? limits.sectors[sector as SecuritySector] : null;
        if (!range || typeof value !== 'number') issues.push({ control: `investmentLimits.sectors.${sector}`, code: 'unknown' });
        else if (inRange(`investmentLimits.sectors.${sector}`, value, range.lowest, range.highest)) next.investmentLimits.sectors[sector as SecuritySector] = value;
      }
      for (const [id, allowed] of Object.entries(p.allowed ?? {})) {
        const i = catalog.securities.findIndex((c) => c.id === id);
        if (i < 0 || typeof allowed !== 'boolean') issues.push({ control: `investmentLimits.allowed.${id}`, code: 'unknown' });
        else next.investmentLimits.allowed[i] = allowed;
      }
    }
  },
  decide: ({ catalog, settings }) => ({
    orders: settings.orders.map((o) => ({ ...o })),
    autoInvest: decideAutoInvest(catalog, settings.modes.securities, settings),
    cashTargetShareOfAssets: (settings.modes.securities === 'delegated' ? defaultSecuritiesPolicy(catalog) : settings.securitiesPolicy).targetCashShareOfAssets,
    investmentLimits: { durationYears: settings.investmentLimits.durationYears, sectors: { ...settings.investmentLimits.sectors }, allowed: [...settings.investmentLimits.allowed] },
  }),
  changes({ catalog, previous, next, setting, changes }) {
    const was = previous.autoInvest;
    const now = next.autoInvest;
    setting('securities', 'autoInvest', was !== null, now !== null, 'flag');
    if (was && now) {
      setting('securities', 'autoInvest.targetCashShareOfAssets', was.targetCashShareOfAssets, now.targetCashShareOfAssets, 'share');
      setting('securities', 'autoInvest.class', mixText(catalog, was.mix), mixText(catalog, now.mix), 'text');
      setting('securities', 'autoInvest.method', was.method, now.method, 'text');
      setting('securities', 'autoInvest.maturityMonths', was.maturityMonths, now.maturityMonths, 'months');
      // A ladder's step and a duration are settings of their method alone.
      if (was.method === 'ladder' && now.method === 'ladder') setting('securities', 'autoInvest.ladderStepMonths', was.ladderStepMonths, now.ladderStepMonths, 'months');
      if (was.method === 'duration' && now.method === 'duration') setting('securities', 'autoInvest.durationYears', String(was.durationYears), String(now.durationYears), 'text');
      setting('securities', 'autoInvest.targetShareOfAssets', was.targetShareOfAssets, now.targetShareOfAssets, 'share');
      setting('securities', 'autoInvest.heldToMaturityShare', was.heldToMaturityShare, now.heldToMaturityShare, 'share');
    }
    // With no rule investing it, the target is still what cash is kept before any is lent overnight or put into bills.
    if (!was && !now) setting('securities', 'cashTargetShareOfAssets', previous.cashTargetShareOfAssets, next.cashTargetShareOfAssets, 'share');
    // The investment policy is the board's: the player's own in every mode.
    const { month } = next;
    const own = (control: string, from: number | boolean | string, to: number | boolean | string, unit: 'share' | 'flag' | 'text') => {
      if (from !== to) changes.push({ month, area: 'securities', mode: 'manual', kind: 'setting', control, from, to, unit });
    };
    const before = previous.investmentLimits;
    const after = next.investmentLimits;
    own('investmentLimit.duration', String(before.durationYears), String(after.durationYears), 'text');
    for (const sector of SECURITY_SECTORS) own(`investmentLimit.sector.${sector}`, before.sectors[sector], after.sectors[sector], 'share');
    catalog.securities.forEach((c, i) => own(`investmentLimit.class.${c.id}`, before.allowed[i] === true, after.allowed[i] === true, 'flag'));
  },
};
