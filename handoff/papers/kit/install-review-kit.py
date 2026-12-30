# ============================================================
# DE NOVO PHASE 9 REVIEW — REPRODUCTION AND EVIDENCE KIT
# ============================================================
#
# Repository: CHarrisInvest/Bank-Analyzer
# Branch: de-novo
# Reviewed commit: d3b981534f159f913da9b4753aaa81cb1cab0c4e
# Data release: 2026-06-30-ba8e91da0b
#
# ORIGINAL ARCHIVE
#
# /workspace/De-Novo-Review-Evidence.zip
#
# Original archive SHA-256:
# 555fa090f6a3f60862f6497999a81fca0035811d29936eff7268decb22f05524
#
# The original archive contains 25 files:
#
#   Review.md
#   README.md
#   11 result logs
#   11 diagnostic scripts
#   1 Vitest file containing five regression tests
#
# This plain-text reproduction contains every executable file.
# The original review has been provided separately.
# Historical results are recorded below in condensed form.
#
# ============================================================
# INSTRUCTIONS FOR THE IMPLEMENTING AGENT
# ============================================================
#
# Save this entire snippet as install-review-kit.py.
#
# Run it from the denovo directory of a disposable checkout:
#
# python3 install-review-kit.py
#
# The installer creates the original diagnostic scripts and
# regression tests using their project-relative file paths.
#
# It does not modify production simulation files, install
# dependencies, execute tests or overwrite different files.
#
# Each file has an eight-character SHA-256 prefix from the
# original archive to help identify transcription problems.
#
# Use the reviewed commit when establishing the baseline.
# When testing fixes, apply the same checks to the corrected
# working tree.
#
# Environment used during the original review:
#
# Node 24.22.3
# pnpm 11.25.0
# Project-pinned pnpm 12.26.0
# Vitest 5.1.2
# Chromium 156.0.8078.79
# Linux
#
# Use locked project dependencies.
#
# pnpm install --frozen-lockfile
#
# ------------------------------------------------------------
# ENGINE REPRODUCTION COMMANDS
# ------------------------------------------------------------
#
# node --import tsx review-probes/mbs-repro.mts
#
# pnpm exec vitest run packages/sim/test/review-finance.test.ts --testTimeout=120000
#
# node --import tsx review-probes/biz-restart.mts
# node --import tsx review-probes/mechanics.ts
# node --import tsx review-probes/funding-mechanics.ts
# node --import tsx review-probes/biz-waterfall-ui.mts
# node --import tsx review-probes/biz-company.mts
# node --import tsx review-probes/biz-costs.mts
# node --import tsx review-probes/offset-repro.ts
# node --import tsx review-probes/biz-pairs.mts
#
# The five Vitest checks assert desired behavior.
# All five are expected to fail at the reviewed commit.
#
# The other scripts print observations. They can return a
# successful process exit code even when demonstrating a defect.
# Inspect their output.
#
# Raw simulation and journal values are generally integer cents.
# Some engine view and reporting functions return dollars.
#
# ------------------------------------------------------------
# FINDING TO TEST MAPPING
# ------------------------------------------------------------
#
# 1.1       mbs-repro.mts
# 1.2       biz-restart.mts
# 1.3       review-finance.test.ts, tests 1 and 2
# 2.1       mechanics.ts
# 2.2       mechanics.ts
# 2.3       funding-mechanics.ts
# 2.4       funding-mechanics.ts
# 2.5       funding-mechanics.ts
# 3.1       biz-waterfall-ui.mts
# 3.2       review-finance.test.ts, test 4
# 3.3       review-finance.test.ts, test 3
# 3.4       review-finance.test.ts, test 5
# 3.5       biz-company.mts
# 3.6       biz-costs.mts
# 3.7       Source inspection in original review
# 3.8       Source inspection and existing capital tests
# 3.9       offset-repro.ts
# 4.1       browser.py tabs
# 4.2       browser.py csp and policy.py
# 4.3       browser.py map
# 4.4       Source inspection and existing client tests
# 4.5       Source inspection and existing memory measurements
#
# Additional controls:
#
# biz-pairs.mts   18 accepted combinations of card decisions
# browser.py real Production browser smoke and save round trip
#
# ------------------------------------------------------------
# BROWSER REPRODUCTION COMMANDS
# ------------------------------------------------------------
#
# Requires Python with Playwright and a Chromium executable.
#
# Start a local production build:
#
# pnpm web:build
# pnpm --filter @denovo/web exec vite preview
#
# In a second terminal, from denovo:
#
# python3 review-probes/browser.py real
# python3 review-probes/browser.py tabs
# python3 review-probes/browser.py map
# python3 review-probes/browser.py csp
# python3 review-probes/policy.py
#
# Default URL:
# http://localhost:4173/game/de-novo/
#
# Default browser:
# /usr/bin/chromium
#
# Environment variable overrides:
#
# DENOVO_REVIEW_URL
# DENOVO_REVIEW_BROWSER
#
# Use a local build only.
#
# Browser probes use separate temporary profiles with WebGL
# disabled.
#
# Run browser.py real before policy.py. The real run generates
# review-probes/review-test-bank.denovo, which is used by the
# policy test. This disposable test save is overwritten on
# subsequent real runs.
#
# The tabs test reports slot ID, month index, state hash and
# byte size from IndexedDB.
#
# The map test interrupts one asset request and retries within
# the same document.
#
# The policy test applies a restrictive worker policy locally
# and observes policy violations during import.
#
# The csp founding test is expected to time out on affected
# builds. The original test waited 90 seconds. The packaged
# script allows 120 seconds.
#
# These scripts use diagnostic waits. Inspect the output before
# attributing a timeout to a simulation defect.
#
# Only shipped game assets are needed. The original evidence
# kit contains no personal browser profile, database or binary
# save.
#
# ============================================================
# ARCHIVED RESULTS AND EXPECTED BASELINE
# ============================================================
#
# RESULTS/MBs-RESULT.TXT — FINDING 1.1
#
# Bank name: Ladder Bank
# Seed: DE-NOVO
# Style: handsOn
# State: CA
# County index: 205
# County: Los Angeles County
# County deposits: 1017811375623.214
# Common stock: 300000000 cents
# Surplus: 2700000000 cents
# Preopening costs: 150000000 cents
# Business model: consumer
# Charter: stateNonmember
# Volatility: historical
# Data version: 2026-06-30-ba8e91da0b
# Security class index: 3
#
# Month 1:
# [ [ 'agency_mbs_30', 18030000, 'afs' ] ]
#
# Month 2:
# [ [ 'agency_mbs_30', 17993900.52, 'htm' ] ]
#
# Bank check:
# Ladder Bank: -2.384185791015625e-7 cents of agency_mbs_30
# are recorded as bought where 0 are held
#
# Save size: 24970105 bytes
#
# Load failure:
# the save does not tie out: Ladder Bank:
# -2.384185791015625e-7 cents of agency_mbs_30 are recorded
# as bought where 0 are held
#
# Forecast failure:
# the save does not tie out: Ladder Bank:
# -2.384185791015625e-7 cents of agency_mbs_30 are recorded
# as bought where 0 are held
#
# Reproduction verification:
# Fresh rerun matched the archived output byte for byte.
#
# ------------------------------------------------------------
# RESULTS/CHECKED.TXT — FIVE FINANCE REGRESSIONS
# ------------------------------------------------------------
#
# Original Vitest run:
# 1 failed test file
# 5 failed tests
# Duration 62.15 seconds
#
# Fresh verification of portable test file:
# 1 failed test file
# 5 failed tests
# Duration 48.90 seconds
#
# All original observed failure values reproduced.
#
# TEST 1 — Accepted response to support request
#
# Second command returned:
# {"ok":true,"issues":[]}
#
# Expected failures object:
# {}
#
# Actual failures object:
# {
#   "advance": "Error: Missing or stale board consent for support",
#   "forecast": "Error: Missing or stale board consent for support",
#   "load": "SaveError: Invalid board minutes, mandate, annual plan or CEO status"
# }
#
# TEST 2 — Contribution mandate and charter filing
#
# Expected withdrawn: false
# Actual withdrawn: true
#
# TEST 3 — Purchased loan resale
#
# Expected investing cash flow difference: 2006599 cents
# Actual investing cash flow difference: 0 cents
#
# TEST 4 — Leasing subsidiary credit schedule
#
# Fields:
# allowance, provision, chargedOff, netChargeOffsDifference
#
# Expected:
# [148513, 20975, 5360, 5360]
#
# Actual:
# [0, 0, 0, 0]
#
# TEST 5 — Parent double leverage
#
# Expected: 0.9773980498429357
# Actual:   0.9740100379031464
#
# The original run used a separate test directory with absolute
# imports. The portable version below uses project-relative
# imports and locates the contribution minute by its terms.
# The portable version was independently rerun and reproduced
# all five failures.
#
# ------------------------------------------------------------
# RESULTS/PROBES.LOG — FUNDING MECHANICS
# ------------------------------------------------------------
#
# fundingCalls result:
#
# {
#   join: false,
#   network: false,
#   advance: 100000000,
#   certificates: 100000000,
#   certificateMonths: 4,
#   why: 'liquidity'
# }
#
# Survival shortfall at 30 days: 100000000 cents
# Survival shortfall at 90 days: 0 cents
#
# Lending result:
# { capacity: 500000000, held: 'liquidity' }
#
# ------------------------------------------------------------
# RESULTS/PROBES.LOG — TREASURY TRADES
# ------------------------------------------------------------
#
# First scenario
#
# Opening cash after first close: 27525667.95
# Purchase submission: accepted
# Cash after purchases: 17655057.43
#
# Positions:
# ust_note AFS 9000000
# ust_note HTM 1000000
#
# HTM sale submission: accepted
# Ending cash: 27925135.48
# Remaining positions: []
#
# Securities reclassified: 1000000
# Securities sold: 10002426.15
#
# Expected remaining par: 9000000
# Actual remaining par: 0
#
# Second scenario
#
# Opening cash after first close: 27525667.95
# AFS purchase submission: accepted
# Cash after purchase: 18656578.27
# AFS holdings: 9000000
#
# Four sell-all orders and $48M HTM purchase: accepted
#
# Sales:
# 9002183.53
# 0
# 0
# 0
#
# Purchase: 48000000
# Borrowed: 2899021.56
# Discount window: 12299115.54
# Certificates sold: 5000000
# Ending cash: 58278.23
# Ending HTM holdings: 48000000
#
# ------------------------------------------------------------
# RESULTS/PROBES.LOG — OFFSETTING ADJUSTMENTS
# ------------------------------------------------------------
#
# Maturity, yield, price, amount in cents:
#
# 3  0.0381  0.9999958465378816  240763000
# 12 0.0391  1.0000682185763436   14658800
#
# Month 0: []              total 0   no errors
# Month 1: [-1000, 1000]   total 0   no errors
# Month 2: [-1000, 1000]   total 0   no errors
# Month 3: [1000]          total 0   bank check failure
#
# Probe: what is frozen on securities held to maturity
# adds to 1000 cents, and its total is 0
#
# ------------------------------------------------------------
# RESULTS/PROBES.LOG — BUSINESS RESTART
# ------------------------------------------------------------
#
# 21 suspended false
# forecast OK
# opened OK
# { ok: true, issues: [] }
#
# 22 suspended true
# forecast OK
# opened OK
# { ok: true, issues: [] }
#
# 22 suspended true
# forecast OK
# opened OK
# { ok: true, issues: [] }
#
# 22 suspended false
# forecast failed Invalid business mandate, review or effective date
# load failed Invalid business mandate, review or effective date
#
# 23 effective undefined
# forecast OK
# opened OK
#
# ------------------------------------------------------------
# RESULTS/PROBES.LOG — SECURITIZATION WATERFALL
# ------------------------------------------------------------
#
# Original pool notes:
#
# SENIOR
# par: 8000000000
# held: 400000000
# coupon: 0.046
# value: 400000002
# price: 0.9999999999472926
# offered: 7600000000
# short: 0
# impaired: 0
# yield: 0.046
# weight: 0.2
#
# MEZZANINE
# par: 1000000000
# held: 50000000
# coupon: 0.07100000000000001
# value: 49999988
# price: 1.0000000241569738
# offered: 950000023
# short: 0
# impaired: 0
# yield: 0.07100000000000001
# weight: 2.7837179567238475
#
# RESIDUAL
# par: 1000000000
# held: 1000000000
# coupon: 0
# value: 907682539
# price: 0.9076825391780335
# offered: 0
# short: 0
# impaired: 0
# yield: 0.151
# weight: 11.967346701436831
#
# Monthly observations in cents:
#
# Month ResidualDue PostedExpense ExternalCoupons
# 23    9280125     27324181      18044056
# 24    8756944     26030818      17273874
# 25    8242243     24759097      16516854
# 26    7735776     23508548      15772772
# 27    7237392     22278834      15041442
# 28    6746966     21069652      14322686
# 29    6264388     19880714      13616326
# 30    5789549     18711735      12922186
# 31    5322342     17562439      12240097
# 32    4862662     16432548      11569886
# 33    4410401     15321784      10911383
# 34    3965456     14229875      10264419
# 35    3527724     13156549       9628825
# 36    3097097     12101535       9004438
# 37    2673471     11064557       8391086
# 38    2256745     10045350       7788605
# 39    1846811      9043635       7196824
# 40    1443562      8059135       6615573
# 41    1046889      7091572       6044683
# 42     656680      6140654       5483974
# 43     418999      5213382       4794383
# 44     346315      4310064       3963749
# 45     274871      3422153       3147282
# 46     204633      2549224       2344591
# 47     135554      1690713       1555159
# 48      73562       851702        778140
#
# Cumulative excess expense: 96617157 cents
# Dollar equivalent: $966,171.57
#
# ------------------------------------------------------------
# RESULTS/PROBES.LOG — BUSINESS FILING COSTS
# ------------------------------------------------------------
#
# Month index: 14
#
# Plan review:
# months: 2
# cost: 2500000
# odds: 0.9706877692486436
#
# Powers review:
# months: 3
# cost: 1200000
# odds: 0.9890130573694068
#
# Quoted total: 3700000 cents
#
# Actual journal:
# id: 390
# period: 14
# phase: opex
# source: business.powers
# account 145: 3829821 cents
# account 1: -3829821 cents
# line: business.1
#
# Difference: 129821 cents
#
# ------------------------------------------------------------
# RESULTS/PROBES.LOG — SUBSIDIARY CAPITAL
# ------------------------------------------------------------
#
# Format:
# line, month, status, desk present, cash, expiry, issues
#
# securitizationOffice 25 effective false 100000000 180 []
# securitizationOffice 26 effective true 99000000 180 REJECTED
# securitizationOffice 27 effective true 96100000 180 REJECTED
#
# Both rejections:
#
# control: entityOrders
# code: notAllowed
# reason: An agreement or a license it rests on is not
# in hand, or runs out within a month.
#
# Other business controls:
#
# swapOffice 25 effective false 100000000 undefined []
# swapOffice 26 effective true 99000000 undefined []
# swapOffice 27 effective true 97500000 undefined []
#
# mortgageOffice 26 effective false 20000000 undefined []
# mortgageOffice 27 effective false 19000000 undefined []
# mortgageOffice 28 effective false 19000000 undefined []
#
# servicingOffice 26 effective false 60000000 undefined []
# servicingOffice 27 effective true 59000000 undefined []
# servicingOffice 28 effective true 58100000 undefined []
#
# title 26 effective false 60000000 undefined []
# title 27 effective true 52500000 undefined []
# title 28 effective true 51750000 undefined []
#
# merchantSub 21 effective false 200000000 undefined []
# merchantSub 22 effective true 199000000 undefined []
# merchantSub 23 effective true 198880000 undefined []
#
# ------------------------------------------------------------
# RESULTS/PROBES.LOG — CARD BUSINESS CONTROL
# ------------------------------------------------------------
#
# Accepted ordered action pairs tested: 18
# Save errors observed: 0
# Turn errors observed: 0
#
# Fresh rerun of the eight scripts contributing to probes.log
# matched the archived combined output byte for byte.
#
# ============================================================
# ORIGINAL BROWSER EVIDENCE
# ============================================================
#
# These are historical results from the original review.
# The browser probes were not rerun when preparing this snippet.
#
# RESULTS/REAL.LOG
#
# Chromium 156.0.8078.79
# Bank: Quarry Lane Bank
# Seed: E2E-1
# July 2026
# Opening cash: $27.7M
#
# WebGL context creation failed because WebGL was disabled.
# The intended list fallback remained usable.
#
# Save slots by month:
#
# Slot 1, July 2026, month 0
# Hash f349188a1c0d8e4c
# Size 15495143
#
# Slot 2, August 2026, month 1
# Hash c15a95206a2f2c22
# Size 24474249
# Cash $2.33M
# Leverage 99.1%
# July net income -$55.5K
#
# Slot 3, September 2026, month 2
# Hash 4805f3b6cd9860ad
# Size 24919283
# Cash $2.45M
# Leverage 95.7%
# August net income -$68.5K
#
# Slot 4, October 2026, month 3
# Hash 8bf42c0ffc427c64
# Size 24730345
# Cash $2.69M
# Leverage 91.4%
# September net income -$54.2K
#
# After reload:
# October 2026, same cash, leverage and income.
#
# After exported save was imported:
# Slot 5, month 3
# Hash 8bf42c0ffc427c64
# Size 24730345
#
# Original and imported hashes and byte sizes matched.
#
# ------------------------------------------------------------
# RESULTS/TABS.LOG
# ------------------------------------------------------------
#
# Chromium 156.0.8078.79
# WebGL fallback confirmed
# Map image roles: 9
# Canvas count: 0
#
# Initial IndexedDB slot:
# [1, 0, '818cfea9a346f258', 15495142]
#
# After first advance:
# [1, 0, '818cfea9a346f258', 15495142]
# [2, 1, '88d535d872186ee3', 24474248]
#
# After second advance:
# [1, 0, '818cfea9a346f258', 15495142]
# [2, 1, '88d535d872186ee3', 24474248]
# [3, 2, '15cb56630f0e86aa', 24919282]
#
# After third advance:
# [2, 1, '88d535d872186ee3', 24474248]
# [3, 2, '15cb56630f0e86aa', 24919282]
# [4, 3, 'f6ff4bb91ddc3057', 24730344]
#
# Tab A still displayed:
# Quarry Lane Bank
# July 2026
# Cash $27.7M
# Saved
#
# Before-unload event blocked: False
#
# Slot 1 was gone while Tab A still displayed Saved.
#
# ------------------------------------------------------------
# RESULTS/MAP.LOG
# ------------------------------------------------------------
#
# Chromium 156.0.8078.79
# Initial slot:
# [1, 0, '88014ef4b57a19ac', 15495146]
#
# Failed to load resource: net::ERR_FAILED
#
# TypeError: Failed to fetch dynamically imported module:
# http://127.0.0.1:4174/game/de-novo/assets/CountyMap-CqOZONpy.js
#
# Blocked screen:
# Something went wrong!
# Show Error
#
# Returning directly to the Home URL restored the game shell.
#
# Returning to Map after unblocking the resource:
# Something went wrong!
# Show Error
#
# The failure persisted within the same document.
#
# ------------------------------------------------------------
# RESULTS/CSP.LOG
# ------------------------------------------------------------
#
# Chromium 156.0.8078.79
#
# Locator.click: Timeout 90000ms exceeded.
# Waiting for button matching ^Begin
#
# Screen remained at:
# Opening the bank
#
# Bank: Quarry Lane Bank
# County: Etowah County, Alabama
# Capital: $30,000,000
# Charter: State nonmember
# Charter number: 49243
# Granted: July 1, 2026
#
# ------------------------------------------------------------
# RESULTS/POLICY.LOG
# ------------------------------------------------------------
#
# Chromium 156.0.8078.79
#
# Applied local CSP to:
# http://127.0.0.1:4174/game/de-novo/assets/engine.worker-CeNxr2AV.js
#
# Worker still responsive:
# ['de-novo-engine', [['worker-src', 'blob']]]
#
# Command sequence:
#
# ['setStartingData', 'request']
# ['loadGame', 'request']
# ['setStartingData', 'response']
# ['saveGame', 'request']
# ['loadGame', 'response']
#
# No saveGame response was received during observation.
#
# Worker remained responsive 30 seconds later:
# ['de-novo-engine', [['worker-src', 'blob']]]
#
# Restrictive policy was introduced locally for the test.
# The actual deployment headers were not verified.
#
# ============================================================
# EXISTING PROJECT TEST RESULTS
# ============================================================
#
# RESULTS/TARGET.LOG
#
# Vitest v5.1.2
# Original working directory /workspace/phase9/denovo
# Single Vitest worker
# --no-isolate
# --testTimeout=120000
#
# Test files and test counts:
#
# apps/web/test/host.test.ts                         61
# packages/sim/test/treasury-policies.test.ts       30
# packages/sim/test/securities.test.ts              30
# packages/sim/test/save.test.ts                    22
# packages/sim/test/ledger.test.ts                  16
# packages/sim/test/loan-saves.test.ts              10
# apps/web/test/recovery.test.ts                     9
# apps/web/test/assets.test.ts                       8
# apps/web/test/answer-stop.test.ts                  8
# packages/sim/test/shocks-save.test.ts              4
# apps/web/test/forecast-client.test.ts              4
# apps/web/test/client.test.ts                       2
#
# Total: 204 tests
# Passed: 201
# Failed: 3
# Unhandled errors: 1
# Files passed: 11
# Files failed: 1
# Duration: 712.96 seconds
#
# Failed tests all occurred in forecast-client.test.ts:
#
# 1. never installs an older snapshot delivered last and
#    shares the new revision
#
# 2. invalidates in-flight answers and handovers even
#    across reuse of a revision number
#
# 3. settles worker errors, rejects a failed handover
#    and can start again
#
# Error: The game has changed.
#
# Relevant stack:
# apps/web/src/engine/host.ts:334:82
# apps/web/src/engine/forecast-client.ts:48:36
# apps/web/src/engine/forecast-client.ts:52:38
# apps/web/src/engine/forecast-client.ts:73:10
# apps/web/src/engine/forecast-client.ts:71:10
# apps/web/test/forecast-client.test.ts:17:36
#
# The third test expected an error matching /no save/
# and received "The game has changed."
#
# The unhandled rejection also originated while
# forecast-client.test.ts was running.
#
# The initial run used shared test state with file isolation
# disabled. Restore normal isolation before diagnosing these
# as production failures.
#
# ------------------------------------------------------------
# RESULTS/CLIENTS.LOG
# ------------------------------------------------------------
#
# Isolated rerun:
#
# pnpm exec vitest run apps/web/test/client.test.ts apps/web/test/forecast-client.test.ts --testTimeout=120000
#
# Passed checks:
#
# 1. settles every live request and refuses more work
#    until reload on error
#
# 2. settles every live request and refuses more work
#    until reload on messageerror
#
# 3. never installs an older snapshot delivered last and
#    shares the new revision
#
# 4. invalidates in-flight answers and handovers even
#    across reuse of a revision number
#
# 5. settles worker errors, rejects a failed handover
#    and can start again
#
# 6. settles unanswered concurrent requests immediately
#    when the game is replaced
#
# Test files: 2 passed
# Tests: 6 passed
# Duration: 16.00 seconds
#
# ------------------------------------------------------------
# RESULTS/RETRY.LOG
# ------------------------------------------------------------
#
# Two existing Playwright tests were retried with one worker
# and an extended assertion timeout of 50 seconds.
#
# e2e/after-signing.spec.ts:13
#
# cover against storms signed and withdrawn stands in its
# form as not in force, Continue asks, and the month played
# without it buys none
#
# Result: Passed in 1.2 minutes
#
# e2e/after-signing.spec.ts:39
#
# a figure out of bounds typed once an order is signed is
# a change, cannot be signed, and is asked about
#
# Result: Passed in 17.6 seconds
#
# Total: 2 passed in 2.7 minutes
#
# Vite also warned that some chunks exceeded 1200 kB
# after minification.
#
# The successful retries do not establish that the default
# five-second assertion timeout is reliable under load.
#
# ============================================================
# BEGIN EXECUTABLE FILE INSTALLER
# ============================================================

from pathlib import Path
from hashlib import sha256

if not Path('packages/sim/src/index.ts').is_file():
    raise SystemExit('Run in the denovo directory of a disposable checkout.')

payload = r'''
@@ review-probes/offset-repro.ts 7b602585
import {bankConfig} from '../packages/config/src/index.ts';
import {createEngine, marketRatesFromMacro, money,buildCatalog, cashBalance} from '../packages/sim/src/index.ts';
const $ = money.fromDollars;
const c = buildCatalog(bankConfig);
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
import { shiftRates,holdingPrice,securityYield,markSecurities,closePeriod,checkBank,capitalize,createPlayerBank,beginSecuritiesMonth,buySecurities,transferToHeldToMaturity } from '../packages/sim/src/index.ts';
const b=createPlayerBank(c,'Probe');capitalize(c,b,{commonStock:$(3000000),surplus:$(27000000),preOpeningCosts:$(1500000)});
const book=b.securities;
const shifted=shiftRates(rates,0.00005);
const begin=(m)=>beginSecuritiesMonth(c,book,b.ledger,m);
const end=(m)=>{markSecurities(c,book,b.ledger,m,m===0?rates:shifted);closePeriod(c.chart,b.ledger);console.log('month',m,Array.from(book.frozen).filter(x=>x),book.frozenTotal,checkBank(c,b))};
begin(0);
for (const n of [3,12]) {
 const y=securityYield(c,rates,0,n), p=holdingPrice(c,shifted,0,y,n-2,0,0),a=$(Math.round(10/Math.abs(p-1)));
 console.log(n,y,p,a);
 buySecurities(c,book,b.ledger,0,rates,{classIndex:0,maturityMonths:n,amount:a,designation:'afs'});
}
end(0);
begin(1);transferToHeldToMaturity(c,book,b.ledger,1,shifted,0,1);end(1);
for(const m of [2,3]){begin(m);end(m);}
@@ review-probes/funding-mechanics.ts 9e7bf8bd
import {fundingCalls} from '../packages/sim/src/agents/funding-policy.ts';
import {survivalShortfall,lendingWithinLimits} from '../packages/sim/src/bank/liquidity.ts';
const $=1e8;
const quiet={ liquidityRatio:0.133,liquidityFloor:0.15,liquidShort:1.7*$,liquidShortOnceDue:0,survivalDays:360,survivalLimit:90,survivalShort:0,concentration:0.1,concentrationLimit:0.25,borrowedOvernight:0,member:true,lenderOpen:true,networkOpen:true,inNetwork:false,advanceRoom:$,certificateRoom:$};
console.log(fundingCalls({joinHomeLoanBank:true,useNetwork:true,bidForPublicFunds:false},quiet,{order:[{step:'homeLoanBankTerm',use:true},{step:'brokered',use:true}],brokeredMonths:3,lot:100_000}));
const stress={stressOutflows:[10*$,0.5*$,0.5*$],stressSources:12*$,stressSlow:3*$};
console.log('survival 30,90:',survivalShortfall(stress,30),survivalShortfall(stress,90));
console.log(lendingWithinLimits({totalAssets:100*$,liquidAssets:17*$,liabilities:80*$,wholesaleFunding:4*$,mixJudged:true},{liquidity:0.15,wholesale:0.25},6*$,3*$));
@@ review-probes/mbs-repro.mts a29a5d16
// Run with node --import tsx /path/to/mbs-repro.mts in denovo/.
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
const { bankConfig } = await import(resolve('packages/config/src/index.ts'));
const { createEngine, money, checkBank } = await import(resolve('packages/sim/src/index.ts'));
const { incomeAssets } = await import(resolve('packages/sim/bin/income-assets.ts'));
const { banksFileSchema, bankSeedsMetaSchema, creditUnionsFileSchema, decodeColumns, depositModelsFileSchema, depositTamMetaSchema, geoIndexSchema, geoStatesSchema, loanFeeTamMetaSchema, loanFootprintMetaSchema, macroInitialStateSchema, regionalMetaSchema } = await import(resolve('packages/data-schema/src/index.ts'));
function supplied() {
  const root = resolve('apps/web/public/data');
  if (!existsSync(`${root}/current.json`)) throw Error(`No supplied data under ${root}`);
  const { dataVersion } = JSON.parse(readFileSync(`${root}/current.json`, 'utf8')) as { dataVersion: string };
  const bytes = (path: string) => readFileSync(`${root}/${path}`);
  const read = (path: string): unknown => JSON.parse(bytes(path).toString('utf8'));
  const of = (path: string) => read(`${dataVersion}/${path}`), table = (path: string) => decodeColumns(bytes(`${dataVersion}/${path}`));
  const deposits = depositTamMetaSchema.parse(of('markets/deposit-tam.json')), loans = loanFeeTamMetaSchema.parse(of('markets/loan-fee-tam.json')), footprint = loanFootprintMetaSchema.parse(of('institutions/loan-footprint.json'));
  const regional = regionalMetaSchema.parse(of('markets/regional.json')), seeds = bankSeedsMetaSchema.parse(of('institutions/seeds.json'));
  return {
    dataVersion,
    macro: macroInitialStateSchema.parse(of('macro/initial-state.json')),
    regional: { meta: regional, table: table(`markets/${regional.file}`) },
    industry: { banks: banksFileSchema.parse(of('institutions/banks.json')), seeds: { meta: seeds, table: table(`institutions/${seeds.file}`) } },
    markets: {
      geo: geoIndexSchema.parse(of('geo/geo-index.json')), states: geoStatesSchema.parse(of('geo/states.json')), branches: table('institutions/branches.bin'),
      depositModels: depositModelsFileSchema.parse(of('institutions/deposit-models.json')), creditUnions: creditUnionsFileSchema.parse(of('institutions/credit-unions.json')),
      depositTam: { meta: deposits, table: table(`markets/${deposits.file}`) }, loanTam: { meta: loans, table: table(`markets/${loans.file}`) }, loanFootprint: { meta: footprint, table: table(`institutions/${footprint.file}`) },
      ...incomeAssets(read, bytes, dataVersion),
    },
  };
}
const assets=supplied();
const engine=createEngine(bankConfig,{checkInvariants:false,assets});
const homeCounty=assets.markets.geo.counties.findIndex(entry=>entry.fips==='06037');
const setup={bankName:'Ladder Bank',seed:'DE-NOVO',style:'handsOn',homeState:'CA',homeCounty,countyName:assets.markets.geo.counties[homeCounty].name,countyDeposits:assets.markets.depositTam.table.columns.tamDeposits[homeCounty],commonStock:money.fromDollars(3000000),surplus:money.fromDollars(27000000),preOpeningCosts:money.fromDollars(1500000),businessModel:'consumer',charter:'stateNonmember',volatility:'historical'};
const c=engine.catalog;
const mbs=c.securities.findIndex(s=>s.id==='agency_mbs_30');
const start=engine.newGame(setup);
console.log('setup',setup,assets.dataVersion,mbs);
const buy=(amount)=>({kind:'buy',classIndex:mbs,designation:'afs',amount:money.fromDollars(amount),maturityMonths:360});
const hold=(share)=>({kind:'transfer',to:'htm',classIndex:mbs,share});
const run=(g,order)=>{const result=engine.submitDecisions(g,{orders:[order]});if(!result.ok)throw Error(JSON.stringify(result));engine.advanceMonth(g);console.log('month',g.meta.monthIndex,engine.securities(g).lots.map(l=>[l.classId,l.par,l.designation]))};
run(start,buy(18_030_000));
run(start,hold(1));
console.log('check',checkBank(c,start.bank));
const bytes=engine.save(start);
console.log('save size',bytes.length);
try{engine.load(bytes);console.log('loaded')}catch(e){console.log('load failed',e.message)}
try{engine.loadForecast(engine.forecastPacket(start));console.log('forecast OK')}catch(e){console.log('forecast failed',e.message)}
@@ review-probes/browser.py 91aee9ec
from playwright.sync_api import sync_playwright
import re,sys,time
from pathlib import Path
import os
url=os.getenv('DENOVO_REVIEW_URL','http://localhost:4173/game/de-novo/')
exported=str(Path(__file__).with_name('review-test-bank.denovo'))
pw=sync_playwright().start()
browser=pw.chromium.launch(executable_path=os.getenv('DENOVO_REVIEW_BROWSER','/usr/bin/chromium'),args=['--disable-webgl'])
print(browser.version)
ctx=browser.new_context(viewport={'width':1280,'height':800})
def tab():
 p=ctx.new_page()
 p.set_default_timeout(60000)
 p.on('pageerror',lambda e:print('ERR',str(e)[:350]))
 p.on('console',lambda m:print('console',m.text[:240]) if m.type=='error' else None)
 p.on('crash',lambda p:print('CRASH'))
 return p
p=tab()
def btn(n,page=p): return page.get_by_role('button',name=n,exact=True)
def banner(page=p):return page.get_by_role('banner')
def saved(page=p):banner(page).get_by_text("Saved",exact=True).wait_for()
def body(page=p):return page.locator('body').inner_text()
def slots(page=p):return page.evaluate("""async()=>{let d=await new Promise(r=>{let q=indexedDB.open('de-novo');q.onsuccess=()=>r(q.result)});let all=await new Promise(r=>{let q=d.transaction('slots').objectStore('slots').getAll();q.onsuccess=()=>r(q.result)});d.close();return all.map(x=>[x.id,x.monthIndex,x.stateHash,x.size])}""")
try:
 if 'csp' in sys.argv:
  def csp(route):
   r=route.fetch()
   route.fulfill(response=r,headers={**r.headers,'content-security-policy':"worker-src 'self'"})
  p.route('**/assets/engine.worker*.js',csp)
 p.goto(url+'#/new')
 p.get_by_label('Seed',exact=True).fill('E2E-1')
 for i in range(7):
  if i==2:p.get_by_label('Bank name',exact=True).fill('Quarry Lane Bank')
  btn(re.compile('^Next:')).click()
 print("Opening",time.time());btn('Open the bank').click()
 btn(re.compile('^Begin')).click(timeout=120000)
 saved()
 print('Opened',time.time(),banner().inner_text(),slots())
 if 'map' in sys.argv:
  p.route('**/CountyMap-*.js',lambda r:r.abort())
  p.goto(url+'#/play/markets/map')
  p.wait_for_timeout(9000)
  print('blocked',body()[:480],body()[-420:])
  p.unroute('**/CountyMap-*.js')
  p.goto(url+'#/play/home');p.wait_for_timeout(1200)
  print('home',body()[:220])
  p.goto(url+'#/play/markets/map');p.wait_for_timeout(2000)
  print('retry',body()[:200],body()[-350:])
 elif 'real' in sys.argv:
  p.goto(url+'#/play/markets/map');p.wait_for_timeout(4500)
  print('map',body()[-1100:])
  p.goto(url+'#/play/home')
  for i in range(1,4):
   btn('Continue').click()
   p.wait_for_function("document.querySelector('header').innerText.includes('closed.')")
   saved()
   print(i,banner().inner_text(),slots())
  p.goto(url+'#/play/settings/saves')
  with p.expect_download() as d:btn('Download a save file').click()
  d.value.save_as(exported)
  p.reload()
  btn(re.compile('^Continue Quarry')).click()
  saved()
  print('reload',banner().inner_text())
  p.goto(url+'#/play/settings/saves')
  p.locator('input[type=file]').set_input_files(exported)
  p.wait_for_url('**/play/home')
  print('import',banner().inner_text(),slots())
 elif 'tabs' in sys.argv:
  b=tab()
  b.goto(url)
  btn(re.compile('^Continue Quarry'),b).click()
  saved(b)
  p.goto(url+'#/play/markets/map')
  p.wait_for_timeout(6000)
  print('no WebGL fallback', 'could not draw the map' in body(),p.locator('[role=img]').count(),p.locator('canvas').count(),body()[260:760])
  p.goto(url+'#/play/deposits/rates')
  p.wait_for_timeout(800)
  print(body()[:580])
  for i in range(3):
   btn('Continue',b).click()
   b.wait_for_function("document.querySelector('header').innerText.includes('closed.')")
   saved(b)
   print(slots())
  print('Tab A',banner().inner_text(),'unload blocked?',p.evaluate("!window.dispatchEvent(new Event('beforeunload',{cancelable:true}))"))
except Exception as e: print(str(e)[:400],p.url,body()[-800:]);raise
finally: browser.close();pw.stop()
@@ review-probes/biz-costs.mts 1af221cf
import {companyBench} from '../packages/sim/bin/company-lines.ts';
import {launchReview} from '../packages/sim/src/businesses/line-catalog.ts';
const b=companyBench(),{engine}=b;
const s=b.opening();const id=s.businesses.next, m=s.meta.monthIndex;
const {terms}=engine.launchProposal(s,'trust','build');
const quote=launchReview(engine.catalog,engine.regional,s,terms);
console.log("date",m,"quoted",quote.reviews)
b.sign(s,{business:{action:'launch',id,month:m,terms}});b.play(s)
console.log('journal',JSON.stringify(s.bank.ledger.journal.filter(j=>j.period===m&&j.source==='business.powers')))
@@ review-probes/policy.py 14d9766b
from playwright.sync_api import sync_playwright
import re,sys,time
from pathlib import Path
import os
url=os.getenv('DENOVO_REVIEW_URL','http://localhost:4173/game/de-novo/')
exported=str(Path(__file__).with_name('review-test-bank.denovo'))
pw=sync_playwright().start()
browser=pw.chromium.launch(executable_path=os.getenv('DENOVO_REVIEW_BROWSER','/usr/bin/chromium'),args=['--disable-webgl'])
print(browser.version)
ctx=browser.new_context(viewport={'width':1280,'height':800})
def tab():
 p=ctx.new_page()
 p.set_default_timeout(60000)
 p.on('pageerror',lambda e:print('ERR',str(e)[:350]))
 p.on('console',lambda m:print('console',m.text[:240]) if m.type=='error' else None)
 p.on('crash',lambda p:print('CRASH'))
 return p
p=tab()
def btn(n,page=p): return page.get_by_role('button',name=n,exact=True)
def banner(page=p):return page.get_by_role('banner')
def saved(page=p):banner(page).get_by_text("Saved",exact=True).wait_for()
def body(page=p):return page.locator('body').inner_text()
def slots(page=p):return page.evaluate("""async()=>{let d=await new Promise(r=>{let q=indexedDB.open('de-novo');q.onsuccess=()=>r(q.result)});let all=await new Promise(r=>{let q=d.transaction('slots').objectStore('slots').getAll();q.onsuccess=()=>r(q.result)});d.close();return all.map(x=>[x.id,x.monthIndex,x.stateHash,x.size])}""")
def config(route):
 r=route.fetch()
 print('Applying CSP to',route.request.url)
 route.fulfill(response=r,body=b"self.violations=[];self.addEventListener('securitypolicyviolation',e=>self.violations.push([e.effectiveDirective,e.blockedURI]));\n"+r.body(),headers={**r.headers,'content-security-policy':"worker-src 'self'"})
p.route('**/assets/engine.worker*.js',config)
p.add_init_script("""window.commands=[];const post=Worker.prototype.postMessage;Worker.prototype.postMessage=function(d,...a){let cmd=d.path?.[0];if(cmd){commands.push([cmd,'request']);let done=e=>{if(e.data.id===d.id){commands.push([cmd,'response']);this.removeEventListener('message',done)}};this.addEventListener('message',done)}return post.call(this,d,...a)}""")
try:
 p.goto(url)
 p.locator('input[type=file]').set_input_files(exported)
 p.wait_for_function("commands.some(([k])=>k==='saveGame')",timeout=150000)
 w=next(x for x in p.workers if 'engine.worker' in x.url)
 print('worker still responsive',w.evaluate('[self.name,self.violations]'))
 p.wait_for_timeout(30000)
 print(p.evaluate('commands'),body()[:240])
 print('worker still responsive',w.evaluate('[self.name,self.violations]'))
except Exception as e:print(str(e)[:300],p.evaluate('commands'),body()[:230]);raise
finally:browser.close();pw.stop()
@@ review-probes/biz-restart.mts 5c1ff550
import { application, contract, partner } from '../packages/sim/bin/cards.ts';
import { engine, play, sign } from '../packages/sim/bin/treasury.ts';
const s=application(undefined,{...contract,expires:20});
sign(s,{entityOrders:[{month:11,id:1,action:'commit',amount:partner.setupCents}]});
play(s,10);
const go=(p)=>console.log(engine.submitDecisions(s,{business:{month:s.meta.monthIndex,id:1,...p}}))
const opening=()=>{ console.log(s.meta.monthIndex,s.businesses.cases[0].status,engine.businesses(s).cases[0]?.standing.restart?.open);try{engine.loadForecast(engine.forecastPacket(s));console.log("forecast OK")}catch(e){console.log("forecast failed",e.message)}try{engine.load(engine.save(s));console.log("opened OK")}catch(e){console.log("load failed",e.message)}}
opening();
go({action:'extend',company:'issuer',expires:60,accepted:true}); play(s); opening();
go({action:'extend',company:'issuer',expires:80,accepted:true}); opening();
go({action:'restart'}); opening();
play(s);opening();
@@ review-probes/biz-pairs.mts 4244cc4d
import {launchCards} from '../packages/sim/bin/cards.ts';
import { engine, play, sign } from '../packages/sim/bin/treasury.ts';
import { processor as issuing,route } from '../packages/sim/bin/issuing.ts';
const s=launchCards();play(s,12);const month=s.meta.monthIndex;const id=1;
const acts={offer:{business:{month,id,action:'offer',askingCents:10_000_000,share:0.50}},renew:{business:{action:'extend',company:'issuer',month,id,accepted:true,expires:135}},runoff:{business:{action:'runoff',id,month}},sign:{service:{month,lines:[{id,policy:{...s.entityBooks.services.desks[0].policy,growth:25}}]}}, transfer:{cardTransfer:{month,id,action:'transfer',counterparty:'issuer',cost:80000}},launch:{business:{action:'launch',month,id:2,terms:{line:'ownCards',route,issuing:{...issuing, conversion:{agent:1,issuer:'issuer',release:true}}}}},cancel:{business:{month,id:2,action:'cancel'}}};
const check=(s,path)=>{
try{engine.load(engine.save(s));engine.loadForecast(engine.forecastPacket(s));}
catch(e){console.log('SAVE ERROR',path,e.message)}
try{play(s);engine.load(engine.save(s));}
catch(e){console.log('TURN ERROR',path,e.message)}
}
let n=0;
for(const [k,act] of Object.entries(acts)){
 const copy=structuredClone(s); const res=engine.submitDecisions(copy,act);
 if(!res.ok)continue;
 for(const [l,act2] of Object.entries(acts)){
  const copy2=structuredClone(copy); const res2=engine.submitDecisions(copy2,act2);
  if(!res2.ok)continue;
  check(copy2,[k,l]);n++;
 }
}
console.log(n)
@@ review-probes/mechanics.ts 51831bcf
import {bankConfig} from '../packages/config/src/index.ts';
import {createEngine, marketRatesFromMacro, money,buildCatalog, cashBalance} from '../packages/sim/src/index.ts';
const $ = money.fromDollars;
const c = buildCatalog(bankConfig);
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const note=c.securities.findIndex(s=>s.id==='ust_note');
const engine=createEngine(bankConfig,{checkInvariants:true});
const setup={ seed:'BOND-1', bankName:'Ladder Bank',homeState:'CA',countyDeposits:2_000_000_000,commonStock:$(3_000_000), surplus:$(27_000_000),preOpeningCosts:$(1_500_000),rates, style:'handsOn' };
const advance=(state,orders)=>{if(orders)console.log('submit',engine.submitDecisions(state,{orders}));const turn=engine.advanceMonth(state);console.log('turn',state.status, cashBalance(c,state.bank)/100,engine.securities(state).lots.map(l=>[l.classId,l.designation,l.par]),turn.changes.filter(ch=>ch.area==='securities'||ch.area==='funding').map(ch=>[ch.control,ch.to/100]));};
const buy=(designation,amount)=>({kind:'buy',classIndex:note,designation,maturityMonths:60,amount:$(amount)});
const sell=(designation,share)=>({kind:'sell',classIndex:note,share,designation});
const game=engine.newGame(setup);
advance(game);
advance(game,[buy('afs',9000000),buy('htm',1000000)]);
advance(game,[sell('htm',1)]);
const duplicate=engine.newGame(setup);
advance(duplicate);
advance(duplicate,[buy('afs',9000000)]);
advance(duplicate,[sell('afs',1),sell('afs',1),sell('afs',1),sell('afs',1),buy('htm',48000000)]);
@@ review-probes/biz-company.mts e104e703
import {companyBench,lineOf} from '../packages/sim/bin/company-lines.ts';
const b=companyBench(),{engine}=b;
for(const line of ['securitizationOffice','swapOffice','mortgageOffice','servicingOffice','title','merchantSub']){
try {
 const s=b.opening(), [id]=b.authorize(s,lineOf(line)); b.form(s,id);
 function check(){
 console.log(line,s.meta.monthIndex,b.caseOf(s,id).status,!!b.deskAt(s,id),b.cash(s,id),b.caseOf(s,id).terms.arranger?.expires,engine.submitDecisions(structuredClone(s),b.batch(s,[id,'capitalize',10000000])).issues)
 }
 check();b.open(s,id);check();b.play(s,1);check();
}catch(e){console.log('ERROR',e.message.slice(0,230))}
}
@@ review-probes/biz-waterfall-ui.mts 779f94c4
import {originate,waterfall} from '../packages/sim/src/businesses/trust-pool.ts'
import q from '../packages/config/data/businesses/securitization.json' with {type:'json'};
const m={base:.04,stress:1,noise:0}
const t={product:'auto_direct',kind:'auto',amount:1e10,weight:1,severity:.5,coupon:.08,loss:.006,remaining:48,weak:0,prepay:.08,fees:0,costs:0,acl:6e7};
const o={product:t.product,senior:.8,mezzanine:.10,retain:.05,limit:.15,isolated:false,exchange:true,control:false,fundInstead:true,bid:q.demand,trustee:'trustee',rating:'A',servicing:'retained',picks:[{tier:1,vintage:0,amount:t.amount}]};
let {pool,reason}=originate(q,t,o,m);
console.log(reason,pool.notes)
let lost=0;
for(let i=1;i<=49;i++){
const {out,expense,pool:next}=waterfall(q,pool,{...m,stress:i<=16?3:1});
if(pool.notes[2].par===0&&out[2].interest>0){
const promised=out.slice(0,2).reduce((n,x)=>n+x.interest-x.keptInterest,0);
console.log(i,out[2].interest,expense,promised); lost+=expense-promised;
}
pool=next;
}
console.log("lost",lost)
@@ packages/sim/test/review-finance.test.ts 8ce68178
// Temporary regression probes for de-novo d3b98153. Run in denovo/packages/sim/test.
// The assertions describe the expected behavior. All five tests fail at this revision.
import { bankConfig, CRA_RATINGS, type Offering } from '@denovo/config';
import { it, expect } from 'vitest';
import { createEngine, marketRatesFromMacro, money, type GameState, type NewGameSetup } from '../src/index';
import { buyer } from './loan-live-fixture';
import { engine as leasing, lease, route, openLease, play as runLeases } from '../bin/equipment';

// Same bank and parent financing as entity-books.test.ts.
const $ = money.fromDollars;
const rates = marketRatesFromMacro({
  fedFundsEffective: 0.0363,
  interestOnReserves: 0.0365,
  sofr: 0.0363,
  primeRate: 0.0675,
  mortgage30y: 0.0649,
  treasury3m: 0.0381,
  treasury6m: 0.0387,
  treasury1y: 0.0391,
  treasury2y: 0.0411,
  treasury5y: 0.0421,
  treasury10y: 0.0447,
  treasury30y: 0.0495,
});
const setup: NewGameSetup = {
  seed: 'APPLICATIONS-1',
  bankName: 'Test Bank',
  homeState: 'CA',
  countyDeposits: 2_000_000_000,
  commonStock: $(3_000_000),
  surplus: $(27_000_000),
  preOpeningCosts: $(1_500_000),
  rates,
};
const engine = createEngine(bankConfig, { checkInvariants: true });

const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
function offer(s: GameState, action: Offering['action'] = 'placement', shares = 300000): Offering {
  const q = engine.common(s).prices.find((p) => p.action === action)?.quote;
  if (!q) throw Error('Missing quote');
  return {
    authorized: true,
    action,
    shares,
    issuer: s.organization.parent ? 2 : 1,
    price: q.price,
    minimum: 1,
    settle: s.meta.monthIndex + 2,
  };
}

function funded(setupForGame: NewGameSetup) {
  const s = engine.newGame(setupForGame);
  expect(engine.submitDecisions(s, { filings: { bhc: true } }).ok).toBe(true);
  play(s, 4);
  expect(engine.submitDecisions(s, { common: offer(s) }).ok).toBe(true);
  play(s, 4);
  return s;
}
const instrument = { entity: 2, action: 'contribute', authorized: true, amount: $(1000) } as const;

it('keeps an accepted response to a support request playable', () => {
  const s = funded({ ...setup, countyDeposits: 50_000_000_000 });
  play(s, 8);
  expect(s.organization.parent?.review?.request?.status).toBe('requested');
  expect(engine.submitDecisions(s, { filings: { support: $(1000) } }).ok).toBe(true);
  // The second command may safely be rejected. No combination should break the accepted response.
  const attempted = engine.submitDecisions(s, { instrument });
  const checks = {
    load: () => engine.load(engine.save(s)),
    forecast: () => engine.forecast(s, { months: 4 }),
    advance: () => engine.advanceMonth(s),
  };
  const failures: Record<string, string> = {};
  for (const [name, check] of Object.entries(checks)) {
    try { check(); } catch (e) { failures[name] = String(e); }
  }
  expect(failures, JSON.stringify(attempted)).toEqual({});
});

it('keeps a contribution mandate when filing to change charter', () => {
  const s = funded(setup);
  expect(engine.submitDecisions(s, { instrument }).ok).toBe(true);
  expect(engine.submitDecisions(s, { filings: { charter: 'national' } }).ok).toBe(true);
  expect(s.governance.minutes.findLast(m => m.proposal.terms.includes('contribute'))?.withdrawn).toBe(false);
});

it('classifies the resale of a purchased loan as investing', () => {
  const x = buyer({seed: 'TRADES-1'});
  x.submit({ participationOrders: [] });
  x.go();
  const twin = x.engine.load(x.engine.save(x.s));
  x.submit({ loanActions: [{ loan: 0, action: 'sell', title: x.id }] });
  x.go(1, twin);
  x.go();
  const receipt = x.posted('loans.matchedSale', x.cash);
  expect(receipt).toBeGreaterThan(0);
  const invested = (s: GameState) => x.engine.statements(s).cashFlow.detail.investing.loans;
  expect(invested(x.s) - invested(twin)).toBe(receipt);
});

it('includes subsidiaries in the company credit schedule and charge-offs', () => {
  const s = openLease({ line: 'leasing', lease, route });
  runLeases(s, 8);
  const h = s.entityBooks?.leases?.[0]?.history.at(-1);
  if (!h) throw Error('Missing lease');
  const group = leasing.statements(s), bank = leasing.statements(s, {scope: 'bank'});
  const row = group.schedules?.credit.find(p => p.id === 'equipment_lease');
  const charges = group.measures.netChargeOffs - bank.measures.netChargeOffs;
  expect([row?.allowance, row?.provision, row?.chargedOff, charges])
    .toEqual([h.acl, h.provision, h.chargeOff, h.chargeOff - h.recovered]);
});

it('includes a directly owned processing company in parent double leverage', () => {
  const s = funded({ ...setup, charter: 'national' });
  // Use the approval fixture from entity-books.test.ts for this test alone.
  s.supervision.ratings.fill(1);
  s.cra.ratings[0] = CRA_RATINGS.indexOf('outstanding') + 1;
  s.supervision.nextExam = 99;
  s.supervision.reportDue = -1;
  const terms = { line: 'processing', route: { mode: 'build', producers: 2, rampMonths: 6, platformCents: $(10000) } } as const;
  expect(engine.submitDecisions(s, { business: { action: 'launch', id: 1, month: s.meta.monthIndex, terms } }).ok).toBe(true);
  play(s, 8);
  expect(engine.submitDecisions(s, { business: { action: 'renew', id: 1, month: s.meta.monthIndex } }).ok).toBe(true);
  play(s);
  for (const [action, amount] of [['capitalize', $(100000)], ['commit', $(10000)]] as const) {
    expect(engine.submitDecisions(s, {entityOrders: [{action, amount, id: 1, month: s.meta.monthIndex}]}).ok).toBe(true);
    play(s);
  }
  const report = engine.statements(s, { scope: 'parent' });
  expect(report.parent?.doubleLeverage).toBe(engine.organization(s).books?.doubleLeverage);
});
'''

parts = payload.split('\n@@ ')[1:]
assert len(parts) == 12

for part in parts:
    header, code = part.split('\n', 1)
    name, digest = header.split()
    data = (code.rstrip('\n') + '\n').encode()
    p = Path(name)

    if sha256(data).hexdigest()[:8] != digest:
        print('Check transcription or whitespace in', name)

    if p.exists() and p.read_bytes() == data:
        continue

    p.parent.mkdir(parents=True, exist_ok=True)

    with p.open('xb') as out:
        out.write(data)

print('12 files ready. No tests have been run by this installer.')

# ============================================================
# END OF EXECUTABLE INSTALLER
# ============================================================
#
# REMEDIATION ACCEPTANCE GUIDANCE
#
# 1. Establish the failing baseline before making corrections.
#
# 2. Convert relevant observation-only probes into permanent
#    assertion-based regression tests.
#
# 3. Preserve the five finance regression assertions unless a
#    documented design decision changes the intended behavior.
#
# 4. Verify corrected saves using both ordinary persistence
#    and forecast serialization.
#
# 5. Verify the same behavior with development invariants
#    enabled and with production settings.
#
# 6. Test subsequent month advancement after reopening.
#
# 7. Reconcile accounting by entity, owner, instrument and
#    cash-flow category, including gross and net amounts.
#
# 8. Verify that browser failures preserve a usable recovery
#    point and do not silently discard player progress.
#
# 9. Cover source-inspection findings separately. The original
#    evidence kit does not contain executable reproductions
#    for every one of the 22 findings.
#
# 10. Keep calibration, profitability tuning and long-term
#     economic balancing outside these corrective changes.
#
# 11. Run the wider project acceptance suite after remediation.
#     The original review used targeted testing and did not
#     establish complete release readiness.
#
# ============================================================
# END OF EVIDENCE KIT
# ============================================================
