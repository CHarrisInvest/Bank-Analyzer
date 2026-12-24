# Integration pass 2 — Stage 28. READY

On `/home/user/Bank-Analyzer`, nothing committed. One engine line changed (`evenShare`), three of this stage's own test files, four records. No config, inherited test, `CLAUDE.md` or `.claude/` touched.

| Finding of rC | What changed | Proof |
|---|---|---|
| 1. Cause of the municipal miss | README study section, log: 36 issues leave $1,431,000 at closing against $1,410,000; unsold bonds then cost $2,796 an issue ($100,641 a year). Before tax; the exemption is worth about $97,000, which gives about +$18,000 | `rC/scripts/study2.py` rerun: 1,431,000.0, -2,795.59, -100,641.24, 97,374.46, 17,733.22. By hand: 36 x 36,954.41 - 1,410,000 = -79,641 |
| 2. What can be funded | README (a table row and a paragraph), log, STATUS 32: 34 of 77 (0 of 13 at $1B, 5 of 32 at $5B, 29 of 32 at $15B), 36 of 108, all at $30B, none at $10B | Counted from `rC/out/study.json`; `c1-example.json` prints the same 34 and 36. Capital gap at $10B: $240M against $200M |
| 3. Money that cannot come home | Joined to row 9.28.29: also while the parent is short of cash (`safe` in `settle.ts`) | Read in the code: `review.liquidityShort` |
| 4. Generator of issuer failures | `investment-bank-authority.test.ts`, "shares no power, no capital, no client and no chance with it": the draws of both desks are drawn again from entity 22 | Mutation 0 killed |
| 5. One generator for all desks | STATUS 34, not changed in code. The new assertion of point 4 states it too | — |
| 6. Guards without a test | `capital-markets-exit.test.ts` (a failed closing halves the quality; tax owed stays behind at settlement), `capital-markets-guards.test.ts` (a draw of 1.01 is refused) | Mutations 1 to 4 killed |
| 7. `evenShare` | Null where even the whole of each mandate leaves less than the desk keeps; exactly one is still one | `capital-markets-exit.test.ts`, "names no share where…"; mutation 5 (the old line) killed |
| 8. Slow inherited tests | STATUS 6: 11.5 s and 12.0 s, the base 11.7 and 12.0 | rC's figures, not timed again |

The tax test puts the tax there by hand (ledger, payable and the federal return's unpaid) and calls `settleEntities`: in play a desk's last income is always a quarter's payment behind it.

Records: unit C's pass with eight findings is in the log and README. Nothing claims `CLAUDE.md` was edited; its notes are in STATUS's Stage 28 handoff. The log entry is 85 lines.
"Safe:" of items 30–34 read against code and evidence. 30: "the app keeps the two autosaves before it" taken out, since three more changes in the month would fill all three slots; the reason that holds is that no screen gives these orders. "Loads again once the month is played" was shown for swaps only: now for syndications too (`i2/syn-after.mts`, six pairs). 32: "no profit target" became "the advised sizes lock nothing", which is what 12 §1 says. 34: says that a rate or flag that changed nothing is not checked (`rC/out/alter.txt`). 31 and 33 stand.

## Checks
| Check | Exit |
|---|---|
| eslint on the four changed files (`i2/lint.log`) | 0 |
| `pnpm typecheck`, every package (`i2/types.log`) | 0 |
| This stage's tests, the two pin files, syndication reconciliation and treasury policies, in two groups (`i2/tests-1.log`, `tests-2.log`) | 0 and 0: 153 + 106 = 259 passed |
| `pnpm sim:run --capital-markets-example` (`i2/example.log`) | 0, equal to `c1-example.json` |
| Six mutations in a scratch copy with its own install, since removed (`i2/mutations.log`) | 6 of 6 killed |

For a short while three processes ran: the two test groups beside lint, typecheck and the example.
After those checks only STATUS item 32's wording changed.
Not run: the whole suite, W13, chain, the other 37 examples (`evenShare` of the capital markets desks is in none of them).

Left for the coordinator: whole-stage review, W13, `pnpm verify`, CI, STATUS row 28.
