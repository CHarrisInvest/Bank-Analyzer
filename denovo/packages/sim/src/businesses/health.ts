import {asReported} from './insurer-policies';
import type { EngineParts } from '../game/month/parts';
import type { GameState } from '../game/state';
import { annualized, ratio } from '../accounting/period';
import { marginOf } from './data-services-economics';
import { statements, entityStatements, type ReportRequest } from '../corporate/reporting';
import { networkView } from '../game/network';
import { officeWork } from './office-work';
import { allocate, revenue, split, unpack, type Method } from './profit';
import { vintageBalances } from './transfer';

type Row = ReturnType<typeof allocate>[number];
export interface ProfitRequest extends ReportRequest {
  entity?: number;
  dimension?: 'line' | 'entity' | 'segment' | 'product' | 'channel' | 'partner';
  method?: Method;
  sort?: 'pretax' | 'trend' | 'net' | 'raroc';
}
/** What the management accounts say where a month's rows do not add up to its statements: nothing of that span may then be shown. */
export class UntiedError extends Error {}
type Case = GameState['businesses']['cases'][number];
/** Whether a row is what a business of this line brings on the bank's own books, beside its own row. */
const brings = (b: Case, r: Row) =>
  r.entity > 0 && ((b.terms.platform&&r.line===b.terms.line&&['hsa','baas_program'].includes(r.product)) || (b.terms.ndfi&&r.product==='ndfi_fund_finance') || (b.terms.abl&&r.product==='abl') || (b.terms.warehouse&&r.product==='ndfi_warehouse') || (b.terms.correspondent&&r.line===b.terms.line&&['correspondent_due_to','loans_to_depositories'].includes(r.product)) || (b.terms.wealth?.network?.brokerage&&r.line==='networking'&&['sweep_brokerage','securities_based'].includes(r.product)));
export function contribution(rows: Row[], months: number, coe: number | null) {
  const sum = (key: keyof Row) => rows.reduce((v, r) => v + Number(r[key]), 0);
  const net = sum('net'),
    pretax = sum('pretax'),
    provision = sum('provision');
  const capital = sum('capital') / months,
    expected = sum('expected');
  const operational = sum('operational') / months;
  const roe = ratio(annualized(net, months), capital - operational);
  // Book risk is already expensed. Include operational capital in RAROC.
  // Expected one-year losses on new originations remain a separate memo.
  const riskAdjusted = net;
  const raroc = ratio(annualized(riskAdjusted, months), capital);
  return {
    net,
    pretax,
    provision,
    expected,
    capital,
    operational,
    roe,
    raroc,
    coe,
    spread: raroc === null || coe === null ? null : raroc - coe,
    interestIncome: sum('interestIncome'),
    interestExpense: sum('interestExpense'),
    fees: sum('noninterestIncome'),
    gains: sum('securitiesGains'),
    revenue: rows.reduce((v, r) => v + revenue(r), 0),
    direct: sum('noninterestExpense'),
    payout: sum('payout'),
    allocated: sum('allocated'),
    overhead: sum('overhead'),
    tax: sum('incomeTax') + sum('taxShare'),
    ftp: sum('ftp'),
    oci: sum('oci'),
    cash: sum('cash'),
    rwa: sum('rwa') / months,
    averageBalance: sum('balance') / months,
    originations: sum('originations'),
    transactions: sum('transactions'),
    accounts: sum('accounts') / months,
    realizedRate: ratio(12 * (sum('interestIncome') - sum('interestExpense')), sum('balance')),
    price: ratio(sum('noninterestIncome'), sum('transactions')),
  };
}
function branchBridge(parts: EngineParts, s: GameState, rows: Row[]) {
  const offices = networkView(parts.catalog, parts.markets, s)?.offices;
  if (!offices) return null;
  const deposits = rows.filter((r) => ['consumerDeposits', 'businessDeposits'].includes(r.line));
  const p = contribution(deposits, 1, null);
  const annual = (k: 'margin' | 'staff' | 'fees' | 'occupancy' | 'accountCosts' | 'contribution') =>
    offices.reduce((v, r) => v + r[k], 0);
  const office = annual('contribution'),
    margin = annual('margin'),
    fees = annual('fees');
  const costs = annual('staff') + annual('occupancy') + annual('accountCosts');
  const pricing = ((p.ftp - p.interestExpense + p.interestIncome) * 12) / 100 - margin;
  const charges = (p.fees * 12) / 100 - fees;
  const expenses = costs - ((p.direct + p.allocated + p.overhead) * 12) / 100;
  const loaded = (p.pretax * 12) / 100;
  if (Math.abs(office + pricing + charges + expenses - loaded) > 0.005)
    throw new UntiedError('Branch attribution mismatch');
  // A current management estimate. The county stock identifies deposit shares,
  // not individual customer homes. Leave an unlocated amount when no weight exists.
  const weights = offices.map((o) => o.deposits);
  const located = weights.some(Boolean);
  const components = ['revenue', 'ftp', 'direct', 'allocated', 'overhead', 'tax', 'capital'] as const;
  const shares = new Map(components.map((k) => [k, split(p[k], weights)]));
  const byOffice = offices.map((o, i) => {
    const part = (key: (typeof components)[number]) => Number(shares.get(key)?.[i]);
    const revenue = part('revenue'),
      ftp = part('ftp'),
      direct = part('direct'),
      allocated = part('allocated'),
      overhead = part('overhead'),
      tax = part('tax'),
      capital = part('capital');
    const pretax = revenue - direct - allocated - overhead;
    const net = pretax - tax;
    return {
      id: o.id,
      county: o.county,
      revenue,
      ftp,
      direct,
      allocated,
      overhead,
      pretax,
      tax,
      net,
      capital,
      raroc: ratio(12 * net, capital),
    };
  });
  const counties = Array.from(new Set(offices.map((o) => o.county)), (county) => {
    const rows = byOffice.filter((o) => o.county === county);
    const sum = (k: keyof (typeof rows)[number]) => rows.reduce((v, r) => v + Number(r[k]), 0);
    return {
      county,
      revenue: sum('revenue'),
      ftp: sum('ftp'),
      direct: sum('direct'),
      allocated: sum('allocated'),
      overhead: sum('overhead'),
      pretax: sum('pretax'),
      tax: sum('tax'),
      net: sum('net'),
      capital: sum('capital'),
      raroc: ratio(12 * sum('net'), sum('capital')),
    };
  });
  const unlocated = located ? null : p;
  if (counties.reduce((v, r) => v + r.net, unlocated?.net ?? 0) !== p.net)
    throw new UntiedError('County income mismatch');
  return {
    byOffice,
    counties,
    unlocated,
    basis:
      'Current monthly deposit contribution in cents by office deposit share. FTP included in revenue. Local annual office measures below remain independent.',
    offices,
    office,
    pricing,
    charges,
    expenses,
    loaded,
    units:
      'Annual dollars. Replace office spread, fee share and local costs with booked retail and business deposit lines including allocations. Public and wholesale funds outside this perimeter.',
  };
}
export function profitability(parts: EngineParts, s: GameState, request: ProfitRequest = {}) {
  const { catalog: c, calendar } = parts;
  const { scope = 'company', entity, dimension = 'line', sort = 'pretax' } = request;
  const statement =
    entity === undefined
      ? statements(c, calendar, s, request)
      : entityStatements(c, calendar, s, entity, request.span, request.to);
  const { from, to } = statement,
    months = to - from + 1;
  const coe = s.valuation.history.find((v) => v.claim.month === to)?.claim.coe ?? null;
  const relevant = (r: Row) =>
    entity !== undefined
      ? r.entity === entity
      : scope === 'bank'
        ? r.entity === 1
        : scope === 'parent'
          ? r.entity === 2
          : true;
  const partnered = s.businesses.cases.filter((b) => b.terms.route.mode === 'partner' && b.signed <= to);
  const closedIn = new Map<Row, number>(), opened = new Map((s.entityBooks?.services?.desks ?? []).map((d) => [d.id, d.paid]));
  /** The agreement under which an outside company runs a row's work. What a line brings on the bank's books is of the business in it that month: the last one set up by then, where the bank has had several. */
  const agreementOf = (r: Row): Case | undefined => {
    const own = partnered.find((b) => r.entity > 0 && r.product === 'business.' + String(b.id));
    if (own) return own;
    const bringing = s.businesses.cases.filter((b) => brings(b, r) && opened.has(b.id)), month = closedIn.get(r) ?? to;
    const b = bringing.findLast((one) => Number(opened.get(one.id)) < month) ?? bringing[0];
    return b && partnered.includes(b) ? b : undefined;
  };
  // What is taken out so that nothing counts twice stands by itself in every cut: beside its company's own product it would cancel that company's result.
  const key = (r: Row) => {
    if (r.entity === 0) return 'eliminations';
    if (dimension === 'partner') {
      const b = agreementOf(r);
      return b ? 'partner.' + b.id : 'unassigned';
    }
    if (dimension === 'channel') return r.line === 'mortgage' && r.segment ? r.segment : 'unassigned';
    // Home loans made for sale keep their channel where other rows keep the borrower's segment.
    if (dimension === 'segment' && r.line === 'mortgage') return c.loans.find((p) => p.id === r.product)?.segment ?? r.line;
    return String(r[dimension] || r.line);
  };
  const series = s.management.history.slice(from, to + 1).map((h) => {
    const facts = unpack(c, h);
    const revenue = allocate(facts, 'revenue').filter(relevant);
    const rwa = allocate(facts, 'rwa').filter(relevant);
    const method = request.method ?? h.method;
    for (const r of [...revenue, ...rwa]) closedIn.set(r, h.month);
    return { month: h.month, method, revenue, rwa, rows: method === 'revenue' ? revenue : rwa };
  });
  const rows = series.flatMap((h) => h.rows);
  const totals = contribution(rows, months, coe);
  const book = statement.income.totals;
  const tied = (t: typeof totals) =>
    t.net === book.netIncome &&
    t.pretax === book.pretaxIncome &&
    t.provision === book.provision &&
    t.tax === book.incomeTax &&
    t.oci === book.otherComprehensiveIncome &&
    t.interestIncome === book.interestIncome &&
    t.interestExpense === book.interestExpense &&
    t.gains === book.securitiesGains &&
    t.fees === book.noninterestIncome &&
    t.direct === book.noninterestExpense &&
    t.ftp === 0 &&
    t.allocated === 0 &&
    t.overhead === 0 &&
    statement.cashFlow.opening + t.cash === statement.cashFlow.closing;
  if (
    !tied(totals) ||
    !tied(
      contribution(
        series.flatMap((h) => h.rwa),
        months,
        coe,
      ),
    ) ||
    !tied(
      contribution(
        series.flatMap((h) => h.revenue),
        months,
        coe,
      ),
    )
  )
    throw new UntiedError('Management close does not tie to statements');
  const prior = s.management.history[from - 1];
  const previous = prior ? allocate(unpack(c, prior), request.method ?? prior.method).filter(relevant) : [];
  if (prior) for (const r of previous) closedIn.set(r, prior.month);
  const health = Array.from(new Set(rows.map(key)), (name) => {
    const select = (r: Row) => key(r) === name;
    const trend = series.map((h) => ({
      month: h.month,
      ...contribution(
        h.rows.filter(select),
        1,
        s.valuation.history.find((v) => v.claim.month === h.month)?.claim.coe ?? null,
      ),
    }));
    const last = trend.at(-1),
      first = trend.at(-2) ?? (prior ? contribution(previous.filter(select), 1, null) : null);
    const volume =
      last && first && first.realizedRate !== null
        ? ((last.averageBalance - first.averageBalance) * first.realizedRate) / 12
        : null;
    const rate =
      last && first && first.realizedRate !== null && last.realizedRate !== null
        ? (last.averageBalance * (last.realizedRate - first.realizedRate)) / 12
        : null;
    return {
      name,
      ...contribution(rows.filter(select), months, coe),
      trend: first && last ? last.pretax - first.pretax : null,
      monthly: trend,
      volume,
      rate,
      feeVolume:
        first && last && first.price !== null ? (last.transactions - first.transactions) * first.price : null,
      feePrice:
        first && last && first.price !== null && last.price !== null
          ? last.transactions * (last.price - first.price)
          : null,
      byRevenue: contribution(
        series.flatMap((h) => h.revenue.filter(select)),
        months,
        coe,
      ).pretax,
      byRwa: contribution(
        series.flatMap((h) => h.rwa.filter(select)),
        months,
        coe,
      ).pretax,
    };
  }).sort((a, b) => (b[sort] ?? -Infinity) - (a[sort] ?? -Infinity));
  const current = to === s.meta.monthIndex - 1;
  const peers = s.valuation.reports.findLast((r) => r.published <= to);
  // The work of a holding company's mortgage office is the bank's: these books show it, or are the office's own, which do not.
  const offices = scope === 'parent' ? [] : officeWork(s, from, to).filter((one) => entity === undefined || one.entity === entity);
  return structuredClone({
    from,
    to,
    dimension,
    totals,
    health,
    statement,
    series,
    peer: peers
      ? {
          through: peers.through,
          published: peers.published,
          count: peers.count,
          medianRoa: peers.medianRoa,
          rotce: peers.rotce,
          basis: 'Whole banks only',
        }
      : null,
    ...(scope==="parent"||!s.entityBooks?.syndications?{}:{syndications:s.entityBooks.syndications.flatMap(d=>d.history.filter(h=>h.month>=from&&h.month<=to).map(h=>({id:d.id,...h})))}),
    ...(scope==="parent"||!s.entityBooks?.underwriters?{}:{underwriters:s.entityBooks.underwriters.flatMap(d=>d.history.filter(h=>h.month>=from&&h.month<=to).map(h=>({id:d.id,...h})))}),
    ...(scope==="parent"||!s.entityBooks?.insurers?{}:{insurers:s.entityBooks.insurers.flatMap(d=>d.history.filter(h=>h.month>=from&&h.month<=to).map(h=>({id:d.id,...asReported(h)})))}),
    ...(scope==="parent"||!s.entityBooks?.communities?{}:{communities:s.entityBooks.communities.flatMap(d=>d.history.filter(h=>h.month>=from&&h.month<=to).map(h=>({id:d.id,...h})))}),
    ...(scope==="parent"||!s.entityBooks?.titleCompanies?{}:{titleCompanies:s.entityBooks.titleCompanies.flatMap(d=>d.history.filter(h=>h.month>=from&&h.month<=to).map(h=>({id:d.id,...h})))}),
    ...(scope==="parent"||!s.entityBooks?.dataServices?{}:{dataServices:s.entityBooks.dataServices.flatMap(d=>d.history.filter(h=>h.month>=from&&h.month<=to).map(h=>({id:d.id,...h,service:marginOf(h)})))}),
    ...(scope==="parent"||!s.entityBooks?.swaps?{}:{swaps:s.entityBooks.swaps.flatMap(d=>d.history.filter(h=>h.month>=from&&h.month<=to).map(h=>({id:d.id,...h})))}),
    ...(scope==="parent"||!s.entityBooks?.trusts?{}:{securitizations:s.entityBooks.trusts.flatMap(d=>d.history.filter(h=>h.month>=from&&h.month<=to).map(h=>({id:d.id,...h})))}),
    ...(scope==='parent'||!s.entityBooks?.services?.desks.some(d=>d.pool==='merchant')?{}:{
      merchants:s.entityBooks.services.desks.flatMap(d=>{
        const owner=d.bank?1:s.entityBooks?.children.find(x=>x.scope===d.id)?.id;
        return (entity!==undefined?owner!==entity:scope==='bank'&&owner!==1)?[]:d.history.flatMap(h=>h.merchant&&h.month>=from&&h.month<=to?
          [{id:d.id,owner,month:h.month,linked:h.merchantLinks,...h.merchant}]:[]);
      })
    }),
    ...(scope==='parent'||(entity!==undefined&&entity!==1)||!s.entityBooks?.services?.desks.some(d=>d.pool==='programs')?{}:{
      programs:s.entityBooks.services.desks.flatMap(d=>d.history.flatMap(h=>h.program&&h.month>=from&&h.month<=to?
        [{id:d.id,month:h.month,...h.program}]:[]))
    }),
    ...(scope==='parent'||(entity!==undefined&&entity!==1)||!s.entityBooks?.services?.desks.some(d=>d.pool==='ndfi')?{}:{
      ndfi:s.entityBooks.services.desks.flatMap(d=>d.history.flatMap(h=>h.ndfi&&h.month>=from&&h.month<=to?
        [{id:d.id,month:h.month,...h.ndfi,reserves:h.reserves}]:[]))
    }),
    ...(scope==='parent'||(entity!==undefined&&entity!==1)||!s.entityBooks?.services?.desks.some(d=>d.pool==='abl')?{}:{
      abl:s.entityBooks.services.desks.flatMap(d=>d.history.flatMap(h=>h.abl&&h.month>=from&&h.month<=to?
        [{id:d.id,month:h.month,...h.abl,reserves:h.reserves}]:[]))
    }),
    dealer:scope==='parent'?[]:(s.entityBooks?.services?.desks??[]).flatMap(d=>{
      const owner=s.entityBooks?.children.find(x=>x.scope===d.id)?.id;
      return !owner||(entity!==undefined?entity!==owner:scope==='bank')?[]:d.history.filter(h=>h.dealer&&h.month>=from&&h.month<=to).map(h=>({id:d.id,month:h.month,...h.dealer,bankInterest:h.dealerExpense}));
    }),
    agency:scope==='parent'?[]:(s.entityBooks?.services?.desks??[]).flatMap(d=>{
      const owner=s.entityBooks?.children.find(x=>x.scope===d.id)?.id??1;
      return entity!==undefined&&entity!==owner?[]:d.history.filter(h=>h.agency&&h.month>=from&&h.month<=to).map(h=>({id:d.id,month:h.month,...h.agency}));
    }),
    wealth:scope==='parent'?[]:(s.entityBooks?.services?.desks??[]).flatMap(d=>{
      const owner=s.entityBooks?.children.find(x=>x.scope===d.id)?.id??1;
      return entity!==undefined&&entity!==owner?[]:d.history.filter(h=>h.wealth&&h.month>=from&&h.month<=to).map(h=>({id:d.id,month:h.month,...h.wealth}));
    }),
    trust:scope==='parent'||(entity!==undefined&&entity!==1)?[]:(s.entityBooks?.services?.desks??[]).flatMap(d=>
      d.history.filter(h=>h.trust&&h.month>=from&&h.month<=to).map(h=>({id:d.id,month:h.month,...h.trust}))),
    issuing:scope==='parent'||(entity!==undefined&&entity!==1)?[]:(s.entityBooks?.services?.desks??[]).flatMap(d=>
      d.history.filter(h=>h.issuing&&h.month>=from&&h.month<=to).map(h=>({id:d.id,month:h.month,...h.issuing}))),
    cards:scope==='parent'||(entity!==undefined&&entity!==1)?[]:(s.entityBooks?.services?.desks??[]).flatMap(d=>
      d.history.filter(h=>h.cards&&h.month>=from&&h.month<=to).map(h=>({id:d.id,month:h.month,...h.cards}))),
    treasury:scope==='parent'||(entity!==undefined&&entity!==1)?[]:(s.entityBooks?.services?.desks??[]).flatMap(d=>
      d.history.filter(h=>h.treasury&&h.month>=from&&h.month<=to).map(h=>({id:d.id,month:h.month,...h.treasury}))),
    rentals:scope==='parent'||(entity!==undefined&&entity!==1)?[]:(s.entityBooks?.boxes??[]).flatMap(b=>b.history.filter(h=>h.month>=from&&h.month<=to)),
    sba:scope==='parent'||(entity!==undefined&&entity!==1)?[]:(s.entityBooks?.sba??[]).map(d=>({id:d.id,
      closes:d.history.filter(h=>h.month>=from&&h.month<=to),
      cohorts:current?s.bank.loans.sba?.filter(x=>x.desk===d.id)??[]:null})),
    equipment:(s.entityBooks?.leases??[]).flatMap(d=>{
      const owner=s.entityBooks?.children.find(x=>x.scope===d.id)?.id??1;
      if(entity!==undefined?owner!==entity:scope==='parent'||(scope==='bank'&&owner!==1))return [];
      return [{id:d.id,owner,closes:d.history.filter(h=>h.month>=from&&h.month<=to),cohorts:current?d.cohorts:null}];
    }),
    servicing:(s.entityBooks?.servicing??[]).flatMap(d=>{
      const owner=s.entityBooks?.children.find(x=>x.scope===d.id)?.id??1;
      if(entity!==undefined?owner!==entity:scope==='parent'||(scope==='bank'&&owner!==1))return [];
      return [{id:d.id,owner,closes:d.history.filter(h=>h.month>=from&&h.month<=to),
        cohorts:current?d.cohorts.map(x=>({...x,product:c.loans[x.product]?.id})):null}];
    }),
    ...(offices.length > 0 ? { offices } : {}),
    mortgageProduction:
      scope === 'parent' || (entity !== undefined && entity !== 1)
        ? []
        : (s.mortgages ?? []).flatMap((d) =>
            d.history.filter((h) => h.month >= from && h.month <= to).map((h) => ({ id: d.id, ...h })),
          ),
    programs:
      current && scope !== 'parent' && entity === undefined
        ? s.programs.partners.programs.map((p) => ({
            id: p.id,
            product: c.loans[p.product]?.id,
            originations: p.lastMonth,
            cumulative: p.lent,
            observedDefaultRatio: p.seen || null,
          }))
        : null,
    partners: partnered.flatMap((b) => {
      const records = rows.filter((r) => agreementOf(r) === b);
      return records.length && b.terms.route.mode === 'partner'
        ? [{ id: b.id, counterparty: b.terms.route.counterparty, ...contribution(records, months, coe) }]
        : [];
    }),
    unavailable: [
      'Separate loan-program profits after pooling in the product book',
      'Historical office and county P&L',
      'Published line returns',
      ...(s.mortgages ? ['Channels outside identified mortgage production'] : ['Channel P&L']),
      'MSA P&L',
      'Historical loan vintage P&L',
      'Statutory capital until a regulated dealer or insurer operates',
    ],
    branches:
      current && months === 1 && scope !== 'parent' && entity === undefined
        ? branchBridge(parts, s, rows)
        : null,
    vintage: current && scope !== 'parent' && entity === undefined ? vintageBalances(c, s, to) : null,
  });
}
