// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  Button,
  Checkbox,
  CountBadge,
  DataTable,
  Delta,
  Dialog,
  Field,
  Figure,
  Figures,
  formatMoney,
  ModeBadge,
  Panel,
  Seal,
  SegmentedControl,
  Sparkline,
  SubHeading,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  TextField,
  Under,
  UiProvider,
  type DataColumn,
  type TableView,
} from '../src/index';

beforeAll(() => {
  // jsdom lays nothing out: give the table's viewport a size so rows are drawn.
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 400 });
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => 900 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 400 });
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.hasPointerCapture = () => false;
});
afterEach(cleanup);

interface Row {
  readonly id: string;
  readonly name: string;
  readonly assets: number | null;
  readonly roa: number;
}
const ROWS: readonly Row[] = [
  { id: 'a', name: 'Juniper Ridge Bank', assets: 24_100_000, roa: 0.011 },
  { id: 'b', name: 'Cedar Fork Savings Bank', assets: 812_000, roa: -0.004 },
  { id: 'c', name: 'Harbor Hollow Bank', assets: null, roa: 0.006 },
  { id: 'd', name: 'Prairie Valley Bank', assets: 3_420_000_000, roa: 0.011 },
];
const COLUMNS: readonly DataColumn<Row>[] = [
  { id: 'name', header: 'Bank', value: (r) => r.name },
  { id: 'assets', header: 'Assets', unit: '$', kind: 'number', value: (r) => r.assets, format: (v) => formatMoney(v as number | null, { bare: true }), total: 'sum' },
  { id: 'roa', header: 'ROA', kind: 'number', value: (r) => r.roa, tone: (v) => ((v as number) < 0 ? 'negative' : undefined) },
];
const names = () => screen.getAllByRole('rowheader').map((cell) => cell.textContent);
const table = (props: Partial<Parameters<typeof DataTable<Row>>[0]> = {}) => render(<DataTable rows={ROWS} columns={COLUMNS} rowId={(r) => r.id} label="Banks" {...props} />);

describe('DataTable', () => {
  it('draws a labeled grid with headers, units, rows and a totals row', () => {
    table();
    const grid = screen.getByRole('grid', { name: 'Banks' });
    expect(grid.getAttribute('aria-rowcount')).toBe('6');
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Bank', 'Assets $', 'ROA']);
    expect(names()).toEqual(['Juniper Ridge Bank', 'Cedar Fork Savings Bank', 'Harbor Hollow Bank', 'Prairie Valley Bank', 'Total']);
    expect(within(grid).getByText('24.1M')).toBeTruthy();
    expect(within(grid).getByText('—')).toBeTruthy();
    expect(within(grid).getByText('3.44B')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('4 rows');
  });

  it('sorts on a header click, largest first for numbers, with missing values last either way', async () => {
    const user = userEvent.setup();
    table();
    const assets = screen.getByRole('columnheader', { name: /Assets/ });
    await user.click(assets);
    expect(assets.getAttribute('aria-sort')).toBe('descending');
    expect(names().slice(0, 4)).toEqual(['Prairie Valley Bank', 'Juniper Ridge Bank', 'Cedar Fork Savings Bank', 'Harbor Hollow Bank']);
    await user.click(assets);
    expect(assets.getAttribute('aria-sort')).toBe('ascending');
    expect(names().slice(0, 4)).toEqual(['Cedar Fork Savings Bank', 'Juniper Ridge Bank', 'Prairie Valley Bank', 'Harbor Hollow Bank']);
    await user.click(assets);
    expect(assets.getAttribute('aria-sort')).toBe('none');
  });

  it('adds a second sort with Shift and reports the arrangement', async () => {
    const user = userEvent.setup();
    const views: TableView[] = [];
    table({ onViewChange: (v) => views.push(v) });
    await user.click(screen.getByRole('columnheader', { name: 'ROA' }));
    await user.keyboard('{Shift>}');
    await user.click(screen.getByRole('columnheader', { name: 'Bank' }));
    await user.keyboard('{/Shift}');
    expect(views.at(-1)?.sort).toEqual([
      { id: 'roa', desc: true },
      { id: 'name', desc: false },
    ]);
    // The two banks tied on ROA come in name order.
    expect(names().slice(0, 4)).toEqual(['Juniper Ridge Bank', 'Prairie Valley Bank', 'Harbor Hollow Bank', 'Cedar Fork Savings Bank']);
  });

  it('keeps filtered ties stable, ignores numeric matches and sorts missing figures last', () => {
    const rows = [
      { id: 'a', name: 'Branch 10', assets: null, roa: 0.1 },
      { id: 'b', name: 'OTHER', assets: 10, roa: 0.1 },
      { id: 'c', name: 'Branch 2', assets: 80, roa: 0.1 },
      { id: 'd', name: 'Branch 12', assets: 80, roa: 0.1 },
    ];
    table({ rows, view: { sort: [{ id: 'assets', desc: true }, { id: 'name', desc: false }], hidden: [], filter: ' BRANCH ' } });
    expect(names()).toEqual(['Branch 2', 'Branch 12', 'Branch 10', 'Total']);
  });

  it('filters on text and recomputes the count and totals', async () => {
    const user = userEvent.setup();
    table({ filterPlaceholder: 'Filter banks' });
    await user.type(screen.getByRole('searchbox', { name: 'Filter banks' }), 'savings');
    expect(names()).toEqual(['Cedar Fork Savings Bank', 'Total']);
    expect(screen.getByRole('status').textContent).toBe('1 of 4 rows');
    expect(screen.getAllByText('812K')).toHaveLength(2);
    await user.clear(screen.getByRole('searchbox'));
    await user.type(screen.getByRole('searchbox'), 'zzz');
    expect(screen.getByText('No rows match the filter.')).toBeTruthy();
  });

  it('follows a controlled view: hidden columns and sort', () => {
    table({ view: { sort: [{ id: 'name', desc: false }], hidden: ['roa'], filter: '' } });
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Bank', 'Assets $']);
    expect(names()[0]).toBe('Cedar Fork Savings Bank');
    expect(screen.getByRole('grid').getAttribute('aria-colcount')).toBe('2');
  });

  it('hides a column from the column chooser', async () => {
    const user = userEvent.setup();
    table();
    await user.click(screen.getByRole('button', { name: 'Columns' }));
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'ROA' }));
    expect(screen.queryByRole('columnheader', { name: 'ROA' })).toBeNull();
    // The first column cannot be hidden.
    expect(screen.queryByRole('menuitemcheckbox', { name: 'Bank' })).toBeNull();
  });

  it('moves with the arrow keys, sorts from the header and selects with Enter', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    table({ onSelect, selectedId: 'b' });
    const header = screen.getByRole('columnheader', { name: 'Bank' });
    expect(header.tabIndex).toBe(0);
    expect(screen.getAllByRole('columnheader').filter((h) => h.tabIndex === 0)).toHaveLength(1);
    header.focus();
    await user.keyboard('{ArrowRight}{Enter}');
    expect(screen.getByRole('columnheader', { name: /Assets/ }).getAttribute('aria-sort')).toBe('descending');
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowLeft}');
    expect(document.activeElement?.textContent).toBe('Juniper Ridge Bank');
    await user.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledWith('a', ROWS[0]);
    await user.keyboard('{Control>}{End}{/Control}');
    expect(document.activeElement?.textContent).toBe('0.006');
    expect(screen.getAllByRole('row').find((r) => r.getAttribute('aria-selected') === 'true')?.textContent).toContain('Cedar Fork');
  });

  it('copies the active cell and the whole table', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    table();
    screen.getAllByRole('gridcell')[0]?.focus();
    await user.keyboard('{Control>}c{/Control}');
    expect(writeText).toHaveBeenLastCalledWith('24.1M');
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(writeText).toHaveBeenLastCalledWith('Bank\tAssets\tROA\nJuniper Ridge Bank\t24100000\t0.011\nCedar Fork Savings Bank\t812000\t-0.004\nHarbor Hollow Bank\t\t0.006\nPrairie Valley Bank\t3420000000\t0.011');
  });

  it('draws only the rows in view, however many there are', () => {
    const many = Array.from({ length: 50_000 }, (_, i) => ({ id: String(i), name: `Bank ${i}`, assets: i, roa: 0 }));
    render(<DataTable rows={many} columns={COLUMNS} rowId={(r) => r.id} label="Many" />);
    expect(screen.getByRole('grid').getAttribute('aria-rowcount')).toBe('50002');
    expect(screen.getAllByRole('row').length).toBeLessThan(60);
  });

  it('chooses several rows by click, Space, Ctrl+A and its buttons, and leaves Enter and links to open one', async () => {
    const user = userEvent.setup();
    const opened: string[] = [];
    let last: ReadonlySet<string> = new Set();
    const columns: readonly DataColumn<Row>[] = [{ id: 'name', header: 'Bank', value: (r) => r.name, render: (r) => <a href={`#${r.id}`}>{r.name}</a> }, ...COLUMNS.slice(1)];
    function Choosing() {
      const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
      last = chosen;
      return <DataTable rows={ROWS} columns={columns} rowId={(r) => r.id} label="Banks" chosen={chosen} onChoose={setChosen} onSelect={(id) => opened.push(id)} />;
    }
    render(<Choosing />);
    const grid = screen.getByRole('grid', { name: 'Banks' }), rows = () => screen.getAllByRole('row').slice(1, 1 + ROWS.length);
    expect(grid.getAttribute('aria-multiselectable')).toBe('true');
    expect(rows().map((row) => row.getAttribute('aria-selected'))).toEqual(ROWS.map(() => 'false'));
    await user.click(within(rows()[1] as HTMLElement).getAllByRole('gridcell')[0] as HTMLElement);
    expect([...last]).toEqual([ROWS[1]?.id]);
    expect(rows()[1]?.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('status').textContent).toBe(`${ROWS.length} rows, 1 chosen`);
    // A link leads where it leads, and Enter opens the row: neither changes what is chosen.
    await user.click(within(rows()[0] as HTMLElement).getByRole('link'));
    expect(last.size).toBe(1);
    act(() => (within(rows()[2] as HTMLElement).getAllByRole('gridcell')[0] as HTMLElement).focus());
    await user.keyboard('{Enter}');
    expect(opened).toEqual([ROWS[2]?.id]);
    await user.keyboard(' ');
    expect(last.size).toBe(2);
    await user.keyboard(' ');
    expect(last.size).toBe(1);
    await user.keyboard('{Control>}a{/Control}');
    expect(last.size).toBe(ROWS.length);
    await user.click(screen.getByRole('button', { name: 'Choose none' }));
    expect(last.size).toBe(0);
    // Only what the filter shows is chosen, beside what was chosen before.
    await user.type(screen.getByRole('searchbox'), 'juniper');
    await user.click(screen.getByRole('button', { name: 'Choose all shown' }));
    expect(last.size).toBe(1);
  });

  it('says so when there is nothing to show', () => {
    render(<DataTable rows={[]} columns={COLUMNS} rowId={(r: Row) => r.id} label="Empty" />);
    expect(screen.getByText('Nothing to show yet.')).toBeTruthy();
  });
});

describe('headings', () => {
  const levels = () => [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((one) => `${one.tagName} ${one.textContent ?? ''}`);
  it('of a panel stand under the page’s own, and what is in it one deeper', () => {
    render(
      <>
        <h1>Lending</h1>
        <Panel title="Products"><SubHeading>What it affects</SubHeading><Panel title="Within it"><SubHeading>Deeper</SubHeading></Panel></Panel>
        <Panel><SubHeading>In one without a title</SubHeading></Panel>
        <h2>A business</h2>
        <Under><Panel title="Where it stands"><SubHeading>When it ends</SubHeading></Panel></Under>
      </>,
    );
    expect(levels()).toEqual(['H1 Lending', 'H2 Products', 'H3 What it affects', 'H3 Within it', 'H4 Deeper', 'H2 In one without a title', 'H2 A business', 'H3 Where it stands', 'H4 When it ends']);
    expect(screen.getByRole('region', { name: 'Where it stands' })).toBeTruthy();
  });
  it('of a panel in a window stand under the window’s title, wherever it was opened from', () => {
    render(<Under><Under><Dialog open onOpenChange={() => undefined} title="Changes"><Panel title="Orders">None</Panel></Dialog></Under></Under>);
    expect(levels()).toEqual(['H2 Changes', 'H3 Orders']);
  });
});

describe('controls', () => {
  it('wires a field label, hint and error to its control', () => {
    render(
      <Field label="Certificate rate" hint="The annual rate paid." error="Enter a rate of 15% or less.">
        {(control) => <TextField {...control} numeric suffix="%" defaultValue="22" />}
      </Field>,
    );
    const input = screen.getByRole('textbox', { name: 'Certificate rate' });
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')?.split(' ')).toHaveLength(2);
    expect(screen.getByRole('alert').textContent).toBe('Enter a rate of 15% or less.');
    expect(screen.getByRole('textbox', { description: /The annual rate paid/ })).toBe(input);
  });

  it('shows the direction of a change with an arrow and a tone that follows what is good', () => {
    const { container } = render(
      <>
        <Delta value={0.0012} text="+12 bps" good="down" />
        <Delta value={5} text="+5" />
        <Delta value={0} text="0" />
      </>,
    );
    const [costUp, up, flat] = [...container.querySelectorAll('span')];
    expect(costUp?.className).toContain('negative');
    expect(up?.className).toContain('positive');
    expect(flat?.className).toContain('neutral');
    expect(container.querySelectorAll('svg')).toHaveLength(3);
  });

  it('names badges for screen readers and hides an empty count', () => {
    render(
      <>
        <ModeBadge mode="policy" />
        <CountBadge count={3} label="3 unread messages" />
        <CountBadge count={0} label="No unread messages" />
      </>,
    );
    expect(screen.getByRole('img', { name: /Policy/ }).textContent).toBe('P');
    expect(screen.getByRole('img', { name: '3 unread messages' }).textContent).toBe('3');
    expect(screen.queryByRole('img', { name: 'No unread messages' })).toBeNull();
  });

  it('labels a seal when asked and hides it otherwise', () => {
    const { container } = render(
      <>
        <Seal charter={10021} size={160} label="Seal of Juniper Ridge Bank" />
        <Seal charter={10021} size={18} />
      </>,
    );
    expect(screen.getByRole('img', { name: 'Seal of Juniper Ridge Bank' })).toBeTruthy();
    const [full, mark] = [...container.querySelectorAll('svg')];
    expect(mark?.getAttribute('aria-hidden')).toBe('true');
    expect(full?.querySelectorAll('path').length).toBeGreaterThan(mark?.querySelectorAll('path').length ?? 0);
  });

  it('draws a sparkline through gaps and flat series without failing', () => {
    const { container } = render(
      <>
        <Sparkline values={[1, 2, null, 4, 3]} label="Rising" />
        <Sparkline values={[5, 5, 5]} />
        <Sparkline values={[]} />
      </>,
    );
    const paths = [...container.querySelectorAll('path')].map((p) => p.getAttribute('d') ?? '');
    expect(paths).toHaveLength(2);
    expect(paths[0]?.match(/M/g)).toHaveLength(2);
    expect(paths.join('')).not.toMatch(/NaN/);
    expect(screen.getByRole('img', { name: 'Rising' })).toBeTruthy();
  });

  it('lays figures out as a list of terms and amounts', () => {
    render(
      <Figures label="Earnings">
        <Figure label="Net income" value="$1.2M" title="$1,204,112.00">
          plan $1.0M
        </Figure>
      </Figures>,
    );
    expect(screen.getByRole('term').textContent).toBe('Net income');
    expect(screen.getByTitle('$1,204,112.00').textContent).toBe('$1.2M');
  });

  it('switches tabs with the keyboard', async () => {
    const user = userEvent.setup();
    function Example() {
      const [tab, setTab] = useState('one');
      return (
        <Tabs value={tab} onValueChange={setTab}>
          <TabList label="Sections">
            <Tab value="one">Balance sheet</Tab>
            <Tab value="two">Income statement</Tab>
          </TabList>
          <TabPanel value="one">Assets and liabilities</TabPanel>
          <TabPanel value="two">Revenue and expense</TabPanel>
        </Tabs>
      );
    }
    render(<Example />);
    screen.getByRole('tab', { name: 'Balance sheet' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Income statement' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tabpanel').textContent).toBe('Revenue and expense');
  });

  it('opens a named dialog, holds focus in it and closes on Escape', async () => {
    const user = userEvent.setup();
    function Example() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Button onClick={() => setOpen(true)}>Raise capital</Button>
          <Dialog open={open} onOpenChange={setOpen} title="Raise capital" description="Sell new common shares." footer={<Button variant="primary">Confirm</Button>} />
        </>
      );
    }
    render(<Example />);
    await user.click(screen.getByRole('button', { name: 'Raise capital' }));
    const dialog = screen.getByRole('dialog', { name: 'Raise capital' });
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(within(dialog).getByText('Sell new common shares.')).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Raise capital' })));
  });

  it('leaves the focus with whoever moved it on before it came to hand it back', async () => {
    const user = userEvent.setup();
    function Screen() {
      const [open, setOpen] = useState(false);
      return (
        <>
          {['First', 'Second'].map((name) => (
            <button key={name} type="button" onClick={() => setOpen(true)}>
              {name}
            </button>
          ))}
          <Dialog open={open} onOpenChange={setOpen} title="Withdraw this order?" />
        </>
      );
    }
    render(<Screen />);
    screen.getByRole('button', { name: 'First' }).focus();
    await user.keyboard('{Enter}');
    const close = within(await screen.findByRole('dialog')).getByRole('button', { name: 'Close' });
    // The dialog is gone, and the moment in which it gives the focus back is still to come: the player is on the next button already.
    vi.useFakeTimers();
    try {
      act(() => { fireEvent.click(close); });
      expect(screen.queryByRole('dialog')).toBeNull();
      const second = screen.getByRole('button', { name: 'Second' });
      act(() => { second.focus(); });
      act(() => { vi.runAllTimers(); });
      expect(document.activeElement).toBe(second);
    } finally {
      vi.useRealTimers();
    }
  });
  it('gives it back past a dialog under it that took it for want of anything else', async () => {
    function Screen() {
      const [open, setOpen] = useState(true), [asks, setAsks] = useState(false), [row, setRow] = useState(true), said = useRef<HTMLParagraphElement>(null);
      return (
        <Dialog open={open} onOpenChange={setOpen} title="Changes">
          <p ref={said} tabIndex={-1}>
            {row ? 'Signed.' : 'Withdrawn.'}
          </p>
          {row ? (
            <button type="button" onClick={() => setAsks(true)}>
              Withdraw
            </button>
          ) : null}
          <Dialog open={asks} onOpenChange={setAsks} returnTo={row ? undefined : said} title="Withdraw this order?" footer={<Button onClick={() => { setAsks(false); setRow(false); }}>Withdraw the order</Button>} />
        </Dialog>
      );
    }
    render(<Screen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw' }));
    const sure = await screen.findByRole('button', { name: 'Withdraw the order' });
    vi.useFakeTimers();
    try {
      act(() => { fireEvent.click(sure); });
      act(() => { screen.getByRole('dialog', { name: 'Changes' }).focus(); });
      act(() => { vi.runAllTimers(); });
      expect(document.activeElement).toBe(screen.getByText('Withdrawn.'));
    } finally {
      vi.useRealTimers();
    }
  });

  it('toggles a checkbox by its label and a segmented control by its options', async () => {
    const user = userEvent.setup();
    const onChecked = vi.fn();
    const onValue = vi.fn();
    render(
      <>
        <Checkbox checked={false} onCheckedChange={onChecked} label="Invest cash automatically" />
        <SegmentedControl label="Theme" value="vault" onValueChange={onValue} options={[{ value: 'vault', label: 'Vault' }, { value: 'ledger', label: 'Ledger' }]} />
      </>,
    );
    await user.click(screen.getByText('Invest cash automatically'));
    expect(onChecked).toHaveBeenCalledWith(true);
    await user.click(screen.getByRole('radio', { name: 'Ledger' }));
    expect(onValue).toHaveBeenCalledWith('ledger');
    expect(screen.getByRole('radiogroup', { name: 'Theme' })).toBeTruthy();
  });

  it('puts the theme and density on the document for menus and dialogs to inherit', () => {
    render(
      <UiProvider theme="ledger" density="touch">
        <span>content</span>
      </UiProvider>,
    );
    expect(document.documentElement.dataset.theme).toBe('ledger');
    expect(document.documentElement.dataset.density).toBe('touch');
    fireEvent.click(screen.getByText('content'));
  });
});
