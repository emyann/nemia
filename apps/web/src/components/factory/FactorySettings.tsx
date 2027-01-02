/**
 * A factory's settings, the body of /factories/$factory/settings: its head (where it is, its name, a ⋯ with its session command, and a
 * status line of Template, Programs, Nemia and Access, and the disk, whose days are set there), a banner of what waits on the person
 * (`SettingsWaits`), then its tabs (`settingsTabs`): General (Folders, Nemia, Programs, Access, Secrets, Delete), Template, Automation
 * (its Triggers and Schedules) and Rules, the open one kept in the address as `?tab=`; the Template tab is a tree of what the template
 * brings beside an inspector of the node picked (`?node=`). The default factory shows General alone, with Nemia, Access and Secrets; a
 * factory with no template has no Template tab and no Programs card; a name no factory has says so, or what its delete left where the
 * board saw it. Narrow, the cards stack and the tab strip scrolls inside its own box.
 */
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Ellipsis } from 'lucide-react';
import { ScanLines, FrameGrid, StripTabList } from '@/components/look';
import { factoryLevel, Trail } from '@/components/nav/Trail';
import { Body, IconButton, Menu, Tab, TabPanel, Tabs, Title } from 'ui/ds';
import { factoriesQuery, factoryRulesQuery, factoryStorageQuery, factoryTriggersQuery } from '@/lib/api/factories';
import { factoryProgramsQuery } from '@/lib/api/programs';
import { nemiaQuery } from '@/lib/api/nemia';
import { settingsTabs, type SettingsTab } from '@/lib/factorySettings';
import { itemsOf, outlineOf } from '@/lib/outline';
import { copyAndTell } from '@/lib/written';
import { AccessCard } from './AccessCard';
import { AutomationTab } from './AutomationTab';
import { DeleteFactory, GoneFactory } from './DeleteFactory';
import { FoldersCard } from './FoldersCard';
import { InstructionReader } from './InstructionReader';
import { NemiaCard } from './NemiaCard';
import { ProgramsCard } from './ProgramsCard';
import { SecretsCard } from './SecretsCard';
import { RulesTab } from './RulesTab';
import { SettingsGlance } from './SettingsGlance';
import { SettingsWaits } from './SettingsWaits';
import { TemplateTab } from './template/TemplateTab';

/** The ⋯ beside the name: the session command, copied. The menu closes as it copies, so the snackbar says what came of it. */
function HeadMenu({ line }: { line: string }) {
  return (
    <Menu
      placement="bottom end"
      triggerButton={<IconButton variant="standard" size="small" icon={Ellipsis} aria-label="More about this factory" data-settings-menu />}
      items={[{ id: 'session', label: 'Copy session command', onAction: () => copyAndTell(line) }]}
    />
  );
}

/** The page's frame: the scan lines, the wide grid and the article marked with the factory's name. */
function Page({ name, gap, children }: { name: string; gap: string; children: React.ReactNode }) {
  return (
    <ScanLines className="min-h-full">
      <FrameGrid span="wide">
        <article data-factory-settings={name} className={`flex flex-col ${gap}`}>
          {children}
        </article>
      </FrameGrid>
    </ScanLines>
  );
}

type Tabbed = Record<SettingsTab, React.ReactNode>;

/** The tabs offered, the open one kept in the address: a press goes to its `?tab=`, General to none. */
function TabStrip({
  name,
  shown,
  label,
  content,
}: {
  name: string;
  shown: ReturnType<typeof settingsTabs>;
  label: Tabbed;
  content: Tabbed;
}) {
  const navigate = useNavigate();
  return (
    <Tabs
      selectedKey={shown.open}
      onSelectionChange={(key) => {
        const tab = shown.offered.find((each) => each === key);
        void navigate({
          to: '/factories/$factory/settings',
          params: { factory: name },
          search: tab === undefined || tab === 'general' ? {} : { tab },
          resetScroll: false,
        });
      }}
    >
      <StripTabList label="Settings">
        {shown.offered.map((tab) => (
          <Tab key={tab} id={tab}>
            {label[tab]}
          </Tab>
        ))}
      </StripTabList>
      {shown.offered.map((tab) => (
        <TabPanel key={tab} id={tab} className="pt-4">
          {content[tab]}
        </TabPanel>
      ))}
    </Tabs>
  );
}

/** A tab's name, with its count in muted ink once the count is read. */
function Counted({ label, count }: { label: string; count: number | undefined }) {
  return count === undefined ? (
    label
  ) : (
    <>
      {label} <span className="text-on-surface-variant">{count}</span>
    </>
  );
}

/** The settings of the factory `name`, its tab and reader as the address keeps them in `search`. */
export function FactorySettings({
  name,
  search,
}: {
  name: string;
  search: { tab?: Exclude<SettingsTab, 'general'>; open?: 'instruction'; node?: string };
}) {
  const { data: factories } = useSuspenseQuery(factoriesQuery);
  const factory = factories.find((f) => f.name === name);
  const templated = factory?.template != null;
  const { data: programs } = useQuery({ ...factoryProgramsQuery(name), enabled: templated });
  const { data: rules } = useQuery({ ...factoryRulesQuery(name), enabled: factory !== undefined && !factory.default });
  const { data: triggers } = useQuery({ ...factoryTriggersQuery(name), enabled: factory !== undefined && !factory.default });
  const { data: nemia } = useQuery(nemiaQuery);
  const { data: storage } = useQuery({ ...factoryStorageQuery(name), enabled: factory !== undefined });
  const head = (
    <header className="flex flex-col gap-3">
      <Trail levels={[...factoryLevel(name), { name: 'Settings' }]} />
      <div className="flex items-center gap-2">
        <Title component="h1" size="large">
          {name}
        </Title>
        {factory?.commands.home != null && <HeadMenu line={factory.commands.home} />}
      </div>
    </header>
  );
  if (factory === undefined)
    return (
      <Page name={name} gap="gap-8">
        {head}
        <GoneFactory name={name} />
      </Page>
    );
  const shown = settingsTabs({ isDefault: factory.default, templated, asked: search.tab });
  const nemiaOn = nemia?.bindings.some((b) => b.factory === null || b.factory === name) ?? false;
  const ruleCount = rules?.words == null ? undefined : itemsOf(outlineOf(rules.words)).length;
  const general =
    search.open === 'instruction' && !factory.default ? (
      <InstructionReader name={name} />
    ) : (
      <div data-settings-cards className="grid grid-cols-1 items-start gap-4 @3xl/page:grid-cols-2">
        {!factory.default && <FoldersCard factory={factory} />}
        <NemiaCard name={name} reads={!factory.default} />
        {templated && <ProgramsCard name={name} />}
        <AccessCard factory={factory} />
        <SecretsCard factory={name} />
        <DeleteFactory factory={factory} />
      </div>
    );
  const content: Record<SettingsTab, React.ReactNode> = {
    general,
    template: factory.template !== null ? <TemplateTab factory={factory} node={search.node} /> : null,
    automation: <AutomationTab factory={factory} />,
    rules: <RulesTab name={name} />,
  };
  const label: Record<SettingsTab, React.ReactNode> = {
    general: 'General',
    template: 'Template',
    automation: <Counted label="Automation" count={triggers?.length} />,
    rules: <Counted label="Rules" count={ruleCount} />,
  };
  return (
    <Page name={name} gap="gap-6">
      {head}
      <Body component="p" size="medium" className="text-on-surface-variant">
        Where your workflows run, with the agents it hires.
      </Body>
      <SettingsGlance factory={factory} programs={programs} nemiaOn={nemiaOn} storage={storage}>
        <SettingsWaits factory={factory} programs={programs} rulesError={rules?.error ?? null} />
      </SettingsGlance>
      {shown.offered.length === 1 ? content.general : <TabStrip name={name} shown={shown} label={label} content={content} />}
    </Page>
  );
}
