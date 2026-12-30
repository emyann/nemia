import type { StatsOverview as OverviewRead } from 'objects';
import { CompareBars, CutFrame, SplitBar, Rereading, ReadTrouble } from '@/components/look';
import { Reading } from 'ui/parts';
import { Body, Headline, Label, Skeleton } from 'ui/ds';
import { dollars } from 'ui/facts/money';
import { BLOCKED_MEANS, RANGE_WORDS, type StatsRange, type StatsTabProps } from '@/lib/stats';
import { useStatsView } from '@/lib/useStatsView';
import { IdleBlock } from './IdleBlock';
import { StatsFactoryPanel } from './StatsFactoryPanel';
import { StatsInsights } from './StatsInsights';
import { cardsOf, NumberCard } from './StatsShared';

/** What a step's checks said of its tries, in words. */
function checksLine(checks: OverviewRead['steps'][number]['checks']) {
  const total = checks.passed + checks.refused + checks.unfinished;
  if (total === 0) return 'no checks';
  if (checks.refused === 0 && checks.unfinished === 0) return 'all pass';
  return `${Math.round((100 * checks.passed) / total)}% pass`;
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
          {all} tries {RANGE_WORDS[range].now}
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
            Mostly {top.step}: {top.tries} tries at {dollars(top.costUsd / top.tries)} each.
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
          <Label size="medium" component="h2" title={BLOCKED_MEANS} className="m-0 uppercase">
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
            label="Blocked actions"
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
    <Reading label="Reading stats…" className="grid gap-6 @5xl/page:grid-cols-[minmax(0,1fr)_20rem]">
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
 * The Overview tab: the factory's four numbers with their change against the window before, its steps, its idle time, its spend, the
 * actions its agents were refused, and what is worth a look, with the factory beside it where the page has room and under it where it has
 * not. Reads its own view for the range, and the idle time.
 */
export function StatsOverview({ factory, ...asked }: StatsTabProps) {
  const read = useStatsView('overview', factory, asked);
  const { range, span } = read.held;
  if (read.isError) return <ReadTrouble what="this factory's stats" error={read.error} />;
  if (read.data === undefined)
    return (
      <div data-stats-overview="reading" className="@container/stats">
        <OverviewReading />
      </div>
    );
  const data = read.data;
  return (
    <Rereading rereading={read.rereading} label="Reading stats…">
      <div data-stats-overview className="grid gap-6 @5xl/page:grid-cols-[minmax(0,1fr)_20rem]">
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
          <StepsStrip data={data} range={range} />
          <IdleBlock factory={factory} range={asked.range} span={asked.span} />
          <div className="grid gap-6 @3xl/stats:grid-cols-2">
            <Spend data={data} range={range} />
            <Blocked data={data} range={range} />
          </div>
          <StatsInsights insights={data.insights} factory={factory} range={range} asked={asked.range} span={span} />
        </div>
        <StatsFactoryPanel factory={factory} data={data} range={range} span={span} />
      </div>
    </Rereading>
  );
}
