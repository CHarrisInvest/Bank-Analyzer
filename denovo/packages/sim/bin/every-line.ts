/** Every line of the catalog, each opened as its own worked example opens it: for what holds of all of them alike. No shipped data. */
import type {createEngine,GameState} from '../src/index';
import {treasuryModules} from '@denovo/config';
import {LINES,need} from './company-lines';

type Engine=ReturnType<typeof createEngine>;
export interface Open {s:GameState;engine:Engine}
/** The bank's own lines, each opened as its own worked example opens it. */
export const DESKS:Record<string,()=>Promise<Open>>={
 treasury:async()=>{const m=await import('./treasury');return {s:m.launch(),engine:m.engine};},
 agentCards:async()=>({s:(await import('./cards')).launchCards(),engine:(await import('./treasury')).engine}),
 ownCards:async()=>({s:(await import('./issuing')).launchIssuing(),engine:(await import('./treasury')).engine}),
 merchant:async()=>({s:(await import('./merchant')).install('own'),engine:(await import('./ndfi')).engine}),
 mortgage:async()=>{const m=await import('./servicing');return {s:m.funded(),engine:m.engine};},
 sba:async()=>{const m=await import('./sba');return {s:m.launch(),engine:m.engine};},
 baas_sponsor:async()=>({s:(await import('./baas')).opening(),engine:(await import('./ndfi')).engine}),
 fund_finance:async()=>{const m=await import('./ndfi');return {s:m.opening(),engine:m.engine};},
 abl:async()=>{const m=await import('./abl');return {s:m.opening(),engine:m.engine};},
 warehouse_lending:async()=>{const m=await import('./warehouse');return {s:m.opening(),engine:m.engine};},
 correspondent_banking:async()=>{const m=await import('./correspondent');return {s:m.opening(),engine:m.engine};},
 equipment:async()=>{const m=await import('./equipment');return {s:m.openLease(),engine:m.engine};},
 privateBanking:async()=>({s:(await import('./wealth')).openWealth(),engine:(await import('./treasury')).engine}),
 protection:async()=>({s:(await import('./agency')).openAgency(),engine:(await import('./treasury')).engine}),
 trust:async()=>({s:(await import('./trust')).openTrust(),engine:(await import('./treasury')).engine}),
 securitization:async()=>({s:(await import('./securitization')).openDesk(),engine:(await import('./customer-derivatives')).engine}),
 customerSwaps:async()=>{const m=await import('./customer-derivatives');return {s:m.openDesk(),engine:m.engine};},
 syndications:async()=>{const m=await import('./syndications');return {s:m.openDesk(),engine:m.engine};},
 muniDealer:async()=>{const m=(await import('./capital-markets')).bench();return {s:m.working(),engine:m.engine};},
 communityDesk:async()=>{const m=(await import('./community')).bench();return {s:m.working(),engine:m.engine};},
};
/** Lines that sign the same terms as another and meet the same bars, by the line played in their place. */
export const SAME:Record<string,string>={
 integratedPayables:'treasury',
 prepaid_payroll:'baas_sponsor',hsa_custodian:'baas_sponsor',servicing:'mortgage',networking:'privateBanking',localAgency:'protection',
};
/** Lines that are part of another's desk, by that line: played beside it, since what stops it stops them. */
export const ADDONS:Record<string,string>={...Object.fromEntries(treasuryModules.map(x=>[x,'treasury'])),estate:'trust',custody:'trust',retirement:'trust',collective:'trust',institutional:'custody'};
export const withAddons:Record<string,()=>Promise<Open>>={
 treasury:need(DESKS['treasury']),
 trust:async()=>{const m=await import('./trust'),s=m.openTrust();for(const x of ['estate','custody','institutional','retirement','collective'])m.attach(s,x);return {s,engine:(await import('./treasury')).engine};},
};
export const COMPANIES=LINES.map(x=>x.id);
