/** Businesses > Add-ons (12_business_lines.md §5): the trees of what grows out of the bank's businesses, with the step chosen in full beside them. */
import { addOnsUi } from '@denovo/config';
import type { AddonStep, MonthRef } from '@denovo/sim';
import { Button, Checkbox, Field, Figure, Figures, Panel, Select, cx } from '@denovo/ui';
import { useState, type CSSProperties } from 'react';
import { NOTED } from '../../components/noted';
import { monthNameAt } from '../../figures';
import { useGame } from '../../state/game';
import { useView } from '../../state/use-view';
import { TableScroll } from '../../components/TableScroll';
import table from '../decision-table.module.css';
import { aheadShort, costLabel, costText, effectOf, idleText, isAhead, kindText, leadsOf, NO_STEP_FILTERS, recordText, shownTrees, standsShort, standText, stateName, stateText, stopsOfStep, timeText, whatOf, type StepFilters } from './add-on-words';
import styles from './Businesses.module.css';
import { ALL } from './catalog-words';
import { Stops } from './LineDetail';
import { rowId, useAsked, useChosen, useFromTop, useRowHeading } from './use-chosen';
import { addOnsPath, dollars, stepLink, stepName } from './words';

interface RowProps {
  readonly step: AddonStep;
  readonly chosen: boolean;
  /** A link led to this step. */
  readonly asked: boolean;
  readonly onChoose: (step: string) => void;
}
function Row({ step, chosen, asked, onChoose }: RowProps) {
  const heading = useRowHeading(asked);
  const ahead = aheadShort(step);
  return (
    <tr className={cx(chosen && styles.asked)}>
      <th scope="row" ref={heading} className={styles.branch} style={{ '--depth': step.depth } as CSSProperties} {...(asked ? { tabIndex: -1 } : {})} {...(chosen ? { 'aria-current': 'true' as const } : {})}>
        <button type="button" id={rowId(step.id)} className={styles.choose} aria-pressed={chosen} onClick={() => onChoose(step.id)}>
          {stepName(step.id)}
        </button>
      </th>
      <td className={table.prose}>{standsShort(step)}</td>
      <td className={table.prose}>{stateName(step)}</td>
      <td className={table.prose}>{ahead.length ? ahead.map((text) => <span key={text} className={styles.said}>{text}</span>) : <span className={table.under}>Nothing left</span>}</td>
    </tr>
  );
}

/** One step in full. Pure, so that its words are tested on every step. */
export function StepDetail({ step, now, onBack }: { readonly step: AddonStep; readonly now: MonthRef; readonly onBack: () => void }) {
  const leads = leadsOf(step), settled = !isAhead(step), cost = costLabel(step);
  return (
    <Panel
      title={stepName(step.id)}
      actions={
        <Button variant="quiet" onClick={onBack}>
          Back to the list
        </Button>
      }
    >
      <div className={table.stack}>
        <p>{whatOf(step.id)}</p>
        <p>
          <strong>{`${stateName(step)}.`}</strong> {stateText(step, now)} {idleText(step)}
        </p>
        {step.missing.length ? <Stops stops={stopsOfStep(step.missing)} /> : null}
        <p>
          <strong>What it changes:</strong> {effectOf(step.id)}
        </p>
        {cost === null && step.ready === null && !step.record ? null : (
        <Figures className={NOTED} label="What it takes">
          {cost === null ? null : <Figure label={cost} value={costText(step)} />}
          {cost !== null && step.monthly !== null ? <Figure label="Each month, beside its people" value={dollars(step.monthly)} /> : null}
          {settled ? null : <Figure label="Time" value={timeText(step)} />}
          {step.ready !== null ? <Figure label="Starts" value={monthNameAt(now, step.ready)} /> : null}
          {step.record ? <Figure label="Record" value={recordText(step.record)} /> : null}
        </Figures>
        )}
        {step.on.length ? (
          <table className={table.table}>
            <caption className={styles.caption}>What it stands on</caption>
            <thead>
              <tr>
                <th scope="col">Step</th>
                <th scope="col">Now</th>
              </tr>
            </thead>
            <tbody>
              {step.on.map((on) => (
                <tr key={on.step}>
                  <th scope="row" className={table.lead}>
                    <a className={styles.link} href={stepLink(on.step)}>
                      {stepName(on.step)}
                    </a>
                  </th>
                  <td className={table.prose}>{standText(on)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className={table.muted}>It stands on nothing else: its tree begins with it.</p>
        )}
        <div className={styles.block}>
          <p>
            <strong>How it is taken up:</strong> {kindText(step)}
          </p>
          <ul className={styles.leads}>
            {leads.map(({ says, href }) => (
              <li key={href}>
                <a className={styles.link} href={href}>
                  {says}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Panel>
  );
}

const TREES = [{ value: ALL, label: 'Every tree' }, ...addOnsUi.trees.map(({ id, name }) => ({ value: id, label: name }))];

function Trees({ steps, asked, now }: { readonly steps: readonly AddonStep[]; readonly asked: string | null; readonly now: MonthRef }) {
  const [filters, setFilters] = useState<StepFilters>(NO_STEP_FILTERS);
  const { led, beside, choose: go, back } = useChosen(asked, () => setFilters(NO_STEP_FILTERS));
  const shown = shownTrees(steps, filters);
  const listed = shown.flatMap((tree) => tree.steps);
  // The step chosen stays beside the list while the filter still shows it; otherwise the first that is shown.
  const chosen = listed.find((step) => step.id === asked) ?? listed[0];
  useFromTop(beside, chosen?.id ?? null);
  return (
    <div className={styles.beside}>
      <Panel title="Trees of add-ons" flush>
        <div className={styles.finder}>
          <Field label="Tree">{(control) => <Select {...control} value={filters.tree} onValueChange={(tree) => setFilters({ ...filters, tree })} options={TREES} />}</Field>
          <Checkbox checked={filters.openOnly} onCheckedChange={(openOnly) => setFilters({ ...filters, openOnly })} label="Only what the bank could take up now" />
          <p role="status" className={styles.count}>{`${String(listed.length)} of ${String(steps.length)} steps`}</p>
        </div>
        {listed.length === 0 ? (
          <p className={table.note}>
            No step fits. <Button onClick={() => setFilters(NO_STEP_FILTERS)}>Show every step</Button>
          </p>
        ) : (
          <TableScroll plain label="Trees of add-ons, sideways">
            <table className={cx(table.table, table.wrapHead, styles.catalog, styles.trees)}>
              <thead>
                <tr>
                  <th scope="col" className={styles.name}>
                    Step
                  </th>
                  <th scope="col">Stands on</th>
                  <th scope="col">Stage</th>
                  <th scope="col">To start it</th>
                </tr>
              </thead>
              {shown.map((tree) => (
                <tbody key={tree.id}>
                  <tr>
                    <th scope="rowgroup" colSpan={4}>
                      {tree.name}
                      <span className={styles.what}>{tree.says}</span>
                    </th>
                  </tr>
                  {tree.steps.map((step) => (
                    <Row key={step.id} step={step} chosen={chosen?.id === step.id} asked={led === step.id} onChoose={(id) => go(addOnsPath, { step: id }, id)} />
                  ))}
                </tbody>
              ))}
            </table>
          </TableScroll>
        )}
      </Panel>
      {/* Choosing a step moves the reader here; "Back to the list" returns to its row. */}
      <div className={styles.chosen} ref={beside} tabIndex={-1}>
        {chosen ? <StepDetail step={chosen} now={now} onBack={() => back(chosen.id)} /> : null}
      </div>
    </div>
  );
}

export function AddOnsScreen() {
  const view = useView((engine) => engine.addonTrees(), []);
  const now = useGame((s) => s.shell)?.month;
  const asked = useAsked('step');
  return (
    <div className={styles.page}>
      <p className={table.muted}>What may grow out of what the bank does. A step is a business of its own, a part of the agreement of one, an order to one at work, or a standing the bank earns. Each stands a little to the right of the step it grows out of.</p>
      {view && now ? <Trees steps={view.steps} asked={asked} now={now} /> : <p role="status">Reading the trees.</p>}
    </div>
  );
}
