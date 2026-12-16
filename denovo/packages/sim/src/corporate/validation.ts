import { groupConfig } from '@denovo/config';
import { leafOf } from '../accounting/coa';
import { checkLedger } from '../accounting/invariants';
import { openPeriod, periodRecord } from '../accounting/ledger';
import { classTotal } from '../bank/measures';
import { ledgerBalance } from '../bank/bank';
import type { Catalog } from '../bank/catalog';
import { monthIndex } from '../core/ids';
import { fromDollars } from '../core/money';
import { createCalendar } from '../core/time';
import { KIND_AT } from '../game/applications';
import { priceLevel } from '../game/compliance';
import type { GameState } from '../game/state';
import { groupStatements, parentCatalog } from './books';
import { canFile, fhcEligibility, insuredStanding, standalone } from './organization';

/** A valid checksum is insufficient: applications, dates, shares and the books must tell one story. */
export function organizationProblem(catalog: Catalog, state: GameState, projection = false, latestOnly = false): string | null {
  const org = state.organization;
  const { ledger } = state.bank;
  const next = openPeriod(ledger);
  const rules = catalog.config.applications;
  const invalid = 'Inconsistent ownership or holding company record';
  if (!org || !Array.isArray(org.cases) || !Array.isArray(org.entities) || org.listing !== 'private' || ledger.firstPeriod !== undefined) return invalid;
  const original = standalone(catalog, -ledgerBalance(catalog, ledger, catalog.roles.commonStock));
  const bank = org.entities[0];
  const issuer = org.entities.at(-1);
  const expected = original.entities[0];
  if (!expected || !bank || !issuer || bank.id !== 1 || bank.kind !== 'bank' || bank.since !== 0 || org.issuer !== issuer.id ||
      bank.shares !== expected.shares || issuer.shares !== bank.shares || issuer.owners.length !== expected.owners.length ||
      expected.owners.some((o,i) => issuer.owners[i]?.holder !== o.holder || issuer.owners[i]?.shares !== o.shares)) return invalid;

  let queued = false;
  for (const { kind } of state.settings.filings) {
    if (kind !== 'bhc' && kind !== 'fhc') continue;
    if (queued || !canFile(catalog, state, kind, next)) return invalid;
    queued = true;
  }
  const pending = state.applications.pending.filter(a => a.kind === KIND_AT.bhc || a.kind === KIND_AT.fhc);
  if (pending.length !== org.cases.filter(f => f.status === 'pending').length) return invalid;
  let formed: number | null = null;
  let elected: number | null = null;
  let earliest = 0;
  let lastId = 0;
  for (const f of org.cases) {
    const bhc = f.kind === 'bhc';
    const rule = rules.organization;
    const days = bhc ? 1 : 1 + rule.noticeDays - createCalendar(catalog.config.game.startDate).daysInMonth(monthIndex(f.filed));
    const delay = f.decides - f.filed;
    const lead = rules.kinds.bhc.months;
    if (!Number.isSafeInteger(f.id) || f.id <= lastId || f.id >= state.applications.nextId ||
        f.kind !== (formed === null ? 'bhc' : 'fhc') || elected !== null ||
        !Number.isSafeInteger(f.filed) || f.filed < earliest || f.filed >= next ||
        (bhc ? delay !== lead && delay !== lead + rules.odds.informal.months : delay !== 1) ||
        f.effective !== f.decides + (bhc ? 1 : 0) || f.day !== days ||
        f.filingCents !== (bhc ? fromDollars(rules.kinds.bhc.cost * priceLevel(catalog, f.filed)) : 0) ||
        f.closingCents !== (bhc && f.status === 'effective' ? fromDollars(rule.formationCost * priceLevel(catalog, f.effective)) : 0)) return invalid;
    lastId = f.id;
    const grant = f.status !== 'denied';
    const record = state.applications.decided.find(a => a.id === f.id);
    if (record && (record.kind !== KIND_AT[f.kind] || record.granted !== Number(grant) || record.decided !== f.decides ||
        record.filed !== f.filed || record.odds !== f.odds)) return invalid;
    if (f.decides >= next) {
      const a = pending[0];
      if (f.status !== 'pending' || f.odds !== null || !a || a.id !== f.id || a.kind !== KIND_AT[f.kind] || a.plan || a.target ||
          a.filed !== f.filed || a.decides !== f.decides || a.cost !== (bhc ? rules.kinds.bhc.cost : 0) || record) return invalid;
      earliest = next;
      continue;
    }
    if (f.odds === null || !Number.isFinite(f.odds) || f.odds < 0 || f.odds > 1 || (grant && !f.odds) ||
        (!bhc && f.odds !== Number(grant))) return invalid;
    earliest = f.decides + rules.reapplyMonths;
    if (!grant) continue;
    if (f.effective >= next) {
      if (f.status !== 'approved') return invalid;
      earliest = next;
    } else if (f.status === 'effective') {
      if (bhc) formed = f.effective;
      else elected = f.effective;
      earliest = f.effective + 1;
    } else if (f.status !== 'lapsed') return invalid;
  }
  if (state.applications.decided.some(a => (a.kind === KIND_AT.bhc || a.kind === KIND_AT.fhc) && !org.cases.some(f => f.id === a.id))) return invalid;
  if (org.fhcSince !== elected || (formed === null) !== (org.parent === null) || org.entities.length !== (formed === null ? 1 : 2)) return invalid;
  const eligibility = elected === null ? null : fhcEligibility(insuredStanding(catalog, state, next - 1));
  if ((org.restrictedSince !== null) !== (eligibility?.eligible === false) ||
      (org.cureDue !== null) !== !!eligibility?.needsCure) return invalid;
  for (const date of [org.restrictedSince, org.cureDue === null ? null : org.cureDue - rules.organization.cureMonths]) {
    if (date !== null && (!Number.isSafeInteger(date) || elected === null || date < elected || date >= next)) return invalid;
  }
  if (formed === null) return null;
  const parent = org.parent;
  if (!parent || issuer.id !== 2 || issuer.kind !== 'holdingCompany' || issuer.since !== formed ||
      bank.owners.length !== 1 || bank.owners[0]?.holder !== issuer.id || bank.owners[0]?.shares !== bank.shares ||
      parent.shares !== issuer.shares || parent.dividendMonth !== null || parent.settledThrough !== next - 1) return invalid;
  const p = parent.ledger;
  const group = parentCatalog(catalog);
  const { chart } = group;
  if (p.firstPeriod !== (projection ? next - 1 : formed - 1) || openPeriod(p) !== next || !Array.isArray(p.journal) ||
      p.balances.length !== chart.leaves.length || checkLedger(chart, 'parent', p).length ||
      p.balances.some((v,i) => v !== p.periods.at(-1)?.closing[i])) return invalid;
  const investment = leafOf(chart, groupConfig.investment.code);
  for (let i = latestOnly ? p.periods.length - 1 : 0; i < p.periods.length; i++) {
    const record = p.periods[i];
    if (!record) return invalid;
    const period = p.firstPeriod + i;
    const b = periodRecord(ledger, period);
    if (record.period !== period || record.closing.length !== chart.leaves.length || record.activity.length !== chart.leaves.length) return invalid;
    // Until parent operations exist, only investment, inherited equity and the two pickups may remain.
    for (const a of chart.leaves) {
      const balance = a.class === 'equity' ? b.closing[a.leaf] : a.leaf === investment ? classTotal(catalog, b.closing, 'equity') : 0;
      const activity = period < formed ? 0 : a.code === groupConfig.equityIncome.code ? -b.netIncome :
        a.code === groupConfig.equityOci.code ? -b.otherComprehensiveIncome : 0;
      if (record.closing[a.leaf] !== balance || record.activity[a.leaf] !== activity) return invalid;
    }
    if (period >= formed) groupStatements(group, ledger, p, period, catalog);
  }
  return null;
}
