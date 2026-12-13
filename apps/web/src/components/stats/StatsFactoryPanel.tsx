import { useQuery } from '@tanstack/react-query';
import type { StatsOverview as OverviewRead } from 'objects';
import { useAskNemia } from '@/components/frame/HerSheet';
import { CutFrame, CutPress, RuleBar, Sticker } from '@/components/look';
import { Body, Headline, Label, Title } from '@/components/ui/ds';
import { quotaQuery } from '@/lib/api/quota';
import { dayWords } from '@/lib/instant';
import { changeOf, RANGE_WORDS, type StatsRange, type StatsTabProps } from '@/lib/stats';

/** The changes of each day, newest first: the agents and steps named, then the skills. */
function changesOf(marks: OverviewRead['marks']) {
  const days = [...new Set(marks.map((mark) => mark.day))].sort().reverse();
  return days.map((day) => {
    const of = marks.filter((mark) => mark.day === day);
    const named = of.filter((mark) => mark.kind !== 'skill').map((mark) => mark.name);
    const skills = of.filter((mark) => mark.kind === 'skill').map((mark) => mark.name);
    const skillWords = `${skills.length} skill${skills.length === 1 ? '' : 's'}`;
    const title = named.length === 0 ? skillWords : skills.length === 0 ? named.join(', ') : `${named.join(', ')}, and ${skillWords}`;
    return { day, title, skills };
  });
}

/** The sentence under the summary's name: the runs that finished, and what each cost against the window before. */
function summaryOf(data: OverviewRead, range: StatsRange) {
  const cost = data.range.costPerRun;
  const before = data.previous?.costPerRun ?? null;
  const change = changeOf(cost === null ? null : Math.round(cost * 100), before === null ? null : Math.round(before * 100));
  const clause =
    change.kind === 'times'
      ? `, each costing ${(change.tenths / 10).toFixed(1)}× as much as ${RANGE_WORDS[range].before}`
      : change.kind === 'percent' && change.percent !== 0
        ? `, each costing ${Math.abs(change.percent)}% ${change.percent > 0 ? 'more' : 'less'} than ${RANGE_WORDS[range].before}`
        : '';
  return `${data.range.runs} runs finished${clause}.`;
}

/** One quota window the system reported: its latest use against its axis, with its peak reached on. */
function QuotaMeter({ row, label }: { row: OverviewRead['quota'][number]; label: string }) {
  return (
    <div data-stats-quota={row.window} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <Label size="small" component="span" className="uppercase">
          {row.harness} {label} limit
        </Label>
        <Body size="small" component="span" className="font-mono">
          {row.latest}% used
        </Body>
      </div>
      <RuleBar value={row.latest} axis={100} reach={row.peak} />
      <Body size="small" className="m-0 text-on-surface-variant">
        Peaked at {row.peak}%: past it, runs wait for a slot.
      </Body>
    </div>
  );
}

/** The days the factory's agents, steps and skills changed on, newest first. */
function Changes({ marks }: { marks: OverviewRead['marks'] }) {
  const changes = changesOf(marks);
  if (changes.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      <Label size="small" component="h3" className="m-0 uppercase">
        Changes
      </Label>
      <ul className="m-0 flex list-none flex-col p-0">
        {changes.map((change) => (
          <li key={change.day} className="grid grid-cols-[4rem_minmax(0,1fr)] gap-x-3 border-t border-outline-variant py-2">
            <Label size="small" component="span" className="uppercase text-on-surface-variant">
              {dayWords(change.day)}
            </Label>
            <div className="min-w-0">
              <Body size="small" className="m-0 break-words">
                {change.title}
              </Body>
              {change.skills.length > 0 && (
                <Body size="small" className="m-0 break-words text-on-surface-variant">
                  {change.skills.join(', ')}
                </Body>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The range summed up in a sentence, and Ask Nemia, which opens her chat on this factory and these days. */
function Summary({ factory, data, range, span }: { factory: string; data: OverviewRead; range: StatsRange; span: StatsTabProps['span'] }) {
  const ask = useAskNemia();
  return (
    <div className="flex flex-col gap-2 bg-surface-container-high p-4">
      <Title size="small" component="h3" className="m-0">
        Your {RANGE_WORDS[range].noun}, summarized
      </Title>
      <Body size="small" className="m-0 text-on-surface-variant">
        {summaryOf(data, range)} Ask Nemia what changed and what to fix first.
      </Body>
      <div className="flex flex-wrap items-center gap-3">
        <CutPress onPress={() => ask({ factory, from: span.from, to: span.to, question: 'What changed, and what should I fix first?' })}>
          Ask Nemia
        </CutPress>
      </div>
    </div>
  );
}

/**
 * The factory beside the Overview: its name, its workflow and agent counts, each quota window the system reported with its latest use
 * and its peak, the days its agents, steps and skills changed on, and the summary with Ask Nemia.
 */
export function StatsFactoryPanel({
  factory,
  data,
  range,
  span,
}: {
  factory: string;
  data: OverviewRead;
  range: StatsRange;
  span: StatsTabProps['span'];
}) {
  const windows = useQuery(quotaQuery).data?.windows ?? [];
  return (
    <aside data-stats-panel className="min-w-0 @container/panel">
      <CutFrame size={28}>
        <div className="flex flex-col gap-5 p-5">
          <div className="flex min-w-0 flex-col gap-1">
            <Label size="small" component="span" className="uppercase text-on-surface-variant">
              Factory
            </Label>
            <Headline size="large" component="h2" className="m-0 break-words font-brand uppercase">
              {factory}
            </Headline>
          </div>
          <div className="flex flex-wrap gap-3">
            <Sticker hue="ink" label="Workflows">
              {data.factory?.workflows ?? '—'}
            </Sticker>
            <Sticker hue="ink" label="Agents">
              {data.factory?.agents ?? '—'}
            </Sticker>
          </div>
          {data.quota.map((row) => (
            <QuotaMeter
              key={`${row.harness}/${row.window}`}
              row={row}
              label={windows.find((one) => one.key === row.window)?.label ?? row.window}
            />
          ))}
          <Changes marks={data.marks} />
          <Summary factory={factory} data={data} range={range} span={span} />
        </div>
      </CutFrame>
    </aside>
  );
}
