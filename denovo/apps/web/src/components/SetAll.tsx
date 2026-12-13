import { Select, type SelectOption } from '@denovo/ui';

/** In a list that sets every row at once: leave each as it is. */
const KEEP = 'keep';

/**
 * A list that sets one control for every row of a table at once. It shows what it does
 * (`placeholder`) and never a choice of its own: choosing an option sets the rows and nothing more.
 */
export function SetAll({ label, placeholder, options, onSet }: { /** For assistive technology: what is set, e.g. "Set pricing for every loan type". */ readonly label: string; readonly placeholder: string; readonly options: readonly SelectOption<string>[]; readonly onSet: (value: string) => void }) {
  return <Select aria-label={label} value={KEEP} onValueChange={(value) => (value === KEEP ? undefined : onSet(value))} options={[{ value: KEEP, label: placeholder }, ...options]} />;
}
