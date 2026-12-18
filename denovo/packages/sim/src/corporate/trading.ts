import { MONTHS_PER_QUARTER as Q_MONTHS } from '../core/time';
import type { Tier } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { monthIndex } from '../core/ids';

import type { Calendar } from '../core/time';
import type { Rng } from '../core/rng';
import type { GameState } from '../game/state';
import { privateOwners, venue } from './access';
import {
  activity,
  bound,
  coverage,
  discover,
  factors,
  overlay,
  rebalance,
  sectorReturn,
  tracking,
  type Membership,
} from './exchange';
import { reference as priorPrice } from './programs';
import { scale, factor } from './register';
import {
  adjustedInstructions,
  rebased,
  credibility,
  estimates,
  publish,
  type Consensus,
  type Instruction,
  type Release,
} from './expectations';
import { dividends, information, ratingReaction, signals, surprise } from './news';
import { environment } from './ratings';
import { electorate, relations, type Campaign, type Meeting } from './shareholders';

export interface Trade {
  month: number;
  issuer: number;
  tier: Tier | null;
  shares: number;
  available: number;
  terminal: boolean;
  scenario: boolean;
  price: number | null;
  indication: number | null;
  offer: number | null;
  consideration: number | null;
  cap: number | null;
  fair: number | null;
  through: number | null;
  deviation: number | null;
  factors: ReturnType<typeof factors>;
  sector: number;
  liquidity: ReturnType<typeof activity> | null;
  volume: number;
  base: number | null;
  calculation: ReturnType<typeof discover> | null;
  shock: number;
  carry: number;
  overlay: number;
  unpaidEx: number;
  cash: number;
  tsr: number | null;
  index: Membership;
  dividend: ReturnType<typeof dividends>;
  rating: ReturnType<typeof information>;
  formal: boolean;
  restricted: boolean;
  ratingEffect: number;
  guidanceEffect: number;
  earningsEffect: number;
  news: number;
  beats: number;
  analysts: number;
  stale: boolean;
  consensus: Consensus | null;
  credibility: ReturnType<typeof credibility>;
}
export function openingTrading(): {
  rows: Trade[];
  releases: Release[];
  instructions: Instruction[];
  campaigns: Campaign[];
  meetings: Meeting[];
} {
  return {
    rows: [] as Trade[],
    releases: [] as Release[],
    instructions: [] as Instruction[],
    campaigns: [] as Campaign[],
    meetings: [] as Meeting[],
  };
}
export function compactTrading(s: GameState) {
  const b = s.trading;
  return {
    rows: b.rows.slice(-13),
    releases: b.releases.slice(-2),
    instructions: b.instructions.filter((x) => x.month >= s.meta.monthIndex - 24),
    campaigns: b.campaigns.slice(-1),
    meetings: b.meetings.slice(-1),
  };
}
export function closeTrading(
  c: Catalog,
  s: GameState,
  calendar: Calendar,
  m: number,
  liquidity: Rng | null,
  noise: Rng | null,
) {
  const access = s.access.at(-1);
  if (!access) return;
  const b = s.trading,
    listing = access.listing,
    last = b.rows.at(-1);
  const exit = privateOwners(listing);
  if (exit && (!last || last.terminal)) return;
  const prev = last && !last.terminal ? last : undefined;
  const register = s.common.registers.at(-1);
  if (!register) throw Error('Missing voting record');
  const shares = register.shares,
    available = access.evidence.shares;
  const r = c.config.trading,
    d = r.market,
    n = r.news,
    a = r.research;
  const mo = calendar.monthOfYear(monthIndex(m)),
    year = calendar.year(monthIndex(m));
  const failed = s.status === 'failed',
    terminal = failed || exit;
  const tier = !terminal && venue(listing) ? listing : null;
  const scenario = !liquidity;
  const factorsNow = factors(c, s),
    sector = sectorReturn(r.sector, factorsNow, prev?.factors);
  const release = !terminal ? publish(c, s, m, mo) : null;
  if (release) b.releases.push(release);
  const latest = b.releases.at(-1);
  const quote = b.rows.slice(-13).findLast((x) => x.terminal || !x.tier || x.price !== null || x.indication !== null);
  const prior = quote?.tier ? quote : undefined;
  const stale =
    !!tier && !!prev?.tier && (prior ? m - prior.month > d.stale : !!prev.stale || m - (prev.through ?? m) > d.stale);
  // Projections may value an indicative path for research, never as a
  // transaction, regulatory float or source of cash.
  const researchCap = stale ? null : (prior?.cap ?? (prior?.indication ? prior.indication * prior.shares : null));
  const settlement = s.common.orders.findLast((o) => o.status === 'settled' && o.closed === m)?.terms;
  const offer = settlement?.action === 'ipo' ? settlement.price : null;
  const consideration = settlement?.action === 'takePrivate' ? settlement.price : null;
  // Admission discloses a dated reference. Between releases hold the last
  // public anchor. Never pass the internal monthly mark to research.
  const admission = !!tier && !prev?.tier;
  const reference = admission ? s.valuation.history.at(-1) : undefined;
  const units = scale(s, m - 1, m);
  const fair = release
    ? release.fundamental
    : reference
      ? reference.result.price
      : prev?.fair
        ? prev.fair / units
        : null;
  const through = release?.through ?? reference?.claim.month ?? prev?.through ?? null;
  const rating = information(s);
  const formal = rating.formal;
  // Only consider prior publicly disclosed limitations. Never read an
  // examination, internal limit, unpublished rating card or proposed payout.
  const restricted =
    formal ||
    access.deficient !== null ||
    (!!release && release.quarter.common < 0) ||
    (!release && !!prev?.restricted && !prev.formal);
  const anticipated =
    !!prev &&
    (prev.restricted ||
      prev.formal ||
      prev.rating.bank.watch ||
      !!prev.rating.parent?.watch ||
      prev.rating.bank.outlook === 'negative');
  const dividend = dividends(s, m, n, anticipated);
  const weak = !fair || formal || access.deficient !== null;
  const file = s.valuation.reports.at(-1);
  const usable =
    file && file.usable >= c.config.valuation.minimumPeers && m - file.published < c.config.valuation.staleMonths
      ? file
      : null;
  const index = rebalance(
    d,
    prev?.index,
    mo === 6,
    !!tier && tier !== 'otc' && !formal && access.deficient === null && !!available && !stale,
    researchCap,
    (latest?.streak ?? 0) >= c.config.valuation.dividendYears,
    usable?.selected.map((x) => x.equity) ?? [],
    usable?.through ?? null,
  );
  const trade = tier ? activity(r, tier, available, shares, !!index.members.length, weak, liquidity) : null;
  if (trade && factor(s, m) > 1)
    trade.volume = Math.min(available, Math.floor(trade.volume * (1 + c.config.common.market.splitLift)));
  const old = priorPrice(s, m, prior) ?? (prior?.indication ? prior.indication / scale(s, prior.month, m) : null);
  const instructions = adjustedInstructions(s, m);
  const base = tier ? (offer ?? old ?? fair) : null;
  const audit = credibility(a, instructions, prev?.credibility.trust ?? a.trust, m, year, release);
  const guide = instructions.findLast((x) => 'year' in x.command && x.command.year === year);
  const ranges = guide && 'ranges' in guide.command ? guide.command.ranges : undefined;
  const lastTrust = prev?.credibility.trust ?? a.trust;
  const earningsEffect = release && old ? surprise(n, release.quarter, old, lastTrust) : 0;
  const ratingEffects = [
    ratingReaction(n, prev?.rating.bank ?? null, rating.bank, m),
    ratingReaction(n, prev?.rating.parent ?? null, rating.parent, m),
  ];
  const ratingEffect = Math.min(...ratingEffects) < 0 ? Math.min(...ratingEffects) : Math.max(...ratingEffects);
  const fresh =
    latest && m - latest.month < Q_MONTHS && latest.month > (b.rows.findLast((x) => x.terminal)?.month ?? -1)
      ? latest
      : null;
  const analysts = coverage(r, tier, researchCap, !!fresh && !stale && !!available, weak);
  const preceding = b.releases.at(-2);
  const report = fresh ? { ...fresh, shareMonths: fresh.shareMonths * scale(s, fresh.month, m) } : null;
  // Estimate precision is per share. Keep the same economic floor through
  // successive splits, on both sides of the guidance counterfactual.
  const research = { ...a, epsilon: a.epsilon / factor(s, m) };
  const estimate =
    analysts && report
      ? estimates(
          research,
          report,
          preceding,
          m,
          mo,
          analysts,
          shares,
          audit.trust,
          ranges,
          environment(c, s).cycle ?? 0,
          usable?.medianRoa ?? null,
        )
      : null;
  const consensus = estimate && mo % Q_MONTHS === 0 ? rebased(prev?.consensus ?? null, units) : estimate;
  const previous = instructions.findLast((x) => x.month < m && 'year' in x.command && x.command.year === year);
  const oldRanges = previous && 'ranges' in previous.command ? previous.command.ranges : undefined;
  // Price only the change attributable to management, keeping the release
  // and the macro outlook identical on both sides.
  const without =
    estimate && guide?.month === m && report
      ? estimates(
          research,
          report,
          preceding,
          m,
          mo,
          analysts,
          shares,
          lastTrust,
          oldRanges,
          environment(c, s).cycle ?? 0,
          usable?.medianRoa ?? null,
        )
      : null;
  const guidanceEffect =
    without && estimate && old
      ? bound((estimate.annual.eps - without.annual.eps) / old - audit.adjustment * n.step, n.bound)
      : 0;
  const beats = release
    ? earningsEffect > 0 && guidanceEffect > 0 && guide?.command.action !== 'withdraw'
      ? Math.min(n.streak, (prev?.beats ?? 0) + n.raise)
      : earningsEffect < 0
        ? 0
        : (prev?.beats ?? 0)
    : (prev?.beats ?? 0);
  const premium = overlay(index, dividend.penalty, beats);
  const news =
    signals(
      n,
      earningsEffect,
      guidanceEffect,
      ratingEffect,
      formal && !prev?.formal ? -n.order : 0,
      dividend.reaction < 0,
    ) +
    Math.max(0, dividend.reaction) +
    (s.common.orders.findLast((o) => o.closed === m && o.result)?.result?.impact ?? 0);
  const shock = trade && noise ? trade.sigma * noise.normal() : 0;
  const catchUp = (prev?.carry ?? 0) + (trade?.beta ?? 0) * sector + (!fair && old ? -d.distress : 0);
  const ex = (prev?.unpaidEx ?? 0) / units + dividend.ex;
  const calculation =
    base && trade
      ? discover(d, base, fair, trade.speed, catchUp, news, shock, prior?.overlay ?? 0, premium, ex, shares)
      : null;
  const indication = scenario && available ? (calculation?.price ?? null) : null;
  const price = failed ? 0 : trade?.volume ? (calculation?.price ?? null) : null;
  const volume = price ? (trade?.volume ?? 0) : 0;
  if (trade) trade.volume = volume;
  const observed = price !== null || indication !== null;
  const cap = price === null ? null : Math.round(price * shares);
  const cash = dividend.paid + (prev?.price === null && prev.tier ? prev.cash / units : 0);
  const terminalValue = consideration ?? price;
  const tsr = old && terminalValue !== null ? (terminalValue + cash) / old - 1 : null;
  const row: Trade = {
    month: m,
    issuer: access.issuer,
    tier,
    terminal,
    shares,
    available,
    scenario,
    price,
    indication,
    offer,
    consideration,
    cap,
    fair,
    through,
    deviation: price && fair ? price / fair - 1 : null,
    factors: factorsNow,
    sector,
    liquidity: trade,
    volume,
    base,
    calculation,
    shock,
    carry: observed || !tier || !old ? 0 : bound(catchUp + news, d.move),
    overlay: premium,
    unpaidEx: observed || !tier || !old ? 0 : ex,
    cash,
    tsr,
    index,
    dividend,
    rating,
    formal,
    restricted,
    ratingEffect,
    guidanceEffect,
    earningsEffect,
    news,
    beats,
    analysts,
    stale,
    consensus,
    credibility: audit,
  };
  b.rows.push(row);
  function alert(policy: string) {
    s.alerts.push({ kind: 'organization', month: m, severity: 'amber', policy });
  }
  if (release)
    alert(
      'Quarterly EPS ' +
        release.quarter.eps.toFixed(2) +
        ' cents. ' +
        (release.quarter.surprise === null
          ? 'No prior consensus.'
          : 'Gap ' + release.quarter.surprise.toFixed(2) + ' cents.'),
    );
  if (audit.scores.length) alert('Annual guidance expired and reconciled against reported results.');
  if (guide?.month === m) alert('Management guidance • ' + guide.command.action);
  if (analysts !== (prev?.analysts ?? 0)) alert('Research coverage • ' + analysts);
  if (index.flow) alert('Index membership • ' + (index.members.map((i) => d.names[i]).join(', ') || 'none'));
  if (dividend.reaction) alert('Ordinary dividend • ' + dividend.kind);
  if (stale && !prev?.stale) alert('Trading observation stale.');
  relations(s, m, mo, r);
}
export function projectedTrading(s: GameState) {
  const b = s.trading,
    x = b.rows.at(-1);
  if (!x || x.month !== s.meta.monthIndex - 1) return null;
  const current = <T extends { month: number }>(events: T[]) =>
    events.at(-1)?.month === x.month ? (events.at(-1) ?? null) : null;
  return { ...x, release: current(b.releases), meeting: current(b.meetings), campaign: current(b.campaigns) };
}

export function investorView(c: Catalog, s: GameState) {
  const b = s.trading,
    last = b.rows.at(-1),
    reg = s.common.registers.at(-1);
  const start = b.rows.findLastIndex((x) => x.terminal && x !== last) + 1;
  const asOf = last?.month ?? -1;
  const session = b.rows.slice(start).map((x) => ({ ...x, volume: x.volume * scale(s, x.month, asOf) }));
  const rows = session.slice(-12);
  const window = rows.slice(rows.findLastIndex((x) => !x.tier) + 1);
  const trades = window.filter((x) => x.volume > 0);
  const paid = rows.reduce((total, x) => total + x.dividend.paid / scale(s, x.month, asOf), 0);
  const price = last?.price;
  const v = s.valuation.history.at(-1);
  const published = b.releases.at(-1);
  const trailing = b.releases.slice(-4);
  const income = trailing.reduce((n, x) => n + x.quarter.common, 0);
  const weighted = trailing.reduce((n, x) => n + x.quarter.weighted * scale(s, x.month, asOf), 0) / 4;
  const active = adjustedInstructions(s, asOf).findLast((x) => 'year' in x.command);
  const guidance =
    active &&
    'ranges' in active.command &&
    last &&
    !last.terminal &&
    !b.rows.some((x) => x.month > active.month && x.credibility.scores.some((score) => score.issued === active.month))
      ? active
      : null;
  return structuredClone({
    ...b,
    adjustedReleases: b.releases.map(x => {
      const units = scale(s, x.month, asOf);
      const q = x.quarter;
      return { month:x.month, through:x.through, eps:q.eps/units, recurring:q.recurring/units,
        consensus:q.prior ? q.prior.eps/units : null, surprise:q.surprise===null?null:q.surprise/units };
    }),
    latest: last ?? null,
    year: tracking(rows),
    sinceListing: tracking(session),
    votes: reg ? electorate(reg, last?.index.members.length ? c.config.trading.market.passive : 0) : null,
    dailyVolume:
      last?.volume && trades.length
        ? Math.floor(trades.reduce((a, x) => a + x.volume, 0) / (window.length * c.config.trading.market.days))
        : null,
    guidance,
    pe: price && trailing.length === 4 && income > 0 ? (price * weighted) / income : null,
    yield: price && rows.length === 12 ? paid / price : null,
    book:
      price && published && published.book > 0
        ? (price * published.shares * scale(s, published.month, asOf)) / published.book
        : null,
    fundamental: v?.result.price ?? null,
    appraisal: s.valuation.appraisals.at(-1) ?? null,
    assumptions: c.config.trading,
    basis:
      'Fractional cents per common share. Conditional scenarios omit shocks and executions. Volume is matched interest with unchanged beneficial positions. Peer ranks use filed book equity.',
  });
}
