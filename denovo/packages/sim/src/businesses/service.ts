import {badOrder,merchantBar,type MerchantClose} from './merchant';
import type {MerchantAction} from '@denovo/config';
import {conflict,conflictBar,type ProgramClose} from './baas';
import type {ProgramAction} from '@denovo/config';
import {invalidNdfiOrders,ndfiBar,type Ndfi} from './ndfi';
import {ablBar,invalidAblOrders,type Abl} from './abl';
import type {Instructions} from '@denovo/config';
import {conflictingRenewal,invalidOrders,warehouseBar,type Warehouse} from './warehouse';
import type {NdfiOrders} from '@denovo/config';
import type {AblOrders} from '@denovo/config';
import type {WarehouseOrders} from '@denovo/config';
import {invalidNotice,noticeBar,type Interbank} from './correspondent';
import type {dealerFlows,Movement} from './dealer';
import {type Delivery,type DealerReceipt,brokerProgram} from '@denovo/config';
import type {AgencyClose} from './agency';
import type {CustodyClose} from './brokerage-books';
import type {BrokeragePolicy} from '@denovo/config';
import type { WealthEvidence } from './wealth-validation';
import type { TrustBasis } from './trust-validation';
import type {TrustRelease,TrustModule} from '@denovo/config';
import type {TrustClose} from './trust';
import type {IssuingClose} from './issuing';
import {
  groupConfig,
  PLATFORM_TIERS,
  serviceEdits,
  type ServiceEdits,
  serviceRoutes,
  type BusinessCase,
  type ServiceConfig,
  type IssuePolicy, type ServicePolicy,
  type ServicePool,
  type ServiceTemplate,
} from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import type { DecisionPatch, ValidationResult } from '../game/decisions';
import { totalAssets } from '../bank/measures';
import { rolePay, wageIndexes } from '../game/staffing';
import { tierOf, technologyEffects } from '../game/technology';
import { ledgerBalance } from '../bank/bank';
import { roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import type { EngineParts } from '../game/month/parts';
import type { Provider, CountyPool } from './demand';
import type {CardClose} from './cards';
import { profile } from './powers';
import { ANOTHER_MONTH, firstOf, NOT_FILLED_IN, refused } from './refusals';
import { serviceHanded, takenBack } from './who-decides';

export interface Team {
  producers: number;
  support: number;
  managers: number;
}
import type {Interface,Transfer,TreasuryClose} from './treasury';
import type {TreasuryTerms} from '@denovo/config';
import type {WealthClose} from './wealth';
export interface Desk {
  merchant?:MerchantAction;
  digital?:number;
  order?:ProgramAction;
  ndfiOrders?:NdfiOrders;
  ablOrders?:AblOrders;
  warehouseOrders?:WarehouseOrders;
  instructions?:Instructions;
  delivery?:{month:number;order:Delivery};
  recovery?:DealerReceipt;
  agencyOpening?:AgencyClose;
  wealthBasis?:WealthEvidence[];
  wealthOpening?:Pick<WealthClose,'insuranceClaim'|'dataClaim'|'rows'|'claim'|'linked'|'score'|'total'>;
  fiduciary?: {id:number;name:TrustModule;paid:number}[];
  trustBasis?: TrustBasis[];
  trustOpening?: Pick<TrustClose, 'claim' | 'linked' | 'rows' | 'total'>;
  departed?:number;
  release?:TrustRelease;
  issuing?:IssuePolicy;
  brokerage?:BrokeragePolicy;
  ownership?: { month: number; existing: number | null };
  modules?:Interface[];
  terms?:TreasuryTerms;
  own?:OwnTerms;
  transfer?:Transfer;
  changed?:number;
  id: number;
  pool: ServicePool;
  bank: boolean;
  paid: number;
  exit?: number;
  completed?: number;
  policy: ServicePolicy;
  team: Team;
  hires: { due: number; team: Team }[];
  history: ServiceClose[];
}
/** The player's own terms, kept beside what a rule had in force while that goes on by hand (`who-decides.ts`): its clients', and the policy whose pace or posture was held. */
export type OwnTerms = Partial<Readonly<{ terms: TreasuryTerms; issuing: IssuePolicy; brokerage: BrokeragePolicy; policy: ServicePolicy }>>;
export interface Services {
  advisers?: Provider[];
  desks: Desk[];
  markets: CountyPool[];
}
export const emptyTeam = (): Team => ({ producers: 0, support: 0, managers: 0 });
export function startDesk(c: Catalog, b: BusinessCase, month: number, mode: ServicePolicy['mode']): Desk | null {
  const pool = serviceRoutes[b.terms.line];
  const program=brokerProgram(b.terms.wealth);
  if (!pool) return null;
  return {
    id: b.id,
    pool,
    bank: profile(c, b.terms.line).entity === 'bank',
    paid: month,
    ...(b.terms.trust?{fiduciary:[]}:{}),
    ...(program?{brokerage:program.policy}:{}),
    ...(b.terms.issuing?{issuing:b.terms.issuing.policy}:{}),
    policy: { ...c.config.service.defaults,...(b.terms.platform?{growth:c.config.baas.growth}:{}), mode },
    team: b.terms.trust?{...emptyTeam(), producers:1}:emptyTeam(),
    hires: [],
    history: [],
  };
}

type ServiceLines = ServiceEdits['lines'];
const NOT_THAT_FILE = 'One of its files is not open to that order now, or orders for its files are signed this month.';

/** Why the first order for a card processor's agreement that is refused is refused. */
function merchantWhy(s: GameState, desks: readonly Desk[] | undefined, lines: ServiceLines, month: number): string {
  for (const { id, merchant: o } of lines) {
    const d = desks?.find((x) => x.id === id), b = s.businesses.cases.find((x) => x.id === id);
    if (!o) continue;
    const why = !b || !d ? 'The bank has no such business set up.' : d.merchant ? 'An order for its agreement with the processor is signed this month already. Withdraw that one to give another.' : b.pending ? 'It is to be closed, raised or started again this month, and takes no other order beside that.' : merchantBar(b, d, o, month);
    if (why) return why;
  }
  return NOT_FILLED_IN;
}
export const PROGRAM_SIGNED = 'An order for one of its programs is signed this month already. Withdraw that one to give another.';
/** The same of an order for an outside program, or of what is spent on finding its customers. */
function programWhy(s: GameState, desks: readonly Desk[] | undefined, lines: ServiceLines): string {
  for (const { id, program: o, digital } of lines) {
    if (!o && digital === undefined) continue;
    const d = desks?.find((x) => x.id === id);
    const why = d?.pool !== 'programs' ? 'The program is not open to that order now, or an order for it is signed this month.' : d.completed !== undefined ? 'It has wound down for good.' : !o ? null : d.order ? PROGRAM_SIGNED : conflictBar(s, d, o);
    if (why) return why;
  }
  return NOT_FILLED_IN;
}
export const BANKS_SIGNED = 'An order for its client banks is signed this month already. Withdraw that one to give another.';
/** The same of orders for the client banks. */
function banksWhy(desks: readonly Desk[] | undefined, lines: ServiceLines, month: number): string {
  for (const { id, interbank: x } of lines) {
    if (!x) continue;
    const d = desks?.find((y) => y.id === id), banks = d?.history.at(-1)?.interbank?.banks;
    const why = d?.pool !== 'correspondent' ? 'One of the client banks is not open to that order now, or orders for them are signed this month.' : d.instructions ? BANKS_SIGNED : d.completed !== undefined ? 'It has wound down for good.'
      : x.successor && d.exit === undefined ? 'Its client banks are handed over only while it winds down. Close it first.' : x.notices.map((n) => noticeBar(banks?.find((v) => v.id === n.id), n, month, x.recall)).find((one) => one !== null);
    if (why) return why;
  }
  return NOT_FILLED_IN;
}
export const FILES_SIGNED = 'Orders for its borrowers are signed this month already. Withdraw those to give others.';
/** The same of orders for the borrowers of a lending desk, in the order the three kinds of desk are checked in. */
function filesWhy(s: GameState, desks: readonly Desk[] | undefined, lines: ServiceLines, month: number): string {
  for (const pool of ['ndfi', 'abl', 'warehouse'] as const)
    for (const line of lines) {
      const o = line[pool], d = desks?.find((x) => x.id === line.id);
      if (!o) continue;
      const last = d?.history.at(-1), exit = d?.exit !== undefined;
      const why = d?.pool !== pool ? NOT_THAT_FILE : d.ndfiOrders ?? d.ablOrders ?? d.warehouseOrders ? FILES_SIGNED : d.completed !== undefined ? 'It has wound down for good.' : conflictingRenewal(s, line.id, o) ? 'The business is to be closed this month and renews no line.'
        : line.ndfi && pool === 'ndfi' ? ndfiBar(line.ndfi, last?.ndfi?.book, month, exit) : line.abl && pool === 'abl' ? ablBar(line.abl, last?.abl?.book, month, exit) : line.warehouse ? warehouseBar(line.warehouse, last?.warehouse?.book, month, exit) : null;
      if (why) return why;
    }
  return NOT_FILLED_IN;
}
export function editServices(s: GameState, p: DecisionPatch, mode: ServicePolicy['mode']): ValidationResult | null {
  const desks = s.entityBooks?.services?.desks;
  if (desks?.some(d=>d.order&&conflict(s,d,d.order))||desks?.some(d=>d.ndfiOrders&&conflictingRenewal(s,d.id,d.ndfiOrders)) || desks?.some(d=>d.ablOrders&&conflictingRenewal(s,d.id,d.ablOrders)) || desks?.some(d => d.warehouseOrders && conflictingRenewal(s, d.id, d.warehouseOrders)))
    return refused('service', 'It would undo an order signed for one of its contracts this month.');
  const edit = p.service !== undefined ? serviceEdits.safeParse(p.service) : null;
  const month = s.meta.monthIndex;
  // The checks as they always stood, in their order: the first that fails says why.
  const why = !edit ? null : !edit.success ? NOT_FILLED_IN : edit.data.month !== month ? ANOTHER_MONTH : firstOf([
    [() => edit.data.lines.some(({ id }) => !desks?.some((d) => d.id === id)), 'The bank has no such business set up.'],
    [() => edit.data.lines.some(({id,merchant:o})=>{
        if(!o)return false;
        const d=desks?.find(x=>x.id===id),b=s.businesses.cases.find(x=>x.id===id);
        return !b||!d||!!d.merchant||!!b.pending||badOrder(b,d,o,month);
      }), merchantWhy(s, desks, edit.data.lines, month)],
    [() => edit.data.lines.some(({id,program:o,digital})=>{
        if(!o&&digital===undefined)return false;
        const d=desks?.find(d=>d.id===id);
        return d?.pool!=='programs'||d.completed!==undefined||!!o&&(!!d.order||conflict(s,d,o));
      }), programWhy(s, desks, edit.data.lines)],
    [() => edit.data.lines.some(({id,ndfi:o})=>{
        if(!o)return false;
        const d=desks?.find(d=>d.id===id);
        return d?.pool!=='ndfi'||!!d.ndfiOrders||d.completed!==undefined||
          conflictingRenewal(s,id,o)||invalidNdfiOrders(o,d.history.at(-1)?.ndfi?.book,month,d.exit!==undefined);
      }), filesWhy(s, desks, edit.data.lines, month)],
    [() => edit.data.lines.some(({id,abl:o})=>{
        if(!o)return false;
        const d=desks?.find(d=>d.id===id);
        return d?.pool!=='abl'||!!d.ablOrders||d.completed!==undefined||
          conflictingRenewal(s,id,o)||invalidAblOrders(o,d.history.at(-1)?.abl?.book,month,d.exit!==undefined);
      }), filesWhy(s, desks, edit.data.lines, month)],
    [() => edit.data.lines.some(({id,warehouse:o})=>{
        if(!o)return false;
        const d=desks?.find(d=>d.id===id);
        return d?.pool!=='warehouse'||!!d.warehouseOrders||d.completed!==undefined||
          conflictingRenewal(s,id,o)||invalidOrders(o,d.history.at(-1)?.warehouse?.book,month,d.exit!==undefined);
      }), filesWhy(s, desks, edit.data.lines, month)],
    [() => edit.data.lines.some(({id,interbank:x})=>{
        if(!x)return false;
        const d=desks?.find(d=>d.id===id);
        const last=d?.history.at(-1)?.interbank;
        return d?.pool!=='correspondent'||!!d.instructions||d.completed!==undefined||
          (!!x.successor&&d.exit===undefined)||x.notices.some(n=>{
            const r=last?.banks.find(v=>v.id===n.id);
            return invalidNotice(r,n,month,x.recall);
          });
      }), banksWhy(desks, edit.data.lines, month)],
    [() => edit.data.lines.some(row=>{
        if(!row.delivery&&!row.receipt)return false;
        const d=desks?.find(d=>d.id===row.id);
        const b=s.businesses.cases.find(b=>b.id===row.id);
        const from=s.businesses.cases.find(b=>b.id===row.delivery?.source);
        return !d||!b?.terms.wealth?.dealer||!!d.delivery||!!d.recovery||
         (!!row.receipt&&(row.receipt.chargedMonth!==month-1||row.receipt.paid>(d.history.at(-1)?.dealer?.charged??0)))||
         (!!row.delivery&&(b.status!=='effective'||b.pending||from?.status!=='effective'||from.pending||
          !from.terms.wealth?.network?.brokerage||from.terms.route.mode!=='partner'||from.terms.route.counterparty!==row.delivery.provider||
          !desks?.some(x=>x.id===from.id&&x.history.at(-1)?.stock)));
      }), 'Accounts are delivered only from the bank’s investment program with an outside broker to its own broker-dealer, both at work, and a recovery only against the last month’s loss.'],
    [() => edit.data.lines.some(row => row.linkedDeposits !== undefined &&
        (!brokerProgram(s.businesses.cases.find(b => b.id === row.id)?.terms.wealth)?.sweep ||
          desks?.find(d => d.id === row.id)?.exit !== undefined)), 'What clients hold elsewhere counts only for a brokerage that sweeps cash into deposits and is not closing.'],
    [() => edit.data.lines.some((row) => !desks?.some((d) => d.id === row.id && (!row.brokerage || (d.brokerage && d.exit===undefined)) && (!row.issuing || (d.issuing && d.exit===undefined && (!s.businesses.cases.find(b=>b.id===d.id)?.terms.issuing?.coBrand || row.issuing.reward.kind!=='none'))))),
      'Its terms for clients cannot be set in that way: it is closing, or its partner’s card must carry a reward.'],
  ]);
  if (why) return refused('service', why);
  if (!s.entityBooks?.services || !desks || (!edit && !p.style && !p.modes?.staffing)) return null;
  s.entityBooks = {
    ...s.entityBooks,
    services: {
      ...s.entityBooks.services,
      desks: desks.map((d) => {
        const change = edit?.data?.lines.find((l) => l.id === d.id);
        return change
          ? { ...d, policy: change.policy.mode !== 'manual' && takenBack(s) ? serviceHanded(s, d, 'manual', change.policy) : change.policy,
              ...(change.merchant?{merchant:change.merchant}:{}),...(change.program?{order:change.program}:{}),...(change.digital!==undefined?{digital:change.digital}:{}),
              ...(change.ndfi?{ndfiOrders:change.ndfi}:{}),...(change.abl?{ablOrders:change.abl}:{}),...(change.warehouse?{warehouseOrders:change.warehouse}:{}),
              ...(change.interbank?{instructions:change.interbank}:{}),
              ...(change.delivery?{delivery:{month:s.meta.monthIndex,order:change.delivery}}:{}),
              ...(change.receipt?{recovery:change.receipt}:{}),
              ...(change.linkedDeposits !== undefined ? {ownership:{month:s.meta.monthIndex,existing:change.linkedDeposits}} : {}),
              ...(change.brokerage?{brokerage:change.brokerage}:{}),...(change.issuing?{issuing:change.issuing}:{}) }
          : p.style || p.modes?.staffing
            ? { ...d, policy: serviceHanded(s, d, mode) }
            : d;
      }),
    },
  };
  return null;
}

/** The team once those due by the month are in. */
function arrived(d: Desk, month: number) {
  const team = { ...d.team };
  for (const h of d.hires) if (h.due <= month) for (const k of ['producers', 'support', 'managers'] as const) team[k] += h.team[k];
  return team;
}
/** Whether a desk has the people the month will ask for before it hands anybody on (`plan`'s `staffing`), as they stand with those who start in it: for a view of a closing. */
export function crewed(c: Catalog, d: Desk, b: BusinessCase, month: number): boolean {
  const t = c.config.service.pools[d.pool], { route } = b.terms, team = arrived(d, month), least = Math.max(t.minimum, 'producers' in route ? route.producers : 0);
  return isOutsourced(b, d) || (team.producers >= least && team.support >= least * t.supportRatio && team.managers >= least * t.managerRatio);
}
export function shift(d: Desk, wanted: Team, month: number, staffLag: number, producerLag: number, freeze: boolean) {
  const cuts = emptyTeam();
  const pending = emptyTeam();
  for (const h of d.hires) {
    const target = h.due <= month ? d.team : pending;
    for (const k of ['producers', 'support', 'managers'] as const) target[k] += h.team[k];
  }
  d.hires = d.hires.filter((h) => h.due > month);
  for (const k of ['producers', 'support', 'managers'] as const) {
    cuts[k] = Math.max(0, d.team[k] - wanted[k]);
    d.team[k] -= cuts[k];
    const need = wanted[k] - d.team[k] - pending[k];
    if (!freeze && need > 0)
      d.hires.push({ due: month + (k === 'producers' ? producerLag : staffLag), team: { ...emptyTeam(), [k]: need } });
  }
  return cuts;
}

export function capacity(t: ServiceTemplate, team: Team, ramp: number, productivity: number) {
  return (
    Math.min(team.producers, team.support / t.supportRatio, team.managers / t.managerRatio) *
    t.capacity *
    ramp *
    productivity
  );
}

/** Whether an outside company brings the people, so that the bank hires none. */
export const isOutsourced = (b: BusinessCase, d: Pick<Desk, 'brokerage'>) =>
  b.terms.route.mode === 'partner' && b.terms.merchant?.model !== 'iso' && !b.terms.platform && !b.terms.ndfi && !b.terms.abl && !b.terms.warehouse && !b.terms.correspondent && !b.terms.trust && !d.brokerage;
/** Whether what the last month left, or the bank's own standing, has a department head take nobody new. */
export const isStressed = (s: GameState, b: BusinessCase, last: ServiceClose | undefined) =>
  !!last?.merchant?.finding || !!last?.agency?.complaints || !!last?.wealth?.attrition || !!(b.terms.trust && last?.trust?.attrition) || !!(last?.queue ?? 0) || !s.bank.capital?.wellCapitalized || !!s.enforcement.held;

export function plan(
  c: Catalog,
  markets: EngineParts['markets'],
  s: GameState,
  d: Desk,
  b: BusinessCase,
  month: number,
  available: number,
): Plan {
  const cfg = c.config.service,
    t = b.terms.trust?c.config.trust.team:cfg.pools[d.pool],
    p = d.policy,
    route = b.terms.route;
  const partner = route.mode === 'partner',
    lift = route.mode === 'liftout';
  const last = d.history.at(-1);
  const opening = last?.stock ?? 0,
    backlog = last?.queue ?? 0;
  const outsourced = isOutsourced(b, d);
  const minimum = outsourced ? 0 : Math.max(t.minimum, 'producers' in route ? route.producers : 0);
  const running = !!last?.merchant?.outstanding||!!last?.program?.due||!!last?.program?.book.programs.length||!!last?.ndfi?.stock || !!last?.abl?.stock || !!last?.warehouse?.stock || !!last?.interbank?.outstanding || !!last?.issuing?.outstanding || b.status !== 'runoff' || opening > 0 || backlog > 0;
  const authority = b.status === 'effective' && !b.pending;
  const stressed = isStressed(s, b, last);
  const delegated = p.mode === 'delegated';
  const price = p.pricing;
  const growth = authority && (!delegated || !stressed) ? p.growth : 0;
  const posture = c.config.staffing.postures[p.mode !== 'manual' && s.decisions?.staffingLean ? 'lean' : p.posture];
  const need = Math.ceil(((opening + backlog + growth) * posture) / t.capacity);
  const target = Math.min(p.maximum, p.producers ?? Math.max(minimum, need));
  const goal =
    outsourced || !running
      ? 0
      : b.status === 'runoff'
        // Those a rule was only keeping until it could pay them off go now.
        ? Math.max(b.terms.wealth?minimum:1, last && last.goal < last.team.producers ? Math.min(last.goal, d.team.producers) : d.team.producers)
        : authority
          ? target
          : Math.max(d.team.producers, target);
  const hiring = c.config.staffing.hiring;
  const assets = totalAssets(c, s.bank.ledger.balances) / 100;
  const index = s.staff.payIndex * wageIndexes(c.config.staffing, markets, s).head;
  const pay = (team: Team) =>
    roundHalfAway(
      ((team.producers * rolePay(c.config.staffing, t.producer, assets) * (b.terms.agency?c.config.agency.salary/Number(c.config.staffing.roles[t.producer]?.salary):1) +
        team.support * rolePay(c.config.staffing, t.support, assets) +
        team.managers * rolePay(c.config.staffing, t.manager, assets)) *
        index *
        100) /
        MONTHS_PER_YEAR,
    );
  const fixed = running ? roundHalfAway(t.fixed * (partner ? cfg.partnerCost : 1) * s.staff.prices) : 0;
  const crew = (n: number): Team => ({ producers: n, support: n * t.supportRatio, managers: n * t.managerRatio });
  // By a rule a company lets nobody go whose severance its own cash does not cover beside the month's people and systems: they are kept until it does. `goal` still says how many it calls for.
  let staffedAt = goal,
    wanted = crew(goal);
  if (!d.bank && p.mode !== 'manual' && authority && running && !outsourced) {
    const now = arrived(d, month), kinds = ['producers', 'support', 'managers'] as const;
    const least = (n: number) => { const w = crew(n), out = emptyTeam(), stay = emptyTeam(); for (const k of kinds) { out[k] = Math.max(0, now[k] - w[k]); stay[k] = now[k] - out[k]; } return kinds.some((k) => out[k]) ? pay(stay) + roundHalfAway(pay(out) * hiring.severanceMonths) + fixed : 0; };
    while (staffedAt < now.producers && least(staffedAt) > Math.max(0, available)) staffedAt++;
    wanted = crew(staffedAt);
    if (least(staffedAt) > Math.max(0, available)) for (const k of kinds) wanted[k] = Math.max(wanted[k], now[k]);
  }
  const cuts = shift(
    d,
    wanted,
    month,
    hiring.staffMonths,
    lift ? hiring.staffMonths : hiring.producerMonths,
    !!s.decisions?.staffing.hiringFreeze || (!authority && !b.terms.wealth && !b.terms.trust && !(b.status === 'runoff' && running)) || available <= t.fixed,
  );
  const payroll = pay(d.team),
    severance = roundHalfAway(pay(cuts) * hiring.severanceMonths);
  const termination =
    d.exit === month
      ? roundHalfAway(t.fixed * (partner ? cfg.partnerCost : 1) * s.staff.prices * c.config.profit.terminationMonths)
      : 0;
  const funding = available >= fixed + payroll + severance + termination && available > 0;
  const digital = tierOf(s.technology, 'digital');
  const technology = (partner&&b.terms.merchant?.model!=='iso'&&!b.terms.platform&&!b.terms.ndfi&&!b.terms.abl&&!b.terms.warehouse&&!b.terms.correspondent&&!d.brokerage) || PLATFORM_TIERS.indexOf(digital) >= PLATFORM_TIERS.indexOf(t.digital);
  const compliance = s.compliance.strength.every((v) => v >= cfg.compliance);
  const staffed =
    d.team.producers >= minimum &&
    d.team.support >= minimum * t.supportRatio &&
    d.team.managers >= minimum * t.managerRatio;
  const months = d.team.producers > 0 ? (last?.months ?? 0) + 1 : 0;
  const ramp = 'rampMonths' in route ? Math.min(1, months / route.rampMonths) : 1;
  const limit = !running
    ? 0
    : outsourced
      ? d.pool==='cards'?c.config.cards.partnerCapacity:cfg.partnerCapacity
      : Math.min(d.bank&&d.brokerage?cfg.partnerCapacity:Infinity,capacity(t, d.team, ramp, technologyEffects(c, s.technology).crossSell));
  const operational = technology && compliance && running;
  // Reserve the next step and all existing service first, before receipts.
  const room =
    authority && operational && staffed && funding
      ? Math.max(
          0,
          Math.min(
            growth,
            limit * p.utilization - opening - backlog,
            (available - payroll - severance - fixed - roundHalfAway(t.step * s.staff.prices)) /
              Math.max(1, t.each * s.staff.prices) -
              opening -
              backlog,
          ),
        )
      : 0;
  const portable =
    lift && room > 0 && !last?.transferred
      ? route.portableClients * (1 - route.attrition) * (1 - route.disputeRisk)
      : 0;
  return {
    month,
    prices: s.staff.prices,
    policy: { ...p },
    goal,
    price,
    growth,
    authority,
    operational,
    staffing: staffed,
    funding,
    technology,
    compliance,
    room,
    limit,
    months,
    ramp,
    portable,
    transferred: !!last?.transferred || portable > 0,
    team: { ...d.team },
    opening,
    backlog,
    payroll,
    severance,
    termination,
    fixed,
  };
}
export interface Plan {
  resources?:{cash:number;floor:number;room:number;target:number};
  handoff?:Transfer;
  notice?:number;
  scanner?: boolean;
  commercialCards?:number;
  modules?:number[];
  terms?:TreasuryTerms;
  month: number;
  prices: number;
  policy: ServicePolicy;
  goal: number;
  price: ServicePolicy['pricing'];
  growth: number;
  authority: boolean;
  operational: boolean;
  staffing: boolean;
  funding: boolean;
  technology: boolean;
  compliance: boolean;
  room: number;
  limit: number;
  months: number;
  ramp: number;
  portable: number;
  transferred: boolean;
  team: Team;
  opening: number;
  backlog: number;
  payroll: number;
  severance: number;
  termination: number;
  fixed: number;
}

export function serviceCosts(
  cfg: ServiceConfig,
  t: ServiceTemplate,
  stock: number,
  backlog: number,
  limit: number,
  share: number,
  price: ServicePolicy['pricing'],
  prices: number,
  useTemplateFee = true,
) {
  const workload = stock + backlog,
    done = Math.min(limit, workload);
  const queue = workload - done;
  // Arrears are service tasks, not a second billable sale.
  const served = Math.min(stock, Math.max(0, done - backlog));
  // The live treasury desk settles actual invoices after deposit clearing.
  const gross = useTemplateFee ? roundHalfAway(served * t.fee * cfg.pricing[price]) : 0;
  const revenue = roundHalfAway(gross * share);
  return {
    workload,
    done,
    queue,
    served,
    gross,
    revenue,
    payout: roundHalfAway(revenue * t.payout),
    unitCost: roundHalfAway(done * t.each * prices),
    step: stock >= t.stepAt ? roundHalfAway(t.step * prices) : 0,
  };
}
export interface ServiceClose extends Plan, ReturnType<typeof serviceCosts> {
  dealerExpense?:number;
  dealer?:ReturnType<typeof dealerFlows>;
  movement?:Movement;
  agency?:AgencyClose;
  wealth?:WealthClose;
  custody?:CustodyClose;
  trust?:TrustClose;
  cards?:CardClose;
  issuing?:IssuingClose;
  treasury?:TreasuryClose;
  merchant?:MerchantClose;
  merchantLinks?:{leads:number;accounts:number;balance:number;unit:number};
  program?:ProgramClose;
  ndfi?:Ndfi;
  abl?:Abl;
  warehouse?:Warehouse;
  interbank?:Interbank;
  reserves?:{overlay:number;acl:number;unused:number;provision:number};
  stock: number;
  lost: number;
  asked: number;
  won: number;
  refused: number;
  cross: number;
  attached: number;
  referrals: number;
  moved: number;
  shared: number;
  unpaid: number;
}
export function deskCash(c: Catalog, s: GameState, d: Pick<Desk,"id">) {
  const sub = s.entityBooks?.children.find((x) => x.scope === d.id);
  const owner = sub ?? s.bank;
  const at = (code: string) => ledgerBalance(c, owner.ledger, code);
  return (
    at(c.roles.cash) -
    owner.tax.payable +
    at(c.roles.accruedExpenses) +
    (sub?s.entityBooks?.services?.desks.find(x=>x.id===d.id)?.history.at(-1)?.merchant?.restricted??0:s.bank.merchantPayable??0) +
    at(c.roles.accruedInterestPayable) +
    (sub ? 0 : at(groupConfig.dividendPayable))
  );
}
export function external(services: Services | undefined, period: number) {
  let result = 0;
  for (const d of services?.desks ?? [])
    if (d.bank) {
      const h=d.history.findLast((r)=>r.month===period);
      result+=h?.program?.fees??h?.treasury?.hard??h?.revenue??0;
    }
  return result;
}
