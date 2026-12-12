import { useState } from 'react';
import { CircleX, Hourglass, Shield } from 'lucide-react';
import type { StatsInsight } from 'objects';
import { CutTag, TextLink } from '@/components/look';
import { Body, Button, Label, Segment, SegmentedButton } from '@/components/ui/ds';
import { RANGE_WORDS, type StatsRange } from '@/lib/stats';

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

/** What an insight offers to do about it: a link where the page can follow it, a disabled button where the action is not wired yet. */
function Action({ insight, factory, range }: { insight: StatsInsight; factory: string; range: StatsRange }) {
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
  return (
    <Button variant="outlined" size="xsmall" isDisabled>
      {insight.action === 'allow' ? (insight.call === null ? 'Allow' : `Allow ${insight.call}`) : 'Review access'}
    </Button>
  );
}

/**
 * What is worth a look in the range: one row for each finding the api worked out, filtered All, Access, Speed or Quality, each with its
 * kind on a tag and its action. The filter is the page's own state, not the address's.
 * @param props The insights and where they are drawn.
 * @param props.insights The findings the overview read.
 * @param props.factory The factory they are of, which See runs and See checks lead into.
 * @param props.range The range, which names the window the findings are of.
 */
export function StatsInsights({ insights, factory, range }: { insights: readonly StatsInsight[]; factory: string; range: StatsRange }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const shown = insights.filter((insight) => filter === 'all' || insight.kind === filter);
  const unwired = insights.some((insight) => insight.action === 'allow' || insight.action === 'review-access');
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
                <Action insight={insight} factory={factory} range={range} />
              </li>
            );
          })}
        </ul>
      )}
      {unwired && (
        <Body size="small" className="m-0 text-on-surface-variant">
          Review access and Allow come in a later version.
        </Body>
      )}
    </section>
  );
}
