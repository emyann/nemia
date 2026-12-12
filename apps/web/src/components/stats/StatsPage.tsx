import { useNavigate } from '@tanstack/react-router';
import { Segment, SegmentedButton, Tab, TabList, TabPanel, Tabs } from '@/components/ui/ds';
import { RANGE_WORDS, STATS_RANGES, STATS_TABS, statsSpanOf, type StatsRange, type StatsTab } from '@/lib/stats';
import { useNow } from '@/lib/useNow';
import { statsSearch, statsTabSearch } from '@/lib/routeLoads';
import { StatsAgents } from './StatsAgents';
import { StatsChecks } from './StatsChecks';
import { StatsOverview } from './StatsOverview';
import { StatsSkills } from './StatsSkills';
import { StatsSteps } from './StatsSteps';

/** What a tab is called on its button. */
const TAB_WORDS = { overview: 'Overview', steps: 'Steps', agents: 'Agents', skills: 'Skills', checks: 'Checks' } as const satisfies Record<
  StatsTab,
  string
>;

/** The body each tab draws, by its tab. */
const BODIES = { overview: StatsOverview, steps: StatsSteps, agents: StatsAgents, skills: StatsSkills, checks: StatsChecks } as const;

/** A range button: its words on one line. */
const SEGMENT = { icon: 'hidden', label: 'flex items-center gap-2 whitespace-nowrap' } as const;

/**
 * A factory's Stats page: the tab row and the range over the tab's own body. The tab and the range are the address's, so a press
 * navigates: the range keeps the tab and the row, a tab keeps the range and drops the row. Each tab reads only its own view, for the
 * UTC days the range holds, today included.
 * @param props The page's props.
 * @param props.factory The factory the numbers are of.
 * @param props.tab The tab the address names.
 * @param props.range The range, in days, the address names.
 * @param props.row The selected row's key, where the address names one.
 */
export function StatsPage({ factory, tab, range, row }: { factory: string; tab: StatsTab; range: StatsRange; row: string | undefined }) {
  const navigate = useNavigate();
  const span = statsSpanOf(useNow(60_000), range);
  return (
    <Tabs
      data-stats-page
      selectedKey={tab}
      keyboardActivation="manual"
      onSelectionChange={(key) =>
        void navigate({
          to: '.',
          search: (search: Record<string, unknown>) => statsTabSearch(search, STATS_TABS.find((one) => one === key) ?? 'overview'),
          resetScroll: false,
        })
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pb-6">
        <TabList aria-label="Stats" isScrollable className="w-auto min-w-0 max-w-full">
          {STATS_TABS.map((one) => (
            <Tab key={one} id={one}>
              {TAB_WORDS[one]}
            </Tab>
          ))}
        </TabList>
        <SegmentedButton
          aria-label="Range"
          className="w-auto shrink-0"
          disallowEmptySelection
          selectedKeys={[String(range)]}
          onSelectionChange={(keys) =>
            void navigate({
              to: '.',
              search: (search: Record<string, unknown>) => statsSearch({ ...search, range: [...keys][0] }),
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
      </div>
      {STATS_TABS.map((one) => {
        const Body = BODIES[one];
        return (
          <TabPanel key={one} id={one}>
            <Body factory={factory} range={range} span={span} row={row} />
          </TabPanel>
        );
      })}
    </Tabs>
  );
}
