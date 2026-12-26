/**
 * Studies the screens' view of the businesses asks for again and again, kept beside the config they were made with and never in
 * a game (STATUS 46). A study kept here is a function of the config and of the facts handed over with it, and of nothing else:
 * asked with the same facts it answers the same, so what is kept is only ever saved time. Nothing in the month reads it.
 */
const MOST = 48;
const studies = new WeakMap<object, Map<string, unknown>>();

/** The study of these facts, made now or when they were last asked about. `config`: what else it reads, which no one changes in place. */
export function kept<T>(config: object, name: string, facts: unknown, study: () => T): T {
  const known = studies.get(config) ?? new Map<string, unknown>();
  studies.set(config, known);
  const key = `${name} ${JSON.stringify(facts)}`;
  if (known.has(key)) return known.get(key) as T;
  const made = study();
  // A month's worth of them at a time: with the next month's rates none of the old is asked for again.
  if (known.size >= MOST) known.clear();
  known.set(key, made);
  return made;
}
