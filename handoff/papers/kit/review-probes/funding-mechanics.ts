import {fundingCalls} from '../packages/sim/src/agents/funding-policy.ts';
import {survivalShortfall,lendingWithinLimits} from '../packages/sim/src/bank/liquidity.ts';
const $=1e8;
const quiet={ liquidityRatio:0.133,liquidityFloor:0.15,liquidShort:1.7*$,liquidShortOnceDue:0,survivalDays:360,survivalLimit:90,survivalShort:0,concentration:0.1,concentrationLimit:0.25,borrowedOvernight:0,member:true,lenderOpen:true,networkOpen:true,inNetwork:false,advanceRoom:$,certificateRoom:$};
console.log(fundingCalls({joinHomeLoanBank:true,useNetwork:true,bidForPublicFunds:false},quiet,{order:[{step:'homeLoanBankTerm',use:true},{step:'brokered',use:true}],brokeredMonths:3,lot:100_000}));
const stress={stressOutflows:[10*$,0.5*$,0.5*$],stressSources:12*$,stressSlow:3*$};
console.log('survival 30,90:',survivalShortfall(stress,30),survivalShortfall(stress,90));
console.log(lendingWithinLimits({totalAssets:100*$,liquidAssets:17*$,liabilities:80*$,wholesaleFunding:4*$,mixJudged:true},{liquidity:0.15,wholesale:0.25},6*$,3*$));
