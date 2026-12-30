/**
 * Every order the engine takes, in one table (the regression gate of the review of Phase 9): what `submitDecisions` reads of a patch,
 * and each kind of order such a field may carry. An order added to the engine and not here fails `order-gate.test.ts`, by its fields
 * as the engine reads them and by its kinds as the config's schemas and the engine's types list them.
 */
import type { AbsOrder, BusinessCommand, CommonCommand, CommunityOrder, DisclosureCommand, DividendCommand, EntityOrder, HedgeInstrument, InstrumentCommand, InsurerOrder, Issue, LeaseOrder, MortgageOrder, OfficeKind, Platform, RatingCommand, SbaOrder, ServiceEdits, ServicesOrder, ServicingOrder, SwapOrder, SyndicationOrder, Tenure, TitleCompanyOrder, TreasuryOrder, TrustRelease, UnderwriterOrder } from '@denovo/config';
import { handoverOf, renewAgreement } from '@denovo/config';
import { exposure } from '../src/businesses/powers';
import type { DecisionPatch, Engine, GameState, HedgeOrder, LoanActionKind, OfficeActionOrder, SecurityOrder } from '../src/index';

/** Where an order is given: the game, its engine, and the business it is for, where it is for one. */
export interface At { readonly engine: Engine; readonly s: GameState; readonly id: number }
/** The order made out for the game as it stands; null where the game has nothing to give it on. */
export type Make = (x: At) => DecisionPatch | null;
type Makes = Make | readonly Make[];
type Kinds<K extends PropertyKey> = Readonly<Record<K, Makes>>;
type Parts<T> = Kinds<Exclude<keyof T, 'month' | 'id'>>;

const now = ({ s }: At) => s.meta.monthIndex;
const caseOf = ({ s, id }: At) => s.businesses.cases.find((b) => b.id === id);
const deskOf = ({ s, id }: At) => s.entityBooks?.services?.desks.find((d) => d.id === id);
/** A field of an order for a business, dated and for it. */
const dated = (key: keyof DecisionPatch, make: (x: At) => object | null): Make => (x) => { const own = make(x); return own && ({ [key]: { month: now(x), id: x.id, ...own } } as DecisionPatch); };
const business = (action: BusinessCommand['action'], more: (x: At) => object | null = () => ({})): Make => dated('business', (x) => { const own = more(x); return own && { action, ...own }; });
const money = (action: EntityOrder['action'], amount: (x: At) => number | null): Make => (x) => { const sum = amount(x); return sum === null || !caseOf(x) ? null : { entityOrders: [{ month: now(x), id: x.id, action, amount: sum }] }; };
const service = (more: (x: At) => object | null): Make => (x) => { const desk = deskOf(x), own = desk && more(x); return own ? { service: { month: now(x), lines: [{ id: x.id, policy: desk.policy, ...own }] } } as DecisionPatch : null; };
const stock = (action: Exclude<CommonCommand['action'], 'cancel'>, more: (price: number) => object = (price) => ({ shares: 1000, price, minimum: 1 })): Make => ({ engine, s }) => {
  const quote = engine.common(s).prices.find((row) => row.action === action)?.quote ?? engine.common(s).prices.find((row) => row.quote)?.quote;
  return quote ? { common: { authorized: true, issuer: s.organization.parent ? 2 : 1, action, shares: 0, price: 0, minimum: 0, settle: s.meta.monthIndex + 2, ...more(quote.price) } as CommonCommand } : null;
};
/** The calendar year of the month to be played. */
const yearOf = (s: GameState) => 2026 + Math.floor((s.meta.monthIndex + 6) / 12);
const entity = (s: GameState) => (s.organization.parent ? 2 : 1);
const note = (action: Extract<InstrumentCommand['action'], 'draw' | 'repay' | 'call' | 'tender' | 'purchase' | 'dividend'>): Make => ({ engine, s }) => {
  const issue = engine.instruments(s).issues.find((i) => i.retired === null && (action === 'draw' || action === 'repay' ? i.terms.kind === 'line' : i.terms.kind === 'preferred'));
  return issue ? { instrument: { authorized: true, entity: issue.terms.entity, action, id: issue.id, amount: action === 'dividend' ? (issue.dividend ?? 0) : action === 'call' ? issue.par : 100_000 } } : null;
};
/** The parties and terms an issue of each kind is made on. */
const ISSUES = { preferred: [1, 'fixed', 0], sub: [1, 'fixed', 120], perpetual: [1, 'fixed', 0], line: [2, 'floating', 36], term: [2, 'fixed', 36], senior: [2, 'fixed', 60] } as const satisfies Readonly<Record<Issue['kind'], readonly [entity: 1 | 2, rate: Issue['rate'], months: number]>>;
const issue = (kind: Issue['kind']): Make => ({ s }) => {
  const [entity, rate, months] = ISSUES[kind];
  return entity === 2 && !s.organization.parent ? null : { instrument: { authorized: true, entity, action: 'issue', kind, rate, months, amount: 100_000_000 } };
};
/** A class of security the bank may hold, by its id. */
const classAt = ({ engine }: At, id: string) => engine.catalog.securities.findIndex((one) => one.id === id);
const trade = (id: string, more: object): Make => (x) => { const classIndex = classAt(x, id); return classIndex < 0 ? null : { orders: [{ classIndex, ...more } as SecurityOrder] }; };
const loans = (action: LoanActionKind, more: object = {}): Make => ({ s }) => { const loan = s.bank.loans.material.loans.find((l) => l.stage === 0) ?? s.bank.loans.material.loans[0]; return loan ? { loanActions: [{ loan: loan.id, action, ...more }] } : null; };
const office = (action: OfficeActionOrder['action'], more: object = {}): Make => ({ s }) => { const own = s.premises.offices.find((one) => one.id > 0) ?? s.premises.offices[0]; return own ? { officeActions: [{ office: own.id, action, ...more } as OfficeActionOrder] } : null; };
const release = (key: 'agencyTransfer' | 'wealthTransfer' | 'trustTransfer'): Make => dated(key, (x) => (deskOf(x)?.exit === undefined ? null : { action: 'transfer', counterparty: 'successor', cost: 0, clientConsent: true, successorQualified: true }));
/** The agreement or the license of a business made longer, by the order its own family has for it. */
const renewed = (by: string): Make => (x) => {
  const row = x.engine.partnerships(x.s).agreements.concat(x.engine.partnerships(x.s).own as never).find((one) => one.business === x.id && one.renewal.agreement?.order.by === by), terms = row?.renewal.agreement;
  // A desk that is not set up yet has no terms to renew an agreement on.
  if (!terms || (terms.order.by === 'merchant' && !terms.order.policy)) return null;
  const [[key, order] = []] = Object.entries(renewAgreement(terms.order, terms.proposed) as Record<string, object>);
  return key ? ({ [key]: { ...order, month: now(x) } } as DecisionPatch) : null;
};
/** A desk of a line's own kept on the terms it has, by an order of its own. */
const kept = (key: keyof DecisionPatch, book: string): Make => dated(key, ({ s, id }) => { const desk = ((book === 'mortgages' ? s.mortgages : (s.entityBooks as Record<string, unknown> | undefined)?.[book]) as { id: number; policy: object }[] | undefined)?.find((d) => d.id === id); return desk ? { policy: desk.policy } : null; });

/** One sample for every name of a list the engine's types keep: a name left out, or one too many, does not compile. */
const each = <K extends string>(names: Readonly<Record<K, true>>, make: (name: K) => Make): readonly Make[] => (Object.keys(names) as K[]).map(make);
const opens = (kind: OfficeKind, county: number): Make => () => ({ offices: [{ county, kind }] });
const space = (tenure: Tenure): Make => () => ({ headOfficeOrders: [{ tenure, seats: 10 }] });

/** The orders: what is given once, for the month to be played. */
export const ORDERS = {
  orders: {
    buy: [trade('agency_mbs_30', { kind: 'buy', designation: 'afs', maturityMonths: 360, amount: 1_803_000 }), trade('ust_note', { kind: 'buy', designation: 'htm', maturityMonths: 24, amount: 100_000_000 })],
    ladder: trade('ust_note', { kind: 'ladder', designation: 'afs', stepMonths: 6, longestMonths: 24, amount: 80_000_000 }),
    sell: [trade('ust_note', { kind: 'sell', share: 1 }), trade('agency_mbs_30', { kind: 'sell', share: 0.5, designation: 'afs' }), trade('ust_note', { kind: 'sell', share: 0.5, designation: 'htm' })],
    transfer: [trade('agency_mbs_30', { kind: 'transfer', to: 'htm', share: 1 }), trade('agency_mbs_15', { kind: 'transfer', to: 'htm', share: 1 }), trade('ust_note', { kind: 'transfer', to: 'htm', share: 0.5 }), () => ({ orders: [{ kind: 'transfer', to: 'afs' }] })],
  } satisfies Kinds<SecurityOrder['kind']>,
  advanceOrders: { advance: () => ({ advanceOrders: [{ amount: 100_000_000, termMonths: 12 }] }) },
  depositOrders: { certificate: ({ engine }) => { const [one] = engine.catalog.certificates; return one ? { depositOrders: [{ product: one.terms.product, amount: 100_000_000 }] } : null; } },
  hedgeOrders: {
    open: each<HedgeInstrument>({ payFixedSwap: true, receiveFixedSwap: true, cap: true, floor: true }, (instrument) => () => ({ hedgeOrders: [{ kind: 'open', instrument, notional: 100_000_000, termMonths: 24 }] })),
    close: ({ s }) => { const [held] = s.bank.hedges.held; return held ? { hedgeOrders: [{ kind: 'close', hedge: held.id }] } : null; },
  } satisfies Kinds<HedgeOrder['kind']>,
  filings: {
    bhc: () => ({ filings: { bhc: true } }), fhc: () => ({ filings: { fhc: true } }), support: () => ({ filings: { support: 100_000 } }), brokeredWaiver: () => ({ filings: { brokeredWaiver: true } }),
    charter: ({ s }) => ({ filings: { charter: s.setup.charter === 'national' ? 'stateNonmember' : 'national' } }), planAmendment: () => ({ filings: { planAmendment: { assets: 1.2 } } }),
  } satisfies Kinds<keyof NonNullable<DecisionPatch['filings']>>,
  instrument: {
    issue: (Object.keys(ISSUES) as Issue['kind'][]).map(issue), draw: note('draw'), repay: note('repay'), call: note('call'), tender: note('tender'), purchase: note('purchase'), dividend: note('dividend'),
    contribute: ({ s }) => (s.organization.parent ? { instrument: { authorized: true, action: 'contribute', entity: 2, amount: 200_000 } } : null),
    buyBond: ({ engine, s }) => { for (let issuer = 0; issuer < (engine.industry?.count ?? 0); issuer++) if (engine.bankNote(s, issuer)) return { instrument: { authorized: true, action: 'buyBond', entity: 1, issuer, amount: 10_000_000 } }; return null; },
    sellBond: ({ s }) => { const [held] = s.bank.finance.holdings; return held ? { instrument: { authorized: true, action: 'sellBond', entity: 1, id: held.id, amount: held.par } } : null; },
  } satisfies Kinds<InstrumentCommand['action']>,
  common: {
    placement: stock('placement'), rights: stock('rights'), employee: stock('employee'), director: stock('director'), repurchase: stock('repurchase'), ipo: stock('ipo', (price) => ({ shares: 100_000, price, minimum: 1, tier: 'otc' })),
    followOn: stock('followOn'), atm: stock('atm'), market: stock('market'), tender: stock('tender'), accelerated: stock('accelerated'), split: stock('split', () => ({ shares: 2 })), list: stock('list', () => ({ tier: 'otc' })), uplist: [stock('uplist', () => ({ tier: 'national' })), stock('uplist', () => ({ tier: 'premier' }))],
    delist: stock('delist', () => ({})), deregister: stock('deregister', () => ({})), takePrivate: ({ engine, s }) => stock('takePrivate', (price) => ({ shares: Number(s.common.registers.at(-1)?.shares), price: Math.ceil(price * 1.1), minimum: 1 }))({ engine, s, id: 0 }),
    cancel: ({ s }) => { const open = s.common.orders.find((o) => o.status === 'pending'); return open ? { common: { authorized: true, action: 'cancel', id: open.id } } : null; },
  } satisfies Kinds<CommonCommand['action']>,
  rating: { request: ({ s }) => ({ rating: { entity: entity(s), action: 'request', authorized: true } }), withdraw: ({ s }) => ({ rating: { entity: entity(s), action: 'withdraw', authorized: true } }) } satisfies Kinds<RatingCommand['action']>,
  dividend: {
    policy: ({ s }) => ({ dividend: { entity: entity(s), authorized: true, lag: 1, seekExcess: false, action: 'policy', policy: { kind: 'payout', rate: 0.1 }, mode: 'manual', limit: 10_000_000 } }),
    special: ({ s }) => ({ dividend: { entity: entity(s), authorized: true, lag: 1, seekExcess: false, action: 'special', amount: 1_000_000, declare: s.meta.monthIndex + 1 } }),
    declare: ({ s }) => ({ dividend: { entity: entity(s), authorized: true, action: 'declare' } }),
    cancel: ({ s }) => { const open = s.distributions.orders.find((o) => o.status === 'scheduled' || o.status === 'pending'); return open ? { dividend: { entity: open.entity as 1 | 2, authorized: true, action: 'cancel', id: open.id } } : null; },
  } satisfies Kinds<DividendCommand['action']>,
  disclosure: {
    issue: ({ s }) => ({ disclosure: { issuer: entity(s), authorized: true, year: yearOf(s), action: 'issue', ranges: { eps: [0, 1] } } as DisclosureCommand }), revise: ({ s }) => ({ disclosure: { issuer: entity(s), authorized: true, year: yearOf(s), action: 'revise', ranges: { eps: [0, 2] } } as DisclosureCommand }),
    withdraw: ({ s }) => ({ disclosure: { issuer: entity(s), authorized: true, year: yearOf(s), action: 'withdraw' } }), respond: ({ s }) => ({ disclosure: { issuer: entity(s), authorized: true, action: 'respond', campaign: 0, response: 'engage' } }),
  } satisfies Kinds<DisclosureCommand['action']>,
  business: {
    launch: ({ engine, s }) => { const drawn = engine.launchProposal(s, 'trust', 'partner'); return drawn ? { business: { action: 'launch', month: s.meta.monthIndex, id: s.businesses.next, terms: drawn.terms } } : null; },
    relicense: business('relicense', (x) => { const view = x.engine.familyView(x.s, x.id) as { license?: { evidence?: object } } | null; return view?.license?.evidence ? { evidence: view.license.evidence } : null; }),
    offer: business('offer', () => ({ share: 1, askingCents: 1_000_000 })), extend: renewed('business'), convert: business('convert', ({ engine, s, id }) => { const terms = engine.ordersOpen(s, id)?.handover; return terms ? handoverOf(terms) : null; }),
    renew: business('renew'), restart: business('restart'), cancel: business('cancel'), runoff: business('runoff'),
  } satisfies Kinds<BusinessCommand['action']>,
  entityOrders: {
    capitalize: money('capitalize', () => 30_000_000), commit: money('commit', (x) => { const b = caseOf(x); return b ? exposure(b.terms.route) : null; }), advance: money('advance', () => 1_000_000), distribute: money('distribute', () => 1_000_000),
  } satisfies Kinds<EntityOrder['action']>,
  service: {
    policy: service((x) => ({ policy: { ...deskOf(x)?.policy, growth: 25 } })), digital: service(() => ({ digital: 100_000 })), linkedDeposits: service(() => ({ linkedDeposits: 100_000 })),
    brokerage: service((x) => { const own = deskOf(x)?.brokerage; return own ? { brokerage: own } : null; }), issuing: service((x) => { const own = deskOf(x)?.issuing; return own ? { issuing: own } : null; }),
    merchant: renewed('merchant'),
    // Orders for single files and clients of a desk, made out on what it holds: each line's own tests pair them.
    program: () => null, ndfi: () => null, abl: () => null, warehouse: () => null, interbank: () => null, delivery: () => null, receipt: () => null,
  } satisfies Kinds<Exclude<keyof ServiceEdits['lines'][number], 'id'>>,
  treasury: {
    terms: dated('treasury', (x) => { const terms = (deskOf(x) as { terms?: object } | undefined)?.terms; return terms ? { action: 'terms', terms } : null; }), boxes: () => null,
    transfer: dated('treasury', (x) => (deskOf(x)?.pool === 'treasury' ? { action: 'transfer', counterparty: 'successor', cost: 0 } : null)),
  } satisfies Kinds<TreasuryOrder['action']>,
  agencyTransfer: { transfer: release('agencyTransfer') } satisfies Kinds<TrustRelease['action']>, wealthTransfer: { transfer: release('wealthTransfer') } satisfies Kinds<TrustRelease['action']>, trustTransfer: { transfer: release('trustTransfer') } satisfies Kinds<TrustRelease['action']>,
  cardTransfer: { transfer: dated('cardTransfer', (x) => (deskOf(x)?.pool === 'cards' ? { action: 'transfer', counterparty: 'issuer', cost: 80_000 } : null)) },
  swaps: { policy: kept('swaps', 'swaps'), renew: renewed('swaps'), tickets: () => null, replace: () => null, close: () => null } satisfies Parts<SwapOrder>,
  underwriting: { policy: kept('underwriting', 'underwriters'), renew: renewed('underwriting'), takes: () => null, clear: () => null } satisfies Parts<UnderwriterOrder>,
  insurer: { policy: kept('insurer', 'insurers'), appointment: () => null, cover: () => null } satisfies Parts<InsurerOrder>,
  community: { policy: kept('community', 'communities'), renew: renewed('community'), takes: () => null } satisfies Parts<CommunityOrder>,
  titleCompany: { policy: kept('titleCompany', 'titleCompanies'), license: dated('titleCompany', ({ s, id }) => (s.entityBooks?.titleCompanies?.some((d) => d.id === id) ? { license: 'NV' } : null)) } satisfies Parts<TitleCompanyOrder>,
  dataServices: { policy: kept('dataServices', 'dataServices'), step: dated('dataServices', ({ s, id }) => (s.entityBooks?.dataServices?.some((d) => d.id === id) ? { step: true } : null)), signs: () => null, stop: () => null } satisfies Parts<ServicesOrder>,
  syndications: { policy: kept('syndications', 'syndications'), renew: renewed('syndications'), rule: () => null } satisfies Parts<SyndicationOrder>,
  securitization: { policy: kept('securitization', 'trusts'), renew: renewed('securitization'), successor: dated('securitization', ({ s, id }) => (s.entityBooks?.trusts?.some((d) => d.id === id && d.exit !== undefined) ? { successor: { name: 'Successor', verified: true, acceptsArrears: true } } : null)), issue: () => null } satisfies Parts<AbsOrder>,
  lease: { policy: kept('lease', 'leases'), successor: dated('lease', ({ s, id }) => (s.entityBooks?.leases?.some((d) => d.id === id && d.exit !== undefined) ? { successor: { name: 'Successor', approved: true, acceptsArrears: true } } : null)) } satisfies Parts<LeaseOrder>,
  sba: { policy: kept('sba', 'sba'), transfer: dated('sba', ({ s, id }) => (s.entityBooks?.sba?.some((d) => d.id === id && d.exit !== undefined) ? { transfer: true } : null)) } satisfies Parts<SbaOrder>,
  servicing: { policy: kept('servicing', 'servicing'), contract: () => null, transfer: dated('servicing', ({ s, id }) => (s.entityBooks?.servicing?.some((d) => d.id === id && d.exit !== undefined) ? { transfer: true } : null)) } satisfies Parts<ServicingOrder>,
  mortgage: { policy: kept('mortgage', 'mortgages'), purchase: () => null } satisfies Parts<MortgageOrder>,
  loanActions: {
    review: loans('review'), watch: loans('watch'), unwatch: loans('unwatch'), secure: loans('secure'), restructure: loans('restructure'), sell: loans('sell'), exitAtMaturity: loans('exitAtMaturity'), renewAtMaturity: loans('renewAtMaturity'), participate: loans('participate', { share: 0.4 }),
  } satisfies Kinds<LoanActionKind>,
  poolSales: { paying: ({ engine, s }) => { const p = s.bank.loans.grid; const at = engine.catalog.loans.findIndex((_, i) => (p.balance as unknown as number[]).length > 0 && s.settings.loanOffered[i]); const own = engine.catalog.loans[at]; return own ? { poolSales: [{ product: own.id, share: 0.1, kind: 'paying' }] } : null; }, defaulted: ({ engine, s }) => { const own = engine.catalog.loans.find((_, i) => s.settings.loanOffered[i]); return own ? { poolSales: [{ product: own.id, share: 0.5, kind: 'defaulted' }] } : null; } } satisfies Kinds<NonNullable<DecisionPatch['poolSales']>[number]['kind']>,
  partnerActions: {
    accept: ({ s }) => { const offer = s.programs.partners.offers.find((o) => o.expires >= s.meta.monthIndex); return offer ? { partnerActions: [{ kind: 'accept', offer: offer.id }] } : null; },
    set: ({ s }) => { const [one] = s.programs.partners.programs; return one ? { partnerActions: [{ kind: 'set', program: one.id, tiers: 2, cap: 1_000_000 }] } : null; }, end: ({ s }) => { const [one] = s.programs.partners.programs; return one ? { partnerActions: [{ kind: 'end', program: one.id }] } : null; },
  } satisfies Kinds<NonNullable<DecisionPatch['partnerActions']>[number]['kind']>,
  participationOrders: { buy: ({ s }) => { const offer = s.programs.participations.offers.find((o) => o.expires >= s.meta.monthIndex); return offer ? { participationOrders: [{ offer: offer.id, amount: offer.amount }] } : null; } },
  approvals: { apply: ({ engine }) => { const [one] = engine.catalog.config.programs.approvals; return one ? { approvals: [one.id] } : null; } },
  offices: { branch: opens('branch', 1), lpo: opens('lpo', 2), inStore: opens('inStore', 1), limited: opens('limited', 2), atm: opens('atm', 0) } satisfies Kinds<OfficeKind>,
  officeActions: { remodel: office('remodel'), close: office('close'), sell: office('sell'), relocate: office('relocate', { tenure: 'lease' }), convert: office('convert', { kind: 'limited' }) } satisfies Kinds<OfficeActionOrder['action']>,
  headOfficeOrders: { lease: space('lease'), buy: space('buy'), build: space('build') } satisfies Kinds<Tenure>,
  propertyActions: { sell: ({ s }) => { const [one] = s.bank.loans.workouts.properties; return one ? { propertyActions: [{ property: one.id, disposition: null }] } : null; } },
  platformRefresh: { refresh: each<Platform>({ core: true, digital: true, origination: true }, (platform) => () => ({ platformRefresh: [platform] })) },
  creativeRefresh: { search: () => ({ creativeRefresh: ['search'] }) },
  allocation: { revenue: ({ s }) => ({ allocation: { month: s.meta.monthIndex, method: 'revenue' } }), rwa: ({ s }) => ({ allocation: { month: s.meta.monthIndex, method: 'rwa' } }) },
  budget: { propose: () => ({ budget: { growth: 0.07, roa: 0.012, expenseRatio: 0.032 } }) },
} satisfies { readonly [K in keyof DecisionPatch]?: Readonly<Record<string, Makes>> };

/** The standing settings: what stays as it is set. One change of each. */
export const SETTINGS = {
  style: () => ({ style: 'balanced' }), modes: () => ({ modes: { securities: 'policy' } }), takeOver: () => ({ takeOver: { deposits: { savings: true } } }),
  creditLimit: ({ s }) => ({ creditLimit: s.governance.creditLimit * 0.9 }),
  depositRates: ({ engine, s }) => { const at = engine.catalog.deposits.findIndex((p, i) => p.id === 'savings' && s.settings.depositOffered[i]); return at < 0 ? null : { depositRates: { savings: (s.settings.depositRates[at] ?? 0) + 0.001 } }; },
  depositOffsetVsMarket: () => ({ depositOffsetVsMarket: 0.001 }), depositOffered: () => ({ depositOffered: { savings: true } }), depositTerms: () => ({ depositTerms: { exceptionPricing: true } }), depositPolicy: () => ({ depositPolicy: { newMoneyOnly: true } }),
  feeLevels: ({ engine }) => ({ feeLevels: Object.fromEntries(Object.keys(engine.catalog.config.fees).length ? [] : []) }), feeSchedules: () => ({ feeSchedules: {} }), features: () => ({ features: {} }), feePolicy: () => ({ feePolicy: {} }),
  loanPricingLevel: () => ({ loanPricingLevel: {} }), loanStandardsLevel: () => ({ loanStandardsLevel: {} }), loanOffered: ({ engine, s }) => { const own = engine.catalog.loans.find((_, i) => s.settings.loanOffered[i]); return own ? { loanOffered: { [own.id]: false } } : null; },
  loanPricingMoves: () => ({ loanPricingMoves: { down: 1, up: 1 } }), loanTerms: () => ({ loanTerms: {} }), loanTierLimits: () => ({ loanTierLimits: {} }), lendingPolicy: ({ s }) => ({ lendingPolicy: { concentrationCap: s.settings.lendingPolicy.concentrationCap * 0.9 } }),
  securitiesPolicy: () => ({ securitiesPolicy: { targetCashShareOfAssets: 0.2 } }), investmentLimits: ({ s }) => ({ investmentLimits: { durationYears: s.settings.investmentLimits.durationYears * 0.9 } }),
  minimumCashShareOfDeposits: () => ({ minimumCashShareOfDeposits: 0.12 }), fundingBand: () => ({ fundingBand: { low: 0.6, high: 0.9 } }), homeLoanBank: () => ({ homeLoanBank: true }), waterfall: ({ s }) => ({ waterfall: s.settings.waterfall.toReversed() }),
  fundingTerms: () => ({ fundingTerms: { advanceMonths: 12 } }), spareCash: () => ({ spareCash: 'reserves' }), liquidityLimits: ({ s }) => ({ liquidityLimits: { liquidity: s.settings.liquidityLimits.liquidity * 1.05 } }), fundingPolicy: () => ({ fundingPolicy: {} }),
  rateRiskLimits: () => ({ rateRiskLimits: {} }), depositAssumptions: () => ({ depositAssumptions: { lifeYears: {} } }), rateRiskPolicy: () => ({ rateRiskPolicy: { swapMonths: 36 } }), wholesale: () => ({ wholesale: { reciprocal: true } }),
  cblrElected: ({ s }) => ({ cblrElected: !s.settings.cblrElected }), capitalTargets: ({ s }) => ({ capitalTargets: { total: s.settings.capitalTargets.total + 0.005 } }),
  material: () => ({ material: { participate: true } }), materialPolicy: () => ({ materialPolicy: {} }), workouts: () => ({ workouts: {} }), workoutPolicy: () => ({ workoutPolicy: {} }), loanSales: () => ({ loanSales: {} }), mortgagePolicy: () => ({ mortgagePolicy: { sellWhenFundingShort: false } }), mortgageForwardShare: () => ({ mortgageForwardShare: 0.5 }),
  partners: () => ({ partners: {} }), allowance: () => ({ allowance: {} }), allowancePolicy: () => ({ allowancePolicy: {} }), compliancePrograms: () => ({ compliancePrograms: { consumer: 1 } as never }), communityReinvestment: () => ({ communityReinvestment: {} }), compliancePolicy: () => ({ compliancePolicy: {} }),
  staffing: () => ({ staffing: { hiringFreeze: true } }), staffingPolicy: () => ({ staffingPolicy: {} }), backOffice: () => ({ backOffice: {} }), platformTiers: () => ({ platformTiers: {} }), upgrades: () => ({ upgrades: {} }), technologyPolicy: () => ({ technologyPolicy: {} }),
  marketing: () => ({ marketing: { budget: 0.001 } }), marketingPolicy: () => ({ marketingPolicy: {} }), headOffice: () => ({ headOffice: 'hold' }), networkPolicy: () => ({ networkPolicy: { remodelAt: 0.4 } }),
} satisfies Readonly<Record<Exclude<keyof DecisionPatch, keyof typeof ORDERS>, Make>>;

export interface Entry { readonly key: string; readonly make: Make }
/** Every order of the table by its name: the field, its kind, and the number of the sample where a kind has more than one. */
export const entries: readonly Entry[] = Object.entries(ORDERS as Readonly<Record<string, Readonly<Record<string, Makes>>>>).flatMap(([field, kinds]) => Object.entries(kinds).flatMap(([kind, makes]) => (typeof makes === 'function' ? [{ key: `${field}.${kind}`, make: makes }] : makes.map((make, k) => ({ key: `${field}.${kind}${k ? `#${String(k)}` : ''}`, make })))));
export const settings: readonly Entry[] = Object.entries(SETTINGS).map(([key, make]) => ({ key, make }));
