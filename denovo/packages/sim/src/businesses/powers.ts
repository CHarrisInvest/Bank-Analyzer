import { issuingDesk } from './card-desks';
import { interrupted } from '../shocks/interrupted';
import {bankingLine,brokerProgram} from '@denovo/config';
import { CHARTERS, type AuthorityProfile, type BusinessCase, type BusinessTerms } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { cashBalance, ledgerBalance } from '../bank/bank';
import { parentCatalog } from '../corporate/books';
import { fhcEligibility, insuredStanding, STANDING_LOST, subsidiaryBar } from '../corporate/organization';
import { restrictionsOf } from '../game/enforcement';
import { needsBusinessReview } from '../game/plan';
import type { GameState } from '../game/state';
import type { RegionalModel } from '../regional/model';

export function profile(catalog: Catalog, line: string) {
  const p = catalog.config.authority.profiles.find(p => p.id === line);
  if (!p) throw Error('Unknown business scope');
  return p;
}

// 08 §1 makes HSA custody an add-on to the bank's savings business.
// It needs neither a trust department nor another service mandate.
export function shortLaunch(p:AuthorityProfile){
  return !!p.addonOf||p.id==='hsa_custodian';
}

export function isParent(p: AuthorityProfile) {
  return p.entity === 'bhc_sub' || p.entity === 'fhc_sub';
}

export function commercialCards(state:GameState){
 const d=issuingDesk(state.entityBooks?.services?.desks);
 const h=d?.history.at(-1);
 return h?.authority&&h.operational&&!!d&&!interrupted(state, d.id)&&state.businesses.cases.some(b=>b.id===d?.id&&b.status==='effective'&&!b.pending)
   ?h.issuing?.books[1]?.active??0:0;
}
export function powers(catalog: Catalog, regional: RegionalModel | null, state: GameState, p: AuthorityProfile, mode?: BusinessTerms['route']['mode']) {
  const month = state.meta.monthIndex;
  const bars: string[] = [];
  const { charter, homeCounty } = state.setup;
  if (!CHARTERS.includes(charter)) bars.push('Missing charter');
  if (!state.plan && needsBusinessReview(catalog, month, shortLaunch(p))) bars.push('Missing approved plan');
  if (!state.bank.capital) bars.push('Await capital close');
  const bar = restrictionsOf(catalog, state, month).activitiesBarredBy;
  if (bar) bars.push(bar);
  const restrictedDeal = mode === 'buy' && state.organization.fhcSince !== null;
  if (isParent(p) || restrictedDeal) {
    const reason = subsidiaryBar(catalog, state, restrictedDeal || p.entity === 'fhc_sub');
    if (reason) bars.push(reason);
  }
  if (p.entity === 'financial_sub' && (charter !== 'national' ||
    !fhcEligibility(insuredStanding(catalog, state, month), state.organization.parent).eligible))
    bars.push('National charter and capital, management and CRA clearance required');
  if (p.power === 'smallPlace') {
    // Fixed opening evidence travels with the engine, also in a bounded forecast.
    const population = homeCounty === null ? undefined : regional?.start.population[homeCounty];
    if (charter !== 'national' || !population || population < 0 || population >= catalog.config.authority.smallPlaceExclusive)
      bars.push('National small-place power not evidenced by opening county proxy');
  }
  if ((p.id==='privateBanking'||p.id==='networking'||p.power !== 'ordinary' || p.id==='mortgageOffice'||p.id==='servicingOffice') && !Object.hasOwn(catalog.config.states.foreclosure, state.setup.homeState))
    bars.push('Missing home jurisdiction');
  if(p.id==='integratedPayables'&&!commercialCards(state))bars.push('Requires active commercial cards');
  if (p.addonOf && !state.businesses.cases.some(c => c.terms.line === p.addonOf && c.status === 'effective' && !c.pending))
    bars.push('Requires active ' + p.addonOf);
  return bars;
}

/**
 * What `powers` says of a financial holding company that has lost its standing: the loss itself, and the cause of it
 * where money for its insurer's policyholders goes in all the same. Of the bars on the bank only a formal agreement is
 * such a cause (the owner, 24 December 2026). A consent order is none, nor is a bank that is undercapitalized or worse,
 * whichever of the two is named; a bank that has only slipped to adequately capitalized has no bar of its own.
 */
export function standingBars(catalog: Catalog, state: GameState) {
  const bar = restrictionsOf(catalog, state, state.meta.monthIndex).activitiesBarredBy;
  return state.organization.fhcSince === null || fhcEligibility(insuredStanding(catalog, state, state.meta.monthIndex), state.organization.parent).eligible && state.organization.restrictedSince === null ? [] : [STANDING_LOST, ...(bar === 'formal' ? [bar] : [])];
}

const isRegistered=(p:AuthorityProfile)=>p.power==='registered'||p.power==='advisory';
export function schedule(catalog: Catalog, p: AuthorityProfile, terms: BusinessTerms, filed: number, extended: boolean) {
  const cfg = catalog.config.authority;
  const extra = extended ? catalog.config.applications.odds.informal.months : 0;
  const filings: Pick<BusinessCase['reviews'][number], 'kind'|'due'|'cost'>[] = [];
  if (needsBusinessReview(catalog, filed, shortLaunch(p)))
    filings.push({ kind: 'plan', due: filed + Math.min(3, cfg.planMonths + extra), cost: catalog.config.applications.kinds.planAmendment.cost });
  if (isParent(p) && !p.addonOf)
    filings.push({ kind: 'notice', due: filed + Math.min(3, cfg.noticeMonths + extra), cost: 0 });
  if (p.power === 'fiduciary'){
    const q=catalog.config.trust;
    filings.push({kind:'powers',due:filed+(extended?q.extended:q.review),cost:q.filing});
  } else if(terms.agency){
    const classes=terms.agency.licenses.filter(l=>l!=='contract');
    if(classes.length)filings.push({kind:'license',due:filed+cfg.licenseMonths+extra,cost:catalog.config.agency.filing*classes.length});
  } else if (terms.insurer) {
    // The state looks at a new insurer longer than at an agency: its plan, its actuary's opinion and its officers.
    filings.push({kind:'license',due:filed+catalog.config.insurer.license.months+extra,cost:catalog.config.insurer.license.filing/100});
  } else if (terms.titleCompany) {
    // Its home state's license (12 §3, row 38). Other states are filed for once it works.
    filings.push({kind:'license',due:filed+catalog.config.titleCompany.state.months+extra,cost:catalog.config.titleCompany.state.filing/100});
  } else if (terms.line === bankingLine) {
    // A broker-dealer of its own (12 §3, row 32), registered like the group's other one (row 27).
    filings.push({kind:'license',due:filed+cfg.licenseMonths+extra,cost:0});
    filings.push({kind:'finra',due:filed+catalog.config.dealer.membership+extra,cost:catalog.config.dealer.filing/100});
  } else if (terms.underwriter) {
    // The bank's department and the holding company's subsidiary register alike, as municipal securities dealers (12 §3, row 33).
    filings.push({kind:'license',due:filed+catalog.config.capitalMarkets.registration+extra,cost:catalog.config.capitalMarkets.filing/100});
  } else if (terms.wealth?.dealer) {
    filings.push({kind:'license',due:filed+cfg.licenseMonths+extra,cost:0});
    filings.push({kind:'finra',due:filed+catalog.config.dealer.membership+extra,cost:catalog.config.dealer.filing/100});
  } else if (terms.wealth && isRegistered(p))
    filings.push({kind:'license',due:filed+catalog.config.wealth.registration+extra,cost:0});
  else if (p.power !== 'ordinary')
    filings.push({ kind: 'license', due: filed + cfg.licenseMonths + extra, cost: 0 });
  if(brokerProgram(terms.wealth)?.annuity)
    filings.push({kind:'license',due:filed+catalog.config.brokerage.license+extra,cost:0});
  if(terms.servicing){
    const q=catalog.config.servicing;
    if(p.id==='servicingOffice')filings.push({kind:'license',due:filed+cfg.licenseMonths+extra,cost:catalog.config.mortgage.cost.license});
    filings.push({kind:'servicer',due:filed+q.approval,cost:q.filing});
    if(terms.servicing.government) filings.push({kind:'governmentServicer',due:filed+q.approval,cost:q.filing});
  }
  const m=terms.mortgage;
  if(m){
    const {review,cost}=catalog.config.mortgage;
    if(p.id==='mortgageOffice')filings.push({kind:'license',due:filed+cfg.licenseMonths+extra,cost:cost.license});
    if(m.agency!=='aggregator')filings.push({kind:m.agency,due:filed+review[m.agency],cost:cost[m.agency]});
    if(m.rural)filings.push({kind:'usda',due:filed+review.usda,cost:cost.usda});
  }
  // Reviews can overlap. No launch month is credited during review.
  const lead = terms.merchant?.upgradeFrom || shortLaunch(p) || terms.route.mode === 'partner' ? cfg.shortMonths : cfg.newMonths;
  return { filings, earliest: Math.max(filed, ...filings.map(r => r.due)) + lead };
}

export function exposure(route: BusinessTerms['route']) {
  switch (route.mode) {
    case 'partner': return route.setupCents;
    case 'build': return route.platformCents;
    case 'liftout': return route.signingCents + route.guaranteesCents;
    case 'buy': return route.priceCents + route.integrationCents;
  }
}

export function liquidity(catalog: Catalog, state: GameState, p: AuthorityProfile) {
  const parent = state.organization.parent;
  return isParent(p) ? parent && ledgerBalance(parentCatalog(catalog), parent.ledger, catalog.roles.cash)
    : cashBalance(catalog, state.bank);
}

/** Intake is separate from permission. Only operating engines can supply
 * these observations. Missing inputs are never treated as positive. */
export function readiness(c: BusinessCase, cash: number | null, evidence?: {
  operational: boolean; producers: number; capacity: number; funded: boolean;
}) {
  const r = c.terms.route;
  const required = 'producers' in r ? r.producers : 0;
  const authority = c.status === 'effective' && !c.pending;
  const funding = cash !== null && cash >= exposure(r) && evidence?.funded === true;
  const staffing = required === 0 || (evidence?.producers ?? 0) >= required;
  const capacity = evidence?.capacity ?? 0;
  const operational = evidence?.operational === true;
  return { authority, funding, staffing, capacity, operational,
    intake: authority && funding && staffing && operational && capacity > 0,
    serviceExisting: c.effective !== null };
}
