/**
 * The table every list in the game is built on (19_ui_ux_spec.md §5): virtualized rows, a sticky
 * header and first column, sorting on several columns, a quick filter, a column chooser, a
 * totals row, keyboard navigation, copy and CSV export.
 *
 * What the user has arranged (sort, hidden columns, filter) is one plain `TableView` value, so
 * a screen can keep it, and saved views are a list of them.
 */
import { getCoreRowModel, useReactTable, type ColumnDef, type SortingState } from '@tanstack/react-table';
import { defaultRangeExtractor, useVirtualizer, type Range } from '@tanstack/react-virtual';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { Button } from '../components/Button';
import { cx } from '../components/cx';
import { ArrowDownIcon, ArrowUpIcon, CheckIcon, ColumnsIcon, CopyIcon, DownloadIcon, NoteIcon, SearchIcon } from '../components/icons';
import { Menu, MenuCheckboxItem, MenuItem, MenuLabel, MenuSeparator } from '../components/Menu';
import { SegmentedControl } from '../components/SegmentedControl';
import { TextField } from '../components/TextField';
import { formatNumber } from '../format/format';
import { useUi } from '../theme/UiProvider';
import { DENSITY, type Density } from '../tokens/tokens';
import { grownHeight } from './height';
import { downloadText, toCsv, toTsv, type ExportValue } from './csv';
import styles from './DataTable.module.css';

export type CellValue = string | number | null;
export type CellTone = 'positive' | 'negative' | 'caution';

export interface DataColumn<T> {
  readonly id: string;
  readonly header: string;
  /** The unit, shown beside the header: "$M", "%", "bps". */
  readonly unit?: string;
  /** Explains the column; shown on hover over its header. */
  readonly description?: string;
  /** Numbers are right-aligned and sort numerically. Default `text`. */
  readonly kind?: 'text' | 'number';
  /** The value used for sorting, filtering, totals and export. */
  readonly value: (row: T) => CellValue;
  /** The value as shown. Default: text as is, numbers with thousands separators and their own decimals. */
  readonly format?: (value: CellValue) => string;
  /** The value at full precision, shown on hover. */
  readonly title?: (value: CellValue, row: T) => string | undefined;
  /** Replaces the cell's content (a sparkline, a seal beside a name). `value` still drives sorting. */
  readonly render?: (row: T) => ReactNode;
  /** Conditional formatting. The formatted value must carry the meaning too (a sign, a word). */
  readonly tone?: (value: CellValue, row: T) => CellTone | undefined;
  /** Width in px. Default 112 for numbers, 180 for text, 220 for the first column. */
  readonly width?: number;
  readonly sortable?: boolean;
  /** Whether the column chooser may hide it. The first column never hides. */
  readonly hideable?: boolean;
  /** The totals row: `sum` adds the values; a function computes anything else (a weighted average). */
  readonly total?: 'sum' | ((rows: readonly T[]) => CellValue);
  /** The value written to CSV when it should differ from `value`. */
  readonly exportValue?: (row: T) => ExportValue;
}

export interface TableSort {
  readonly id: string;
  readonly desc: boolean;
}

/** How the user has arranged a table. Plain data: keep it, store it, name it as a saved view. */
export interface TableView {
  readonly sort: readonly TableSort[];
  /** Ids of hidden columns. */
  readonly hidden: readonly string[];
  readonly filter: string;
}

export const EMPTY_VIEW: TableView = { sort: [], hidden: [], filter: '' };

export interface DataTableProps<T> {
  readonly rows: readonly T[];
  readonly columns: readonly DataColumn<T>[];
  readonly rowId: (row: T) => string;
  /** Names the table for screen readers. */
  readonly label: string;
  /** Controlled arrangement; leave out to let the table keep its own, starting from `defaultView`. */
  readonly view?: TableView;
  readonly defaultView?: TableView;
  readonly onViewChange?: (view: TableView) => void;
  readonly selectedId?: string | null;
  /** Called when a row is clicked or Enter is pressed on it. */
  readonly onSelect?: (id: string, row: T) => void;
  /**
   * The rows chosen for one change made to all of them, by id. With `onChoose` a click on a row or Space chooses it or leaves
   * it out, Ctrl+A chooses every row the filter shows, and `onSelect` is left to Enter.
   */
  readonly chosen?: ReadonlySet<string>;
  readonly onChoose?: (ids: ReadonlySet<string>) => void;
  /** Label of the totals row, which appears when any column has a `total`. */
  readonly totalsLabel?: string;
  /** Hide the toolbar for small embedded tables. */
  readonly toolbar?: boolean;
  /** Shows the density toggle; density itself belongs to the app's settings. */
  readonly onDensityChange?: (density: Density) => void;
  /** File name for CSV export, without the extension. */
  readonly exportName?: string;
  /** What the filter matches, as a placeholder: "Filter banks". */
  readonly filterPlaceholder?: string;
  readonly emptyText?: string;
  /** The whole table's height with text at its usual size: px (`tableHeight`), a CSS length, or `auto` for every row. As the text grows it grows with it, so that as many rows are seen. */
  readonly height?: number | string;
  /** For a table as tall as its container (`100%`): what that is with text at its usual size, as a CSS length, to grow from. */
  readonly usualHeight?: string;
  readonly className?: string;
}

const HEADER_ROW = -1;
/** The keys that move the cell in use, and those held down with them. */
const MOVES = /^(Arrow(Down|Up|Left|Right)|Page(Down|Up)|Home|End|Control|Meta|Shift|Alt)$/;
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const widthOf = <T,>(column: DataColumn<T>, index: number) => column.width ?? (index === 0 ? 220 : column.kind === 'number' ? 112 : 180);
const NO_VALUE = '—';

function display<T>(column: DataColumn<T>, value: CellValue): string {
  if (column.format) return column.format(value);
  if (value === null) return NO_VALUE;
  if (typeof value !== 'number') return value;
  // Without a format, a number keeps its own decimals (up to six) so nothing is silently rounded away.
  const decimals = Number.isInteger(value) ? 0 : Math.min(6, (String(value).split('.')[1] ?? '').length);
  return formatNumber(value, { decimals });
}

export function DataTable<T>({
  rows,
  columns,
  rowId,
  label,
  view: controlledView,
  defaultView = EMPTY_VIEW,
  onViewChange,
  selectedId,
  onSelect,
  chosen,
  onChoose,
  totalsLabel = 'Total',
  toolbar = true,
  onDensityChange,
  exportName = 'table',
  filterPlaceholder = 'Filter rows',
  emptyText = 'No rows match the filter.',
  height,
  usualHeight,
  className,
}: DataTableProps<T>) {
  const { density } = useUi();
  const scaleRef = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(1);
  const viewportRef = useRef<HTMLDivElement>(null);
  /** The row with the focus as the text changes size: it stays drawn until it has been brought back into view, or the focus would go with it. */
  const holding = useRef<number | null>(null);
  // Measure relative type independently of the virtualized rows, including text-only zoom.
  useEffect(() => {
    const probe = scaleRef.current;
    if (!probe || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const cell = document.activeElement, row = cell instanceof HTMLElement && viewportRef.current?.contains(cell) ? Number(cell.dataset.row ?? HEADER_ROW) : HEADER_ROW;
      holding.current = row > HEADER_ROW ? row : null;
      setScale(Math.max(1, entry.contentRect.width / DENSITY[density].basePx));
    });
    observer.observe(probe);
    return () => observer.disconnect();
  }, [density]);
  const rowHeight = Math.ceil(DENSITY[density].rowHeight * scale);
  const headerHeight = rowHeight + 4;

  const [ownView, setOwnView] = useState(defaultView);
  const view = controlledView ?? ownView;
  const setView = useCallback(
    (next: TableView) => {
      if (controlledView === undefined) setOwnView(next);
      onViewChange?.(next);
    },
    [controlledView, onViewChange],
  );

  const byId = useMemo(() => new Map(columns.map((c) => [c.id, c])), [columns]);
  const columnDefs = useMemo<ColumnDef<T>[]>(
    () =>
      columns.map((column, index) => ({
        id: column.id,
        accessorFn: (row: T) => column.value(row) ?? undefined,
        enableSorting: column.sortable !== false,
        enableHiding: index > 0 && column.hideable !== false,
        sortDescFirst: column.kind === 'number',
      })),
    [columns],
  );

  const data = rows as T[];
  const sorting = view.sort as SortingState;
  const columnVisibility = useMemo(() => Object.fromEntries(view.hidden.map((id) => [id, false])), [view.hidden]);
  const table = useReactTable({
    data,
    columns: columnDefs,
    state: { sorting, columnVisibility, globalFilter: view.filter },
    getRowId: rowId,
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    manualFiltering: true,
    enableMultiSort: true,
    isMultiSortEvent: () => true,
    onSortingChange: (updater) => setView({ ...view, sort: typeof updater === 'function' ? updater(sorting) : updater }),
  });

  // The flat grid needs the filtered rows in order, not a cloned row model
  // with every TanStack method copied for each of 75,000 branches.
  const filtered = useMemo(() => {
    const query = view.filter.trim().toLowerCase();
    const searchable = columns.filter(c => c.kind !== 'number');
    const matches = query ? rows.filter(row => searchable.some(column => {
      const value = column.value(row);
      return value !== null && String(value).toLowerCase().includes(query);
    })) : rows;
    return matches.map(original => ({ original, id: rowId(original) }));
  }, [rows, columns, rowId, view.filter]);
  const modelRows = useMemo(() => {
    if (!sorting.length) return filtered;
    const keys = sorting.flatMap(({ id, desc }) => {
      const column = byId.get(id);
      if (!column || column.sortable === false) return [];
      return [{ desc, numeric: column.kind === 'number', values: filtered.map(row => column.value(row.original)) }];
    });
    const order = filtered.map((_, i) => i);
    order.sort((a, b) => {
      for (const { values, desc, numeric } of keys) {
        const left = values[a], right = values[b];
        if (left === right) continue;
        if (left === null || left === undefined) return 1;
        if (right === null || right === undefined) return -1;
        const diff = numeric ? Number(left) - Number(right) : collator.compare(String(left), String(right));
        if (diff) return desc ? -diff : diff;
      }
      return 0;
    });
    return order.map(i => filtered[i] as typeof filtered[number]);
  }, [filtered, sorting, byId]);
  const shown = table.getVisibleLeafColumns().map((c) => byId.get(c.id) as DataColumn<T>);
  // The widths are given for the comfortable size: larger type and wider cells want more, or a figure would lose its end.
  const { basePx, padX } = DENSITY[density], usual = DENSITY.comfortable, grown = Math.max(1, basePx / usual.basePx), padded = Math.max(0, 2 * (padX - usual.padX));
  const widths = shown.map((c) => Math.ceil(widthOf(c, columns.indexOf(c)) * grown * scale + padded * scale));
  const tableWidth = widths.reduce((a, b) => a + b, 0);
  const hasTotals = columns.some((c) => c.total !== undefined);

  const drawnRows = useCallback(
    (range: Range) => {
      const rows = defaultRangeExtractor(range), held = holding.current;
      return held === null || held >= range.count || rows.includes(held) ? rows : [...rows, held].sort((a, b) => a - b);
    },
    // Another text size draws the rows again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scale],
  );
  const virtualizer = useVirtualizer({
    count: modelRows.length,
    getScrollElement: () => viewportRef.current,
    estimateSize: () => rowHeight,
    overscan: 10,
    rangeExtractor: drawnRows,
    scrollMargin: headerHeight,
    scrollPaddingStart: headerHeight,
    scrollPaddingEnd: hasTotals ? rowHeight + 3 : 0,
  });
  useEffect(() => virtualizer.measure(), [rowHeight, virtualizer]);
  // Rows of another height are the same rows at the top of the list.
  const heightBefore = useRef(rowHeight);
  useLayoutEffect(() => {
    if (viewportRef.current && heightBefore.current !== rowHeight) viewportRef.current.scrollTop *= rowHeight / heightBefore.current;
    heightBefore.current = rowHeight;
  }, [rowHeight]);

  // A row selected from outside (a default, a choice made elsewhere) is brought into view; one already in view stays put.
  const selectedIndex = selectedId === undefined || selectedId === null ? -1 : modelRows.findIndex((row) => row.id === selectedId);
  const selectedIndexRef = useRef(selectedIndex);
  selectedIndexRef.current = selectedIndex;
  useEffect(() => {
    if (selectedIndexRef.current >= 0) virtualizer.scrollToIndex(selectedIndexRef.current, { align: 'auto' });
  }, [selectedId, virtualizer]);

  // One cell is the tab stop; arrow keys move it (the grid pattern).
  const [active, setActive] = useState<{ row: number; column: number }>({ row: HEADER_ROW, column: 0 });
  /** The cell a key asked for, until it has the focus: its row may still have to be scrolled to and drawn, and a drawing asked for before the key may come first. */
  const wanted = useRef<{ readonly row: number; readonly column: number } | null>(null);
  const activeRow = Math.min(active.row, modelRows.length - 1);
  const activeColumn = Math.min(active.column, Math.max(0, shown.length - 1));
  const moveTo = useCallback(
    (row: number, column: number) => {
      const nextRow = Math.max(HEADER_ROW, Math.min(modelRows.length - 1, row));
      const nextColumn = Math.max(0, Math.min(shown.length - 1, column));
      wanted.current = { row: nextRow, column: nextColumn };
      if (nextRow >= 0) virtualizer.scrollToIndex(nextRow);
      setActive({ row: nextRow, column: nextColumn });
    },
    [modelRows.length, shown.length, virtualizer],
  );
  // A cell that takes the focus, by a key or a click, is the one in use, and none is waited for any longer.
  const arrived = (row: number, column: number) => {
    wanted.current = null;
    setActive({ row, column });
  };
  // Reveals a cell's column beyond the pinned name.
  const revealColumn = (cell: HTMLElement) => {
    const box = viewportRef.current;
    if (!box) return;
    const boundary = box.getBoundingClientRect();
    const pinned = cell.parentElement?.firstElementChild?.getBoundingClientRect().right ?? boundary.left;
    const rect = cell.getBoundingClientRect();
    const right = boundary.left + box.clientWidth;
    if (rect.left < pinned) box.scrollLeft += rect.left - pinned;
    else if (rect.right > right) box.scrollLeft += Math.min(rect.right - right, rect.left - pinned);
  };
  // Rows and columns grow with the text, and so does the page: the cell in use stays in view, once what stands over the table has grown too.
  useEffect(() => {
    const show = () => {
      const cell = document.activeElement;
      // A cell a key has asked for since comes before it.
      if (wanted.current || !(cell instanceof HTMLElement) || !viewportRef.current?.contains(cell)) return;
      const { row, column } = cell.dataset;
      if (Number(row ?? HEADER_ROW) >= 0) virtualizer.scrollToIndex(Number(row));
      cell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (Number(column ?? 0) > 0) revealColumn(cell);
    };
    show();
    holding.current = null;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(show);
    });
    return () => cancelAnimationFrame(frame);
  }, [scale, virtualizer]);
  useEffect(() => {
    if (!wanted.current) return;
    let tries = 0;
    let frame = 0;
    const focus = () => {
      const box = viewportRef.current, on = document.activeElement;
      if (!wanted.current || !box) return;
      // The player has gone on to something beside the table.
      if (on && !on.contains(box) && !box.contains(on)) {
        wanted.current = null;
        return;
      }
      // The list may have grown shorter since.
      const row = Math.min(wanted.current.row, modelRows.length - 1), column = Math.min(wanted.current.column, Math.max(0, shown.length - 1));
      const cell = box.querySelector<HTMLElement>(`[data-row="${row}"][data-column="${column}"]`);
      if (cell) {
        wanted.current = null;
        cell.focus({ preventScroll: row >= 0 });
        // The virtualizer handles vertical movement within the table; one taller than the window moves the page with it.
        if (row >= 0) cell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        if (column > 0) revealColumn(cell);
      } else if (tries++ < 5) {
        // The row has been scrolled to but not drawn yet.
        frame = requestAnimationFrame(focus);
      }
    };
    focus();
    // A click, on this table or beside it, is no moving on.
    const click = () => { wanted.current = null; };
    window.addEventListener('pointerdown', click, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointerdown', click, true);
    };
  });

  const toggleSort = (column: DataColumn<T>, add: boolean) => {
    if (column.sortable === false) return;
    table.getColumn(column.id)?.toggleSorting(undefined, add);
  };

  // What a copy did, shown where the row count is for a moment.
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (notice === null) return;
    const timer = setTimeout(() => setNotice(null), 2500);
    return () => clearTimeout(timer);
  }, [notice]);
  const copy = (text: string, done: string) => {
    const written = navigator.clipboard?.writeText(text);
    if (!written) setNotice('This browser does not allow copying from here.');
    else
      written.then(
        () => setNotice(done),
        () => setNotice('The browser did not allow the copy.'),
      );
  };

  const choose = (id: string) => {
    if (!onChoose) return;
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    onChoose(next);
  };
  const chooseShown = () => onChoose?.(new Set([...(chosen ?? []), ...modelRows.map((row) => row.id)]));
  const chosenHere = onChoose ? rows.reduce((sum, row) => sum + (chosen?.has(rowId(row)) ? 1 : 0), 0) : 0;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const page = Math.max(1, Math.floor(((viewportRef.current?.clientHeight ?? 0) - headerHeight) / rowHeight) - 1);
    const mod = event.ctrlKey || event.metaKey;
    const target = event.target as HTMLElement;
    if (target.dataset.row === undefined) return;
    // A key acts on the cell that shows the focus; an arrow pressed while the cell before is still being drawn goes on from that one.
    const row = Number(target.dataset.row), column = Number(target.dataset.column);
    const { row: fromRow, column: fromColumn } = wanted.current ?? { row, column };
    // Whoever does anything but move on stays where the focus is, and the list with them.
    if (wanted.current && !MOVES.test(event.key)) moveTo(row, column);
    switch (event.key) {
      case 'ArrowDown':
        moveTo(fromRow + 1, fromColumn);
        break;
      case 'ArrowUp':
        moveTo(fromRow - 1, fromColumn);
        break;
      case 'ArrowRight':
        moveTo(fromRow, fromColumn + 1);
        break;
      case 'ArrowLeft':
        moveTo(fromRow, fromColumn - 1);
        break;
      case 'PageDown':
        moveTo(Math.max(0, fromRow) + page, fromColumn);
        break;
      case 'PageUp':
        moveTo(Math.max(0, fromRow - page), fromColumn);
        break;
      case 'Home':
        moveTo(mod ? 0 : fromRow, 0);
        break;
      case 'End':
        moveTo(mod ? modelRows.length - 1 : fromRow, shown.length - 1);
        break;
      case 'Enter':
      case ' ': {
        if (row === HEADER_ROW) {
          const sorted = shown[column];
          if (sorted) toggleSort(sorted, event.shiftKey);
        } else {
          const at = modelRows[row];
          if (at && onChoose && (event.key === ' ' || !onSelect)) choose(at.id);
          else if (at) onSelect?.(at.id, at.original);
        }
        break;
      }
      case 'a':
      case 'A':
        if (!mod || !onChoose) return;
        chooseShown();
        break;
      case 'c':
      case 'C': {
        if (!mod || row < 0 || window.getSelection()?.toString()) return;
        const at = modelRows[row];
        const copied = shown[column];
        if (!at || !copied) return;
        copy(display(copied, copied.value(at.original)), 'Copied the cell');
        break;
      }
      default:
        return;
    }
    event.preventDefault();
  };

  const exportRows = () => modelRows.map((row) => shown.map((c) => (c.exportValue ? c.exportValue(row.original) : c.value(row.original))));
  const exportHeaders = () => shown.map((c) => c.header);

  const totals = useMemo(() => {
    if (!hasTotals) return null;
    const originals = modelRows.map((r) => r.original);
    return new Map(
      columns
        .filter((c) => c.total !== undefined)
        .map((c) => {
          const value = c.total === 'sum' ? originals.reduce((sum, row) => sum + (Number(c.value(row)) || 0), 0) : (c.total as (rows: readonly T[]) => CellValue)(originals);
          return [c.id, value] as const;
        }),
    );
  }, [columns, hasTotals, modelRows]);

  const tall = grownHeight(height, scale, density, toolbar, usualHeight);
  const style = {
    '--row-height': `${rowHeight}px`,
    '--table-columns': widths.map((w, i) => (i === 0 ? `minmax(${w}px, 1fr)` : `${w}px`)).join(' '),
    '--table-width': `${tableWidth}px`,
    '--table-header-height': `${headerHeight}px`,
    ...(height === undefined ? {} : { height: tall === null ? height : 'auto' }),
  } as CSSProperties;

  const virtualItems = virtualizer.getVirtualItems();
  // The active cell is the grid's one tab stop. Scrolled out of the drawn rows, it hands the stop to its column's header.
  const activeDrawn = activeRow === HEADER_ROW || virtualItems.some((item) => item.index === activeRow);
  const hideable = columns.filter((c, i) => i > 0 && c.hideable !== false);
  const sortOrder = (id: string) => view.sort.findIndex((s) => s.id === id);

  return (
    <div className={cx(styles.root, className)} style={style} {...(tall === null ? {} : { 'data-grown': '' })}>
      <span ref={scaleRef} className={styles.scale} aria-hidden="true" />
      {toolbar ? (
        <div className={styles.toolbar}>
          <TextField
            className={styles.filter}
            type="search"
            aria-label={filterPlaceholder}
            placeholder={filterPlaceholder}
            prefix={<SearchIcon />}
            value={view.filter}
            onChange={(event) => setView({ ...view, filter: event.target.value })}
          />
          <span className={styles.count} role="status">
            {notice ?? (modelRows.length === rows.length ? `${formatNumber(rows.length)} ${rows.length === 1 ? 'row' : 'rows'}` : `${formatNumber(modelRows.length)} of ${formatNumber(rows.length)} rows`)}
            {onChoose && notice === null ? `, ${formatNumber(chosenHere)} chosen` : null}
          </span>
          {onChoose ? (
            <span className={styles.choosing}>
              <Button variant="quiet" onClick={chooseShown} disabled={modelRows.every((row) => chosen?.has(row.id))}>
                Choose all shown
              </Button>
              <Button variant="quiet" onClick={() => onChoose(new Set())} disabled={chosenHere === 0}>
                Choose none
              </Button>
            </span>
          ) : null}
          <div className={styles.tools}>
            {onDensityChange ? (
              <SegmentedControl
                label="Row density"
                value={density}
                onValueChange={onDensityChange}
                options={[
                  { value: 'compact', label: 'Compact' },
                  { value: 'comfortable', label: 'Comfortable' },
                  { value: 'touch', label: 'Touch' },
                ]}
              />
            ) : null}
            {hideable.length > 0 ? (
              <Menu
                align="end"
                trigger={
                  <Button variant="quiet" icon={<ColumnsIcon />}>
                    Columns
                  </Button>
                }
              >
                <MenuLabel>Show columns</MenuLabel>
                {hideable.map((column) => (
                  <MenuCheckboxItem
                    key={column.id}
                    checked={!view.hidden.includes(column.id)}
                    onCheckedChange={(checked) => setView({ ...view, hidden: checked ? view.hidden.filter((id) => id !== column.id) : [...view.hidden, column.id] })}
                  >
                    {column.header}
                  </MenuCheckboxItem>
                ))}
                <MenuSeparator />
                <MenuItem onSelect={() => setView({ ...view, hidden: [] })} disabled={view.hidden.length === 0}>
                  Show all columns
                </MenuItem>
              </Menu>
            ) : null}
            <Button variant="quiet" icon={<CopyIcon />} onClick={() => copy(toTsv(exportHeaders(), exportRows()), `Copied ${formatNumber(modelRows.length)} rows`)}>
              Copy
            </Button>
            <Button variant="quiet" icon={<DownloadIcon />} onClick={() => downloadText(`${exportName}.csv`, toCsv(exportHeaders(), exportRows()))}>
              Export CSV
            </Button>
          </div>
        </div>
      ) : null}
      <div ref={viewportRef} className={cx(styles.viewport, tall !== null && styles.grown)} {...(tall === null ? {} : { style: { height: tall } })} role="grid" aria-label={label} aria-rowcount={modelRows.length + 1 + (totals ? 1 : 0)} aria-colcount={shown.length} {...(onChoose ? { 'aria-multiselectable': true } : {})} onKeyDown={onKeyDown}>
        <div className={styles.head} role="rowgroup">
          <div className={styles.row} role="row" aria-rowindex={1}>
            {shown.map((column, c) => {
              const order = sortOrder(column.id);
              const sort = order < 0 ? null : (view.sort[order] as TableSort);
              const sortable = column.sortable !== false;
              return (
                <div
                  key={column.id}
                  role="columnheader"
                  aria-colindex={c + 1}
                  aria-sort={sort ? (sort.desc ? 'descending' : 'ascending') : sortable ? 'none' : undefined}
                  className={cx(styles.cell, styles.header, column.kind === 'number' && styles.number, c === 0 && styles.first, sortable && styles.sortable)}
                  title={column.description ?? column.header}
                  tabIndex={(activeRow === HEADER_ROW || !activeDrawn) && activeColumn === c ? 0 : -1}
                  data-row={HEADER_ROW}
                  data-column={c}
                  onFocus={() => arrived(HEADER_ROW, c)}
                  onClick={(event) => toggleSort(column, event.shiftKey)}
                >
                  <span className={styles.text}>
                    {column.header}
                    {column.unit ? <span className={styles.unit}> {column.unit}</span> : null}
                  </span>
                  {sort ? (
                    <span className={styles.sort}>
                      {sort.desc ? <ArrowDownIcon size={12} /> : <ArrowUpIcon size={12} />}
                      {view.sort.length > 1 ? <span className={styles.order}>{order + 1}</span> : null}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
        <div className={styles.body} role="rowgroup" style={{ height: modelRows.length === 0 ? undefined : virtualizer.getTotalSize() }}>
          {modelRows.length === 0 ? <p className={styles.empty}>{rows.length === 0 ? 'Nothing to show yet.' : emptyText}</p> : null}
          {virtualItems.map((item) => {
            const row = modelRows[item.index];
            if (!row) return null;
            const selected = onChoose ? (chosen?.has(row.id) ?? false) : selectedId !== undefined && selectedId !== null && row.id === selectedId;
            return (
              <div
                key={row.id}
                role="row"
                aria-rowindex={item.index + 2}
                aria-selected={onSelect || onChoose ? selected : undefined}
                className={cx(styles.row, (onSelect || onChoose) && styles.selectable)}
                style={{ transform: `translateY(${item.start - headerHeight}px)` }}
                onClick={(event) => {
                  if (!onChoose) onSelect?.(row.id, row.original);
                  // A link in the row leads where it leads.
                  else if (!(event.target as HTMLElement).closest('a, button')) choose(row.id);
                }}
              >
                {shown.map((column, c) => {
                  const value = column.value(row.original);
                  const tone = column.tone?.(value, row.original);
                  return (
                    <div
                      key={column.id}
                      role={c === 0 ? 'rowheader' : 'gridcell'}
                      aria-colindex={c + 1}
                      className={cx(styles.cell, column.kind === 'number' && styles.number, c === 0 && styles.first, tone && styles[tone])}
                      title={column.title?.(value, row.original) ?? (typeof value === 'string' ? value : undefined)}
                      tabIndex={activeRow === item.index && activeColumn === c ? 0 : -1}
                      data-row={item.index}
                      data-column={c}
                      onFocus={() => arrived(item.index, c)}
                    >
                      {c === 0 && onChoose ? (
                        <span className={cx(styles.box, selected && styles.boxChosen)} aria-hidden="true">
                          {selected ? <CheckIcon size={12} /> : null}
                        </span>
                      ) : null}
                      {tone === 'caution' && column.kind === 'number' ? <span role="img" aria-label="Worth a look" className={styles.caution}><NoteIcon size={12} /></span> : null}
                      {column.render ? column.render(row.original) : <span className={styles.text}>{display(column, value)}</span>}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
        {totals ? (
          <div className={styles.foot} role="rowgroup">
            <div className={styles.row} role="row" aria-rowindex={modelRows.length + 2}>
              {shown.map((column, c) => (
                <div key={column.id} role={c === 0 ? 'rowheader' : 'gridcell'} aria-colindex={c + 1} className={cx(styles.cell, styles.total, column.kind === 'number' && styles.number, c === 0 && styles.first)}>
                  <span className={styles.text}>{c === 0 ? totalsLabel : totals.has(column.id) ? display(column, totals.get(column.id) as CellValue) : ''}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
