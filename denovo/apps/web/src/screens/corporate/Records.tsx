/** The records behind a panel, closed until they are asked for: tables with names and units (`record-tables.ts`). */
import { useState } from 'react';
import { css, Grid } from './display';
import type { ReportTable } from './report-words';

export function Records({ title, note, tables }: { readonly title: string; readonly note?: string; /** Built only once it is opened. */ readonly tables: () => readonly ReportTable[] }) {
  const [open, setOpen] = useState(false), all = open ? tables() : [], shown = all.filter((one) => one.rows.length > 0);
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{title}</summary>
      {open ? (
        <div className={css.stack}>
          {note ? <p className={css.muted}>{note}</p> : null}
          {shown.length === 0 ? <p className={css.muted}>There is nothing of this yet.</p> : null}
          {shown.map((one) => (
            <div key={one.title} className={css.stack}>
              {shown.length > 1 || one.title !== title ? <h3>{one.title}</h3> : null}
              <Grid title={one.title} rows={one.rows.map((row) => ({ ...row }))} units={{ ...one.units }} totals={[...(one.totals ?? [])]} {...(one.wide ? { wide: one.wide } : {})} />
            </div>
          ))}
        </div>
      ) : null}
    </details>
  );
}
