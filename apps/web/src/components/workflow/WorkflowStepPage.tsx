import { useEffect, useRef } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { FenceCount } from '@/components/look';
import { Tab, TabList, TabPanel, Tabs } from '@/components/ui/ds';
import { stepQuery, workflowQuery, type PagePlace, type WorkflowListing, type WorkflowStepPage as StepRead } from '@/lib/api/workflows';
import { STEP_TABS, type StepTab } from '@/lib/stepTabs';
import { StepWritten } from '../step/StepParts';
import { StepAgentTab } from '../step/page/StepAgentTab';
import { StepHead } from '../step/page/StepHead';
import { StepOverview } from '../step/page/StepOverview';
import { Count } from '../step/page/Count';
import { StepMcp, StepSkills } from '../step/page/StepOwn';
import { StepTools } from '../step/page/StepTools';
import { WorkflowTrail } from './WorkflowPage';

/** What each tab is called. */
const NAMES = {
  overview: 'Overview',
  agent: 'Agent',
  skills: 'Skills',
  mcp: 'MCP',
  tools: 'Tools',
  file: 'File',
} as const satisfies Record<StepTab, string>;

/**
 * The six panels of the step's tabs; the kit shows the selected one alone.
 * @param props.page The step's page.
 * @param props.written The workflow as written, which the File tab reads the step's keys and output from.
 * @param props.place The factory and repository the page is read in.
 * @param props.open Opens a tab, which the Overview's file press uses for File.
 */
function StepPanels({
  page,
  written,
  place,
  open,
}: {
  page: StepRead;
  written: WorkflowListing;
  place: PagePlace;
  open: (key: StepTab) => void;
}) {
  const own = page.shares.step;
  return (
    <>
      <TabPanel id="overview" className="pt-6">
        <StepOverview page={page} place={place} lines={page.source.split('\n').length - 1} onFile={() => open('file')} />
      </TabPanel>
      <TabPanel id="agent" className="pt-6">
        <StepAgentTab page={page} place={place} />
      </TabPanel>
      <TabPanel id="skills" className="pt-6">
        <StepSkills skills={own.skills} place={place} />
      </TabPanel>
      <TabPanel id="mcp" className="pt-6">
        <StepMcp servers={own.mcp} />
      </TabPanel>
      <TabPanel id="tools" className="pt-6">
        <StepTools rules={own.rules} />
      </TabPanel>
      <TabPanel id="file" className="pt-6">
        <StepWritten
          page={page}
          nodeKeys={written.nodes.find((node) => node.name === page.step)?.keys ?? {}}
          output={written.steps.find((one) => one.name === page.step)?.output ?? null}
          place={place}
        />
      </TabPanel>
    </>
  );
}

/**
 * One step of a workflow, to read, in the factory picked, in tabs kept in the address (`?tab=`): its head (its name, agent, graph and
 * flow), then Overview (what a run is told, its checks and keys), Agent (the agent as hired, with Hire and Fire), the step's own Skills,
 * MCP and Tools, and its File, read-only. It edits and starts nothing: a hire and a fire are the factory's.
 * @param props.from Where the workflow is read from.
 * @param props.workflow The workflow's name.
 * @param props.step The step's name.
 * @param props.place The factory and repository the page is read in.
 * @param props.tab The tab the address names; Overview where none.
 */
export function WorkflowStepPage({
  from,
  workflow,
  step,
  place,
  tab = 'overview',
}: {
  from: string;
  workflow: string;
  step: string;
  place: PagePlace;
  tab?: StepTab;
}) {
  const navigate = useNavigate();
  const row = useRef<HTMLDivElement>(null);
  const { data: page } = useSuspenseQuery(stepQuery(from, workflow, step, place));
  const { data: written } = useSuspenseQuery(workflowQuery(from, workflow, place));
  const own = page.shares.step;
  const allowed = own.rules.filter((rule) => rule.verdict === 'allow').length;
  const open = (key: StepTab) =>
    void navigate({
      to: '.',
      search: (search: Record<string, unknown>) => ({ ...search, tab: key === 'overview' ? undefined : key }),
      resetScroll: false,
    });
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      row.current
        ?.querySelector('[role="tab"][aria-selected="true"]')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [tab]);
  const label = (key: StepTab, count: React.ReactNode) => (
    <>
      {NAMES[key]} {count}
    </>
  );
  return (
    <article className="space-y-6">
      <WorkflowTrail from={from} workflow={workflow} step={step} place={place} />
      <StepHead page={page} workflow={written} place={place} />
      <Tabs selectedKey={tab} onSelectionChange={(key) => open(STEP_TABS.find((one) => one === key) ?? 'overview')}>
        <div ref={row} className="min-w-0">
          <TabList aria-label="Step" isScrollable>
            <Tab id="overview">Overview</Tab>
            <Tab id="agent">Agent</Tab>
            <Tab id="skills">{label('skills', <Count n={own.skills.length} />)}</Tab>
            <Tab id="mcp">{label('mcp', <Count n={own.mcp.length} />)}</Tab>
            <Tab id="tools">
              <span className="inline-flex items-center gap-2">
                {NAMES.tools}
                <FenceCount allowed={allowed} denied={own.rules.length - allowed} />
              </span>
            </Tab>
            <Tab id="file">File</Tab>
          </TabList>
        </div>
        <StepPanels page={page} written={written} place={place} open={open} />
      </Tabs>
    </article>
  );
}
