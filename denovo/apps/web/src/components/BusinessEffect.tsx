import { businessesUi, performanceUi } from '@denovo/config';
import type { BusinessImpact, LineAhead, LineEffect } from '@denovo/sim';
import { formatMoney } from '@denovo/ui';
import { Fragment } from 'react';
import { monthOfGame } from '../business-words';
import { grantedText, reachedText, type Launch } from '../screens/businesses/launch-words';
import { lineName } from '../screens/businesses/words';
import { useGame } from '../state/game';
import styles from './DecisionPage.module.css';
import { Whole } from './Whole';

/** What must still go well for a business to open, and what the projection leaves out of it. */
export function aheadText({ line, reviews, allowed, ends, paid, opens, purchase }: LineAhead): string {
  const name = lineName(line);
  if (purchase) return `${name}: ${businessesUi.purchase.has.replace(/^The bank/, 'the bank')}. ${businessesUi.purchase.funded} No purchase is completed in this game.`;
  // What the projection has open is in its figures.
  if (opens !== undefined) return `${name} is set up in ${monthOfGame(opens)} with the payment signed for it, and works from the month after.`;
  const taken = reviews.map((review) => `${businessesUi.reviews[review.kind].replace(/^./, (first) => first.toLowerCase())}, due in ${monthOfGame(review.due)}`);
  const refused = reviews.some((review) => !review.granted) && ends === 'refused';
  const waits = taken.length > 0 ? ` It waits for ${taken.join('; for ')}.` : '';
  if (refused) return `${name} is not open yet.${waits} As the bank stands, an answer would be no.`;
  const when =
    allowed !== null
      ? taken.length > 0 ? ` If each is granted it may open in ${monthOfGame(allowed)}.` : ''
      : ends === 'expired' ? ' The board’s approval runs out before it may open, and is then to be renewed.' : ' It does not open within these months.';
  const money = paid ? '' : ' What it would earn is not counted: its owner has not signed to pay for setting it up.';
  return `${name} is not open yet.${waits}${when}${money}`;
}

/**
 * The lines beside the company's income, which they need not move by as much: what the books not listed change by, and the common
 * costs that only went from the one to the other. `listed`: the lines named above it. Their changes and the rest are the whole.
 */
export function besideText({ whole }: BusinessImpact, listed: readonly LineEffect[]): string[] {
  if (!whole || listed.length === 0) return [];
  const { rest, taken, left } = performanceUi.effect, signed = (value: number) => formatMoney(value, { signed: true });
  const others = whole.total - listed.reduce((sum, line) => sum + line.net - line.before, 0);
  return [
    ...(Math.abs(others) >= businessesUi.effect.least ? [rest.replace('{rest}', signed(others)).replace('{total}', signed(whole.total))] : []),
    ...(Math.abs(whole.taken) >= businessesUi.effect.least ? [(whole.taken > 0 ? taken : left).replace('{amount}', formatMoney(Math.abs(whole.taken)))] : []),
  ];
}

/** What a draft does to the lines of business themselves, under what it does to the bank: each line's own result, and what is conditional. */
export function BusinessEffect({ impact, launch = null }: { readonly impact: BusinessImpact; /** A business being started: how far the projection carries it, and what that takes for granted. */ readonly launch?: Launch | null }) {
  const now = useGame((s) => s.shell)?.month;
  const { ahead, months } = impact;
  const { shown: most, least } = businessesUi.effect;
  const lines = impact.lines.filter((line) => Math.abs(line.net - line.before) >= least);
  if (lines.length === 0 && ahead.length === 0 && !launch) return null;
  const started = launch?.approval?.line;
  const long = months > 12;
  const shown = lines.slice(0, most);
  return (
    <section aria-label="Effect on lines of business" className={styles.businesses}>
      <h3>Lines of business</h3>
      {lines.length > 0 ? (
        <>
          <p className={styles.muted}>{`Each line’s result over the ${months} months with your changes, after tax and its share of common costs${long ? '; under it, year by year' : ''}.`}</p>
          <dl className={styles.effects}>
            {shown.map((line) => (
              <div key={line.line}>
                <dt>{lineName(line.line)}</dt>
                <dd>{formatMoney(line.net)}</dd>
                <dd className={styles.note}>
                  <span className={styles.whole}>{formatMoney(line.net - line.before, { signed: true })}</span> against leaving things as they are
                </dd>
                {long ? <dd className={styles.note}>{line.years.map((net, year) => (
                      <Fragment key={year}>
                        {year > 0 ? ', ' : ''}
                        <span className={styles.whole}>{`Year ${year + 1} ${formatMoney(net)}`}</span>
                      </Fragment>
                    ))}</dd> : null}
              </div>
            ))}
          </dl>
          {lines.length > most ? <p className={styles.muted}>{`${lines.length - most} more move less.`}</p> : null}
          {besideText(impact, shown).map((says) => (
            <p key={says}>
              <Whole>{says}</Whole>
            </p>
          ))}
        </>
      ) : null}
      {launch && started && now ? (
        <>
          <p>{`${lineName(started)}: ${reachedText(launch, started, now)}`}</p>
          <p>{grantedText(launch, started, now)}</p>
        </>
      ) : null}
      {ahead.map((one) => (
        <p key={one.id}>{aheadText(one)}</p>
      ))}
      <details>
        <summary>What is not in these figures</summary>
        <p>{launch && launch.orders.length > 0 ? businessesUi.launched : businessesUi.projection}</p>
      </details>
    </section>
  );
}
