/** The terms of a launch as fields: the plain form of every line, drawn from `ui/launch-fields.json` (12_business_lines.md §1). */
import { fieldsOf, launchForm, termAt, termsHold, withTerm, type BusinessTerms, type LaunchField, type TermValue, type factsOf } from '@denovo/config';
import type { MonthRef } from '@denovo/sim';
import { Checkbox, Field, Select } from '@denovo/ui';
import { NumberField } from '../../components/NumberField';
import table from '../decision-table.module.css';
import styles from './Businesses.module.css';
import { choicesOf, chosen, factText, hintText, readTerm, suffixOf, typed } from './launch-words';

/** What the player has changed of a proposal, by the place in the terms: a figure as it is typed, anything else as the terms write it. */
export type Changes = Readonly<Record<string, TermValue>>;
const isFigure = ({ kind }: LaunchField) => !['choice', 'yesNo', 'company'].includes(kind);

export interface Draft {
  readonly terms: BusinessTerms;
  /** What is wrong with a figure, by its place: the terms keep what was proposed there. */
  readonly problems: Readonly<Record<string, string>>;
}
/** The terms proposed, with the player's changes to them. `now`: the month about to be played, from which an agreement runs. */
export function drawUp(proposed: BusinessTerms, changes: Changes, now: number, /** Of an agreement in force, its terms: `proposed` then says only what is usual. */ from = proposed): Draft {
  let terms = from;
  const problems: Record<string, string> = {};
  // One change may bring or take away another field, and move its bounds: each is looked for in the terms as they stand by then, the team before what it costs.
  for (const own of launchForm.fields) {
    // A part the agreement may go without is no field of the terms until it is chosen.
    const { path } = own, change = changes[path], field = change === undefined ? undefined : (fieldsOf(terms, proposed).find((one) => one.path === path) ?? (own.optional ? own : undefined));
    if (change === undefined || !field) continue;
    const read = isFigure(field) ? readTerm(field, String(change), now) : { value: change };
    if ('problem' in read) problems[path] = read.problem;
    else terms = withTerm(terms, path, read.value);
  }
  return { terms, problems };
}

export interface TermsProps {
  readonly terms: BusinessTerms;
  readonly fields: readonly LaunchField[];
  readonly changes: Changes;
  readonly problems: Draft['problems'];
  readonly now: number;
  readonly set: (path: string, value: TermValue) => void;
  /** What is said beside a figure and is no bound of it, by its place in the terms. */
  readonly beside?: Readonly<Record<string, string>> | undefined;
  /** Called as a field takes the focus: its words are shown in the guidance panel. */
  readonly explain: (field: LaunchField) => void;
}

function Term({ field, terms, changes, problems, now, set, beside }: Omit<TermsProps, 'fields' | 'explain'> & { readonly field: LaunchField }) {
  const { path, label, kind } = field, value = termAt(terms, path);
  // What cannot go with the rest of the terms is not offered.
  const fits = (other: TermValue) => termsHold(withTerm(terms, path, other));
  if (kind === 'yesNo') return <Checkbox checked={field.elects ? value !== undefined : value === true} disabled={!fits(field.elects ? value === undefined : value !== true)} onCheckedChange={(on) => set(path, on)} label={label} />;
  if (!isFigure(field))
    return (
      <Field label={label}>
        {(control) => <Select {...control} value={String(value)} onValueChange={(next) => set(path, chosen(next, value))} options={choicesOf(field, terms).map((option) => ({ ...option, disabled: option.value !== String(value) && !fits(chosen(option.value, value)) }))} />}
      </Field>
    );
  const suffix = suffixOf(field), change = changes[path];
  return (
    <NumberField
      label={label}
      hint={beside?.[path] ? `${hintText(field)}. ${beside[path]}` : hintText(field)}
      error={problems[path]}
      value={change === undefined ? typed(field, value, now) : String(change)}
      onChange={(text) => set(path, text)}
      inputMode={['count', 'months', 'until'].includes(kind) ? 'numeric' : 'decimal'}
      {...(kind === 'money' ? { prefix: '$' } : {})}
      {...(suffix ? { suffix } : {})}
    />
  );
}

export function TermFields({ fields, explain, ...rest }: TermsProps) {
  return (
    <div className={styles.terms}>
      {fields.map((field) => (
        <div key={field.path} onFocusCapture={() => explain(field)}>
          <Term field={field} {...rest} />
        </div>
      ))}
    </div>
  );
}

/** What stands beside the fields: with `given`, what is not the player's to decide and follows from the terms; otherwise what signing states. */
export function Facts({ facts, now, given = false }: { readonly facts: ReturnType<typeof factsOf>; readonly now: MonthRef; readonly given?: boolean }) {
  return (
    <div className={table.stack}>
      {given ? <p className={table.muted}>Nobody can choose these: they are what is usual, and follow the terms above.</p> : null}
      <ul className={table.plainText}>
        {facts.map((fact) => (
          <li key={fact.path}>{factText(fact, now)}</li>
        ))}
      </ul>
    </div>
  );
}
