import {describe,expect,it} from 'vitest';
import {CRA_RATINGS,type BusinessTerms} from '@denovo/config';
import type {GameState} from '../src/index';
import {terms as insurer} from '../bin/insurer';
import {busyBench,buy,child,closes,desk,last,liftout,line,mandate,need,partner,route,sells} from '../bin/title-company';
import {setup} from '../bin/servicing';

const b=busyBench(),{engine,play,sign}=b;
const group=engine.save(b.opening()),alone=engine.save(b.opening(false)),worked=engine.save(b.start(undefined,undefined,6)),plain=engine.save(b.start(closes,undefined,6));
const ready=()=>engine.load(group),fresh=()=>engine.load(worked);
const month=(s:GameState)=>s.meta.monthIndex,failing=(s:GameState,yes=true)=>{s.cra.ratings[0]=CRA_RATINGS.indexOf(yes?'needsToImprove':'outstanding')+1;};
const sum=(xs:readonly number[])=>xs.reduce((a,x)=>a+x,0);
function sound(s:GameState){
 expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
 expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:3})).toEqual(engine.forecast(s,{months:3}));
}

describe('who may own which (A1; the owner, 24 December 2026)',()=>{
 it('lets any holding company close files, only a financial one sell policies, and a bank neither',()=>{
  const bank=engine.newGame({...setup,charter:'national'});play(bank);
  const limited=engine.load(alone),full=ready();
  expect(limited.organization.parent).not.toBeNull();
  for(const r of [route,partner,liftout,buy]){
   const t=(x:BusinessTerms)=>({...x,route:r}) as BusinessTerms;
   expect([bank,limited,full].map(s=>[b.allowed(s,b.launch(s,t(closes))),b.allowed(s,b.launch(s,t(sells)))])).toEqual([[false,false],[true,false],[true,true]]);
  }
 });
 it('asks again when the money settles: an election lost in between stops the one and not the other',()=>{
  const run=(t:BusinessTerms)=>{const s=b.licensed(t);sign(s,b.fund(s,'capitalize',60000000));failing(s);b.play(s);return s;};
  expect(run(sells).entityBooks?.children??[]).toEqual([]);
  expect(run(closes).entityBooks?.children).toHaveLength(1);
 });
 it('takes nothing from an insurer’s or an agency’s power and gives none',()=>{
  const s=ready();
  for(const id of ['agency','limitedAgency','insurer','investmentBank','mortgageOffice','settlement'])expect(b.allowed(s,b.launch(s,{line:id,titleCompany:mandate,route} as unknown as BusinessTerms))).toBe(false);
  expect(b.allowed(s,b.launch(s,{...insurer,line:'title'} as BusinessTerms))).toBe(false);
  sign(s,b.launch(s));play(s);b.clear(s);
  expect(b.allowed(s,{insurer:{id:1,month:month(s),policy:{mode:'manual',review:true,margin:2}}})).toBe(false);
  // Licensed for title, the group still files for an insurer from the beginning.
  sign(s,b.launch(s,insurer));play(s);expect(need(s.businesses.cases.at(-1)).reviews.every(r=>r.granted===null)).toBe(true);
 });
});

describe('the wait (A3, D3)',()=>{
 it('files the notice and the home license, waits six turns more, three with a partner, and leaves a purchase a proposal',()=>{
  const wait=(r:object)=>{const s=ready();sign(s,b.launch(s,{...sells,route:r} as BusinessTerms));play(s);const x=line(s),at=need(x.filed);return [x.reviews.map(v=>[v.kind,v.due-at,v.cost]),need(x.earliest)-at];};
  const filings=[['plan',2,25000],['notice',2,0],['license',3,2500]];
  expect(wait(route)).toEqual([filings,9]);expect(wait(liftout)).toEqual([filings,9]);expect(wait(partner)).toEqual([filings,6]);
  const s=ready();sign(s,b.launch(s,{...sells,route:buy}));play(s,12);
  if(line(s).status==='expired'){sign(s,b.act(s,'renew'));play(s);}
  expect(line(s).status).toBe('marketplace');expect(b.allowed(s,b.fund(s,'capitalize',60000000))).toBe(false);
 });
 it('last blocked and first working turn; a consent that runs out, a cancellation, a refusal by the title insurer',()=>{
  const s=ready();sign(s,b.launch(s));play(s,9);
  expect(line(s).status).toBe('building');if(!b.allowed(s,b.act(s,'cancel')))throw Error('No way out');
  sign(s,b.act(s,'renew'));play(s);expect(line(s)).toMatchObject({status:'effective',effective:month(s)-1});
  const off=ready();sign(off,b.launch(off));play(off,3);sign(off,b.act(off,'cancel'));play(off);
  expect(line(off).status).toBe('cancelled');expect(b.allowed(off,b.launch(off))).toBe(true);
  // The board's word lasts eight months, and nobody asked for it again on the day.
  const stale=ready();sign(stale,b.launch(stale));play(stale,10);
  expect(line(stale)).toMatchObject({status:'expired',effective:null});expect(stale.businesses.events.at(-1)?.message).toContain('fresh consent required');sound(stale);
  sign(stale,b.act(stale,'renew'));play(stale);expect(line(stale).status).toBe('effective');
  const no=ready();sign(no,b.launch(no,{...sells,titleCompany:{...mandate,accepted:false}}));play(no,10);
  expect(line(no).status).toBe('refused');expect(no.businesses.events.at(-1)?.message).toContain('Title insurer declined');sound(no);
 });
 it('has one at work for a group: the other kind waits until the first has closed, whichever came first',()=>{
  for(const [bytes,other] of [[worked,closes],[plain,sells]] as const){
   const s=engine.load(bytes);
   if(other===sells){sign(s,{filings:{fhc:true}});play(s,2);expect(s.organization.fhcSince).not.toBeNull();}
   expect(b.allowed(s,b.launch(s,other))).toBe(false);
   sign(s,b.act(s,'runoff',1));play(s);
   while(desk(s).completed===undefined){expect(b.allowed(s,b.launch(s,other))).toBe(false);play(s);}
   play(s);sign(s,b.launch(s,other));play(s);sound(s);b.clear(s);expect(line(s).terms.line).toBe(other.line);
  }
 });
});

describe('losing the standing or the license (A4)',()=>{
 it('stops new files of a company that sells policies, finishes the open ones, and restarts only when asked after a cure',()=>{
  const s=fresh(),open=last(s).stock;failing(s);play(s);
  expect(line(s).status).toBe('suspended');sound(s);expect(open).toBeGreaterThan(0);
  // The files that were open closed with their loans in that month, and none opened.
  expect(last(s).opened).toEqual([0,0]);expect(sum(last(s).closed)+sum(last(s).cancelled)+last(s).stock).toBe(open);expect(sum(last(s).closed)).toBeGreaterThan(0);
  play(s);sound(s);expect(last(s).opened).toEqual([0,0]);
  expect(b.allowed(s,b.act(s,'restart'))).toBe(false);
  failing(s,false);play(s);expect(line(s).status).toBe('suspended');
  sign(s,b.act(s,'restart'));play(s);sound(s);expect(sum(last(s).opened)).toBeGreaterThan(0);
  // A company that only closes files does not ask for that standing.
  const x=engine.load(plain);failing(x);play(x,2);expect(line(x).status).toBe('effective');expect(sum(last(x).opened)).toBeGreaterThan(0);
 });
 it('lapses with its home license, whose replacement is filed, granted and restarted apart (9.15.14)',()=>{
  const s=b.start({...sells,titleCompany:{...mandate,expires:36}},undefined,1);
  while(month(s)<36){expect(line(s).status).toBe('effective');play(s);}
  play(s);expect(line(s).status).toBe('suspended');sound(s);
  expect(b.allowed(s,b.act(s,'restart'))).toBe(false);
  const file=(licenses:string[],state='CA')=>({business:{id:1,month:month(s),action:'relicense' as const,evidence:{state,licenses,expires:month(s)+24}}}) as Parameters<typeof b.allowed>[1];
  expect(b.allowed(s,file(['casualty']))).toBe(false);expect(b.allowed(s,file(['title'],'NV'))).toBe(false);
  sign(s,file(['title']));play(s);sound(s);expect(need(line(s).relicensing)[0]).toMatchObject({cost:2500,granted:null});
  play(s,3);expect(need(line(s).relicensing)[0]?.granted).toBe(true);expect(line(s).status).toBe('suspended');
  sign(s,b.act(s,'restart'));play(s);sound(s);expect(line(s).status).toBe('effective');expect(sum(last(s).opened)).toBeGreaterThan(0);
 });
});

describe('its money (A5)',()=>{
 it('comes until the month before its home license ends, and not in the month it ends',()=>{
  const s=b.start({...sells,titleCompany:{...mandate,expires:36}},undefined,1);while(month(s)<35)play(s);
  sign(s,b.fund(s,'capitalize',1_000_000));play(s);expect(s.businesses.events.at(-1)?.message).toContain('settled');
  // Still open for files as the month begins; its license is not good for this one.
  expect(month(s)).toBe(36);expect(line(s).status).toBe('effective');expect(b.allowed(s,b.fund(s,'capitalize',1_000_000))).toBe(false);
 });
 it('comes from the holding company’s settled cash and never from the bank’s',()=>{
  const s=b.licensed(),same=engine.load(engine.save(s));
  sign(s,b.fund(s,'capitalize',60000000));play(s);sign(s,b.fund(s,'commit',7500000));play(s,8);play(same,9);
  expect(b.balance(s.bank.ledger,'1120')).toBe(b.balance(same.bank.ledger,'1120'));
  const deposits=(x:GameState)=>x.bank.ledger.balances.slice(0);expect(deposits(s)).toEqual(deposits(same));
  const x=b.licensed(),free=need(x.organization.parent?.review).capacity;
  expect(b.allowed(x,b.fund(x,'commit',7500000))).toBe(false);expect(b.allowed(x,b.fund(x,'capitalize',free+1))&&(sign(x,b.fund(x,'capitalize',free+1)),play(x),!!x.entityBooks?.children.length)).toBe(false);
 });
 it('borrows from the bank for a month on its own cash, less what it holds for the title insurer and owes on mistakes',()=>{
  const s=fresh();sign(s,b.fund(s,'advance',5000000));play(s);
  const row=need(child(s).history.at(-1)),h=last(s);
  expect(s.businesses.events.at(-1)?.message).toContain('settled');expect(h.held).toBeGreaterThan(0);expect(row.fee).toBe(Math.round(5000000*s.rates.prime/12));
  expect(row.collateral).toBe(b.balance(child(s).ledger,'1120')-5000000-h.held-sum(h.book.claims.map(x=>x.amount))-(month(s)%3===1?0:need(child(s).history.at(-2)).tax.payable));
  sound(s);play(s);expect(b.balance(child(s).ledger,'2320')).toBe(-(last(s).held+last(s).unpaid+sum(last(s).book.claims.map(x=>x.amount))));sound(s);
  // More than its cash secures is refused as it is signed. 2026-12-25, Stage 34 (U4): what is signed is what settles. Until then it was accepted, and refused at 11a.
  expect(b.allowed(s,b.fund(s,'advance',60000000))).toBe(false);sound(s);
 });
});
