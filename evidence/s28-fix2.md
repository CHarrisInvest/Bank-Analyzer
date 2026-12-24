# Correction round 2 of 2 (the last) — whole stage, on /home/user/Bank-Analyzer

From `rW2-report.md` (records):
1. BLOCKING. The fully allocated study result, by revenue and by risk weight, beside the desk's own costs, in `denovo/README.md`, the log entry and STATUS item 32: break-evens, paybacks, funded paybacks and
   the base case, for the municipal desk and the investment bank. Say plainly that a subsidiary carries no shared costs and why (9.17.9), so its own-cost result is its allocated one. Take every
   figure from a run of `pnpm sim:run --capital-markets-example` (or the study file) of your own and check each by a second route. The CLI prints them already; if any that C4 asks for is not printed, add it.
2. README: "within one team's reach": say what is counted, and how many cases the market brings enough clients for (88 of 486; 123 of 486). 3. "About 24 a year" → 20, 16 or 11 by the share left unsold.
4. OWNER_DECISIONS 9.28.4: only the registration is the owner's; borrowing and paying out earnings are "taken by default", in a row of their own or plainly marked.
6. "Four pinned games" → two games at two dates; correct "$1.1M each" and "a quarter more a deal". Then read every other sentence of the README section, the log entry, decisions 9.28.x, items 30–34 and the
   handoff once more against its source: this is the last round.
Do not touch what 5 names: the coordinator settles those rows.
From `rW1-report.md` (engine):
1. A desk converted after its agreement was renewed must carry the renewed expiry to the partner's application. Fix it for this stage's three lines, with a test for a bank desk and a subsidiary, saves
   included. The same fault in syndications and swaps is inherited: do not change them; add them to STATUS item 30 with the sequence.
2. Tests that kill the four surviving breaks (delegated pace; bank risk weight counted twice in the management accounts; an advance in a month that pays a quarter's tax; the cut of history in packets).
3. The group capital test weighs a not-yet-settled subsidiary's shares at their own class (300%), at both places, with a test at the cent. First confirm the finding; if it is wrong, say why and leave the code.
4. Add to STATUS (item 13 or 25, Stage 35): the guidance texts in `selectors.ts` repeat config figures and should read them.
Then: is there anything of the same kind elsewhere in this stage? Look, and fix it within this stage's lines.
Limits: no config figure, no inherited test, no CLAUDE.md, no `.claude/`, no pins.
Verify: eslint, every typecheck, the full Vitest suite in two parts side by side, the 38 examples against `cli-base`, the four golden hashes unchanged from the current pins, random play of 200 bank-months
with saves and packets, and the example command twice.
