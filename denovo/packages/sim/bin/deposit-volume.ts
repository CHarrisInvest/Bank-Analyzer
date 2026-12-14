import { counties, fixedField, engine, measure, open } from '../test/deposit-experiment';

for (const seed of ['H2-A', 'H2-B']) {
  for (const { home, name } of counties) {
    console.log(JSON.stringify({ seed, name, fixed: fixedField(seed, home) }));
    for (const bp of [-50, 0, 25, 50, 100, 225]) {
      const state = open(seed, home, bp);
      const offered = measure(state, 24);
      if (!state.failure && !engine.submitDecisions(state, { depositOffsetVsMarket: 0 }).ok) throw Error('repricing refused');
      const reset = state.failure ? null : measure(state, 12);
      console.log(JSON.stringify({ seed, name, bp, offered, reset }));
    }
  }
}

// One intervention at a time, same county and offset. The controls use the normal
// decision paths, including conversion and approval delays and downstream feedback.
for (const seed of ['H2-A', 'H2-B']) {
  for (const [variant, patch] of Object.entries({
    control: {},
    lean: { staffing: { postures: { branches: 'lean' } } },
    hiring: { staffing: { hiringFreeze: false } },
    digital: { platformTiers: { digital: 'premium' } },
    marketing: { marketing: { mode: 'advanced', lines: [{ channel: 'search', target: 'checking', monthly: 2000 }] } },
    expansion: { offices: [{ county: 0, kind: 'branch' }] },
    manual: { modes: { depositPricing: 'manual' } },
    delegated: { modes: { depositPricing: 'delegated' } },
  } as const)) {
    const state = open(seed, 0, 50, patch);
    console.log(JSON.stringify({ seed, variant, result: measure(state, 24) }));
  }
}
