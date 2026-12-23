import {postNdfi} from '../../businesses/ndfi';
import {postAbl} from '../../businesses/abl';
import {postWarehouse} from '../../businesses/warehouse';
import {settleBanks} from '../../businesses/correspondent';
import {leaseIntake,product} from '../../businesses/equipment';
import {requestLine} from '../../businesses/brokerage-books';
import {authorize} from '../../businesses/issuing';
import {intake,limitSba,place,type File} from '../../businesses/sba';
import {retainDelivery} from '../../businesses/servicing';
import {settleMortgages,prepareMortgage,closeMortgage,finishMortgage} from '../../businesses/mortgage';
/**
 * The month's lending: the mortgages made for sale are sold, the loans kept one by one are acted
 * on, the month's loans are made as far as the bank has the money and the lenders, loans are
 * repaid, and partners and other banks make their offers.
 */
import { lendingCapacity, lendingSources } from '../../bank/funding';
import { fundingMix, lendingWithinLimits } from '../../bank/liquidity';
import { collateralPosition } from '../../bank/pledging';
import type { LiquidityLimit } from '@denovo/config';
import { formLoans, type MaterialLoan } from '../../bank/material';
import { leadingDesk, recordPurchases } from '../../businesses/syndications';
import { prepaySpeeds } from '../../bank/prepayment';
import { loanRetention } from '../satisfaction';
import { formPrimaryLoans } from '../primary-loans';
import { beginLoanPurchases } from '../loan-purchases';
import { hasPurchaseAuthority, purchaseCost } from '../loan-orders';
import { publishLoanOffers } from '../loan-offers';
import { ownLoanFunds } from './loans';
import { actOnMaterialLoans, actOnRetainedLoans, createClosings, advancePipeline, joinAsProduct, originateLoans, payDiligence, payPartnerFees, runOffLoans, type BankLoanParams } from '../../bank/loan-book';
import { makeForSale, sellHeldForSale } from '../../bank/sales';
import { fundingStandingOf, saleMarketOf } from '../sales';
import { buyParticipations, observePrograms, offerParticipations, offerPartners, partnerLending, type PurchaseResults } from '../programs';
import { netAssets, totalDeposits } from '../../bank/measures';
import { cashBalance } from '../../bank/bank';
import { roundHalfAway } from '../../core/money';
import { commissionOn, lendingCapacityOf } from '../staffing';
import { capitalRoom } from '../../bank/capital';
import { holdToGate } from '../growth-gate';
import { deskActions } from '../loan-sales';
import { MATERIAL_ACTIONS, MATERIAL_LOANS, PARTICIPATION_BUYS, PARTICIPATION_OFFERS, PARTNER_MONTH, PARTNER_OFFERS, PARTNER_RECORD, decisionsOf, type EngineParts, type MonthSteps, type MonthWork } from './parts';

export function lendingSteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const { config, catalog, calendar } = parts;
  const { loanPlan, closing, partnerWork } = work;
  return {
    originations: [
      (state, ctx) => {
        const { bank } = state;
        if(state.entityBooks?.services){
          settleBanks(catalog,state);
          postNdfi(catalog,state,'originations');
          postAbl(catalog,state,'originations');
          postWarehouse(catalog,state,'originations');
        }
        // The mortgages made for sale last month are sold, at this month's price (07 §11).
        const market = saleMarketOf(catalog, state.macro);
        sellHeldForSale(catalog, bank.loans.sales, bank.ledger, ctx.month, state.rates, market, state.entityBooks?.servicing?retainDelivery(catalog,state):undefined);
        if(state.mortgages)settleMortgages(catalog,state);
        // The bank makes the loans it has the money for: beyond what its cash and the steps of its waterfall that fund lending cover, borrowers are turned away, every product alike.
        // The loans kept one by one: the reviews due, and what the player decided about this loan or that.
        const drawn = ctx.mode === 'stochastic' && !work.driven;
        const chosen = decisionsOf(state);
        chosen.loanActions.forEach((entry, at) => {
          const loan = bank.loans.material.loans.find((held) => held.id === entry.loan);
          // A sale is told of once it is made: the desk's below, the market's at the month's end.
          if (entry.action === 'sell' || entry.action === 'participate') return;
          // The last of them are the rule's: the grade on the loan's file called for them.
          const ruled = at >= chosen.loanActions.length - (chosen.ruledLoanActions ?? 0);
          if (loan) state.changes.push({ month: ctx.month, area: 'materialLoans', mode: ruled ? chosen.modes.materialLoans : 'manual', kind: 'action', control: `loan.${entry.action}`, to: loan.borrower, unit: 'text', ...(ruled ? { reason: { code: 'loanGrade' as const, value: loan.rating } } : {}) });
        });
        const actions = drawn ? ctx.rngFor('credit', MATERIAL_ACTIONS) : null;
        // What the player signed to sell to the other banks is theirs to bid on; the rest is the desk's to do, as it always was.
        const shares = new Map(bank.loans.material.loans.map((loan) => [loan.id, { borrower: loan.borrower, share: loan.share, guaranteed: !!loan.sbaSold }]));
        const onDesk = deskActions(chosen, work.loans.sales);
        const lapsed = new Set<number>();
        let downgraded: number;
        if (work.loans.opening && !work.loans.bystander) {
          const { retained } = work.loans;
          if (retained) retained.act = retained.open.act(chosen.material, chosen.loanActions, actions, market);
          const done = retained?.act ?? actOnRetainedLoans(catalog, bank.loans, bank.ledger, ctx.month, chosen.material,
            chosen.loanActions, actions, work.loans.opening, market);
          work.loans.workouts = done.workouts;
          downgraded = done.downgraded;
          // C11 excludes all dispositions. Keep the original route for
          // ordinary, non-agent files, without another draw or review.
          for (const { loan, action } of onDesk) if ((action === 'sell' || action === 'participate') && !bank.loans.material.loans.some(file => file.id === loan)) lapsed.add(loan);
          const sales = onDesk.filter(x => (x.action === 'sell' || x.action === 'participate') && bank.loans.material.loans.some(file => file.id === x.loan && file.agent === undefined));
          if (sales.length) {
            const reviewed = bank.loans.material.month.reviews;
            downgraded += actOnMaterialLoans(catalog, bank.loans, bank.ledger, ctx.month, chosen.material, sales, null, market, false);
            bank.loans.material.month.reviews += reviewed;
          }
        } else {
          downgraded = actOnMaterialLoans(catalog, bank.loans, bank.ledger, ctx.month, chosen.material, onDesk, actions, market);
          onDesk.forEach(({ loan, action }, at) => {
            if ((action === 'sell' || action === 'participate') && !bank.loans.material.loans.some(file => file.id === loan) &&
              onDesk.slice(0, at).some(x => x.loan === loan && x.action === 'secure')) lapsed.add(loan);
          });
        }
        for (const { loan, action } of onDesk) {
          const before = shares.get(loan);
          if (!before || (action !== 'sell' && action !== 'participate')) continue;
          // Asked for collateral first, the borrower paid the loan off and left nothing to sell.
          if (lapsed.has(loan)) {
            state.changes.push({ month: ctx.month, area: 'materialLoans', mode: 'manual', kind: 'action', control: 'loan.lapsed', to: before.borrower, unit: 'text' });
            continue;
          }
          const left = bank.loans.material.loans.find((held) => held.id === loan)?.share ?? 0;
          if (action === 'sell' ? left === 0 : left < before.share && (left > 0 || !before.guaranteed)) state.changes.push({ month: ctx.month, area: 'materialLoans', mode: 'manual', kind: 'action', control: `loan.${action}`, to: before.borrower, unit: 'text' });
        }
        // A review that puts a large loan among the criticized, and a borrower who takes a loan elsewhere when asked for more collateral, are news of their own.
        if (downgraded > 0) state.alerts.push({ kind: 'largeLoanDowngraded', severity: 'amber', month: ctx.month, amount: downgraded });
        if (bank.loans.material.month.left > 0) state.alerts.push({ kind: 'largeLoanLeft', severity: 'amber', month: ctx.month, amount: bank.loans.material.month.left });
        // A run that draws nothing (a forecast, or an economy made to follow a path) has no loan fall behind on its own: from here every loan is a loan of its cohort like any other.
        // The piece kept of a credit the bank leads alone stays on record, apart from its cohort as in the game: its desk services what others hold by it, and would otherwise take it for repaid (`stepMaterial`).
        // So does a loan whose parts other banks hold by title, where those banks are in the run.
        const apart = (loan: MaterialLoan) => loan.agent !== undefined || (!!loan.titled && !!state.industry);
        if (!drawn) bank.loans.material.loans = bank.loans.material.loans.some(apart) ? bank.loans.material.loans.filter(apart) : [];
        // Something is kept back for the month's own bills, which come due after its loans are made.
        const bills = roundHalfAway((state.summaries.at(-1)?.noninterestExpense ?? 0) * config.liquidity.lendingReserveExpenseMonths);
        const minimumCash = roundHalfAway(totalDeposits(catalog, bank.ledger.balances) * chosen.minimumCashShareOfDeposits);
        const standing = fundingStandingOf(catalog, state);
        // While funding is not run by hand the bank lends no further than keeps it inside the board's limits on liquidity (26 §1; 08 §7.2).
        let heldBy: LiquidityLimit | null = null;
        let capacity: number;
        if (chosen.limitsBind) {
          const position = collateralPosition(catalog, bank, state.rates, undefined, standing.facility === true);
          const sources = lendingSources(catalog, bank, state.rates, minimumCash, standing, chosen.waterfall, position);
          const within = lendingWithinLimits(fundingMix(catalog, bank, state.rates, position), chosen.liquidityLimits, sources.cash, sources.borrowed);
          capacity = within.capacity;
          heldBy = within.held;
        } else capacity = lendingCapacity(catalog, bank, state.rates, minimumCash, standing, chosen.waterfall);
        // Where the bank's growth is held (enforcement, prompt corrective action, its business plan), it lends out of its own cash and no further than the month's hold leaves: what it would raise by selling securities counts against the room too, for the waterfall may borrow it first.
        if (Number.isFinite(work.hold.borrowRoom)) {
          const sources = lendingSources(catalog, bank, state.rates, minimumCash, standing, chosen.waterfall);
          const own = cashBalance(catalog, bank) - minimumCash;
          capacity = Math.min(capacity, Math.max(0, Math.floor(own + Math.min(Math.max(0, sources.cash - own) + sources.borrowed, work.hold.borrowRoom))));
        }
        let room = Math.max(0, capacity - bills);
        // A signed direct lease consumes both cash and 100% RWA room.
        // Pass only the unspent capacity on to the ordinary closings.
        const desk=state.entityBooks?.services?.desks.findLast(d=>d.pool==='correspondent'&&!d.completed);
        const r=desk?.history.at(-1)?.interbank,prior=desk?.history.at(-2)?.interbank;
        const warehouse=state.entityBooks?.services?.desks.findLast(d=>d.pool==='warehouse'&&!d.completed);
        const w=warehouse?.history.at(-1)?.warehouse,old=warehouse?.history.at(-2)?.warehouse;
        const risk=w?Math.max(0,w.commitment-(old?.balance??0)-Math.round((old?.unused??0)*Number(catalog.loanCommitmentConversion[bank.loans.grid.warehouse?.product??0]))):0;
        const ndfi=state.entityBooks?.services?.desks.findLast(d=>d.pool==='ndfi'&&!d.completed);
        const funds=ndfi?.history.at(-1)?.ndfi,opening=ndfi?.history.at(-2)?.ndfi;
        const fundRisk=funds?Math.max(0,funds.commitment-(opening?.balance??0)-Math.round((opening?.unused??0)*Number(catalog.loanCommitmentConversion[bank.loans.grid.ndfi?.product??0]))):0;
        const abl=state.entityBooks?.services?.desks.findLast(d=>d.pool==='abl'&&!d.completed);
        const live=abl?.history.at(-1)?.abl,previous=abl?.history.at(-2)?.abl;
        const lineRisk=live?Math.max(0,live.commitment-(previous?.balance??0)-Math.round((previous?.unused??0)*Number(catalog.loanCommitmentConversion[bank.loans.grid.abl?.product??0]))):0;
        const reserved=risk+fundRisk+lineRisk+(r?Math.max(0,r.drawn+r.unused+r.dueFrom-(prior?.drawn??0)-Math.round((prior?.unused??0)*Number(catalog.loanCommitmentConversion[bank.loans.grid.interbank?.product??0]))-(prior?.dueFrom??0))*config.correspondent.weight:0);
        const committed = (funds?.unused??0)+(live?.unused??0)+(w?.unused??0)+(r?.unused??0)+(r?.payable??0)+(r?.accrued??0);
        room=Math.max(0,room-committed);
        let leased = 0;
        if (state.entityBooks?.leases) {
          const index = product(catalog);
          const market = parts.franchise?.marketOf[index] ?? -1;
          let allowed = room;
          if (chosen.growthGate && !state.settings.takenOver.loans[index] && bank.capital) {
            const limits = capitalRoom(bank.capital, chosen.capitalTargets).byTarget;
            if (bank.capital.riskWeightedAssets > 0)
              allowed = Math.max(0, Math.min(room, limits.cet1-reserved, limits.total-reserved));
            if (state.governance.late > state.governance.creditLimit) allowed = 0;
          }
          leased = leaseIntake(catalog, state, loanPlan, allowed, work.marketing.leadLoans[market] ?? 0);
          room -= leased;
        }
        // The month's approvals join the pipeline, and what is due closes, as far as the bank's offices can close it.
        const lenders=lendingCapacityOf(catalog,state);
        const office=state.mortgages?prepareMortgage(catalog,state,loanPlan,lenders):undefined;
        advancePipeline(catalog, bank.loans, loanPlan, lenders, work.params as BankLoanParams, closing,office,state.entityBooks?.sba?intake(catalog,state,loanPlan):undefined);
        if(state.entityBooks?.sba)limitSba(catalog,state,closing);
        // The loan officers are paid on what they closed, before partners' loans join it: as far as the bank has the money for it (below).
        const ownClosed = Float64Array.from(closing.volume);
        if(state.entityBooks?.services)requestLine(catalog,state,closing,room);
        if(state.entityBooks?.services)authorize(catalog,state,closing,calendar.monthOfYear(ctx.month),Math.max(0,1-work.cycle.demandMultiple));
        // While lending is not run by hand, the bank's own loans are held to its capital targets and its cap on commercial real estate (10 §4.5; 26 §2): those turned away go to other lenders.
        if (chosen.growthGate) {
          const gated = holdToGate(catalog, bank.loans.grid, bank.capital, chosen.capitalTargets, chosen.growthGate, state.settings.takenOver.loans, closing, state.governance.late > state.governance.creditLimit, leased+reserved, bank.loans.matched);
          if (gated.by !== null) state.alerts.push({ kind: 'lendingHeld', severity: 'amber', month: ctx.month, amount: gated.held, policy: gated.by });
        }
        let waited = 0;
        for (let p = 0; p < bank.loans.waitedOut.length; p++) waited += bank.loans.waitedOut[p] as number;
        if (waited > 0) state.alerts.push({ kind: 'lendersAtCapacity', severity: 'amber', month: ctx.month, amount: waited });
        // What the bank's partners send joins the month's closings (07 §14): their loans come at the partner's rate and risk, and take none of the bank's own lenders' time.
        const sent = partnerLending(catalog, state.programs, ctx.month, state.rates, work.cycle.demandMultiple, drawn ? (program) => ctx.rngFor('credit', PARTNER_MONTH + program) : null, partnerWork);
        for (let row = 0; row < closing.volume.length; row++) {
          const more = sent.volume[row] as number;
          if (!(more > 0)) continue;
          const total = (closing.volume[row] as number) + more;
          const w = more / total;
          joinAsProduct(catalog, closing, row, more);
          closing.coupon[row] = (closing.coupon[row] as number) + ((sent.coupon[row] as number) - (closing.coupon[row] as number)) * w;
          closing.spread[row] = (closing.spread[row] as number) + ((sent.spread[row] as number) - (closing.spread[row] as number)) * w;
          closing.risk[row] = (closing.risk[row] as number) + ((sent.risk[row] as number) - (closing.risk[row] as number)) * w;
          closing.severity[row] = (closing.severity[row] as number) + (1 - (closing.severity[row] as number)) * w;
          closing.volume[row] = total;
        }
        let wanted = 0;
        for (let row = 0; row < closing.volume.length; row++) wanted += closing.volume[row] as number;
        let turnedAway = 0;
        let closes = wanted;
        // Closed purchases require the premium as well as principal.
        const buying=state.mortgages?.at(-1)?.history.at(-1);
        const premium=buying?.closingChannel==='correspondent'?roundHalfAway(buying.due*config.mortgage.purchasePremium):0;
        const { bids } = work.loans;
        // Trades between the other banks leave the bank's own lending as it is.
        const trade = work.loans.bystander ? undefined : work.loans.trade;
        const locked = bids?.remaining.player;
        const own = trade && ownLoanFunds(catalog, state, chosen);
        // What the player signed for off the market is the bank's own cash, set aside at the lock with what looking into it costs: the month's loans have the rest.
        const signed = bids && hasPurchaseAuthority(bids) ? bids : null;
        const setAside = signed ? purchaseCost(signed) : 0;
        const principalRoom = Math.max(0, room - premium - setAside);
        if (wanted > principalRoom) {
          closes = 0;
          for (let row = 0; row < closing.volume.length; row++) {
            closing.volume[row] = Math.floor(((closing.volume[row] as number) * principalRoom) / wanted);
            closes += closing.volume[row] as number;
          }
          turnedAway = wanted - closes;
        }
        // Each partner is paid on what the bank took of its loans.
        const funded = wanted > principalRoom ? principalRoom / wanted : 1;
        const mortgage=office===undefined?undefined:closeMortgage(catalog,state,closing,ownClosed,office);
        work.commission = commissionOn(catalog, ownClosed, funded, office);
        // What the bank's own lenders closed, by product, for its customers.
        work.ownClosed.fill(0);
        for (let row = 0; row < ownClosed.length; row++) {
          const p = (row / catalog.tiers) | 0;
          work.ownClosed[p] = (work.ownClosed[p] as number) + Math.floor((ownClosed[row] as number) * (p===office?1:funded));
        }
        const partnerFees = new Float64Array(catalog.loans.length);
        for (const program of state.programs.partners.programs) program.lastMonth = 0;
        for (const { program, byTier } of sent.sent) {
          let took = 0;
          for (const amount of byTier) took += Math.floor(amount * funded);
          program.lastMonth = took;
          program.lent += took;
          partnerFees[program.product] = (partnerFees[program.product] as number) + roundHalfAway(took * program.fee);
          bank.loans.sales.month.partnerLent[program.product] = (bank.loans.sales.month.partnerLent[program.product] as number) + took;
        }
        // Capital as last measured; before the first month end, what the bank's owners have in it.
        const capital = bank.capital?.totalCapital ?? Math.max(0, netAssets(catalog, bank.ledger.balances));
        // Parts of other banks' loans the bank decided to buy (07 §15): looked into first, and bought within its limit on one borrower and the cash it has.
        let purchases: PurchaseResults = { bought: 0, byProduct: bank.loans.sales.month.bought, diligence: 0, declined: 0, overLimit: 0, unfunded: 0 };
        // A signed participation is already a loan. Keep it out of the
        // primary funnel and join its terms after material formation.
        const bought = trade && chosen.participationOrders.length ? createClosings(catalog) : null;
        // The orders are the player's own in every mode, with or without a syndications desk: its purchase rule advises, and neither adds an order nor stops one (4.10.1, 9.P1d).
        // A part another bank has on offer is looked into now and paid for with the month's trades, at its end; one with no bank behind it is a loan of the month's.
        const purchase = (rows: typeof closing, funds: number) => {
          if (signed) {
            const begun = work.loans.purchases = beginLoanPurchases(catalog, state, signed, { closing: rows, spare: funds });
            purchases = begun.purchases;
            return begun.spare;
          }
          const left = buyParticipations(catalog, state.programs, bank.loans.material, chosen.participationOrders, rows, state.rates, capital, chosen.material, funds, ctx.month, drawn ? ctx.rngFor('credit', PARTICIPATION_BUYS) : null, state.changes, purchases);
          payDiligence(catalog, bank.ledger, ctx.month, purchases.diligence);
          state.programs.participations.month = { diligence: purchases.diligence, declined: purchases.declined };
          if (purchases.declined > 0) state.alerts.push({ kind: 'participationDeclined', severity: 'amber', month: ctx.month, amount: purchases.declined });
          if (state.entityBooks?.syndications) recordPurchases(state, purchases);
          return left;
        };
        // Scale the pipeline exactly once, before purchases. Even the
        // cents left by flooring individual rows are ordinary spare.
        let spare = principalRoom - closes;
        if (chosen.participationOrders.length) spare = purchase(bought ?? closing, spare);
        turnedAway += purchases.unfunded;
        if (turnedAway > 0) state.alerts.push({ kind: 'loansTurnedAway', severity: 'amber', month: ctx.month, amount: turnedAway, ...(heldBy ? { limit: heldBy } : {}) });
        const files:File[]=[];
        // Commercial loans are made one at a time: the month's closings of each kind become whole loans, the largest of them kept one by one.
        if (drawn) {
          const guest = state.franchise;
          const where = guest ? { counties: guest.counties, weights: guest.counties.map((_, k) => (guest.branches[k] as number) + (guest.loanOffices[k] as number)) } : { counties: state.setup.homeCounty === null ? [] : [state.setup.homeCounty], weights: [1] };
          const rng = ctx.rngFor('credit', MATERIAL_LOANS);
          const slots = state.entityBooks?.sba?.at(-1)?.history.at(-1)?.capacity;
          if (trade) {
            const { industry, industryMonth } = parts;
            if (!industry || !industryMonth?.runs || !bids || !locked || !own) throw Error('Missing primary market');
            // The desk cannot borrow for a retention. Its extra test uses
            // both readings, net of the same claims, including actual fees.
            // Ordinary loans retain the full approved waterfall above.
            // The lock's figures are already net of what was signed for off the market.
            const begun = work.loans.purchases;
            const outside = begun ? begun.outsideBought.reduce((sum, row) => sum + row.principal, 0) : purchases.bought;
            const spent = purchases.bought + (begun ? begun.realSpend - (purchases.bought - outside) : 0) + purchases.diligence;
            const net = begun ? outside + purchases.diligence - begun.looks.reduce((sum, look) => sum + look.cost, 0) : spent;
            const available = {
              cash: Math.max(0, Math.min(locked.cash - net, own.cash - spent) - premium - leased - committed -
                partnerFees.reduce((sum, n) => sum + n, 0)),
              principal: Math.max(0, Math.min(locked.principal - outside, own.principal - purchases.bought) - leased - Math.ceil(reserved)),
            };
            const prior = lendingCapacityOf(catalog, trade.prior);
            // A pending file still needs a staffed closing in its own
            // product and tier. Test its actual retained exposure against
            // the growth gate, leaving the other approved rows in place.
            const approve = (product: number, tier: number, lent: number) => {
              const family = Number(catalog.loanFamily[product]);
              const ready = Number(bank.loans.ready[family]);
              const current = Math.min(ready, Number(lenders[family]));
              const common = Math.min(current, Number(prior[family]));
              if (!(common > 0)) return false;
              const row = product * catalog.tiers + tier;
              if (Math.floor(Number(ownClosed[row]) * (common / current)) < 1) return false;
              // Prior pending volume already went through the officers.
              // It supplies neither new staff capacity nor new money.
              const start = product * catalog.tiers;
              let made = lent;
              for (let t = 0; t < catalog.tiers; t++) made += Number(closing.volume[start + t]);
              const staffed = Math.floor(Number(work.ownClosed[product]) * (common / current));
              if (made > staffed + Math.max(0, Number(bank.loans.material.pending[product]))) return false;
              if (!chosen.growthGate || state.settings.takenOver.loans[product]) return true;
              const trial = { ...closing, volume: closing.volume.slice() };
              trial.volume[row] = Number(trial.volume[row]) + lent;
              // Earlier rows were already checked. They may include
              // manual and partner business outside this gate.
              const proposed = trial.volume[row];
              holdToGate(catalog, bank.loans.grid, bank.capital, chosen.capitalTargets, chosen.growthGate,
                state.settings.takenOver.loans, trial, state.governance.late > state.governance.creditLimit, leased + reserved, bank.loans.matched);
              return trial.volume[row] === proposed;
            };
            work.loans.formation = formPrimaryLoans(catalog, industry, industryMonth.runs, state, trade.attempt, bids,
              { closing, where, spare, rng, files, ...(slots !== undefined && { slots }), available, approve });
            if (bought) for (const [row, more] of bought.volume.entries()) {
              if (!more) continue;
              const total = Number(closing.volume[row]) + more;
              joinAsProduct(catalog, closing, row, more);
              for (const field of ['coupon', 'spread', 'risk', 'severity'] as const) {
                const before = Number(closing[field][row]);
                closing[field][row] = before + (Number(bought[field][row]) - before) * (more / total);
              }
              closing.volume[row] = total;
            }
          } else formLoans(catalog, bank.loans.material, closing, capital, chosen.material, chosen.loanTerms, where, spare,
            ctx.month, rng, files, slots, state.entityBooks?.syndications ? leadingDesk(catalog, state, capital) : undefined);
        }
        const overLimit = bank.loans.material.month.overLimit + purchases.overLimit;
        if (overLimit > 0) state.alerts.push({ kind: 'overLendingLimit', severity: 'amber', month: ctx.month, amount: overLimit });
        // The share of the month's mortgages that is made to be sold is held for sale, and the rest goes on the books (07 §11).
        makeForSale(catalog, bank.loans.sales, bank.ledger, ctx.month, closing, mortgage?.shares??chosen.loanSales.mortgageShare, { share: chosen.mortgageForwardShare, rates: state.rates, market,...(mortgage?{execution:mortgage.execution}:{}) });
        if(mortgage)finishMortgage(catalog,state,office);
        if(files.length||state.entityBooks?.sba)place(catalog,state,closing,files,drawn);
        originateLoans(catalog, bank.loans, bank.ledger, ctx.month, closing.volume, closing.coupon, closing.spread, closing);
        payPartnerFees(catalog, bank.loans, bank.ledger, ctx.month, partnerFees);
      },
    ],
    runoff: [
      (state, ctx) => {
        const { grid } = state.bank.loans;
        if (work.speeds.length !== grid.balance.length) work.speeds = new Float64Array(grid.balance.length);
        // Each cohort prepays as its rate stands against the market's this month; borrowers less satisfied than usual refinance elsewhere sooner (11 §2.3).
        prepaySpeeds(catalog, grid, state.rates, state.macro?.values ?? null, calendar.monthOfYear(ctx.month), work.speeds);
        const kept = loanRetention(catalog, state.satisfaction);
        const cells = grid.tiers * grid.buckets;
        for (let i = 0; i < catalog.loans.length; i++) {
          const factor = kept[i] as number;
          if (factor === 1) continue;
          for (let cell = i * cells; cell < (i + 1) * cells; cell++) work.speeds[cell] = Math.min(1, (work.speeds[cell] as number) * factor);
        }
        const { retained } = work.loans;
        if (retained?.act) retained.act.pay(work.speeds);
        else runOffLoans(catalog, state.bank.loans, state.bank.ledger, ctx.month, work.params as BankLoanParams, work.speeds);
        work.loans.trade?.attempt.runoffSales(ctx);
      },
    ],
    events: [
      (state, ctx) => {
        // Offers come only in the game itself: a forecast, or an economy made to follow a path, draws nothing.
        if (ctx.mode !== 'stochastic' || work.driven || state.status !== 'active') return;
        if (calendar.isQuarterEnd(ctx.month)) {
          // A partner whose loans are seen to default well over the record it gave is news: the player decides whether to keep its program.
          const worse = observePrograms(catalog, state.programs, (program) => ctx.rngFor('credit', PARTNER_RECORD + program));
          if (worse > 0) state.alerts.push({ kind: 'partnerRecordWorse', severity: 'amber', month: ctx.month, ratio: worse });
          const offers = offerPartners(catalog, state.programs, decisionsOf(state).partners.development, ctx.month, ctx.rngFor('credit', PARTNER_OFFERS));
          if (offers > 0) state.alerts.push({ kind: 'partnerOffers', severity: 'amber', month: ctx.month, ratio: offers });
        }
        const rng = ctx.rngFor('credit', PARTICIPATION_OFFERS);
        // Where the other banks are in the game, what is on offer is what they have to sell: the player sees next month's tape before it goes to the rest of them.
        if (!publishLoanOffers(parts, work, state, ctx.month + 1, rng)) offerParticipations(catalog, state.programs, ctx.month, rng);
      },
    ],
  };
}
