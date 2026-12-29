/** Random misses, cures, holds, failures and exits at one desk that keeps books of its own, with a reckoning of every borrower's interest beside the
 * engine: what each loan owed each month is paid whole or never. Saved and loaded every month. TREE KIND SEED [MONTHS] */
import { random } from './probe.mts';
const [T, kind, seed = '1', length = '24'] = process.argv.slice(2), R = T + '/packages/sim/';
const off = (c: any) => ({ ...c, shocks: { ...c.shocks, suppliers: { ...c.shocks.suppliers, drawn: false } } });
const S: any = await import(R + 'src/index.ts'), round = (n: number) => Math.sign(n) * Math.round(Math.abs(n));
let z = Number(seed) * 104729 + 7; const u = () => (z = (z * 48271) % 2147483647) / 2147483647, pick = (x: any[]) => x[Math.floor(u() * x.length)];
const need = (x: any) => { if (x === undefined || x === null) throw Error('nothing there'); return x; };
let b: any, orders: Record<string, (s: any) => any>, after: (s: any) => void, start: any, paidLate = 0;
const due = new Map<any, number>(), owes = (id: any) => due.get(id) ?? 0;
const service = (b: any, name: string, o: any) => (s: any) => ({ service: { month: s.meta.monthIndex, lines: [{ id: 1, policy: b.desk(s).policy, [name]: o(s) }] } });
// The desk itself winds down in some games, late.
const rare = { runoff: (s: any) => (s.meta.monthIndex > 30 && u() < 0.15 ? { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } } : { business: { id: 99, month: 0, action: 'runoff' } }) };
const settle = (id: any, coupon: number, month: number, line: string) => {
  const all = owes(id) + month;
  if (coupon && coupon !== all) throw Error(`${line} ${id} paid ${coupon} and owed ${all}`);
  if (coupon > month) paidLate++;
  if (coupon) due.delete(id); else if (all) due.set(id, all);
};
if (kind === 'abl' || kind === 'ndfi' || kind === 'specialty') {
  const name = kind === 'abl' ? 'abl' : 'ndfi';
  b = { ...(await import(R + `bin/${name}.ts`)) };
  if (name === 'abl') {
    const { bankConfig } = await import(T + '/packages/config/src/index.ts'), { fixtureAssets } = await import(R + 'test/macro-fixture.ts'), { industryFixture } = await import(R + 'test/industry-fixture.ts'), { markets, setup } = await import(R + 'bin/treasury.ts');
    const m = structuredClone(markets), ci = m.loanTam.meta.loans.find((x: any) => x.id === 'ci'); ci.flow.turnover = 1; ci.products = ['ci_term', 'ci_line', 'abl', 'sba_7a', 'credit_card_business'];
    b.engine = S.createEngine(off(bankConfig), { assets: { ...fixtureAssets(), industry: industryFixture(), markets: m }, checkInvariants: true });
    b.play = (s: any, months = 1) => b.engine.advance(s, { target: { months }, stopOn: [] });
    const sign = (s: any, p: any) => { if (!b.engine.submitDecisions(s, p).ok) throw Error('opening'); };
    start = b.engine.newGame(setup); sign(start, { modes: { securities: 'manual' } }); b.play(start); sign(start, { business: { month: 1, id: 1, action: 'launch', terms: b.terms } }); b.play(start, 9);
    if (start.businesses.cases[0].status === 'expired') sign(start, { business: { month: 10, id: 1, action: 'renew' } });
    b.play(start); sign(start, { entityOrders: [{ month: 11, id: 1, action: 'commit', amount: 1000000 }] }); b.play(start, 17);
  } else { start = b.opening({ ...b.terms, ndfi: { ...b.contract, segment: kind === 'specialty' ? 'specialty' : 'fund' } }); b.play(start, 5); }
  const files = (s: any) => b.row(s)[name].book.lines, one = (s: any) => need(pick(files(s)));
  // Each file its own notice, now and then: misses, cures of those behind, holds with either, a few failures and renewals.
  orders = { ...rare, files: service(b, name, (s: any) => ({ notices: files(s).flatMap((x: any): any[] => {
    const r = u(), hold = u() < 0.2 ? { hold: true } : {};
    if (x.failedAt !== undefined) return [];
    if (x.late) return r < 0.35 && x.cureAt === undefined ? [{ id: x.id, status: 'cure', verified: true, ...hold }] : r < 0.4 ? [{ id: x.id, status: 'failed' }] : r < 0.55 ? [{ id: x.id, status: 'normal', hold: true }] : [];
    return r < 0.25 && x.funded ? [{ id: x.id, status: 'missed', ...hold }] : r < 0.27 ? [{ id: x.id, status: 'failed' }] : x.expires === s.meta.monthIndex && s.entityBooks.services.desks[0].exit === undefined ? [{ id: x.id, status: 'renew' }] : [];
  }) })) };
  let before: any[] = files(start);
  for (const f of before) if (f.arrears + (f.missed ?? 0)) due.set(f.id, f.arrears + (f.missed ?? 0));
  after = (s) => {
    const x = b.row(s)?.[name]; if (!x) return;
    const now = new Map(x.book.lines.map((f: any) => [f.id, f])), old = new Map(before.map((f: any) => [f.id, f]));
    for (const t of x.tape) {
      const f: any = now.get(t.id) ?? old.get(t.id); if (!f) continue;
      const failed = (now.get(t.id) as any)?.failedAt !== undefined || (!now.has(t.id) && !t.receipt && !t.coupon);
      if (failed) { due.delete(t.id); if (t.coupon) throw Error('a failed file paid interest'); continue; }
      const out = ((now.get(t.id) as any)?.funded ?? 0) + t.receipt;
      settle(t.id, t.coupon, round((out * Math.max(0, x.input.sofr + f.spread)) / 12), kind);
      const g: any = now.get(t.id); if (g && g.arrears + (g.missed ?? 0) !== owes(t.id)) throw Error(`${kind} ${t.id} shows ${g.arrears} and ${g.missed}, and owes ${owes(t.id)}`);
      if (g?.missed && g.arrears) throw Error('missed interest is still income');
    }
    before = x.book.lines;
  };
} else if (kind === 'warehouse') {
  b = await import(R + 'bin/warehouse.ts'); start = b.opening(); b.play(start, 8);
  orders = { ...rare, files: service(b, 'warehouse', (s: any) => ({ notices: b.row(s).warehouse.book.lines.flatMap((x: any): any[] => {
    const r = u(), held = x.parcels.filter((p: any) => !p.pending);
    if (x.failedAt !== undefined) return [];
    if (held.some((p: any) => p.late)) return r < 0.5 ? [{ id: x.id, status: 'cure' }] : r < 0.55 ? [{ id: x.id, status: 'hold' }] : [];
    return r < 0.25 && held.length ? [{ id: x.id, status: 'missed' }] : r < 0.4 ? [{ id: x.id, status: 'delay' }] : r < 0.42 ? [{ id: x.id, status: 'failed' }] : r < 0.47 ? [{ id: x.id, status: 'ineligible' }] : [];
  }) })) };
  after = (s) => {
    const x = b.row(s)?.warehouse; if (!x) return;
    for (const r of x.tape) {
      if (r.action === 'charge') { due.delete(r.id); if (r.interest) throw Error('a failed line paid interest'); continue; }
      if (['delinquent', 'carry', 'draw', 'turn', 'repay'].includes(r.action)) {
        const month = round((r.amount * r.rate * r.days) / 360);
        if (r.action !== 'delinquent' && r.interest !== owes(r.id) + month) throw Error(`warehouse ${r.id} paid ${r.interest} and owed ${owes(r.id) + month}`);
        settle(r.id, r.interest, month, 'warehouse');
      }
    }
    for (const f of x.book.lines) for (const r of f.parcels) if ((r.missed ?? 0) !== owes(r.id)) throw Error(`warehouse ${r.id} shows ${r.missed}, and owes ${owes(r.id)}`);
  };
} else if (kind === 'banks') {
  b = await import(R + 'bin/correspondent.ts'); start = b.opening(); b.play(start, 4);
  orders = { ...rare, files: service(b, 'interbank', (s: any) => ({ recall: u() < 0.05, notices: b.row(s).interbank.banks.flatMap((x: any): any[] => {
    const r = u(), to = (status: string) => [{ id: x.id, status }];
    if (x.failed) return [];
    if (x.late || x.nonaccrual) return r < 0.3 ? to('current') : r < 0.35 ? to('failed') : r < 0.4 ? to('blocked') : [];
    return x.drawn && r < 0.15 ? to('missed') : x.drawn && r < 0.25 ? to('nonaccrual') : r < 0.3 ? to('blocked') : x.hold && r < 0.7 ? to('released') : r < 0.31 ? to('failed') : r < 0.35 ? to('watch') : [];
  }) })) };
  for (const x of b.row(start).interbank.banks) if (x.loanDue) due.set(x.id, x.loanDue);
  after = (s) => {
    const x = b.row(s)?.interbank; if (!x) return;
    for (const t of x.tape) {
      const g = x.banks.find((v: any) => v.id === t.id);
      if (g?.failed || t.defaulted) { due.delete(t.id); if (t.collected || g?.missed) throw Error('a failed bank paid interest'); continue; }
      settle(t.id, t.collected, round(((g?.drawn ?? 0) * x.lending) / 12), 'bank');
      if ((g?.loanDue ?? 0) + (g?.missed ?? 0) !== owes(t.id)) throw Error(`bank ${t.id} shows ${g?.loanDue} and ${g?.missed}, and owes ${owes(t.id)}`);
      if (g?.nonaccrual && g.loanDue) throw Error('missed interest is still income');
    }
  };
} else throw Error('Which desk?');
const ok = random(b, start, orders, { seed: Number(seed), months: Number(length), chance: 0.75, after });
console.log(`PLAY ${kind} seed ${seed}: ${paidLate} borrowers caught up and paid what they missed`);
process.exit(ok ? 0 : 1);
