import { decideMaterial } from '../agents/assemble';
import { committedOf } from '../bank/commitments';
import {supervisedPrograms} from './compliance';
/**
 * Read models for Lending > Programs and Lending > Participations (07_lending_and_credit.md
 * §13-§15; 19_ui_ux_spec.md §3): approvals for guaranteed lending and what each guarantee
 * gives, the partners who offer and send loans, the parts of the bank's loans other banks
 * hold, and the parts of theirs on offer. What an offer hides is not here.
 */
import type { Catalog } from '../bank/catalog';
import { cellOf, lendingLimits, PAYING, type LoanAction } from '../bank/material';
import { benchmarkRate } from '../bank/market-rates';
import { netAssets } from '../bank/measures';
import { governingDesk } from '../businesses/syndications';
import { buyingRule, loanFunds } from '../businesses/syndications-view';
import { marketSales } from './loan-sales';
import { saleMarketOf } from './sales';
import { APPROVAL, approvalsAllowed, offeredBorrower, leadName, type LeadBanks, type PartnerOffer } from './programs';
import type { GameState } from './state';

const CENTS = 100;
const dollars = (amount: number) => amount / CENTS;

/** A loan product lent under a guarantee. Dollars and shares. */
export interface GuaranteedProductView {
  readonly id: string;
  readonly name: string;
  /** Where it stands for the bank: offered, being added, open to add, or waiting for the approval. */
  readonly standing: 'offered' | 'opening' | 'available' | 'approval';
  /** The share of each loan the guarantee covers, and the risk weight of the product with it and without it. */
  readonly guaranteed: number;
  readonly riskWeight: number;
  readonly plainRiskWeight: number;
  /** What its borrowers pay the guarantor at closing, as a share of the loan; what the bank pays a year, as a share of what is owed; and the most a loan may charge over its benchmark, where the program caps it. */
  readonly upfrontFee: number;
  readonly annualFee: number;
  readonly spreadCap: number | null;
  /** What a default loses of the loan, with the guarantee; and what is owed on the bank's loans of the product. */
  readonly lossOnDefault: number;
  readonly balance: number;
  /** What the guarantor charged the bank last month. */
  readonly feesLastMonth: number;
}

export interface ApprovalView {
  readonly id: string;
  readonly label: string;
  readonly agency: string;
  readonly what: string;
  readonly standing: 'none' | 'applied' | 'held';
  /** For one applied for: months until it is decided. */
  readonly decidedInMonths: number | null;
  /** True where an application is queued for the coming month. */
  readonly queued: boolean;
  readonly leadMonths: number;
  /** Dollars: what applying costs, and what holding it costs a year. */
  readonly applicationCost: number;
  readonly annualCost: number;
  readonly products: readonly GuaranteedProductView[];
}

/** What an offer or a program says of itself. Dollars. */
interface PartnerTerms {
  readonly id: number;
  readonly name: string;
  readonly type: string;
  readonly typeLabel: string;
  readonly what: string;
  readonly product: string;
  readonly productName: string;
  /** What it expects to send in a month. */
  readonly volume: number;
  /** The share of its borrowers in each credit tier, strongest first. */
  readonly mix: readonly number[];
  /** Its loans' rate today for a borrower of middling credit, and against the product's own for the same borrower. */
  readonly rate: number;
  readonly premium: number;
  /** The share of each loan paid to the partner. */
  readonly fee: number;
  /** Early defaults on its loans as it reports them, against the bank's own loans of the kind (1); and how far its figures can be trusted. */
  readonly history: number;
  readonly dataQuality: string;
  readonly exclusive: boolean;
  /** Dollars: what setting the program up costs, and what overseeing it costs a year. */
  readonly onboardingCost: number;
  readonly annualCost: number;
}

export interface PartnerOfferView extends PartnerTerms {
  /** Months the offer still stands after the coming one. */
  readonly expiresInMonths: number;
  /** Queued to be accepted in the coming month: the tiers to take and the monthly limit in dollars (0: none); null where it is not. */
  readonly queued: { readonly tiers: number; readonly cap: number } | null;
}

export interface PartnerProgramView extends PartnerTerms {
  /** Being set up (`opensInMonths` to go), or sending loans. */
  readonly standing: 'settingUp' | 'running';
  readonly opensInMonths: number;
  /** How many of the credit tiers, strongest first, the bank takes, and the most it takes in a month, dollars (0: no limit). */
  readonly tiers: number;
  readonly cap: number;
  /** Dollars lent through it so far, and last month. */
  readonly lent: number;
  readonly lastMonth: number;
  /** Early defaults on its loans as the bank has seen them, against its own loans (1); null before any have been seen. */
  readonly seen: number | null;
  /** What is queued for the coming month: ending it, new terms, or nothing. */
  readonly queued: { readonly kind: 'end' } | { readonly kind: 'set'; readonly tiers: number; readonly cap: number } | null;
}

export interface ProgramsView {
  /** Identified 7(a) positions in dollars. Product terms below continue to show unknown-size benchmarks. */
  readonly sba?:{held:number;insured:number;sold:number;serviced:number;plp:boolean;secondary:boolean};
  /** False while the bank is too short of capital to apply for an approval, or to be given one. */
  readonly approvalsAllowed: boolean;
  readonly approvals: readonly ApprovalView[];
  /** How much the bank spends finding partners: the level set, and the levels there are (dollars a quarter, offers a quarter on average). */
  readonly development: { readonly level: string; readonly levels: readonly { readonly id: string; readonly label: string; readonly costPerQuarter: number; readonly offersPerQuarter: number }[] };
  readonly offers: readonly PartnerOfferView[];
  readonly programs: readonly PartnerProgramView[];
  /** The kinds of partner there are, and the loans each sends. */
  readonly kinds: readonly { readonly id: string; readonly label: string; readonly what: string; readonly productName: string }[];
  /** How many more programs the bank may take on; months an offer stands; and months from accepting one until its loans begin. */
  readonly room: number;
  readonly offerMonths: number;
  readonly onboardingMonths: number;
  /** The names of the credit tiers of consumer loans, strongest first. */
  readonly tiers: readonly string[];
  /** Dollars. Last month: lent through partners, paid to them, and paid to guarantors; and what has been paid to partners and is not yet expensed. */
  readonly totals: { readonly partnerLent: number; readonly partnerFees: number; readonly guaranteeFees: number; readonly feesNotExpensed: number };
}

const sum = (list: ArrayLike<number>) => {
  let total = 0;
  for (let i = 0; i < list.length; i++) total += list[i] as number;
  return total;
};

export function programsView(catalog: Catalog, state: GameState): ProgramsView {
  const config = catalog.config.programs;
  const { settings, programs, rates } = state;
  const { sales, grid } = state.bank.loans;
  const month = state.meta.monthIndex;
  const perProduct = grid.tiers * grid.buckets;
  const owed = (p: number) => {
    let total = 0;
    for (let cell = p * perProduct, end = cell + perProduct; cell < end; cell++) total += grid.balance[cell] as number;
    return total;
  };
  const approvals = config.approvals.map((approval, at): ApprovalView => {
    const status = programs.approvals.status[at];
    return {
      id: approval.id,
      label: approval.label,
      agency: approval.agency,
      what: approval.what,
      standing: status === APPROVAL.held ? 'held' : status === APPROVAL.applied ? 'applied' : 'none',
      decidedInMonths: status === APPROVAL.applied ? Math.max(0, (programs.approvals.decides[at] as number) - month) : null,
      queued: settings.applications.includes(at),
      leadMonths: approval.leadMonths,
      applicationCost: approval.applicationCost,
      annualCost: approval.annualCost,
      products: catalog.loans.flatMap((product, p): GuaranteedProductView[] => {
        if (catalog.loanApproval[p] !== at) return [];
        const offered = settings.loanOffered[p] === true;
        const cap = catalog.loanSpreadCap[p] as number;
        return [
          {
            id: product.id,
            name: product.name,
            standing: offered ? 'offered' : (settings.loanOpens[p] as number) >= 0 ? 'opening' : status === APPROVAL.held ? 'available' : 'approval',
            guaranteed: product.guarantee?.share ?? 0,
            riskWeight: catalog.loanRiskWeight[p] as number,
            plainRiskWeight: product.riskWeight,
            upfrontFee: catalog.loanGuaranteeUpfront[p] as number,
            annualFee: catalog.loanGuaranteeFee[p] as number,
            spreadCap: Number.isFinite(cap) ? cap : null,
            lossOnDefault: product.credit.lgd,
            balance: dollars(owed(p)),
            feesLastMonth: dollars(sales.month.guaranteeFees[p] as number),
          },
        ];
      }),
    };
  });

  const middle = Math.floor(catalog.tiers / 2);
  const terms = (entry: Omit<PartnerOffer, 'expires'>): PartnerTerms => {
    const type = config.partners.types[entry.type];
    const product = catalog.loans[entry.product];
    const tierAdd = product ? (catalog.config.tiers[product.credit.tiers].rateAdd[middle] as number) : 0;
    return {
      id: entry.id,
      name: entry.name,
      type: type?.id ?? '',
      typeLabel: type?.label ?? '',
      what: type?.what ?? '',
      product: product?.id ?? '',
      productName: product?.name ?? '',
      volume: dollars(entry.volume),
      mix: [...entry.mix],
      rate: product ? Math.max(product.rate.floor ?? 0, benchmarkRate(rates, product.rate.benchmark) + product.rate.spread + tierAdd + entry.premium) : 0,
      premium: entry.premium,
      fee: entry.fee,
      history: entry.history,
      dataQuality: config.partners.dataQuality[entry.quality]?.label ?? '',
      exclusive: entry.exclusive,
      onboardingCost: type?.onboardingCost ?? 0,
      annualCost: type?.annualCost ?? 0,
    };
  };
  const offers = programs.partners.offers
    .filter((offer) => offer.expires >= month)
    .map((offer): PartnerOfferView => {
      const queued = settings.partnerActions.find((action) => action.kind === 'accept' && action.offer === offer.id);
      return { ...terms(offer), expiresInMonths: offer.expires - month, queued: queued && queued.kind === 'accept' ? { tiers: queued.tiers, cap: dollars(queued.cap) } : null };
    });
  const running = programs.partners.programs.map((program): PartnerProgramView => {
    const queued = settings.partnerActions.findLast((action) => action.kind !== 'accept' && action.program === program.id);
    return {
      ...terms(program),
      standing: program.opens > month ? 'settingUp' : 'running',
      opensInMonths: Math.max(0, program.opens - month),
      tiers: program.tiers,
      cap: dollars(program.cap),
      lent: dollars(program.lent),
      lastMonth: dollars(program.lastMonth),
      seen: program.seen > 0 ? program.seen : null,
      queued: !queued || queued.kind === 'accept' ? null : queued.kind === 'end' ? { kind: 'end' } : { kind: 'set', tiers: queued.tiers, cap: dollars(queued.cap) },
    };
  });
  const levels = config.partners.development;
  return {
    approvalsAllowed: approvalsAllowed(catalog, state),
    ...(state.bank.loans.sba?{sba:{
      held:dollars(state.bank.loans.sba.reduce((v,x)=>v+x.held,0)),
      insured:dollars(state.bank.loans.sba.reduce((v,x)=>v+x.guarantee,0)),
      sold:dollars(state.bank.loans.sba.reduce((v,x)=>v+x.sold,0)),
      serviced:dollars(state.bank.loans.sba.reduce((v,x)=>v+(x.transferred?0:x.sold),0)),
      plp:state.entityBooks?.sba?.at(-1)?.history.at(-1)?.plp??false,
      secondary:state.entityBooks?.sba?.at(-1)?.history.at(-1)?.secondary??false,
    }}:{}),
    approvals,
    development: { level: levels[settings.partners.development]?.id ?? config.partners.defaultDevelopment, levels: levels.map((level) => ({ ...level })) },
    offers,
    programs: running,
    kinds: config.partners.types.flatMap((type, at) => {
      const product = catalog.loans[catalog.partnerProduct[at] as number];
      return product ? [{ id: type.id, label: type.label, what: type.what, productName: product.name }] : [];
    }),
    room: Math.max(0, config.partners.mostPrograms - supervisedPrograms(state)),
    offerMonths: config.partners.offerMonths,
    onboardingMonths: config.partners.onboardingMonths,
    tiers: [...catalog.config.tiers.consumer.names],
    totals: { partnerLent: dollars(sum(sales.month.partnerLent)), partnerFees: dollars(sum(sales.month.partnerFees)), guaranteeFees: dollars(sum(sales.month.guaranteeFees)), feesNotExpensed: dollars(sum(sales.deferredCosts)) },
  };
}

/** A loan the bank holds part of and services for the banks that hold the rest. Dollars. */
export interface SoldPartView {
  readonly id: number;
  readonly borrower: string;
  readonly productName: string;
  /** What the bank is owed, the share of the whole loan that is, and what the other banks hold. */
  readonly balance: number;
  readonly share: number;
  readonly othersHold: number;
}

/** A loan the bank could sell part of. Dollars. */
export interface SellablePartView {
  readonly id: number;
  readonly borrower: string;
  readonly productName: string;
  readonly balance: number;
  readonly rate: number;
  /** The grade on its file, and what is owed as a share of the bank's legal limit on one loan. */
  readonly rating: string;
  readonly ofLimit: number;
  /** What other banks would pay for a part of it as a share of what is owed, going by the grade on its file: they look for themselves, and may think less of it. */
  readonly price: number;
  /** The share queued to be sold in the coming month; 0 where none. */
  readonly queued: number;
}

/** A part of another bank's loan on offer. Dollars. */
export interface ParticipationOfferView {
  readonly id: number;
  readonly kind: string;
  readonly kindLabel: string;
  readonly what: string;
  /** The selling bank, and how many parts of loans the bank has bought from it. */
  readonly lead: string;
  readonly dealings: number;
  readonly borrower: string;
  /** The borrower's line of business, or the kind of loan. */
  readonly business: string;
  readonly productName: string;
  /** The grade the selling bank gives it. */
  readonly grade: string;
  /** What is offered, the share of the whole loan that is, and the most the bank could buy of it within its own limit on one borrower. */
  readonly amount: number;
  readonly shareOfLoan: number;
  readonly most: number;
  /** Its rate today, and over its benchmark. */
  readonly rate: number;
  readonly spread: number;
  /** Months the offer still stands after the coming one. */
  readonly expiresInMonths: number;
  /** Queued to be bought in the coming month: how much, dollars, and the level of diligence by id; null where it is not. */
  readonly queued: { readonly amount: number; readonly diligence: string } | null;
  /** What the bank's own purchase rule would buy of it, dollars, and how hard it would look first, or why none (`reason`); null where the bank has no syndications desk. */
  readonly rule: { readonly amount: number; readonly diligence: string; readonly reason: string } | null;
  /** The limit of the rule the order signed for it lies outside; empty inside all of them, or where none is signed. */
  readonly outside: string;
}

export interface ParticipationsView {
  /** Parts of the bank's loans sold to other banks: what they hold of loans the bank services, the fee it keeps a year on that, last month's fees and sales, the loans, and the loans it could sell part of with the shares it may sell. */
  readonly sold: {
    readonly othersHold: number;
    readonly feeRate: number;
    readonly feesLastMonth: number;
    readonly soldLastMonth: number;
    readonly loans: readonly SoldPartView[];
    readonly sellable: readonly SellablePartView[];
    readonly shares: readonly number[];
  };
  readonly offers: readonly ParticipationOfferView[];
  readonly diligence: { readonly standard: string; readonly levels: readonly { readonly id: string; readonly label: string; readonly what: string; readonly cost: number; readonly catches: number }[] };
  /** Parts of other banks' loans the bank holds: dollars owed by product, how many are kept one by one, and last month's purchases, what looking into loans cost, and what the bank walked away from. */
  readonly bought: {
    readonly total: number;
    readonly kept: number;
    readonly products: readonly { readonly id: string; readonly name: string; readonly balance: number }[];
    readonly month: { readonly bought: number; readonly diligence: number; readonly declined: number };
  };
  /** Dollars: what the bank could pay for parts now, and how much of them its capital leaves room for; null before its first month. */
  readonly funds: { readonly cash: number; readonly principal: number } | null;
  /** Dollars: the bank's own limit on one borrower, and the legal one. */
  readonly houseLimit: number;
  readonly legalLimit: number;
  /** The actions queued on single loans as they stand, every kind: a change to the parts sold is sent with the rest. */
  readonly loanActions: readonly LoanAction[];
}

export function participationsView(catalog: Catalog, leads: LeadBanks, state: GameState): ParticipationsView {
  const config = catalog.config.programs.participations;
  const material = catalog.config.material;
  const { settings, programs, rates } = state;
  const { grid, sales } = state.bank.loans;
  const book = state.bank.loans.material;
  const month = state.meta.monthIndex;
  const capital = state.bank.capital?.totalCapital ?? Math.max(0, netAssets(catalog, state.bank.ledger.balances));
  const { legal, house } = lendingLimits(material, capital, decideMaterial(catalog, settings.modes.materialLoans, settings));
  const stress = saleMarketOf(catalog, state.macro).stress;
  const gradeName = (product: number, grade: number) => {
    const names = catalog.loans[product]?.credit.tiers === 'consumer' ? catalog.config.tiers.consumer.names : catalog.config.tiers.commercial.names;
    return grade < catalog.tiers ? (names[grade] ?? '') : (material.rating.criticized[grade - catalog.tiers] ?? '');
  };
  const market = marketSales(catalog, state);
  const loans: SoldPartView[] = [];
  const sellable: SellablePartView[] = [];
  let othersHold = 0;
  for (const loan of book.loans) {
    if (loan.lead !== '') continue;
    const product = catalog.loans[loan.product];
    if (loan.share < 1) {
      const others = (loan.balance * (1 - loan.share)) / loan.share;
      if (loan.stage === PAYING) othersHold += others;
      loans.push({ id: loan.id, borrower: loan.borrower, productName: product?.name ?? '', balance: dollars(loan.balance), share: loan.share, othersHold: dollars(others) });
    }
    if (loan.stage !== PAYING || loan.made === month) continue;
    // More of a loan others share already goes through the market, on its original terms.
    if ((loan.titled || loan.agent !== undefined) && !market.file({ loan: loan.id, action: 'participate' })) continue;
    sellable.push({
      id: loan.id,
      borrower: loan.borrower,
      productName: product?.name ?? '',
      balance: dollars(loan.balance),
      rate: grid.coupon[cellOf(grid, book, loan)] as number,
      rating: gradeName(loan.product, loan.rating),
      ofLimit: legal > 0 ? committedOf(loan) / legal : 0,
      price: Math.max(0, 1 - Math.min(catalog.config.sales.market.highestDiscount, (material.actions.sale.discount[loan.rating] ?? 0) * stress)),
      queued: settings.loanActions.findLast((entry) => entry.loan === loan.id && entry.action === 'participate')?.share ?? 0,
    });
  }
  const desk = governingDesk(state), rule = desk ? buyingRule(catalog, state, desk) : null, funds = loanFunds(catalog, state);
  const led = (state.entityBooks?.syndications ?? []).flatMap((d) => d.history.filter((h) => h.month === month - 1));
  const pooled = (offer: { readonly borrower: string }) => offer.borrower.startsWith('pool:');
  const offers = programs.participations.offers
    .filter((offer) => offer.expires >= month)
    .map((offer): ParticipationOfferView => {
      const kind = config.kinds[offer.kind];
      const product = catalog.loans[offer.product];
      const queued = settings.participationOrders.find((order) => order.offer === offer.id), ruled = rule?.parts.find((part) => part.offer === offer.id);
      return {
        id: offer.id,
        kind: kind?.id ?? '',
        kindLabel: kind?.label ?? '',
        what: pooled(offer) ? config.pool.what : kind?.what ?? '',
        lead: leadName(leads, offer.lead),
        dealings: programs.participations.bought.find((entry) => entry.lead === offer.lead)?.count ?? 0,
        borrower: offeredBorrower(catalog, offer.borrower),
        business: pooled(offer) && catalog.materialKind[offer.product] !== 'property' ? config.pool.business : offer.industry >= 0 ? (material.industries[offer.industry]?.label ?? '') : 'Income property',
        productName: product?.name ?? '',
        grade: gradeName(offer.product, offer.tier),
        amount: dollars(offer.amount),
        shareOfLoan: offer.share,
        most: dollars(Math.min(offer.amount, house)),
        rate: product ? Math.max(product.rate.floor ?? 0, benchmarkRate(rates, product.rate.benchmark) + offer.spread) : 0,
        spread: offer.spread,
        expiresInMonths: offer.expires - month,
        queued: queued ? { amount: dollars(queued.amount), diligence: config.diligence[queued.diligence]?.id ?? config.defaultDiligence } : null,
        rule: rule && ruled ? { amount: dollars(ruled.amount), diligence: rule.inForce.diligence, reason: ruled.reason } : null,
        outside: rule?.signed.find((order) => order.offer === offer.id)?.outside ?? '',
      };
    });
  const perProduct = grid.tiers * grid.buckets;
  const products = catalog.participationProduct
    .filter((p, i, list) => list.indexOf(p) === i)
    .map((p) => {
      let owed = 0;
      for (let cell = p * perProduct, end = cell + perProduct; cell < end; cell++) owed += grid.balance[cell] as number;
      return { id: catalog.loans[p]?.id ?? '', name: catalog.loans[p]?.name ?? '', balance: dollars(owed) };
    });
  // Held by title, under the kind of loan each part is of.
  state.bank.loans.matched?.products.forEach((m, p) => {
    if (!m.face) return;
    const row = products.find((x) => x.id === catalog.loans[p]?.id);
    if (row) row.balance += dollars(m.face);
    else products.push({ id: catalog.loans[p]?.id ?? '', name: catalog.loans[p]?.name ?? '', balance: dollars(m.face) });
  });
  return {
    sold: {
      othersHold: dollars(othersHold),
      feeRate: catalog.config.sales.participations.servicingFee,
      // What a syndications desk collects for the banks that joined its loans: their parts are in `othersHold`.
      feesLastMonth: dollars(sum(sales.month.servicingFees) + led.reduce((n, h) => n + h.skim, 0)),
      soldLastMonth: dollars(book.month.participated),
      loans,
      sellable,
      shares: [...catalog.config.sales.participations.shares],
    },
    offers,
    diligence: { standard: config.defaultDiligence, levels: config.diligence.map((level) => ({ ...level })) },
    bought: {
      total: products.reduce((total, product) => total + product.balance, 0),
      kept: book.loans.filter((loan) => loan.lead !== '').length + (state.bank.loans.matched?.rights ?? 0),
      products,
      month: { bought: dollars(sum(sales.month.bought)), diligence: dollars(programs.participations.month.diligence), declined: dollars(programs.participations.month.declined) },
    },
    funds: funds && { cash: dollars(funds.cash), principal: dollars(funds.principal) },
    houseLimit: dollars(house),
    legalLimit: dollars(legal),
    loanActions: settings.loanActions.map((entry) => ({ ...entry })),
  };
}
