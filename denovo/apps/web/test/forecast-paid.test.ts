import { bankConfig } from '@denovo/config';
import type { DecisionPatch, EngineAssets, GameState } from '@denovo/sim';
import { beforeAll, expect, it } from 'vitest';
import { companyBench, need } from '../../../packages/sim/bin/company-lines';
import { exposure } from '../../../packages/sim/src/businesses/powers';
import { marketAssets } from './business-games';

/** The forecast is drawn up in the month a program is paid for, beside a business already at work, as in every other month (Stage 35, corrections of parts F to H). */
let assets: EngineAssets;
beforeAll(async () => { assets = await marketAssets(); }, 60_000);
/** What is paid for in the month: every card program, kind of deposit account and fee business that a pool of the counties' customers goes with. */
const PAID = ['agentCards', 'ownCards', 'prepaid_payroll', 'baas_sponsor', 'hsa_custodian', 'merchant'];
it.each(['treasury', 'ria'])('with %s at work, each program and each two of them that may be paid for together', (host) => {
  const b = companyBench(bankConfig, true, assets), { engine } = b, s = b.opening(), terms = (line: string) => need(engine.launchProposal(s, line, 'partner') ?? engine.launchProposal(s, line, 'build')).terms, at = (id: number, action: 'capitalize' | 'commit', amount: number) => b.batch(s, [id, action, amount]);
  const [first = 0] = b.authorize(s, { id: host, terms: terms(host), capital: 0 }), cost = exposure(b.caseOf(s, first).terms.route);
  if (host === 'ria') { b.sign(s, at(first, 'capitalize', 200_000_000)); b.play(s); }
  b.sign(s, at(first, 'commit', cost));
  b.play(s, 2);
  const commit = (id: number) => ({ id, month: s.meta.monthIndex, action: 'commit' as const, amount: exposure(b.caseOf(s, id).terms.route) }), tried: string[] = [];
  const draws = (patch: DecisionPatch, name: string) => {
    const copy: GameState = engine.load(engine.save(s));
    if (!engine.submitDecisions(copy, patch).ok) return;
    const hash = engine.hash(copy);
    expect(engine.forecast(copy, { months: 6 }).months, name).toHaveLength(6);
    expect(engine.hash(copy)).toBe(hash);
    tried.push(name);
  };
  // Two sponsors of the same kind of account cannot stand side by side, so each is proposed in a game with none of the others.
  const from = engine.save(s), ids = (lines: readonly string[]) => { Object.assign(s, engine.load(from)); return b.authorize(s, ...lines.map((line) => ({ id: line, terms: terms(line), capital: 0 }))); };
  for (const lines of [['agentCards', 'merchant', 'prepaid_payroll', 'hsa_custodian'], ['ownCards', 'merchant', 'baas_sponsor']]) {
    const made = ids(lines);
    made.forEach((id, k) => {
      draws({ entityOrders: [commit(id)] }, need(lines[k]));
      made.slice(k + 1).forEach((other, j) => { draws({ entityOrders: [commit(id), commit(other)] }, `${need(lines[k])} and ${need(lines[k + 1 + j])}`); });
    });
  }
  expect(new Set(tried.filter((name) => !name.includes(' and ')))).toEqual(new Set(PAID));
  expect(tried.length).toBeGreaterThan(12);
}, 100_000);
