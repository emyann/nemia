import type { StatsOverview as OverviewRead } from 'objects';
import { BreakdownButton, CutFrame, RuleBar, Sparkline } from '@/components/look';
import { Body, Headline, Label } from 'ui/ds';
import { clockBreakdown, type Breakdown } from '@/lib/breakdown';
import { durationWords } from '@/lib/duration';
import { dollars } from '@/lib/money';
import { changeOf, changeWords, RANGE_WORDS, type StatsRange } from '@/lib/stats';

/** What a number card reads of an answer: the range's headline, the window before's and a headline for each day. */
type CardsRead = Pick<OverviewRead, 'range' | 'previous' | 'days'>;

/** What the two windows of a card's sparkline are cut from: a day's figure, in whole units, or null for a day that counted none. */
type Figure = (day: CardsRead['days'][number]) => number | null;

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

/**
 * The four cards a page of stats opens with: each one's figure, its line and its sparkline's day figure, and what the figure breaks down
 * into, null for one that opens nothing.
 * @param data The range's headline, the window before's and the days.
 * @param range The range, which names the window before.
 */
export function cardsOf(data: CardsRead, range: StatsRange) {
  const { range: now, previous } = data;
  const before = RANGE_WORDS[range].before;
  const costBefore = previous?.costPerRun ?? null;
  const timeBefore = previous?.timePerRun ?? null;
  const waitBefore = previous?.gateWaitMs ?? null;
  const wait =
    now.gateWaitMs !== null && waitBefore !== null
      ? `${now.gateWaitMs === waitBefore ? 'no change' : `${now.gateWaitMs > waitBefore ? '+' : '-'}${durationWords(Math.abs(now.gateWaitMs - waitBefore), 'minute')}`} · ${durationWords(waitBefore, 'minute')} ${before}`
      : `nothing counted ${before}`;
  const time = now.timePerRun === null ? '—' : durationWords(now.timePerRun, 'minute');
  return [
    {
      id: 'runs',
      label: 'Runs',
      figure: String(now.runs),
      line: changeLine(now.runs, previous?.runs ?? null, range, now.merged === null ? undefined : `${now.merged} merged`),
      day: ((day) => day.runs) satisfies Figure,
      breakdown: null,
    },
    {
      id: 'cost',
      label: 'Cost per run',
      figure: dollars(now.costPerRun),
      line: changeLine(cents(now.costPerRun), cents(costBefore), range) + (costBefore === null ? '' : ` (${dollars(costBefore)})`),
      day: ((day) => cents(day.costPerRun)) satisfies Figure,
      breakdown: null,
    },
    {
      id: 'time',
      label: 'Time per run',
      figure: time,
      line: changeLine(now.timePerRun, timeBefore, range) + (timeBefore === null ? '' : ` (${durationWords(timeBefore, 'minute')})`),
      day: ((day) => day.timePerRun) satisfies Figure,
      breakdown: now.clock && clockBreakdown(now.clock, time, `a mean over ${now.runs} ${now.runs === 1 ? 'run' : 'runs'}`),
    },
    {
      id: 'waiting',
      label: 'Waiting on you',
      figure: now.gateWaitMs === null ? '—' : durationWords(now.gateWaitMs, 'minute'),
      line: wait,
      day: ((day) => day.gateWaitMs) satisfies Figure,
      breakdown: null,
    },
  ];
}

/**
 * A number card: its label, its figure beside its two windows as a line, and its change in text. A figure with a `breakdown` is a button
 * a resting pointer or the keyboard opens it over, as a runs table's Time cell is.
 */
export function NumberCard({
  label,
  figure,
  line,
  before,
  now,
  breakdown,
}: {
  label: string;
  figure: string;
  line: string;
  before: (number | null)[];
  now: (number | null)[];
  breakdown: Breakdown | null;
}) {
  return (
    <CutFrame size={16}>
      <div className="flex min-w-0 flex-col gap-2 p-4">
        <Label size="small" component="span" className="uppercase text-on-surface-variant">
          {label}
        </Label>
        <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
          <Headline size="medium" component="p" data-card-figure className="m-0 font-brand">
            {breakdown ? (
              <BreakdownButton breakdown={breakdown} aria-label={`${label} ${figure}`}>
                {figure}
              </BreakdownButton>
            ) : (
              figure
            )}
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

/**
 * One quota window the system reported: its latest use against its axis, with its peak reached on.
 * It takes the window's `row` (use, latest and peak) and the `label` the window is called.
 */
export function QuotaMeter({ row, label }: { row: OverviewRead['quota'][number]; label: string }) {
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
      <Body size="small" className="m-0 text-on-surface-variant" title="Past the limit, runs wait for a slot.">
        Peak {row.peak}%
      </Body>
    </div>
  );
}
