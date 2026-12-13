import { useNavigate } from '@tanstack/react-router';
import { Segment, SegmentedButton } from '@/components/ui/ds';
import { RANGE_WORDS, STATS_RANGES, type StatsRange } from '@/lib/stats';

/** A range button: its words on one line. */
const SEGMENT = { icon: 'hidden', label: 'flex items-center gap-2 whitespace-nowrap' } as const;

/** The range a press chose, or none for a week. */
const pressed = (keys: Iterable<unknown> | 'all') => {
  const days = keys === 'all' ? undefined : STATS_RANGES.find((one) => String(one) === String([...keys][0]));
  return days === 7 ? undefined : days;
};

/**
 * The Week / 2 weeks / Month buttons of a page that shows stats. A press writes `range` in the current address (left out for a week) and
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
