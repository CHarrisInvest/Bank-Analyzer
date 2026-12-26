import type { BusinessCase, BusinessCommand } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import type { RegionalModel } from '../regional/model';
import type { Rng } from '../core/rng';
import { businessOdds } from '../game/applications';
import { restrictionsOf } from '../game/enforcement';
import { currentConsent, deliberate, type Proposal } from '../governance/consent';
import { isParent, powers, profile, schedule } from './powers';
import { appointments, licenseExpiry } from './agency';

type Review = NonNullable<BusinessCase['relicensing']>[number];
type Filing = Extract<BusinessCommand, { action: 'relicense' }>;

// Keep the original contract immutable. A replacement document cannot
// change jurisdiction, products, producer classes, client consent or carriers.
export function terms(c: Catalog, b: BusinessCase, r: Review): Proposal {
  const p = profile(c, b.terms.line);
  return {
    kind: p.entity === 'fhc_sub' ? 'fhcActivity' : 'business',
    terms: JSON.stringify({
      id: b.id,
      relicense: r.evidence,
      original: b.signed,
      filed: r.filed,
      due: r.due,
      extended: r.extended,
    }),
    cost: r.cost * 100,
    ...(isParent(p) ? { issuer: 2 as const } : {}),
  };
}
function minute(c: Catalog, s: GameState, b: BusinessCase, r: Review) {
  const expected = JSON.stringify(terms(c, b, r));
  return s.governance.minutes.findLast(
    (m) =>
      m.month === r.filed &&
      m.accepted &&
      m.authorized &&
      !m.withdrawn &&
      JSON.stringify(m.proposal) === expected,
  );
}
/** The state license a line holds: an agency's classes, or an insurer's one for property and casualty cover. */
const licenseOf = (b: BusinessCase) =>
  b.terms.agency ?? (b.terms.insurer && { licenses: ['casualty'] as const, expires: b.terms.insurer.expires }) ??
  (b.terms.titleCompany && { licenses: ['title'] as const, expires: b.terms.titleCompany.expires });
/** An agency also needs a carrier to sell for. An insurer is one. */
const represented = (b: BusinessCase, month: number) =>
  !b.terms.agency || !!appointments(b.terms.agency, month).length;
function validEvidence(b: BusinessCase, e: Filing['evidence']) {
  const t = licenseOf(b);
  return (
    t &&
    e.state === b.jurisdiction &&
    e.licenses.length === t.licenses.length &&
    e.licenses.every((k) => t.licenses.some((x) => x === k))
  );
}
function quote(c: Catalog, b: BusinessCase, filed: number, extended: boolean) {
  return schedule(c, profile(c, b.terms.line), b.terms, filed, extended).filings.find(
    (f) => f.kind === 'license',
  );
}
export function submitLicense(c: Catalog, regional: RegionalModel | null, s: GameState, request: Filing) {
  const { month, id, evidence } = request,
    b = s.businesses.cases.find((r) => r.id === id);
  if (
    !b ||
    !licenseOf(b) ||
    b.status !== 'suspended' ||
    b.pending ||
    s.entityBooks?.pending.some((o) => o.id === id) ||
    month < licenseExpiry(b, month) ||
    !validEvidence(b, evidence) ||
    s.setup.homeState !== b.jurisdiction ||
    !represented(b, month) ||
    powers(c, regional, s, profile(c, b.terms.line)).length
  )
    return false;
  const last = b.relicensing?.at(-1);
  if (
    last &&
    (last.granted === null || (!last.granted && month < last.due + c.config.applications.reapplyMonths))
  )
    return false;
  const extended =
    restrictionsOf(c, s, month).action === 'informal' || !!s.organization.parent?.review?.order;
  const q = quote(c, b, month, extended);
  if (!q || !q.cost || evidence.expires <= q.due + 1 || !represented(b, q.due + 1))
    return false;
  const r: Review = {
    evidence,
    filed: month,
    due: q.due,
    cost: q.cost,
    extended,
    id: null,
    odds: null,
    granted: null,
    restarted: null,
  };
  const m = deliberate(c, s, terms(c, b, r), true);
  s.governance = {
    ...s.governance,
    minutes: [...s.governance.minutes, { ...m, effective: null, withdrawn: false }],
  };
  if (!m.accepted) return false;
  s.businesses = {
    ...s.businesses,
    cases: s.businesses.cases.map((o) =>
      o === b ? { ...b, relicensing: [...(b.relicensing ?? []), r] } : o,
    ),
  };
  return true;
}
export function reviewLicense(
  c: Catalog,
  regional: RegionalModel | null,
  s: GameState,
  b: BusinessCase,
  rng: Rng | null,
) {
  const r = b.relicensing?.at(-1),
    m = s.meta.monthIndex;
  if (!r || r.granted !== null) return;
  if (r.filed === m) {
    r.id = s.applications.nextId++;
    return 'replacement license filed, review due ' + r.due;
  }
  if (r.due !== m) return;
  const vote = minute(c, s, b, r);
  const valid =
    b.status === 'suspended' &&
    b.pending !== 'runoff' &&
    licenseOf(b) &&
    represented(b, m) &&
    !powers(c, regional, s, profile(c, b.terms.line)).length &&
    vote &&
    currentConsent(c, s, vote, terms(c, b, r));
  r.odds = valid ? businessOdds(c, s, 'license') : 0;
  r.granted = rng ? rng.uniform() < r.odds : r.odds > 0 && r.odds >= c.config.applications.odds.likely;
  if (r.granted && vote) vote.effective = m;
  return r.granted ? 'replacement license granted, explicit restart required' : 'replacement license refused';
}
export function invalidLicenses(c: Catalog, s: GameState, b: BusinessCase, next: number, ids: Set<number>) {
  let expiry = licenseOf(b)?.expires ?? 0;
  for (const r of b.relicensing ?? []) {
    const q = quote(c, b, r.filed, r.extended),
      vote = minute(c, s, b, r);
    if (
      !validEvidence(b, r.evidence) ||
      b.effective === null ||
      r.filed <= b.effective ||
      r.filed < expiry ||
      r.filed > next ||
      !q ||
      q.due !== r.due ||
      q.cost !== r.cost ||
      r.evidence.expires <= r.due + 1 ||
      !vote ||
      vote.effective !== (r.granted ? r.due : null) ||
      (r.id === null) !== (r.filed === next) ||
      (r.id !== null && (r.id >= s.applications.nextId || ids.has(r.id))) ||
      (r.granted === null) !== r.due >= next ||
      (r.odds === null) !== (r.granted === null) ||
      (r.granted && !r.odds) ||
      (r.restarted !== null &&
        (!r.granted ||
          r.restarted <= r.due ||
          r.restarted >= next ||
          r.restarted >= r.evidence.expires ||
          !s.governance.minutes.some(
            (m) =>
              m.month === r.restarted &&
              m.effective === r.restarted &&
              m.accepted &&
              !m.withdrawn &&
              m.proposal.terms === JSON.stringify({ id: b.id, terms: b.terms, jurisdiction: b.jurisdiction }),
          )))
    )
      return true;
    if (r.id !== null) ids.add(r.id);
    expiry = r.granted ? r.evidence.expires : r.due + c.config.applications.reapplyMonths;
  }
  const latest = b.relicensing?.at(-1);
  return !!latest && b.status === 'effective' && latest.restarted === null;
}
export function discharged(s: GameState, b: BusinessCase, month: number) {
  if(b.terms.syndication&&b.status==='runoff'){
    const d=s.entityBooks?.syndications?.find(x=>x.id===b.id);
    return d?d.completed!==undefined&&d.completed<month:b.effective!==null&&b.effective<month;
  }
  if(b.terms.underwriter&&b.status==='runoff'){
    const d=s.entityBooks?.underwriters?.find(x=>x.id===b.id);
    return d?d.completed!==undefined&&d.completed<month:b.effective!==null&&b.effective<month;
  }
  if(b.terms.insurer&&b.status==='runoff'){
    const d=s.entityBooks?.insurers?.find(x=>x.id===b.id);
    return d?d.completed!==undefined&&d.completed<month:b.effective!==null&&b.effective<month;
  }
  if(b.terms.community&&b.status==='runoff'){
    const d=s.entityBooks?.communities?.find(x=>x.id===b.id);
    return d?d.completed!==undefined&&d.completed<month:b.effective!==null&&b.effective<month;
  }
  if(b.terms.titleCompany&&b.status==='runoff'){
    const d=s.entityBooks?.titleCompanies?.find(x=>x.id===b.id);
    return d?d.completed!==undefined&&d.completed<month:b.effective!==null&&b.effective<month;
  }
  if(b.terms.dataServices&&b.status==='runoff'){
    const d=s.entityBooks?.dataServices?.find(x=>x.id===b.id);
    return d?d.completed!==undefined&&d.completed<month:b.effective!==null&&b.effective<month;
  }
  if(b.terms.swap&&b.status==='runoff'){
    const d=s.entityBooks?.swaps?.find(x=>x.id===b.id);
    return d?d.completed!==undefined&&d.completed<month:b.effective!==null&&b.effective<month;
  }
  if(b.terms.arranger&&b.status==='runoff'){
    const d=s.entityBooks?.trusts?.find(x=>x.id===b.id);
    return d?d.completed!==undefined&&d.completed<month:b.effective!==null&&b.effective<month;
  }
  if (b.terms.lease && b.status === 'runoff') {
    const desk = s.entityBooks?.leases?.find(d=>d.id===b.id);
    // An uncommitted mandate cannot accrue obligations or a desk close.
    if(!desk&&!s.entityBooks?.children.some(x=>x.scope===b.id&&x.committed!==null))return b.effective!==null&&b.effective<month;
    const close = desk?.completed;
    return close !== undefined && close < month;
  }
  if ((!b.terms.merchant&&!b.terms.agency&&!b.terms.ndfi&&!b.terms.abl&&!b.terms.warehouse&&!b.terms.correspondent) || b.status !== 'runoff') return false;
  const desk = s.entityBooks?.services?.desks.find((d) => d.id === b.id);
  return !!desk?.completed && desk.completed < month;
}
