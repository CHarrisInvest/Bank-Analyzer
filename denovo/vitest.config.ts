import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Watches what every test posts to the ledger.
    setupFiles: ['./vitest.setup.ts'],
    include: ['packages/*/test/**/*.test.{ts,tsx}', 'apps/*/test/**/*.test.{ts,tsx}', 'tools/*/test/**/*.test.ts'],
    // A test that plays years of a game or runs many forecasts takes seconds, and twice as long on GitHub's machine as here: the time a
    // test may take is no check of the engine's speed, which the chain's ten-year game holds to the budgets of game.json.
    testTimeout: 20_000,
  },
});
