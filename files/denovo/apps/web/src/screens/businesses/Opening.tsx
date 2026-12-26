/** What stands between an approval and the opening, on the business's own page: an approval that ran out and is to be renewed, and the money that sets it up. */
import { bankConfig, guidanceConfig } from '@denovo/config';
import type { MonthRef, OpeningMoney } from '@denovo/sim';
import { Button, Panel } from '@denovo/ui';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { stopOf } from '../../business-words';
import { BusinessEffect } from '../../components/BusinessEffect';
import { NumberField } from '../../components/NumberField';
import { monthNameAt } from '../../figures';
import { monthName } from '../../labels';
import { useGame } from '../../state/game';
import { useSigned } from '../../state/signed';
import { useImpact } from '../../state/use-impact';
import { useView } from '../../state/use-view';
import table from '../decision-table.module.css';
import { payerOf } from './launch-words';
import { Stops } from './LineDetail';
import { SignOrder, TopicWords } from './Orders';
import styles from './Businesses.module.css';
import { dollars, type Business } from './words';

const renewal = guidanceConfig.controls['businessRenew'];

/** The board's approval ran out on the way: the same terms are put to it again. */
export function Renewal({ business, now }: { readonly business: Business; readonly now: MonthRef }) {
  const signed = useSigned();
  const submit = useGame((s) => s.submit);
  const [busy, setBusy] = useState(false);
  // In the month it could open an approval that ends with it is renewed before it is found to have run out.
  const ended = business.status === 'expired' || (business.status === 'building' && business.earliest === now.period && business.consent + bankConfig.governance.expires <= now.period);
  const asked = ended && !business.pending;
  const patch = useMemo(() => (asked ? signed({ business: { id: business.id, action: 'renew' } }) : null), [asked, signed, business.id]);
  const impact = useImpact(patch);
  if (!patch) return null;
  return (
    <Panel title="Renew its approval">
      <div className={table.stack}>
        <p>{renewal?.what}</p>
        <p>{`What it affects: ${(renewal?.affects ?? []).map((text) => text.replace(/^./, (first) => first.toLowerCase())).join(', ')}.`}</p>
        <p className={table.muted}>{renewal?.risks}</p>
        {impact.retry ? (
          <p role="alert">
            The projection is not available. <Button onClick={impact.retry}>Try again</Button>
          </p>
        ) : impact.refused ? (
          <p role="status" className={table.outside}>{`This would be refused. ${impact.refused}`}</p>
        ) : impact.businesses ? (
          <BusinessEffect impact={impact.businesses} />
        ) : (
          <p role="status">{impact.pending ? 'Calculating' : ''}</p>
        )}
        <p>
          <Button
            variant="primary"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void submit(patch).finally(() => setBusy(false));
            }}
          >
            {`Renew the approval in ${monthName(now)}`}
          </Button>
        </p>
      </div>
    </Panel>
  );
}

/** Each payment that opens it, what it comes to and from when it can be signed. Pure, so that its words are tested on businesses of every kind. */
export function OpeningOrders({ money, business, now, children }: { readonly money: OpeningMoney; readonly business: Pick<Business, 'terms'>; readonly now: MonthRef; /** What signs the payment that comes next. */ readonly children?: ReactNode }) {
  const { company, least, proposed, setup, from, next } = money, payer = payerOf(business.terms.line), forming = next.action === 'capitalize';
  const early = now.period < from;
  return (
    <Panel title="What opens it" flush>
      <p className={table.note}>
        {forming ? 'It is approved. Two payments open it, each an order of a month of its own: first the capital that forms its company, then the cost of setting it up.' : company ? 'Its company has its capital. One more payment opens it.' : 'It is approved. One payment opens it.'} Nobody is hired and nothing is earned before.
      </p>
      <table className={table.table}>
        <thead>
          <tr>
            <th scope="col">Payment</th>
            <th scope="col">Amount</th>
            <th scope="col">When</th>
          </tr>
        </thead>
        <tbody>
          {forming ? (
            <tr>
              <th scope="row" className={table.lead}>
                {`${payer} forms the company on its first capital`}
              </th>
              <td className={table.prose}>{`At least ${dollars(least)}${proposed > least ? `. ${dollars(proposed)} would also carry its first months.` : ''}`}</td>
              <td className={table.prose}>{next.signed ? `Signed for ${monthName(now)}` : `From ${monthNameAt(now, Math.max(from, now.period))}`}</td>
            </tr>
          ) : null}
          <tr>
            <th scope="row" className={table.lead}>
              {`${company ? 'The company' : 'The bank'} pays to set it up`}
            </th>
            <td className={table.prose}>{`${dollars(setup)}, exactly as signed`}</td>
            <td className={table.prose}>{forming ? 'The month after its capital' : next.signed ? `Signed for ${monthName(now)}` : `From ${monthNameAt(now, Math.max(from, now.period))}`}</td>
          </tr>
        </tbody>
      </table>
      {next.why && !early ? (
        <div className={table.noteBlock}>
          <p className={table.outside}>{`${!forming ? 'The payment' : children ? `A first capital of ${dollars(proposed)}` : 'The first capital'} would be refused in ${monthName(now)}.`}</p>
          <Stops stops={[stopOf(next.why)]} />
        </div>
      ) : null}
      {children}
    </Panel>
  );
}

/** Signs the payment that comes next: the first capital, which the player sets, or the cost of setting it up, exactly as it was signed. */
function Pay({ money, business, now }: { readonly money: OpeningMoney; readonly business: Business; readonly now: MonthRef }) {
  const { least, proposed, next } = money, forming = next.action === 'capitalize';
  const [typed, setTyped] = useState((proposed / 100).toLocaleString('en-US'));
  const [signed, setSigned] = useState<{ readonly period: number; readonly text: string } | null>(null);
  const said = useRef<HTMLParagraphElement>(null);
  const done = signed?.period === now.period ? signed.text : null;
  const open = !next.signed && now.period >= money.from;
  const figure = Number(typed.replace(/[\s,$]/g, '')), holds = typed.trim() !== '' && Number.isFinite(figure) && figure * 100 >= least && figure <= 1e12;
  const amount = forming ? Math.round(figure * 100) : next.amount;
  if (!open && done === null) return null;
  return (
    <div className={table.noteBlock}>
      <p ref={said} tabIndex={-1} role="status" className={done === null ? 'sr-only' : undefined}>
        {done}
      </p>
      {open ? (
        <section className={styles.block} aria-label={forming ? 'Pay in its first capital' : 'Pay to set it up'}>
          <TopicWords topic={forming ? 'businessCapital' : 'businessCommit'} />
          {forming ? <NumberField label="First capital" prefix="$" value={typed} onChange={setTyped} hint={`At least ${dollars(least)}.`} error={holds ? undefined : `Enter ${dollars(least)} or more.`} /> : null}
          <SignOrder
            order={!forming || holds ? { entityOrders: [{ action: next.action, id: business.id, amount }] } : null}
            sign={forming ? 'Pay in the first capital' : `Pay ${dollars(next.amount)} to set it up`}
            onSigned={() => {
              setSigned({ period: now.period, text: `Signed for ${monthName(now)}. It is paid as the month is played.` });
              // The button that signed it is gone with its order: what says so takes the focus.
              requestAnimationFrame(() => said.current?.focus());
            }}
          />
        </section>
      ) : null}
    </div>
  );
}
export function Opening({ business, now }: { readonly business: Business; readonly now: MonthRef }) {
  const money = useView((engine) => engine.openingMoney(business.id), [business.id]);
  return money ? (
    <OpeningOrders money={money} business={business} now={now}>
      <Pay key={money.next.action} money={money} business={business} now={now} />
    </OpeningOrders>
  ) : null;
}
