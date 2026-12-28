// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ChartFrame, ColumnChart, Gauge, PointChart, tableHeight, TimeSeriesChart, UiProvider, DENSITY } from '../src/index';
import { asDrawn, layOut, wrap } from '../src/charts/axis-labels';
import { grownHeight } from '../src/table/height';

beforeAll(() => {
  // jsdom lays nothing out: give charts a width so they draw.
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 640 });
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
afterEach(cleanup);

const percent = (value: number) => `${(value * 100).toFixed(2)}%`;

describe('ChartFrame', () => {
  const frame = (legend: { label: string; slot: number; dashed?: boolean }[] = []) =>
    render(
      <ChartFrame label="Yields by maturity" legend={legend} table={{ columns: ['Maturity', 'Now'], rows: [['1 yr', '3.90%'], ['10 yr', '4.47%']] }} note="Read left to right.">
        <div data-testid="plot" />
      </ChartFrame>,
    );

  it('keeps the figures in the page as a table, and shows the table in place of the chart on request', async () => {
    frame();
    const figure = screen.getByRole('figure', { name: 'Yields by maturity' });
    // The table is there for a screen reader from the start.
    const table = within(figure).getByRole('table', { name: 'Yields by maturity' });
    expect(within(table).getByRole('rowheader', { name: '10 yr' })).toBeTruthy();
    expect(within(table).getByRole('cell', { name: '4.47%' })).toBeTruthy();
    expect(screen.getByTestId('plot').parentElement?.hidden).toBe(false);
    const toggle = screen.getByRole('button', { name: 'Show data table' });
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    await userEvent.click(toggle);
    expect(screen.getByTestId('plot').parentElement?.hidden).toBe(true);
    expect(screen.getByRole('button', { name: 'Show chart' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Read left to right.')).toBeTruthy();
  });

  it('shows a legend for two or more series and none for one, which the title already names', () => {
    frame([{ label: 'Now', slot: 0 }]);
    expect(screen.queryByRole('list', { name: 'Series' })).toBeNull();
    cleanup();
    frame([{ label: 'Now', slot: 0 }, { label: 'A year ago', slot: 2, dashed: true }]);
    const items = within(screen.getByRole('list', { name: 'Series' })).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual(['Now', 'A year ago']);
    // A series keeps its own color whatever else is shown: the key is the third data color.
    expect((items[1]?.firstElementChild as HTMLElement).style.color).toBe('var(--data-3)');
  });
});

describe('PointChart', () => {
  const chart = () =>
    render(
      <PointChart
        label="Treasury yields by maturity"
        categories={['3 mo', '2 yr', '10 yr']}
        xHeader="Maturity"
        format={percent}
        series={[
          { label: 'Now', slot: 0, values: [0.0381, 0.0411, 0.0447] },
          { label: 'A year ago', slot: 2, values: [0.045, null, 0.042], dashed: true },
        ]}
      />,
    );

  it('draws a line for each series and writes the same figures to its table, blank where a series has none', () => {
    const { container } = chart();
    expect(container.querySelectorAll('svg path').length).toBe(2);
    const rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(rows.map((row) => row.textContent)).toEqual(['MaturityNowA year ago', '3 mo3.81%4.50%', '2 yr4.11%', '10 yr4.47%4.20%']);
  });

  it('reads out every series at a point for the pointer and for the arrow keys', () => {
    const { container } = chart();
    const plot = screen.getByRole('img', { name: /Treasury yields by maturity\. The arrow keys/ });
    expect(plot.getAttribute('tabindex')).toBe('0');
    fireEvent.keyDown(plot, { key: 'ArrowRight' });
    expect(container.textContent).toContain('3.81%Now');
    expect(container.textContent).toContain('4.50%A year ago');
    fireEvent.keyDown(plot, { key: 'End' });
    expect(container.textContent).toContain('4.47%Now');
    fireEvent.keyDown(plot, { key: 'ArrowRight' });
    expect(container.textContent).toContain('4.47%Now');
    fireEvent.keyDown(plot, { key: 'ArrowLeft' });
    // The middle point: the series with no figure there is left out of the readout.
    expect(container.textContent).toContain('4.11%Now');
    expect(container.textContent).not.toContain('A year ago4');
    fireEvent.blur(plot);
    expect(container.querySelector('[role="presentation"]')).toBeNull();
    // The pointer finds a point by its column, not by landing on the line.
    const hit = container.querySelectorAll('rect')[2] as SVGRectElement;
    fireEvent.pointerEnter(hit);
    expect(container.querySelector('[role="presentation"]')?.textContent).toContain('10 yr');
  });
});

describe('ColumnChart', () => {
  it('draws one column a category, none for a zero, and marks the current one with its value', () => {
    const { container } = render(<ColumnChart label="Chance of a damaging hurricane by month" categories={['Jul', 'Aug', 'Sep']} values={[0, 0.023, 0.05]} current={2} xHeader="Month" valueHeader="Chance" format={percent} />);
    const columns = Array.from(container.querySelectorAll('svg path'));
    expect(columns).toHaveLength(3);
    expect(columns[0]?.getAttribute('d')).toBe('');
    expect(columns[2]?.getAttribute('d')).toMatch(/^M/);
    // The current month's value is written on it; the others are read from the axis, the readout or the table.
    const texts = Array.from(container.querySelectorAll('svg text')).map((text) => text.textContent);
    expect(texts.filter((text) => text === '5.00%')).toHaveLength(1);
    expect(texts).not.toContain('2.30%');
    expect(within(screen.getByRole('table')).getAllByRole('row').map((row) => row.textContent)).toEqual(['MonthChance', 'Jul0.00%', 'Aug2.30%', 'Sep5.00%']);
    const plot = screen.getByRole('img');
    fireEvent.keyDown(plot, { key: 'Home' });
    fireEvent.keyDown(plot, { key: 'ArrowRight' });
    expect(container.querySelector('[role="presentation"]')?.textContent).toBe('Aug2.30%Chance');
  });
});

describe('TimeSeriesChart', () => {
  it('writes its table whether or not the plotting library loads, with a column for each series and for a range', async () => {
    render(
      <UiProvider>
        <TimeSeriesChart
          label="Net income by month"
          x={['Jul 2026', 'Aug 2026', 'Sep 2026']}
          series={[{ label: 'Net income', slot: 0, values: [null, 0.01, 0.02] }]}
          band={{ label: 'Middle 80%', slot: 1, low: [null, 0.005, 0.01], high: [null, 0.015, 0.03] }}
          format={percent}
        />
      </UiProvider>,
    );
    expect(within(screen.getByRole('table')).getAllByRole('row').map((row) => row.textContent)).toEqual(['MonthNet incomeMiddle 80%, lowMiddle 80%, high', 'Jul 2026', 'Aug 20261.00%0.50%1.50%', 'Sep 20262.00%1.00%3.00%']);
    expect(within(screen.getByRole('list', { name: 'Series' })).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Net income', 'Middle 80%']);
    expect(screen.getByRole('img', { name: /Net income by month\. The arrow keys/ }).getAttribute('tabindex')).toBe('0');
    // jsdom has no screen for the library to measure, so it fails to load here: the chart says so and the table stands.
    expect(await screen.findByText('The chart could not be drawn. The data table has the same figures.')).toBeTruthy();
  });
});

describe('Gauge', () => {
  it('says its reading in words and places the marker between its ends', () => {
    const { container } = render(<Gauge label="The Federal Reserve's lean" value={0.5} low="Dovish" high="Hawkish" reading="Leaning hawkish" />);
    expect(screen.getByRole('img', { name: "The Federal Reserve's lean: Leaning hawkish" })).toBeTruthy();
    const marker = container.querySelectorAll('span')[1] as HTMLElement;
    expect(marker.style.left).toBe('75%');
    cleanup();
    const beyond = render(<Gauge label="Lean" value={-3} low="Dovish" high="Hawkish" reading="Strongly dovish" />);
    expect((beyond.container.querySelectorAll('span')[1] as HTMLElement).style.left).toBe('0%');
  });
});

describe('the names under a chart once the text has grown', () => {
  /** Ten px a letter. */
  const measure = (text: string) => text.length * 10;
  it('go over several lines where every word fits between two columns, and are all written', () => {
    expect(layOut(['Small businesses', 'Local governments', 'Households'], 120, 8, measure)).toEqual({ every: 1, first: 0, lines: [['Small', 'businesses'], ['Local', 'governments'], ['Households']] });
    // Two short words share a line.
    expect(wrap('Q1 2026 so far', 80, measure)).toEqual(['Q1 2026', 'so far']);
  });
  it('are fewer where a word does not fit, with room for each and the one that is kept among them', () => {
    // "governments" is 110 px and 8 apart from the next: two columns of 60 px hold it.
    const { every, first, lines } = layOut(['Small', 'Local governments', 'Wealthy', 'Larger'], 60, 8, measure, 3);
    expect([every, first, lines]).toEqual([2, 1, [[], ['Local', 'governments'], [], ['Larger']]]);
    for (const line of lines.flat()) expect(measure(line)).toBeLessThanOrEqual(2 * 60 - 8);
  });
  it('are measured by the widest digit, as a chart draws every digit', () => {
    expect(['$1.00M', '+10.0%', 'Q1 2026', 'Small'].map(asDrawn)).toEqual(['$8.88M', '+88.8%', 'Q8 8888', 'Small']);
  });
  it('are one where there is no room at all', () => {
    expect(layOut(['One', 'Two'], 0, 8, measure).every).toBe(2);
    expect(layOut([], 40, 8, measure).lines).toEqual([]);
  });
});

describe('tableHeight', () => {
  it('is the rows, the header and the toolbar at the density\'s sizes', () => {
    const { rowHeight, controlHeight } = DENSITY.comfortable;
    expect(tableHeight(9, 'comfortable')).toBe(9 * rowHeight + rowHeight + 4 + controlHeight + 26 + 2);
    expect(tableHeight(9, 'comfortable', false)).toBe(10 * rowHeight + 6);
    expect(tableHeight(9, 'touch')).toBeGreaterThan(tableHeight(9, 'compact'));
  });
  it('grows with the text by its header and rows alone, whether it was given in px or by the window', () => {
    // Nine rows, the header and its 6 px, twice over; the toolbar takes what it takes, and there is room for a bar that scrolls sideways.
    expect(grownHeight(tableHeight(9, 'comfortable'), 2, 'comfortable', true)).toBe(`calc((${String(10 * 32 + 6 + 56)}px - 56px) * 2 + 17px)`);
    expect(grownHeight('min(46vh, 480px)', 1.5, 'comfortable', false)).toBe('calc((min(46vh, 480px) - 0px) * 1.5 + 17px)');
    expect(grownHeight('100%', 2, 'compact', false, '30vh')).toBe('calc((30vh - 0px) * 2 + 17px)');
  });
  it('is left alone at the usual size, and where the rows or the container set it', () => {
    expect([grownHeight(400, 1, 'comfortable', true), grownHeight('auto', 2, 'comfortable', true), grownHeight('100%', 2, 'comfortable', true), grownHeight(undefined, 2, 'comfortable', true), grownHeight('100%', 1, 'comfortable', true, '30vh')]).toEqual([null, null, null, null, null]);
  });
});
