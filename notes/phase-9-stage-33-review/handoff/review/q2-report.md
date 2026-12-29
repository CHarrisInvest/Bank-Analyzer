# Stage 33, q2: who relies on whom, lifecycle, saves, forecasts, off = base, tests

Candidate tree d41fdb67. Copies, scripts and outputs are in `s33/q2/`. Nothing else was changed; my copies were put back after the deliberate errors.

**Verdict: FAIL for this part.** Four findings. All are small to mend and none corrupts a book. I call them blocking only because the brief's words fit ("incomplete, untested or incorrect against the checklist"); the size of each is stated.

## Blocking

### 1. The register leaves out a company that signed terms name (D1, M11, D2)
- **Where:** `shocks/companies.ts`, `NAMED`: agency, limitedAgency, localAgency and protection read `agency.carrier` only. `agency.alternate.carrier` is also in the signed terms and is really used (`agency.ts` 13-20).
- **Shown** (`alt.mts`): the project's own worked agency places $37,500 with `first` and $12,500 with `second` in the month. The register lists `first` alone. When the draw of `second` comes up, nothing happens and placing goes on.
- **How often:** every agency with a second appointment. The missing draw is 1% a year. Such a company could also be another line's and fail there while this one goes on using it; I reason that from the code and did not play it.
- **Not said anywhere:** the handoff excludes only successors named in a run-off. The test "reads each company a line's own terms name" does not include it.
- **Mend:** put it in the register and decide what its failure stops, or leave it out by a logged decision with the reason. The same decision should say whether the whole line stops when `first` fails and an alternate stands, as it does now.

### 2. A failure that cost the bank nothing can be deleted from a save (F5)
- **Where:** `shocks-validation.ts` 162-172. A missing row is noticed only through the bank's journal, and a company that only affiliates name costs the bank 0 and has no entry.
- **Shown** (`alt.mts`): `first` fails for three months. With `shocks` removed the save loads, and the agency places $50,000 the next month where the true game places nothing. A changed cost or end is refused.
- **How often:** only in an altered save, but for every company that affiliates alone name (agency, title, processing, insurer, cdcCompany and others). No true game is harmed.
- **Mend:** for each company of a line in force since before the month, ask its draw for the months that can still last, and require the row. Months on a given economy need a mark for suppliers too: `given` marks storms only.

### 3. A merchant line stops in the month of the failure itself, a month early
- **Where:** `lifecycle.ts` 401. `recheck` asks about the month to come (`+ 1`), and it runs in `regulatoryCalendar` as well as at the close. A failure is recorded just before, in `macro`, so the line is suspended before the month's markets clear, and `clearing.ts` (compete) then gives it nothing.
- **Against:** `interrupted.ts`, `disasters.ts` and the handoff ("down from the month after"), the config's one to three months, and the test title "suspended at the close of the month".
- **Shown** (`merch.mts merchant`): a one-month failure in month 20. That month: revenue $0 against $10,568.05 in the twin, 0 won against 17.5. So it is out two months, not one, before a restart is possible.
- **Which lines:** merchant played; merchantSub and merchantCompany share the code. Sponsor bank, fund finance, asset-based and warehouse are suspended just as early, but the figures I compared for that month were the same as the twin's. By the code a storm that shuts the head office does the same; not played.
- **How often:** 1% a year (the core's provider) for a bank with a merchant line.
- **Mend:** let the early check ask about the month under way, and only the close about the next.

### 4. That a failure stops a line is untested for most lines (D2, D4, lesson 25)
- I put `incidents.tail` back in place of the new rule (or took the new rule out) in one desk at a time and ran `shocks-suppliers`, `-lines`, `-table` and `-together`. **13 of 13 errors passed**; a control in the agency was caught.
- Passed: mortgage, SBA, swaps, securitization, underwriters, insurer, title, community, syndications, trust, wealth, treasury, and the merchant check in `lifecycle.ts`. List: `mine.json`; results: `mut0.out`, `mut1.out`.
- GitHub's 85 errors contain none of these. The `failing.mts` play looks for throws and does not ask that a line stopped. I did not run the older test files against these errors.
- **The rule works** wherever I played it (below). What is missing is the test.
- **Mend:** more rows in the table of `shocks-lines.test.ts`; its shape already fits.

## Not blocking
- **The 77 failures on GitHub.** I take the coordinator's ruling: no finding. But they are not all moved figures. The report names 76, and **38 are asset-based lending** (`abl` 21, `abl-corrections` 17). Many of those stop at "Missing abl evidence" or a refused order because the bank cannot fund its opening, so they test nothing now. New figures will not mend them; their opening cash must change, and that is a change to a fixture (G4) the owner's leave should name. Four in `syndication-reconciliation` have lost a third credit that the game was built to have.
- **Handoff, default 1** says six kinds of line ask for a restart. Many more do: dealers, investment bank, insurer, title and settlement, community, syndications, swaps and, by the code, securitization. Correct it before it goes into the records.
- **Equipment** in `shocks-lines.test.ts`: `served: () => 1`, so "goes on with what it has" is not tested there.

## Inherited, not this stage's, for the owner
On the supplied data a new $30M bank in California stops at month 11: "loans kept one by one are 86739865 cents of a construction_1to4 cohort that has 7228322 paying". **Stage 32's tree does exactly the same.** It may be the construction-loan fault Stage 34 is said to have mended; I did not check. To repeat: `supplied.mts <tree> off 12` (seed `Q2-OFF`), one seed of the two I tried.

## Checked and right
- **Join:** in the six files that both sides changed, only the interruption reads, the outage argument and the save, growth and engine-parts lines were replaced. Nothing of Stage 32's corrections is lost.
- **Off = base**, both switches off: same hashes for three seeds of 60 months on a stormy coast, a group with insurer and agency for 36 months, and 10 months on the supplied data; the forecasts among them are the same too.
- **Given economy**, shocks on, supplied data, 10 months: same as Stage 32 once the marks of set-aside months are taken off.
- **Lines** (`lines.mts`, `lines2.mts`): 18 kinds of line in working order (and fund finance as it opens), each company they name and the core failing by the seed's draw; then every month until two after its return, with renew, restart, cancel, run-off and convert, each played on, saved, loaded and forecast. 0 bad. Refused while down: restart. Accepted after: restart.
- **Launching:** the core failing in each of 14 and 16 months from signing on (review, building, expired, in force). 0 bad.
- **Shared:** one clearing company of four lines, bank and affiliates: one row, one cost, those four stopped, the fifth not.
- **Saves** (`mix.mts`): 12 seeds of 48 months with storms, failures at 50% a year, given months and relocations: 576 saves, none refused; 68 failures, 6 repeats, 5 relocations of the main office ordered while shut. It can only move within its county.
- **Streams:** each draw hangs on the name and month alone.
- **Speed:** supplied data, shocks off: month 667 and 670 ms against 642 and 727; forecast 319 and 300 against 321 and 314. The nation's table costs 36 to 79 ms once for each calendar month, in the first year only.

## Not covered
- Specific orders of each desk beside a failure; only the five general ones were given.
- A failure that begins when a line is already in run-off or for sale. For asset-based and sponsor-bank lines, orders and saves: only GitHub's play.
- Leasing, networking, trust, wealth, cards, treasury, SBA, servicing and securitization were not played by me; GitHub played most of them.
- The free game with shocks on, on the supplied data (W8), its speed, the severe recession and the two backtests run whole, and the browser.
