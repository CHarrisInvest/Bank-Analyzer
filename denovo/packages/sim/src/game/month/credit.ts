import {writeOffPlacement} from '../../businesses/correspondent';
import {serviceEquipment} from '../../businesses/equipment';
import {closeLine} from '../../businesses/brokerage-books';
import {completeIssue} from '../../businesses/issuing';
import { beforeCredit, serviceSba } from '../../businesses/sba';
import { seven } from '../../businesses/sba-economics';
/**
 * The month's credit: what the bank's loans meet, draws on commitments, sales out of the
 * portfolio, property held and sold, charge-offs, and the allowance.
 */
import { assessLoans, chargeOffLoans, holdPropertyTaken, drawOnCommitments, provideForLoans, sellFromPortfolio, titledLoans } from '../../bank/loan-book';
import { saleMarketOf } from '../sales';
import { LATE, LATE_SLOTS } from '../../kernels/loan-grid';
import { createLossRates } from '../../credit/losses';
import { allowanceBasis, bankConcentration, playerConditions } from '../credit';
import { playerPace } from '../workouts';
import { MONTHS_PER_YEAR } from '../../core/time';
import { bankDamage, damageCollateral, struckBook } from '../../shocks/damage';
import { MATERIAL_MONTH, PROPERTY_SALES, STRUCK_LOANS, decisionsOf, type EngineParts, type MonthSteps, type MonthWork } from './parts';

export function creditSteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const { config, catalog, calendar, regional, franchise, processes } = parts;
  const { conditionsWork } = work;
  return {
    credit: [
      (state, ctx) => {
        const prior=state.bank.loans.sba?beforeCredit(catalog,state):undefined;
        const lossRates = (work.lossRates ??= createLossRates(state.bank.loans.grid));
        const conditions = playerConditions(catalog, regional, franchise, state, conditionsWork, ctx.mode === 'stochastic');
        // Borrowers draw on their lines, harder in a downturn, and construction loans take the month's part.
        drawOnCommitments(catalog, state.bank.loans, state.bank.ledger, ctx.month, conditions.stress, work.loans.retained?.act?.traced);
        const ndfi=state.bank.loans.grid.ndfi;
        if(ndfi)state.bank.loans.drawn[ndfi.product]=ndfi.draw;
        const abl=state.bank.loans.grid.abl;
        if(abl)state.bank.loans.drawn[abl.product]=abl.draw;
        const w=state.bank.loans.grid.warehouse;
        if(w)state.bank.loans.drawn[w.product]=w.draw;
        const x=state.bank.loans.grid.interbank;
        if(x){
          state.bank.loans.drawn[x.product]=x.draw;
          writeOffPlacement(catalog,state);
        }
        if(state.entityBooks?.leases)serviceEquipment(catalog,state,conditions);
        // What the month's storms destroyed of the collateral, before the loans are assessed on it.
        const damage = bankDamage(catalog, franchise, state, ctx.month);
        const covers = damage && damageCollateral(catalog, state.bank.loans, damage);
        assessLoans(catalog, state.bank.loans, conditions, lossRates);
        // Loans the bank decided to sell out of its portfolio go at what the month's market pays for them (07 §11).
        const sales = decisionsOf(state).poolSales.filter(x => !work.loans.sales?.pool(x));
        if (sales.length > 0) {
          const book = state.bank.loans.sales.month;
          sellFromPortfolio(catalog, state.bank.loans, state.bank.ledger, ctx.month, sales, lossRates, state.rates, saleMarketOf(catalog, state.macro));
          catalog.loans.forEach((p, i) => {
            const note = (what: string, amount: number) => (amount > 0 ? state.changes.push({ month: ctx.month, area: 'loanPricing', mode: 'manual', kind: 'action', control: `sale.${what}.${p.id}`, to: amount, unit: 'cents' }) : 0);
            note('paying', book.poolSold[i] as number);
            note('defaulted', book.noteSold[i] as number);
          });
        }
        // Past the supervisors' guidance on commercial real estate, the bank's property loans answer more sharply to the economy (07 §7.4): the player is told while it lasts.
        const concentration = bankConcentration(catalog, state);
        if (concentration.multiple > 1) {
          const guidance = catalog.config.credit.concentration;
          const times = Math.max(concentration.commercialRealEstate / guidance.commercialRealEstate.ofCapital, concentration.construction / guidance.construction.ofCapital);
          state.alerts.push({ kind: 'propertyConcentration', severity: 'amber', month: ctx.month, ratio: times });
        }
        // Workouts (07 §8.3, §8.4): the property the bank holds is carried, written down and sold; then the month's foreclosures and modifications, with its charge-offs.
        const drawn = ctx.mode === 'stochastic' && !work.driven;
        const chosen = decisionsOf(state);
        const { workouts } = state.bank.loans;
        for (const entry of chosen.propertyActions) {
          const property = workouts.properties.find((held) => held.id === entry.property);
          if (property) state.changes.push({ month: ctx.month, area: 'creditAdministration', mode: 'manual', kind: 'action', control: `property.${entry.disposition === -1 ? 'asProduct' : (config.workouts.dispositions[entry.disposition]?.id ?? '')}`, to: property.name, unit: 'text' });
        }
        holdPropertyTaken(catalog, state.bank.loans, state.bank.ledger, ctx.month, conditions, chosen.workouts, chosen.propertyActions, drawn ? ctx.rngFor('credit', PROPERTY_SALES) : null);
        const draws = drawn ? ctx.rngFor('credit', MATERIAL_MONTH) : null;
        const plan = { settings: chosen.workouts, pace: playerPace(catalog, processes, franchise, state), ...(damage && covers ? { struck: struckBook(catalog, state.bank.loans, damage, covers, drawn ? ctx.rngFor('credit', STRUCK_LOANS) : null) } : {}) };
        const { retained } = work.loans;
        if (retained?.act) retained.close = retained.act.credit(lossRates, draws, plan);
        else chargeOffLoans(catalog, state.bank.loans, state.bank.ledger, ctx.month, lossRates, draws, plan);
        // A property taken from a large borrower, or sold, is news of its own.
        if (workouts.news.taken > 0) state.alerts.push({ kind: 'propertyTaken', severity: 'amber', month: ctx.month, amount: workouts.news.taken });
        if (workouts.news.sold > 0) state.alerts.push({ kind: 'propertySold', severity: 'amber', month: ctx.month, amount: workouts.news.sold });
        // A large loan that went 90 days late, or was charged off, is news of its own.
        const single = state.bank.loans.material.month;
        if (single.seriouslyLate > 0) state.alerts.push({ kind: 'largeLoanBehind', severity: 'amber', month: ctx.month, amount: single.seriouslyLate });
        if (single.chargedOff > 0) state.alerts.push({ kind: 'largeLoanChargedOff', severity: 'amber', month: ctx.month, amount: single.chargedOff });
        // Loans 90 days late or not accruing, against all loans: the player is told while they are many.
        const { grid } = state.bank.loans;
        if (grid.late) {
          let owed = 0;
          let bad = 0;
          // Loans to community development funds, as the last month left them: their own month comes later.
          if (state.bank.community) {
            owed += state.bank.community.loans;
            bad += state.bank.community.late;
          }
          for (let cell = 0; cell < grid.cells; cell++) {
            const held = grid.balance[cell] as number;
            if (held === 0) continue;
            owed += held;
            bad += (grid.late[cell * LATE_SLOTS + LATE.days90] as number) + (grid.late[cell * LATE_SLOTS + LATE.liquidation] as number);
          }
          // What is held by title settles at the month's end: read as the last month left it.
          for (let i = 0; i < catalog.loans.length; i++) {
            const titled = titledLoans(state.bank.loans, i);
            owed += titled.owed;
            bad += titled.late;
          }
          // Leases, and loans behind a securitization kept on the books, as the last month left them.
          owed += (state.bank.loans.equipment?.investment ?? 0) + (state.bank.trustPositions?.reduce((n, p) => n + p.loan, 0) ?? 0);
          bad += state.bank.loans.equipment?.late ?? 0;
          if(ndfi){
            owed+=ndfi.balance;
            for(const p of ndfi.positions)if(!p.performing)bad+=p.amount;
          }
          if(abl){
            owed+=abl.balance;
            for(const p of abl.positions)if(!p.performing)bad+=p.amount;
          }
          if(w){
            owed+=w.balance;
            for(const p of w.positions)if(!p.performing)bad+=p.amount;
          }
          if(x){
            owed+=x.balance;
            for(const p of x.positions)if(!p.performing)bad+=p.amount;
          }
          state.governance.late = owed > 0 ? bad / owed : 0;
          if (owed > 0 && bad / owed > config.player.allowance.nonperformingAlertShare) state.alerts.push({ kind: 'nonperformingLoans', severity: 'amber', month: ctx.month, ratio: bad / owed, amount: bad });
        }
        // Apply defaulted residual basis before measuring the provision.
        if (prior || state.entityBooks?.sba) serviceSba(catalog, state, prior);
        if(state.bank.loans.grid.securedLine)closeLine(catalog,state);
        const basis=allowanceBasis(catalog,state,conditions,work.driven,ctx.month,(calendar.monthOfYear(ctx.month)%MONTHS_PER_YEAR)+1,conditionsWork);
        // What the player holds by title is settled at the month's end on the same economy. The buffers behind it are the month's, and are read into again.
        if (work.loans.titles) work.loans.own = structuredClone({ conditions, basis });
        const book=state.bank.loans;
        provideForLoans(catalog,book,state.bank.ledger,ctx.month,lossRates,basis);
        const deskNdfi=ndfi&&state.entityBooks?.services?.desks.findLast(d=>d.pool==='ndfi'&&!d.completed)?.history.at(-1);
        if(deskNdfi&&ndfi)deskNdfi.reserves={overlay:basis.overlay,acl:Number(book.allowance[ndfi.product]),unused:Number(book.unfunded[ndfi.product]),provision:Number(book.provision[ndfi.product])};
        const deskAbl=abl&&state.entityBooks?.services?.desks.findLast(d=>d.pool==='abl'&&!d.completed)?.history.at(-1);
        if(deskAbl&&abl)deskAbl.reserves={overlay:basis.overlay,acl:Number(book.allowance[abl.product]),unused:Number(book.unfunded[abl.product]),provision:Number(book.provision[abl.product])};
        const warehouse=w&&state.entityBooks?.services?.desks.findLast(d=>d.pool==='warehouse'&&!d.completed)?.history.at(-1);
        if(warehouse&&w)warehouse.reserves={overlay:basis.overlay,acl:Number(book.allowance[w.product]),unused:Number(book.unfunded[w.product]),provision:Number(book.provision[w.product])};
        const close=x&&state.entityBooks?.services?.desks.findLast(d=>d.pool==='correspondent'&&!d.completed)?.history.at(-1);
        if(close&&x)close.reserves={overlay:basis.overlay,acl:Number(book.allowance[x.product]),unused:Number(book.unfunded[x.product]),provision:Number(book.provision[x.product])};
        if(state.bank.loans.grid.issuing)completeIssue(catalog,state);
        const desk = state.entityBooks?.sba?.at(-1)?.history.at(-1);
        if (desk) desk.allowance = Number(state.bank.loans.allowance[seven(catalog)]);
      },
    ],
  };
}
