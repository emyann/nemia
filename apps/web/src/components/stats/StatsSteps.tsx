import { useNavigate } from '@tanstack/react-router';
import type { StatsSteps as StatsStepsView } from 'objects';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { CutFrame, FRAMED_ROW, FRAMED_TABLE, Reading, RuleBar, TableAtCut, Rereading } from '@/components/look';
import { Body, Cell, Column, Label, Row, Skeleton, Table, TableBody, TableHeader } from '@/components/ui/ds';
import { durationWords } from '@/lib/duration';
import { dayWords } from '@/lib/instant';
import { dollars } from '@/lib/money';
import { memoryWord } from '@/lib/queued';
import { statsSearch } from '@/lib/routeLoads';
import { RANGE_WORDS, type StatsRange, type StatsTabProps } from '@/lib/stats';
import { useStatsView } from '@/lib/useStatsView';
import { selectedKeyOf, stepRowKeyOf } from '@/lib/statsSteps';
import { type StepRow, StatsStepPanel } from './StatsStepPanel';

/** A long-lived session of the steps view. */
type SessionRow = StatsStepsView['sessions'][number];

const MI = 2 ** 20;

/** A figure over a quiet line, and a second quiet line where the window before has more to say. */
type Figure = { top: string; sub?: string; third?: string };

/** A whole-minute duration or a dash, for a figure the view has none of. */
const minutes = (ms: number | null) => (ms === null ? '—' : durationWords(ms, 'minute'));

/** What each cell of a row says, by column. */
function figuresOf(row: StepRow) {
  const last = row.before;
  const total = row.checks.passed + row.checks.refused + row.checks.unfinished;
  const perTry = row.ranMs === null || row.tries === 0 ? undefined : `${durationWords(row.ranMs / row.tries, 'second')} a try`;
  return {
    tries: { top: String(row.tries), sub: last === null ? 'new' : `was ${last.tries}` },
    spend: { top: dollars(row.costUsd), sub: last === null ? undefined : `was ${dollars(last.costUsd)}` },
    time: {
      top: minutes(row.ranMs),
      sub: perTry,
      third: last === null || last.ranMs === null ? undefined : `was ${minutes(last.ranMs)}`,
    },
    checks: { top: total === 0 ? '—' : `${Math.round((100 * row.checks.passed) / total)}%` },
    blocked: {
      top: row.deniedPerTry === null ? '—' : row.deniedPerTry.toFixed(2),
      sub: last?.deniedPerTry == null ? undefined : `was ${last.deniedPerTry.toFixed(2)}`,
    },
    waiting: { top: minutes(row.gateWaitMs), sub: last?.gateWaitMs == null ? undefined : `was ${minutes(last.gateWaitMs)}` },
    memory: {
      top: row.memory?.medianBytes == null ? '—' : memoryWord(row.memory.medianBytes),
      sub: row.memory?.askedBytes == null ? undefined : `asked ${memoryWord(row.memory.askedBytes)}`,
    },
  } satisfies Record<string, Figure>;
}

/** A figure over its quiet lines. */
function Figured({ figure }: { figure: Figure }) {
  return (
    <div className="flex flex-col items-end whitespace-nowrap">
      <Body size="small" component="span" className="font-mono">
        {figure.top}
      </Body>
      {[figure.sub, figure.third].map(
        (line, at) =>
          line !== undefined && (
            <Body key={at} size="small" component="span" className="text-on-surface-variant">
              {line}
            </Body>
          ),
      )}
    </div>
  );
}

/** The table's columns, after the step's: each figure's name. */
const COLUMNS = ['Tries', 'Spend', 'Session time', 'Checks pass', 'Blocked a try', 'Waiting on you', 'Memory'] as const;

/** One row of the table: the step over its agent, then each figure. */
function StepTableRow({ row }: { row: StepRow }) {
  const key = stepRowKeyOf(row);
  const figures = figuresOf(row);
  return (
    <Row id={key} className={FRAMED_ROW} data-stats-step-row={key}>
      <Cell>
        <div className="flex flex-col">
          <Body size="small" component="span" className="font-medium">
            {row.step}
          </Body>
          <Body size="small" component="span" className="text-on-surface-variant">
            {row.agent ?? 'no agent'}
          </Body>
        </div>
      </Cell>
      {[figures.tries, figures.spend, figures.time, figures.checks, figures.blocked, figures.waiting, figures.memory].map((figure, at) => (
        <Cell key={COLUMNS[at]} className="px-2">
          <Figured figure={figure} />
        </Cell>
      ))}
    </Row>
  );
}

/** The steps, a row each, in a frame that scrolls sideways inside its own box; a press selects a row. */
function StepsTable({
  rows,
  selected,
  onSelect,
}: {
  rows: readonly StepRow[];
  selected: string | undefined;
  onSelect: (key: string) => void;
}) {
  return (
    <CutFrame size={24}>
      <TableAtCut data-table-box>
        <Table
          aria-label="Steps"
          density="dense"
          className={FRAMED_TABLE}
          style={{ minWidth: 720 }}
          selectionMode="single"
          selectionBehavior="replace"
          disallowEmptySelection
          selectedKeys={selected === undefined ? [] : [selected]}
          onSelectionChange={(keys) => {
            const key = keys === 'all' ? undefined : [...keys][0];
            if (key !== undefined) onSelect(String(key));
          }}
        >
          <TableHeader>
            <Column id="step" isRowHeader>
              Step
            </Column>
            {COLUMNS.map((name) => (
              <Column key={name} id={name} align="end" className="px-2">
                {name}
              </Column>
            ))}
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <StepTableRow key={stepRowKeyOf(row)} row={row} />
            ))}
          </TableBody>
        </Table>
      </TableAtCut>
    </CutFrame>
  );
}

/** One bar of a chart card: the name, the rule and the figure in text; its `key` where two may share a name. */
type Bar = { key?: string; name: string; figure: string; value: number; reach?: number; tick?: number };

/** A chart card: its title and aside, then a row for each bar on one axis, or `empty` where there is none. */
function BarsCard({ title, aside, bars, axis, empty }: { title: string; aside: string; bars: Bar[]; axis: number; empty: string }) {
  return (
    <CutFrame size={16}>
      <div className="flex min-w-0 flex-col gap-3 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <Label size="medium" component="h2" className="m-0 uppercase">
            {title}
          </Label>
          <Body size="small" className="m-0 text-on-surface-variant">
            {aside}
          </Body>
        </div>
        {bars.length === 0 ? (
          <Body size="small" className="m-0 text-on-surface-variant">
            {empty}
          </Body>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {bars.map((bar) => (
              <li key={bar.key ?? bar.name} className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)_auto] items-center gap-3">
                <Body size="small" component="span" className="truncate" title={bar.name}>
                  {bar.name}
                </Body>
                <RuleBar value={bar.value} axis={axis} reach={bar.reach} tick={bar.tick} />
                <Body size="small" component="span" className="text-right font-mono text-on-surface-variant">
                  {bar.figure}
                </Body>
              </li>
            ))}
          </ul>
        )}
      </div>
    </CutFrame>
  );
}

/** A row's name in a chart: its step, and its agent where two rows share the step. */
const nameOf = (row: StepRow, rows: readonly StepRow[]) =>
  rows.filter((one) => one.step === row.step).length > 1 ? `${row.step} · ${row.agent ?? 'no agent'}` : row.step;

/** Spend per measured try, by step. */
function spendBars(rows: readonly StepRow[]) {
  const bars = rows
    .filter((row) => row.costUsd !== null && row.costTries > 0)
    .map((row) => {
      const each = (row.costUsd ?? 0) / row.costTries;
      return { name: nameOf(row, rows), figure: dollars(each), value: Math.round(each * 100) };
    })
    .sort((a, b) => b.value - a.value);
  return { bars, axis: Math.max(1, ...bars.map((bar) => bar.value)) };
}

/** Memory by step: the median, reaching to the peak, with a tick at what it asks. */
function memoryBars(rows: readonly StepRow[]) {
  const bars = rows.flatMap((row) => {
    const memory = row.memory;
    if (memory?.medianBytes == null) return [];
    const peak = memory.maxBytes ?? memory.medianBytes;
    return [
      {
        name: nameOf(row, rows),
        figure: `${memoryWord(memory.medianBytes)} · peak ${memoryWord(peak)}`,
        value: Math.round(memory.medianBytes / MI),
        reach: Math.round(peak / MI),
        tick: memory.askedBytes === null ? undefined : Math.round(memory.askedBytes / MI),
      } satisfies Bar,
    ];
  });
  bars.sort((a, b) => b.value - a.value);
  return { bars, axis: Math.max(1, ...bars.flatMap((bar) => [bar.reach, bar.tick ?? 0])) };
}

/** A session's name in its chart, with its factory where two share the name. */
const sessionNameOf = (session: SessionRow, sessions: readonly SessionRow[]) =>
  sessions.filter((one) => one.name === session.name).length > 1 ? `${session.name} · ${session.factory ?? 'no factory'}` : session.name;

/** Memory by long-lived session: the median held in use, reaching to the most, a tick at what it asks; one not measured is left out. */
function sessionBars(sessions: readonly SessionRow[]) {
  const bars = sessions.flatMap((session) => {
    const { askedBytes, inUse } = session.memory;
    if (inUse.medianBytes === null) return [];
    const most = inUse.maxBytes ?? inUse.medianBytes;
    return [
      {
        key: JSON.stringify([session.kind, session.factory, session.name]),
        name: sessionNameOf(session, sessions),
        figure: `${memoryWord(inUse.medianBytes)} · peak ${memoryWord(most)}`,
        value: Math.round(inUse.medianBytes / MI),
        reach: Math.round(most / MI),
        tick: askedBytes === null ? undefined : Math.round(askedBytes / MI),
      } satisfies Bar,
    ];
  });
  return bars.sort((a, b) => b.value - a.value);
}

/** The card of the long-lived sessions, which belong to no step: nothing where none was measured. */
function SessionsCard({ sessions }: { sessions: readonly SessionRow[] }) {
  const bars = sessionBars(sessions);
  if (bars.length === 0) return null;
  return (
    <div data-stats-sessions className="min-w-0">
      <BarsCard
        title="Memory in use, long-lived sessions"
        aside="grey: up to its peak · tick: what it asks"
        bars={bars}
        axis={Math.max(1, ...bars.flatMap((bar) => [bar.reach, bar.tick ?? 0]))}
        empty=""
      />
    </div>
  );
}

/** The two cards under the table. */
function Charts({ rows, range, days }: { rows: readonly StepRow[]; range: StatsRange; days: string }) {
  const spend = spendBars(rows);
  const memory = memoryBars(rows);
  return (
    <div className="grid gap-6 @3xl/stats:grid-cols-2">
      <BarsCard
        title="Spend per try"
        aside={days}
        bars={spend.bars}
        axis={spend.axis}
        empty={`No cost was measured ${RANGE_WORDS[range].now}.`}
      />
      <BarsCard
        title="Memory, median try"
        aside="grey: up to its peak · tick: what it asks"
        bars={memory.bars}
        axis={memory.axis}
        empty={`No memory measured ${RANGE_WORDS[range].now}.`}
      />
    </div>
  );
}

/** What the tab draws while its read is out, in the shape of what is coming. */
function StepsReading() {
  return (
    <Reading label="Reading steps…" className="grid gap-6 @5xl/page:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid min-w-0 gap-6">
        <Skeleton className="h-80" />
        <div className="grid grid-cols-1 gap-6 @3xl/stats:grid-cols-2">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      </div>
      <Skeleton className="h-96" />
    </Reading>
  );
}

/** The head line: what the table counts, and the windows. */
function Head({ span, before }: { span: StatsTabProps['span']; before: { from: string; to: string } | null }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4">
      <Label size="medium" component="h2" title="A step in several workflows counts once." className="m-0 uppercase">
        Steps
      </Label>
      <Body size="small" className="m-0 text-on-surface-variant">
        {dayWords(span.from)} – {dayWords(span.to)}
        {before === null ? '' : ` vs ${dayWords(before.from)} – ${dayWords(before.to)}`}
      </Body>
    </div>
  );
}

/**
 * The Steps tab: a table of the steps and their agents, each figure beside the window before, the spend per try and the memory of each
 * step under it, the memory of the long-lived sessions after them, and the selected step's panel beside it where the page has room and
 * under it where it has not. The selected row is the address's `row`. Reads only its own view for the range.
 */
export function StatsSteps({ factory, row, ...asked }: StatsTabProps) {
  const navigate = useNavigate();
  const read = useStatsView('steps', factory, asked);
  const { range, span } = read.held;
  if (read.isError) return <ReadTrouble what="this factory's step stats" error={read.error} />;
  if (read.data === undefined)
    return (
      <div data-stats-steps-tab="reading" className="@container/stats">
        <StepsReading />
      </div>
    );
  const rows = read.data.steps;
  const selected = selectedKeyOf(rows.map(stepRowKeyOf), row);
  const current = rows.find((one) => stepRowKeyOf(one) === selected);
  const days = `${dayWords(span.from)} to ${dayWords(span.to)}`;
  return (
    <Rereading rereading={read.rereading} label="Reading steps…">
      <div data-stats-steps-tab className="grid grid-cols-1 gap-6 @5xl/page:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="@container/stats grid min-w-0 grid-cols-1 content-start gap-6">
          <Head span={span} before={read.data.before} />
          {current === undefined ? (
            <Body size="small" className="m-0 text-on-surface-variant">
              No step ran {RANGE_WORDS[range].now}.
            </Body>
          ) : (
            <>
              <StepsTable
                rows={rows}
                selected={selected}
                onSelect={(key) =>
                  void navigate({
                    to: '.',
                    search: (search: Record<string, unknown>) => statsSearch({ ...search, row: key }),
                    resetScroll: false,
                  })
                }
              />
              <Charts rows={rows} range={range} days={days} />
            </>
          )}
          <SessionsCard sessions={read.data.sessions} />
        </div>
        {current !== undefined && <StatsStepPanel factory={factory} row={current} range={range} span={span} />}
      </div>
    </Rereading>
  );
}
