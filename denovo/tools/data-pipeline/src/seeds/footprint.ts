/**
 * Where each bank's loans are (05_markets_and_geography.md §3). Call reports give a bank's loans
 * by type but not by place, and the loan markets give each county's total, so the two are
 * reconciled here: a bank's book is first laid over the counties of its offices in proportion
 * to the deposits it gathers there; where the banks of a county would then hold more than the
 * county's bank-held stock, all are cut back in proportion; and what a bank could not place at
 * home is lent "remotely", in the counties whose local banks hold less than the stock.
 */
export interface FootprintInputs {
  banks: number;
  counties: number;
  /** One entry per bank and county with offices, sorted by bank then county. */
  pairs: readonly { inst: number; county: number; weight: number }[];
  /** Each bank's book, dollars. */
  book: ArrayLike<number>;
  /** Each county's stock of the market, all holders, dollars. */
  stock: ArrayLike<number>;
}

export interface Footprint {
  /** Dollars lent in each pair's county. */
  local: Float64Array;
  /** Dollars each bank lends outside the counties of its offices. */
  remote: Float64Array;
  /** Banks' share of every county's stock. */
  bankShare: number;
  /** Counties whose local banks were cut back. */
  cappedCounties: number;
}

export function buildFootprint(inputs: FootprintInputs): Footprint {
  const { pairs, book } = inputs;
  let bookTotal = 0;
  for (let b = 0; b < inputs.banks; b += 1) bookTotal += book[b] ?? 0;
  let stockTotal = 0;
  for (let c = 0; c < inputs.counties; c += 1) stockTotal += inputs.stock[c] ?? 0;
  const bankShare = stockTotal > 0 ? bookTotal / stockTotal : 0;

  const weightOfBank = new Float64Array(inputs.banks);
  for (const pair of pairs) weightOfBank[pair.inst] = (weightOfBank[pair.inst] ?? 0) + pair.weight;
  const local = new Float64Array(pairs.length);
  const wanted = new Float64Array(inputs.counties);
  pairs.forEach((pair, i) => {
    const total = weightOfBank[pair.inst] ?? 0;
    local[i] = total > 0 ? ((book[pair.inst] ?? 0) * pair.weight) / total : 0;
    wanted[pair.county] = (wanted[pair.county] ?? 0) + (local[i] ?? 0);
  });
  let cappedCounties = 0;
  const fit = new Float64Array(inputs.counties).fill(1);
  for (let c = 0; c < inputs.counties; c += 1) {
    const room = (inputs.stock[c] ?? 0) * bankShare;
    if ((wanted[c] ?? 0) > room) {
      fit[c] = room / (wanted[c] ?? 1);
      cappedCounties += 1;
    }
  }
  const placed = new Float64Array(inputs.banks);
  pairs.forEach((pair, i) => {
    local[i] = (local[i] ?? 0) * (fit[pair.county] ?? 1);
    placed[pair.inst] = (placed[pair.inst] ?? 0) + (local[i] ?? 0);
  });
  const remote = Float64Array.from({ length: inputs.banks }, (_, b) => Math.max(0, (book[b] ?? 0) - (placed[b] ?? 0)));
  return { local, remote, bankShare, cappedCounties };
}
