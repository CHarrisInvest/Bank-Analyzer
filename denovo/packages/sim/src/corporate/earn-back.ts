import type { Forecast } from '../game/loop';

/** Crossover of like-dated per-share paths, measured from settlement.
 * Report only crossings sustained through the last paired observation. */
export function compareCommon(base: Forecast, changed: Forecast, settle: number) {
  const event = changed.common?.find((p) => p?.month === settle)?.transaction;
  // Compare the same economic interest even when the denomination changed.
  const result = event?.result;
  const units = result?.dilution === 0 ? result.after / result.before : 1;
  const path = (changed.common ?? []).flatMap((v, i) => {
    const prior = base.common?.[i];
    if (!v || !prior || v.failed || prior.failed || v.month < settle || v.month !== prior.month) return [];
    return [
      {
        month: v.month,
        eps: v.eps - prior.eps / units,
        tbvps: v.tbvps - prior.tbvps / units,
        value: v.value === null || prior.value === null ? null : v.value - prior.value / units,
        shares: v.shares - prior.shares * units,
      },
    ];
  });
  const executed = changed.common?.find((p) => p?.month === settle)?.transaction?.status === 'settled';
  const failed = !!base.failure || !!changed.failure;
  const complete =
    !failed && base.simulatedMonths === base.requestedMonths && changed.simulatedMonths === changed.requestedMonths;
  function earnBack(key: 'eps' | 'tbvps') {
    if (!executed || event?.result?.dilution === 0 || !path[0]?.shares || !complete) return null;
    const first = path[path.findLastIndex((p) => p[key] < 0) + 1];
    return first ? first.month - settle : null;
  }
  return {
    conditional: !!event?.book?.q.market,
    path,
    executed,
    event,
    complete,
    failed,
    epsMonths: earnBack('eps'),
    bookMonths: earnBack('tbvps'),
    through: path.at(-1)?.month ?? null,
  };
}
