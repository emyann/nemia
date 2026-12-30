import { useQuery } from '@tanstack/react-query';
import type { StatsFactories, StatsIdle } from 'objects';
import { CutFrame, Rereading, TextLink, ReadTrouble } from '@/components/look';
import { Reading } from 'ui/parts';
import { Body, Headline, Label, Skeleton } from 'ui/ds';
import { quotaQuery } from '@/lib/api/quota';
import { durationWords } from '@/lib/duration';
import { dollars } from 'ui/facts/money';
import { statsRangeSearch } from '@/lib/routeLoads';
import { changeOf, changeWords, permille, RANGE_WORDS, shareWords, statsSpanOf, type StatsRange } from '@/lib/stats';
import { useNow } from 'ui/parts';
import { useIdle, useStatsAcross } from '@/lib/useStatsView';
import { IdleBlock } from './IdleBlock';
import { RangeButtons } from './StatsRange';
import { cardsOf, NumberCard, QuotaMeter } from './StatsShared';

/** A factory's row: its figures of the view, undefined where it had no run and no try, and its idle time, undefined where none was read. */
type Row = {
  readonly factory: string;
  readonly ran: StatsFactories['factories'][number] | undefined;
  readonly idle: StatsIdle['factories'][number] | undefined;
};

/** A row per factory: those the view answers in its order, then those that only sat idle, by name. */
const rowsOf = (ran: StatsFactories['factories'], idle: StatsIdle['factories'] = []) => {
  const idleBy = new Map(idle.map((one) => [one.factory, one]));
  const named = new Set(ran.map((one) => one.factory));
  return [
    ...ran.map((one) => ({ factory: one.factory, ran: one, idle: idleBy.get(one.factory) })),
    ...idle.filter((one) => !named.has(one.factory)).map((one) => ({ factory: one.factory, ran: undefined, idle: one })),
  ] satisfies readonly Row[];
};

/**
 * One figure of a factory's row: its label, its value, and its change against the window before in text, or that there is none.
 * @param props The figure's props.
 * @param props.label What the figure is.
 * @param props.value The figure, as it is said.
 * @param props.now The figure now, in whole units, for its change.
 * @param props.before The figure before, in whole units.
 */
function RowFigure({ label, value, now, before }: { label: string; value: string; now: number | null; before: number | null }) {
  const change = changeWords(changeOf(now, before));
  return (
    <div className="flex min-w-0 flex-col">
      <Label size="small" component="span" className="uppercase text-on-surface-variant">
        {label}
      </Label>
      <Body size="medium" component="span" className="font-mono">
        {value}
      </Body>
      <Body size="small" component="span" className="text-on-surface-variant">
        {change ?? '—'}
      </Body>
    </div>
  );
}

/** A cent figure for a change: a dollar amount in whole cents, null staying null. */
const cents = (usd: number | null) => (usd === null ? null : Math.round(usd * 100));

/** The figures of a window a factory did not run in: none. */
const NOT_RUN = { runs: null, spentUsd: null, costPerRun: null, timePerRun: null, gateWaitMs: null };

/** A length of time to the minute, or that none was measured. */
const spanWords = (ms: number | null) => (ms === null ? '—' : durationWords(ms, 'minute'));

/**
 * A factory's row: its name, linking to its own Stats page at the same range, and its figures against the window before. Narrow, its
 * name stands on top and its figures in two columns under it; wider, three to a line beside it, and all six on one where they fit.
 * @param props The row's props.
 * @param props.row The factory's figures and its idle time.
 * @param props.range The range, which the link keeps.
 */
function FactoryRow({ row: { factory, ran, idle }, range }: { row: Row; range: StatsRange }) {
  const now = ran?.range ?? NOT_RUN;
  const before = ran?.before ?? NOT_RUN;
  return (
    <li
      data-stats-factory={factory}
      className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-outline-variant p-4 first:border-t-0 @3xl/stats:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))] @5xl/stats:grid-cols-[minmax(0,1.4fr)_repeat(6,minmax(0,1fr))]"
    >
      <div className="col-span-2 min-w-0 @3xl/stats:col-span-1 @3xl/stats:row-span-2 @5xl/stats:row-span-1">
        <Body size="large" className="m-0 break-words font-medium">
          <TextLink to="/factories/$factory/stats" params={{ factory }} search={statsRangeSearch({ range })}>
            {factory}
          </TextLink>
        </Body>
      </div>
      <RowFigure label="Runs" value={String(now.runs ?? '—')} now={now.runs} before={before.runs} />
      <RowFigure label="Spent" value={dollars(now.spentUsd)} now={cents(now.spentUsd)} before={cents(before.spentUsd)} />
      <RowFigure label="Cost per run" value={dollars(now.costPerRun)} now={cents(now.costPerRun)} before={cents(before.costPerRun)} />
      <RowFigure label="Time per run" value={spanWords(now.timePerRun)} now={now.timePerRun} before={before.timePerRun} />
      <RowFigure label="Waiting on you" value={spanWords(now.gateWaitMs)} now={now.gateWaitMs} before={before.gateWaitMs} />
      <RowFigure
        label="Idle"
        value={shareWords(idle?.range.share ?? null)}
        now={permille(idle?.range.share)}
        before={permille(idle?.before?.share)}
      />
    </li>
  );
}

/** The machine's panel: each usage limit with its use now and its peak, and how many sessions waited for a slot. */
function MachinePanel({ machine, range }: { machine: StatsFactories['machine']; range: StatsRange }) {
  const windows = useQuery(quotaQuery).data?.windows ?? [];
  const measured = machine.quota.length > 0 || machine.queued !== null;
  return (
    <aside data-stats-machine className="min-w-0">
      <CutFrame size={28}>
        <div className="flex flex-col gap-5 p-5">
          <div className="flex min-w-0 flex-col gap-1">
            <Label size="small" component="span" className="uppercase text-on-surface-variant">
              This machine
            </Label>
            <Headline size="large" component="h2" className="m-0 font-brand uppercase">
              Shared limits
            </Headline>
          </div>
          {!measured && (
            <Body size="small" className="m-0 text-on-surface-variant">
              Nothing measured {RANGE_WORDS[range].now}.
            </Body>
          )}
          {machine.quota.map((row, at) => (
            <QuotaMeter key={`${at}/${row.window}`} row={row} label={windows.find((one) => one.key === row.window)?.label ?? row.window} />
          ))}
          {machine.queued !== null && (
            <div data-stats-queued className="flex flex-col gap-1">
              <Label size="small" component="span" title="Sessions that waited for a free slot." className="uppercase">
                Queued
              </Label>
              <Body size="small" className="m-0 text-on-surface-variant">
                {machine.queued === 0
                  ? `No waits ${RANGE_WORDS[range].now}.`
                  : `Up to ${machine.queued} at once${
                      machine.waitMs === null ? '' : ` · longest ${durationWords(machine.waitMs, 'minute')}`
                    }`}
              </Body>
            </div>
          )}
        </div>
      </CutFrame>
    </aside>
  );
}

/** What the page draws while its read is out, in the shape of what is coming. */
function AcrossReading() {
  return (
    <Reading label="Reading stats…" className="grid gap-6 @5xl/page:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid min-w-0 gap-6">
        <div className="grid grid-cols-1 gap-3 @lg/stats:grid-cols-2 @3xl/stats:grid-cols-4">
          {[0, 1, 2, 3].map((at) => (
            <Skeleton key={at} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-48" />
      </div>
      <Skeleton className="h-64" />
    </Reading>
  );
}

/**
 * The Stats page across factories: the range, four number cards over every factory together, how long none was at work, a row for each
 * factory that ran or was measured against the window before, and the machine beside them where the page has room, under them where it has
 * not. It reads one view for the range, and the idle time. It takes the range the address names.
 */
export function StatsAcross({ range: asked }: { range: StatsRange }) {
  const askedSpan = statsSpanOf(useNow(60_000), asked);
  const read = useStatsAcross({ range: asked, span: askedSpan });
  const idle = useIdle(undefined, { range: asked, span: askedSpan }).data?.factories;
  const { range, span } = read.held;
  const data = read.data;
  const rows = rowsOf(data?.factories ?? [], idle);
  return (
    <div data-stats-across className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
        <RangeButtons range={asked} />
      </div>
      {read.isError && data === undefined ? (
        <ReadTrouble what="the stats of every factory" error={read.error} />
      ) : data === undefined ? (
        <div className="@container/stats pt-3">
          <AcrossReading />
        </div>
      ) : (
        <Rereading rereading={read.rereading} label="Reading stats…" className="grid gap-6 pt-3 @5xl/page:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="@container/stats grid min-w-0 content-start gap-6">
            <div className="grid grid-cols-1 gap-3 @lg/stats:grid-cols-2 @3xl/stats:grid-cols-4">
              {cardsOf(data, range).map((card) => (
                <NumberCard
                  key={card.id}
                  label={card.label}
                  figure={card.figure}
                  line={card.line}
                  breakdown={card.breakdown}
                  before={data.days.filter((day) => day.day < span.from).map(card.day)}
                  now={data.days.filter((day) => day.day >= span.from).map(card.day)}
                />
              ))}
            </div>
            <IdleBlock range={asked} span={askedSpan} />
            <section className="flex min-w-0 flex-col gap-2">
              <Label size="medium" component="h2" className="m-0 uppercase">
                Factories
              </Label>
              {rows.length === 0 ? (
                <Body size="small" className="m-0 text-on-surface-variant">
                  No run finished {RANGE_WORDS[range].now}.
                </Body>
              ) : (
                <CutFrame size={16}>
                  <ul data-stats-factories className="m-0 list-none p-0">
                    {rows.map((row) => (
                      <FactoryRow key={row.factory} row={row} range={asked} />
                    ))}
                  </ul>
                </CutFrame>
              )}
            </section>
          </div>
          <MachinePanel machine={data.machine} range={range} />
        </Rereading>
      )}
    </div>
  );
}
