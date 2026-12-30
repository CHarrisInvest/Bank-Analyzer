// node --import tsx play.mts TREE SEED MONTHS GAMES
import { pathToFileURL } from 'node:url';
const [tree, seed0, months, games] = [process.argv[2]!, Number(process.argv[3]), Number(process.argv[4]), Number(process.argv[5])];
const S = (p: string) => import(pathToFileURL(`${tree}/${p}`).href);
const { bankConfig } = await S('packages/config/src/index.ts');
const sim = await S('packages/sim/src/index.ts');
const { fixtureAssets } = await S('packages/sim/test/macro-fixture.ts');
const { createEngine, money, marketRatesFromMacro, beginSecuritiesMonth, securityYield, collateralPosition, totalDeposits, checkBank, poolSmm } = sim;
const $ = money.fromDollars;
const on = createEngine(bankConfig, { checkInvariants: true, assets: fixtureAssets() }), off = createEngine(bankConfig, { checkInvariants: false, assets: fixtureAssets() });
const c = on.catalog;
let x = (seed0 * 2654435761) >>> 0; const R = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
const pick = <T,>(a: readonly T[]) => a[Math.floor(R() * a.length)]!;
const hz = (n: number) => n < 0 ? -Math.floor(-n + 0.5) : Math.floor(n + 0.5);
const n = c.securities.length, acc = c.config.securities.ledger;
const leaf = (code: string) => c.chart.leafByCode.get(code) as number;
const cashL = leaf(c.roles.cash), ffL = leaf(c.roles.fedFundsSold);
let bad = 0; const BAD = (...a: unknown[]) => { bad++; if (bad < 40) console.log('BAD', ...a); };
type Lot = { cl: number; htm: boolean; due: number; par: number; rate: number; made: number; frozen: number };
const lotsOf = (book: any, now: number): Lot[] => { const out: Lot[] = []; for (let l = 0; l < book.ladder.months.length; l++) for (let k = 0; k < book.ladder.months[l]; k++) { const i = book.ladder.offsets[l] + k; if (book.ladder.balance[i]) out.push({ cl: l >> 1, htm: l % 2 === 1, due: now + k + 1, par: book.ladder.balance[i], rate: book.ladder.rate[i], made: book.made[i], frozen: book.frozen[i] }); } return out; };
// Own price: payments discounted one by one.
function price(rates: any, l: Lot, now: number) {
  const k = l.due - now - 1, cp = l.rate / 12;
  if (!c.securityPool[l.cl]) { if (k <= 0) return 1; const y = securityYield(c, rates, l.cl, k) / 12; let v = 1, p = 0; for (let t = 1; t <= k; t++) { v /= 1 + y; p += v * cp; } return p + v; }
  const pay = k + 1, my = securityYield(c, rates, l.cl, pay), y = my / 12, term = c.securities[l.cl].maxMaturityMonths;
  const left = (m: number) => cp === 0 ? m / term : (1 - Math.pow(1 + cp, -m)) / (1 - Math.pow(1 + cp, -term));
  const sched = l.made * left(pay), smm = poolSmm(c, l.cl, l.rate, my, pay, sched > 0 ? l.par / sched : 1, 1, true);
  let owed = 1, v = 1, p = 0;
  for (let t = 0; t < pay; t++) { // first payment comes at once and pays principal only
    const m = pay - t, s = cp === 0 ? 1 / m : cp / (Math.pow(1 + cp, m) - 1);
    const prin = owed * s, pre = (owed - prin) * smm, int = t === 0 ? 0 : owed * cp; if (t > 0) v /= 1 + y;
    p += v * (prin + pre + int); owed -= prin + pre;
  }
  return p;
}
const stat = { months: 0, orders: 0, cut: 0, called: 0, gave: 0, adv: 0, pledged: 0, transfers: 0, bought: 0, sold: 0, checkedLots: 0 };
for (let g = 0; g < games; g++) {
  const seed = `R${seed0}-${g}`;
  const state = on.newGame({ seed, bankName: 'Play', homeState: 'CA', countyDeposits: 2e9, commonStock: $(3e6), surplus: $(27e6 + Math.floor(R() * 40e6)), preOpeningCosts: $(1.5e6), style: 'handsOn', volatility: pick(['historical', 'turbulent', 'calm']) as any });
  let twin = off.load(on.save(state));
  const flavour = pick(['reserves', 'fedFundsSold', 'bills']);
  const MODE = pick(['manual','policy']); let r = on.submitDecisions(state, { modes: { funding: 'manual', securities: MODE, rateRisk: 'manual' }, spareCash: flavour, homeLoanBank: true, securitiesPolicy: { targetCashShareOfAssets: pick([0.02, 0.05, 0.2]) } } as any);
  if (!r.ok) throw Error(JSON.stringify(r));
  off.submitDecisions(twin, { modes: { funding: 'manual', securities: MODE, rateRisk: 'manual' }, spareCash: flavour, homeLoanBank: true, securitiesPolicy: { targetCashShareOfAssets: state.settings.securitiesPolicy.targetCashShareOfAssets } } as any);
  for (let m = 0; m < months && state.status === 'active'; m++) {
    const now = state.meta.monthIndex, held = lotsOf(state.bank.securities, now - 1);
    const orders: any[] = [];
    for (let i = Math.floor(R() * 6); i > 0; i--) {
      const cl = R() < 0.6 && held.length ? pick(held).cl : Math.floor(R() * n), sc = c.securities[cl], pool = !!c.securityPool[cl];
      const open = state.bank.securities.heldToMaturityFrom <= now, des = open && R() < 0.5 ? 'htm' : 'afs';
      const dues = held.filter((l) => l.cl === cl).map((l) => l.due).sort((a, b) => a - b);
      const range = R() < 0.4 && dues.length ? (() => { const a = pick(dues), b = pick(dues); return { dueFrom: Math.min(a, b), dueTo: Math.max(a, b) }; })() : {};
      const share = pick([1, 1, 0.25, 0.5, 0.75, R(), 0.0001, 0.3333333]);
      const amount = pick([1, 7, 100_001, Math.floor(R() * $(5e6)) + 1, Math.floor(R() * $(60e6)) + 1]);
      const mat = pool ? sc.maxMaturityMonths : sc.minMaturityMonths + Math.floor(R() * Math.min(80, sc.maxMaturityMonths - sc.minMaturityMonths + 1));
      const u = R();
      if (u < 0.3) orders.push({ kind: 'buy', classIndex: cl, designation: des, maturityMonths: mat, amount });
      else if (u < 0.42 && !pool) orders.push({ kind: 'ladder', classIndex: cl, designation: des, stepMonths: 1 + Math.floor(R() * 30), longestMonths: mat, amount });
      else if (u < 0.78) orders.push({ kind: 'sell', classIndex: cl, share, ...(R() < 0.45 ? { designation: 'htm' } : {}), ...range });
      else if (u < 0.95 && open) orders.push({ kind: 'transfer', to: 'htm', classIndex: cl, share, ...range });
      else if (R() < 0.3) orders.push({ kind: 'transfer', to: 'afs' });
    }
    const adv = R() < 0.2 && state.bank.borrowings.member ? [{ amount: $(1e6 + Math.floor(R() * 6e6)), termMonths: 24 }] : [];
    const patch: any = { orders, ...(adv.length ? { advanceOrders: adv } : {}), ...(R() < 0.2 ? { minimumCashShareOfDeposits: pick([0, 0.02, 0.05, 0.3]) } : {}) };
    const a = on.submitDecisions(state, patch), b = off.submitDecisions(twin, patch);
    if (a.ok !== b.ok) BAD(seed, now, 'submission differs');
    if (!a.ok) { BAD(seed, now, 'refused', JSON.stringify(a.issues), JSON.stringify(orders)); on.submitDecisions(state, { orders: [] }); off.submitDecisions(twin, { orders: [] }); }
    // saved with the orders waiting
    const l = on.load(off.save(twin)); if (on.hash(l) !== on.hash(state)) BAD(seed, now, 'saved with orders differs');
    const q = on.securityQueue(state, state.settings.orders);
    const mine = structuredClone(state.bank), hBefore = on.hash(state);
    const wasFf = mine.borrowings.fedFundsSold;
    let turn; try { turn = on.advanceMonth(state); } catch (e) { BAD(seed, now, 'on threw', (e as Error).message, JSON.stringify(orders)); break; }
    if (off.hash(twin) !== hBefore) BAD('?');
    off.advanceMonth(twin);
    if (on.hash(state) !== off.hash(twin)) BAD(seed, now, 'copies differ after the month');
    stat.months++; stat.orders += orders.length;
    // own reckoning
    const bank = state.bank, bal = Float64Array.from(mine.ledger.balances), J = bank.ledger.journal.filter((e: any) => e.period === now);
    const TR = ['securities.sold', 'securities.purchased', 'securities.transferred', 'securities.heldToMaturityTainted', 'securities.marked', 'securities.transferReleased'];
    const isT = (e: any) => TR.includes(e.source) || (e.phase === 'securities' && e.source === 'fedFundsSold.returned');
    const opex = J.findIndex((e: any) => e.phase === 'opex'), early = J.slice(0, opex < 0 ? J.length : opex);
    const firstTrade = early.findIndex(isT);
    let endAt = firstTrade < 0 ? early.length : firstTrade; while (endAt < early.length && isT(early[endAt]) && early[endAt].source !== 'securities.marked') endAt++;
    const apply = (e: any) => { for (const li of e.lines) bal[li.account] += li.amount; };
    const stop = firstTrade < 0 ? early.length : firstTrade;
    J.slice(0, stop).forEach(apply);
    beginSecuritiesMonth(c, mine.securities, mine.ledger, now, { rates: state.rates, economy: state.macro?.values ?? null, monthOfYear: ((now + 6) % 12) + 1 });
    let lots = lotsOf(mine.securities, now), given = false; const openHtm = () => !given && now >= mine.securities.heldToMaturityFrom;
    let cash = bal[cashL]!, ff = bal[ffL]!; const min = hz(totalDeposits(c, bal) * (state.decisions?.minimumCashShareOfDeposits ?? 0));
    if (ff !== wasFf) BAD(seed, now, 'fed funds moved before the orders');
    const expected: string[] = [], real: string[] = [];
    let slack = 0, pledgedSale = false;
    const owedAny = bank.borrowings.advances?.length || 0;
    const jr = J.slice(stop, endAt);
    let ji = 0; const realEntries = jr.map((e: any) => ({ s: e.source, cash: e.lines.filter((li: any) => li.account === cashL).reduce((t: number, li: any) => t + li.amount, 0), lines: e.lines }));
    const next = (src: string) => { const i = realEntries.findIndex((e: any, j: number) => j >= ji && e.s === src); if (i < 0) return null; ji = i + 1; return realEntries[i]; };
    const place = (cl: number, htm: boolean, due: number, par: number, rate: number, made: number, frozen: number) => { const at = lots.find((q) => q.cl === cl && q.htm === htm && q.due === due); if (at) { at.rate += (rate - at.rate) * (par / (at.par + par)); at.par += par; at.made += made; at.frozen += frozen; } else lots.push({ cl, htm, due, par, rate: Math.fround(rate), made, frozen }); };
    if (firstTrade >= 0) for (const o of state.decisions.orders) {
      if (o.kind === 'buy' || o.kind === 'ladder') {
        const free = Math.max(0, cash + ff - min), amt = Math.min(o.amount, free), des = o.designation === 'htm' && openHtm();
        if (amt < o.amount) stat.cut++;
        const need = amt > 0 ? Math.max(0, Math.min(ff, amt - (cash - min))) : 0;
        if (need > 0) { const e = next('fedFundsSold.returned'); if (!e || e.cash !== need) BAD(seed, now, 'called back', need, e?.cash); stat.called++; ff -= need; cash += need; }
        if (amt > 0) {
          stat.bought++;
          let got = 0; const parts: [number, number][] = [];
          while (got < amt) { const e = next('securities.purchased'); if (!e) break; got -= e.cash; const d = e.lines.find((li: any) => li.account !== cashL); if (d.account !== leaf(des ? acc.heldToMaturity : acc.availableForSale)) BAD(seed, now, 'wrong account for a purchase'); parts.push([d.dims.maturityMonths, -e.cash]); if (cash - got < Math.min(cash, min)) BAD(seed, now, 'cash under the minimum for a purchase', cash - got, min); }
          if (got !== amt) BAD(seed, now, 'bought', got, 'own', amt, JSON.stringify(o), 'cash', cash, 'min', min, 'ff', ff);
          for (const [mm, par] of parts) place(o.classIndex, des, now + mm, par, securityYield(c, state.rates, o.classIndex, mm), c.securityPool[o.classIndex] ? par : 0, 0);
          cash -= got;
        }
      } else if (o.kind === 'sell') {
        const htm = o.designation === 'htm', want = lots.filter((q) => q.cl === o.classIndex && q.htm === htm && q.par > 0 && q.due >= (o.dueFrom ?? -1) && q.due <= (o.dueTo ?? 1e9));
        const val = want.reduce((t, q) => t + hz(q.par * price(state.rates, q, now)), 0);
        // own pledge: value of all securities less what lenders and depositors hold
        const copy: any = { ...bank, ledger: { ...bank.ledger, balances: bal } };
        const full = want.map((q) => hz(q.par * o.share)).reduce((t, v) => t + v, 0);
        let raised = 0;
        const peek = realEntries.slice(ji).find((e: any) => ['securities.sold', 'securities.purchased', 'securities.transferred', 'fedFundsSold.returned', 'securities.heldToMaturityTainted'].includes(e.s));
        const cost = peek?.s === 'securities.sold' ? -peek.lines.find((li: any) => li.account === leaf(htm ? acc.heldToMaturity : acc.availableForSale))?.amount || 0 : 0;
        if (full === 0) continue;
        if (cost !== full && !(owedAny || bank.borrowings.repurchase || state.bank.deposits)) BAD(seed, now, 'sold par', cost, 'own', full);
        if (cost === 0) { if (!owedAny) stat.pledged++; continue; }
        const e = next('securities.sold')!; const sh = cost === full ? o.share : null;
        if (cost !== full) { stat.pledged++; if (cost > full) BAD(seed, now, 'sold more than asked'); pledgedSale = true; }
        // find the share: each lot floor(par*s); recover s from the totals by search
        let s = o.share; if (sh === null) { let lo = 0, hi = o.share; for (let t = 0; t < 80; t++) { const mid = (lo + hi) / 2; if (want.reduce((q, w) => q + Math.floor(w.par * mid), 0) > cost) hi = mid; else lo = mid; } s = lo; }
        let rel = 0, own = 0, sold = 0;
        for (const q of want) { const part = sh === null ? Math.floor(q.par * s) : hz(q.par * s); if (!part) continue; own += hz(part * price(state.rates, q, now)); sold += part; const f = part === q.par ? q.frozen : hz(q.frozen * part / q.par); rel += f; q.frozen -= f; q.made = q.made * (q.par - part) / q.par; q.par -= part; if (htm && q.due - now > c.config.investment.heldToMaturity.nearMaturityMonths) { /* */ } }
        if (sold !== cost) BAD(seed, now, 'own sold', sold, cost);
        raised = e.cash; if (Math.abs(raised - own) > want.length) BAD(seed, now, 'proceeds', raised, 'own', own, JSON.stringify(o));
        const gl = e.lines.find((li: any) => li.account === leaf(htm ? acc.realizedGainsHeldToMaturity : acc.realizedGains)); if ((gl?.amount ?? 0) !== cost - raised) BAD(seed, now, 'gain account');
        if (htm && want.some((q) => q.due - now > c.config.investment.heldToMaturity.nearMaturityMonths)) given = true;
        const rels = rel ? next('securities.transferReleased') : null; if (rel) { const t = rels?.lines.find((li: any) => li.account === leaf(acc.transferred))?.amount; if (t !== -rel) BAD(seed, now, 'released', t, -rel); }
        cash += raised; stat.sold++; lots = lots.filter((q) => q.par > 0);
      } else if (o.to === 'htm') {
        if (!openHtm()) continue;
        let mv = 0, gain = 0;
        for (const q of [...lots]) { if (q.cl !== o.classIndex || q.htm || q.due < (o.dueFrom ?? -1) || q.due > (o.dueTo ?? 1e9)) continue; const part = hz(q.par * o.share); if (!part) continue; const w = hz(part * price(state.rates, q, now)) - part; const md = part === q.par ? q.made : q.made * part / q.par; q.made -= md; q.par -= part; place(q.cl, true, q.due, part, q.rate, md, w); mv += part; gain += w; }
        lots = lots.filter((q) => q.par > 0);
        if (mv) { stat.transfers++; const e = next('securities.transferred'); const t = e?.lines.find((li: any) => li.account === leaf(acc.heldToMaturity))?.amount; if (t !== mv) BAD(seed, now, 'moved', t, mv); }
      } else if (lots.some((q) => q.htm)) given = true;
    }
    if (given) { stat.gave++; for (const q of [...lots]) if (q.htm) { lots.splice(lots.indexOf(q), 1); place(q.cl, false, q.due, q.par, q.rate, q.made, 0); } if (bank.securities.heldToMaturityFrom !== now + 1 + c.config.investment.heldToMaturity.taintMonths) BAD(seed, now, 'closed until', bank.securities.heldToMaturityFrom); }
    else if (bank.securities.heldToMaturityFrom !== mine.securities.heldToMaturityFrom) BAD(seed, now, 'gave up though nothing far was sold');
    jr.forEach(apply); if (bal[cashL] !== cash && firstTrade >= 0) BAD(seed, now, 'cash after orders', bal[cashL], cash);
    // lots at the end, where the funding step neither sold nor bought
    if (!J.slice(endAt).some((e: any) => ['securities.sold', 'securities.purchased'].includes(e.source))) {
      stat.checkedLots++; const key = (q: Lot) => `${q.cl}.${q.htm}.${q.due}`; const A = lots.map((q) => `${key(q)}:${q.par}:${q.frozen}`).sort().join('|'), B = lotsOf(bank.securities, now).map((q) => `${key(q)}:${q.par}:${q.frozen}`).sort().join('|'); if (A !== B) BAD(seed, now, 'lots\n  own ', A, '\n  game', B);
    }
    const e = turn.changes.filter((ch: any) => ch.control.startsWith('securities.cut.')).reduce((t: number, ch: any) => t + ch.to, 0);
    // ledger ties
    const tot = lotsOf(bank.securities, now); const af = tot.filter((q) => !q.htm).reduce((t, q) => t + q.par, 0), ht = tot.filter((q) => q.htm).reduce((t, q) => t + q.par, 0);
    if (bank.ledger.balances[leaf(acc.heldToMaturity)] !== ht || bank.ledger.balances[leaf(acc.availableForSale)] !== af) BAD(seed, now, 'control totals');
    if (bank.ledger.balances[leaf(acc.transferred)] !== tot.reduce((t, q) => t + q.frozen, 0)) BAD(seed, now, 'frozen');
    if (bank.ledger.balances[ffL] !== bank.borrowings.fedFundsSold) BAD(seed, now, 'fed funds sold');
    const ch = checkBank(c, bank); if (ch.length) BAD(seed, now, ch);
    const pos = collateralPosition(c, bank, state.rates);
    if (pos.spare < 0) (stat as any).short = ((stat as any).short ?? 0) + 1;
    if (adv.length && turn.changes.some((q: any) => q.control === 'funding.advanceTaken')) stat.adv++;
    // reload both
    try { const s2 = off.load(on.save(state)); if (on.hash(s2) !== on.hash(state)) BAD(seed, now, 'reload'); twin = s2; if (m % 4 === 0) { const p = on.loadForecast(on.forecastPacket(state)); const f1 = on.forecast(p, { months: 2 }).months, f2 = on.forecast(state, { months: 2 }).months; if (JSON.stringify(f1) !== JSON.stringify(f2)) BAD(seed, now, 'forecast'); } } catch (err) { BAD(seed, now, 'does not load', (err as Error).message, JSON.stringify(orders)); break; }
  }
}
console.log('PLAY', JSON.stringify(stat), 'bad', bad); process.exit(bad ? 1 : 0);
