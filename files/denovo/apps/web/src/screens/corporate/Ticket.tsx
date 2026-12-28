import { guidanceConfig } from '@denovo/config';
import type { DecisionPatch } from '@denovo/sim';
import { Button, Dialog, Panel, formatMoneyFull } from '@denovo/ui';
import { useEffect, useState, useRef, type ReactNode } from 'react';
import { companyText } from '../../business-words';
import { engine } from '../../engine/client';
import type { ForecastApi } from '../../engine/api';
import { askForecaster } from '../../engine/forecast-client';
import { useAsk, useProjection } from '../../state/use-ask';
import { useGame } from '../../state/game';
import { limitTables, notes } from './record-tables';
import { CapitalPath } from './CapitalPath';
import { Records } from './Records';
import { cash, count, counterText, pct, css, Facts, Grid, useDate, words } from './display';

type Review = ReturnType<ForecastApi['review']>;
function Effects({ v }: { v: Review }) {
  const at = useDate();
  const p = v.projection;
  const q = v.issue;
  const sub = v.subscription;
  const trial = v.limits;
  const comparison = p?.comparison;
  const end = comparison?.path.at(-1);
  return (
    <div className={css.stack}>
      {q ? (
        <Facts
          items={{
            Subscribed: cash(q.subscribed),
            Coupon: pct(q.coupon),
            Benchmark: pct(q.benchmark),
            'Market yield': pct(q.marketYield),
            'Gross proceeds': cash(q.proceeds),
            Available: q.available ? 'Yes' : 'No',
            Margin: pct(q.margin),
            Grade: q.grade,
            Spread: pct(q.spread),
            Underwriting: cash(q.underwriting),
            Legal: cash(q.legal),
            'Net proceeds': cash(q.net),
          }}
        />
      ) : null}
      {sub ? (
        <Facts
          items={{
            'Indicative shares': count(sub.filled),
            Gross: cash(sub.gross),
            Fees: cash(sub.fees),
            'Excise tax': cash(sub.tax),
            'Net to issuer': cash(sub.net),
          }}
        />
      ) : null}
      {trial ? (
        <>
          <p>
            Non-objection {trial.nonObjection ? 'required' : 'not indicated'}.{' '}
            {trial.reasons.map(companyText).join(' ') || 'No current block in the amount test.'}
          </p>
          <Records title="How the limit is reached" note={notes.limits} tables={() => limitTables([trial])} />
        </>
      ) : null}
      {v.minutes.map((m, i) => (
        <p key={i}>
          <strong>Board decision ({words(m.decision)})</strong> {companyText(m.reason)} {counterText(m.counter)}{' '}
          {m.vote
            ? 'Owner vote ' +
              count(m.vote.yes) +
              ' of ' +
              count(m.vote.eligible) +
              (m.vote.passed ? ' in favor: passed' : ' in favor: failed')
            : ''}
        </p>
      ))}
      {p ? (
        <>
          <p role="status">
            Consensus over {p.impact.months} matched months. Net income change{' '}
            {formatMoneyFull(p.impact.netIncome, { signed: true })}. Leverage change {pct(p.impact.leverageRatio)}
          </p>
          {p.impact.changed.failure || p.impact.baseline.failure ? (
            <p className={css.warn}>
              Bank closure: applied {at(p.impact.baseline.failure?.month)}, proposed {at(p.impact.changed.failure?.month)}.
              Endpoints may differ.
            </p>
          ) : null}
          <div className={css.scroll} tabIndex={0}>
            <table className={css.table}>
              <thead>
                <tr>
                  <th>End of path</th>
                  <th>Applied</th>
                  <th>Proposed</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['Months', p.applied.months, p.proposed.months],
                  ['Bank cash', cash(p.applied.bankCash), cash(p.proposed.bankCash)],
                  ['Bank CET1', cash(p.applied.bankCet1), cash(p.proposed.bankCet1)],
                  ['Leverage', pct(p.applied.leverage), pct(p.proposed.leverage)],
                  ['EPS¹', cash(p.applied.eps), cash(p.proposed.eps)],
                  ['TBVPS¹', cash(p.applied.tbvps), cash(p.proposed.tbvps)],
                  ['Shares', count(p.applied.shares), count(p.proposed.shares)],
                  ['Parent capacity', cash(p.applied.downstream), cash(p.proposed.downstream)],
                  ['Parent cash', cash(p.applied.books?.parent.cash), cash(p.proposed.books?.parent.cash)],
                  ['Bank rating', p.applied.rating?.bank.grade, p.proposed.rating?.bank.grade],
                  ['Parent rating', p.applied.rating?.parent?.grade ?? '—', p.proposed.rating?.parent?.grade ?? '—'],
                  [
                    'Annual consensus',
                    cash(p.applied.market?.consensus?.annual.eps),
                    cash(p.proposed.market?.consensus?.annual.eps),
                  ],
                  ['Sentiment', count(p.applied.board?.sentiment), count(p.proposed.board?.sentiment)],
                ].map(([name, b, a]) => (
                  <tr key={name}>
                    <th>{name}</th>
                    <td>{b}</td>
                    <td>{a}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <CapitalPath months={p.path} />
          <p className={css.muted}>
            ¹ Each path uses its own share units. Compare splits using adjusted changes below. Competition stays fixed.
            Shocks and future trading volume are excluded.
          </p>
          {p.proposed.service?.map((x) => (
            <p key={x.id}>
              Financing projected in {at(x.month)} ({x.status}). {companyText(x.reason)}
            </p>
          ))}
          {p.proposed.payments.map((x, i) => (
            <p key={i}>
              {at(x.month)} ({cash(x.amount)} {x.status}). {companyText(x.reason)}
            </p>
          ))}
          {p.transactions?.map((x) => (
            <p key={x.id}>
              {at(x.month)} ({words(x.status)}). {companyText(x.reason)}
            </p>
          ))}
          {comparison ? (
            <>
              <p>
                {comparison.conditional ? 'Conditional on the filing book for one tranche. ' : ''}
                {comparison.executed ? 'Settles in this projection.' : 'No projected settlement.'} Sustained earn-back from
                settlement, in months. A dash means no supported crossing within this path.
              </p>
              <Facts
                items={{
                  'Adjusted EPS change': cash(end?.eps),
                  'TBVPS change': cash(end?.tbvps),
                  'EPS earn-back': comparison.epsMonths,
                  'Book earn-back': comparison.bookMonths,
                }}
              />
              <Grid
                title="Adjusted per-share changes"
                rows={comparison.path.map((x) => ({
                  Month: x.month,
                  'Δ EPS': x.eps,
                  'Δ TBVPS': x.tbvps,
                  'Δ shares': x.shares,
                }))}
                units={{ Month: 'date', 'Δ EPS': 'money', 'Δ TBVPS': 'money' }}
              />
            </>
          ) : null}
          <p className={css.muted}>{notes.ticket}</p>
        </>
      ) : (
        <p role="alert">
          Unavailable on these terms.{' '}
          {v.minutes.some((m) => !m.accepted)
            ? 'Review the board response and change the proposal. Submitting this refusal only records the minutes.'
            : v.restriction ? companyText(v.restriction) : 'Check the issuer, outstanding orders, dates and limits.'}
        </p>
      )}
    </div>
  );
}
export function Ticket({
  title,
  topic,
  patch,
  children,
  terms,
  problem,
  reset,
}: {
  title: string;
  topic: string;
  patch: DecisionPatch;
  children?: ReactNode;
  terms: Record<string, ReactNode>;
  problem?: string | undefined;
  reset: () => void;
}) {
  const [open, show] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const { revision, shell, advancing, switching, submit, setPendingDraft } = useGame();
  const peers = useAsk(async (c) => (await c.peers())?.group ?? null, 'peers', 0).value;
  const range = peers?.figures.equityToAssets;
  const help = guidanceConfig.controls['corporate' + topic];
  const blocked =
    problem ??
    (JSON.stringify(patch, (_, v: unknown) =>
      typeof v === 'number' && !Number.isFinite(v) ? 'invalid number' : v,
    ).includes('invalid number')
      ? 'Enter all required numbers. Use dollars and cents for cash.'
      : null);
  const answer = useProjection(
    async (r) => {
      const note = patch.instrument?.action === 'buyBond' ? await engine().noteDraft(patch, r) : null;
      return askForecaster<Review>(r, (w) => w.review(patch, note ?? undefined));
    },
    blocked || shell?.status !== 'active' ? '' : JSON.stringify(patch),
    240,
  );
  const v = answer.value;
  const refuse = v?.minutes.some((m) => !m.accepted);
  const allowed = v && (v.result.ok || refuse) && !busy && !advancing && !switching;
  useEffect(() => {
    setPendingDraft('Review terms');
    return () => setPendingDraft(null);
  }, [setPendingDraft]);
  const confirm = async () => {
    if (lock.current || !allowed) return;
    lock.current = true;
    setBusy(true);
    try {
      await submit(patch, revision);
    } finally {
      lock.current = false;
      setBusy(false);
      show(false);
    }
  };
  return (
    <Panel title={title}>
      <div className={css.stack}>
        <div className={css.split}>
          <div className={css.stack}>
            <div className={css.fields}>{children}</div>
            <Facts items={terms} />
            {blocked ? <p role="status">{blocked}</p> : null}
            <div className={css.actions}>
              <Button onClick={reset}>Discard draft</Button>
              <Button variant="primary" disabled={!allowed} onClick={() => show(true)}>
                Review terms
              </Button>
            </div>
          </div>
          <aside className={css.guide} aria-label="Guidance" tabIndex={0}>
            <h2>{title}</h2>
            <p>{help?.what}</p>
            <h3>What it affects</h3>
            <p>{help?.affects.join(', ')}</p>
            <p>{help?.risks}</p>
            <p className={css.muted}>
              {range && peers
                ? 'Equity as a share of assets for ' +
                  peers.label +
                  ' across ' +
                  count(peers.banks) +
                  ' banks. Median ' +
                  pct(range.median) +
                  ', middle half ' +
                  pct(range.p25) +
                  ' to ' +
                  pct(range.p75)
                : 'No comparable equity band in this market.'}
            </p>
            <p className={css.muted}>
              Draft versus applied decisions over 12 months. <a href="#/play/industry/peers">Compare filed peers</a>
            </p>
            {answer.failed ? (
              <p role="alert">
                Preview unavailable. <Button onClick={answer.retry}>Retry preview</Button>
              </p>
            ) : answer.pending ? (
              <p role="status">Calculating…</p>
            ) : v ? (
              <Effects v={v} />
            ) : null}
          </aside>
        </div>
        <Dialog
          open={open && !!v}
          onOpenChange={show}
          title={title}
          width="wide"
          description="This decision is yours in every management style. Consent alone does not settle a transaction."
          footer={
            <>
              <Button onClick={() => show(false)}>Go back</Button>
              <Button variant="primary" disabled={!allowed} onClick={() => void confirm()}>
                {refuse ? 'Submit for the record' : 'Authorize instruction'}
              </Button>
            </>
          }
        >
          <div className={css.stack}>
            <Facts items={terms} />
            <p>{help?.risks}</p>
            {v ? <Effects v={v} /> : null}
          </div>
        </Dialog>
      </div>
    </Panel>
  );
}
