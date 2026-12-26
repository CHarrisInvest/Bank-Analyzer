/** What the player may order for a business, on its own page: each order that is open now with its words, what follows from it, its projection and its signing; and why the rest are not open. */
import { beyondUsual, businessesUi, businessOrdersUi, guidanceConfig, handoverFacts, handoverFields, handoverHolds, handoverOf, launchForm, type LaunchField } from '@denovo/config';
import type { BusinessAct, OrdersOpen, PayIn } from '@denovo/sim';
import { Button, Panel, cx } from '@denovo/ui';
import { useMemo, useState, type ReactNode } from 'react';
import { stopOf, type Stop } from '../../business-words';
import { NumberField } from '../../components/NumberField';
import { OrderProjection } from '../../components/OrderProjection';
import { monthName } from '../../labels';
import { useGame } from '../../state/game';
import { useSigned, type UndatedOrders } from '../../state/signed';
import { useImpact } from '../../state/use-impact';
import { useView } from '../../state/use-view';
import table from '../decision-table.module.css';
import styles from './Businesses.module.css';
import { Stops } from './LineDetail';
import { drawUp, Facts, TermFields, type Changes } from './TermFields';
import { filled, payTexts, standsOf } from './restart-words';
import { useSaid } from './use-said';
import { closingTexts, worthOf, worthText } from './terms-words';
import { isSpent, type Business, type BusinessesView } from './words';

const words = businessOrdersUi;
const acts = Object.keys(words.acts) as BusinessAct[];
const NO_MONTH = { year: 0, monthOfYear: 1, period: -1 };

/** The words of a topic of the guidance config, set where the control stands: what it is, what it affects, and what it risks. */
export function TopicWords({ topic, risks = true }: { readonly topic: string; /** Left out where what follows is told beside it for this very business. */ readonly risks?: boolean }) {
  const told = guidanceConfig.controls[topic];
  if (!told) return null;
  return (
    <>
      <p>{told.what}</p>
      <p>{`What it affects: ${told.affects.map((text) => text.replace(/^./, (first) => first.toLowerCase())).join(', ')}.`}</p>
      {risks ? <p className={table.muted}>{told.risks}</p> : null}
      <p className={table.muted}>{told.peers}</p>
    </>
  );
}

/** One order drawn up: its projection, and the button that signs it. `order` is null while the form holds something to put right. */
export function SignOrder({ order, sign, onSigned }: { readonly order: UndatedOrders | null; readonly sign: string; readonly onSigned: () => void }) {
  const signed = useSigned();
  const submit = useGame((s) => s.submit);
  const month = useGame((s) => s.shell?.month);
  const [busy, setBusy] = useState(false);
  const key = JSON.stringify(order);
  // The same order is the same patch, however often the form is drawn.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const patch = useMemo(() => (order ? signed(order) : null), [signed, key]);
  const impact = useImpact(patch, true);
  if (!month) return null;
  return (
    <>
      {patch ? <OrderProjection impact={impact} /> : null}
      <p>
        <Button
          variant="primary"
          disabled={busy || !patch}
          onClick={() => {
            if (!patch) return;
            setBusy(true);
            void submit(patch)
              .then((result) => (result.ok ? onSigned() : undefined))
              .finally(() => setBusy(false));
          }}
        >
          {`${sign} in ${monthName(month)}`}
        </Button>
      </p>
    </>
  );
}

interface FormProps {
  readonly business: Business;
  readonly open: OrdersOpen;
  readonly onSigned: () => void;
}
const amountOf = (text: string): number | null => {
  const value = Number(text.replace(/[\s,$]/g, ''));
  return text.trim() === '' || !Number.isFinite(value) || value < 1 || value > 1e12 ? null : Math.round(value * 100);
};

function Offer({ business, onSigned }: FormProps) {
  const likely = worthOf(business)?.likely ?? 0;
  const [price, setPrice] = useState(likely > 0 ? Math.round(likely / 100).toLocaleString('en-US') : '');
  const [part, setPart] = useState('100');
  const askingCents = amountOf(price);
  const share = Number(part), partHolds = part.trim() !== '' && share > 0 && share <= 100;
  return (
    <>
      <p>{words.sale.buyer}</p>
      <p>{worthText(business)}</p>
      <div className={styles.terms}>
        <NumberField label="Price asked" prefix="$" value={price} onChange={setPrice} hint="For the part offered, in dollars." error={price !== '' && askingCents === null ? 'Enter an amount of $1 or more.' : undefined} />
        <NumberField label="Part of its customers offered" suffix="%" value={part} onChange={setPart} hint="All of them, or a part." error={partHolds ? undefined : 'Enter a figure over 0% and up to 100%.'} />
      </div>
      <SignOrder order={askingCents !== null && partHolds ? { business: { action: 'offer', id: business.id, askingCents, share: share / 100 } } : null} sign={words.acts.offer.sign} onSigned={onSigned} />
    </>
  );
}

function Handover({ business, open, onSigned }: FormProps) {
  const month = useGame((s) => s.shell?.month);
  const [changes, setChanges] = useState<Changes>({});
  const [told, setTold] = useState<LaunchField | null>(null);
  const proposed = open.handover;
  if (!proposed || !month) return null;
  const { terms, problems } = drawUp(proposed, changes, month.period);
  // The same rule as at a launch: nobody pays less than is usual or claims more, whatever form drew the terms up.
  const wrong = !handoverHolds(terms) ? launchForm.together : beyondUsual(terms, proposed).length > 0 ? launchForm.beyond : null;
  const facts = handoverFacts(terms), given = facts.filter((fact) => fact.given), stated = facts.filter((fact) => !fact.given);
  return (
    <>
      <TermFields terms={terms} fields={handoverFields(terms, proposed)} changes={changes} problems={problems} now={month.period} set={(path, value) => setChanges((all) => ({ ...all, [path]: value }))} explain={setTold} />
      {business.standing.again ? null : <p className={table.outside}>{words.closing.handed}</p>}
      {told ? <p className={table.muted}>{`${told.label}. ${told.what} ${told.risks ?? ''}`.trim()}</p> : null}
      {given.length > 0 ? (
        <section aria-label="What comes with these terms">
          <Facts facts={given} now={month} given />
        </section>
      ) : null}
      {stated.length > 0 ? (
        <section aria-label="What signing states">
          <p>Signing states:</p>
          <Facts facts={stated} now={month} />
        </section>
      ) : null}
      {wrong === null ? null : (
        <p role="alert" className={table.outside}>
          {wrong}
        </p>
      )}
      <SignOrder order={wrong === null && Object.keys(problems).length === 0 ? { business: { action: 'convert', id: business.id, ...handoverOf(terms) } } : null} sign={words.acts.convert.sign} onSigned={onSigned} />
    </>
  );
}

/** What a company lacks, when money paid in works, and what it does. Pure, so that its words are tested. */
export function PayTexts({ pay, stopped }: { readonly pay: PayIn; readonly stopped: boolean }) {
  return (
    <ul className={styles.stops}>
      {payTexts(pay, stopped).map((text) => (
        <li key={text}>{text}</li>
      ))}
    </ul>
  );
}
/** What a company lacks, paid in by its owner as capital. */
function PayInForm({ business, pay, onSigned }: { readonly business: Business; readonly pay: PayIn; readonly onSigned: () => void }) {
  const [typed, setTyped] = useState((pay.proposed / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }));
  const amount = amountOf(typed), over = pay.winding && amount !== null && amount > pay.owes;
  return (
    <>
      <PayTexts pay={pay} stopped={business.status === 'suspended'} />
      <NumberField label="Capital paid in" prefix="$" value={typed} onChange={setTyped} error={over ? filled(words.payIn.tooMuch, pay) : typed !== '' && amount === null ? 'Enter an amount of $1 or more.' : undefined} />
      <SignOrder order={amount === null || over ? null : { entityOrders: [{ action: 'capitalize', id: business.id, amount }] }} sign={words.payIn.sign} onSigned={onSigned} />
    </>
  );
}

function Closing({ view, business }: { readonly view: BusinessesView; readonly business: Business }) {
  return (
    <div>
      <p>What follows:</p>
      <ul className={styles.stops}>
        {closingTexts(view, business).map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
    </div>
  );
}

/** The orders that are not open, each reason once with the orders it stops. Pure, so that its words are tested at every status a business can have. */
export function NotOpen({ open, stands = [] }: { readonly open: OrdersOpen; /** Everything that stands against starting a stopped one again, with where each is mended: the refusal names the first alone. */ readonly stands?: readonly Stop[] }) {
  const shut = acts.flatMap((action) => {
    const why = open.acts.find((act) => act.action === action)?.why;
    return why === null || why === undefined ? [] : [{ action, why }];
  });
  if (shut.length === 0) return null;
  const reasons = [...new Set(shut.map((act) => act.why))];
  return (
    <table className={table.table}>
      <thead>
        <tr>
          <th scope="col">Not open now</th>
          <th scope="col">Why not</th>
        </tr>
      </thead>
      <tbody>
        {reasons.map((why) => (
          <tr key={why}>
            <th scope="row" className={table.lead}>
              {shut.filter((act) => act.why === why).map(({ action }) => (
                <span key={action} className={styles.said}>
                  {words.acts[action].name}
                </span>
              ))}
            </th>
            <td className={cx(table.prose, styles.reason)}>
              <Stops stops={stands.length > 0 && shut.every((act) => (act.action === 'restart') === (act.why === why)) ? stands : [stopOf(why)]} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Whether the page of its family has a form of its own by which what it owes in its closing is paid in (`family/company-orders.tsx`): it is not shown twice. */
const paysOwn = ({ terms, status }: Business): boolean => status === 'runoff' && Boolean(terms.insurer ?? terms.titleCompany);

export function BusinessOrders({ view, business, pay: lack }: { readonly view: BusinessesView; readonly business: Business; /** What a company short of money lacks. */ readonly pay: PayIn | null }) {
  const open = useView((engine) => engine.ordersOpen(business.id), [business.id]);
  const month = useGame((s) => s.shell?.month);
  const [chosen, setChosen] = useState<BusinessAct | 'payIn' | null>(null);
  const standing = useView((engine) => engine.signedOrders(), []);
  const { done, line, say } = useSaid(month ?? NO_MONTH, Boolean(standing?.some((order) => order.id === business.id || order.patch.business?.id === business.id)));
  if (!open || !month || business.standing.finished) return null;
  // An approval to be renewed has a panel of its own over this one.
  const offered = acts.filter((action) => action !== 'renew' && open.acts.some((act) => act.action === action && act.why === null));
  const pay = paysOwn(business) ? null : lack, payable = pay !== null && !pay.busy && pay.amount > 0;
  const onSigned = (name: string) => () => {
    setChosen(null);
    say(`${name}.`);
  };
  const body: Partial<Record<BusinessAct, ReactNode>> = {};
  for (const action of offered) {
    const props = { business, open, onSigned: onSigned(words.acts[action].name) };
    body[action] = action === 'offer' ? <Offer {...props} /> : action === 'convert' ? <Handover {...props} /> : (
      <>
        {action === 'runoff' ? <Closing view={view} business={business} /> : null}
        {action === 'restart' && isSpent(business) ? <p className={table.outside}>{`${businessesUi.holds.dealer.says} ${businessesUi.holds.dealer.mend}`}</p> : null}
        <SignOrder order={{ business: { action: action as 'restart', id: business.id } }} sign={words.acts[action].sign} onSigned={props.onSigned} />
      </>
    );
  }
  return (
    <Panel title="Orders for this business" flush>
      <div className={done === null ? undefined : styles.signedNote}>{line}</div>
      {offered.length > 0 || pay !== null ? (
        <ul className={styles.acts}>
          {pay && !payable ? (
            <li className={styles.actBody}>
              <p>{words.payIn.name}</p>
              <PayTexts pay={pay} stopped={business.status === 'suspended'} />
            </li>
          ) : null}
          {payable ? (
            <li>
              <button type="button" className={styles.act} aria-expanded={chosen === 'payIn'} onClick={() => setChosen(chosen === 'payIn' ? null : 'payIn')}>
                {words.payIn.name}
              </button>
              {chosen === 'payIn' ? (
                <div className={styles.actBody}>
                  <TopicWords topic="businessCapital" />
                  <PayInForm key={pay.proposed} business={business} pay={pay} onSigned={onSigned(words.payIn.name)} />
                </div>
              ) : null}
            </li>
          ) : null}
          {offered.map((action) => (
            <li key={action}>
              <button type="button" className={styles.act} aria-expanded={chosen === action} onClick={() => setChosen(chosen === action ? null : action)}>
                {words.acts[action].name}
              </button>
              {chosen === action ? (
                <div className={styles.actBody}>
                  <TopicWords topic={words.acts[action].topic} risks={action !== 'runoff' && action !== 'offer'} />
                  {body[action]}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <NotOpen open={open} stands={standsOf(business, pay)} />
    </Panel>
  );
}
