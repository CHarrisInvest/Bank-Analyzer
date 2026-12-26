import { settleLoanMonth } from './loans';
import { platformsDown } from '../../shocks/suppliers';
import { clearPrimaryLoans } from '../primary-loans';
import {clearUnderwriting,lockUnderwriting,costUnderwriting,settleUnderwriting} from '../../businesses/capital-markets';
import {costInsurers,lockInsurers,openInsurers,reviewInsurers,settleInsurers} from '../../businesses/insurer';
import {bookInsurers,clearInsurers} from '../../businesses/insurer-policies';
import {bookCommunity,clearCommunity,costCommunity,lockCommunity,settleCommunity} from '../../businesses/community';
import {costTitleCompanies,lockTitleCompanies,placeTitleCompanies,workTitleCompanies} from '../../businesses/title-company';
import { TITLE_ERRORS, TITLE_LICENSES, TITLE_LOSSES } from './parts';
import {billDataServices,clearDataServices,costDataServices,lockDataServices,settleDataServices} from '../../businesses/data-services';
import {clearSwaps,lockSwaps,costSwaps,settleSwaps} from '../../businesses/swaps';
import {clearSyndications,lockSyndications,costSyndications} from '../../businesses/syndications';
import {lockTrusts,costTrusts,settleTrusts} from '../../businesses/securitization';
import {linkAccounts} from '../../businesses/merchant';
import {clearPrograms,closePrograms} from '../../businesses/baas';
import {lockEquipment,postEquipment} from '../../businesses/equipment';
import {recordCustody} from '../../businesses/brokerage-books';
import { archiveTrustBasis } from '../../businesses/trust-validation';
import {officerExpense,turnover} from '../../businesses/trust-office';
import {postBoxes} from '../../businesses/treasury';
import {lockSba,costSba,postSba} from '../../businesses/sba';
import {lockServicing,postServicing} from '../../businesses/servicing';
import {lockMortgage,mortgageCosts} from '../../businesses/mortgage';
import {lockAllocation} from '../../businesses/profit';
import { lock, compete, postService, refresh } from '../../businesses/clearing';
import { BANK_MANDATES, BANK_ORDERS, ISSUER_FAILURES, INSURED_CLAIMS, INSURER_ESTIMATES, REINSURER_FAILURE, INSURER_DISPUTE, COMMUNITY_OFFERS, COMMUNITY_FAILURES, STORM_ESTIMATES, DISASTERS, MANDATES, ORDER_BOOK, NDFI, ABL, WAREHOUSE, RESPONDENTS,type MonthWork } from './parts';
import { moneyToLend } from '../lending-room';
import { closeEntities } from '../../businesses/books';
import { CONVERSIONS, LATE_CLIENTS, SERVICE_CLIENTS, SERVICE_OUTAGES, SERVICE_REQUESTS } from './parts';
import { settleEntities } from '../../businesses/settle';
import type { GameState } from '../state';
import { recheck, step } from '../../businesses/lifecycle';
import { APPLICATION_DRAWS } from '../applications';
import { decisionsOf, type EngineParts, type MonthSteps } from './parts';

export function businessSteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const { catalog, regional, calendar } = parts;
  let plans: ReturnType<typeof lock> = [];
  /** By what stands this month; at the close, by what stands in the month to come. */
  const check = (state: GameState) => recheck(catalog, regional, state, state.meta.monthIndex);
  const close = (state: GameState) => recheck(catalog, regional, state, state.meta.monthIndex + 1);
  /** The rate the month opened on: an advance from the bank costs what it was signed at. */
  let quote: number | undefined;
  return {
    lockDecisions: [
      (state, ctx) => {
        delete work.fiduciary;
        delete work.taken;
        delete work.marketing.campaigns;delete work.marketing.programPrices;delete work.programs;delete work.clearPrograms;
        quote = Number(state.rates[catalog.config.authority.books.benchmark]);
        lockAllocation(state);
        if (!state.businesses.cases.length) return;
        if(ctx.mode==='stochastic'&&state.entityBooks?.services?.desks.some(d=>d.pool==='wealth'))
          turnover(catalog,state,ctx.rngFor('regulation',APPLICATION_DRAWS+2));
        step(
          catalog,
          regional,
          state,
          ctx.mode === 'stochastic' ? ctx.rngFor('regulation', APPLICATION_DRAWS + 1) : null,
        );
        check(state);
        if(state.entityBooks?.syndications)lockSyndications(catalog,state,ctx.mode==='stochastic'&&!work.driven);
        if(state.entityBooks?.underwriters)lockUnderwriting(catalog,state);
        if(state.entityBooks?.insurers)lockInsurers(catalog,state);
        if(state.entityBooks?.communities)lockCommunity(catalog,state);
        if(state.entityBooks?.titleCompanies){const rng=ctx.mode==='stochastic'&&!work.driven?ctx.rngFor('events',TITLE_LICENSES):null;lockTitleCompanies(catalog,state,rng&&(()=>rng.uniform()));}
        if(state.entityBooks?.swaps)lockSwaps(catalog,state);
        if(state.entityBooks?.dataServices)lockDataServices(parts,state);
        if(state.entityBooks?.trusts)lockTrusts(catalog,state);
        if(state.entityBooks?.leases)lockEquipment(catalog,state);
        if (state.entityBooks?.sba) lockSba(catalog, state, ctx.mode === 'expectation');
        if(state.entityBooks?.servicing)lockServicing(catalog,state);
        if(state.mortgages)lockMortgage(catalog,state);
        const book = state.entityBooks?.services;
        if (book) plans = lock(parts, state, book, ctx.month);
        if(book?.desks.some(d=>d.pool==='programs'&&d.completed===undefined))
        {
          work.marketing.campaigns=plans.flatMap(({d,platform,last})=>platform&&platform.digital?
            [{id:d.id,budget:platform.digital,counties:(last?.program?.book.programs??[]).filter(p=>!p.leaving).map(p=>p.county)}]:[]);
          work.clearPrograms=remaining=>clearPrograms(parts,state,work,plans,remaining,ctx.mode==='stochastic'&&!work.driven?ctx.rngFor('credit',NDFI+1):null);
        }
      },
    ],
    clearing: [
      (s,ctx) => {
        if (work.loans.trade) {
          work.loans.bids = work.loans.trade.attempt.clear(ctx);
        }
        if (work.loans.bids && !work.loans.bystander) clearPrimaryLoans(catalog, s, work.loans.bids);
        else if(s.entityBooks?.syndications)clearSyndications(catalog,s);
        if(s.entityBooks?.underwriters){
          const draws=(key:number)=>{const rng=ctx.mode==='stochastic'&&!work.driven?ctx.rngFor('credit',key):null;return rng?()=>rng.uniform():null;};
          clearUnderwriting(s,draws(ORDER_BOOK),draws(BANK_ORDERS),draws(ISSUER_FAILURES));
        }
        if(s.entityBooks?.communities){
          const rng=ctx.mode==='stochastic'&&!work.driven?ctx.rngFor('credit',COMMUNITY_FAILURES):null;
          clearCommunity(catalog,s,rng?()=>rng.uniform():null);
        }
        if(s.entityBooks?.swaps)clearSwaps(catalog,s);
        if(s.entityBooks?.dataServices){
          const news=(entity:number)=>{const rng=ctx.rngFor('events',entity);return ()=>rng.uniform();};
          clearDataServices(catalog,s,Math.min(1-1e-9,Math.max(0,1-work.cycle.demandMultiple)),ctx.mode==='stochastic'&&!work.driven?
            {requests:news(SERVICE_REQUESTS),slips:news(CONVERSIONS),outage:news(SERVICE_OUTAGES),clients:news(SERVICE_CLIENTS),late:news(LATE_CLIENTS)}:null,platformsDown(work.suppliers,catalog.config.dataServices.affiliate.platforms));
        }
        const book = s.entityBooks?.services;
        if (book?.desks.length) compete(parts, work, s, book, plans,
          ctx.mode==='stochastic'&&!work.driven&&book.desks.some(d=>d.pool==='correspondent')?ctx.rngFor('credit',RESPONDENTS):null,
          ctx.mode==='stochastic'&&!work.driven&&book.desks.some(d=>d.pool==='warehouse')?ctx.rngFor('credit',WAREHOUSE):null,
          ctx.mode==='stochastic'&&!work.driven&&book.desks.some(d=>d.pool==='abl')?ctx.rngFor('credit',ABL):null,
          ctx.mode==='stochastic'&&!work.driven&&book.desks.some(d=>d.pool==='ndfi')?ctx.rngFor('credit',NDFI):null,
          ctx.mode==='stochastic'&&!work.driven&&book.desks.some(d=>d.pool==='merchant')?ctx.rngFor('credit',NDFI+2):null);
        // An insurer finds its customers among the premium its counties' agents have just been cleared for.
        if(s.entityBooks?.insurers)clearInsurers(parts,s,ctx.mode==='stochastic'&&!work.driven?
          {luck:ctx.rngFor('events',INSURED_CLAIMS),error:ctx.rngFor('events',INSURER_ESTIMATES),dispute:ctx.rngFor('events',INSURER_DISPUTE),failure:ctx.rngFor('events',REINSURER_FAILURE),
           storms:{events:()=>ctx.rngFor('disasters',DISASTERS),miss:ctx.rngFor('events',STORM_ESTIMATES),struck:work.storms}}:null,ctx.mode==='expectation');
      },
    ],
    feesAndCustomers: [
      (s, ctx) => {
        if(s.entityBooks?.leases)postEquipment(catalog,s,'feesAndCustomers');
        if(s.entityBooks?.boxes)postBoxes(catalog,s,ctx.month,'feesAndCustomers');
        if(s.entityBooks?.sba)postSba(catalog,s);
        if(s.entityBooks?.servicing)postServicing(catalog,s,'feesAndCustomers');
        if (s.entityBooks?.services) postService(catalog, s, ctx.month, 'feesAndCustomers');
        if(s.entityBooks?.insurers)bookInsurers(catalog,s);
        if(s.entityBooks?.communities)bookCommunity(catalog,s);
        // The bank's loans of the month have closed by now: its title company closes with them.
        if(s.entityBooks?.titleCompanies){
          const drawn=ctx.mode==='stochastic'&&!work.driven,odds=drawn?ctx.rngFor('events',TITLE_ERRORS):null,size=drawn?ctx.rngFor('events',TITLE_LOSSES):null;
          workTitleCompanies(catalog,s,odds&&size&&{odds:()=>odds.uniform(),size:()=>size.uniform()});
        }
        if (s.entityBooks?.dataServices) billDataServices(catalog, s);
      },
    ],
    opex: [
      (s, ctx) => {
        if(s.entityBooks?.syndications)costSyndications(catalog,s);
        if(s.entityBooks?.underwriters)costUnderwriting(catalog,s);
        if(s.entityBooks?.insurers)costInsurers(catalog,s);
        if(s.entityBooks?.communities)costCommunity(catalog,s);
        if(s.entityBooks?.titleCompanies)costTitleCompanies(catalog,s);
        if(s.entityBooks?.swaps)costSwaps(catalog,s);
        if(s.entityBooks?.trusts)costTrusts(catalog,s);
        if(s.entityBooks?.services)linkAccounts(catalog,s,work.depositPlan.inflow);
        if(work.programs)closePrograms(catalog,s);
        if(s.bank.loans.grid.securedLine||s.bank.deposits.sweepUninsured!==undefined)recordCustody(catalog,s);
        if(s.businesses.cases.length)officerExpense(parts,s);
        if(s.entityBooks?.servicing)postServicing(catalog,s,'opex');
        if(s.entityBooks?.leases)postEquipment(catalog,s,'opex');
        if(s.entityBooks?.boxes)postBoxes(catalog,s,ctx.month,'opex');
        if(s.entityBooks?.sba)costSba(catalog,s);
        if(s.mortgages)mortgageCosts(catalog,s);
        if (s.entityBooks?.services) postService(catalog, s, ctx.month, 'opex');
        if (s.entityBooks?.dataServices) costDataServices(catalog, s);
        if (work.loans.trade) work.loans.trade.attempt.accrue(ctx);
        else if (work.loans.driven && s.industry) {
          const tick = work.loans.driven;
          delete work.loans.driven;
          tick.accrue(s.industry);
          work.loans.driven = tick;
        }
      },
    ],
    corporate: [
      (s, ctx) => {
        if(s.entityBooks?.dataServices)settleDataServices(catalog,s);
        const asking=(key:number)=>{const rng=s.entityBooks?.underwriters&&ctx.mode==='stochastic'&&!work.driven?ctx.rngFor('credit',key):null;return rng?()=>rng.uniform():null;};
        const ask=asking(MANDATES);
        const asked=s.entityBooks?.underwriters?settleUnderwriting(catalog,s,ask,'subsidiary',1,asking(BANK_MANDATES)):1;
        if(s.entityBooks?.insurers)settleInsurers(catalog,s);
        const found=s.entityBooks?.communities&&ctx.mode==='stochastic'&&!work.driven?ctx.rngFor('credit',COMMUNITY_OFFERS):null,finding=found?()=>found.uniform():null;
        const numbered=s.entityBooks?.communities?settleCommunity(catalog,s,finding,'subsidiary'):1;
        settleEntities(catalog, regional, s, ctx, quote, work.purse);
        settleLoanMonth(catalog, work, s, ctx);
        if(s.entityBooks?.underwriters)settleUnderwriting(catalog,s,ask,'bank',asked);
        if(s.entityBooks?.communities)settleCommunity(catalog,s,finding,'bank',numbered,()=>moneyToLend(catalog,s,decisionsOf(s),work.hold.borrowRoom));
        if(s.entityBooks?.swaps){
          const rng=ctx.mode==='stochastic'&&!work.driven?ctx.rngFor('credit',NDFI+4):null;
          const borrower=rng?ctx.rngFor('credit',NDFI+5):null;
          settleSwaps(catalog,s,regional,work.lossRates?.hazard,rng?()=>rng.uniform():null,borrower?()=>borrower.uniform():null);
        }
        if(s.entityBooks?.trusts){
          const rng=ctx.mode==='stochastic'&&!work.driven?ctx.rngFor('credit',NDFI+3):null;
          settleTrusts(catalog,s,rng?()=>rng.uniform():null);
        }
        const book = s.entityBooks?.services;
        if (book && (!book.markets.length || (book.desks.some(d=>d.pool==='cards')&&!book.markets.some(p=>p.pool==='cards')))) refresh(parts, s, book);
      },
    ],
    tax: [(s, ctx) => closeEntities(catalog, s, calendar, ctx.month)],
    regulatoryCalendar: [check],
    reports: [close, (s, ctx) => { if(s.entityBooks?.insurers){openInsurers(parts,s);reviewInsurers(catalog,s,ctx.month);} },
      (s) => { if(s.entityBooks?.titleCompanies)placeTitleCompanies(parts.markets,catalog,s); },
      (s, ctx) => archiveTrustBasis(catalog, s, ctx.month)],
  };
}
