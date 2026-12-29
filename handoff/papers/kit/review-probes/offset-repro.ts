import {bankConfig} from '../packages/config/src/index.ts';
import {createEngine, marketRatesFromMacro, money,buildCatalog, cashBalance} from '../packages/sim/src/index.ts';
const $ = money.fromDollars;
const c = buildCatalog(bankConfig);
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
import { shiftRates,holdingPrice,securityYield,markSecurities,closePeriod,checkBank,capitalize,createPlayerBank,beginSecuritiesMonth,buySecurities,transferToHeldToMaturity } from '../packages/sim/src/index.ts';
const b=createPlayerBank(c,'Probe');capitalize(c,b,{commonStock:$(3000000),surplus:$(27000000),preOpeningCosts:$(1500000)});
const book=b.securities;
const shifted=shiftRates(rates,0.00005);
const begin=(m)=>beginSecuritiesMonth(c,book,b.ledger,m);
const end=(m)=>{markSecurities(c,book,b.ledger,m,m===0?rates:shifted);closePeriod(c.chart,b.ledger);console.log('month',m,Array.from(book.frozen).filter(x=>x),book.frozenTotal,checkBank(c,b))};
begin(0);
for (const n of [3,12]) {
 const y=securityYield(c,rates,0,n), p=holdingPrice(c,shifted,0,y,n-2,0,0),a=$(Math.round(10/Math.abs(p-1)));
 console.log(n,y,p,a);
 buySecurities(c,book,b.ledger,0,rates,{classIndex:0,maturityMonths:n,amount:a,designation:'afs'});
}
end(0);
begin(1);transferToHeldToMaturity(c,book,b.ledger,1,shifted,0,1);end(1);
for(const m of [2,3]){begin(m);end(m);}
