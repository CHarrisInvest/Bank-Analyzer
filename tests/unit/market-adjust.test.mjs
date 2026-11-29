/**
 * Leaving out single-office deposit concentrations, and classing
 * institutions (src/utils/marketAdjust.js), against hand-worked markets.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import {
  exclusionIndex, subtractFromFlat, summaryOf, withExclusions, excludedIn,
  parseFilter, matchList, classList, groupShare, SCHEMES, describeRule,
} from '../../src/utils/marketAdjust.js';

// Three banks; bank 0 and bank 1 share holding company 0, bank 2 is alone
const parentOf = [0, 0, 1];

test('an excluded office comes out of its market, and the market re-ranks', () => {
  // Bank 0 holds 600 in 2 offices, bank 1 300 in 1, bank 2 100 in 1
  const flat = [0, 600, 2, 1, 300, 1, 2, 100, 1];
  // Bank 0's big office (500) is excluded: it falls to 100 in one office
  const out = subtractFromFlat(flat, new Map([[0, { deposits: 500, offices: 1 }]]));
  assert.deepEqual(out, [1, 300, 1, 0, 100, 1, 2, 100, 1]);
  const s = summaryOf(out, parentOf);
  assert.equal(s.deposits, 500);
  assert.equal(s.branches, 3);
  // Shares 60/20/20 -> HHI 3600 + 400 + 400
  assert.equal(s.bank.hhi, 4400);
  assert.equal(s.bank.top, 1);
  // Holding company 0 now holds 400 of 500
  assert.equal(s.parent.top, 0);
  assert.equal(s.parent.topShare, 0.8);
});

test('a bank whose only office there is excluded drops out of the market', () => {
  const out = subtractFromFlat([0, 900, 1, 2, 100, 1], new Map([[0, { deposits: 900, offices: 1 }]]));
  assert.deepEqual(out, [2, 100, 1]);
});

test('exclusions are indexed by market, bank and holding company', () => {
  const ex = exclusionIndex([
    { bank: 0, deposits: 500, state: '10', county: '10003', msa: '37980' },
    { bank: 1, deposits: 200, state: '46', county: '46083', msa: '43620' },
  ], parentOf);
  assert.deepEqual(ex.byLevel.state.get('10').get(0), { deposits: 500, offices: 1 });
  assert.deepEqual(ex.byParent.get(0), { deposits: 700, offices: 2 });
  assert.equal(ex.byBank.get(2), undefined);
});

test('the year with exclusions changes only what they touch', () => {
  const bank = (i, deposits, branches) => ({ i, id: String(i), kind: 'bank', deposits, branches, parent: parentOf[i] });
  const data = {
    banks: [bank(0, 600, 2), bank(1, 300, 1), bank(2, 100, 1)],
    parents: [{ i: 0, id: 'h0', kind: 'parent', deposits: 900, branches: 3, children: [0, 1] }, { i: 1, id: 'b2', kind: 'parent', deposits: 100, branches: 1, children: [2] }],
    parentOf,
    us: { deposits: 1000, branches: 4 },
    areas: { state: new Map([['10', { code: '10', deposits: 600 }], ['46', { code: '46', deposits: 400 }]]), msa: null, county: null },
    members: { state: { 10: [0, 600, 2], 46: [1, 300, 1, 2, 100, 1] }, msa: null, county: null },
    excluded: [{ bank: 0, deposits: 500, state: '10', county: '10003', msa: '37980' }],
  };
  const v = withExclusions(data);
  assert.equal(v.us.deposits, 500);
  assert.equal(v.banks[0].deposits, 100);
  assert.deepEqual(v.banks[0].excluded, { deposits: 500, offices: 1 });
  assert.equal(v.banks[1], data.banks[1], 'untouched banks are shared');
  assert.equal(v.areas.state.get('10').deposits, 100);
  assert.equal(v.areas.state.get('46'), data.areas.state.get('46'));
  assert.equal(v.members.state[46], data.members.state[46]);
  assert.deepEqual(excludedIn(v, 'state', '10', 'parent').get(0), { deposits: 500, offices: 1 });
  assert.equal(withExclusions(data), v, 'kept until a level loads');
});

test('filters and classes read a holding company by its largest bank, and size by its own', () => {
  const data = { banks: [{ cls: 'N', size: 2, spec: 2, denovo: 0 }, { cls: 'SB', size: 0, spec: 5, denovo: 1 }] };
  const parents = [{ kind: 'parent', children: [0, 1], size: 3 }];
  assert.deepEqual([...matchList(parents, data, parseFilter('cls-n'))], [1]);
  assert.deepEqual([...matchList(parents, data, parseFilter('size-3'))], [1]);
  assert.deepEqual([...matchList(data.banks, data, parseFilter('cls-sav'))], [0, 1]);
  assert.deepEqual([...classList(data.banks, data, 'spec')], [1, 2]);
  assert.equal(parseFilter('cls-zz'), null);
  for (const s of Object.values(SCHEMES)) assert.ok(s.classes.length >= 2);
});

test('a group\'s share of a market counts only its members', () => {
  const g = groupShare([0, 600, 2, 1, 300, 1, 2, 100, 1], Uint8Array.from([0, 1, 1]));
  assert.deepEqual(g, { deposits: 400, share: 0.4, n: 2, total: 1000 });
  assert.equal(groupShare([0, 600, 2, 1, 300, 1, 2, 100, 1], Uint8Array.from([1, 0]), parentOf).share, 0.9);
});

const CORE = new URL('../../public/data/sod/2026/core.json', import.meta.url);
test('the 2026 data lists the single-office concentrations by the rule', { skip: !existsSync(CORE) }, () => {
  const core = JSON.parse(readFileSync(CORE, 'utf-8'));
  const at = (c) => core.excludedCols.indexOf(c);
  const depOf = (i) => core.banks[i][core.bankCols.indexOf('deposits')];
  assert.ok(core.excluded.length > 30);
  const r = core.excludeRule;
  for (const x of core.excluded) {
    const dep = depOf(x[at('bank')]);
    const offices = core.banks[x[at('bank')]][core.bankCols.indexOf('branches')];
    const large = dep >= r.minBankDeposits && x[at('deposits')] >= (dep >= r.largeBankDeposits ? r.largeMinShare : r.minShare) * dep - 1;
    const thin = dep / offices >= r.thinDepositsPerOffice && x[at('deposits')] >= r.thinMinShare * dep - 1;
    assert.ok(large || thin, `${core.banks[x[at('bank')]][1]}`);
  }
  const names = core.excluded.map((x) => `${core.banks[x[at('bank')]][1]} ${x[at('city')]}`);
  // A $100B+ bank's head office booking national deposits is left out...
  assert.ok(names.some((n) => /^JPMorgan Chase Bank/.test(n) && /New York/.test(n)));
  // ...so is an online bank's single office, under $10 billion...
  assert.ok(names.some((n) => /^First Internet Bank of Indiana/.test(n)));
  // ...a bank that mostly serves its own area keeps its deposits there
  assert.ok(!names.some((n) => /^Banco Popular de Puerto Rico/.test(n)));
});

test('the rule reads as a sentence', () => {
  const w = describeRule({ minBankDeposits: 1e7, minShare: 0.5, largeBankDeposits: 1e8, largeMinShare: 0.25, thinDepositsPerOffice: 1e6, thinMinShare: 0.5, localMinOffices: 10, localMinShare: 0.75 });
  assert.equal(w.offices, 'offices that hold at least half the deposits of a bank with $10 billion or more (a quarter for a bank with $100 billion or more), or half of any bank averaging $1 billion or more per office (online and other banks with few offices)');
  assert.match(w.local, /at least 10 other offices, 75% or more of them there/);
});
