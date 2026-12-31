/**
 * A company that closes the bank's home loans, with or without a title insurer's policies, as its own page shows it (12 §3, row 38;
 * Stage 35, E11): the terms it works on and why an order is not open, the states its files may come from and the license of each, and
 * its months beside each other. Its fees, claims and what a usual one comes to are on the view of the businesses (`titleCompanyView`).
 * Every figure is the company's own record. Reads alone: nothing in the month reads this file, and nothing of it is saved. Money in cents.
 */
import type { BusinessCase, BusinessTerms, ClosingPrice, ControlMode, TitleCompanyPolicy } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { MONTHS_PER_YEAR } from '../core/time';
import type { GameState } from '../game/state';
import type { MarketModel } from '../markets/model';
import type { RegionalModel } from '../regional/model';
import { companyLicense, ownerMoney, type CompanyLicense, type OwnerMoney } from './company-license';
import { closersOf, dueOf, handedTo, licenseBar, priceOf, resultOf, stateFee, taken, wouldStop, type Close } from './title-company';
import { chosen, sum, type Channel, type Pair } from './title-company-book';
import { perFile } from './title-company-economics';

const KEPT_MONTHS = 2 * MONTHS_PER_YEAR;
export interface ClosingMonth {
  readonly month: number;
  /** Why it took no new file, in the engine's word; empty where it was open. */
  readonly reason: string;
  /** Files by kind: homes bought, and loans refinanced. */
  readonly opened: Pair;
  readonly closed: Pair;
  readonly cancelled: Pair;
  readonly open: number;
  /** Files its people had no room for. */
  readonly outside: number;
  readonly room: number;
  readonly closers: number;
  readonly fees: number;
  /** Premiums borrowers paid for policies, the company's part of them, what was sent to the title insurer and what is held for it at the month's end. */
  readonly premium: number;
  readonly commission: number;
  readonly remitted: number;
  readonly held: number;
  /** Closings that went wrong, null in a month that counts their average; the company's part of them and the title insurer's; and what was paid on older ones. */
  readonly mistakes: number | null;
  readonly incurred: number;
  readonly insured: number;
  readonly claimsPaid: number;
  readonly people: number;
  readonly office: number;
  readonly files: number;
  readonly partner: number;
  readonly result: number;
  readonly unpaid: number;
}
export interface ClosingPlace {
  readonly state: string;
  /** The part of the bank's home lending that is there. */
  readonly share: number;
  readonly home: boolean;
  /** Whether it may take files there in the coming month, and until when its license runs. */
  readonly works: boolean;
  readonly expires: number | null;
  /** The last filing there: when it is answered, and the answer. */
  readonly filed: { readonly due: number; readonly granted: boolean | null; readonly again: number } | null;
  /** Why no license can be filed for there now; null where one can. */
  readonly why: string | null;
}
export interface ClosingView {
  readonly family: 'title';
  readonly id: number;
  readonly line: string;
  /** It sells the policies of a title insurer. */
  readonly sells: boolean;
  readonly partner: boolean;
  readonly stage: 'open' | 'stopped' | 'closing' | 'over';
  readonly closed: string | null;
  readonly policy: TitleCompanyPolicy;
  readonly handed: Readonly<Record<ControlMode, TitleCompanyPolicy>>;
  /** The most closers its launch was signed for, those at work, and those its files of late call for. */
  readonly most: number;
  readonly seats: number;
  readonly calls: number;
  /** What keeps those hired from starting. */
  readonly held: 'stopped' | 'freeze' | null;
  /** The fee in force in the coming month: a rule may ask more than the player. */
  readonly price: ClosingPrice;
  /** What a file leaves at each fee, a home bought and a loan refinanced in equal parts, after its search, papers and the average of its mistakes. */
  readonly leaves: Readonly<Record<ClosingPrice, number>>;
  /** The part of the bank's borrowers who take the company, by how they came to the bank, at each fee and before the player's bound. */
  readonly reach: readonly { readonly channel: Channel; readonly parts: Readonly<Record<ClosingPrice, number>> }[];
  readonly places: readonly ClosingPlace[];
  readonly license: CompanyLicense;
  /** What filing for a license in another state would cost now, cents. */
  readonly stateFee: number;
  /** Another order signed this month that terms may not undo: the money the company is to be sent, lent or to send home. */
  readonly stands: 'capitalize' | 'commit' | 'advance' | 'distribute' | null;
  readonly owner: OwnerMoney;
  /** The oldest first: as many as two years. */
  readonly months: readonly ClosingMonth[];
}
const byPrice = <T,>(f: (price: ClosingPrice) => T): Record<ClosingPrice, T> => ({ discount: f('discount'), standard: f('standard'), premium: f('premium') });
const monthOf = (h: Close): ClosingMonth => ({
  month: h.month, reason: h.reason, opened: h.opened, closed: h.closed, cancelled: h.cancelled, open: sum(h.open), outside: h.outside, room: h.room, closers: h.seats, fees: h.fees, premium: h.premium, commission: h.commission,
  remitted: h.remitted, held: h.held, mistakes: h.mistakes, incurred: h.incurred, insured: h.insured, claimsPaid: h.claimsPaid, people: h.payroll, office: h.fixed + h.filing, files: h.files, partner: h.partner, result: resultOf(h), unpaid: h.unpaid,
});

/** Null until its setup is paid. */
export function titleDetail(c: Catalog, s: GameState, b: BusinessCase, _: MarketModel | null, regional: RegionalModel | null): ClosingView | null {
  const d = s.entityBooks?.titleCompanies?.find((x) => x.id === b.id), t = b.terms.titleCompany;
  if (!d || !t) return null;
  const month = s.meta.monthIndex, { route } = b.terms, partner = route.mode === 'partner', mode = (to: ControlMode) => handedTo(c, s, d, to), closing = d.exit !== undefined || b.status === 'runoff';
  const license = companyLicense(c, regional, s, b, closing), sells = !!t.insurer, share = route.mode === 'partner' ? { share: route.bankShare } : {};
  return {
    family: 'title', id: b.id, line: b.terms.line, sells, partner, stage: d.completed !== undefined ? 'over' : closing ? 'closing' : b.status === 'suspended' ? 'stopped' : 'open',
    closed: taken(s, d), policy: { ...d.policy }, handed: { manual: mode('manual'), policy: mode('policy'), delegated: mode('delegated') }, most: 'producers' in route ? route.producers : 1, seats: d.seats,
    held: b.status !== 'effective' || wouldStop(c, s, b.id) ? 'stopped' : !partner && s.settings.modes.staffing !== 'delegated' && s.settings.staffing.hiringFreeze ? 'freeze' : null,
    calls: closersOf(c, { ...d.policy, mode: 'policy' }, d.seats, d.history, b.status !== 'effective'), price: priceOf(c, d.policy, d.history),
    leaves: byPrice((price) => perFile(c, { files: 1, refi: 0.5, price, sells, stress: false, ...share })),
    reach: (['retail', 'direct', 'broker', 'correspondent'] as const).map((channel) => ({ channel, parts: byPrice((price) => chosen(c.config, channel, price, 1)) })),
    places: d.places.map(({ state, share: part }) => {
      const home = state === b.jurisdiction, last = d.licenses.findLast((x) => x.state === state), held = d.licenses.findLast((x) => x.state === state && x.granted && month < Number(x.expires)), expires = home ? license.expires : (held?.expires ?? null);
      return {
        state, share: part, home, works: home ? month < license.expires : !!held && month >= held.due, expires, why: taken(s, d) ?? licenseBar(c, s, d, state),
        filed: home ? null : last ? { due: last.due, granted: last.granted, again: last.due + c.config.applications.reapplyMonths } : null,
      };
    }),
    license, stateFee: stateFee(c, month), stands: s.entityBooks?.pending.find((o) => o.id === b.id)?.action ?? null, owner: ownerMoney(c, regional, s, b, dueOf(s, b.id, month)), months: d.history.slice(-KEPT_MONTHS).map(monthOf),
  };
}

export interface ClosingTeam {
  readonly family: 'title';
  readonly people: number;
  /** Files they can open in a month at full pace. */
  readonly files: number;
  readonly payroll: number;
  readonly running: number;
  readonly search: number;
  readonly papers: number;
}
export function titleTeam(c: Catalog, { route }: BusinessTerms): ClosingTeam {
  const q = c.config.titleCompany, partner = route.mode === 'partner', closers = partner || !('producers' in route) ? 0 : route.producers;
  return { family: 'title', people: closers, files: partner ? q.partner : closers * q.files, payroll: closers * Math.round(q.salary * c.config.staffing.pay.loading / MONTHS_PER_YEAR), running: (partner ? q.platform.partner : q.platform.own) + q.review, search: q.search, papers: q.closing };
}
