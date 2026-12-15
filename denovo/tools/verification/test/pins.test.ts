import { it, expect } from 'vitest';
import { inspectRun, outcome, pinned } from '../pins';

const { seed, data, early, final } = pinned;
const good = [`Replay ${seed} ${data} 24 ${early}`, `Replay ${seed} ${data} 120 ${final}`, `State hash ${final}`].join('\n');

it('requires both ordered pins and the final hash on the shipped release', () => {
  expect(inspectRun(good).ok).toBe(true);
  for (const bad of [seed, data, early, final, '120', 'State hash']) {
    expect(inspectRun(good.replace(bad, 'ad')).ok).toBe(false);
  }
  expect(inspectRun(good + '\n' + good).ok).toBe(false);
  expect(inspectRun('').ok).toBe(false);
});

it('retains diagnostic misses and fails an incomplete or unsuccessful layer', () => {
  const output = 'miss  A diagnostic\nFAILURES-1    1.52%*\nPASS: held checks';
  expect(outcome(0, output, true)).toEqual({ok: true, diagnostics: output.split('\n').slice(0, 2)});
  expect(outcome(1, output, true).ok).toBe(false);
  expect(outcome(null, output, true).ok).toBe(false);
  expect(outcome(0, 'no layer ran', true).ok).toBe(false);
});
