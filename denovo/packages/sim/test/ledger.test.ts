import { coaConfig, coaConfigSchema, parseConfig, ConfigError } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  balanceSheet,
  buildChart,
  checkLedger,
  closePeriod,
  createCalendar,
  createLedger,
  createTickRunner,
  credit,
  debit,
  equityRollForward,
  incomeStatement,
  initialStreamStates,
  InvariantError,
  isBalanceSheetClass,
  LedgerError,
  ledgerInvariants,
  money,
  monthIndex,
  OPENING_PERIOD,
  openPeriod,
  parseSeed,
  post,
  postingsOf,
  reportLines,
  type Ledger,
  type MetaState,
} from '../src/index';

const chart = buildChart(coaConfig);
const $ = money.fromDollars;

/** A bank that has raised $30M, spent $1.5M before opening, and closed its opening period. */
function openedBank(): Ledger {
  const ledger = createLedger(chart);
  post(chart, ledger, {
    period: OPENING_PERIOD,
    phase: 'opening',
    source: 'opening.capitalRaise',
    lines: [debit('1120', $(30_000_000)), credit('3110', $(3_000_000)), credit('3120', $(27_000_000))],
  });
  post(chart, ledger, {
    period: OPENING_PERIOD,
    phase: 'opening',
    source: 'opening.preOpeningCosts',
    lines: [debit('8350', $(1_500_000)), credit('1120', $(1_500_000))],
  });
  closePeriod(chart, ledger);
  return ledger;
}

/** One month of ordinary business. */
function firstMonth(ledger: Ledger): void {
  const period = 0;
  post(chart, ledger, { period, phase: 'originations', source: 'originations.deposits', lines: [debit('1120', $(9_800_000)), credit('2110', $(4_000_000)), credit('2140', $(5_800_000))] });
  post(chart, ledger, { period, phase: 'originations', source: 'originations.loans', lines: [debit('1430', $(4_200_000), { product: 'auto_direct', tier: 3 }), credit('1120', $(4_200_000))] });
  post(chart, ledger, { period, phase: 'securities', source: 'securities.purchase', lines: [debit('1320', $(12_000_000)), credit('1120', $(12_000_000))] });
  post(chart, ledger, { period, phase: 'securities', source: 'securities.mark', lines: [debit('9510', $(40_000)), credit('1325', $(40_000))] });
  post(chart, ledger, { period, phase: 'credit', source: 'credit.provision', lines: [debit('6110', $(60_000)), credit('1490', $(60_000))] });
  post(chart, ledger, { period, phase: 'accrual', source: 'accrual.loans', lines: [debit('1610', $(21_000)), credit('4130', $(21_000))] });
  post(chart, ledger, { period, phase: 'accrual', source: 'accrual.securities', lines: [debit('1610', $(42_000)), credit('4220', $(42_000))] });
  post(chart, ledger, { period, phase: 'accrual', source: 'accrual.deposits', lines: [debit('5130', $(14_500)), credit('2310', $(14_500))] });
  post(chart, ledger, { period, phase: 'opex', source: 'opex.staff', lines: [debit('8110', $(230_000)), credit('1120', $(230_000))] });
  post(chart, ledger, { period, phase: 'corporate', source: 'corporate.dividends', lines: [debit('3210', $(10_000)), credit('2350', $(10_000))] });
}

describe('chart of accounts', () => {
  it('loads the shipped chart: every leaf has both report lines, and parents come first', () => {
    expect(chart.leaves.length).toBeGreaterThan(50);
    for (const account of chart.accounts) {
      if (account.leaf >= 0) {
        expect(account.callReport?.line).toBeTruthy();
        expect(account.y9c?.line).toBeTruthy();
        expect(chart.leaves[account.leaf]).toBe(account);
      } else {
        expect(account.children.length).toBeGreaterThan(0);
      }
      if (account.parent >= 0) {
        expect(account.parent).toBeLessThan(account.index);
        expect(chart.accounts[account.parent]?.class).toBe(account.class);
        expect(account.code.startsWith(chart.accounts[account.parent]?.code ?? 'x')).toBe(true);
      }
    }
    expect(chart.leaves[chart.retainedEarnings]?.code).toBe('3210');
    expect(chart.leaves[chart.aoci]?.code).toBe('3310');
  });

  it('gives securities gains a section of their own, apart from noninterest income', () => {
    const gains = chart.accounts.find((a) => a.code === '7510');
    expect(gains?.class).toBe('securitiesGains');
    expect(chart.accounts.find((a) => a.code === '7110')?.class).toBe('noninterestIncome');
    expect(chart.accounts.find((a) => a.code === '75')?.parent).toBe(-1);
  });

  it('rejects a chart with a duplicate code, an orphan, a leaf with no report line, or a bad closing account', () => {
    const bad = {
      schemaVersion: 1,
      closing: { retainedEarnings: '11', accumulatedOtherComprehensiveIncome: '3310' },
      roles: Object.fromEntries(Object.keys(coaConfig.roles).map((role) => [role, '11'])),
      accounts: [
        { code: '1', name: 'Assets', class: 'asset' },
        { code: '11', name: 'Cash' },
        { code: '11', name: 'Cash again', callReport: { line: 'RC 1.a' }, y9c: { line: 'HC 1.a' } },
        { code: '29', name: 'Orphan', callReport: { line: 'RC 20' }, y9c: { line: 'HC 20' } },
      ],
    };
    let error: unknown;
    try {
      parseConfig('accounting/coa.json', coaConfigSchema, bad);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(ConfigError);
    const message = (error as ConfigError).message;
    expect(message).toContain('duplicate account code 11');
    expect(message).toContain('account 29 has no parent account and no class');
    expect(message).toContain('leaf account 11 needs');
    expect(message).toContain('must be an equity account');
  });
});

describe('posting', () => {
  it('refuses an entry that does not balance and leaves the ledger untouched', () => {
    const ledger = createLedger(chart);
    expect(() => post(chart, ledger, { period: OPENING_PERIOD, phase: 'opening', source: 'test', lines: [debit('1120', $(100)), credit('3110', $(99.99))] })).toThrow(/does not balance.*1 cents/);
    expect(ledger.journal.length).toBe(0);
    expect(ledger.balances.every((b) => b === 0)).toBe(true);
  });

  it('refuses group accounts, unknown accounts, fractions of a cent, negatives and the wrong period', () => {
    const ledger = createLedger(chart);
    const attempt = (lines: Parameters<typeof post>[2]['lines'], period = OPENING_PERIOD) => () => post(chart, ledger, { period, phase: 'opening', source: 'test', lines });
    expect(attempt([debit('11', $(1)), credit('3110', $(1))])).toThrow(RangeError);
    expect(attempt([debit('9999', $(1)), credit('3110', $(1))])).toThrow(RangeError);
    expect(attempt([debit('1120', 0.5 as never), credit('3110', 0.5 as never)])).toThrow(LedgerError);
    expect(attempt([debit('1120', -100 as never), credit('3110', -100 as never)])).toThrow(LedgerError);
    expect(attempt([{ account: '1120', debit: $(1), credit: $(1) }])).toThrow(LedgerError);
    expect(attempt([debit('1120', $(1)), credit('3110', $(1))], 0)).toThrow(/open period is -1/);
    expect(ledger.journal.length).toBe(0);
  });

  it('drops zero lines and does not record an empty entry', () => {
    const ledger = createLedger(chart);
    expect(post(chart, ledger, { period: OPENING_PERIOD, phase: 'opening', source: 'test', lines: [debit('1120', $(0)), credit('3110', $(0))] })).toBeNull();
    const entry = post(chart, ledger, { period: OPENING_PERIOD, phase: 'opening', source: 'test', lines: [debit('1120', $(5)), credit('3110', $(5)), credit('3120', $(0))] });
    expect(entry?.lines.length).toBe(2);
    expect(entry?.id).toBe(0);
  });

  it('keeps any sequence of balanced entries summing to zero', () => {
    const codes = chart.leaves.map((a) => a.code);
    const entry = fc.array(fc.tuple(fc.integer({ min: 0, max: codes.length - 1 }), fc.integer({ min: 1, max: 1e12 })), { minLength: 1, maxLength: 6 });
    fc.assert(
      fc.property(fc.array(entry, { maxLength: 30 }), fc.integer({ min: 0, max: codes.length - 1 }), (entries, plug) => {
        const ledger = createLedger(chart);
        for (const debits of entries) {
          const total = debits.reduce((a, [, amount]) => a + amount, 0);
          post(chart, ledger, {
            period: openPeriod(ledger),
            phase: 'opening',
            source: 'property',
            lines: [...debits.map(([i, amount]) => debit(codes[i] as string, money.cents(amount))), credit(codes[plug] as string, money.cents(total))],
          });
          if (debits.length % 2 === 0) closePeriod(chart, ledger);
        }
        closePeriod(chart, ledger);
        expect(checkLedger(chart, 'property', ledger)).toEqual([]);
        const sheet = balanceSheet(chart, ledger, openPeriod(ledger) - 1);
        expect(sheet.totalAssets).toBe(sheet.totalLiabilities + sheet.totalEquity);
      }),
    );
  });
});

describe('closing and statements', () => {
  it('opens with the capital raised less pre-opening costs as an accumulated deficit', () => {
    const ledger = openedBank();
    const sheet = balanceSheet(chart, ledger, OPENING_PERIOD);
    expect(sheet.totalAssets).toBe($(28_500_000));
    expect(sheet.totalLiabilities).toBe(0);
    expect(sheet.totalEquity).toBe($(28_500_000));
    expect(sheet.equity.find((l) => l.code === '3210')?.amount).toBe($(-1_500_000));
    expect(sheet.equity.find((l) => l.code === '31')?.amount).toBe($(30_000_000));
    expect(sheet.live).toBe(false);
    expect(openPeriod(ledger)).toBe(0);
  });

  it('shows a live balance sheet that ties through unclosed earnings, then closes them into equity', () => {
    const ledger = openedBank();
    firstMonth(ledger);
    const live = balanceSheet(chart, ledger);
    expect(live.live).toBe(true);
    expect(live.period).toBe(0);
    expect(live.unclosedEarnings).toBe($(21_000 + 42_000 - 14_500 - 60_000 - 230_000 - 40_000));
    expect(live.totalAssets).toBe(live.totalLiabilities + live.totalEquity + live.unclosedEarnings);

    const record = closePeriod(chart, ledger);
    expect(record.netIncome).toBe($(-241_500));
    expect(record.otherComprehensiveIncome).toBe($(-40_000));
    const closed = balanceSheet(chart, ledger, 0);
    expect(closed.unclosedEarnings).toBe(0);
    expect(closed.totalAssets).toBe(closed.totalLiabilities + closed.totalEquity);
    expect(closed.totalAssets).toBe(live.totalAssets);
    // Loans are shown net of the allowance, a negative asset.
    expect(closed.assets.find((l) => l.code === '14')?.amount).toBe($(4_200_000 - 60_000));
    expect(closed.assets.find((l) => l.code === '1490')?.amount).toBe($(-60_000));
    expect(closed.assets.find((l) => l.code === '13')?.amount).toBe($(12_000_000 - 40_000));
    for (const account of chart.leaves) if (!isBalanceSheetClass(account.class)) expect(ledger.balances[account.leaf]).toBe(0);
    expect(checkLedger(chart, 'bank', ledger)).toEqual([]);
  });

  it('builds the income statement with its subtotals', () => {
    const ledger = openedBank();
    firstMonth(ledger);
    closePeriod(chart, ledger);
    const income = incomeStatement(chart, ledger, 0, 0);
    expect(income.totals).toEqual({
      interestIncome: $(63_000),
      interestExpense: $(14_500),
      netInterestIncome: $(48_500),
      provision: $(60_000),
      noninterestIncome: 0,
      securitiesGains: 0,
      noninterestExpense: $(230_000),
      pretaxIncome: $(-241_500),
      incomeTax: 0,
      netIncome: $(-241_500),
      otherComprehensiveIncome: $(-40_000),
      comprehensiveIncome: $(-281_500),
    });
    expect(income.interestIncome.find((l) => l.code === '41')?.amount).toBe($(21_000));
    expect(income.interestIncome.find((l) => l.code === '4220')?.callReportLine).toBe('RI 1.d.(1)');
    expect(income.interestIncome[0]).toMatchObject({ code: '4', depth: 0, leaf: false, amount: $(63_000) });

    // Opening period through month 0 adds the pre-opening costs.
    expect(incomeStatement(chart, ledger, OPENING_PERIOD, 0).totals.noninterestExpense).toBe($(1_730_000));
    expect(() => incomeStatement(chart, ledger, 0, 1)).toThrow(LedgerError);
  });

  it('rolls equity forward: begin + net income + OCI + direct entries = end, account by account', () => {
    const ledger = openedBank();
    firstMonth(ledger);
    closePeriod(chart, ledger);
    post(chart, ledger, { period: 1, phase: 'corporate', source: 'corporate.shareIssuance', lines: [debit('1120', $(5_000_000)), credit('3110', $(500_000)), credit('3120', $(4_500_000))] });
    post(chart, ledger, { period: 1, phase: 'accrual', source: 'accrual.loans', lines: [debit('1610', $(25_000)), credit('4130', $(25_000))] });
    closePeriod(chart, ledger);

    const roll = equityRollForward(chart, ledger, 0, 1);
    expect(roll.accounts.map((a) => a.code)).toEqual(['3110', '3120', '3210', '3310', '3130']);
    expect(roll.rows.map((r) => r.key)).toEqual(['begin', 'netIncome', 'otherComprehensiveIncome', 'corporate.dividends', 'corporate.shareIssuance', 'end']);
    const row = (key: string) => roll.rows.find((r) => r.key === key);
    expect(row('begin')?.total).toBe($(28_500_000));
    expect(row('netIncome')?.amounts).toEqual([0, 0, $(-241_500 + 25_000), 0, 0]);
    expect(row('otherComprehensiveIncome')?.amounts).toEqual([0, 0, 0, $(-40_000), 0]);
    expect(row('corporate.dividends')?.amounts).toEqual([0, 0, $(-10_000), 0, 0]);
    expect(row('corporate.shareIssuance')?.total).toBe($(5_000_000));
    const end = row('end');
    roll.accounts.forEach((_, c) => {
      const moves = roll.rows.slice(0, -1).reduce((a, r) => a + (r.amounts[c] as number), 0);
      expect(end?.amounts[c]).toBe(moves);
    });
    expect(end?.total).toBe(balanceSheet(chart, ledger, 1).totalEquity);
    expect(() => equityRollForward(chart, ledger, OPENING_PERIOD, 0)).toThrow(RangeError);
  });

  it('maps the ledger onto call report and Y-9C lines', () => {
    const ledger = openedBank();
    firstMonth(ledger);
    closePeriod(chart, ledger);
    const call = reportLines(chart, ledger, 'callReport', 0, 0);
    const line = (name: string) => call.find((l) => l.line === name);
    expect(line('RC 4.b')?.amount).toBe($(4_200_000));
    expect(line('RC 4.c')?.amount).toBe($(-60_000));
    expect(line('RC 2.b')?.amount).toBe($(11_960_000));
    expect(line('RC 13.a.(1)')?.amount).toBe($(4_000_000));
    expect(line('RC 13.a.(2)')?.amount).toBe($(5_800_000));
    expect(line('RC 26.a')?.amount).toBe($(-1_751_500));
    expect(line('RI 1.a.(3)(b)')?.amount).toBe($(21_000));
    expect(line('RI 7.a')?.mdrm).toEqual(['RIAD4135']);
    expect(new Set(call.map((l) => l.line)).size).toBe(call.length);
    // Balance sheet lines of the form tie as the statement does.
    const sumOf = (prefixes: string[]) => call.filter((l) => prefixes.some((p) => l.line === p)).reduce((a, l) => a + l.amount, 0);
    const assets = sumOf(['RC 1.a', 'RC 1.b', 'RC 2.a', 'RC 2.b', 'RC 3.a', 'RC 4.b', 'RC 4.c', 'RC 6', 'RC 11']);
    const rest = sumOf(['RC 13.a.(1)', 'RC 13.a.(2)', 'RC 14.a', 'RC 16', 'RC 20', 'RC 24', 'RC 25', 'RC 26.a', 'RC 26.b']);
    expect(assets).toBe(rest);
    const y9c = reportLines(chart, ledger, 'y9c', 0, 0);
    expect(y9c.find((l) => l.line === 'HI 1.a.(1)(c)')?.amount).toBe($(21_000));
  });

  it('drills from a statement line down to its postings, without the closing entries', () => {
    const ledger = openedBank();
    firstMonth(ledger);
    closePeriod(chart, ledger);
    const loans = postingsOf(chart, ledger, '1430', 0, 0);
    expect(loans).toEqual([{ entryId: 4, period: 0, phase: 'originations', source: 'originations.loans', amount: $(4_200_000), dims: { product: 'auto_direct', tier: 3 } }]);
    const retained = postingsOf(chart, ledger, '3210', OPENING_PERIOD, 0);
    expect(retained.map((p) => p.source)).toEqual(['corporate.dividends']);
    expect(retained[0]?.amount).toBe($(-10_000));
    const cash = postingsOf(chart, ledger, '1120', 0, 0);
    expect(cash.reduce((a, p) => a + p.amount, 0)).toBe($(9_800_000 - 4_200_000 - 12_000_000 - 230_000));
  });
});

describe('ledger invariants', () => {
  interface State {
    meta: MetaState;
    ledger: Ledger;
  }
  const calendar = createCalendar('2026-07-01');
  const newState = (): State => ({ meta: { seed: 's', monthIndex: monthIndex(0), rng: initialStreamStates(parseSeed('s')) }, ledger: openedBank() });
  const invariants = ledgerInvariants<State>(chart, (s) => [{ name: 'Test Bank', ledger: s.ledger }]);

  it('pass every month of a run that posts and closes properly', () => {
    const runner = createTickRunner<State, null>({
      calendar,
      config: null,
      invariants,
      checkInvariants: true,
      steps: {
        accrual: [(s, ctx) => void post(chart, s.ledger, { period: ctx.month, phase: 'accrual', source: 'accrual.cash', lines: [debit('1120', $(100_000)), credit('4210', $(100_000))] })],
        opex: [(s, ctx) => void post(chart, s.ledger, { period: ctx.month, phase: 'opex', source: 'opex.staff', lines: [debit('8110', $(230_000)), credit('1120', $(230_000))] })],
        postingAndCapital: [(s) => void closePeriod(chart, s.ledger)],
      },
    });
    const state = newState();
    for (let m = 0; m < 24; m++) runner.advanceMonth(state);
    expect(balanceSheet(chart, state.ledger, 23).totalEquity).toBe($(28_500_000 - 24 * 130_000));
    expect(incomeStatement(chart, state.ledger, 12, 23).totals.netIncome).toBe($(-12 * 130_000));
  });

  it('catch a balance changed outside the journal', () => {
    const runner = createTickRunner<State, null>({
      calendar,
      config: null,
      invariants,
      checkInvariants: true,
      steps: {
        funding: [(s) => void (s.ledger.balances[0] = (s.ledger.balances[0] as number) + 1)],
        postingAndCapital: [(s) => void closePeriod(chart, s.ledger)],
      },
    });
    expect(() => runner.advanceMonth(newState())).toThrow(InvariantError);
  });

  it('catch retained earnings that moved without income or a direct entry', () => {
    const ledger = openedBank();
    firstMonth(ledger);
    closePeriod(chart, ledger);
    expect(checkLedger(chart, 'bank', ledger)).toEqual([]);
    const last = ledger.periods[ledger.periods.length - 1];
    const cash = chart.leafByCode.get('1120') as number;
    if (last) {
      last.closing[chart.retainedEarnings] = (last.closing[chart.retainedEarnings] as number) - 500;
      last.closing[cash] = (last.closing[cash] as number) + 500;
    }
    expect(checkLedger(chart, 'bank', ledger).join('\n')).toContain('retained earnings moved');
  });
});
