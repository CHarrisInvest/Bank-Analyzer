import type { BusinessCase, SbaDesk } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { roundHalfAway as round } from '../core/money';
import { exp, log } from '../core/dmath';
import { exposure } from './powers';

export const programs = ['sba_7a', 'sba_504_first', 'usda_bi'];
export function seven(c: Catalog) {
  return c.loans.findIndex((x) => x.id === 'sba_7a');
}
export function terms(c: Catalog, principal: number, identified = true) {
  const q = c.config.sba,
    p = c.loans[seven(c)],
    g = c.config.programs.guarantees.sba_7a;
  if (!g || !p?.guarantee || !Number.isSafeInteger(principal) || principal <= 0)
    throw Error('Invalid 7(a) file');
  const share = identified && principal <= q.small ? q.high : p.guarantee.share;
  const covered = Math.min(identified ? q.limit : Infinity, round(principal * share));
  const match = (x: { upTo: number | null }) => x.upTo === null || principal <= 100 * x.upTo;
  return {
    covered,
    upfront: round(covered * (g.upfrontFee.find(match)?.share ?? 0)),
    cap: g.spreadCap?.find(match)?.spread ?? 0,
    annual: g.annualFee,
  };
}
// At closing there is no accrued interest. The minimum contractual strip
// compensates the operator. Only the excess has separable fair value.
export function quote(
  c: Catalog,
  gross: number,
  covered: number,
  share: number,
  fee: number,
  spread: number,
  months: number,
) {
  const q = c.config.sba;
  if (fee < q.minimum || fee > q.maximum || covered > gross || share < 0 || share > 1 || months <= 0)
    throw Error('Invalid sale');
  const sold = round(covered * share);
  const rate = Math.min(
    q.prices[2],
    Math.max(
      q.prices[0],
      q.prices[1] +
        q.duration * (spread - q.referenceSpread - (fee - q.minimum)) +
        (q.perYear * (months - Number(c.loans[seven(c)]?.term.months))) / 12,
    ),
  );
  const premium = round(sold * rate),
    proceeds = sold + premium;
  const life = Math.min(months, 12 * q.duration);
  const right = round(
    ((sold * (fee - q.minimum)) / q.discount) * (1 - exp(-life * log(1 + q.discount / 12))),
  );
  // Relative fair values, par proxy for the retained interest. The residual
  // discount accretes through the existing deferred loan yield account.
  const basis = round((gross * (proceeds + right)) / (gross + premium + right));
  return {
    sold,
    rate,
    premium,
    proceeds,
    right,
    basis,
    discount: basis - sold,
    gain: proceeds + right - basis,
    held: gross - sold,
  };
}
export function sweep(c: Catalog, b?: BusinessCase, d?: SbaDesk, allocated?: number) {
  const q = c.config.sba,
    r = b?.terms.route,
    partner = r?.mode === 'partner',
    seats = r && 'producers' in r ? r.producers : 1;
  const ramp = r && 'rampMonths' in r ? r.rampMonths : q.ramp,
    setup = r ? exposure(r) : q.setup;
  const g = terms(c, q.ticket),
    p = c.loans[seven(c)];
  if (!p) throw Error('Missing program');
  const prior = d?.history.slice(-12).reduce((v, h) => v + h.files, 0) ?? 0;
  return q.prices.flatMap((price) =>
    q.shares.flatMap((share) =>
      [q.minimum, q.maximum].flatMap((fee) =>
        [false, true].map((stress) => {
          const capacity = Math.floor(
            12 * seats * q.files * (stress ? q.stress : 1) * (d?.policy.utilization ?? 1),
          );
          const fixed = (partner ? 0 : 12 * (q.platform + q.seat * seats)) + (allocated ?? q.shared);
          const sold = g.covered * share;
          // Flat one-year production, half-year average balances. Keep expected
          // dollar loss on the unguaranteed tail unchanged when a strip sells.
          const revenue = sold * (price + (fee - q.minimum) / 2);
          const contribution = round(
            revenue * (partner ? r.bankShare : 1) +
              ((q.ticket - sold) * q.margin -
                q.ticket * (stress ? p.credit.severeNco : p.credit.ttcNco) -
                g.covered * g.annual +
                sold * q.minimum) /
                2 -
              q.processing -
              6 * (stress ? q.lateCost : q.perFile),
          );
          const value = (n: number) => n * contribution - fixed - Math.floor(n / (seats * q.stepAt)) * q.step;
          const crossings = [];
          for (let n = 1; n <= capacity; n++) {
            const before = value(n - 1),
              after = value(n);
            if (before < 0 !== after < 0) crossings.push({ n, before, after });
          }
          const next = crossings.find((x) => x.after >= 0 && x.n > prior);
          return {
            price,
            share,
            fee,
            stress,
            capacity,
            contribution,
            fixed,
            crossings,
            distance: value(Math.min(prior, capacity)) >= 0 ? 0 : next ? next.n - prior : null,
            cases: q.volumes.map((v) => {
              const files = Math.floor(v * capacity);
              let total = -setup,
                payback: number | null = null;
              for (let m = 1; m <= q.horizon; m++) {
                total += round(value(Math.floor(files * Math.min(1, m / ramp))) / 12);
                if (total < 0) payback = null;
                else payback ??= m;
              }
              return { files, annual: value(files), payback: value(files) > 0 ? payback : null };
            }),
          };
        }),
      ),
    ),
  );
}
