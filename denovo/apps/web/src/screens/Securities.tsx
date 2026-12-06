import { playerDefaults, securitiesConfig, type ControlMode } from '@denovo/config';
import type { DecisionPatch, DecisionsView, SecurityOrder } from '@denovo/sim';
import { Button, Field, Panel, SegmentedControl, Select, TextField, cx, formatMoney, formatPercent } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { ModeControl } from '../components/ModeControl';
import { nameOf } from '../names';
import { useGame } from '../state/game';
import { useImpact } from '../state/use-impact';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';

type Designation = 'afs' | 'htm';
const DESIGNATIONS = [
  { value: 'afs', label: 'Available for sale' },
  { value: 'htm', label: 'Held to maturity' },
] as const;
const DESIGNATION_NAMES: Record<Designation, string> = { afs: 'Available for sale', htm: 'Held to maturity' };

const house = playerDefaults.securitiesPolicy;
const MODE_NOTES: Record<ControlMode, string> = {
  manual: 'Cash stays at the Federal Reserve unless you place a purchase below.',
  policy: 'Each month, cash above your target is invested by the rule below.',
  delegated: `The treasurer invests cash above ${formatPercent(house.targetCashShareOfAssets, { decimals: 0 })} of assets in ${nameOf(house.classId).toLowerCase()} of ${house.maturityMonths} months.`,
};

interface Order {
  readonly classId: string;
  readonly designation: Designation;
  readonly maturityMonths: number;
  readonly amount: number;
}

interface Draft {
  readonly mode: ControlMode | null;
  readonly classId: string | null;
  readonly maturity: string | null;
  readonly designation: Designation | null;
  readonly target: string | null;
  readonly orders: readonly Order[] | null;
}

const EMPTY: Draft = { mode: null, classId: null, maturity: null, designation: null, target: null, orders: null };
const whole = (text: string): number | null => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : null);

function Editor({ view }: { readonly view: DecisionsView }) {
  const submit = useGame((s) => s.submit);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [topic, setTopic] = useState<{ id: string; label: string }>({ id: 'targetCashShareOfAssets', label: 'Investing spare cash' });
  const [ticket, setTicket] = useState({ classId: view.securityClasses[0]?.id ?? '', maturity: '12', designation: 'afs' as Designation, amount: '' });
  const policy = view.securitiesPolicy;
  const mode = draft.mode ?? view.modes.securities;
  const classId = draft.classId ?? policy.classId;
  const securityClass = view.securityClasses.find((c) => c.id === classId);
  const maturityText = draft.maturity ?? String(policy.maturityMonths);
  const maturity = whole(maturityText);
  const designation = draft.designation ?? policy.designation;
  const targetText = draft.target ?? (policy.targetCashShareOfAssets * 100).toFixed(1);
  const target = targetText.trim() !== '' && Number.isFinite(Number(targetText)) ? Number(targetText) / 100 : null;
  const orders = draft.orders ?? view.orders;
  const classOptions = view.securityClasses.map((c) => ({ value: c.id, label: c.name }));
  const range = (c: typeof securityClass) => (c ? `${c.minMaturityMonths} to ${c.maxMaturityMonths} months` : '');

  const policyMode = mode === 'policy';
  const maturityError = policyMode && securityClass && (maturity === null || maturity < securityClass.minMaturityMonths || maturity > securityClass.maxMaturityMonths) ? `${securityClass.name} are bought with ${range(securityClass)} to maturity.` : undefined;
  const targetError = policyMode && (target === null || target < 0 || target > 1) ? 'Enter a share between 0% and 100%.' : undefined;
  const problem = maturityError ?? targetError ?? null;

  const ticketClass = view.securityClasses.find((c) => c.id === ticket.classId);
  const ticketMaturity = whole(ticket.maturity);
  const ticketAmount = ticket.amount.trim() !== '' && Number.isFinite(Number(ticket.amount)) ? Number(ticket.amount) * 1_000_000 : null;
  const queued = orders.reduce((sum, o) => sum + o.amount, 0);
  const ticketMaturityError = ticketClass && (ticketMaturity === null || ticketMaturity < ticketClass.minMaturityMonths || ticketMaturity > ticketClass.maxMaturityMonths) ? `Enter ${range(ticketClass)}.` : undefined;
  const ticketAmountError = ticket.amount.trim() === '' ? undefined : ticketAmount === null || ticketAmount <= 0 ? 'Enter an amount in millions of dollars.' : ticketAmount + queued > view.cash ? `Only ${formatMoney(view.cash - queued)} of cash is free.` : undefined;

  const patch = useMemo<DecisionPatch | null>(() => {
    const next: { modes?: { securities: ControlMode }; securitiesPolicy?: Record<string, unknown>; orders?: SecurityOrder[] } = {};
    if (mode !== view.modes.securities) next.modes = { securities: mode };
    if (mode === 'policy') {
      const p: Record<string, unknown> = {};
      if (classId !== policy.classId) p.classId = classId;
      if (maturity !== null && maturity !== policy.maturityMonths) p.maturityMonths = maturity;
      if (designation !== policy.designation) p.designation = designation;
      if (target !== null && Math.abs(target - policy.targetCashShareOfAssets) > 1e-9) p.targetCashShareOfAssets = target;
      // A change of security carries its maturity with it, so the pair is always checked together.
      if (p.classId !== undefined && maturity !== null) p.maturityMonths = maturity;
      if (Object.keys(p).length > 0) next.securitiesPolicy = p;
    }
    if (draft.orders) {
      next.orders = draft.orders.map((o) => ({ kind: 'buy', classIndex: securitiesConfig.classes.findIndex((c) => c.id === o.classId), designation: o.designation, maturityMonths: o.maturityMonths, amount: Math.round(o.amount * 100) }));
    }
    return Object.keys(next).length > 0 ? (next as DecisionPatch) : null;
  }, [mode, classId, maturity, designation, target, draft.orders, view.modes.securities, policy]);
  const impact = useImpact(problem ? null : patch);

  const addOrder = () => {
    if (!ticketClass || ticketMaturity === null || ticketAmount === null || ticketMaturityError || ticketAmountError) return;
    setDraft((d) => ({ ...d, orders: [...(d.orders ?? view.orders), { classId: ticketClass.id, designation: ticket.designation, maturityMonths: ticketMaturity, amount: ticketAmount }] }));
    setTicket((t) => ({ ...t, amount: '' }));
  };

  return (
    <DecisionPage
      topic={topic.id}
      topicLabel={topic.label}
      impact={impact}
      dirty={patch !== null || problem !== null}
      problem={problem}
      applyLabel={draft.orders && draft.orders.length > 0 ? 'Place orders and set policy' : 'Set investment policy'}
      onApply={() => {
        if (patch) void submit(patch).then((result) => (result.ok ? setDraft(EMPTY) : undefined));
      }}
      onReset={() => setDraft(EMPTY)}
    >
      <ModeControl area="investments" value={mode} notes={MODE_NOTES} onChange={(next) => setDraft((d) => ({ ...d, mode: next }))} onFocus={() => setTopic({ id: 'mode', label: 'Who decides investments' })} />

      {mode === 'policy' ? (
        <Panel title="Investment rule">
          <div className={table.fields}>
            <div onFocus={() => setTopic({ id: 'targetCashShareOfAssets', label: 'Cash kept' })}>
              <Field label="Cash kept, share of total assets" hint="Cash above this is invested each month." error={targetError}>
                {(control) => <TextField {...control} numeric suffix="%" inputMode="decimal" value={targetText} onChange={(e) => setDraft((d) => ({ ...d, target: e.target.value }))} />}
              </Field>
            </div>
            <div onFocus={() => setTopic({ id: 'securityClass', label: 'Security bought' })}>
              <Field label="Security bought">{(control) => <Select {...control} value={classId} onValueChange={(v) => setDraft((d) => ({ ...d, classId: v }))} options={classOptions} />}</Field>
            </div>
            <div onFocus={() => setTopic({ id: 'maturityMonths', label: 'Maturity' })}>
              <Field label="Maturity" hint={securityClass ? `${securityClass.name}: ${range(securityClass)}.` : undefined} error={maturityError}>
                {(control) => <TextField {...control} numeric suffix="months" inputMode="numeric" value={maturityText} onChange={(e) => setDraft((d) => ({ ...d, maturity: e.target.value }))} />}
              </Field>
            </div>
            <div onFocus={() => setTopic({ id: 'designation', label: 'Designation' })}>
              <span className={table.fieldLabel}>Designation</span>
              <SegmentedControl label="Designation of securities bought" value={designation} onValueChange={(v) => setDraft((d) => ({ ...d, designation: v }))} options={DESIGNATIONS} />
            </div>
          </div>
        </Panel>
      ) : null}

      <Panel title="Buy securities">
        <div className={table.stack} onFocus={() => setTopic({ id: 'securityOrder', label: 'Buying securities' })}>
          <p className={table.muted}>A purchase is made once, when the month is played. Cash on hand is {formatMoney(view.cash)}.</p>
          <div className={table.orderForm}>
            <Field label="Security">{(control) => <Select {...control} className={cx(table.fill)} value={ticket.classId} onValueChange={(v) => setTicket((t) => ({ ...t, classId: v }))} options={classOptions} />}</Field>
            <Field label="Maturity" error={ticketMaturityError}>
              {(control) => <TextField {...control} numeric suffix="months" inputMode="numeric" value={ticket.maturity} onChange={(e) => setTicket((t) => ({ ...t, maturity: e.target.value }))} />}
            </Field>
            <Field label="Designation">{(control) => <Select {...control} className={cx(table.fill)} value={ticket.designation} onValueChange={(v) => setTicket((t) => ({ ...t, designation: v }))} options={DESIGNATIONS} />}</Field>
            <Field label="Amount" error={ticketAmountError}>
              {(control) => <TextField {...control} numeric prefix="$" suffix="M" inputMode="decimal" value={ticket.amount} onChange={(e) => setTicket((t) => ({ ...t, amount: e.target.value }))} />}
            </Field>
            <Button onClick={addOrder} disabled={ticketAmount === null || Boolean(ticketMaturityError) || Boolean(ticketAmountError)}>
              Add to orders
            </Button>
          </div>
          {orders.length > 0 ? (
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">Security</th>
                  <th scope="col">Designation</th>
                  <th scope="col" className={table.num}>
                    Maturity
                  </th>
                  <th scope="col" className={table.num}>
                    Amount
                  </th>
                  <th scope="col">
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o, i) => (
                  <tr key={i}>
                    <th scope="row">{nameOf(o.classId)}</th>
                    <td>{DESIGNATION_NAMES[o.designation]}</td>
                    <td className={table.num}>{o.maturityMonths} months</td>
                    <td className={table.num}>{formatMoney(o.amount)}</td>
                    <td className={table.num}>
                      <Button variant="quiet" onClick={() => setDraft((d) => ({ ...d, orders: orders.filter((_, j) => j !== i) }))} aria-label={`Remove the order for ${formatMoney(o.amount)} of ${nameOf(o.classId)}`}>
                        Remove
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className={table.muted}>No purchases are waiting.</p>
          )}
        </div>
      </Panel>
    </DecisionPage>
  );
}

export function SecuritiesScreen() {
  const view = useView((engine) => engine.decisions(), []);
  return view ? <Editor view={view} /> : null;
}
