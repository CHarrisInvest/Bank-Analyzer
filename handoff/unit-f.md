# Unit F: the regression gate

Branch `claude/review-9-unit-b`, over Unit B with its corrections and Unit A at `5285918`. **Tests alone: no file of the engine, the app or the config changed.** Nothing is saved otherwise, so no version needs raising.

## What was built

| File (`denovo/packages/sim/test/`) | What it is |
|---|---|
| `order-table.ts` | One table: each field `submitDecisions` reads of a patch, and each kind of order a field may carry, with how to make one out for a game |
| `order-gate.ts` | The points of a life, how orders are signed together, and what must hold. A report names the fewest orders that go wrong |
| `order-gate.test.ts`, 38 tests | The table against the engine and the schemas; at each point all that is open signed together; pairs that shut each other out |
| `order-gate-alone.test.ts`, 113 tests | Each kind by itself, and the transfer of a whole pool at six ages |

**The table cannot fall behind.** The engine is given a patch that notes every field it reads, and the config's schemas are asked for their actions; either fails a test if the table lacks one. For orders without a schema the types do it. I took a field and a kind out: both tests failed. After the review the kinds of pool sale, office, head office space, hedge and bank issue are tied by type too: with one more of each in a scratch engine, the type check of the table fails.

**The points.** A business from its proposal to when nothing is left of it, eleven points with "stopped, renewed since"; a company from its first month to being taken private, and one with a holding company; and a bank whose holding company is asked for support.

**What must hold after signing.**
- The checkpoint the app writes (`encodeCheckpoint`) and the forecast packet both load at once.
- The opened copy has the same fingerprint, and the packet forecasts the same month as the game.
- The game, its opened copy with the checks on, and a copy with them off come to the same next month. The fingerprint covers the whole state; where it differs, the report says whether the ledger, titles, consents, orders or cash by owner do.
- No order takes away the consent of another.

**How the unit tests stay bounded.** Signing everything open in one order, then in reverse, sets each order before and after every other with a few checks where pairs would need thousands. Orders that shut each other out are signed two by two.

## It catches the three findings

Each mend taken out in a scratch copy:

| Out | What fails | What the report says |
|---|---|---|
| 1.1 | `order-gate-alone`, 2 tests | "approval run out: orders.transfer: the next month: InvariantError". A trace is left at two of the six ages |
| 1.2 | `order-gate`, 2 tests | "stopped, renewed since: business.extend then business.restart: opening the checkpoint: Invalid business mandate" |
| 1.3 | `order-gate`, 13 tests | "support asked for: filings.support then instrument.contribute: opening the checkpoint: Invalid board minutes"; elsewhere "instrument.contribute then filings.charter: filings.charter took away the consent" |

## What it found: nothing beyond the review

No fault was found, so there is no list for the owner. What was played here, with every mend in and Unit A's work at `8e70114`. The unit tests were run again on `5285918` and B's corrections, all passed; the runs below were not:

| Run | Sets of orders judged | Went wrong |
|---|---|---|
| Random sets at every point of 58 lines, the company and the request for support (`chains`, three a point) | 1,548 | 0 |
| A quarter of the pairs of each line's own orders (`own`) | 1,452 | 0 |
| Parts of every ordered pair, for the request for support and for the company (`all`) | 213 | 0 |
| Six months of random orders from each point of one line (`walk`) | 66 | 0 |

The full long part has not been run.

## The long part

`handoff/probes/gate.mts` with `play.txt`, 219 runs. Modes: `own` (every order of a business alone and every pair of them), `all` (every ordered pair of orders), `chains` (random sets in random orders) and `walk` (a year of random orders from every point). It follows 58 of the 60 lines, with the host of a service opened first. By the runs above I reckon up to 20 minutes for a run and about 19 machine hours for them all, 11 of them the 42 `all` runs: cut those first if that is too much. Each mode was started here as `play.txt` calls it, with a small part.

## What it does not reach

- It plays one month after signing, so not the months in which a contribution or an answer to a request for support is paid. `support-consents` holds those.
- The unit tests name the kinds never open at their points (`ELSEWHERE`): the orders of other lines' desks, which the long part gives where the desk has terms of its own.
- In the table and made out nowhere (22 kinds), since each needs a file or a client of its desk: a service desk's `program`, `ndfi`, `abl`, `warehouse`, `interbank`, `delivery` and `receipt`; safe deposit boxes; and `tickets`, `replace`, `close`, `takes`, `clear`, `appointment`, `cover`, `signs`, `stop`, `rule`, `issue`, `contract` and `purchase` of the lines' own desks. Each line's own tests pair those.
- Asked for at every point of all 60 lives and never taken: `cardTransfer`; the common stock orders `market`, `accelerated` and `split`; `disclosure.respond`; `dividend.cancel`; the brokered deposit waiver; the sale of a bank note; an office sold; a partner program changed or ended; a property sold; a title company's further state; treasury `terms`; and the handing on of leases, pools, guaranteed loans and servicing.
- Two lines have no way in for this bank: `integratedPayables` (needs commercial cards at work) and `localAgency` (needs a small place).

## Taken by default

| Taken | The other course |
|---|---|
| The game and its copies are compared by fingerprint, and part by part only where that differs | Compare each part every time, slower and no stricter |
| In a bank's first month orders are given and settings are not: each change there projects the plan again, 28 s for the lot | Give both |
| "Asked for support" is one point, on frozen rates | A whole life of it |

## Checks run (Node 24)

- Passed: `order-gate` (38 tests, 71 s) and `order-gate-alone` (113 tests, 91 s), each with other work on the machine. They run side by side; about a minute and a quarter together, a little over the minute asked for. To shorten them, ask for the pool's transfer at fewer ages.
- Passed: types of `sim`; eslint on the four files.
- Not run: the whole suite, `pnpm verify`, the browser tests.
