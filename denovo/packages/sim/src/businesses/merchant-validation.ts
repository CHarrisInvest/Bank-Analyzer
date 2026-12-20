import {merchantAction,type BusinessCase} from '@denovo/config';
import {entriesBetween,journalFrom,periodRecord} from '../accounting/ledger';
import {leafOf} from '../accounting/coa';
import type {Catalog} from '../bank/catalog';
import type {GameState} from '../game/state';
import {acquiringClose} from './merchant';
import type {Desk,ServiceClose} from './service';

export function invalidMerchant(c:Catalog,s:GameState,d:Desk,b:BusinessCase,h:ServiceClose,prev:ServiceClose|undefined,packet:boolean){
  const x=h.merchant;
  if(d.pool!=='merchant')return !!x||!!h.merchantLinks;
  if(!x||!x.input||!x.opening||!x.carry)return true;
  const input=x.input,o=input.order;
  if(Object.keys(input).length!==6||[input.stress,input.failed,input.provider,input.interrupted,input.runoff]
    .some(v=>typeof v!=='boolean')||input.runoff!==(d.exit!==undefined&&d.exit<=h.month)||
    (o&&(!merchantAction.safeParse(o).success||!b.terms.merchant||
      (o.action==='transfer'?!input.runoff:o.processor!==b.terms.merchant.processor)||
      (o.action==='renew'&&(o.expires<=Math.max(h.month,x.opening.expires)||input.runoff||x.opening.held))||
      (o.action==='reconcile'&&(!x.opening.held||o.held!==x.opening.settlement+x.opening.lots.reduce((n,l)=>n+l.withheld,0)))))||
    (h.handoff&&(o?.action!=='transfer'||o.cost!==h.handoff.cost||o.counterparty!==h.handoff.counterparty||h.stock))||
    (h.handoff&&h.handoff.month!==h.month)||
    (d.completed!==undefined&&h.month>=d.completed&&x.outstanding))return true;
  const opening=prev?.merchant?.carry??(packet&&h.month>d.paid+1?x.opening:undefined);
  const rebuilt=acquiringClose(c.config,b,h,opening,input);
  if(JSON.stringify(rebuilt)!==JSON.stringify(x)||h.revenue!==x.income||h.payout!==x.payouts||
    h.gross!==x.net+x.bounty||x.partner+x.residual!==x.net||
    x.restricted!==x.opening.settlement+x.opening.lots.reduce((v,l)=>v+l.withheld,0)+x.received+x.withheld-x.released-x.applied-x.paid||
    ![x.restricted,x.loss,x.volume,x.income,x.recovered,x.cost].every(v=>Number.isSafeInteger(v)&&v>=0))return true;
  const resources=h.resources;
  if(!resources||![resources.cash,resources.floor,resources.room].every(Number.isSafeInteger)||
    resources.floor<0||!(resources.target>0&&resources.target<=1))return true;
  const links=h.merchantLinks;
  if(!!links!==(!!b.terms.merchant&&h.month>d.paid+1)||links&&(links.unit!==Number(c.depositSegments.find(p=>p.id==="commercial")?.averageBalance)*100*h.prices||!Number.isSafeInteger(links.balance)||links.balance<0||
    links.accounts!==links.balance/links.unit||links.accounts>links.leads+1e-9||links.accounts>h.attached+1e-9||
    prev&&links.leads!==(prev.authority&&prev.merchant?.active?Math.max(0,prev.won-prev.cross)*c.config.merchant.crossSell:0)))return true;
  const sub=s.entityBooks?.children.find(l=>l.scope===d.id),ledger=(sub??s.bank).ledger;
  const asset=leafOf(c.chart,c.config.authority.books.investment);
  if(sub&&periodRecord(ledger,h.month).closing[asset]!==x.restricted)return true;
  if(h.month<journalFrom(ledger))return false;
  const entries=entriesBetween(ledger,h.month,h.month);
  const processing=c.config.opex.lines.find(l=>l.id===c.config.operations.lines.platforms)?.account;
  if(!processing)return true;
  const expense=leafOf(c.chart,processing),payable=leafOf(c.chart,c.roles.accruedExpenses);
  const cash=leafOf(c.chart,c.roles.cash),income=leafOf(c.chart,c.config.authority.books.pickup);
  const postings=new Map<string,number>();
  for(const e of entries)if(e.source.startsWith('merchant.')&&e.lines[0]?.dims?.line==='business.'+d.id){
    const amount=e.lines[0]?.amount??0;
    if(postings.has(e.source)||e.lines.length!==2||e.lines[1]?.amount!==-amount)return true;
    const accounts=e.source==='merchant.recovery'?[cash,expense]:
      ['merchant.residual','merchant.bounty'].includes(e.source)?[cash,income]:
      ['merchant.fraud','merchant.shortfall','merchant.monitor'].includes(e.source)?[expense,payable]:
      ['merchant.reserve','merchant.settlement'].includes(e.source)?[asset,payable]:[payable,asset];
    if(e.lines.some((l,i)=>l.account!==accounts[i]||l.dims?.line!=='business.'+d.id))return true;
    postings.set(e.source,amount);
  }
  const legs={fraud:x.fraud,shortfall:x.loss,monitor:x.monitoring,settlement:x.received,reserve:x.withheld,settled:x.paid,release:x.released,claim:x.applied,
    residual:x.residual,bounty:x.bounty,recovery:x.recovered};
  return Object.entries(legs).some(([name,value])=>(postings.get('merchant.'+name)??0)!==value)||
    postings.size!==Object.values(legs).filter(Boolean).length;
}
