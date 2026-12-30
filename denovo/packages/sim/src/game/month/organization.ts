import {applyAccess} from '../../corporate/access';
import { settleCommon } from '../../corporate/common';
import { settleInstruments } from '../../corporate/instruments';
import { bill } from '../../corporate/ratings';
import { duePayments, declarations } from '../../corporate/dividends';
import { authorizedFiling, consentFor, filingTerms } from '../../governance/consent';
/** Federal Reserve decisions lock first. Only effective transactions reach the open books. */
import { monitor } from '../../corporate/monitor';
import { supportOrder } from '../../corporate/supervision';
import { operateParent } from '../../corporate/operations';
import { archiveClose } from '../../corporate/history';
import { accrueParentTax, payIncomeTax } from '../../bank/tax';
import { MONTHS_PER_QUARTER } from '../../core/time';
import { credit, debit, openPeriod, post, trimJournal } from '../../accounting/ledger';
import { cents, fromDollars, ZERO } from '../../core/money';
import { externalPayable, closeParent, openingParent, parentCatalog } from '../../corporate/books';
import { fhcEligibility, insuredStanding, qualifies } from '../../corporate/organization';
import { settle } from '../../corporate/settlement';
import { priceLevel } from '../compliance';
import { restrictionsOf } from '../enforcement';
import type { GameState } from '../state';
import type { EngineParts, MonthSteps, MonthWork } from './parts';

function notify(state: GameState, month: number, policy: string, severity: 'amber' | 'red' = 'amber') {
  state.alerts.push({ kind: 'organization', month, policy, severity });
}

export function organizationSteps({ catalog, calendar, industry }: EngineParts, work: MonthWork): MonthSteps {
  const rules = catalog.config.applications;
  const professional = catalog.config.opex.lines.find(line => line.id === rules.line);
  if (!professional) throw new Error('Missing professional fee account');
  const account = professional.account;
  return {
    corporate: [(state, ctx) => {
      const org = state.organization;
      const filing = org.cases.at(-1);
      if (!filing) {
        settleInstruments(catalog,state,ctx.month,work.hold,industry);
        settleCommon(catalog,state,ctx.month,work.hold);
        applyAccess(catalog,state,ctx.month);
        duePayments(catalog,state,ctx.month);
        bill(catalog,state,1,ctx.month);
        declarations(catalog,state,ctx.month);
        return;
      }
      const month = ctx.month;
      const bank = state.bank;
      if (state.status !== 'active' || openPeriod(bank.ledger) !== month || ctx.phase !== 'corporate') throw new Error('Outside formation window');
      function charge(source: string, amount: number) {
        post(catalog.chart, bank.ledger, { period: month, phase: 'corporate', source,
          lines: [debit(account, cents(amount)), credit(catalog.roles.cash, cents(amount))] });
      }
      if (filing.filed === month && filing.filingCents) charge('bhc.application', filing.filingCents);
      if (filing.status === 'approved' && filing.effective === month) {
        // A report or order since approval can still prevent execution.
        const terms = filingTerms({ kind: filing.kind });
        const mandate = consentFor(state, { kind: filing.kind, terms }, filing.filed);
        if (!mandate || !authorizedFiling(catalog, state, filing.kind, filing.filed, terms) || !qualifies(catalog, state, filing.kind, month)) {
          filing.status = 'lapsed';
          if (!org.parent && (calendar.monthOfYear(month) - 1) % MONTHS_PER_QUARTER === 0) payIncomeTax(catalog, bank, month);
          notify(state, month, 'The Federal Reserve approval lapsed before it could take effect.', 'red');
        } else if (filing.kind === 'bhc') {
          const subsidiary = org.entities[0];
          if (!subsidiary || org.parent || org.entities.length !== 1) throw new Error('Invalid share exchange');
          const parent = openingParent(parentCatalog(catalog), bank.ledger, subsidiary.shares);
          filing.closingCents = fromDollars(rules.organization.formationCost * priceLevel(catalog, month));
          charge('bhc.formation', filing.closingCents);
          // Existing owners receive one parent common for each bank common transferred.
          org.issuer = 2;
          org.entities.push({ id: org.issuer, kind: 'holdingCompany', since: month, shares: parent.shares, owners: subsidiary.owners });
          subsidiary.owners = [{ holder: org.issuer, shares: subsidiary.shares }];
          org.parent = parent;
          filing.status = 'effective';
          mandate.effective = month;
          notify(state, month, 'The holding company exchanged its shares for all outstanding bank shares.');
        } else {
          org.fhcSince = month;
          filing.status = 'effective';
          mandate.effective = month;
          notify(state, month, 'Financial holding company status took effect on day ' + filing.day + '.');
        }
      }
      if (!org.parent) {
        settleInstruments(catalog,state,ctx.month,work.hold,industry);
        settleCommon(catalog,state,ctx.month,work.hold);
        applyAccess(catalog,state,ctx.month);
        duePayments(catalog,state,month);
        bill(catalog,state,1,month);
        declarations(catalog,state,month);
        return;
      }
      const last = org.parent.review;
      const group = { bank, parent: org.parent, status: state.status };
      const orders = supportOrder(last?.request ?? null, month, last?.capacity ?? 0);
      if (orders.length) {
        const order = orders[0];
        const request = last?.request;
        const terms = filingTerms({ kind: 'support', amount: request?.amount ?? 0 });
        const mandate = consentFor(state, { kind: 'support', terms }, request?.response ?? -1);
        if (!mandate || !order || !authorizedFiling(catalog, state, 'support', mandate.month, terms))
          throw Error('Missing source-of-strength mandate');
        mandate.effective = month;
      }
      settle(group, { config: parentCatalog(catalog), calendar, month, phase: ctx.phase }, orders,
        { action: restrictionsOf(catalog, state, month).action, eligible: ZERO, distributed: ZERO, parentRoom: ZERO });
      org.parent = group.parent;
      settleInstruments(catalog,state,ctx.month,work.hold,industry);
      settleCommon(catalog,state,ctx.month,work.hold);
        applyAccess(catalog,state,ctx.month);
      duePayments(catalog,state,month);
      bill(catalog,state,1,month);
      declarations(catalog,state,month,1);
      const liquidity = operateParent(parentCatalog(catalog), org.parent, month, bill(catalog,state,2,month), state.access.at(-1));
      declarations(catalog,state,month,2);
      if (liquidity.unpaid && org.parent.unpaidSince === month)
        notify(state, month, 'Parent bills exceed external cash. The unpaid balance is due next month.');
      if (liquidity.firstDefault)
        notify(state, month, 'Parent bills are overdue. Optional support has stopped. Bank cash is unavailable.', 'red');
    }],
    tax: [(state, { month }) => {
      const { parent, entities } = state.organization;
      const issuer = entities[1];
      work.parentReturn = parent && issuer ? accrueParentTax(parentCatalog(catalog), parent, month, issuer.since,
        { quarterEnd: calendar.isQuarterEnd(month), yearEnd: calendar.isYearEnd(month) }) : null;
    }],
    postingAndCapital: [(state) => {
      const parent = state.organization.parent;
      work.groupBooks = parent ? closeParent(parentCatalog(catalog), state.bank.ledger, parent, catalog,externalPayable(state,openPeriod(state.bank.ledger)-1),state.entityBooks) : null;
    }],
    reports: [(state, { month, mode }) => {
      if (work.groupBooks) monitor(catalog,state,work.groupBooks,month,calendar.isYearEnd(month));
      if (mode === 'stochastic') {
        if (!work.bankReturn) throw new Error('Missing return');
        state.closes.push(archiveClose(catalog, state, work.bankReturn, work.parentReturn));
      }
      const org = state.organization;
      if (org.parent) trimJournal(org.parent.ledger, month + 1 - (mode === 'expectation' ? 0 : catalog.config.player.journalMonths));
    }],
  };
}

/**
 * A financial holding company's standing as the month ends. It is read once the regulatory calendar has
 * reported: a finding that falls past due that month raises an action, and the action bars new activities.
 */
export function standingSteps({ catalog }: EngineParts): MonthSteps {
  const { cureMonths } = catalog.config.applications.organization;
  return {
    reports: [(state, { month }) => {
      const org = state.organization;
      if (org.fhcSince === null) return;
      const { eligible, needsCure } = fhcEligibility(insuredStanding(catalog, state, month),org.parent);
      if (!eligible && org.restrictedSince === null) {
        org.restrictedSince = month;
        notify(state, month, 'New financial holding company activities and acquisitions are suspended.', 'red');
      } else if (eligible && org.restrictedSince !== null) {
        org.restrictedSince = null;
        notify(state, month, 'All insured banks qualify again. Financial holding company restrictions lifted.');
      }
      if (!needsCure) org.cureDue = null;
      else if (org.cureDue === null) {
        org.cureDue = month + cureMonths;
        notify(state, month, 'Restore capital and management eligibility within ' + cureMonths + ' months.', 'red');
      } else if (month === org.cureDue) {
        notify(state, month, 'The cure period expired. Federal Reserve review is due and restrictions continue.', 'red');
      }
    }],
  };
}
