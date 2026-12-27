import { Button, DataTable, formatMoneyFull, tableHeight, useUi, type DataColumn } from '@denovo/ui';
import { useState, type ReactNode } from 'react';
import type { EngineApi } from '../../engine/api';
import { monthShortAt, share } from '../../figures';
import { useGame } from '../../state/game';
import type { Answer } from '../../state/use-ask';
import css from './Corporate.module.css';
export { css };
export type View<K extends keyof EngineApi> = ReturnType<EngineApi[K]>;
export type Entity = 1 | 2;
export const entityName = (n: number) => (n === 1 ? 'Bank' : 'Parent');
export const cash = (v?: number | null) => formatMoneyFull(typeof v === 'number' ? v / 100 : null);
export const pct = (v?: number | null) => (typeof v === 'number' ? share(v, 2) : '—');
export const count = (v?: number | null) => v?.toLocaleString('en-US') ?? '—';
export const words = (v: string) =>
  ['bhc', 'fhc', 'otc', 'eps', 'roa', 'atm', 'ipo'].includes(v)
    ? v.toUpperCase()
    : v
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replaceAll('_', ' ')
        .replace(/^./, (x) => x.toUpperCase());
export function useDate() {
  const now = useGame((s) => s.shell?.month);
  return (m?: number | null) => (m === -1 ? 'Opening' : now && typeof m === 'number' ? monthShortAt(now, m) : '—');
}
export function Await<T>({ answer, children }: { answer: Answer<T>; children: (v: NonNullable<T>) => ReactNode }) {
  return answer.failed ? (
    <p role="alert">
      This view is unavailable. <Button onClick={answer.retry}>Retry</Button>
    </p>
  ) : answer.value === null || answer.value === undefined ? (
    <p role="status">{answer.pending ? 'Calculating…' : 'No information for this period.'}</p>
  ) : (
    <>{children(answer.value)}</>
  );
}
export function Facts({ items }: { items: Record<string, ReactNode> }) {
  return (
    <dl className={css.facts}>
      {Object.entries(items).map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}
export function counterText(v: string | null) {
  if (!v?.startsWith('{')) return v;
  try {
    const changes: Record<string, unknown> = JSON.parse(v);
    return Object.entries(changes)
      .map(([k, value]) => words(k) + ' ' + (typeof value === 'number' ? pct(value) : String(value)))
      .join(' · ');
  } catch {
    return v;
  }
}
type Cell = string | number | null | undefined;
type Row = Record<string, Cell>;
type Units = 'money' | 'percent' | 'date' | 'number' | 'text';
export function Grid({
  title,
  rows,
  units = {},
  totals = [],
  select,
  empty,
  selected,
  most = 10,
}: {
  title: string;
  rows: Row[];
  units?: Record<string, Units>;
  totals?: string[];
  select?: (i: number) => void;
  selected?: number;
  empty?: string;
  /** Rows shown before the table scrolls. */
  most?: number;
}) {
  const at = useDate();
  const { density } = useUi();
  if (!rows.length) return <p className={css.muted}>{empty ?? 'No records yet.'}</p>;
  const columns = Object.keys(rows[0] ?? {}).map((key): DataColumn<Row> => {
    const kind = units[key] ?? (typeof rows[0]?.[key] === 'number' ? 'number' : 'text');
    return {
      id: key,
      header: key,
      width:
        key === 'Field'
          ? 410
          : key === 'Value' || key === 'Line'
            ? 330
            : kind === 'text'
              ? 208
              : kind === 'money'
                ? 175
                : 128,
      kind: kind === 'text' || kind === 'date' ? 'text' : 'number',
      value: (r) => r[key] ?? null,
      ...(kind === 'money'
        ? {
            format: (v) => cash(typeof v === 'number' ? v : null),
            unit: '$',
            exportValue: (r) => (typeof r[key] === 'number' ? r[key] / 100 : null),
          }
        : kind === 'percent'
          ? {
              format: (v) => pct(typeof v === 'number' ? v : null),
              unit: '%',
              exportValue: (r) => (typeof r[key] === 'number' ? r[key] * 100 : null),
            }
          : kind === 'date'
            ? {
                format: (v) => at(typeof v === 'number' ? v : null),
                exportValue: (r) => at(typeof r[key] === 'number' ? r[key] : null),
              }
            : {}),
      ...(totals.includes(key) ? { total: 'sum' } : {}),
    };
  });
  const indexed = rows.map((r, i) => ({ ...r, _row: i }));
  return (
    <DataTable
      rows={indexed}
      columns={columns}
      rowId={(r) => String(r._row)}
      label={title}
      exportName={title}
      height={tableHeight(Math.min(rows.length, most) + (totals.length ? 1 : 0), density) + 20}
      {...(select ? { onSelect: (id: string) => select(Number(id)), selectedId: String(selected) } : {})}
    />
  );
}

// The detailed audit trail preserves source precision. Build it only on demand.
function lines(data: unknown, path = '', out: Row[] = []) {
  if (typeof data === 'string' && (data.startsWith('{') || data.startsWith('['))) {
    try {
      data = JSON.parse(data);
    } catch {
      /* Preserve the original free text. */
    }
  }
  if (data !== null && typeof data === 'object') {
    for (const [k, v] of Object.entries(data)) lines(v, path ? path + ' / ' + words(k) : words(k), out);
  } else if (data !== undefined && data !== null)
    out.push({ Field: path, Value: typeof data === 'number' ? data : String(data) });
  return out;
}
export function Detail({
  title,
  data,
  basis = 'Source units · money in cents, rates as fractions, dates as month numbers from opening.',
}: {
  title: string;
  data: unknown;
  basis?: string;
}) {
  const [open, setOpen] = useState(false);
  const [index, select] = useState(0);
  const rows = open ? lines(data) : [];
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{title}</summary>
      {open ? (
        <div className={css.stack}>
          <p className={css.muted}>{basis}</p>
          <Grid title={title} rows={rows} units={{ Value: 'text' }} select={select} selected={index} />
          {rows[index] ? (
            <p>
              {rows[index].Field} · {rows[index].Value}
            </p>
          ) : null}
        </div>
      ) : null}
    </details>
  );
}
export function Pick<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <label className={css.input}>
      <span>{label}</span>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
export function useFields() {
  const [values, set] = useState<Record<string, string>>({});
  const put = (key: string, value: string) => set((old) => ({ ...old, [key]: value }));
  function entry(label: string, defaultValue: number | string = '', unit = 1) {
    const value = values[label] ?? String(defaultValue);
    return {
      field: (
        <label key={label} className={css.input}>
          <span>{label}</span>
          <input inputMode="decimal" value={value} onChange={(e) => put(label, e.target.value)} />
        </label>
      ),
      value: /^-?(?:\d+\.?\d*|\.\d+)$/.test(value.trim()) ? Number(value) * unit : NaN,
      text: value,
    };
  }
  function dollars(label: string, initial: number | string = '') {
    const a = entry(label + ' ($)', initial, 100);
    return { ...a, value: Math.abs(a.value - Math.round(a.value)) < 1e-5 ? Math.round(a.value) : NaN };
  }
  function choice<T extends string>(label: string, options: readonly T[], initial: T) {
    const value = options.find((x) => x === values[label]) ?? initial;
    return {
      field: (
        <Pick
          label={label}
          value={value}
          options={options.map((x) => [x, words(x)] as const)}
          onChange={(x) => put(label, x)}
        />
      ),
      value,
    };
  }
  return { entry, dollars, choice, put };
}
