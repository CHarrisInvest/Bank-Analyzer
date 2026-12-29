/**
 * Catalog 20, what each way of starting the desk declares (12 §§1, 7; 9.P1 common contract)
 * and what leaving it is worth. Read models only: nothing here changes the game.
 *
 * Every route is the bank's own: the agent keeps its piece of each credit on the bank's book,
 * so no subsidiary can lead. A partner brings its people for a share of the agent fee, a build
 * hires and buys a platform, a lift-out signs a team that still joins on the usual lag and
 * brings no book, and a purchase is a proposal whose closing waits for the marketplace (9.P1a).
 */
import type { BusinessCase } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import type { RegionalModel } from '../regional/model';
import { indication } from './economics';
import { needsBusinessReview } from '../game/plan';
import { powers, profile } from './powers';
import { allocate, unpack } from './profit';
import type { Desk } from './syndications';

const MODES = ['partner', 'build', 'liftout', 'buy'] as const;
type Mode = (typeof MODES)[number];

const COST: Record<Mode, string> = {
  partner: 'The signed setup payment, once, when the commitment is funded. Then one seat, the platform and administration each month, and the partner keeps its signed share of every agent fee, less what is paid out of it to the other banks.',
  build: 'The signed platform commitment, once, when it is funded. Then the desk’s people, platform and administration each month.',
  liftout: 'The signed signing payments and guarantees, once, when the commitment is funded. Then the desk’s people, platform and administration each month.',
  buy: 'The signed price and integration cost. A proposal only: nothing is paid and nothing closes before the marketplace does.',
};
const NOTE: Record<Mode, string> = {
  partner: 'An arranging partner fills the desk’s one seat at once, with no hiring lag, and takes its share of each agent fee. The bank pays the seat, keeps its piece of every credit and makes the credit decision.',
  build: 'The bank hires its own producer, who joins after the usual hiring lag and ramps over the signed months.',
  liftout: 'A signed team joins after the usual hiring lag. It brings no book: a credit is led only from the bank’s own lending, so no client or credit is admitted with the team.',
  buy: 'Terms and valuation only. The incoming book, its price and the integration risk are shown; the purchase itself closes in the marketplace of a later phase and no desk is opened by it.',
};

/** What each route declares, with what bars it today, and the combinations that cannot be had and why. Cents and decimal rates. */
export function syndicationRoutes(c: Catalog, regional: RegionalModel | null, s: GameState) {
  const q = c.config.syndications, a = c.config.authority, p = profile(c, 'syndications');
  const month = s.meta.monthIndex;
  const review = needsBusinessReview(c, month, false);
  const fixed = 12 * (q.staff + q.platform);
  const routes = MODES.map((mode) => {
    const offered = p.modes.includes(mode);
    const bars = offered ? powers(c, regional, s, p, mode) : ['Not offered'];
    const turns = mode === 'partner' ? a.shortMonths : a.newMonths;
    return {
      mode,
      entity: p.entity,
      power: p.power,
      // Only law locks a route (12 §1): what bars it today is listed, and size never does.
      bars,
      available: offered && !bars.length,
      proposalOnly: mode === 'buy',
      approvals: [
        'Board consent to the signed terms',
        ...(review ? ['Business plan review, ' + a.planMonths + ' months, while the de novo plan governs'] : []),
        'A signed master participation agreement with the panel, accepted and approved',
        ...(mode === 'buy' ? ['A shareholder vote where the bank is publicly held'] : []),
      ],
      licenses: [] as string[],
      licenseCost: 0,
      // Monthly turns from filing: the plan review where one is owed, then the build.
      delay: { review: review ? a.planMonths : 0, turns, months: (review ? a.planMonths : 0) + turns },
      cost: COST[mode],
      dependencies: [
        { line: 'commercial', lock: false, note: 'A credit is led only from the bank’s own commercial lending: one funnel, no second demand.' },
        { line: q.dependency, lock: false, note: 'Customer derivatives usually come first. Advice, not a lock.' },
      ],
      economics: {
        fees: q.fees,
        servicing: c.config.sales.participations.servicingFee,
        staff: q.staff, platform: q.platform, administer: q.administer, step: q.step, span: q.span, capacity: q.capacity,
        // One producer and the platform for a year, and what must be placed at the house's fee to pay for them. Direct costs only.
        fixedAnnual: fixed,
        placedToCover: Math.ceil(fixed / q.fees[1]),
        advice: q.advice,
        basis: 'Direct costs of one producer and the platform against the house’s fee. The size advice locks nothing.',
      },
      kpis: ['placed', 'fee', 'stock', 'retained', 'loss'],
      alternatives: MODES.filter((other) => other !== mode && p.modes.includes(other)),
      exit: {
        basis: 'revenue' as const,
        cycleSensitivity: c.config.profit.cycleDiscount,
        ways: mode === 'buy' ? [] : mode === 'partner' ? ['runoff', 'offer'] : ['runoff', 'offer', 'convert'],
      },
      note: NOTE[mode],
    };
  });
  return {
    routes,
    unavailable: [
      { combination: 'A bank subsidiary or a holding-company subsidiary as agent', reason: 'The agent keeps its piece of every credit on the bank’s own book, inside the bank’s legal lending limit. Only the bank can lead.' },
      { combination: 'Buy, closed', reason: 'An acquisition is a proposal with its terms and valuation. The marketplace that closes one comes in a later phase; no desk, book or cash moves before it.' },
      { combination: 'Lift-out with a portable book', reason: 'A led credit comes from the bank’s own lending funnel. A team brings its skill and no credits.' },
      { combination: 'A partner desk converted to a partner', reason: 'It already is one. End it by runoff, or propose a sale.' },
      { combination: 'Leading a line of credit or a loan drawn in stages', reason: 'A later draw would lift the piece kept over the limit it closed at. Only loans repaid by level payments and secured by collateral are led.' },
      { combination: 'A second syndications desk beside a live one', reason: 'One desk leads at a time. A new one may be filed once the old one is discharged, or as the partner a desk in runoff converts to.' },
    ],
  };
}

/**
 * What the desk is worth to leave, two ways (12 §7): a sale, marked by the last year's fees
 * and earnings, the quality of what it services and how it has grown, less in a strained
 * market; and a conversion to a partner, which keeps the desk's fees at the bank's share and
 * pays for one seat instead of its own producers. Neither pays anything here: a sale has no
 * buyer until the marketplace, and a conversion is a runoff and a separately reviewed partnership.
 */
export function syndicationValuation(c: Catalog, s: GameState, b: BusinessCase, d: Desk | undefined) {
  const history = d?.history.slice(-12) ?? [], now = history.at(-1), first = history[0];
  const facts = history.flatMap((h) => {
    const a = s.management.history[h.month];
    return a ? allocate(unpack(c, a), a.method).filter((f) => f.product === 'business.' + b.id) : [];
  });
  const annual = 12 / Math.max(1, history.length);
  const sum = (f: (h: (typeof history)[number]) => number) => history.reduce((n, h) => n + f(h), 0);
  const revenue = Math.round(annual * facts.reduce((v, f) => v + f.noninterestIncome + f.ftp, 0));
  const pretax = Math.round(annual * facts.reduce((v, f) => v + f.pretax, 0));
  // Quality: the share of what it services for others that is paying.
  const paying = now ? now.book.credits.reduce((n, x) => n + (x.paying ? x.placed : 0), 0) : 0, placed = now ? now.book.credits.reduce((n, x) => n + x.placed, 0) : 0;
  const quality = placed > 0 ? paying / placed : 0;
  const growth = first?.stock && now ? now.stock / first.stock - 1 : 0;
  const price = (stress: boolean) => indication(c.config.profit, revenue, pretax, quality, growth, stress);
  // The fees that are left once the banks have what their parts were short of face. What is put off is the bank's all the same: only its month is another.
  const fees = Math.round(annual * sum((h) => h.fee - (h.passed ?? 0))), kept = Math.round(annual * sum((h) => h.fee - (h.passed ?? 0) - h.partner));
  const payroll = Math.round(annual * sum((h) => h.payroll));
  // A partner desk has one seat, paid as the bank's own: what a conversion saves is the pay of every producer beyond the first.
  const partnerPayroll = Math.round(annual * sum((h) => Math.min(h.payroll, h.seats > 0 ? c.config.syndications.staff : 0)));
  const saved = payroll - partnerPayroll;
  return {
    months: history.length, revenue, pretax, quality, growth,
    sale: { indication: price(false), adverse: price(true), offer: b.offer ?? null, buyer: null, proceeds: 0, basis: 'An indication only. No buyer, cash, transfer or release before a marketplace closing.' },
    // `evenShare` is the bank's share of the agent fees at which what is given up equals the pay saved: a partner leaving
    // the bank more than that is the better course on the last year's figures, and with one producer none is.
    conversion: !d || b.terms.route.mode === 'partner' ? null : { fees, kept, payroll, partnerPayroll, saved, evenShare: fees > 0 ? Math.min(1, Math.max(0, (kept - saved) / fees)) : null, proceeds: 0,
      basis: 'A conversion signs a runoff of this desk and files a partnership for separate review. Credits already led stay with this desk until they are paid; nothing is transferred or received.' },
    obligations: { credits: now?.book.credits.length ?? 0, stock: now?.stock ?? 0, retained: now?.retained ?? 0 },
  };
}
