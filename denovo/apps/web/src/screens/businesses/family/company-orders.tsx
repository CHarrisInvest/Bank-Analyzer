/** What the insurer and the title companies have alike beside the order of the month (Stage 35, E11): the filing for a new license of the home state, capital paid in by the owner, and money sent home. */
import { insurerUi } from '@denovo/config';
import type { CompanyLicense, MonthRef, OwnerMoney } from '@denovo/sim';
import { formatMoneyFull, Panel } from '@denovo/ui';
import { useState } from 'react';
import { NumberField } from '../../../components/NumberField';
import { useView } from '../../../state/use-view';
import table from '../../decision-table.module.css';
import { DeskOrders, type DeskOrder } from '../DeskOrders';
import { payerOf } from '../launch-words';
import { SignOrder } from '../Orders';
import { useSaid } from '../use-said';
import type { Business } from '../words';
import { filingTexts, licenseBar } from './insurer-words';
import { fill } from './lending-words';
import { short } from './clients-words';

const { company: words } = insurerUi;

/** To the cent where there are cents: a company that winds down may be given what it lacks and not a cent more. */
const exactly = (cents: number) => formatMoneyFull(cents / 100, { cents: cents % 100 !== 0 });
/** Dollars and cents as typed, in cents; null where they are nothing or over the most. */
export function readCents(text: string, most: number): number | null {
  const typed = text.replace(/[$,\s]/g, ''), cents = /^\d+(\.\d{1,2})?$/.test(typed) ? Math.round(Number(typed) * 100) : 0;
  return cents >= 1 && cents <= most ? cents : null;
}
function MoneyForm({ business, action, most, start, lead, onSigned }: { readonly business: number; readonly action: 'capitalize' | 'distribute'; readonly most: number; readonly start: number | null; readonly lead: string; readonly onSigned: () => void }) {
  const [typed, setTyped] = useState(start === null ? '' : (start / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })), amount = readCents(typed, most), { money } = words;
  return (
    <>
      <p>{lead}</p>
      <NumberField label={money.amount} prefix="$" value={typed} onChange={setTyped} hint={fill(money.most, { most: exactly(most) })} error={typed !== '' && amount === null ? fill(money.wrong, { most: exactly(most) }) : undefined} />
      <SignOrder order={amount === null ? null : { entityOrders: [{ action, id: business, amount }] }} sign={words.orders[action === 'capitalize' ? 'capital' : 'home'].sign} onSigned={onSigned} />
    </>
  );
}

/** What may be paid into the company: all of it at once, and why nothing may, in this place or at all. What one short of money lacks is worked out under the orders of every business, and paid in there. */
export function payable({ board, cash, lacks, winding, busy, why }: OwnerMoney): { readonly most: number; readonly bar: string | null } {
  const { money } = words, most = Math.max(0, Math.min(board, cash, winding ? lacks : Infinity));
  if (busy) return { most, bar: money.busy };
  // Of one that winds down what is still lacking, and what sees it to its end, is told there too.
  if (winding) return { most, bar: lacks === 0 ? money.sound : money.short };
  return { most, bar: lacks > 0 ? money.short : (why ?? (most < 100 ? money.none : null)) };
}
export function companyOrders(business: Business, license: CompanyLicense, owner: OwnerMoney, home: string, now: MonthRef): DeskOrder[] {
  const { orders, topics } = words, { entity } = business, { state, licenses, expires } = license.evidence, { most, bar } = payable(owner), sends = entity?.distributionCeiling ?? 0, put = { board: short(owner.board), cash: short(owner.cash), lacks: exactly(owner.lacks) };
  // The evidence names its classes as the engine lists them: the same words the schema takes.
  const filing = { business: { action: 'relicense', id: business.id, evidence: { state, licenses: [...licenses], expires } } } as unknown as Parameters<typeof SignOrder>[0]['order'];
  return [
    {
      id: 'license', name: orders.license.name, says: orders.license.says, topic: topics.license, closed: licenseBar(license, now),
      body: (onSigned) => (
        <>
          <ul className={table.plainText}>{filingTexts(license, now).map((says) => <li key={says}>{says}</li>)}</ul>
          <SignOrder order={filing} sign={orders.license.sign} onSigned={onSigned} />
        </>
      ),
    },
    {
      id: 'capital', name: orders.capital.name, says: orders.capital.says, topic: topics.capital, closed: bar,
      body: (onSigned) => <MoneyForm key={most} business={business.id} action="capitalize" most={most} start={owner.winding ? most : null} lead={`${owner.winding ? `${fill(words.money.lacks, put)} ` : ''}${fill(words.money.limits, put)}`} onSigned={onSigned} />,
    },
    {
      id: 'home', name: orders.home.name, says: orders.home.says, topic: topics.home, closed: owner.busy ? words.money.busy : sends > 0 ? null : (entity?.distributionBar || words.money.early),
      body: (onSigned) => <MoneyForm key={sends} business={business.id} action="distribute" most={sends} start={sends} lead={home} onSigned={onSigned} />,
    },
  ];
}
export function CompanyOrders({ business, license, owner, home, now }: { readonly business: Business; readonly license: CompanyLicense; readonly owner: OwnerMoney; /** What limits the money home, in a sentence. */ readonly home: string; readonly now: MonthRef }) {
  const signed = useView((engine) => engine.signedOrders(), []);
  const mine = signed?.some((order) => (order.key === 'entityOrders' || order.action === 'relicense') && order.id === business.id);
  return <DeskOrders title={words.ordersTitle} now={now} signed={Boolean(mine)} orders={companyOrders(business, license, owner, home, now)} />;
}

/** What a company of any line still holds once it is over, and whose it is; null where nothing is left that may go. */
export function leftText({ entity, terms: { line } }: Pick<Business, 'entity' | 'terms'>): string | null {
  const left = entity?.distributionCeiling ?? 0;
  return left > 0 ? fill(words.left.says, { amount: exactly(left), owner: payerOf(line) }) : null;
}
/**
 * The money left in a company that is over, and the order that sends it to its owner, to the cent. For a company of any line: it reads
 * nothing of an insurer's or a title company's. Draws nothing for a desk of the bank's own, or where nothing is left.
 *
 *   {business.standing.finished ? <SendHome business={business} now={now} /> : null}
 */
export function SendHome({ business, now }: { readonly business: Pick<Business, 'id' | 'entity' | 'terms'>; readonly now: MonthRef }) {
  const orders = useView((engine) => engine.signedOrders(), []), money = orders?.filter((order) => order.key === 'entityOrders') ?? [], mine = money.some((order) => order.id === business.id);
  const { line, done, say } = useSaid(now, mine), says = leftText(business), most = business.entity?.distributionCeiling ?? 0;
  if (says === null && done === null) return null;
  return (
    <Panel title={words.left.title}>
      <div className={table.stack}>
        {line}
        {says && done === null ? <p>{says}</p> : null}
        {says === null || mine || done !== null ? null : money.length > 0 ? <p className={table.muted}>{words.left.busy}</p> : <MoneyForm key={most} business={business.id} action="distribute" most={most} start={most} lead={words.orders.home.says} onSigned={() => say(`${words.orders.home.name}.`)} />}
      </div>
    </Panel>
  );
}
