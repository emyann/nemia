import { useNavigate } from '@tanstack/react-router';
import { useAskNemia } from '@/components/frame/HerSheet';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { CutFrame, CutPress, FRAMED_BOX, FRAMED_ROW, FRAMED_TABLE, RangeBar, Reading, Sticker, Rereading } from '@/components/look';
import { Body, Cell, Column, Headline, Label, Row, Skeleton, Table, TableBody, TableHeader } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import { durationWords } from '@/lib/duration';
import { statsSearch } from '@/lib/routeLoads';
import { RANGE_WORDS, type StatsRange, type StatsTabProps } from '@/lib/stats';
import { useStatsView } from '@/lib/useStatsView';
import { checkKeyOf, checksTableOf, type CheckRow } from '@/lib/statsChecks';

/** The time axis of every row's bar, in ms: 30 minutes. */
const AXIS_MS = 1_800_000;

/** A column's heading, in the look's small caps. */
const HEAD = 'uppercase';

/** A share from 0 to 1 as a whole percent. */
const percent = (share: number) => Math.round(share * 100);

/** The name a row goes by: its check's, or "all checks" for the step's checks together. */
const nameOf = (row: CheckRow) => row.check ?? 'all checks';

/** The key of a row in the address. */
const keyOf = (row: CheckRow) => checkKeyOf(row.workflow, row.step, row.check);

/** The sentence under the panel's name: how many of its runs failed, against the window before where that counted. */
function failedLine(row: CheckRow, range: StatsRange) {
  const failed = Math.round(row.refused * row.count);
  const before = row.before?.refused ?? null;
  const against = before === null ? '' : `, against ${percent(before)}% ${RANGE_WORDS[range].before}`;
  return `It failed ${failed} of its ${row.count} runs ${RANGE_WORDS[range].now}${against}.`;
}

/** One line of the panel's numbers: a label, and its figure in the mono face. */
function Figure({ label, children }: { label: string; children: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 border-t border-outline-variant py-2">
      <Body size="small" component="span" className="text-on-surface-variant">
        {label}
      </Body>
      <Body size="small" component="span" className="break-words font-mono">
        {children}
      </Body>
    </div>
  );
}

/** The selected check beside the table: its name, how often it ran and failed, its numbers, and Ask Nemia, which opens her chat on them. */
function CheckPanel({
  factory,
  row,
  rows,
  range,
  span,
}: {
  factory: string;
  row: CheckRow;
  rows: readonly CheckRow[];
  range: StatsRange;
  span: StatsTabProps['span'];
}) {
  const ask = useAskNemia();
  const question =
    row.check === null
      ? `Why do ${row.step} checks fail? What would catch it sooner?`
      : `Why does ${row.check} fail? What would catch it sooner?`;
  const whole =
    row.check === null ? undefined : rows.find((one) => one.check === null && one.workflow === row.workflow && one.step === row.step);
  const wholeBefore = whole?.before?.refused ?? null;
  return (
    <aside data-stats-panel className="min-w-0 @container/panel">
      <CutFrame size={28}>
        <div className="flex flex-col gap-5 p-5">
          <div className="flex min-w-0 flex-col gap-1">
            <Label size="small" component="span" className="uppercase text-on-surface-variant">
              Check
            </Label>
            <Headline size="large" component="h2" data-panel-name className="m-0 break-words font-brand">
              {nameOf(row)}
            </Headline>
            <Body size="small" className="m-0 break-words text-on-surface-variant">
              {row.workflow} · {row.step}
            </Body>
          </div>
          <div className="flex flex-wrap gap-3">
            <Sticker hue="ink" label="Ran">
              {row.count}
            </Sticker>
            <Sticker hue="ink" label="Fails">
              {percent(row.refused)}%
            </Sticker>
          </div>
          <Body size="medium" className="m-0">
            {failedLine(row, range)}
          </Body>
          <div className="flex flex-col">
            <Label size="small" component="h3" className="m-0 pb-1 uppercase">
              In numbers
            </Label>
            <Figure label="Failed">{`${Math.round(row.refused * row.count)} of ${row.count}`}</Figure>
            <Figure label="Median">{row.medianMs === null ? '—' : durationWords(row.medianMs, 'second')}</Figure>
            <Figure label="Slowest 10%">{row.p90Ms === null ? '—' : `over ${durationWords(row.p90Ms, 'second')}`}</Figure>
            {whole !== undefined && (
              <Figure label={`all ${row.step} checks`}>
                {`fail ${percent(whole.refused)}%${wholeBefore === null ? '' : `, ${percent(wholeBefore)}% ${RANGE_WORDS[range].before}`}`}
              </Figure>
            )}
          </div>
          <div className="flex flex-col gap-2 bg-surface-container-high p-4">
            <Body size="small" className="m-0 text-on-surface-variant">
              {question}
            </Body>
            <div className="flex flex-wrap items-center gap-3">
              <CutPress onPress={() => ask({ factory, from: span.from, to: span.to, question })}>Ask Nemia</CutPress>
            </div>
          </div>
        </div>
      </CutFrame>
    </aside>
  );
}

/** One row of the table: the check over its workflow and step, how often it ran, its fails, and its time on the fixed axis. */
function CheckTableRow({ row, range }: { row: CheckRow; range: StatsRange }) {
  const key = keyOf(row);
  const before = row.before?.refused ?? null;
  return (
    <Row id={key} data-stats-check={key} className={FRAMED_ROW}>
      <Cell className="py-2.5">
        <span className="flex min-w-0 flex-col">
          <Body size="large" component="span" className="break-words font-medium">
            {nameOf(row)}
          </Body>
          <Body size="small" component="span" className="break-words text-on-surface-variant">
            {row.workflow} · {row.step}
          </Body>
        </span>
      </Cell>
      <Cell className="font-mono">
        <span className="flex flex-col items-end">
          <span>{row.count}</span>
          <Body size="small" component="span" className="font-sans text-on-surface-variant">
            times
          </Body>
        </span>
      </Cell>
      <Cell className="font-mono">
        <span className="flex flex-col items-end">
          <span>{percent(row.refused)}%</span>
          {before !== null && (
            <Body size="small" component="span" className="font-sans text-on-surface-variant">
              {percent(before)}% {RANGE_WORDS[range].before}
            </Body>
          )}
        </span>
      </Cell>
      <Cell>{row.medianMs === null ? null : <RangeBar median={row.medianMs} slowest={row.p90Ms ?? row.medianMs} axis={AXIS_MS} />}</Cell>
      <Cell className="font-mono">
        <span className="flex flex-col items-end">
          <span>{row.medianMs === null ? '—' : durationWords(row.medianMs, 'second')}</span>
          {row.p90Ms !== null && (
            <Body size="small" component="span" className="font-sans text-on-surface-variant">
              {durationWords(row.p90Ms, 'second')} slowest 10%
            </Body>
          )}
        </span>
      </Cell>
    </Row>
  );
}

/** The table of the checks, each row a choice of the address's `row`, scrolling sideways inside its own box where the column is narrow. */
function ChecksTable({ rows, selected, range }: { rows: readonly CheckRow[]; selected: string; range: StatsRange }) {
  const navigate = useNavigate();
  const select = (keys: 'all' | Set<string | number>) => {
    const next = keys === 'all' ? undefined : [...keys][0];
    if (typeof next !== 'string' || next === selected) return;
    void navigate({ to: '.', search: (search: Record<string, unknown>) => statsSearch({ ...search, row: next }), resetScroll: false });
  };
  return (
    <CutFrame size={16}>
      <div data-table-box className={FRAMED_BOX}>
        <Table
          aria-label="Checks"
          density="dense"
          selectionMode="single"
          selectionBehavior="replace"
          disallowEmptySelection
          selectedKeys={[selected]}
          onSelectionChange={select}
          className={cn('min-w-[720px] table-fixed', FRAMED_TABLE)}
        >
          <TableHeader>
            <Column id="check" isRowHeader className={HEAD}>
              <Label size="small" component="span">
                Check
              </Label>
            </Column>
            <Column id="ran" align="end" className={cn(HEAD, 'w-[80px]')}>
              <Label size="small" component="span">
                Ran
              </Label>
            </Column>
            <Column id="fails" align="end" className={cn(HEAD, 'w-[120px]')}>
              <Label size="small" component="span">
                Fails
              </Label>
            </Column>
            <Column id="time" className={cn(HEAD, 'w-[200px]')}>
              <Label size="small" component="span">
                Median to slowest
              </Label>
            </Column>
            <Column id="median" align="end" className={cn(HEAD, 'w-[190px]')}>
              <Label size="small" component="span">
                Median
              </Label>
            </Column>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <CheckTableRow key={keyOf(row)} row={row} range={range} />
            ))}
          </TableBody>
        </Table>
      </div>
    </CutFrame>
  );
}

/** The strip under the table: the checks that always pass in under 10 seconds, named, with how many runs they made. */
function QuickStrip({ names, runs }: { names: readonly string[]; runs: number }) {
  const named = names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return (
    <CutFrame size={12}>
      <div data-stats-quick className="flex min-w-0 flex-col gap-1 p-4">
        <Label size="small" component="span" title="Always pass in under 10 s." className="uppercase text-on-surface-variant">
          Quick passes
        </Label>
        <Body size="small" className="m-0 break-words">
          {named}: {runs} {runs === 1 ? 'run' : 'runs'}.
        </Body>
      </div>
    </CutFrame>
  );
}

/** What the tab draws while its read is out, in the shape of the table and the panel. */
function ChecksReading() {
  return (
    <Reading label="Reading checks…" className="grid grid-cols-1 gap-6 @5xl/page:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid min-w-0 gap-4">
        <Skeleton className="h-8" />
        <Skeleton className="h-72" />
        <Skeleton className="h-16" />
      </div>
      <Skeleton className="h-96" />
    </Reading>
  );
}

/**
 * The Checks tab: every check of every step in a table, with its runs, its fails against the window before and its time from the median
 * to the slowest tenth on a 0 to 30 minute axis; the checks that always pass quickly named in a strip under it; and the selected check
 * beside it, where the page has room, and under it where it has not. The selected check is the address's `row` (`checkKeyOf`), the first
 * row where there is none or the view holds none such. Reads only its own view for the range.
 */
export function StatsChecks({ factory, row, ...asked }: StatsTabProps) {
  const read = useStatsView('checks', factory, asked);
  const { range, span } = read.held;
  if (read.isError) return <ReadTrouble what="this factory's checks" error={read.error} />;
  if (read.data === undefined)
    return (
      <div data-stats-checks="reading">
        <ChecksReading />
      </div>
    );
  const { rows, quick } = checksTableOf(read.data.checks);
  const chosen = rows.find((one) => keyOf(one) === row) ?? rows[0];
  if (chosen === undefined)
    return (
      <Rereading rereading={read.rereading} label="Reading checks…">
        <div data-stats-checks className="min-w-0">
          <Body size="small" className="m-0 text-on-surface-variant">
            No check ran {RANGE_WORDS[range].now}.
          </Body>
        </div>
      </Rereading>
    );
  return (
    <Rereading rereading={read.rereading} label="Reading checks…">
      <div data-stats-checks className="grid grid-cols-1 gap-6 @5xl/page:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid min-w-0 grid-cols-1 content-start gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <Label size="medium" component="h2" className="m-0 uppercase">
              Checks
            </Label>
            <Body size="small" className="m-0 text-on-surface-variant">
              {RANGE_WORDS[range].now} · axis 0–30 min
            </Body>
          </div>
          <ChecksTable rows={rows} selected={keyOf(chosen)} range={range} />
          {quick.names.length > 0 && <QuickStrip names={quick.names} runs={quick.runs} />}
        </div>
        <CheckPanel factory={factory} row={chosen} rows={read.data.checks} range={range} span={span} />
      </div>
    </Rereading>
  );
}
