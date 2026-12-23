import { useState } from 'react';
import { CircleX, Hourglass, Shield } from 'lucide-react';
import type { StatsInsight } from 'objects';
import { useAskNemia } from '@/components/frame/HerSheet';
import { CutTag, TextLink } from '@/components/look';
import { Body, Button, Label, Segment, SegmentedButton } from '@/components/ui/ds';
import { accessQuestionOf, RANGE_WORDS, type StatsRange, type StatsTabProps } from '@/lib/stats';

/** The kinds the filter offers: all of them, then each kind of insight. */
const FILTERS = ['all', 'access', 'speed', 'quality'] as const;

/** What a filter is called on its button. */
const FILTER_WORDS = { all: 'All', access: 'Access', speed: 'Speed', quality: 'Quality' } as const satisfies Record<
  (typeof FILTERS)[number],
  string
>;

/** The icon of each kind of insight. */
const ICONS = { access: Shield, speed: Hourglass, quality: CircleX } as const satisfies Record<StatsInsight['kind'], unknown>;

/** The word of each kind, on its tag. */
const KIND_WORDS = { access: 'Access', speed: 'Speed', quality: 'Quality' } as const satisfies Record<StatsInsight['kind'], string>;

/** A filter button: its word on one line. */
const SEGMENT = { icon: 'hidden', label: 'flex items-center gap-2 whitespace-nowrap' } as const;

/**
 * What an insight offers to do about it: a link where the page can follow it, and where it is about access a button that asks Nemia
 * for the narrowest permission.
 */
function Action({
  insight,
  factory,
  range,
  span,
}: {
  insight: StatsInsight;
  factory: string;
  range: StatsRange;
  span: StatsTabProps['span'];
}) {
  const ask = useAskNemia();
  if (insight.action === 'see-runs')
    return (
      <TextLink to="/factories/$factory/runs" params={{ factory }}>
        See runs
      </TextLink>
    );
  if (insight.action === 'see-checks')
    return (
      <TextLink to="/factories/$factory/stats" params={{ factory }} search={range === 7 ? { tab: 'checks' } : { tab: 'checks', range }}>
        See checks
      </TextLink>
    );
  const label = insight.action === 'allow' ? (insight.call === null ? 'Allow' : `Allow ${insight.call}`) : 'Review access';
  return (
    <Button
      variant="outlined"
      size="xsmall"
      className="min-w-0 max-w-full"
      onPress={() => ask({ factory, from: span.from, to: span.to, question: accessQuestionOf(insight) })}
    >
      <span title={label} className="block max-w-56 truncate">
        {label}
      </span>
    </Button>
  );
}

/**
 * What is worth a look in the range: one row for each finding the api worked out, filtered All, Access, Speed or Quality, each with its
 * kind on a tag and its action; Review access and Allow ask Nemia. Its words are of `range`, whose figures these are, and its links keep
 * the range `asked`. The filter is the page's own state, not the address's.
 */
export function StatsInsights({
  insights,
  factory,
  range,
  asked,
  span,
}: {
  insights: readonly StatsInsight[];
  factory: string;
  range: StatsRange;
  asked: StatsRange;
  span: StatsTabProps['span'];
}) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const shown = insights.filter((insight) => filter === 'all' || insight.kind === filter);
  return (
    <section data-stats-insights className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Label size="medium" component="h2" className="m-0 uppercase">
          Insights
        </Label>
        <SegmentedButton
          aria-label="Insights"
          className="w-auto shrink-0"
          disallowEmptySelection
          selectedKeys={[filter]}
          onSelectionChange={(keys) => setFilter(FILTERS.find((one) => keys.has(one)) ?? 'all')}
        >
          {FILTERS.map((one) => (
            <Segment key={one} id={one} classNames={SEGMENT} className="flex-none basis-auto">
              {FILTER_WORDS[one]}
            </Segment>
          ))}
        </SegmentedButton>
      </div>
      {shown.length === 0 ? (
        <Body size="medium" className="m-0 text-on-surface-variant">
          Nothing stands out {RANGE_WORDS[range].now}.
        </Body>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {shown.map((insight) => {
            const Icon = ICONS[insight.kind];
            return (
              <li
                key={`${insight.rule}/${insight.agent}/${insight.step}/${insight.call}`}
                data-stats-insight={insight.kind}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-outline-variant py-3"
              >
                <Icon aria-hidden="true" size={18} className="shrink-0 text-on-surface-variant" />
                <div className="min-w-48 flex-1">
                  <Body size="medium" className="m-0">
                    {insight.finding}
                  </Body>
                  <Body size="small" className="m-0 text-on-surface-variant">
                    {insight.detail}
                  </Body>
                </div>
                <CutTag edge>
                  <Label size="small" component="span" className="px-2 py-1 uppercase">
                    {KIND_WORDS[insight.kind]}
                  </Label>
                </CutTag>
                <Action insight={insight} factory={factory} range={asked} span={span} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
