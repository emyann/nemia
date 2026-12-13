import { useQuery } from '@tanstack/react-query';
import type { StatsOverview as OverviewRead } from 'objects';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { CompareBars, CutFrame, Reading, Sparkline, SplitBar } from '@/components/look';
import { Body, Headline, Label, Skeleton } from '@/components/ui/ds';
import { statsViewQuery } from '@/lib/api/stats';
import { durationWords } from '@/lib/duration';
import { dollars } from '@/lib/money';
import { changeOf, changeWords, RANGE_WORDS, type StatsRange, type StatsTabProps } from '@/lib/stats';
import { StatsFactoryPanel } from './StatsFactoryPanel';
import { StatsInsights } from './StatsInsights';

/** What the two windows of a card's sparkline are cut from: a day's figure, in whole units, or null for a day that counted none. */
type Figure = (day: OverviewRead['days'][number]) => number | null;

/** A figure in whole units: cents of a dollar amount, or the number itself, null staying null. */
const cents = (usd: number | null) => (usd === null ? null : Math.round(usd * 100));

/**
 * What a card says under its figure: its change against the window before in words, the window named, then `extra`; or that the
 * window before counted nothing.
 * @param now The figure now, in whole units.
 * @param before The figure before, in whole units.
 * @param range The range, which names the window before.
 * @param extra What else the line says after the change.
 */
function changeLine(now: number | null, before: number | null, range: StatsRange, extra?: string) {
  const change = changeWords(changeOf(now, before));
  return [change === null ? `nothing counted ${RANGE_WORDS[range].before}` : `${change} · vs ${RANGE_WORDS[range].before}`, extra]
    .filter((part) => part !== undefined)
    .join(' · ');
}

/** The first card's figure, its line and its sparkline's day figure, for each card the Overview opens with. */
function cardsOf(data: OverviewRead, range: StatsRange) {
  const { range: now, previous } = data;
  const before = RANGE_WORDS[range].before;
  const costBefore = previous?.costPerRun ?? null;
  const timeBefore = previous?.timePerRun ?? null;
  const waitBefore = previous?.gateWaitMs ?? null;
  const wait =
    now.gateWaitMs !== null && waitBefore !== null
      ? `${now.gateWaitMs === waitBefore ? 'no change' : `${now.gateWaitMs > waitBefore ? '+' : '-'}${durationWords(Math.abs(now.gateWaitMs - waitBefore), 'minute')}`} · ${durationWords(waitBefore, 'minute')} ${before}`
      : `nothing counted ${before}`;
  return [
    {
      id: 'runs',
      label: 'Runs',
      figure: String(now.runs),
      line: changeLine(now.runs, previous?.runs ?? null, range, now.merged === null ? undefined : `${now.merged} merged`),
      day: ((day) => day.runs) satisfies Figure,
    },
    {
      id: 'cost',
      label: 'Cost per run',
      figure: dollars(now.costPerRun),
      line: changeLine(cents(now.costPerRun), cents(costBefore), range) + (costBefore === null ? '' : ` (${dollars(costBefore)})`),
      day: ((day) => cents(day.costPerRun)) satisfies Figure,
    },
    {
      id: 'time',
      label: 'Run time',
      figure: now.timePerRun === null ? '—' : durationWords(now.timePerRun, 'minute'),
      line: changeLine(now.timePerRun, timeBefore, range) + (timeBefore === null ? '' : ` (${durationWords(timeBefore, 'minute')})`),
      day: ((day) => day.timePerRun) satisfies Figure,
    },
    {
      id: 'waiting',
      label: 'Waiting on you',
      figure: now.gateWaitMs === null ? '—' : durationWords(now.gateWaitMs, 'minute'),
      line: wait,
      day: ((day) => day.gateWaitMs) satisfies Figure,
    },
  ];
}

/** A number card: its label, its figure beside its two windows as a line, and its change in text. */
function NumberCard({
  label,
  figure,
  line,
  before,
  now,
}: {
  label: string;
  figure: string;
  line: string;
  before: (number | null)[];
  now: (number | null)[];
}) {
  return (
    <CutFrame size={16}>
      <div className="flex min-w-0 flex-col gap-2 p-4">
        <Label size="small" component="span" className="uppercase text-on-surface-variant">
          {label}
        </Label>
        <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
          <Headline size="medium" component="p" data-card-figure className="m-0 font-brand">
            {figure}
          </Headline>
          <Sparkline before={before} now={now} />
        </div>
        <Body size="small" className="m-0 text-on-surface-variant">
          {line}
        </Body>
      </div>
    </CutFrame>
  );
}

/** What a step's checks said of its tries, in words. */
function checksLine(checks: OverviewRead['steps'][number]['checks']) {
  const total = checks.passed + checks.refused + checks.unfinished;
  if (total === 0) return 'no checks';
  if (checks.refused === 0 && checks.unfinished === 0) return 'every check passes';
  return `${Math.round((100 * checks.passed) / total)}% of checks pass`;
}

/** The steps strip: each step's tries, its agent and how its checks went. */
function StepsStrip({ data, range }: { data: OverviewRead; range: StatsRange }) {
  const all = data.steps.reduce((sum, row) => sum + row.tries, 0);
  return (
    <section data-stats-steps className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <Label size="medium" component="h2" className="m-0 uppercase">
          Steps
        </Label>
        <Body size="small" className="m-0 text-on-surface-variant">
          how many times each step ran {RANGE_WORDS[range].now} · {all} in all
        </Body>
      </div>
      {data.steps.length === 0 ? (
        <Body size="small" className="m-0 text-on-surface-variant">
          No step ran {RANGE_WORDS[range].now}.
        </Body>
      ) : (
        <CutFrame size={16}>
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-px p-0">
            {data.steps.map((row) => (
              <li
                key={`${row.step}/${row.agent}`}
                data-stats-step={row.step}
                className="flex min-w-0 items-center justify-between gap-2 p-4"
              >
                <div className="min-w-0">
                  <Body size="medium" className="m-0 font-medium">
                    {row.step}
                  </Body>
                  <Body size="small" className="m-0 text-on-surface-variant">
                    {[row.agent, checksLine(row.checks)].filter((part) => part !== null).join(' · ')}
                  </Body>
                </div>
                <Headline size="medium" component="span" className="font-brand">
                  {row.tries}
                </Headline>
              </li>
            ))}
          </ul>
        </CutFrame>
      )}
    </section>
  );
}

/** Spend: what the agents cost, by step. */
function Spend({ data, range }: { data: OverviewRead; range: StatsRange }) {
  const rows = data.steps.filter((row) => row.costUsd !== null && row.costUsd > 0).sort((a, b) => (b.costUsd ?? 0) - (a.costUsd ?? 0));
  const spent = data.range.spentUsd;
  const counted = rows.reduce((sum, row) => sum + (row.costUsd ?? 0), 0);
  const top = rows[0];
  return (
    <CutFrame size={16}>
      <div className="flex min-w-0 flex-col gap-3 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <Label size="medium" component="h2" className="m-0 uppercase">
            Spend
          </Label>
          <Body size="small" className="m-0 text-on-surface-variant">
            {RANGE_WORDS[range].now}, all agents
          </Body>
        </div>
        <Headline size="medium" component="p" className="m-0 font-brand">
          {dollars(spent)}
        </Headline>
        {spent !== null && rows.length > 0 && (
          <SplitBar
            label="Spend by step"
            parts={rows.map((row) => ({
              name: row.step,
              value: Math.round((row.costUsd ?? 0) * 100),
              figure: dollars(row.costUsd),
              note: `${row.step} · ${Math.round((100 * (row.costUsd ?? 0)) / counted)}%`,
            }))}
          />
        )}
        {top !== undefined && top.costUsd !== null && top.tries > 0 && (
          <Body size="small" className="m-0 text-on-surface-variant">
            {top.step.charAt(0).toUpperCase() + top.step.slice(1)} is most of it: {top.tries} tries at {dollars(top.costUsd / top.tries)}{' '}
            each.
          </Body>
        )}
        {spent === null && (
          <Body size="small" className="m-0 text-on-surface-variant">
            No cost was measured {RANGE_WORDS[range].now}.
          </Body>
        )}
      </div>
    </CutFrame>
  );
}

/** Blocked actions: the calls an agent was refused each try, against the window before. */
function Blocked({ data, range }: { data: OverviewRead; range: StatsRange }) {
  return (
    <CutFrame size={16}>
      <div className="flex min-w-0 flex-col gap-3 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <Label size="medium" component="h2" className="m-0 uppercase">
            Blocked actions
          </Label>
          <Body size="small" className="m-0 text-on-surface-variant">
            per try, by agent · dashed: {RANGE_WORDS[range].before}
          </Body>
        </div>
        {data.agents.length === 0 ? (
          <Body size="small" className="m-0 text-on-surface-variant">
            No agent ran {RANGE_WORDS[range].now}.
          </Body>
        ) : (
          <CompareBars
            label="Blocked actions per try, by agent"
            rows={data.agents.map((row) => ({
              name: row.agent ?? 'no agent',
              now: Math.round((row.deniedPerTry ?? 0) * 100),
              before: row.before === null ? null : Math.round(row.before * 100),
              figure: row.deniedPerTry === null ? '—' : row.deniedPerTry.toFixed(2),
            }))}
          />
        )}
      </div>
    </CutFrame>
  );
}

/** What the Overview draws while its read is out, in the shape of what is coming. */
function OverviewReading() {
  return (
    <Reading label="Reading this factory's stats…" className="grid gap-6 @5xl/page:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid min-w-0 gap-6">
        <div className="grid grid-cols-1 gap-3 @lg/stats:grid-cols-2 @3xl/stats:grid-cols-4">
          {[0, 1, 2, 3].map((at) => (
            <Skeleton key={at} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-20" />
        <Skeleton className="h-48" />
      </div>
      <Skeleton className="h-96" />
    </Reading>
  );
}

/**
 * The Overview tab: the factory's four numbers with their change against the window before, its steps, its spend, the actions its agents
 * were refused, and what is worth a look, with the factory beside it where the page has room and under it where it has not. Reads only
 * its own view for the range.
 */
export function StatsOverview({ factory, range, span }: StatsTabProps) {
  const read = useQuery({
    ...statsViewQuery('overview', factory, span),
    placeholderData: (previous, query) => (query?.queryKey[2] === factory ? previous : undefined),
  });
  if (read.isError) return <ReadTrouble what="this factory's stats" error={read.error} />;
  if (read.data === undefined)
    return (
      <div data-stats-overview="reading" className="@container/stats">
        <OverviewReading />
      </div>
    );
  const data = read.data;
  return (
    <div data-stats-overview className="grid gap-6 @5xl/page:grid-cols-[minmax(0,1fr)_20rem]">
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
        <StepsStrip data={data} range={range} />
        <div className="grid gap-6 @3xl/stats:grid-cols-2">
          <Spend data={data} range={range} />
          <Blocked data={data} range={range} />
        </div>
        <StatsInsights insights={data.insights} factory={factory} range={range} span={span} />
      </div>
      <StatsFactoryPanel factory={factory} data={data} range={range} span={span} />
    </div>
  );
}
