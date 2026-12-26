# Unit E6: equipment leasing and securitization (paths under denovo/)
Built for the five lines. No month, saved field, `SAVE_VERSION`, pin, saved sentence or digested file changed.

## Built
- **Leasing** (`equipment`, `leasing`, `leasingCompany`): what it signs (size, length, worth at the end, option, dealer with share and end), room and people, leases by the year they end with what is counted on then, figures (yield, time used, turned away, disputed, won or lost at the ends, losses), break-even, how it works.
- **Securitization** (`securitization`, `securitizationOffice`): trustee, rating agency, backup servicer, room; each issue with its three notes (owed, kept, rate, price) and last month's payments passed down as a table; figures; how it works.
- Launch: the plain form carries every term of these lines. Words in `packages/config/data/ui/families/pools.json`.

| Order (both desks take one a month, `MonthOrder`) | Refused when | Held by |
|---|---|---|
| issue: kind of loan, lots by credit and quarter with what may go in and why the rest may not, part of each, safest and middle notes, kept part, highest rate, lowest rating, sell or borrow, who collects | loans not free, too weak, signed already, home loans kept to collect without a servicing business | sim, web, browser |
| policy: who decides, room, review, one month by hand | winding down, an order signed | web |
| successor (collecting) | not winding down, none left, done already | sim, browser |
| renew | the link to Partnerships (C2) | theirs |
| lease policy: time, second look, more time for late users | not at work | web, browser |
| lease successor | not winding down, no leases, bills unpaid | sim |

- **Before signing**, the coming month is played on a copy: rating, notes bought, paid, cost, gain or loss, whether capital is freed; or why it would fail and that the lawyers and the rating cost $600,000 all the same.

## Engine (reads only)
- `leases-view.ts`, `pools-view.ts`; `familyView` answers for the five lines. Reasons: `leaseBar`, `trustBar`, and one in `loop.ts` for loans sold whole and in an issue in one month. 480 random orders, 240 to each desk over ten months, by this engine and the base's: same answers, codes and hashes, and a reason each time (the base gave none).
- Income and costs of each page agree with the line's accounts to within two cents: leases, an issue as it is sold, one as a loan, and the month after (test).

## Choices by default (the other course)
- What investors would take (`bid`) is an outside fact: the form hands the game its own market size, which the game then holds down itself (let the player type it).
- Proposed: 80% safest and 12% middle notes, half of each lot, one point over what investors ask now. First judgments in the family's file.
- A successor has to take what is behind, wherever anything is: no tick for it, a sentence.
- The rule never signs an issue, as the game has it; the page says so.

## Found
- **An issue on a small bank loses money at once**: about $1 million of costs whatever its size. On the browser's bank, $9.1 million of loans lose $1.5 million in a year. The page tells it before signing. Inherited, not changed.

## Existing tests changed
None in what they assert. `business-games.ts` gains `lessor`, with a row.

## Checks
- Vitest: family-pools 8, pools 13, equipment, securitization, lease-corrections, business-refusals, withdraw-lines, withdraw-kept, business-games, config: pass. Two of these tests ran past their 20 seconds with three jobs beside them; alone all pass, and lease-corrections is as fast as on the base commit. Playwright: pools (2 new): pass. Types of config, sim, web and eslint: clean.
- Looked at: securitization dark at 1440, light at 1280 with an issue out, 200% text; leasing light at 1440.
- Not run: whole suites, `pnpm verify`, save and economy-game, visual, deliberate errors, long random play.
- The invented counties have nobody who leases: leases are shown by unit tests only. The three companies' pages were not opened in the browser.

## Records needed
OWNER_DECISIONS rows for the choices; the design log. Committed screenshots: none beyond A1's.
Left: nothing of the unit.
