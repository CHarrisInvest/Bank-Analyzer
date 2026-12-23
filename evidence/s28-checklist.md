# Phase 9 Stage 28 — Capital markets (catalog IDs 32–33) — frozen checklist

Frozen 2026-12-23 before implementation. Stage base 5baa460491b7961dcd92d01a2ea6bdc185e86c17 (Stage 27 with its
correction; push run 51398012461, six jobs passed, consolidation 158815217523). Original inventory of denovo, the
checks workflow, docs/spec and the runner: git ls-tree SHA-256 3b9269fd4e535b1c3f4559cd62e8ef270570407d11a59f651fb0e8d9438a7e35.
Authority: the owner's /run-phase 9 of 23 December 2026 under the approval of 21 December 2026. Internal units A, B, C
run one after another; one commit, one chain, one re-pin at most, two correction rounds at most for the whole stage.

Sources: 24 §7 9.P1 common contract, row 28, "Evidence required"; 12 §§1–7 (table rows 32 and 33, §4.6); appendix A
(BusinessLine, §3); appendix B §§5, 6, 9.1 (IB analyst $150K, associate $200K, MD $500K; muni yield ratio 65–80%;
IG A +90, BBB +130; stress widens spreads 1.5–3×); 03; 04; 06 (trading at fair value); 10 §§4.3, 7, 13–14 (CBLR 5%
trading test, FHC, Volcker, Reg W); 17 (municipal interest, TEFRA); 26 §§1–2, 4–6, 8, 10; OWNER_DECISIONS 9.P1a–f,
W1–W14, 5.9.14, 6.1.4–5, 9.2.x, 9.3.x, 9.17.1–20, 9.25.x, 9.26.x, 9.27.x; CLAUDE §§2, 4–6, 8–9.

Units and tolerances (inherited): player books integer cents, exact; AI |diff| < $1; shares ±1e-9; replay bit-identical;
annual decimal rates; W13 either median of medians ≥20% slower fails; stage allowance 1.5× of 1,500 / 3,000 / 150 / 300 ms;
save ≤ 40,000,000 bytes. Where the specs are silent on a figure, a justified W8 figure and band is written in config
before any result is seen, never tuned after; misses are kept and explained. Advice ($5B, $10B) is never a lock or target.

## A. Municipal dealer (ID 33) — unit A
| ID | Requirement | Evidence |
|---|---|---|
| A1 | Two scopes: the bank's own dealer department and a BHC nonbank subsidiary. Municipal securities dealer registration is a legal gate with cost and delay, separate from launch time; last blocked and first effective turn; no FHC needed | Authority and timing tests for both entities |
| A2 | Bank-eligible issues only: GO, and revenue issues only where the law allows (state the condition and test both sides). Anything else (corporate, equity, other revenue) is refused in every mode, at order and at settlement | Boundary and refusal tests |
| A3 | Registration apart from ID 32: neither line grants the other's powers; one line lost or suspended leaves the other as it was | Cross-line authority tests |
| A4 | Underwriting settles at 11a: spread earned once, sold bonds pass through, unsold bonds stay as the underwriter's inventory at fair value, on the books of the entity that signed, funded by actual cash | Hand journal to the cent vs postings and ending balances |
| A5 | Fees and commissions at RI/HI 5.d.(2); trading inventory at RC/HC 5; interest and its tax exemption by the municipal rules there are | Report lines and tax tests |

## B. FHC dealer, placement and advice (ID 32) — unit B
| ID | Requirement | Evidence |
|---|---|---|
| B1 | FHC subsidiary with broker-dealer registration (FINRA, six months), net capital and shareholder/board FHC-activity veto. All-securities underwriting is refused without the FHC, with a BHC only, and when FHC standing, membership or net capital is lost; existing commitments are still settled | Authority, veto, cure tests |
| B2 | Three mandates apart: all-securities underwriting (firm commitment, inventory), debt private placement (agency, no inventory, no loan at the bank), M&A advice (1–3% of middle-market deal value, 12 §4.6, no capital at risk) | One hand example each, compared with postings |
| B3 | Net capital: open commitments and inventory haircuts deducted before a commitment; accept at the limit, refuse one cent over | Boundary test at the cent |
| B4 | Issuer boundaries. Clients are invented issuers. A client's deal never issues, retires or buys anything for the player or its group; the group's own issues are refused as mandates; no affiliate sale of underwritten securities to the player's bank (Reg W 23A/23B) | Corporate state, instruments, register and acquisitions identical with and without client deals; refusals |
| B5 | One owner of each fee and exposure across IDs 20 (syndications), 27 (own dealer) and 32–33: no second agent fee, team, client or loan demand | Duplicate checks |

## C. Loss, fixed team and the cycle — unit C
| ID | Requirement | Evidence |
|---|---|---|
| C1 | Dry and booming markets contrasted: mandates, volumes, prices and revenue from equity prices, credit spreads and growth, lumpy and seeded | Same bank in both states, with a no-mandate quarter |
| C2 | Inventory loss: unsold positions lose when rates or spreads rise, are marked once, reach earnings, capital, RWA, the CBLR trading test, liquidity and rate positions (NII/EVE), and are sold or written down to zero | Shock tests with independent price arithmetic |
| C3 | Fixed team floor: minimum team (MD, associate, analysts at appendix B §9.1 pay) paid with no mandate; payout, overload and queue | No-activity and overload tests |
| C4 | Break-even and sustained payback, fully allocated, low/base/high price, volume and stress, all crossings, both lines, below the advised size too; checked against frozen bands by arithmetic that does not call the engine's formulas | Study in CLI and README |

## D. Common contract (both lines; unit in brackets)
| ID | Requirement |
|---|---|
| D1 | Versioned JSON, strict Zod, registered family, state, decisions, events, selectors, projection, pnpm sim:run evidence (--capital-markets-example), focused unit, property and integration tests; no screens [A, B, C] |
| D2 | Month order: lock on prior information, clear before booking, costs at 9–11, settle at 11a before funding, tax, close, capital and failure; late orders refused; pre-action and funded pro formas [A, B] |
| D3 | Routes Partner, Build, Lift-out tested; Buy a proposal only (9.P1a); unavailable combinations explained; six turns new, three partner, plus reviews; refusal, cancellation, expiry, suspension, restart; separate funding, capacity, readiness [A, B] |
| D4 | No activity, normal, overload, adverse, exit. Wind-down stops intake, pays severance and termination once, sells or runs off inventory to zero, settles open commitments; sale and partner conversion valued; no buyer; no early proceeds [C] |
| D5 | Month, quarter, year to date and trailing line and entity views tie to statements, cash, equity, tax, RC/RI, HC/HI, Treasury and eliminations; no plug; ROE, RAROC vs cost of equity [B, C] |
| D6 | Manual, Policy and Delegated at lock, inside limits, with cause and effect in the change list; automation signs no launch, exit, partner or other reserved act; each firm commitment lies inside bounds the player set [A, B] |
| D7 | Forecast by the same engine: no new random mandate and no invented authority; what is held goes on; worker parity; active runs; no mutation [C] |
| D8 | Save layout and rule versions raised, no migration; reject stale, corrupt and altered books; interrupted and duplicate orders; reload with identical continuation; full and bounded packets; long histories do not grow without need [A, B, C] |

## E. Integrity
| ID | Requirement |
|---|---|
| E1 | CLAUDE §5 invariants every tick; no Math.random, Date.now, Math.pow/exp/log or ** in packages/sim/src; config not constants; no bank name in config; invented issuers by label and number |
| E2 | With neither line open, the default game is unchanged apart from explained empty accounts: ordered 24/120 e5b95f701d1799dd / d4e85be4d48a7fac, the save and economy-game pins, 9,215,924.10 net income over ten years, 383,685,392.32 assets, 37,715,924.10 CET1. Removing the new empty accounts returns every old hash before any re-pin |
| E3 | The 38 inherited sim:run examples byte for byte, or only explained empty rows |
| E4 | No existing test, fixture, snapshot, pin, budget, timeout or spec requirement changed to pass. The one version assertion in treasury-policies.test.ts is the expected edit |
| E5 | Volcker (10 §14): inventory comes only of underwriting for clients; no proprietary position can be opened |
| E6 | CBLR 5% trading test counts the new inventory (9.P1c, 6.1.5) |
| E7 | Loans are bought and sold only through the locked plans of loan-mandates.ts and loan-attempt.ts (Stage 27); this stage trades none |
| E8 | Reserved for the owner: CLAUDE §2.9, W6, entity-loss pooling, material policy or scope. Stop and report |

## F. Due open items
STATUS items 8 (four Phase 8 corrections stay green), 6 (Batch A and outlook-fan times on GitHub) and 26 (the month's
time, about 700 ms left) are checked this stage. 9.P1c's trading test is due as E6. All others are carried with their
destinations: 2, 3, 7 owner; 4, 10, 16, 27 Stage 34; 13, 23, 25 Stage 35; 9, 15, 21, 23, 26 Stage 36; 14 Phase 10;
5, 9, 10, 15, 19, 28, 29 Phase 12.

## G. Coordinator gates after whole-stage PASS
W13 three alternating pairs of pnpm sim:run --months 120 --budgets --strict; one VITEST_MAX_WORKERS=2 pnpm verify;
fresh discovery and partitions --local; pnpm sim:run --months 120 --industry --planning --profitability --span trailing
--checkpoints; one commit "Phase 9, Stage 28: Capital markets"; atomic publish; push run by exact SHA, six jobs,
exactly-once check. Agents play no game on the supplied data (W8: six for the stage, the coordinator's).
