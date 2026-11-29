/**
 * Indicative merger screen for the deposit map: for two institutions, every
 * market where both have offices, with their combined share and the market's
 * HHI before and after they combine. No imports, so the unit tests run it
 * under plain Node.
 *
 * HHI is the sum of squared percentage shares, so combining shares a and b
 * (in percent) raises it by 2ab. Two screens are reported:
 *   - the 2023 Merger Guidelines: a post-merger HHI above 1,800 and a change
 *     of more than 100 points;
 *   - the traditional bank merger screen: above 1,800 and more than 200.
 * Regulators apply these to Federal Reserve banking markets, which the map
 * doesn't use; on counties and metro areas the result is a screen, not a
 * finding.
 */

export const SCREENS = {
  guidelines: { label: '2023 Merger Guidelines', short: '2023 Guidelines', post: 1800, delta: 100 },
  bank: { label: 'Traditional bank merger screen', short: 'Bank screen', post: 1800, delta: 200 },
};

/** Whether a market's post-merger HHI and change exceed a screen. */
export const exceeds = (screen, post, delta) => post > screen.post && delta > screen.delta;

/**
 * One market: [entity, deposits, offices] triples -> the merger's effect
 * there, or null when the two don't both have offices in it.
 * @param {number[]} flat
 * @param {number} a - entity index
 * @param {number} b - entity index
 */
export function mergeMarket(flat, a, b) {
  let total = 0;
  let depA = 0;
  let depB = 0;
  let inA = false;
  let inB = false;
  for (let i = 0; i < flat.length; i += 3) {
    total += flat[i + 1];
    if (flat[i] === a) { depA += flat[i + 1]; inA = true; }
    if (flat[i] === b) { depB += flat[i + 1]; inB = true; }
  }
  if (!inA || !inB || total <= 0) return null;
  let pre = 0;
  for (let i = 1; i < flat.length; i += 3) {
    const s = (100 * flat[i]) / total;
    pre += s * s;
  }
  const shareA = depA / total;
  const shareB = depB / total;
  const delta = 2 * (100 * shareA) * (100 * shareB);
  const post = pre + delta;
  return {
    deposits: total,
    depA,
    depB,
    shareA,
    shareB,
    share: shareA + shareB,
    pre,
    post,
    delta,
    guidelines: exceeds(SCREENS.guidelines, post, delta),
    bank: exceeds(SCREENS.bank, post, delta),
  };
}

/**
 * Every market of a level where both have offices.
 * @param {Record<string, number[]>} members - code -> entity triples
 * @param {number} a
 * @param {number} b
 * @returns {Map<string, object>} code -> mergeMarket result
 */
export function screenLevel(members, a, b) {
  const out = new Map();
  for (const [code, flat] of Object.entries(members || {})) {
    const r = mergeMarket(flat, a, b);
    if (r) out.set(code, r);
  }
  return out;
}
