import type { ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { CutFrame, Reading, Rereading, TextLink } from '@/components/look';
import { Body, Label, Segment, SegmentedButton, Skeleton } from '@/components/ui/ds';
import { RANGE_WORDS, STATS_RANGES, type StatsRange } from '@/lib/stats';

/** A range button: its words on one line. */
const SEGMENT = { icon: 'hidden', label: 'flex items-center gap-2 whitespace-nowrap' } as const;

/** The range a press chose, or none for a week. */
const pressed = (keys: Iterable<unknown> | 'all') => {
  const days = keys === 'all' ? undefined : STATS_RANGES.find((one) => String(one) === String([...keys][0]));
  return days === 7 ? undefined : days;
};

/**
 * The Week / 2 weeks / Month buttons of every page that shows stats: a factory's Stats page, the Stats page across factories, and an
 * agent's and a skill's page. A press writes `range` in the current address (left out for a week) and
 * keeps every other key of it.
 * @param props.range The range now.
 * @param props.className Where the buttons sit on the page.
 */
export function RangeButtons({ range, className }: { range: StatsRange; className?: string }) {
  const navigate = useNavigate();
  return (
    <SegmentedButton
      aria-label="Range"
      className={className ?? 'w-auto self-start'}
      disallowEmptySelection
      selectedKeys={[String(range)]}
      onSelectionChange={(keys) =>
        void navigate({
          to: '.',
          search: (search: Record<string, unknown>) => ({ ...search, range: pressed(keys) }),
          resetScroll: false,
        })
      }
    >
      {STATS_RANGES.map((days) => (
        <Segment key={days} id={String(days)} classNames={SEGMENT} className="flex-none basis-auto">
          {RANGE_WORDS[days].label}
        </Segment>
      ))}
    </SegmentedButton>
  );
}

/**
 * The frame an agent's page and a skill's page draw their stats in: a Stats heading with the range buttons and a link to the Stats page's
 * tab, then the figures, the words that stand for them while they are read or refused, or `empty` where the view holds no row.
 * @param props.mark The data attribute that names the section, which a test finds it by.
 * @param props.kind The tab the stats are of, which the link leads to.
 * @param props.factory The factory the stats are of.
 * @param props.range The range the address holds.
 * @param props.row The key of the row the link selects, or undefined where the tab has none for it.
 * @param props.read How the read stands: its error, and its data once it came.
 * @param props.read.isError Whether the read failed.
 * @param props.read.error Why it failed.
 * @param props.read.data What it answered, undefined while it is out.
 * @param props.read.rereading Whether what it answered is of the range before, the next one still out.
 * @param props.empty What the section says where the view holds no row.
 * @param props.children The figures, or undefined where the view holds no row.
 */
export function StatsSection({
  mark,
  kind,
  factory,
  range,
  row,
  read,
  empty,
  children,
}: {
  mark: Record<string, string>;
  kind: 'agents' | 'skills';
  factory: string;
  range: StatsRange;
  row: string | undefined;
  read: { isError: boolean; error: unknown; data: unknown; rereading: boolean };
  empty: string;
  children: ReactNode;
}) {
  const one = kind.slice(0, -1);
  return (
    <section aria-label="Stats" {...mark} className="min-w-0">
      <CutFrame size={28}>
        <div className="flex flex-col gap-5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <Label size="medium" component="h2" className="m-0 uppercase">
              Stats
            </Label>
            <RangeButtons range={range} />
            <TextLink
              to="/factories/$factory/stats"
              params={{ factory }}
              search={{ tab: kind, ...(row === undefined ? {} : { row }), ...(range === 7 ? {} : { range }) }}
            >
              <Body size="small" component="span">
                See all {kind}
              </Body>
            </TextLink>
          </div>
          {read.isError ? (
            <ReadTrouble what={`this ${one}'s stats`} error={read.error} size="small" />
          ) : read.data === undefined ? (
            <Reading label="Reading stats…" className="flex flex-col gap-3">
              <Skeleton className="h-16" />
              <Skeleton className="h-32" />
            </Reading>
          ) : (
            <Rereading rereading={read.rereading} label="Reading stats…" className="flex flex-col gap-5">
              {children === undefined ? (
                <Body size="small" className="m-0 text-on-surface-variant">
                  {empty}
                </Body>
              ) : (
                children
              )}
            </Rereading>
          )}
        </div>
      </CutFrame>
    </section>
  );
}
