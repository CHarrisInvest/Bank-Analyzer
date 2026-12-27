/** The end of a business's agreement on its own page: the link to Partnerships where an outside company is part of it, and the form that makes it longer where none is (piece 1 before Stage 36). */
import { partnershipsUi } from '@denovo/config';
import type { MonthRef, OwnAgreement, PartnershipsView } from '@denovo/sim';
import { Panel } from '@denovo/ui';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { monthNameAt } from '../../../figures';
import { monthName } from '../../../labels';
import { useView } from '../../../state/use-view';
import table from '../../decision-table.module.css';
import styles from '../Businesses.module.css';
import { partnershipsPath, runsText } from '../partnership-words';
import { Longer } from '../Partnerships';
import { center, useAsked } from '../use-chosen';
import { useSaid } from '../use-said';
import { renewLink, type Business } from '../words';

const { own: words, ends } = partnershipsUi;

/** What stands beside the month its agreement ends in: the way to make it longer, and nothing where it winds down. */
export function RenewLink({ business, view }: { readonly business: Pick<Business, 'id' | 'status'>; readonly view: Pick<PartnershipsView, 'agreements' | 'own'> | null }) {
  const row = view?.agreements.find((one) => one.business === business.id && one.renewal.how === 'order');
  if (business.status === 'runoff') return null;
  if (row)
    return (
      <a className={styles.link} href={`#${partnershipsPath}?with=${row.key}`}>
        Renew it under Partnerships
      </a>
    );
  return view?.own.some((one) => one.business === business.id) ? (
    <a className={styles.link} href={renewLink(business.id)}>
      {words.link}
    </a>
  ) : null;
}
export function AgreementEnd({ business }: { readonly business: Pick<Business, 'id' | 'status'> }) {
  return <RenewLink business={business} view={useView((engine) => engine.partnerships(), [])} />;
}

/** The words of the panel, pure, so that they are tested on every state it can be read in. */
export const ownText = ({ until }: Pick<OwnAgreement, 'until'>, now: MonthRef): string =>
  until < now.period ? words.ended.replace('{month}', monthNameAt(now, until)) : `${words[until === now.period ? 'now' : 'runs'].replace('{month}', monthNameAt(now, until))} ${ends.stops}`;

/** An agreement no outside company is part of: when it ends, and the order that makes it longer. */
export function OwnRenewal({ business, now }: { readonly business: number; readonly now: MonthRef }) {
  const own = useView((engine) => engine.partnerships(), [])?.own.find((one) => one.business === business), asked = useAsked('order') === 'renew' && own !== undefined;
  const { done, line, say } = useSaid(now, own !== undefined && own.renewal.signed !== null), navigate = useNavigate(), box = useRef<HTMLDivElement>(null);
  // The end of the agreement, and what stands against a restart, lead here: the panel takes the focus, and the address is as it was, so that the link leads here again.
  useEffect(() => {
    if (!asked) return;
    box.current?.focus({ preventScroll: true });
    if (box.current) center(box.current);
    void navigate({ to: '/play/businesses/line/$id', params: { id: String(business) }, replace: true });
  }, [asked, business, navigate]);
  if (!own) return null;
  const { renewal } = own;
  return (
    <div ref={box} tabIndex={-1} role="group" aria-label={words.title}>
      <Panel title={words.title}>
        <div className={table.stack}>
          {line}
          {renewal.signed !== null ? (
            done === null ? <p role="status">{`Its renewal is signed for ${monthName(now)}. ${runsText(now, renewal.signed)}`}</p> : null
          ) : (
            <>
              <p>{ownText(own, now)}</p>
              {renewal.why !== null || !renewal.agreement ? <p>{`Not now. ${renewal.why ?? ''}`.trim()}</p> : <Longer key={now.period} agreement={renewal.agreement} now={now} onSigned={() => say('its renewal.')} />}
            </>
          )}
        </div>
      </Panel>
    </div>
  );
}
