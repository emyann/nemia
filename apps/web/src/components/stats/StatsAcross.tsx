import { useQuery } from '@tanstack/react-query';
import type { StatsFactories } from 'objects';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { CutFrame, Reading, TextLink } from '@/components/look';
import { Body, Headline, Label, Skeleton } from '@/components/ui/ds';
import { quotaQuery } from '@/lib/api/quota';
import { statsFactoriesQuery } from '@/lib/api/stats';
import { durationWords } from '@/lib/duration';
import { dollars } from '@/lib/money';
import { statsRangeSearch } from '@/lib/routeLoads';
import { changeOf, changeWords, RANGE_WORDS, statsSpanOf, type StatsRange } from '@/lib/stats';
import { useNow } from '@/lib/useNow';
import { cardsOf, NumberCard, QuotaMeter, StatsRangeControl } from './StatsShared';

/** A factory's row of the view. */
type Row = StatsFactories['factories'][number];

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
        {change ?? 'no change to show'}
      </Body>
    </div>
  );
}

/** A cent figure for a change: a dollar amount in whole cents, null staying null. */
const cents = (usd: number | null) => (usd === null ? null : Math.round(usd * 100));

/**
 * A factory's row: its name, linking to its own Stats page at the same range, and its figures against the window before. Narrow, its
 * name stands on top and its figures in two columns under it.
 * @param props The row's props.
 * @param props.row The factory's figures.
 * @param props.range The range, which the link keeps.
 */
function FactoryRow({ row, range }: { row: Row; range: StatsRange }) {
  const { range: now, before } = row;
  return (
    <li
      data-stats-factory={row.factory}
      className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-outline-variant p-4 first:border-t-0 @3xl/stats:grid-cols-[minmax(0,1.4fr)_repeat(5,minmax(0,1fr))]"
    >
      <div className="col-span-2 min-w-0 @3xl/stats:col-span-1">
        <Body size="large" className="m-0 break-words font-medium">
          <TextLink to="/factories/$factory/stats" params={{ factory: row.factory }} search={statsRangeSearch({ range })}>
            {row.factory}
          </TextLink>
        </Body>
        <Body size="small" className="m-0 text-on-surface-variant">
          Its stats
        </Body>
      </div>
      <RowFigure label="Runs" value={String(now.runs)} now={now.runs} before={before?.runs ?? null} />
      <RowFigure label="Spent" value={dollars(now.spentUsd)} now={cents(now.spentUsd)} before={cents(before?.spentUsd ?? null)} />
      <RowFigure
        label="Cost per run"
        value={dollars(now.costPerRun)}
        now={cents(now.costPerRun)}
        before={cents(before?.costPerRun ?? null)}
      />
      <RowFigure
        label="Run time"
        value={now.timePerRun === null ? '—' : durationWords(now.timePerRun, 'minute')}
        now={now.timePerRun}
        before={before?.timePerRun ?? null}
      />
      <RowFigure
        label="Waiting on you"
        value={now.gateWaitMs === null ? '—' : durationWords(now.gateWaitMs, 'minute')}
        now={now.gateWaitMs}
        before={before?.gateWaitMs ?? null}
      />
    </li>
  );
}

/** The machine's panel: each Claude limit with its use now and its peak, and how many sessions waited for a slot. */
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
              Nothing measured on this machine {RANGE_WORDS[range].now}.
            </Body>
          )}
          {machine.quota.map((row) => (
            <QuotaMeter
              key={`${row.harness}/${row.window}`}
              row={row}
              label={windows.find((one) => one.key === row.window)?.label ?? row.window}
            />
          ))}
          {machine.queued !== null && (
            <div data-stats-queued className="flex flex-col gap-1">
              <Label size="small" component="span" className="uppercase">
                Waiting for a slot
              </Label>
              <Body size="small" className="m-0 text-on-surface-variant">
                {machine.queued === 0
                  ? `No session waited for a slot ${RANGE_WORDS[range].now}.`
                  : `At most ${machine.queued} session${machine.queued === 1 ? '' : 's'} at once${
                      machine.waitMs === null ? '' : `; the longest waited ${durationWords(machine.waitMs, 'minute')}`
                    }.`}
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
    <Reading label="Reading every factory's stats…" className="grid gap-6 @5xl/page:grid-cols-[minmax(0,1fr)_20rem]">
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
 * The Stats page across factories: the range, four number cards over every factory together, a row for each factory against the window
 * before, and the machine beside them where the page has room, under them where it has not. It reads one view for the range.
 * @param props The page's props.
 * @param props.range The range the address names.
 */
export function StatsAcross({ range }: { range: StatsRange }) {
  const span = statsSpanOf(useNow(60_000), range);
  const read = useQuery({ ...statsFactoriesQuery(span), placeholderData: (previous) => previous });
  const data = read.data;
  return (
    <div data-stats-across className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Body size="medium" className="m-0 text-on-surface-variant">
          Every factory side by side, and the machine they share.
        </Body>
        <StatsRangeControl range={range} searchOf={statsRangeSearch} className="w-auto" />
      </div>
      {read.isError && data === undefined ? (
        <ReadTrouble what="the stats of every factory" error={read.error} />
      ) : data === undefined ? (
        <div className="@container/stats pt-3">
          <AcrossReading />
        </div>
      ) : (
        <div className="grid gap-6 pt-3 @5xl/page:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="@container/stats grid min-w-0 content-start gap-6">
            <div className="grid grid-cols-1 gap-3 @lg/stats:grid-cols-2 @3xl/stats:grid-cols-4">
              {cardsOf(data, range).map((card) => (
                <NumberCard
                  key={card.id}
                  label={card.label}
                  figure={card.figure}
                  line={card.line}
                  before={data.days.filter((day) => day.day < span.from).map(card.day)}
                  now={data.days.filter((day) => day.day >= span.from).map(card.day)}
                />
              ))}
            </div>
            <section className="flex min-w-0 flex-col gap-2">
              <Label size="medium" component="h2" className="m-0 uppercase">
                Factories
              </Label>
              {data.factories.length === 0 ? (
                <Body size="small" className="m-0 text-on-surface-variant">
                  No run finished {RANGE_WORDS[range].now}.
                </Body>
              ) : (
                <CutFrame size={16}>
                  <ul data-stats-factories className="m-0 list-none p-0">
                    {data.factories.map((row) => (
                      <FactoryRow key={row.factory} row={row} range={range} />
                    ))}
                  </ul>
                </CutFrame>
              )}
            </section>
          </div>
          <MachinePanel machine={data.machine} range={range} />
        </div>
      )}
    </div>
  );
}
