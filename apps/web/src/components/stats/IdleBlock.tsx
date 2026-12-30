import type { StatsIdle } from 'objects';
import { CutFrame, ReadTrouble, SplitBar } from '@/components/look';
import { Reading } from 'ui/parts';
import { Body, Headline, Label, Skeleton } from 'ui/ds';
import { durationWords } from '@/lib/duration';
import { changeOf, changeWords, IDLE_WORDS, permille, RANGE_WORDS, shareWords, type StatsRange, type StatsTabProps } from '@/lib/stats';
import { useIdle } from '@/lib/useStatsView';

/** The figures of a range, as the api answers them. */
type Figures = StatsIdle['total']['range'];

/** Each reason that took any of the idle time, the longest first, as the bar draws it. */
const partsOf = (figures: Figures) =>
  (
    [
      { ...IDLE_WORDS.person, ms: figures.personMs },
      { ...IDLE_WORDS.held, ms: figures.heldMs },
      { ...IDLE_WORDS.outside, ms: figures.outsideMs },
      { ...IDLE_WORDS.empty, ms: figures.emptyMs },
    ] as const
  )
    .filter((reason) => reason.ms > 0)
    .sort((a, b) => b.ms - a.ms)
    .map(({ word, means, ms }) => ({
      name: word,
      value: ms,
      figure: durationWords(ms, 'minute'),
      note: `${word} · ${shareWords(ms / figures.idleMs)}`,
      means,
    }));

/** The idle time measured: how long, its share and its change, and the bar of its reasons. */
function Measured({ figures, before, range }: { figures: Figures; before: Figures | null; range: StatsRange }) {
  const change = changeWords(changeOf(permille(figures.share), permille(before?.share)));
  const parts = partsOf(figures);
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <Headline size="medium" component="p" data-idle-time className="m-0 font-brand">
          {parts.length === 0 ? 'None' : durationWords(figures.idleMs, 'minute')}
        </Headline>
        <Body size="small" className="m-0 text-on-surface-variant">
          {shareWords(figures.share)} of the time{change === null ? '' : ` · ${change} against ${RANGE_WORDS[range].before}`}
        </Body>
      </div>
      {parts.length > 0 && <SplitBar label="Idle time by reason" parts={parts} />}
    </>
  );
}

/**
 * How long a factory sat idle over the range and why, or, with none named, how long no factory was at work: the time, its share of the time
 * measured, its change against the window before, and a bar split by reason. A range nothing was measured in says so, never 0%.
 */
export function IdleBlock({ factory, range: asked, span }: Pick<StatsTabProps, 'range' | 'span'> & { factory?: string }) {
  const read = useIdle(factory, { range: asked, span });
  const { range } = read.held;
  if (read.isError && read.data === undefined) return <ReadTrouble what="the idle time" error={read.error} />;
  if (read.data === undefined)
    return (
      <Reading label="Reading the idle time…">
        <Skeleton className="h-36" />
      </Reading>
    );
  const of = factory === undefined ? read.data.total : read.data.factories[0];
  return (
    <CutFrame size={16}>
      <section data-stats-idle className="flex min-w-0 flex-col gap-3 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <Label
            size="medium"
            component="h2"
            title={factory === undefined ? 'No factory had a session or a check at work.' : 'No session and no check at work.'}
            className="m-0 uppercase"
          >
            Idle
          </Label>
          <Body size="small" className="m-0 text-on-surface-variant">
            {RANGE_WORDS[range].now}
            {factory === undefined ? ', all factories' : ''}
          </Body>
        </div>
        {of === undefined || of.range.measuredMs === 0 ? (
          <Body size="small" className="m-0 text-on-surface-variant">
            Nothing measured yet.
          </Body>
        ) : (
          <Measured figures={of.range} before={of.before} range={range} />
        )}
      </section>
    </CutFrame>
  );
}
