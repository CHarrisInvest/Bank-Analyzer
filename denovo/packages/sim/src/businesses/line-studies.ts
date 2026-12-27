/**
 * What each way into a line of business must reach to cover its costs, before it is launched: the line's own study, on the
 * terms the game proposes for that way (`proposed-terms.ts`), put in one shape for every line. No figure is reckoned here:
 * each comes from the study of its family, which works the engine's own month. A read model: nothing is drawn or kept.
 */
import { bankingLine, equipmentLines, launchForm, serviceRoutes, type AuthorityProfile, type BusinessCase, type BusinessTerms, type TreasuryModule, type TrustModule } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { totalAssets } from '../bank/measures';
import type { GameState } from '../game/state';
import type { MarketModel } from '../markets/model';
import { MONTHS_PER_YEAR as YEAR } from '../core/time';
import { economics as studyPool } from './abs-economics';
import { studyIssues, studyMandates } from './capital-markets-economics';
import { holderOf } from './community';
import { studyCommunity } from './community-economics';
import { ownerFree } from './data-services';
import { servicesQuote } from './data-services-economics';
import { templateQuote } from './economics';
import { studyInsurer } from './insurer-economics';
import { firstCapital, issueRoom, issuesCounted, takeable, type IssueRoom, type IssuesCounted } from './issue-room';
import { kept } from './kept';
import { leaseQuote } from './lease-economics';
import { mortgageQuote } from './mortgage-economics';
import { exposure, isParent } from './powers';
import { proposedTerms } from './proposed-terms';
import { sweep as studySba } from './sba-economics';
import { servicingQuote } from './servicing-economics';
import { study as studySwaps } from './swap-economics';
import { study as studySyndications } from './syndication-economics';
import { studyTitleCompany } from './title-company-economics';
import { moduleStudy } from './treasury-economics';

type Mode = BusinessTerms['route']['mode'];
/** What a volume is counted in, by family (`measures` in `ui/businesses.json`). */
export const MEASURES = ['customers', 'moduleCustomers', 'cardAccounts', 'merchants', 'programAccounts', 'fundLines', 'collateralLines', 'warehouseLines', 'banks', 'homeLoans', 'servicedLoans', 'guaranteedLoans', 'leases', 'poolSales',
  'clientAssets', 'departmentAssets', 'premiums', 'swaps', 'ledCredits', 'bondIssues', 'mandates', 'policies', 'communityFunds', 'communityLoans', 'communityDeposits', 'closings', 'hostedAccounts'] as const;
export type Measure = (typeof MEASURES)[number];

/** A volume and the money it stands for, cents. A count is missing where the line's volume is money itself, and the money where there is none behind the count. */
export interface Volume { readonly count: number | null; readonly cents: number | null }
export interface Reach {
  /** Where its income first covers its costs; null where no volume it can carry does. */
  readonly breakEven: Volume | null;
  /** The most the people on these terms can carry. */
  readonly most: Volume;
  /** What this bank could bring it today, where the study knows the bank's capital and cash; null where it does not ask. */
  readonly here: Volume | null;
}
export interface WayStudy {
  readonly mode: Mode;
  readonly measure: Measure;
  readonly usual: Reach;
  readonly adverse: Reach;
  /** Whether a part of the bank's common costs is in it. The other studies count what the line itself spends. */
  readonly common: boolean;
  /** For a desk that buys whole issues: what its signer's capital carries beside the sizes clients bring. What it could be brought counts only the work it could take. */
  readonly issues?: IssueRoom;
  /** What such a study counts in. */
  readonly counted?: IssuesCounted;
}

/** One place on a curve of any of the studies made with `sweep`. */
interface Curve { readonly price: string; readonly cost: number; readonly first: number | null; readonly capacity: number }
const volume = (count: number | null, each: number | null): Volume => ({ count, cents: count === null || each === null ? null : Math.round(count * each) });
const reach = (first: number | null, most: number, each: number | null, here: number | null = null): Reach =>
  ({ breakEven: first === null ? null : volume(first, each), most: volume(most, each), here: here === null ? null : volume(here, each) });
/** The curve at standard prices, in ordinary times and in the study's adverse case. */
function fromCurves(mode: Mode, measure: Measure, curves: readonly Curve[], each: number | null): WayStudy {
  const [usual, adverse] = [false, true].map((stress) => {
    const curve = curves.find((x) => x.price === 'standard' && x.cost > 1 === stress);
    if (!curve) throw Error('No standard curve');
    return reach(curve.first, curve.capacity, each);
  }) as [Reach, Reach];
  return { mode, measure, usual, adverse, common: false };
}
export const middle = <T>(xs: readonly T[]): T => xs[Math.floor(xs.length / 2)] as T;
const both = (f: (stress: boolean) => Reach): { usual: Reach; adverse: Reach } => ({ usual: f(false), adverse: f(true) });

export const POOLED: Readonly<Record<string, Measure>> = { treasury: 'customers', cards: 'cardAccounts', merchant: 'merchants', programs: 'programAccounts', ndfi: 'fundLines', abl: 'collateralLines', warehouse: 'warehouseLines', correspondent: 'banks', wealth: 'clientAssets', insurance: 'premiums' };
/** The money behind one of a pooled desk's customers, cents. */
export const eachOf = (c: Catalog, line: string, t: BusinessTerms): number | null => t.ndfi?.limit ?? t.abl?.limit ?? t.warehouse?.limit ?? (['merchant', 'wealth', 'insurance'].includes(serviceRoutes[line] ?? '') ? c.config.service.pools[serviceRoutes[line] as 'wealth'].unit * 100 : null);

/** What the bank, or the holding company of a line that is its own, has free today, cents; nothing of any where it has not closed a month yet. */
export function resources(c: Catalog, s: GameState, p: Pick<AuthorityProfile, 'entity'> & AuthorityProfile) {
  const capital = s.bank.capital, well = c.config.capital.pca.find((x) => x.category === 'wellCapitalized')?.total ?? 0, own = isParent(p) ? ownerFree(c, s) : null;
  const total = capital?.totalCapital ?? 0, headroom = Math.max(0, Math.floor(total - well * (capital?.riskWeightedAssets ?? 0)));
  return { capital: own ?? total, cash: own ?? Math.max(0, s.summaries.at(-1)?.cash ?? 0), headroom: own ?? headroom, assets: totalAssets(c, s.bank.ledger.balances) };
}

/** The study of a line entered this way, on these terms. Null where nobody can tell: a purchase has no seller, and no county market says how many change insurer. */
function studyWay(c: Catalog, s: GameState, markets: MarketModel | null, p: AuthorityProfile, t: BusinessTerms, given = false, capital?: number): WayStudy | null {
  const { line, route } = t, { mode } = route, q = c.config, setup = exposure(route), rates = s.rates, own = mode === 'partner' ? 'partner' as const : 'build' as const;
  if (mode === 'buy') return null;
  const producers = 'producers' in route ? route.producers : 1, share = mode === 'partner' ? route.bankShare : undefined;
  // The line as it would stand once it is open, with no month of its own behind it.
  const month = s.meta.monthIndex, bank = resources(c, s, p);
  const b: BusinessCase = { id: 0, terms: t, jurisdiction: s.setup.homeState, vote: false, signed: month, consent: month, filed: month, earliest: month, effective: month, reviews: [], extended: false, status: 'effective', pending: null };
  const way = (measure: Measure, f: (stress: boolean) => Reach, common = false): WayStudy => ({ mode, measure, ...both(f), common });
  if (p.addonOf) {
    if (['trust', 'custody'].includes(p.addonOf)) {
      const [quote] = templateQuote(c, s, { id: 'trust', modes: [own] }, markets, line === 'institutional' ? ['custody', 'institutional'] : [line as TrustModule]) ?? [];
      // The department and the service together: apart from it the service has neither people nor clients.
      return quote ? fromCurves(mode, 'departmentAssets', quote.curves, q.trust.team.unit * 100) : null;
    }
    const pool = q.service.pools.treasury, capacity = mode === 'partner' ? pool.minimum * pool.capacity : producers * pool.capacity;
    return way('moduleCustomers', (stress) => { const x = moduleStudy(c, line as TreasuryModule, { share: share ?? 1, capacity }, stress); return reach(x.first, x.capacity, null); });
  }
  const pool = serviceRoutes[line];
  if (pool) {
    // A team hired away works at the costs of one the bank hires itself.
    const [quote] = templateQuote(c, s, { id: line, modes: [own] }, markets, undefined, given ? t : undefined) ?? [];
    return quote ? fromCurves(mode, POOLED[pool] ?? 'customers', quote.curves, eachOf(c, line, t)) : null;
  }
  if (equipmentLines.includes(line)) {
    const quote = leaseQuote(c, s, b, undefined)?.methods[0];
    return quote ? fromCurves(mode, 'leases', quote.curves, Number(t.lease?.ticket)) : null;
  }
  if (t.mortgage) {
    const curves = mortgageQuote(c, s, b)?.curves ?? [];
    return way('homeLoans', (stress) => { const x = curves.find((y) => y.margin === q.mortgage.prices[1] && y.stress === stress); if (!x) throw Error('No study'); return reach(x.crossings.find((k) => k.after >= 0)?.n ?? null, x.limit, q.mortgage.ticket); }, true);
  }
  if (t.servicing) {
    const curves = servicingQuote(q.servicing, b);
    return way('servicedLoans', (stress) => { const x = curves.find((y) => y.price === q.servicing.prices[1] && y.stress === stress); if (!x) throw Error('No study'); return reach(x.crossings.find((k) => k.after >= 0)?.n ?? null, x.capacity, q.servicing.ticket); }, true);
  }
  if (line === 'sba') {
    const curves = studySba(c, b), sold = middle(q.sba.shares);
    return way('guaranteedLoans', (stress) => { const x = curves.find((y) => y.price === q.sba.prices[1] && y.share === sold && y.fee === q.sba.minimum && y.stress === stress); if (!x) throw Error('No study'); return reach(x.crossings.find((k) => k.after >= 0)?.n ?? null, x.capacity, q.sba.ticket); }, true);
  }
  if (t.arranger) {
    const { study, capacity } = q.securitization, most = producers * capacity;
    // What a sale of a pool earns does not turn on what the desk cost to set up.
    return way('poolSales', (stress) => kept(q, 'securitization', [most, share ?? 1, stress], () => {
      const x = studyPool(q.securitization, 'auto', middle(study.coupon), stress ? q.securitization.stress : 1, { cash: Infinity, capital: Infinity, setup, shared: 0, collateral: Infinity, physical: most, policy: most }, { paths: false, ...(share === undefined ? {} : { share }) });
      const at = x.crossings.find((k) => k.hi.net >= 0 && k.hi.amount <= most)?.hi.amount ?? null;
      return { breakEven: at === null ? null : { count: null, cents: at }, most: { count: null, cents: most }, here: null };
    }));
  }
  if (t.swap) {
    const { study } = q.swaps, ticket = Number(middle(study.tickets));
    return way('swaps', (stress) => {
      const x = studySwaps(c, { ...bank, capital: bank.headroom, shared: 0, setup, eligible: Math.floor(study.demand * bank.assets) }, { staff: producers, ticket, fee: middle(study.fees), ask: middle(study.costs), stress: stress ? q.swaps.stress : 1, ...(share === undefined ? {} : { share }) }, rates);
      return reach(x.crossings.find((k) => k.to.annual >= 0)?.to.count ?? null, Math.min(x.bounds.physical, x.bounds.annualCapacity), ticket, x.available);
    });
  }
  if (t.syndication) {
    const { study, hold, fees } = q.syndications;
    const at = (ticket: number, stress: boolean) => studySyndications(c, { capital: bank.capital, house: 1, cash: bank.cash, headroom: bank.headroom, shared: 0, setup }, { ticket, fee: fees[1], credits: middle(study.credits), staff: producers, hold: hold.standard, stress, ...(share === undefined ? {} : { share }) });
    // The study's middle credit, or where this bank could not lead that, one it can.
    const ticket = [middle(study.tickets), ...study.tickets].find((x) => at(x, false).terms.led) ?? middle(study.tickets);
    return way('ledCredits', (stress) => { const x = at(ticket, stress); return reach(x.first, x.physical, x.placed, x.available); });
  }
  if (t.underwriter) {
    const banking = line === bankingLine, figures = banking ? q.investmentBank : q.capitalMarkets;
    const own = { capital: bank.capital, cash: bank.cash, headroom: bank.headroom, shared: 0, setup, funding: isParent(p) ? 0 : rates.sofr, rates };
    const part = share === undefined ? {} : { share }, { study } = figures;
    const company = p.entity !== 'bank', issues = issueRoom(c, t, company ? (capital ?? firstCapital(c, s, p, t).amount) : bank.capital, company);
    const counted = issuesCounted(c, t, middle(q.capitalMarkets.study.tickets), issues.capital - (company ? setup : 0), company);
    return { issues, counted, ...way(banking ? 'mandates' : 'bondIssues', (stress) => kept(q, 'underwriting', [line, producers, share ?? 1, stress, own, issues.carries], () => {
      const x = banking ? studyMandates(c, own, { mandates: middle(q.investmentBank.study.mandates), fees: middle(q.investmentBank.study.fees), unsold: middle(study.unsold), bankers: producers, stress, ...part })
        : studyIssues(c, own, { ticket: middle(q.capitalMarkets.study.tickets), spread: middle(q.capitalMarkets.study.spreads), unsold: middle(study.unsold), bankers: producers, stress, ...part });
      const each = banking ? x.unit.fee : middle(q.capitalMarkets.study.tickets) * (share ?? 1), taken = takeable(c, t, issues, x.bounds.demand, x.unit.held.reduce((sum, one) => sum + one, 0) / each);
      return { ...reach(x.first, x.bounds.team, each), here: volume(Math.min(x.bounds.team, taken.count), banking ? each : taken.each) };
    })) };
  }
  if (t.insurer) {
    const changing = s.entityBooks?.services?.markets.find((market) => market.pool === 'insurance')?.rate ?? Number(markets?.assets.loanTam.meta.fees.find((f) => f.id === 'insurance')?.switchRate) / YEAR;
    if (!Number.isFinite(changing)) return null;
    const { study } = q.insurer;
    return way('policies', (stress) => kept(q, 'insurer.way', [rates, changing, setup, producers, share ?? 1, stress, bank.headroom], () => {
      const x = studyInsurer(c, { cash: bank.cash, headroom: bank.headroom, shared: 0, setup, changing: YEAR * changing, rates }, { price: 'standard', volume: 1, storms: middle(study.storms) as [number, number], teams: producers, stress, ...(share === undefined ? {} : { share }) });
      const each = x.unit.premium;
      return reach(x.first, x.bounds.team, each, x.available);
    }));
  }
  if (t.community) {
    const { study, loan, team } = q.community;
    // A corporation may hold no share of a fund (`community.ts`): its size is counted in loans, as many of the usual size as its people look after.
    if (holderOf(line) !== 'bank') {
      const most = Math.floor(producers * team.span * (loan.sizes.reduce((n, size) => n + size, 0) / loan.sizes.length));
      return way('communityLoans', (stress) => kept(q, 'community.loans', [bank.assets, share ?? 1, most, stress, rates], () => {
        const { breakEven } = studyCommunity(c, { assets: bank.assets, shared: 0, setup, rates }, { price: middle(study.prices), volume: middle(study.volumes), partner: share !== undefined, stress }).loans;
        return { breakEven: breakEven === null || breakEven > most ? null : { count: null, cents: breakEven }, most: { count: null, cents: most }, here: null };
      }));
    }
    return way('communityFunds', (stress) => kept(q, 'community', [bank.assets, setup, share ?? 1, stress, rates], () => {
      const x = studyCommunity(c, { assets: bank.assets, shared: 0, setup, rates }, { price: middle(study.prices), volume: middle(study.volumes), partner: share !== undefined, stress }), money = (cents: number): Volume => ({ count: null, cents });
      return { breakEven: x.breakEven === null || x.breakEven > x.bounds.team ? null : money(x.breakEven), most: money(Math.floor(x.bounds.team)), here: money(x.available) };
    }));
  }
  if (t.titleCompany) {
    const { study, files } = q.titleCompany;
    return way('closings', (stress) => {
      const x = studyTitleCompany(c, { shared: 0, setup, cash: bank.cash }, { files: Math.min(middle(study.files), share === undefined ? producers * files : q.titleCompany.partner), refi: study.refi[0] ?? 0, price: 'standard', sells: !!t.titleCompany?.insurer, stress, ...(share === undefined ? {} : { share }) });
      // The company hires closers as its files ask for them.
      return reach(x.breakEven, share === undefined ? study.most : q.titleCompany.partner, q.mortgage.ticket);
    });
  }
  if (t.dataServices) {
    const { cases } = servicesQuote({ catalog: c, markets }, s, b), most = q.dataServices.study.steps * q.dataServices.platform.accounts;
    return way('hostedAccounts', (stress) => { const x = cases.find((y) => y.x.price === middle(q.dataServices.study.prices) && y.x.stress === stress); if (!x) throw Error('No study'); return reach(x.first, most, null, x.reached); });
  }
  throw Error('No study of ' + line);
}

/**
 * What each way into a line must reach, on the terms proposed for it this month: usual and adverse. A way with no study is left out.
 * On terms a launch gives, that way alone, and on those: its team up to `studiedTeam` of `ui/launch-fields.json`, the bank's share, what it costs to set up, and
 * the price and size its agreement names. What a study does not ask of an agreement (a schedule, a mix of products) it takes as usual.
 */
export function lineStudies(c: Catalog, s: GameState, markets: MarketModel | null, p: AuthorityProfile, given?: BusinessTerms, capital?: number): WayStudy[] {
  if (given) {
    const { route } = given, terms = 'producers' in route && route.producers > launchForm.studiedTeam ? { ...given, route: { ...route, producers: launchForm.studiedTeam } } : given;
    const study = studyWay(c, s, markets, p, terms, true, capital);
    return study ? [study] : [];
  }
  return p.modes.flatMap((mode) => {
    const proposed = proposedTerms(c, s, p, mode), study = proposed && studyWay(c, s, markets, p, proposed.terms);
    return study ? [study] : [];
  });
}
