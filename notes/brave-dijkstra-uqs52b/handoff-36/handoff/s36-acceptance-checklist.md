# Stage 36 acceptance: frozen checklist (28 December 2026, before any result was read)

Base: phase-9 a1ee70886a06f92788ca44a8d407ffa0b2c9f844 (tree 53f00bdf846c3fc754cdce7c8500abec4afc2594), its six checks passed in run 52327446330. W13 base: the same commit.
Sources: 9.P1 row 36 and its evidence rules (24 §7, 2026-12-18); 23 Phase 9; 12 §§1-7; 22 §§4-6; 26; 19 §§1.7, 6, 10, 11; run-phase.md; STATUS open items.
The record is `docs/spec/phase_9_acceptance.md` (the form of `phase_8_acceptance.md`, shorter). No figure of config is tuned (W8). A miss is recorded as a miss with its cause; a fault is mended only if small and plainly a fault, else it goes to the owner. At most six games on the supplied data for businesses (W8), besides the prescribed diagnostics.

## A. Each line's roadmap evidence
A1 For every line of 12 §3 (42) and every add-on of the catalog: config with its schema, engine, P&L row, KPIs, add-ons, recommendation note, launch modes (Partner, Build, Lift-out, Buy, each present or its reason), exit paths (wind down, sale or its Phase 10 bound, partner conversion or its reason). Read from the running game by an executable test, not from words. No line missing, none counted twice; the ten lines that are the bank's own books or not built (39 merchant banking, 41 BOLI, 42) stated as what they are.
A2 Break-even: for each line with a study, its bands, base case and misses, reproduced now from the command; which curves are within the ranges of 12 and appendix B and which are not, each miss with its cause. **"Break-even curves match spec ranges" (23) is judged line by line; where it does not hold it is an exception for the owner, never waived here.**
A3 Items 9, 10, 32, 39, 52, 75, 89: each study read beside a supplied-data game with that desk or company at work (at most six games in all). Volumes led by a syndications desk reported (10).
A4 Every open item of STATUS: closed with its evidence, or left with why safe, where it lands and how it closes. None without a home.

## B. Cross-book downside, control modes, recovery, long histories
B1 Combined shocks on a group with many lines: storm with run, fraud, recession, consent order, a failed bank, a branch sold, a supplier failed; led, titled and guaranteed loans among them; two insurers in one group. Books tie every month to the cent, each loss once (items 106, 45, 23 read knowingly).
B2 Every line in Manual, Policy and Delegated: what is decided at decision lock, limits bind, digest, log and change list tell it, reserved acts stay the player's, handing over and taking back loses nothing.
B3 Recovery: save and load each month, identical continuation, interrupted write, stale reply, corrupt or older save refused, forecast packet full against bounded at 10, 20, 30 and 50 years (12+ credit years open: item 60).
B4 Long histories: a twenty-year game with a syndications desk against the save and load budgets (15); a led piece that misses a payment by its own draw, held as in the held-piece tests (21); one insurer after another in twenty years (45); a processor that pays its way over ten years (94).
B5 No line active: the standard game's two pins unchanged. Historical replay (both backtests) unchanged.

## C. Screens, accessibility, platform
C1 Every screen of the game and of the businesses, both themes: looked at; keyboard and focus return; AA contrast; cues other than color; tables beside charts; announcements; reduced motion; 200% text (153); three densities.
C2 Recovery on screen: worker stopped, failed save, late reply, Continue pressed at once after Sign (154), committed reload.
C3 The production build: two tours on the supplied data, console clean; bytes, first screen, 75,000-row grid, worker memory measured on Linux and named as such.
C4 Time of Corporate > Structure and Home with companies in debt on the supplied data (146).
C5 What only the owner's machines can show (Windows Edge images, accelerated laptop) is listed with its commands. 8.15.11 covers the inherited backlog alone: Phase 9's own is asked of the owner, not assumed.

## D. Six strategies and matched diagnostics (22 §5)
D1 `--layer operations --markets --strategies`: exit; all 60 years tie (pretax less tax to net, provision to charge-offs plus reserve change); all six alive; table as in Phase 8 with Phase 8's figures beside; each change since Phase 8 named by cause.
D2 Volume, pairs, profitability (22 §§3.2, 5.1, 5.2), history profiles (four) and the group example: exits, row counts, endings (removal, failure, partial years) counted.
D3 The strategies stay distinguishable and none is best at everything; year-five ROA beside 22 §5's reference.
## E. Industry panel (22 §4)
E1 `--layer failures --markets --seeds 30 --years 20 --earnings --detail`, whole, one run: exit 0, 600 H5 and 600 Capital rows, every seed reconciled (opening banks less closures = open; failures by year = the list; cost).
E2 Held gates (regulation/resolution.json, industry/costs.json): quiet years at most 6 failures on average; mild and moderate recessions at most 50 in the worst year; sizes within 5 points of efficiency as filed. Ranges (margin 2.5-4.2%, ROA -0.5-1.5%) are shown, every year outside named with its cause.
E3 Consolidation, concentration (median county HHI), dispersion of rates paid, credit cycles; the five largest fee earners of each size group (item 4 stays closed); outliers named by seed and year; placements, fund cost. Phase 8's panel beside it.
## S. Speed (items 6, 26, 120)
S1 `pnpm verify --acceptance` holds the standard game to 1,500 ms mean month, 3,000 slowest quarter-end, 150 forecast, 300 preview, 40 MB. On this machine the first part's commit gives 1,209 / 1,924 / 210 / 275 / 27.3 MB: the forecast is over. It is made faster with every result the same to the last bit; no budget, no detail and no check goes.
S2 W13 against a1ee7088, three pairs alternating, machine idle: neither median 20% slower.
S3 The nine-line bank measured; the owner is asked how the acceptance should speak of it (9.34.94).
## F. Consolidation
F1 `phase_9_acceptance.md`: requirements and evidence, exceptions, what is owed and to whom. STATUS (row 36, handoff, items), OWNER_DECISIONS 9.36.24 on, one log entry of 80 lines at most, README evidence.
F2 One full review by fresh reviewers; two correction rounds at most.
F3 The strict chain once on the reviewed tree (`VITEST_MAX_WORKERS=2 pnpm verify --acceptance`, by the owner's 9.32.41 on GitHub in parts with everything timed here); lists against passes, each once; `--planning --profitability --span trailing --checkpoints`.
F4 One commit "Phase 9, Stage 36 correction: ..." on phase-9, six official checks, counts read, `reconcile`, stop.
