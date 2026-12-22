# Stage 27 C15b · complete initial C15 diagnostic
Fresh continuation after interrupted C15a with no edits or checks. Initial C15, five spent corrective rounds with all failures and handoffs preserved. Original lint preserve-caught-error at loan-attempt.ts 183, exit 1, 72/72 Vitest and sim typecheck both exit 0. No independent C verdict. Only denovo/packages/sim/src/game/loan-attempt.ts. Preserve the caught error as cause on the existing duplicate-refusal Error per ESLint and s27-c15.md. No change to execution, error checks or outcomes, no other edits. Preserve C15, owner approvals through C9m, frozen s27-checklist.md and earlier failures. No inherited edits, W8, supplied games, W13, pins, gates, chain or CI.
Pause before testing. Then once on explicit signal from denovo
pnpm exec eslint packages/sim/src/game/loan-attempt.ts packages/sim/src/game/loan-orders.ts packages/sim/test/loan-attempt.test.ts
VITEST_MAX_WORKERS=1 pnpm exec vitest run packages/sim/test/loan-attempt.test.ts packages/sim/test/loan-funding.test.ts packages/sim/test/loan-mandates.test.ts packages/sim/test/loan-orders.test.ts packages/sim/test/loan-bids.test.ts packages/sim/test/tick.test.ts
Coordinator captures pnpm --filter @denovo/sim typecheck.
Base c5c44b2dd960b032f30c1cddab0eb51599da1766, input 7c908d367b9186c3163a1b30c243b0791de4ea23. No sixth correction. No merge or deployment.
