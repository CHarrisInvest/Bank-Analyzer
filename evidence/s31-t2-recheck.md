# t2: recheck of Stage 31's correction round 2
Candidate `side/w31j`, tree e418c63a. Not edited. Limited to the fixes and what they touch. Scripts and logs: `s31/t2r/`.

**VERDICT: PASS.** The blocking finding F1 is mended. Two small findings, neither blocking.

## The five Pacific places
| Looked at | Result |
|---|---|
| Each of the five through a whole life (`five.mts`): office first (MP, FM, PW) or company first (AS, MH); licensed; worked in (all the bank's lending then counts); the branch closed (MP, MH), sold (AS, PW) or moved (FM); company wound down; a second company opened. Saved, loaded and forecast from the packet every month | 5 lives, 0 bad |
| The same from a bank whose home is Guam, with an office in MP | 1 life, 0 bad |
| Random orders and offices in three counties, the second state MP (`mkt.mts`, 2 games), saved and loaded after each order and month | 0 bad |
All on the invented three-county data, relabelled. No title company was played on the supplied data.

**Are a bank's counties only ever added to? Yes.** `guest.counties` is changed in one line, `addCounty` (`markets/guest.ts:100`). A closed, sold or moved office changes the counts in its county and leaves the county in the list; played above, the company kept the place each time. The one other caller, the look ahead at a county not yet entered (`loop.ts:661`, `:667`), works on a copy.

## Saves that name another place
Tried with ZZ, NV, "zz" and "MPX" in: the company's places, one month's places, the states worked in, a license, a license with its order, an order alone, a pending order, the home in the terms and in the case; then in every place at once, and one place renamed everywhere.
- **Company at work or winding down to its end: every one refused.** So is a license not yet answered (`lic.mts`).
- **R1, not blocking. Company already closed: an invented place still loads** in three ways: added to its places, added to every month too, or a real one renamed everywhere. `elsewhere` (`title-company.ts:109`) skips a company with `completed` set, so nothing asks the bank's counties. Before this round ZZ was refused here by the table and NV loaded. The paper's sentence that `elsewhere` stops an invented place is therefore not true of a closed company. Only an altered save can have it, never one the game wrote; the company takes no more orders and works nowhere, so no money or right comes of it. Mend, not tried: for a closed company ask that its places be among the states of the bank's counties.

## The new tests
I took out each rule alone, in a copy, and ran the test file meant for it (`mut.json`, `mut.log`): **15 of 16 are caught, each by its own test.** All eleven of my earlier survivors are among them. "Takes a refusal" now fails when the six-month wait is taken out: its state refuses by the game's own draw, while the company is at work with cash for the fee.
- **R2, not blocking. No test holds that a license names a place of the bank's** (`!known(x.state)`, `:372`). With it out, `title-company-beside.test.ts` passes. The code is right: a waiting license renamed to ZZ or TX is refused. One more line in "refuses a save that names a place" would hold it.

**The line that stays** (`:153`, no terms beside a signed restart or runoff). The reason given is right: a runoff drops what was signed for the company, so later terms would be taken and never carried out. The test holds it beside a runoff.

## Nothing else moved
Engine source changed in three files only: `title-company.ts` (places; one name, `known`, became `enough`), `profit.ts` (a partner's people) and `selectors.ts` (guidance). My F4 is answered: the guidance now says the company stays run by hand, and a test plays both orders of signing. My F3 (a batch of capital over what the owner has free) is as it was; it was not blocking. `owned-company-bills.test.ts` is the main tree's.

## Not covered
The study and a partner's people in the accounts, beyond the test that holds them (t1). GitHub's run for this tree: `suite-n.log` was still empty when I finished, so its result is not counted here.

**PASS**
