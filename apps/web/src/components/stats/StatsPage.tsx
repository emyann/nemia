import { useNavigate } from '@tanstack/react-router';
import { Tab, TabList, TabPanel, Tabs } from '@/components/ui/ds';
import { STATS_TABS, statsSpanOf, type StatsRange, type StatsTab } from '@/lib/stats';
import { useNow } from '@/lib/useNow';
import { statsSearch, statsTabSearch } from '@/lib/routeLoads';
import { StatsAgents } from './StatsAgents';
import { StatsChecks } from './StatsChecks';
import { StatsOverview } from './StatsOverview';
import { StatsSkills } from './StatsSkills';
import { StatsRangeControl } from './StatsShared';
import { StatsSteps } from './StatsSteps';

/** What a tab is called on its button. */
const TAB_WORDS = { overview: 'Overview', steps: 'Steps', agents: 'Agents', skills: 'Skills', checks: 'Checks' } as const satisfies Record<
  StatsTab,
  string
>;

/** The body each tab draws, by its tab. */
const BODIES = { overview: StatsOverview, steps: StatsSteps, agents: StatsAgents, skills: StatsSkills, checks: StatsChecks } as const;

/**
 * A factory's Stats page: the tab row and the range over the tab's own body. The tab and the range are the address's, so a press
 * navigates: the range keeps the tab and the row, a tab keeps the range and drops the row. Each tab reads only its own view, for the
 * UTC days the range holds, today included.
 */
export function StatsPage({ factory, tab, range, row }: { factory: string; tab: StatsTab; range: StatsRange; row: string | undefined }) {
  const navigate = useNavigate();
  const span = statsSpanOf(useNow(60_000), range);
  return (
    <div data-stats-page className="relative flex flex-col gap-3">
      <StatsRangeControl
        range={range}
        searchOf={statsSearch}
        className="w-auto self-start @2xl/page:absolute @2xl/page:z-10 @2xl/page:top-1 @2xl/page:right-0"
      />
      <Tabs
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
        <TabList aria-label="Stats" isScrollable>
          {STATS_TABS.map((one) => (
            <Tab key={one} id={one}>
              {TAB_WORDS[one]}
            </Tab>
          ))}
        </TabList>
        {STATS_TABS.map((one) => {
          const Body = BODIES[one];
          return (
            <TabPanel key={one} id={one} className="pt-6">
              <Body factory={factory} range={range} span={span} row={row} />
            </TabPanel>
          );
        })}
      </Tabs>
    </div>
  );
}
