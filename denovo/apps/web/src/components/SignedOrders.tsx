import type { SignedOrder } from '@denovo/sim';
import { Button, Dialog, Panel } from '@denovo/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { monthName } from '../labels';
import { orderText, withdrawalText } from '../order-words';
import table from '../screens/decision-table.module.css';
import { useGame } from '../state/game';
import { useView } from '../state/use-view';
import styles from './SignedOrders.module.css';

const keyOf = ({ key, action, id }: SignedOrder) => `${key}.${action}.${id}`;
/** Whether an order is of a business: one that hands it to a partner is of both the desk that closes and the one that opens. */
const isOf = (order: SignedOrder, business: number) => order.line !== null && (order.id === business || order.patch.business?.id === business);

/**
 * That an order was withdrawn, where what it was about is gone with it: a proposal's own page. It takes the focus, which
 * went with the button that was pressed, and says where to go on.
 */
export function Withdrawn({ text, children }: { readonly text: string; readonly children: ReactNode }) {
  const said = useRef<HTMLParagraphElement>(null);
  useEffect(() => said.current?.focus(), []);
  return (
    <Panel title="The order is withdrawn">
      <div className={table.stack}>
        <p ref={said} tabIndex={-1} role="status">
          {text}
        </p>
        {children}
      </div>
    </Panel>
  );
}

/**
 * The orders signed for the month about to be played, for one business or all of them, each with a way to take it back until
 * the month is played. What goes with it is told before it is done, and why it cannot be done is told where it was asked.
 * A screen that goes with a withdrawn proposal is told of it by `onWithdrawn`, and says so itself (`Withdrawn`).
 */
export function SignedOrders({ business, only, onWithdrawn }: { readonly business?: number; /** One kind of order alone, for a screen that signs no other. */ readonly only?: SignedOrder['key']; readonly onWithdrawn?: (text: string, order: SignedOrder) => void }) {
  const all = useView((engine) => engine.signedOrders(), []);
  const month = useGame((s) => s.shell?.month);
  const withdraw = useGame((s) => s.withdraw);
  const [asked, setAsked] = useState<SignedOrder | null>(null);
  const [open, setOpen] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [last, setDone] = useState<{ readonly period: number; readonly text: string } | null>(null);
  const said = useRef<HTMLParagraphElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  // The two answers give way to the reason: the one button left takes the focus.
  useEffect(() => {
    if (refusal !== null) close.current?.focus();
  }, [refusal]);

  const done = last !== null && last.period === month?.period ? last.text : null;
  const orders = all?.filter((order) => (business === undefined || isOf(order, business)) && (only === undefined || order.key === only)) ?? [];
  if (!month || (orders.length === 0 && done === null)) return null;
  const { about = '', says = '' } = asked ? orderText(asked) : {};
  const ask = (order: SignedOrder) => {
    setDone(null);
    setRefusal(null);
    setAsked(order);
    setOpen(true);
  };
  const confirm = async (order: SignedOrder) => {
    setBusy(true);
    const result = await withdraw(order);
    setBusy(false);
    if (!result) setOpen(false);
    else if (result.ok) {
      setOpen(false);
      const text = `Withdrawn. ${about}: ${says}`;
      setDone({ period: month.period, text });
      onWithdrawn?.(text, order);
    } else {
      const first = result.first ? orderText(result.first) : null;
      setRefusal(first ? `Another order signed this month stands on it. Withdraw this one first: ${first.about}. ${first.says}` : (result.issues[0]?.reason ?? 'It cannot be withdrawn.'));
    }
  };
  return (
    <Panel title={`Signed for ${monthName(month)}`} flush className={styles.panel ?? ''}>
      <p ref={said} tabIndex={-1} role="status" className={done === null ? 'sr-only' : styles.done}>
        {done}
      </p>
      {orders.length > 0 ? (
        <table className={table.table}>
          <thead>
            <tr>
              <th scope="col">Order</th>
              <th scope="col">Until the month is played</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => {
              const text = orderText(order);
              return (
                <tr key={keyOf(order)}>
                  <th scope="row" className={table.prose}>
                    {text.about}
                    <span className={styles.says}>{text.says}</span>
                  </th>
                  <td className={table.prose}>
                    {order.why === null ? (
                      <Button aria-label={`Withdraw the order for ${text.about}: ${text.says}`} onClick={() => ask(order)}>
                        Withdraw
                      </Button>
                    ) : (
                      <span className={styles.says}>{`It cannot be withdrawn. ${order.why}`}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : null}
      <Dialog
        open={open}
        onOpenChange={(next) => (busy ? undefined : setOpen(next))}
        width="narrow"
        // The button that opened the question goes with its order: the line that says so takes the focus.
        returnTo={done === null ? undefined : said}
        title="Withdraw this order?"
        description={`${about}. ${says}`}
        footer={
          refusal === null ? (
            <>
              <Button disabled={busy} onClick={() => setOpen(false)}>
                Keep the order
              </Button>
              <Button variant="primary" disabled={busy} onClick={() => (asked ? void confirm(asked) : undefined)}>
                Withdraw the order
              </Button>
            </>
          ) : (
            <Button variant="primary" ref={close} onClick={() => setOpen(false)}>
              Close
            </Button>
          )
        }
      >
        {refusal === null ? <p>{asked ? withdrawalText(asked) : ''}</p> : <p role="alert">{refusal}</p>}
      </Dialog>
    </Panel>
  );
}
