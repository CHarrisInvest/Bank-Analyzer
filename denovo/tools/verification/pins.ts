// 2026-12-25 9.30 v113. Removing the seven zero community development leaves (1132, 1476, 1478, 4142, 4216, 8391, 9030) restores
// e9df0be84706ffab / 122d8105035a9bd9 (`beforeCommunity`, printed with --checkpoints). Net income, assets and CET1 are Stage 29's to the cent.
// 2026-12-24 9.29 v112. Removing the eleven zero insurance leaves restores c289618f4252b11b / 4ca22b92c2ac768f (`beforeInsurance`,
// printed with --checkpoints). Net income, assets and CET1 are Stage 28's to the cent.
// 2026-12-24 9.28 v111. Removing the five zero underwriting leaves (1350, 4227, 4228, 7188, 7189) restores e5b95f701d1799dd /
// d4e85be4d48a7fac (`beforeUnderwriting`, printed with --checkpoints). Net income, assets and CET1 are Stage 27's to the cent.
// 2026-12-23 9.27 v110, approved by the owner. The other banks trade loans: ten-year NI $9,100,942.66 to $9,215,924.10.
// With no bank listing a loan every figure printed is that of 5d1e9fd025c5efcc / 1eaf2d0de9a80fc6 to the cent, though the
// hash is not (ae444d67185f7a31 / 43ee9c086387acd4): the state holds the market's records and a ratio differs in its last digit.
// 2026-12-21 9.26 v109. Removing the two zero syndication leaves (2377, 7187) restores e43cf81c3f408aa1 / 16f33bb978fb6977.
// 2026-12-21 9.25 v107. Removing four zero leaves restores 7452c2fef6fe42fe / db257385cb492268.
// 2026-12-20 9.24 v105. Three zero leaves removed reproduce 8632f71f0c34a778 and bd36ea912616414e.
// 2026-12-20 9.18 v96. Removing only two empty leaves from every balance,
// activity and closing reproduces 2695f9b2009f2386 / c58c467d841d4490.
// 2026-12-19 9.10 v81. Removing only appended marketing and holding slots
// reproduced bee5eca34a2ea3ad / 6d9843a18f2b7f88 exactly. See 24 §7.
// 2026-12-18 9.5 v74. Removing only management restores 4de8276a083df04e / ba5c60f9675f12b6.
// 2026-12-18, 9.2 v71. Without the empty business register: f50678049cc7117f / ee91dc36d1171c53.
// 2026-12-17 8.12 v69. Verified before re-pin at 24 and 120. Without trading: v68 76716bd964791f24 / a6b74fb989b842ff.
// 2026-12-17 8.11 v68. Omit only access to reproduce v67 799940aece84a1fa / c39e140dbfca4917.
// 2026-12-17 8.10 v67. Omitting only common exactly reproduces v66 deda513f28043129 / bfce4b6490abc3e4.
// 2026-12-17 8.9, v66. Dropping only valuation reproduces v65 at both dates,
// 7a688b0ff1a5124d and c630c095e0ca05df. Unchanged financial and industry state.
// 2026-12-17 8.8, v65. Removing the empty finance register and seven
// unused ledger leaves reproduces v64 at both checkpoints, 86e5718bb9f92da1
// and 740d7a509a03c120. No default-game economic change. See 24 Stage 8.
// 2026-12-17 8.7, v64. Replaces 6317d0c0549d1b2f / 5e4c208a7cb54668.
// Agency records plus AI borrowing and municipal competition. Ten-year NI +$2,084.81.
// Fixed and economy tests still reproduce both earlier bodies. See 24, Stage 7.
// 2026-12-16 8.6, v63. Omitting only distributions reproduced v62 62d403411094969e and 725811effdb5b416.
// 2026-12-16 8.5, v62. Removing governance reproduces v61 b0c811dd21888004 and a49ac270a7d33a81 exactly.
// 2026-12-16 8.3, v60. Removing only closes reproduces the v59 pins at both dates.
// 2026-12-16 8.2. v59 private register alone. Omitting it reproduced both P75.10 hashes exactly.
// 2026-12-15 P75.10.17–19. Standard bases, per-return DTA evidence and capital feedback (v58).
// Stage 7, 0d2944c8, 2026-12-14. No change to simulation or state at P75.8.
// 2026-12-17 8.13 v70. With only AI placements disabled, the candidate reproduced
// c2faae664e472de0 and 5c532650ce4975a3, including 4,229 survivors and $9,096,352.74 NI.
// 243 funded attempts raised $15,266,201,546 net. 4,230 survivors and $9,100,942.66 NI.
// 2026-12-25 9.33, v116. The nation's storms strike every bank's counties, in every game (the owner, 25 December 2026). With storms and
// failing companies off the candidate reproduced f83a3d6d581c357b and 993d6f234de26eb9. Quarter to month 36 $83,920.47 to $53,287.59;
// ten-year net income $9,215,924.10 to $8,093,531.53. No company fails in these ten years.
// 2026-12-26 9.34, part 1, v117. Four repairs, on the owner's word. By repair, 24 and 120 months, quarter to month 36, ten-year net income:
// Stage 33 8e3a52ae74803e89 / be67fe331b72f21d, $53,287.59, $8,093,531.53. (1) Loans one payment behind are reserved like paying ones:
// $53,383, $8,025,148. (2) A borrower who catches up pays all the interest missed: $60,437.16, $8,352,598.90. (3) Home construction loans kept
// one by one and (4) what the bank's own companies owe move nothing here: the same two hashes with them as without.
// 2026-12-26 9.34, the rest, v118, on the owner's word. The other banks earn their fees by their own volume, not by their size: quarter to
// month 36 $60,437.16 to $60,404.54, ten-year net income $8,352,598.90 to $8,343,308.38. With `industry/businesses.json` switched off the
// same two hashes as part 1, 9aaa62698bcc7af5 / 82fa7f8c5c0cf6d1.
export const pinned = {
  seed: 'DE-NOVO', data: '2026-06-30-ba8e91da0b', months: 120,
  early: 'a6683bd91722f854', final: '51a5881f26086403',
};

export function inspectRun(output: string) {
  const matches = [...output.matchAll(/^Replay (\S+) (\S+) (\d+) ([a-f0-9]+)$/gm)];
  const expected = [24, pinned.months];
  const checks = matches.map(([, seed, data, months, hash], i) => ({
    seed, data, months: Number(months), hash,
    ok: seed === pinned.seed && data === pinned.data && Number(months) === expected[i] && hash === (i ? pinned.final : pinned.early),
  }));
  const final = [...output.matchAll(/^State hash (\S+)$/gm)];
  return { checks, ok: checks.length === expected.length && checks.every(c => c.ok) && final.length === 1 && final[0]?.[1] === pinned.final };
}

/** A marked observation can coexist with a passing layer. The CLI owns its held bands. */
export function outcome(code: number | null, output: string, layer: boolean) {
  const diagnostics = output.split(/\r?\n/).filter(line => /^\s*miss\b|\d%?\*|\sOVER$/i.test(line));
  return { ok: code === 0 && (!layer || /^PASS:/m.test(output)), diagnostics };
}

export function timings(output: string) {
  const read = (pattern: RegExp) => {
    const value = pattern.exec(output)?.[1];
    return value ? Number(value) : undefined;
  };
  return {
    meanMonthMs: read(/([\d.]+) ms a month/),
    slowestQuarterEndMs: read(/Slowest quarter-end month\s+(\d+)/),
    runsPerMedian: read(/middle of (\d+) runs/),
    forecastMedianMs: read(/A forecast of \d+ months\s+(\d+)/),
    previewMedianMs: read(/A preview of a change[^\n]*?\)\s+(\d+)/),
    saveMB: read(/The save after \d+ months\s+([\d.]+)/),
    saveBytes: read(/Compressed save: (\d+) bytes/),
  };
}
