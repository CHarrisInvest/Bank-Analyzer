import { periodRecord } from '../src/accounting/ledger';
import { incomeTotals } from '../src/accounting/selectors';
import { leafOf } from '../src/accounting/coa';
import { collateralPosition } from '../src/bank/pledging';
import { peopleOnStaff, headOfficePeople } from '../src/game/operations';
import { consolidatedClose, parentCatalog, externalPayable } from '../src/corporate/books';
import { bankConfig, serviceConfig, type BusinessTerms } from '@denovo/config';
import { createEngine, type GameState, type DecisionPatch } from '../src/index';
import { fixtureAssets } from '../test/macro-fixture';
import { FIXTURE_BANKS, industryFixture } from '../test/industry-fixture';
import { markets as source } from './treasury';
import { openAgency, mandate } from './agency';
import { advice, network, team, partner } from './wealth';
import { example } from './brokerage';
import { contract as trust } from './trust';
import { contract as cards, partner as agent } from './cards';
import { processor, route as issuingRoute } from './issuing';
import { lease, route } from './equipment';
import { exposure } from '../src/businesses/powers';
import { allocate, unpack } from '../src/businesses/profit';

// A separate invented equipment pool with the same footprint as C&I.
// SBA and ordinary commercial applications compete for the same C&I pool.
function batchEngine() {
  const markets = structuredClone(source);
  const { loanTam, loanFootprint } = markets;
  const ci = loanTam.meta.loans.find((m) => m.id === 'ci');
  const equipment = loanTam.meta.loans.find((m) => m.id === 'leases');
  if (!ci || !equipment || !loanFootprint.table.columns.ci) throw Error('Missing fixture');
  ci.products.push('sba_7a');
  Object.assign(equipment, {
    products: ['equipment_lease'],
    otherShare: ci.otherShare,
    national: { ...ci.national },
    flow: { ...ci.flow },
  });
  const stock = loanTam.table.columns[ci.stockColumn];
  if (!stock) throw Error('Missing stock');
  loanTam.table.columns[equipment.stockColumn] = stock.slice();
  loanFootprint.table.columns.leases = loanFootprint.table.columns.ci.slice();
  for (const m of loanFootprint.meta.markets) if (m.id === 'leases') m.bankShare = 0.8;
  const banks = FIXTURE_BANKS.map((b) => {
    const half = (b.values.loanCi ?? 0) / 2;
    return { ...b, values: { ...b.values, loanCi: half, loanLeases: half } };
  });
  const applications = structuredClone(bankConfig.applications);
  applications.kinds.planAmendment.logit = 20;
  applications.kinds.guaranteedLending.logit = 20;
  return createEngine(
    { ...bankConfig, applications },
    { assets: { ...fixtureAssets(), industry: industryFixture({ banks }), markets }, checkInvariants: true },
  );
}
export function batchOpening() {
  const e = batchEngine();
  const s = openAgency(mandate, { ...team, producers: 1 }, 50000000, e, 7500000000);
  const now = () => s.meta.monthIndex;
  const play = (months = 1) => e.advance(s, { target: { months }, stopOn: [] });
  const sign = (p: DecisionPatch) => {
    const result = e.submitDecisions(s, p);
    if (!result.ok)
      throw Error(
        JSON.stringify([
          now(),
          p,
          result,
          s.businesses.cases.map((x) => [x.id, x.terms.line, x.status]),
          s.businesses.events.at(-1),
        ]),
      );
  };
  const start = (terms: BusinessTerms) => {
    const id = s.businesses.next;
    sign({ business: { action: 'launch', month: now(), id, terms } });
    return id;
  };
  const commit = (id: number) => {
    const b = s.businesses.cases.find((x) => x.id === id);
    if (!b) throw Error('Missing line');
    sign({ entityOrders: [{ id, month: now(), action: 'commit', amount: exposure(b.terms.route) }] });
    play();
  };
  const product = 'res_1st_fixed30';
  sign({
    approvals: ['sbaLender'],
    modes: { mortgageSales: 'manual', loanPricing: 'manual' },
    loanSales: { mortgageShare: { [product]: 1 } },
  });
  const mortgage = start({
    line: 'mortgage',
    route,
    mortgage: { product, agency: 'aggregator', rural: false },
  });
  const servicing = start({ line: 'servicing', route, servicing: { government: false, fairValue: false } });
  const sba = start({ line: 'sba', route });
  const treasury = start({ line: 'treasury', route });
  const card = start({ line: 'agentCards', route: agent, cards });
  const custody = start({ line: 'trust', route: team, trust });
  const wealth = start({ line: 'privateBanking', route: team, wealth: advice });
  if (!network.network) throw Error('Missing network');
  const broker = start({
    line: 'networking',
    route: partner,
    wealth: { ...network, network: { ...network.network, brokerage: example } },
  });
  const owner = start({ line: 'equipment', route, lease });
  play(11);
  for (const b of s.businesses.cases)
    if (b.status === 'expired') sign({ business: { action: 'renew', month: now(), id: b.id } });
  play();
  for (const id of [card, mortgage, servicing, sba, treasury, custody, wealth, broker, owner]) commit(id);
  sign({
    loanOffered: { sba_7a: true },
    servicing: { id: servicing, month: now(), policy: { retain: true, limit: 640000000, utilization: 1 } },
    lease: { month: now(), id: owner, policy: { utilization: 0.25, review: true, modify: true } },
    service: {
      month: now(),
      lines: [treasury, card, custody, wealth, broker].map((id) => ({
        id,
        policy: { ...serviceConfig.defaults, growth: 150 },
      })),
    },
  });
  play(5);
  const issuing = start({
    line: 'ownCards',
    route: issuingRoute,
    issuing: { ...processor, conversion: { agent: card, issuer: cards.issuer, release: true } },
  });
  play(6);
  commit(issuing);
  play(8);
  return {s,e,owner,servicing,broker};
}
/** The one Batch A game, in the order its stages are reached. A test may stop between stages. */
export function* batchStages() {
  const {s:opening,e,owner,servicing}=batchOpening();
  let s=opening;
  const now=()=>s.meta.monthIndex;
  const play=(months=1)=>e.advance(s,{target:{months},stopOn:[]});
  const sign=(p:DecisionPatch)=>{
    const r=e.submitDecisions(s,p);
    if(!r.ok)throw Error(JSON.stringify([now(),p,r]));
  };
  yield { active: summary(e, s) };
  // Inject a prior incident into this invented bank. No second operational loss.
  s.incidents.tail = 100;
  play();
  yield { interruption: summary(e, s) };
  play();
  sign({ business: { month: now(), id: owner, action: 'runoff' } });
  play(3);
  yield { independent: summary(e, s) };
  for (const b of s.businesses.cases)
    if (b.status === 'effective' || b.status === 'suspended')
      sign({ business: { month: now(), id: b.id, action: 'runoff' } });
  play();
  sign({ servicing: { id: servicing, month: now(), transfer: true } });
  play(82);
  s = e.load(e.save(s));
  const unfunded = summary(e, s);
  const agency = unfunded.duties.find((d) => d.id === 1);
  if (!agency?.unpaid) throw Error('Missing unpaid agency obligation');
  yield { unfunded };
  // Only equity to cover an existing obligation, voted and settled at 11a.
  const order = { month: now(), id: agency.id, action: 'capitalize' as const, amount: agency.unpaid };
  if (e.submitDecisions(s, { entityOrders: [{ ...order, amount: order.amount + 1 }] }).ok)
    throw Error('Excess runoff capital');
  sign({ entityOrders: [order] });
  s = e.load(e.save(s));
  play(2);
  s = e.load(e.save(s));
  yield { cured: summary(e, s) };
  // Let the remaining guaranteed loans mature on their actual clocks.
  while (now() < 300 && s.entityBooks?.sba?.[0]?.history.at(-1)?.held && s.status === 'active') play();
  s = e.load(e.save(s));
  yield { exit: summary(e, s) };
}
type Stage = ReturnType<typeof summary>;
export type BatchStages = Record<'active' | 'interruption' | 'independent' | 'unfunded' | 'cured' | 'exit', Stage>;
export function batchA(): BatchStages {
  return Object.assign({}, ...batchStages()) as BatchStages;
}
function summary(e: ReturnType<typeof batchEngine>, s: GameState) {
  const a = s.management.history.at(-1);
  if (!a) throw Error('Missing close');
  const rows = unpack(e.catalog, a);
  const c = e.catalog,
    parent = s.organization.parent;
  if (!parent) throw Error('Missing parent');
  const chart = parentCatalog(c);
  const group = consolidatedClose(
    chart,
    s.bank.ledger,
    parent.ledger,
    a.month,
    c,
    externalPayable(s, a.month),
    s.entityBooks,
  );
  const statement = incomeTotals(chart.chart, group.record.activity);
  const cash = leafOf(c.chart, c.roles.cash);
  const ledgers = [s.bank.ledger, parent.ledger, ...(s.entityBooks?.children ?? []).map((x) => x.ledger)];
  const change = ledgers.reduce(
    (v, l) =>
      v + Number(periodRecord(l, a.month).closing[cash]) - Number(periodRecord(l, a.month - 1).closing[cash]),
    0,
  );
  const desks = s.entityBooks?.services?.desks ?? [];
  const duties = desks.map((d) => {
    const h = d.history.at(-1);
    if (!h) throw Error('Missing service close');
    const awards =
      s.entityBooks?.services?.markets.flatMap((p) => p.awards.filter((w) => w.id === d.id)) ?? [];
    const credited = awards.reduce((v, x) => v + x.cross + x.competitive + x.portable + x.referrals, 0);
    const child = s.entityBooks?.children.find((x) => x.scope === d.id);
    const payable = child ? -Number(child.ledger.balances[leafOf(c.chart, c.roles.accruedExpenses)]) : null;
    return {
      id: d.id,
      bank: d.bank,
      credited,
      payable,
      completed: d.completed ?? null,
      unpaid: h.unpaid,
      stock: h.stock,
      queue: h.queue,
      team: h.team.producers + h.team.managers + h.team.support,
      won: h.won,
      cross: h.cross,
      referrals: h.referrals,
      compensation: h.payout,
      shared: h.shared,
      transferred: h.moved,
    };
  });
  const collateral = collateralPosition(c, s.bank, s.rates);
  const pools = (s.entityBooks?.services?.markets ?? []).map((p) => ({
    pool: p.pool,
    county: p.county,
    available: p.tam,
    accounted: p.ai + p.outside + p.unserved + p.awards.reduce((n, w) => n + w.stock, 0),
  }));
  const h = s.entityBooks?.leases?.[0]?.history.at(-1);
  const specialists =
    (h ? h.seats + h.support : 0) +
    (s.mortgages?.[0]?.history.at(-1)?.processors ?? 0) +
    (s.entityBooks?.sba?.[0]?.history.at(-1)?.seats ?? 0) +
    (s.entityBooks?.servicing?.[0]?.history.at(-1)?.seats ?? 0);
  const counted =
    [...s.staff.headcount, ...s.staff.lenders].reduce((v, n) => v + n, 0) +
    specialists +
    desks.reduce((v, d) => v + (d.bank ? d.team.managers + d.team.producers + d.team.support : 0), 0);
  const marketing = s.marketing.spend.reduce((n, x) => n + x, 0);
  const journal = s.bank.ledger.journal.filter((j) => j.period === a.month);
  const paid = (source: string) =>
    journal
      .filter((j) => j.source === source)
      .flatMap((j) => j.lines)
      .reduce((v, l) => v - (l.account === cash ? l.amount : 0), 0);
  const compensation =
    duties.reduce((v, d) => v + d.compensation, 0) +
    s.staff.month.commission +
    (h?.commission ?? 0) +
    (s.entityBooks?.servicing?.[0]?.history.at(-1)?.partner ?? 0) +
    (s.entityBooks?.sba?.[0]?.history.at(-1)?.partner ?? 0);
  return {
    statement,
    change,
    compensation,
    duties,
    collateral,
    pools,
    runoffEquity: s.entityBooks?.children.flatMap((d) =>
      d.history.flatMap((x) => (x.order?.action === 'capitalize' && x.period >= 151 ? [x.order.amount] : [])),
    ),
    leaseFunding: h ? h.opened - h.fees - h.principal - h.purchase - h.early - h.proceeds - h.recovered : 0,
    loanInvestment: journal
      .filter((j) => j.source === 'equipment.invest')
      .flatMap((j) => j.lines)
      .reduce((v, l) => v - (l.account === cash ? l.amount : 0), 0),
    leaseWeight: s.bank.capital?.items
      .filter((x) => x.id.endsWith(':equipment_lease'))
      .reduce((v, x) => v + x.exposure * x.weight, 0),
    leaseDelinquent: s.bank.loans.equipment?.late ?? 0,
    facilities: {
      counted,
      people: peopleOnStaff(s),
      specialists,
      head: headOfficePeople(c, s),
      occupied: s.operations.atHead,
    },
    spending: {
      marketing:
        Math.round((marketing + s.marketing.refreshPaid) * 100) +
        Math.round(s.marketing.disclosurePaid * 100),
      booked: paid('marketing.paid'),
      operating: [...s.operations.month],
      platforms: paid('operations.paid'),
    },
    month: a.month,
    status: s.status,
    shared: {
      customers: [...s.customers.count],
      crossSold: [...s.customers.sold],
      loanReferrals: [...s.customers.bringLoans],
      footprint: [...(s.franchise?.loans ?? [])],
      coreStaff: [...s.staff.headcount],
      lenders: [...s.staff.lenders],
      platforms: [...s.technology.tiers],
      marketing: s.marketing.spend.reduce((n, a) => n + a, 0),
      capital: s.bank.capital?.totalCapital,
      rwa: s.bank.capital?.riskWeightedAssets,
    },
    cases: s.businesses.cases.map((b) => [b.terms.line, b.status]),
    allocations: (['revenue', 'rwa'] as const).map((method) => {
      const r = allocate(rows, method);
      const sum = (k: keyof (typeof r)[number]) => r.reduce((v, x) => v + Number(x[k]), 0);
      return {
        method,
        net: sum('net'),
        pretax: sum('pretax'),
        ftp: sum('ftp'),
        allocated: sum('allocated'),
        overhead: sum('overhead'),
        taxShare: sum('taxShare'),
        fte: sum('fte'),
        salaryAndExpenses: sum('noninterestExpense'),
        fees: sum('noninterestIncome'),
        yield: sum('interestIncome'),
        funding: sum('interestExpense'),
        losses: sum('provision'),
        commissions: sum('payout'),
        tax: sum('incomeTax'),
        capital: sum('capital'),
        cash: sum('cash'),
        area: sum('space'),
        byLine: r.filter((x) => x.product.startsWith('business.')),
        other: r.filter((x) => !x.product.startsWith('business.')),
      };
    }),
    equipment: s.entityBooks?.leases?.[0]?.history.at(-1),
    services: s.entityBooks?.services?.desks.map((d) => [d.id, d.history.at(-1)?.stock]),
    mortgage: s.mortgages?.[0]?.history.at(-1),
    sba: s.entityBooks?.sba?.[0]?.history.at(-1),
    servicing: s.entityBooks?.servicing?.[0]?.history.at(-1),
  };
}
