import { interrupted } from '../shocks/interrupted';
import {
  trustRelease,treasuryModules,
  treasuryOrder,
  type TreasuryModule,
  type TreasuryTerms,
  type TreasuryOrder,
  type BoxTerms,
  type BusinessCase,
} from '@denovo/config';
import {commercialCards} from './powers';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import type { ValidationResult, DecisionPatch } from '../game/decisions';
import { cents, roundHalfAway as round } from '../core/money';
import { debit, credit, post } from '../accounting/ledger';
import { collateralPosition } from '../bank/pledging';
import { checkingAccounts, type FeeMonth, analysisInvoice } from '../bank/fees';
import { ANOTHER_MONTH, firstOf, NOT_FILLED_IN, NOT_YET_OPEN, refused } from './refusals';
import { type Desk, type Plan } from './service';

const ONE_HANDOVER = 'One order for clients can be signed at a time. Sign the other by itself.';
export type Interface = { id: number; name: TreasuryModule; paid: number };
export type Transfer = Extract<TreasuryOrder, { action: 'transfer' }>;
/** `own`: the rent the player had set, while a lower one that a rule charged goes on by hand (`who-decides.ts`). */
export type BoxBook = { terms: BoxTerms; own?: number; changed: number; occupied: number; history: BoxClose[] };
export type BoxClose = {
  month: number;
  office: number;
  capacity: number;
  opening: number;
  occupied: number;
  released: number;
  rent: number;
  income: number;
  cost: number;
};
export type ModuleUse = {
  name: TreasuryModule;
  blocked: boolean;
  units: number;
  charge: number;
  cost: number;
  share: number;
};
export type TreasuryClose = {
  legacyClients: number;
  legacy: number;
  terms: TreasuryTerms;
  uses: ModuleUse[];
  payablesBase?: { accounts: number; balance: number };
  clients: number;
  middle: number;
  eligible: number;
  basis: number;
  retained: number;
  increment: number;
  rate: number;
  credit: number;
  offset: number;
  basic: number;
  basicNet: number;
  analysis: number;
  hard: number;
  concession: number;
  collected: number;
  partner: number;
  interfaces: number;
  processing: number;
  notice: number;
  openingRepo: number;
  openingFund: number;
  returned: number;
  withdrawn: number;
  requested: number;
  repo: number;
  fund: number;
  yieldRate: number;
  interest: number;
  externalYield: number;
  pledge: number;
  sofr: number;
  quality: number;
  value: number;
};
export function moduleName(line: string) {
  if(line==='integratedPayables')return line;
  return treasuryModules.find((k) => k === line);
}
export function operating(s: GameState) {
  return s.entityBooks?.services?.desks.find((d) => d.pool === 'treasury' && d.exit === undefined);
}
export function canAttach(c: Catalog, s: GameState, id: number, line: string) {
  const d = operating(s);
  return (
    !!d &&
    (line!=='integratedPayables'||commercialCards(s)>0)&&!!moduleName(line) &&
    !d.modules?.some((m) => m.id === id) &&
    s.businesses.cases.some((b) => b.id === d.id && b.status === 'effective' && !b.pending) &&
    s.settings.depositOffered[c.deposits.findIndex((p) => p.id === 'dda_business')] === true
  );
}
function change(s: GameState, id: number, message: string, mode: BoxTerms['mode']) {
  const month = s.meta.monthIndex;
  if (id) s.businesses.events.push({ id, month, message });
  s.changes.push({
    month,
    area: 'staffing',
    mode,
    kind: 'action',
    control: s.businesses.cases.some(b=>b.id===id&&b.terms.agency)?'business.agency.transfer':s.businesses.cases.some(b=>b.id===id&&b.terms.trust)?'business.trust.transfer':s.businesses.cases.some(b=>b.id===id&&b.terms.issuing)?'business.ownCards.transfer':s.businesses.cases.some(b=>b.id===id&&b.terms.cards)?'business.agentCards.transfer':id ? 'business.treasury.modules' : 'business.boxes',
    to: message,
    unit: 'text',
  });
}
/** Why no order for a desk's clients can be signed this month beside what is signed; null where one may be. */
export const clientsBusy = (s: GameState, b: BusinessCase, d: Desk): string | null =>
  d.changed === s.meta.monthIndex ? 'An order for its clients is signed this month already. Withdraw that one to give another.' : b.pending ? 'It is to be closed, handed over or started again this month, and takes no order for its clients beside that.' : null;
/** Why the terms the treasury desk gives its clients cannot be set; null where they can. `sweeps`: whether they sweep cash overnight. */
export const clientTermsBar = (s: GameState, b: BusinessCase, d: Desk, sweeps: boolean): string | null => firstOf([
  [() => b.status !== 'effective', 'It is not at work, and its terms for clients cannot be changed.'],
  [() => !d.modules?.length, 'It offers none of its services yet. Its terms for clients can be set once one is at work.'],
  [() => sweeps && !d.modules?.some((m) => m.name === 'sweep' && s.businesses.cases.some((a) => a.id === m.id && a.status === 'effective' && !a.pending)), 'Overnight sweeps are not at work. Start that service first.'],
]);
/** Why a desk's clients cannot be handed to this company; null where the order would be taken. `assets`: a trust or wealth desk's, whose clients agree to it; `agency`: an insurance agency's. */
export function handoverBar(s: GameState, b: BusinessCase, d: Desk, counterparty: string, assets: 'assets' | 'agency' | null): string | null {
  const h = d.history.at(-1);
  // The checks as they always stood, in their order: the first that fails says why.
  return firstOf([
    [() => assets==='agency'&&(!b.terms.agency||b.terms.agency.loans), 'An agency for credit insurance alone cannot hand its policies over.'],
    [() => assets==='agency'&&h?.agency?.claim, 'A claim against it is not settled yet.'],
    [() => b.terms.wealth?.dealer&&(h?.dealer?.pending||h?.dealer?.margin||h?.dealer?.sweep||h?.dealer?.charged), 'Trades, loans to clients or cash of theirs are not settled yet.'],
    [() => assets&&interrupted(s, d.id), 'A company it relies on is down, or an incident at the bank interrupted its work.'],
    [() => assets&&b.terms.wealth?.network&&(!b.terms.wealth.network.brokerage||h?.custody?.outstanding), 'The outside broker keeps its clients’ accounts, or money of theirs is not settled yet.'],
    [() => assets&&b.terms.wealth?.network&&counterparty===(b.terms.route.mode==="partner"?b.terms.route.counterparty:""), 'Its clients are handed to another company than the broker they have.'],
    [() => b.terms.issuing&&b.terms.issuing.processor!==counterparty, 'Its cards can be handed only to the processor that runs them.'],
    [() => b.terms.issuing&&h?.issuing?.outstanding, 'Cardholders still owe the bank. The cards are handed over once nothing is owed.'],
    [() => b.terms.cards&&b.terms.cards.issuer!==counterparty, 'Its cards can be handed only to the company that issues them.'],
    [() => b.status !== 'runoff', 'Its customers are handed over only while it winds down. Close it first.'],
    [() => !h?.stock, 'It has no customers left to hand over.'],
    [() => h?.queue, 'Customers still wait to be served. They come first.'],
    [() => h?.unpaid, 'It has not paid all of its bills.'],
    [() => h?.treasury?.repo||h?.treasury?.fund, 'Customers’ cash is still swept overnight. It comes back as the next month is played.'],
  ]);
}
/** Why an order for the boxes of an office cannot be signed; null where it can. */
export function boxesBar(s: GameState, office: number, capacity: number): string | null {
  const prev = s.entityBooks?.boxes?.find((x) => x.terms.office === office);
  return firstOf([
    [() => !s.premises.offices.some((x) => x.id === office && x.kind === 'branch' && x.closes < 0 && x.modularUntil < 0), 'Boxes are rented out only in a full branch that is open, is not to be closed and is not a modular one.'],
    [() => prev?.changed === s.meta.monthIndex, 'An order for the boxes of this office is signed this month already. Withdraw that one to give another.'],
    [() => !capacity && !prev, 'The office has no boxes to give up.'],
  ]);
}
export function editTreasury(s: GameState, p: DecisionPatch, mode: BoxTerms['mode']): ValidationResult | null {
  const month = s.meta.monthIndex;
  const reject = (reason: string) => refused('treasury', reason);
  if ((p.style || p.modes?.staffing) && s.entityBooks?.boxes) {
    s.entityBooks = {
      ...s.entityBooks,
      boxes: s.entityBooks.boxes.map((x) => ({ ...x, terms: { ...x.terms, mode } })),
    };
  }
  const cards=p.cardTransfer!==undefined;
  if((p.agencyTransfer&&(p.trustTransfer||p.wealthTransfer))||(p.trustTransfer&&p.wealthTransfer))return reject(ONE_HANDOVER);
  const trust=p.agencyTransfer??p.trustTransfer??p.wealthTransfer;
  if(trust!==undefined&&(!trustRelease.safeParse(trust).success||cards||p.treasury!==undefined))return reject(cards||p.treasury!==undefined?ONE_HANDOVER:NOT_FILLED_IN);
  if (p.treasury === undefined && !cards&&!trust) return null;
  if(cards && (p.treasury!==undefined || p.cardTransfer?.action!=='transfer'))return reject(p.treasury!==undefined?ONE_HANDOVER:NOT_FILLED_IN);
  const parsed = treasuryOrder.safeParse(trust?{action:trust.action,id:trust.id,month:trust.month,counterparty:trust.counterparty,cost:trust.cost}:cards?p.cardTransfer:p.treasury);
  if (!parsed.success || parsed.data.month !== month || !s.decisions) return reject(!parsed.success ? NOT_FILLED_IN : parsed.data.month !== month ? ANOTHER_MONTH : NOT_YET_OPEN);
  const o = parsed.data;
  if (o.action === 'boxes') {
    const { office, capacity } = o.terms;
    const rows = s.entityBooks?.boxes ?? [],
      prev = rows.find((x) => x.terms.office === office);
    const why = boxesBar(s, office, capacity);
    if (why) return reject(why);
    const next = {
      terms: o.terms,
      changed: month,
      occupied: prev?.occupied ?? 0,
      history: prev?.history ?? [],
      ...(prev?.own === undefined ? {} : { own: prev.own }),
    };
    s.entityBooks = {
      children: [],
      pending: [],
      ...s.entityBooks,
      boxes: [...rows.filter((x) => x !== prev), next],
    };
    return null;
  }
  const book = s.entityBooks,
    services = book?.services,
    d = services?.desks.find((x) => x.id === o.id && (trust?(p.agencyTransfer?x.pool==='insurance':p.wealthTransfer?x.pool==='wealth'&&!x.fiduciary:!!x.fiduciary):x.pool===(cards?'cards':'treasury')));
  const b = s.businesses.cases.find((x) => x.id === o.id);
  if (!book || !services || !d || !b) return reject('The bank has no such business set up.');
  const busy = clientsBusy(s, b, d);
  if (busy) return reject(busy);
  const why = o.action === 'transfer' ? handoverBar(s, b, d, o.counterparty, p.agencyTransfer ? 'agency' : trust ? 'assets' : null) : clientTermsBar(s, b, d, o.terms.sweep !== 'none');
  if (why) return reject(why);
  const edited = {
    ...d,
    changed: month,
    ...(trust?{release:trust}:{}),
    ...(o.action === 'transfer' ? { transfer: o } : { terms: o.terms }),
  };
  s.entityBooks = {
    ...book,
    services: { ...services, desks: services.desks.map((x) => (x === d ? edited : x)) },
  };
  return null;
}
export function liveModules(s: GameState, d: Desk) {
  return (d.modules ?? []).filter((m) =>
    s.businesses.cases.some((b) => b.id === m.id && b.status === 'effective' && !b.pending),
  );
}
// Cash here already excludes prior desk reservations, the shared platform
// and accrued obligations. A clean handoff leaves zero billable work.
export function lockHandoff(s: GameState, d: Desk, a: Plan, available: number, contracts: number) {
  if (d.transfer) {
    const last = d.history.at(-1);
    const fixed = a.fixed + a.payroll + a.severance + a.termination + contracts;
    if (
      d.transfer.month === a.month &&
      d.exit !== undefined &&
      a.opening > 0 &&
      !a.backlog &&
      !last?.unpaid &&
      (!last?.cards || (!interrupted(s, d.id) &&
        s.businesses.cases.some(b=>b.id===d.id&&b.terms.cards?.issuer===d.transfer?.counterparty))) &&
      (!last?.issuing||(!last.issuing.outstanding&&!interrupted(s, d.id)&&s.businesses.cases.some(b=>b.id===d.id&&b.terms.issuing?.processor===d.transfer?.counterparty)))&&
      (d.pool!=='insurance'||(!interrupted(s, d.id)&&d.release?.month===a.month&&a.staffing&&a.operational&&!last?.agency?.claim))&&
      (d.pool!=='wealth'||(!interrupted(s, d.id)&&d.release?.month===a.month&&a.staffing&&a.operational))&&
      !last?.treasury?.repo &&
      !last?.treasury?.fund &&
      d.transfer.cost <= available - fixed &&
      !s.runs.player.months
    ) {
      a.handoff = d.transfer;
    }
    change(
      s,
      d.id,
      a.handoff
        ? 'Transfer to ' + d.transfer.counterparty + ' at ' + d.transfer.cost + ' cents'
        : 'Transfer refused, service continues',
      'manual',
    );
    delete d.transfer;
    delete d.release;
  }
  return a.handoff?.cost ?? 0;
}

export function blockedModule(name: TreasuryModule, scanner: boolean, domestic: boolean, cards=0) {
  if(name==='integratedPayables')return !(cards>0);
  return (name === 'remoteCapture' && !scanner) || (name === 'internationalWire' && !domestic);
}

/** The customers a service built by the bank can serve, `worked` months after it was paid for: as many for each of its people, fewer while they learn. */
export const laneCapacity = (c: Catalog, route: { readonly producers: number; readonly rampMonths: number }, worked: number): number =>
  route.producers * c.config.service.pools.treasury.capacity * Math.min(1, worked / route.rampMonths);
/** The work of one of the desk's customers on these terms, against a small one's. */
export const weightOf = (c: Catalog, terms: Pick<TreasuryTerms, 'middle' | 'adoption'> | undefined): number => (terms ? 1 + terms.middle * (c.config.treasury.middleUnits - 1) * terms.adoption : 1);

export function lockTreasury(c: Catalog, s: GameState, d: Desk, a: Plan, available: number) {
  const cfg = c.config.treasury;
  const last = d.history.at(-1);
  if (!s.decisions?.depositOffered[c.deposits.findIndex((p) => p.id === 'dda_business')]) a.room = 0;
  if (!d.modules?.length) return lockHandoff(s, d, a, available, 0);
  const active = liveModules(s, d);
  // An interface leaving standalone service and the entire desk in
  // runoff each owe one notice, never two on the same contract.
  const cancelled = d.modules.filter(
    (m) => last?.modules?.includes(m.id) && s.businesses.cases.some((b) => b.id === m.id && b.status === 'runoff'),
  );
  a.notice = round(
    (d.exit === a.month ? (last?.modules?.length ?? 0) : d.exit === undefined ? cancelled.length : 0) *
      cfg.interface *
      c.config.profit.terminationMonths,
  );
  const scanner =
    s.decisions?.features[c.config.fees.features.findIndex((x) => x.id === 'remoteDeposit')] === true;
  a.scanner = scanner;
  const terms = d.terms ?? {
    middle: 0,
    adoption: cfg.adoption,
    concession: 0,
    sweep: 'none',
    spread: 0,
    fraction: 0,
  };
  const incident = interrupted(s, d.id);
  const safe = s.compliance.strength.every((v) => v >= cfg.controls);
  const working = a.fixed > 0;
  // The desk can restart before its interfaces. Until every contracted
  // interface resumes, service the prior basket without adding customers
  // or rolling another overnight position. Honor explicit cancellations.
  const contracted = d.modules.filter((m) => last?.modules?.includes(m.id) && !cancelled.includes(m));
  const pendingRestart = contracted.some((m) =>
    s.businesses.cases.some((b) => b.id === m.id && b.status === 'suspended'),
  );
  const servicing = (!a.authority || pendingRestart) && (a.opening > 0 || a.backlog > 0);
  const basket = working ? (servicing ? contracted : active) : [];
  a.modules = basket.map((m) => m.id);
  const domestic = basket.some((m) => m.name === 'domesticWire');
  if(basket.some(m=>m.name==='integratedPayables'))a.commercialCards=commercialCards(s);
  const blocked = basket.filter((m) => blockedModule(m.name, scanner, domestic,a.commercialCards));
  const dependencies = blocked.length === 0;
  const previous = last?.treasury?.uses.filter((u) => u.blocked).map((u) => u.name) ?? [];
  if (previous.join() !== blocked.map((m) => m.name).join())
    change(
      s,
      d.id,
      dependencies
        ? 'Processing hold cleared'
        : 'No processing or item fees pending prerequisites for ' + blocked.map((m) => m.name).join(', '),
      a.policy.mode,
    );
  if (pendingRestart) a.operational = false;
  // One processing lane per contracted producer. All interfaces use
  // the same service team, so the slowest lane sets basket throughput.
  for (const m of active) {
    const route = s.businesses.cases.find((b) => b.id === m.id)?.terms.route;
    if (route?.mode === 'build') a.limit = Math.min(a.limit, laneCapacity(c, route, a.month - m.paid));
  }
  const risk = incident || !safe || !a.technology || !dependencies;
  const scale = weightOf(c, terms);
  a.limit = (a.limit * (risk ? cfg.shockCapacity : 1)) / scale;
  const contracts = a.notice + cfg.interface * a.modules.length;
  const handoff = lockHandoff(s, d, a, available, contracts);
  const reserve =
    contracts +
    (a.handoff
      ? handoff
      : round(
          (a.opening + a.backlog + a.room) *
            scale *
            Object.values(cfg.modules).reduce((n, m) => n + m.cost * m.units, a.commercialCards?cfg.payables.units*cfg.payables.cost:0) *
            a.prices,
        ));
  if (available < reserve + a.fixed + a.payroll + a.severance + a.termination) a.funding = false;
  if (!safe || !dependencies || (!active.length && working)) a.operational = false;
  a.room =
    a.funding && a.operational
      ? Math.min(a.room, Math.max(0, a.limit * a.policy.utilization - a.opening - a.backlog))
      : 0;
  const held = risk || !!a.backlog || !a.funding;
  a.terms = { ...terms };
  if (a.policy.mode !== 'manual' && held) a.terms.fraction = 0;
  if (a.policy.mode === 'delegated' && held) a.terms.concession = 0;
  if (
    !a.authority ||
    pendingRestart ||
    !a.modules.some((id) => d.modules?.some((m) => m.id === id && m.name === 'sweep'))
  )
    a.terms.fraction = 0;
  if (
    d.changed === a.month ||
    JSON.stringify(last?.terms) !== JSON.stringify(a.terms) ||
    JSON.stringify(last?.modules) !== JSON.stringify(a.modules)
  )
    change(
      s,
      d.id,
      (held ? 'Risk or queue' : 'Service terms') +
        ' → ' +
        a.modules.length +
        ' modules, ' +
        a.terms.sweep +
        ' ' +
        a.terms.fraction +
        ', concession ' +
        a.terms.concession,
      a.policy.mode,
    );
  return reserve;
}

// Overnight positions mature first. During a run the client takes the
// proceeds away instead of rolling them back through operating checking.
export function sweepAmounts(
  available: number,
  fraction: number,
  kind: TreasuryTerms['sweep'],
  room: number,
  rate: number,
) {
  const requested = kind === 'none' ? 0 : round(available * fraction);
  const repo = kind === 'repo' ? Math.min(requested, room) : 0,
    fund = kind === 'mmf' ? requested : 0;
  const yieldRate = Math.max(0, rate);
  return {
    requested,
    repo,
    fund,
    yieldRate,
    interest: round((repo * yieldRate) / 12),
    externalYield: round((fund * yieldRate) / 12),
  };
}
// A switch is not evidence of a prior flat-price contract.
export function survivingLegacy(opening: number, lost: number, served: number, clients: number, prior: number) {
  return Math.min(served - clients, opening ? prior * Math.max(0, 1 - lost / opening) : 0);
}

// Only realized units earn relationship value. Reach is the share of
// serviced mandates attached to checking. ECR can fully offset real work.
export function deliveredValue(
  c: Catalog,
  h: Pick<Plan, 'authority' | 'operational'> & { served: number },
  t: Omit<TreasuryClose, 'value'>,
) {
  if (!h.authority || !h.operational || !h.served || !t.clients) return 0;
  const used = t.uses.filter((u) => u.units > 0);
  const reference = used.reduce((n, u) => n + u.units * (u.name==='integratedPayables'?c.config.treasury.payables:c.config.treasury.modules[u.name]).price, 0);
  if (!reference) return 0;
  const pricing = 2 - (t.collected - t.legacy) / reference;
  const spread = t.repo || t.fund ? t.yieldRate - t.sofr : 0;
  // A mixed basket can serve more checking customers than have cards.
  // Weight only the payables component by its actual enrolled fraction.
  const reach = used.reduce((n, u) => n + (u.name === 'integratedPayables'
    ? Math.min(1, u.units / (c.config.treasury.payables.units * t.clients)) : 1), 0);
  return (
    (reach / treasuryModules.length) * (t.clients / h.served) * t.quality * Math.max(0, pricing + spread)
  );
}

export function settleTreasury(c: Catalog, s: GameState, month: FeeMonth) {
  const desks = s.entityBooks?.services?.desks.filter((d) => d.pool === 'treasury' && d.history.at(-1)?.terms);
  if (!desks?.length) return;
  const { bank } = s,
    book = bank.deposits,
    cfg = c.config.treasury;
  const i = c.deposits.findIndex((p) => p.id === 'dda_business'),
    seg = c.depositSegments.findIndex((p) => p.id === 'commercial');
  const product = c.deposits.find((p) => p.id === 'commercial_sweep'),
    dda = c.deposits[i]?.ledger.balance;
  if (
    !dda ||
    !product?.ledger.interestExpense ||
    product.offered.through !== 'business' ||
    product.offered.business !== 'treasury_management'
  )
    throw Error('Missing commercial sweep dependency');
  const repoCode = product.ledger.balance,
    interestCode = product.ledger.interestExpense;
  const cell = i * c.depositSegments.length + seg;
  function move(amount: number) {
    book.balance[i] = Number(book.balance[i]) + amount;
    book.segmentBalance[cell] = Number(book.segmentBalance[cell]) + amount;
    if (Number(book.promoBalance[i]) > Number(book.balance[i])) book.promoBalance[i] = Number(book.balance[i]);
  }
  let reserved = 0,
    assigned = 0;
  for (const d of desks) {
    const h = d.history.at(-1),
      prev = d.history.at(-2)?.treasury;
    if (!h?.terms) continue;
    const terms = h.terms;
    const entry = (dr: string, cr: string, n: number) => {
      if (!n) return;
      const dims = { line: 'business.' + d.id };
      post(c.chart, bank.ledger, {
        period: h.month,
        phase: 'feesAndCustomers',
        source:
          dr === interestCode
            ? 'treasury.interest'
            : dr === repoCode && cr === c.roles.cash
              ? 'treasury.repaid'
              : 'treasury.sweep',
        lines: [debit(dr, cents(n), dims), credit(cr, cents(n), dims)],
      });
    };
    const openingRepo = prev?.repo ?? 0,
      openingFund = prev?.fund ?? 0;
    const run = s.runs.player.months > 0;
    const withdrawn = run ? openingRepo + openingFund : 0,
      returned = openingRepo + openingFund - withdrawn;
    entry(repoCode, run ? c.roles.cash : dda, openingRepo);
    if (!run) entry(c.roles.cash, dda, openingFund);
    move(returned);
    bank.borrowings.customerRepo = (bank.borrowings.customerRepo ?? 0) - openingRepo;
    const accounts = (month.accounts ??= checkingAccounts(
      c,
      book,
      month.lines,
      new Float64Array(c.depositSegments.length),
    ));
    const count = Math.max(0, Number(accounts[seg]) - assigned);
    const continuing = h.opening ? Math.max(0, 1 - h.lost / h.opening) : 0;
    const eligibleClients =
      h.authority && h.operational
        ? h.served * terms.adoption
        : Math.min(h.served, (prev?.clients ?? 0) * continuing);
    const basket = (d.modules ?? []).filter((m) => h.modules?.includes(m.id));
    const domestic = basket.some((m) => m.name === 'domesticWire');
    const payables = basket.some((m) => m.name === 'integratedPayables');
    let enrolled = basket.length ? Math.min(count, eligibleClients) : 0;
    const relationship = Number(book.segmentBalance[cell]) - Number(book.rateBalance[cell]) - reserved;
    const basis = () => count ? Math.max(0, round((relationship * enrolled) / count)) : 0;
    const before = collateralPosition(c, bank, s.rates);
    const quote = () => sweepAmounts(
      basis(),
      run ? 0 : terms.fraction,
      terms.sweep,
      before.room.repurchase,
      s.rates.sofr + terms.spread,
    );
    let sweep = quote();
    // An unfilled sweep or blocked interface cannot justify attachment.
    // Restrict the checking basis before posting or computing earnings credits.
    if (payables && !sweep.repo && !sweep.fund && !basket.some((m) =>
      m.name !== 'integratedPayables' && m.name !== 'sweep' && !blockedModule(m.name, !!h.scanner, domestic)
    )) {
      enrolled = Math.min(enrolled, h.commercialCards ?? 0);
      sweep = quote();
    }
    const attached = basis();
    const { repo, fund } = sweep;
    entry(dda, repoCode, repo);
    entry(dda, c.roles.cash, fund);
    entry(interestCode, c.roles.cash, sweep.interest);
    move(-repo - fund);
    bank.borrowings.customerRepo += repo;
    bank.borrowings.customerRate = sweep.yieldRate;
    const pledge = repo ? collateralPosition(c, bank, s.rates).pledged.repurchase - before.pledged.repurchase : 0;
    // A blocked-only basket or an unfilled sweep alone gets no checking
    // allocation, basic bill replacement or funding credit.
    const delivered =
      repo || fund || basket.some((m) => m.name !== 'sweep' && !blockedModule(m.name, !!h.scanner, domestic,h.commercialCards));
    const clients = delivered ? enrolled : 0;
    const middle = clients * terms.middle;
    assigned += clients;
    const retained = delivered ? attached - repo - fund : 0;
    reserved += retained;
    const eligible = round(retained * cfg.collected);
    const multiplier = c.config.service.pricing[h.price];
    const uses: ModuleUse[] = [];
    let hard = 0,
      analysis = 0,
      processing = 0,
      concession = 0;
    for (const m of basket) {
      // Keep signed access and its fixed cost. Reject unavailable items
      // before processing, with no charge, unit expense or later rebill.
      const blocked = blockedModule(m.name, !!h.scanner, domestic,h.commercialCards);
      const def = m.name==='integratedPayables'?cfg.payables:cfg.modules[m.name],
        route = s.businesses.cases.find((b) => b.id === m.id)?.terms.route;
      const units =
        (blocked || (m.name === 'sweep' && !repo && !fund) ? 0 : m.name==='integratedPayables'?Math.min(clients,h.commercialCards??0):clients + middle * (cfg.middleUnits - 1)) *
        def.units;
      const list = round(units * def.price * multiplier),
        charge = round(list * (1 - terms.concession)),
        cost = round(units * def.cost * h.prices);
      uses.push({
        name: m.name,
        blocked,
        units,
        charge,
        cost,
        share: route?.mode === 'partner' ? route.bankShare : 1,
      });
      if (def.hard) hard += charge;
      else analysis += charge;
      processing += cost;
      concession += list - charge;
    }
    // Unconverted signed contracts retain the original hard service.
    const legacyClients = survivingLegacy(h.opening, h.lost, h.served, clients, prev?.legacyClients ?? 0);
    const legacy = round(legacyClients * c.config.service.pools.treasury.fee * multiplier);
    hard += legacy;
    const family = Number(c.feeFamilyOf[seg]),
      schedule = month.schedules[family];
    if (!schedule) throw Error('Missing business schedule');
    const invoice = analysisInvoice(c, seg, family, schedule, month.policyRate, eligible, clients, analysis);
    if (clients) {
      month.attached ??= { seg, clients: 0, basicNet: 0 };
      month.attached.clients += clients;
      month.attached.basicNet += invoice.basicNet;
    }
    const collected = hard + invoice.increment;
    const route = s.businesses.cases.find((b) => b.id === d.id)?.terms.route;
    const share = route?.mode === 'partner' ? route.bankShare : 1;
    const vendor = uses.reduce(
      (v, r) =>
        v +
        (1 - r.share) * r.charge * (r.name==='integratedPayables'||cfg.modules[r.name].hard ? 1 : analysis ? invoice.increment / analysis : 0),
      0,
    );
    const partner = collected - round((collected - vendor) * share);
    const quality = h.workload ? h.done / h.workload : 1;
    const statement = {
      ...(payables ? { payablesBase: { accounts: count, balance: Math.max(0, relationship) } } : {}),
      sofr: s.rates.sofr,
      legacyClients,
      legacy,
      terms,
      uses,
      clients,
      middle,
      eligible,
      basis: attached,
      retained,
      ...invoice,
      analysis,
      hard,
      concession,
      collected,
      partner,
      interfaces: uses.length * cfg.interface,
      notice: h.notice ?? 0,
      processing,
      openingRepo,
      openingFund,
      returned,
      withdrawn,
      ...sweep,
      pledge,
      quality,
    };
    h.treasury = { ...statement, value: deliveredValue(c, h, statement) };
    h.gross = collected;
    h.revenue = collected - partner;
    h.payout = round(h.revenue * c.config.service.pools.treasury.payout);
    if (sweep.requested > repo + fund)
      s.alerts.push({
        kind: 'organization',
        severity: 'amber',
        month: h.month,
        policy: 'Customer repo limited by collateral. Excess stays in checking.',
      });
  }
}

export function boxMonth(c: Catalog, terms: BoxTerms, opening: number, month: number, open: boolean): BoxClose {
  const q = c.config.treasury.boxes;
  const { office, mode } = terms,
    capacity = open ? terms.capacity : 0;
  const rent =
    mode === 'manual'
      ? terms.rent
      : Math.min(terms.rent, mode === 'delegated' || opening < capacity * q.utilization ? q.rent : terms.rent);
  const target = round(capacity * Math.min(1, (q.utilization * q.rent) / rent));
  const retained = Math.min(capacity, opening);
  const occupied = retained + Math.sign(target - retained) * Math.ceil(Math.abs(target - retained) * q.turn);
  const released = Math.max(0, opening - occupied);
  return {
    office,
    month,
    opening,
    occupied,
    capacity,
    released,
    rent,
    income: occupied * rent,
    cost: capacity * q.space + occupied * q.perBox + (opening - retained) * q.release,
  };
}
export function postBoxes(c: Catalog, s: GameState, month: number, phase: 'feesAndCustomers' | 'opex') {
  for (const b of s.entityBooks?.boxes ?? []) {
    const office = s.premises.offices.find((x) => x.id === b.terms.office);
    const live = !!office && office.kind === 'branch' && office.closes < 0;
    if (phase === 'feesAndCustomers') {
      const h = boxMonth(c, b.terms, b.occupied, month, live);
      if (b.changed === month || h.rent !== b.history.at(-1)?.rent || h.capacity !== b.history.at(-1)?.capacity)
        change(
          s,
          0,
          'Office ' +
            b.terms.office +
            ' → ' +
            h.capacity +
            ' boxes at ' +
            h.rent +
            ' cents, ' +
            h.released +
            ' released',
          b.terms.mode,
        );
      b.history.push(h);
      b.occupied = h.occupied;
      if (!live) b.terms.capacity = 0;
    }
    const h = b.history.at(-1);
    if (!h || h.month !== month) throw Error('Missing rental close');
    const income = phase === 'feesAndCustomers',
      n = income ? h.income : h.cost;
    const dims = { line: 'boxes', office: h.office };
    const { cash } = c.roles,
      { expense, pickup } = c.config.authority.books;
    if (n)
      post(c.chart, s.bank.ledger, {
        period: month,
        phase,
        source: 'treasury.boxes',
        lines: [debit(income ? cash : expense, cents(n), dims), credit(income ? pickup : cash, cents(n), dims)],
      });
  }
}
export function rentIncome(boxes: BoxBook[] | undefined, m: number) {
  return boxes?.reduce((v, b) => v + (b.history.findLast((h) => h.month === m)?.income ?? 0), 0) ?? 0;
}
export function treasuryEffect(s: GameState) {
  let score = 0;
  for (const d of s.entityBooks?.services?.desks ?? []) {
    const h = d.history.at(-1);
    if (h?.treasury && h.authority && h.operational) score += h.treasury.value;
  }
  return Math.min(1, score);
}
