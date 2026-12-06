import type { DecisionPatch, PropertyView, WorkoutProductView, WorkoutsView } from '@denovo/sim';
import { Figure, Figures, Panel, Select, cx, formatMoney, formatMoneyFull, formatMonthShort, formatPercent } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { useGame } from '../state/game';
import { useImpact } from '../state/use-impact';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';

const TOPICS = {
  workouts: 'Workouts and property held',
  modificationProgram: 'Modification program',
  propertyDisposition: 'How property taken is sold',
} as const;
/** In a list that sets every row at once: leave each as it is. */
const KEEP = 'keep';
/** For one property: sold as property taken on its loan type is. */
const FOLLOW = 'follow';

const share = (value: number, decimals = 0) => formatPercent(value, { kind: 'ratio', decimals });
const months = (value: number) => `${String(Math.round(value))} months`;
/** A gain or a loss, or nothing where there was neither. */
const gainText = (value: number) => (Math.abs(value) < 0.5 ? formatMoney(0) : `${formatMoney(Math.abs(value))} ${value > 0 ? 'gain' : 'loss'}`);

interface Draft {
  /** By loan type id: the program and the way of selling chosen here and not yet applied. */
  readonly program: Readonly<Record<string, string>>;
  readonly disposition: Readonly<Record<string, string>>;
  /** By property: the way chosen here, or FOLLOW. */
  readonly properties: Readonly<Record<number, string>>;
}
const EMPTY: Draft = { program: {}, disposition: {}, properties: {} };

/** What a property is set to once the month is played, as the game has it: what is queued for it, or what it has. */
const standing = (property: PropertyView) => (property.queued !== undefined ? property.queued : property.disposition) ?? FOLLOW;

function Editor({ view }: { readonly view: WorkoutsView }) {
  const submit = useGame((s) => s.submit);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [topic, setTopic] = useState<keyof typeof TOPICS>('workouts');
  const { totals, foreclosure } = view;
  const programName = useMemo(() => new Map(view.programs.map((program) => [program.id, program])), [view.programs]);
  const wayName = useMemo(() => new Map(view.dispositions.map((way) => [way.id, way])), [view.dispositions]);
  const lent = view.products;
  const secured = view.products.filter((product): product is WorkoutProductView & { property: NonNullable<WorkoutProductView['property']> } => product.property !== null);
  const programOf = (product: WorkoutProductView) => draft.program[product.id] ?? product.program;
  const wayOf = (product: WorkoutProductView) => draft.disposition[product.id] ?? product.property?.disposition ?? '';
  const propertyWay = (property: PropertyView) => draft.properties[property.id] ?? standing(property);

  const patch = useMemo<DecisionPatch | null>(() => {
    const program: Record<string, string> = {};
    const disposition: Record<string, string> = {};
    for (const product of view.products) {
      const chosen = draft.program[product.id];
      if (chosen !== undefined && chosen !== product.program) program[product.id] = chosen;
      const way = draft.disposition[product.id];
      if (way !== undefined && product.property && way !== product.property.disposition) disposition[product.id] = way;
    }
    const workouts: { program?: typeof program; disposition?: typeof disposition } = {};
    if (Object.keys(program).length > 0) workouts.program = program;
    if (Object.keys(disposition).length > 0) workouts.disposition = disposition;
    const next: { workouts?: typeof workouts; propertyActions?: { property: number; disposition: string | null }[] } = {};
    if (Object.keys(workouts).length > 0) next.workouts = workouts;
    // The queue is sent whole: every property whose way is to change when the month is played.
    const changed = view.properties.some((property) => (draft.properties[property.id] ?? standing(property)) !== standing(property));
    if (changed) {
      next.propertyActions = view.properties.flatMap((property) => {
        const wanted = draft.properties[property.id] ?? standing(property);
        return wanted === (property.disposition ?? FOLLOW) ? [] : [{ property: property.id, disposition: wanted === FOLLOW ? null : wanted }];
      });
    }
    return Object.keys(next).length > 0 ? next : null;
  }, [draft, view.products, view.properties]);
  const impact = useImpact(patch);

  const setEvery = (kind: 'program' | 'disposition', id: string) =>
    setDraft((d) => ({
      ...d,
      [kind]: Object.fromEntries(view.products.flatMap((product) => ((kind === 'program' ? product.programs : (product.property?.dispositions ?? [])).includes(id) ? [[product.id, id]] : d[kind][product.id] !== undefined ? [[product.id, d[kind][product.id]]] : []))),
    }));
  const chosenProgram = (id: string) => programName.get(id);

  return (
    <DecisionPage
      topic={topic}
      topicLabel={TOPICS[topic]}
      impact={impact}
      dirty={patch !== null}
      applyLabel="Set workouts"
      onApply={() => {
        if (patch) void submit(patch).then((result) => (result.ok ? setDraft(EMPTY) : undefined));
      }}
      onReset={() => setDraft(EMPTY)}
    >
      <Panel title="Loans in trouble and property held">
        <div className={table.stack}>
          <Figures>
            <Figure label="Nonperforming assets" value={`${formatMoney(totals.nonperformingAssets)} (${formatPercent(totals.nonperformingAssetsRatio, { kind: 'ratio' })} of loans and property held)`} title={formatMoneyFull(totals.nonperformingAssets)} />
            <Figure label="Loans in foreclosure" value={formatMoney(totals.inForeclosure)} title={formatMoneyFull(totals.inForeclosure)} />
            <Figure label="Loans on modified terms" value={formatMoney(totals.modified)} title={formatMoneyFull(totals.modified)} />
            <Figure label="Other real estate owned" value={totals.carrying > 0 ? `${formatMoney(totals.carrying)}, worth ${formatMoney(totals.worth)} today` : formatMoney(0)} title={formatMoneyFull(totals.carrying)} />
            <Figure label="Property taken last month" value={formatMoney(totals.month.taken)} />
            <Figure label="Property sold last month" value={totals.month.proceeds > 0 ? `${formatMoney(totals.month.proceeds)} (${gainText(totals.month.gain)})` : formatMoney(0)} />
            <Figure label="Written down last month" value={formatMoney(totals.month.writtenDown)} />
            <Figure label="Foreclosure and holding costs last month" value={totals.month.rent > 0 ? `${formatMoney(totals.month.costs)}, against rent of ${formatMoney(totals.month.rent)}` : formatMoney(totals.month.costs)} />
          </Figures>
          <p className={table.muted}>
            When a loan on real property defaults it is written down to what the property should bring, and the bank forecloses. In {foreclosure.homeState}, the bank’s home state, lenders foreclose{' '}
            {foreclosure.homeProcess === 'judicial' ? 'through the courts' : 'under a power of sale, without a court'}, which takes about {months(foreclosure.months[foreclosure.homeProcess])}. In states where{' '}
            {foreclosure.homeProcess === 'judicial' ? 'they sell under a power of sale' : 'a foreclosure goes through the courts'} it takes about {months(foreclosure.months[foreclosure.homeProcess === 'judicial' ? 'nonJudicial' : 'judicial'])}. While a foreclosure
            lasts it costs about {share(foreclosure.costPerYear)} of the loan a year. The property then comes onto the balance sheet as other real estate owned, at the lower of what the loan was carried at and what the property is worth.
          </p>
        </div>
      </Panel>

      <Panel
        title="Modifications, by loan type"
        flush
        actions={
          lent.length > 1 ? (
            <div className={table.bulk} onFocus={() => setTopic('modificationProgram')}>
              <Select
                aria-label="Set the modification program for every loan type"
                value={KEEP}
                onValueChange={(id) => (id === KEEP ? undefined : setEvery('program', id))}
                options={[{ value: KEEP, label: 'Set all programs' }, ...view.programs.map((program) => ({ value: program.id, label: program.label }))]}
              />
            </div>
          ) : undefined
        }
      >
        {lent.length === 0 ? (
          <p className={table.note}>The bank offers no loans yet.</p>
        ) : (
          <div className={table.scroll}>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Loan type</th>
                  <th scope="col" className={table.num}>
                    Owed
                  </th>
                  <th scope="col" className={table.num}>
                    60 or 90 days late
                  </th>
                  <th scope="col">Program for loans 60 days late</th>
                  <th scope="col" className={table.num}>
                    On modified terms
                  </th>
                  <th scope="col" className={table.num}>
                    Expected to fail again
                  </th>
                  <th scope="col" className={table.num}>
                    Modified last month
                  </th>
                  <th scope="col" className={table.num}>
                    Failed again last month
                  </th>
                </tr>
              </thead>
              <tbody>
                {lent.map((product) => {
                  const program = chosenProgram(programOf(product));
                  return (
                    <tr key={product.id} onFocus={() => setTopic('modificationProgram')}>
                      <th scope="row" className={table.wrap}>
                        {product.name}
                      </th>
                      <td className={table.num}>{formatMoney(product.balance)}</td>
                      <td className={table.num}>{formatMoney(product.seriouslyLate)}</td>
                      <td>
                        <div className={table.stacked}>
                          <Select
                            className={cx(table.select)}
                            aria-label={`${product.name}: modification program`}
                            value={programOf(product)}
                            onValueChange={(id) => setDraft((d) => ({ ...d, program: { ...d.program, [product.id]: id } }))}
                            options={product.programs.map((id) => ({ value: id, label: programName.get(id)?.label ?? id }))}
                          />
                          <span className={table.under}>{program && program.takeUp > 0 ? `${share(program.takeUp)} take it each month; ${share(program.redefault)} fail again` : 'No loan is modified'}</span>
                        </div>
                      </td>
                      <td className={table.num}>{formatMoney(product.modified)}</td>
                      <td className={table.num}>{product.modified > 0 ? share(product.failAgain) : ''}</td>
                      <td className={table.num}>{formatMoney(product.month.modified)}</td>
                      <td className={table.num}>{formatMoney(product.month.failedAgain)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className={table.note}>
          A program is offered each month to the borrowers who are 60 days late. Those who take it pay again on the new terms; a loan that pays for {months(foreclosure.seasoningMonths)} is a loan like any other again. A change applies from the coming month, and
          loans already modified keep their terms.
        </p>
      </Panel>

      <Panel title="The programs" flush>
        <div className={table.scroll}>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Program</th>
                <th scope="col">What the borrower is given</th>
                <th scope="col" className={table.num}>
                  Take it each month
                </th>
                <th scope="col" className={table.num}>
                  Written off
                </th>
                <th scope="col" className={table.num}>
                  Fail again
                </th>
              </tr>
            </thead>
            <tbody>
              {view.programs
                .filter((program) => program.takeUp > 0)
                .map((program) => (
                  <tr key={program.id}>
                    <th scope="row">{program.label}</th>
                    <td className={table.prose}>
                      {program.what}
                      {program.rateCut > 0 ? ` The rate comes down ${String(Math.round(program.rateCut * 1000) / 10)} percentage points.` : ''}
                      {program.extendMonths > 0 ? ` The term runs ${String(Math.round(program.extendMonths / 12))} years longer.` : ''}
                      {program.recovered > 0 ? ` About ${share(program.recovered)} of what is written off is expected back.` : ''}
                    </td>
                    <td className={table.num}>{share(program.takeUp)}</td>
                    <td className={table.num}>{program.forgiven > 0 ? share(program.forgiven) : ''}</td>
                    <td className={table.num}>{share(program.redefault)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel
        title="Foreclosure and property held, by loan type"
        flush
        actions={
          secured.length > 1 ? (
            <div className={table.bulk} onFocus={() => setTopic('propertyDisposition')}>
              <Select
                aria-label="Set how property is sold for every loan type"
                value={KEEP}
                onValueChange={(id) => (id === KEEP ? undefined : setEvery('disposition', id))}
                options={[{ value: KEEP, label: 'Set all property' }, ...view.dispositions.map((way) => ({ value: way.id, label: way.label }))]}
              />
            </div>
          ) : undefined
        }
      >
        {secured.length === 0 ? (
          <p className={table.note}>The bank makes no loans on real property yet. Home, construction, commercial property and farmland loans end in a foreclosure when they default.</p>
        ) : (
          <div className={table.scroll}>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Loan type</th>
                  <th scope="col" className={table.num}>
                    In foreclosure
                  </th>
                  <th scope="col" className={table.num}>
                    A foreclosure takes
                  </th>
                  <th scope="col" className={table.num}>
                    Property held
                  </th>
                  <th scope="col" className={table.num}>
                    Worth today
                  </th>
                  <th scope="col">Property taken is</th>
                  <th scope="col" className={table.num}>
                    Sold last month
                  </th>
                  <th scope="col" className={table.num}>
                    Costs last month
                  </th>
                </tr>
              </thead>
              <tbody>
                {secured.map((product) => {
                  const { property } = product;
                  const way = wayName.get(wayOf(product));
                  return (
                    <tr key={product.id} onFocus={() => setTopic('propertyDisposition')}>
                      <th scope="row" className={table.wrap}>
                        {product.name}
                      </th>
                      <td className={table.num} title={property.inForeclosure > 0 ? `The collateral should bring ${formatMoney(property.collateral)}.` : undefined}>
                        {formatMoney(property.inForeclosure)}
                      </td>
                      <td className={table.num}>{months(property.foreclosureMonths)}</td>
                      <td className={table.num} title={property.booked > property.carrying ? `Booked at ${formatMoney(property.booked)} and written down since.` : undefined}>
                        {formatMoney(property.carrying)}
                      </td>
                      <td className={table.num}>{formatMoney(property.worth)}</td>
                      <td>
                        <div className={table.stacked}>
                          <Select
                            className={cx(table.select)}
                            aria-label={`${product.name}: how property taken is sold`}
                            value={wayOf(product)}
                            onValueChange={(id) => setDraft((d) => ({ ...d, disposition: { ...d.disposition, [product.id]: id } }))}
                            options={property.dispositions.map((id) => ({ value: id, label: wayName.get(id)?.label ?? id }))}
                          />
                          <span className={table.under}>
                            {!way
                              ? ''
                              : way.lease
                                ? 'Let, and not sold'
                                : `About ${months(wayOf(product) === property.disposition && property.saleMonths !== null ? property.saleMonths : Math.max(1, way.months))} to sell${way.discount > 0 ? `, at ${share(way.discount)} under the market` : ''}`}
                          </span>
                        </div>
                      </td>
                      <td className={table.num} title={`Property taken last month: ${formatMoney(property.month.taken)}.`}>
                        {formatMoney(property.month.proceeds)}
                      </td>
                      <td className={table.num}>{formatMoney(property.month.costs)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className={table.note}>
          Property held costs money every month, for taxes, insurance and upkeep, and is written down when it is worth less than the bank carries it at. It sells faster in a rising market and slower in a falling one. Income property and farmland can be let instead,
          for rent that more than covers the cost of holding them.
        </p>
      </Panel>

      <Panel title="Properties held one by one" flush>
        {view.properties.length === 0 ? (
          <p className={table.note}>The bank holds no property taken on a loan kept one by one. When a foreclosure on such a loan is done, its property is listed here and can be sold on its own terms.</p>
        ) : (
          <div className={table.scroll}>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Taken from</th>
                  <th scope="col">Loan type</th>
                  <th scope="col">Taken</th>
                  <th scope="col" className={table.num}>
                    Booked at
                  </th>
                  <th scope="col" className={table.num}>
                    Carried at
                  </th>
                  <th scope="col" className={table.num}>
                    Worth today
                  </th>
                  <th scope="col">To be</th>
                </tr>
              </thead>
              <tbody>
                {view.properties.map((property) => {
                  const follows = secured.find((product) => product.id === property.product);
                  const followed = wayName.get(follows ? wayOf(follows) : property.applies)?.label ?? '';
                  return (
                    <tr key={property.id} onFocus={() => setTopic('propertyDisposition')}>
                      <th scope="row" className={table.wrap}>
                        {property.name}
                        {property.county ? <span className={table.under}> {property.county}</span> : null}
                      </th>
                      <td>{property.productName}</td>
                      <td>{`${formatMonthShort({ year: property.taken.year, month: property.taken.monthOfYear })}, ${property.monthsHeld === 0 ? 'this month' : `${String(property.monthsHeld)} months ago`}`}</td>
                      <td className={table.num}>{formatMoney(property.booked)}</td>
                      <td className={table.num}>{formatMoney(property.carrying)}</td>
                      <td className={table.num}>{formatMoney(property.worth)}</td>
                      <td>
                        <Select
                          className={cx(table.select)}
                          aria-label={`${property.name}: how the property is sold`}
                          value={propertyWay(property)}
                          onValueChange={(id) => setDraft((d) => ({ ...d, properties: { ...d.properties, [property.id]: id } }))}
                          options={[{ value: FOLLOW, label: `As its loan type: ${followed.toLowerCase()}` }, ...property.dispositions.map((id) => ({ value: id, label: wayName.get(id)?.label ?? id }))]}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <p className={table.muted}>
        Loans that are late and have not yet defaulted are on Credit quality; a large loan can be restructured on a program of its own on Material loans. Workouts stay where you set them in every control mode.
      </p>
    </DecisionPage>
  );
}

export function WorkoutsScreen() {
  const view = useView((engine) => engine.workouts(), []);
  return view ? <Editor view={view} /> : null;
}
