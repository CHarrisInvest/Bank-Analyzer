/** Parts of a loan the bank made alone, sold to other banks in the live
 * month and serviced off the bank's own file. Invented banks. */
import { bankConfig, type BankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { leafOf } from '../src/accounting/coa';
import { cellOf } from '../src/bank/material';
import { consensusPath, industryFailures, type GameState } from '../src/index';
import { LATE } from '../src/kernels/loan-grid';
import { matchedBalances } from '../src/industry/matched-loans';
import { fileOf, open, parted, titleOf } from './loan-live-fixture';
import { need, OFFICE, propertyConfig } from './syndication-fixture';

describe('a part of a loan the bank made alone', () => {
  it.each([true, false])('is paid for by the banks that bid for it, and leaves the rest with the bank, county markets %s', county => {
    const x = parted({ county }), { s, twin } = x, m = s.meta.monthIndex - 1;
    const loan = need(titleOf(x)), kept = need(fileOf(x)), whole = need(fileOf(x, twin));
    // The borrower's month was the same. What is short on the file is what the buyers have.
    expect(whole.balance - kept.balance).toBe(loan.balance);
    expect(loan.shares.reduce((n, p) => n + p.face, 0)).toBe(loan.balance);
    expect(loan.balance).toBeLessThanOrEqual(Math.round(x.file.balance * 0.4));
    expect(kept.share).toBeCloseTo(kept.balance / whole.balance, 12);
    expect(x.owed('ci_term', twin) - x.owed('ci_term')).toBe(loan.balance);
    const paid = loan.shares.reduce((n, p) => n + p.cost, 0);
    expect(x.posted('loans.poolSold', x.cash)).toBe(paid);
    for (const p of loan.shares) {
      expect(typeof p.owner).toBe('number');
      expect(p.cost).toBe(Math.round(p.face * p.price));
      const bought = x.rights().filter(r => r.loan.month === r.loan.listing.month && r.loan.month === m)
        .flatMap(r => r.loan.shares).filter(y => y.owner === p.owner && y.cost !== 0 && y.basis === y.cost - y.face);
      expect(x.journals.at(-1)?.filter(r => r.bank === p.owner).reduce((n, r) => n + r.spent, 0)).toBe(bought.reduce((n, y) => n + y.cost, 0));
    }
    expect(x.s.bank.loans.material.month.participated - twin.bank.loans.material.month.participated).toBe(loan.balance);
    // No fee for the month of the sale, whose interest was all the bank's.
    expect(x.posted('loans.servicingFees', x.cash, m)).toBe(x.posted('loans.servicingFees', x.cash, m, twin));
    expect(industryFailures(x.model, need(s.industry))).toEqual([]);
  });

  it('takes its share of every payment, arrear, workout and loss of the bank’s own file, and pays the bank its fee', () => {
    const seen = new Set<string>();
    for (const seed of ['TRADES-1', 'PARTS-2', 'PARTS-3']) {
      const x = parted({ seed }), { s, c, engine } = x, rate = c.config.sales.participations.servicingFee;
      let was = need(titleOf(x)), before = structuredClone(need(fileOf(x)));
      for (let m = 0; m < 26; m++) {
        const file = need(fileOf(x));
        // A borrower in trouble, given an A/B note once and then left to its fate.
        if (file.stage === -1) file.health = m % 2 ? 9 : 7;
        x.submit({ loanActions: file.stage >= 0 && file.stage < 4 && !file.modified && seed !== 'PARTS-3' ? [{ loan: file.id, action: 'restructure', program: 'forgiveness' }] : [] });
        x.go();
        const now = titleOf(x), after = fileOf(x), follows = need(was.follows);
        const owed = after ? Math.floor(follows.placed * after.balance / follows.kept) : 0;
        expect(now?.balance ?? 0).toBe(owed);
        const fee = x.posted('loans.servicingFees', x.cash);
        // By hand: a twelfth of the fee on the average of what paid at either end.
        const pays = (b: number, on: boolean) => on ? b : 0;
        const hand = (pays(was.balance, before.stage === -1) + pays(owed, after?.stage === -1)) / 24 * rate;
        const cured = before.stage >= 0 && before.stage < 4 && after?.stage === -1 && !(after.modified && !before.modified);
        if (cured) seen.add('cured');
        else expect(Math.abs(fee - hand)).toBeLessThan(before.balance === file.balance ? was.balance * rate / 24 * 0.2 + 2 : 2);
        if (after && after.stage >= 0) seen.add('behind');
        if (after?.modified && !before.modified) seen.add('noted');
        if (after?.stage === 4) seen.add('liquidating');
        if (now?.claims.length) {
          seen.add('claims');
          expect(now.claims[0]?.parts).toHaveLength(now.shares.length);
        }
        if (now) expect(matchedBalances(now).reduce((a, b) => a + b, 0)).toBe(now.balance);
        if (!now || !after) {
          seen.add('gone');
          break;
        }
        was = now;
        before = structuredClone(after);
      }
      const copy = engine.load(engine.save(s));
      expect(engine.hash(copy)).toBe(engine.hash(s));
      x.go(3);
      x.go(3, copy);
      expect(engine.hash(copy)).toBe(engine.hash(s));
    }
    expect([...seen].sort()).toEqual(['behind', 'gone', 'liquidating', 'noted']);
  });

  it('is caught up with the bank’s own file when the borrower cures, the fee of the missed months with it', () => {
    const x = parted(), { s, c, engine } = x, p = x.file.product, { servicingFee } = c.config.sales.participations;
    for (let m = 0; m < 12; m++) {
      const file = need(fileOf(x));
      file.health = 30;
      if (file.stage === LATE.days60) break;
      x.go();
    }
    const file = structuredClone(need(fileOf(x))), was = need(titleOf(x));
    expect(file.stage).toBe(LATE.days60);
    const rate = Number(s.bank.loans.grid.coupon[cellOf(s.bank.loans.grid, s.bank.loans.material, file)]);
    // On one draw: in the game every business loan sixty days late catches up, and in its twin none does.
    const twin = engine.load(engine.save(s));
    c.credit.roll60[p] = c.credit.cure60[p] = 0;
    x.go(1, twin);
    const without = need(x.journals.at(-1));
    c.credit.cure60[p] = 1;
    x.go();
    const now = need(titleOf(x)), book = need(x.rights().find(r => r.loan.id === x.id)).book;
    expect(fileOf(x)).toMatchObject({ stage: -1, balance: file.balance });
    // Nothing of what is owed was paid down. By hand: two months of interest missed, and half of this one.
    expect(now.balance).toBe(was.balance);
    const months = 2.5 / 12 * was.balance;
    expect(Math.abs(x.posted('loans.servicingFees', x.cash) - months * servicingFee)).toBeLessThan(2);
    const paid = (rows: typeof without) => rows.reduce((n, j) => n + (j.book === book && now.shares.some(y => y.owner === j.bank) ? j.interest : 0), 0);
    // Now that it pays again, each holder also takes a month's part of its premium off its interest.
    const written = now.shares.reduce((n, y, i) => n + y.basis - Number(was.shares[i]?.basis), 0);
    expect(Math.abs(paid(need(x.journals.at(-1))) - paid(without) - written - months * (rate - servicingFee))).toBeLessThan(2);
    expect(industryFailures(x.model, need(s.industry))).toEqual([]);
  });

  it('collects its part of what comes back after a loan is charged off whole', () => {
    const x = parted(), { s, c } = x, p = x.file.product, { fromMonth, toMonth } = c.credit.config.recoveries;
    // As unsecured loans are: no collateral, and what is recovered comes in over the months after.
    c.credit.cure60[p] = 0;
    c.credit.roll60[p] = 1;
    c.credit.collections[p] = 1;
    for (let m = 0; m < 12 && need(fileOf(x)).stage !== LATE.days90; m++) {
      need(fileOf(x)).health = 30;
      x.go();
    }
    const file = structuredClone(need(fileOf(x))), was = need(titleOf(x)), follows = need(was.follows);
    expect(file.stage).toBe(LATE.days90);
    x.go();
    const charged = s.meta.monthIndex - 1, claim = need(titleOf(x)?.claims[0]), back = claim.parts.reduce((n, y) => n + y.face, 0);
    expect(fileOf(x)).toBeUndefined();
    expect(titleOf(x)?.balance).toBe(0);
    expect(claim).toMatchObject({ month: charged, collected: 0 });
    // Its part of the file is what it was sold for, whatever comes back of it.
    expect(was.balance).toBe(Math.floor(follows.placed * file.balance / follows.kept));
    expect(back).toBeGreaterThan(0);
    expect(back).toBeLessThan(was.balance);
    const each = Math.floor(back / (toMonth - fromMonth + 1));
    let collected = 0;
    for (let age = 1; age <= toMonth; age++) {
      x.go();
      const now = titleOf(x), left = now?.claims[0], due = age < fromMonth ? 0 : age < toMonth ? each : back - collected;
      collected += due;
      expect(left?.collected ?? back).toBe(collected);
      expect(industryFailures(x.model, need(s.industry))).toEqual([]);
    }
    expect(collected).toBe(back);
    expect(titleOf(x)).toBeUndefined();
  });

  it('splits an A/B note and a foreclosed property with the bank, to the cent of each', () => {
    const x = parted({ config: propertyConfig, office: 300e6, county: false }, 0.4, OFFICE), { s, c, engine } = x, product = x.file.product;
    const recovery = c.credit.config.recoveries;
    let noted = -1, back = 0, taken = -1;
    const was = need(titleOf(x));
    const holders = was.shares.map(p => Number(p.owner)), { placed, kept } = need(was.follows);
    const theirs = (n: number) => Math.floor(placed * n / kept);
    const oreo = x.model.sheet.columns.indexOf('otherRealEstate');
    const property = (g = s) => holders.reduce((n, b) => n + Number(need(g.industry).sheet[b * x.model.sheet.count + oreo]), 0);
    for (let m = 0; m < 110 && titleOf(x); m++) {
      const file = need(s.bank.loans.material.loans.find(f => f.id === x.file.id) ?? (taken >= 0 ? x.file : undefined)), before = file.balance;
      const split = file.stage === LATE.days60 && noted < 0;
      // Its fortunes are mended for the month of the workout, and it fails again after.
      file.health = split ? -30 : 30;
      x.submit({ loanActions: split ? [{ loan: file.id, action: 'restructure', program: 'abNote' }] : [] });
      const oreoBefore = property();
      x.go();
      const now = titleOf(x), after = fileOf(x), month = s.meta.monthIndex - 1;
      if (split) {
        noted = month;
        const written = Math.round(before * 0.25), mine = Math.round(written * 0.3), off = theirs(before) - theirs(before - written);
        back = Math.floor(off * mine / written);
        expect(need(now).claims).toMatchObject([{ month, collected: 0 }]);
        expect(need(now?.claims[0]).parts.reduce((n, p) => n + p.face, 0)).toBe(back);
        expect(after).toMatchObject({ stage: -1, modified: true });
      } else if (noted >= 0) {
        const age = month - noted, claim = now?.claims.find(n => n.month === noted);
        // Equal parts in the months of every recovery, the odd cents last.
        const each = Math.floor(back / (recovery.toMonth - recovery.fromMonth + 1));
        const collected = age < recovery.fromMonth ? 0 : age >= recovery.toMonth ? back : each * (age - recovery.fromMonth + 1);
        expect(claim?.collected ?? back).toBe(collected);
      }
      if (taken < 0 && !after) {
        taken = month;
        const mine = need(s.bank.loans.workouts.properties.find(p => p.taken === month && p.product === product)).cost;
        // The banks take their part of the same property, at what the bank carries its own.
        expect(property() - oreoBefore).toBeCloseTo((theirs(mine)) / 100, 0);
        expect(now?.balance ?? 0).toBe(0);
      }
    }
    expect([noted, taken].every(n => n > 0)).toBe(true);
    expect(titleOf(x)).toBeUndefined();
    const copy = engine.load(engine.save(s));
    expect(engine.hash(copy)).toBe(engine.hash(s));
  });

  it('may be sold again, and what the first buyers hold does not change', () => {
    const x = parted(), { s } = x, first = need(titleOf(x));
    x.go();
    const twin = x.engine.load(x.engine.save(s));
    for (let m = 0; m < 6; m++) {
      const own = fileOf(x);
      if (!own || own.stage !== -1) break;
      x.submit({ loanActions: [{ loan: x.file.id, action: 'participate', share: 0.3 }] });
      x.go();
      x.submit({ loanActions: [] }, twin);
      x.go(1, twin);
      const titles = x.rights().filter(r => r.loan.follows?.loan === x.file.id);
      if (titles.length < 2) continue;
      const old = need(titleOf(x)), other = need(titleOf(x, twin));
      expect(old.balance).toBe(other.balance);
      expect(old.follows).toEqual({ loan: x.file.id, placed: old.balance, kept: fileOf(x)?.balance });
      expect(need(fileOf(x, twin)).balance - need(fileOf(x)).balance).toBe(need(titles.find(r => r.loan.id !== first.id)).loan.balance);
      x.go(6);
      return;
    }
    throw Error('Never sold twice');
  });

  it('goes on in a forecast without the other banks, and under a given economy with them', () => {
    const x = parted(), { s } = x, hash = x.engine.hash(s), before = need(titleOf(x)).balance;
    expect(x.engine.project(s, 6)).toHaveLength(6);
    expect(x.engine.hash(s)).toBe(hash);
    x.engine.playAlong(s, consensusPath(need(s.macro).outlook), 4);
    expect(need(titleOf(x)).balance).toBeLessThan(before);
    x.go(2);
  });

  it('is the receiver’s where its only buyer is paid off, and a buyer’s where the bank is assumed', () => {
    for (const most of [0, bankConfig.resolution.bidders.most]) {
      const config: BankConfig = { ...bankConfig, resolution: { ...bankConfig.resolution, bidders: { ...bankConfig.resolution.bidders, most } } };
      const x = parted({ config }), { s } = x, loan = need(titleOf(x)), holder = Number(loan.shares[0]?.owner);
      need(s.industry).camels.fill(2);
      x.ruin(holder);
      x.go();
      expect(need(s.industry).closed[holder]).not.toBe(-1);
      const now = titleOf(x);
      expect(now?.shares.some(p => p.owner === holder) ?? false).toBe(false);
      if (now) expect(now.shares[0]?.original).toBe(holder);
      if (loan.shares.length === 1 && !most) expect(now).toBeUndefined();
      const copy = x.engine.load(x.engine.save(s));
      x.go(4);
      x.go(4, copy);
      expect(x.engine.hash(copy)).toBe(x.engine.hash(s));
    }
  });

  it('is offered to banks alone: with no bank to take it, the bank keeps the whole loan', () => {
    const config: BankConfig = structuredClone(bankConfig);
    Object.assign(config.loanMarket, { smallestPlayerCents: Number.MAX_SAFE_INTEGER });
    const x = open({ config }), { s } = x;
    x.go(8);
    const twin = x.engine.load(x.engine.save(s)), file = need(s.bank.loans.material.loans.find(f => f.stage === -1 && f.share === 1 && f.made < 7));
    x.submit({ loanActions: [{ loan: file.id, action: 'participate', share: 0.01 }] });
    x.go();
    x.go(1, twin);
    expect(x.rights().some(r => r.loan.follows)).toBe(false);
    expect(s.bank.loans.material.loans).toEqual(twin.bank.loans.material.loans);
    expect(s.bank.ledger.balances).toEqual(twin.bank.ledger.balances);
  });

  it('takes no draw of its own: the bank’s other loans go on as they would have', () => {
    const x = parted(), { s, twin } = x;
    x.go(6);
    x.go(6, twin);
    expect(s.meta.rng).toEqual(twin.meta.rng);
    const others = (g: GameState) => g.bank.loans.material.loans.filter(f => f.id !== x.file.id && f.made < x.s.meta.monthIndex - 7).map(f => [f.id, f.stage, f.health]);
    expect(others(s)).toEqual(others(twin));
    expect(s.bank.ledger.balances[leafOf(x.c.chart, '2377')]).toBe(0);
  });

  it('leaves an order that only the sales desk can fill to it, in a month when other banks trade', () => {
    const x = open({ county: false }), { s } = x;
    x.go(3);
    let traded = 0;
    for (let m = 0; m < 10; m++) {
      // A loan whose terms were changed is no lot of the market's.
      const file = s.bank.loans.material.loans.find(f => f.stage === -1 && f.share === 1 && f.made < s.meta.monthIndex && f.balance > 0);
      if (file) file.modified = true;
      x.submit({ loanActions: file ? [{ loan: file.id, action: 'participate', share: 0.2 }] : [] });
      const before = x.rights().length;
      x.go();
      traded += Number(x.rights().length > before);
      expect(x.rights().some(r => r.loan.follows)).toBe(false);
      if (file) expect(s.bank.loans.material.loans.find(f => f.id === file.id)?.share ?? 0.8).toBeLessThan(1);
    }
    expect(traded).toBeGreaterThan(0);
  });
});
