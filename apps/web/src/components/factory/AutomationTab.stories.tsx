import { useState, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { http, HttpResponse } from 'msw';
import type { Trigger } from 'objects';
import { factoryTriggersQuery } from '@/lib/api/factories';
import { AutomationTab } from './AutomationTab';
import { FACTORY, seeded } from '../../../.storybook/fixtures/proposals';
import { saysReading, Unread } from '../../../.storybook/unread';
import { refusal } from '../../../.storybook/fixtures/refusal';

const TRIGGER = '/api/namespaces/:namespace/triggers/:name';
const SCHEDULE = '/api/namespaces/:namespace/schedules/:name';
const SINCE = '2026-11-19T00:00:00.000Z';
const WORKFLOWS = ['build', 'quick', 'janitor', 'report'];

/** A trigger of the factory named `name`, its spec and status as given. */
const trigger = (name: string, spec: Trigger['spec'], status: Trigger['status']) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Trigger',
    metadata: { name, namespace: FACTORY, creationTimestamp: SINCE, resourceVersion: 'v1' },
    spec,
    status,
  }) satisfies Trigger;

/** A card trigger `name` selecting `labelSelector` and sending to `to`, kept by `from`. */
const onCards = (name: string, labelSelector: string, to: string, from: 'factory' | 'template', status: Partial<Trigger['status']> = {}) =>
  trigger(
    name,
    { when: { kind: 'cards', labelSelector }, target: { kind: 'Workflow', name: to } },
    { since: SINCE, from, quota: 'spends', quotaBy: to, ...status },
  );

/** A schedule of `workflow`, a trigger of the time kind named by it. */
const scheduled = (workflow: string, cron: string, status: Partial<Trigger['status']> = {}) =>
  trigger(
    workflow,
    { when: { kind: 'time', cron, brief: 'Sweep the stats and file what is stale' }, target: { kind: 'Workflow', name: workflow } },
    { since: SINCE, from: 'factory', quota: 'spends', quotaBy: workflow, next: '2026-12-14T08:00:00.000Z', ...status },
  );

/** What a filled tab reads: a template trigger, a factory's own with queued cards, a clash, a schedule that ran and one refused. */
const FILLED = [
  onCards('intake', 'kind=idea,state=new', 'build', 'template'),
  onCards('bugs', 'area in (cli,api),work=fix', 'quick', 'factory', { queued: ['fix-login', 'fix-pager'] }),
  onCards('ready', 'ready=yes', 'build', 'factory', { clashes: [{ card: 'both', with: ['ready', 'urgent'] }] }),
  scheduled('janitor', '0 3 * * *', { last: { run: 'sweep-the-stats-k2v9', at: '2026-12-11T03:00:02.000Z' } }),
  scheduled('report', '0 9 * * 1', {
    refused: 'report: the factory does not offer this workflow. Attach it to the factory first.',
  }),
];

/** `children` over a query client that holds `items` as the factory's triggers, asking the network nothing, in a page column of `width`. */
function Served({ items, width, children }: { items: readonly Trigger[]; width: number; children: ReactNode }) {
  const [client] = useState(() => seeded([[factoryTriggersQuery(FACTORY).queryKey, items]]));
  return (
    <QueryClientProvider client={client}>
      <div className="@container/page" style={{ width }}>
        {children}
      </div>
    </QueryClientProvider>
  );
}

/**
 * A factory's Automation tab, a story a state: while it is read; with nothing; filled, at 360 px, at a page's width and at 1440 px
 * (wide, a row is columns; narrow, its cells stack); a Remove of each kind; and a Remove the api refused.
 */
const meta: Meta<typeof AutomationTab> = {
  title: 'Factory/AutomationTab',
  component: AutomationTab,
  args: { factory: { name: FACTORY, workflows: WORKFLOWS } },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** `items` served as the factory's triggers, in a column of `width`. */
const served = (items: readonly Trigger[], width = 960) =>
  function ServedTab(args: Parameters<typeof AutomationTab>[0]) {
    return (
      <Served items={items} width={width}>
        <AutomationTab {...args} />
      </Served>
    );
  } satisfies Story['render'];

/** The triggers still read: each Add waits, since a form that does not know the triggers could replace one. */
export const Reading: Story = {
  render: (args) => (
    <Unread>
      <div className="@container/page" style={{ width: 960 }}>
        <AutomationTab {...args} />
      </div>
    </Unread>
  ),
  play: async (context) => {
    await saysReading('Reading the triggers…')(context);
    await expect(within(context.canvasElement).getByRole('button', { name: 'Add a trigger' })).toBeDisabled();
    await expect(within(context.canvasElement).getByRole('button', { name: 'Add a schedule' })).toBeDisabled();
  },
};

/** Nothing set: each card says so, with its own Add. */
export const Empty: Story = {
  render: served([]),
  play: async ({ canvasElement }) => {
    const triggers = canvasElement.querySelector('[data-automation="triggers"]');
    const schedules = canvasElement.querySelector('[data-automation="schedules"]');
    await expect(triggers?.querySelector('[data-no-triggers]')).not.toBeNull();
    await expect(schedules?.querySelector('[data-no-schedules]')).not.toBeNull();
    await expect(triggers?.querySelector('[data-glyph="trigger"]')).not.toBeNull();
    await expect(schedules?.querySelector('[data-glyph="schedule"]')).not.toBeNull();
    await expect(within(triggers as HTMLElement).getByRole('button', { name: 'Add a trigger' })).toBeVisible();
    await expect(within(schedules as HTMLElement).getByRole('button', { name: 'Add a schedule' })).toBeVisible();
    await expect(within(triggers as HTMLElement).getByText('None')).toBeVisible();
  },
};

/** Nothing set, in a column of 360 px: the head wraps its Add under its line. */
export const EmptyNarrow: Story = { render: served([], 360) };

/** Everything set: a template's trigger with no menu, queued cards, a clash, a schedule that ran and a refused one. */
export const Filled: Story = {
  render: served(FILLED),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    const intake = canvasElement.querySelector('[data-factory-trigger="intake"]') as HTMLElement;
    await expect(intake.querySelector('[data-trigger-now]')).toHaveTextContent('Idle');
    await expect(intake).toHaveTextContent('Template');
    await expect(within(intake).queryByRole('button', { name: /Actions on/ })).toBeNull();
    const bugs = canvasElement.querySelector('[data-factory-trigger="bugs"]') as HTMLElement;
    await expect(bugs.querySelectorAll('[data-trigger-label]')).toHaveLength(2);
    await expect(bugs.querySelector('[data-trigger-now]')).toHaveTextContent('2 queued');
    await expect(bugs).toHaveTextContent('This factory');
    await expect(within(bugs).getByRole('button', { name: 'Actions on bugs' })).toBeVisible();
    const clash = canvasElement.querySelector('[data-factory-trigger="ready"] [data-trigger-now]');
    await expect(clash).toHaveTextContent('1 clash');
    await expect(clash).toHaveClass('text-yours');
    const janitor = canvasElement.querySelector('[data-factory-schedule="janitor"]') as HTMLElement;
    await expect(janitor.querySelector('[data-schedule-next]')).toHaveAttribute('title', '2026-12-14T08:00:00.000Z');
    await expect(janitor.querySelector('[data-schedule-last] a')).toHaveAttribute('href', '/runs/sweep-the-stats-k2v9');
    await expect(janitor.querySelector('[data-schedule-refused]')).toBeNull();
    const refused = canvasElement.querySelector('[data-factory-schedule="report"] [data-schedule-refused]');
    await expect(refused).toHaveTextContent('Its latest start was refused: report: the factory does not offer this workflow.');
    await expect(page.getByRole('heading', { name: /Triggers/ })).toBeVisible();
  },
};

/** Everything set, in a column of 360 px: each row stacks its cells under their own labels, and nothing scrolls sideways. */
export const FilledNarrow: Story = {
  render: served(FILLED, 360),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** Everything set, in a wide page column (1180 px, the most a picture holds): rows are columns under a head row. */
export const FilledWide: Story = { render: served(FILLED, 1180) };

const deleted: string[] = [];

/** Remove on a trigger of the factory's own and on a schedule sends the api each delete, by the trigger's name and the workflow's. */
export const Removes: Story = {
  tags: ['network'],
  render: served(FILLED),
  parameters: {
    msw: [
      http.delete(TRIGGER, ({ params }) => {
        deleted.push(`trigger ${String(params.name)}`);
        return HttpResponse.json(FILLED[1]);
      }),
      http.delete(SCHEDULE, ({ params }) => {
        deleted.push(`schedule ${String(params.name)}`);
        return HttpResponse.json(FILLED[3]);
      }),
    ],
  },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Actions on bugs' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Remove' }));
    await waitFor(() => expect(deleted).toContain('trigger bugs'));
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Actions on janitor' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Remove' }));
    await waitFor(() => expect(deleted).toContain('schedule janitor'));
  },
};

/** A Remove the api refuses: its words under the card, not removed. */
export const RemoveRefused: Story = {
  tags: ['network'],
  render: served(FILLED),
  parameters: {
    msw: [http.delete(TRIGGER, () => HttpResponse.json(refusal(409, 'bugs is held by a run'), { status: 409 }))],
  },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Actions on bugs' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Remove' }));
    await waitFor(() => expect(within(canvasElement).getByText(/Not removed/)).toBeVisible());
  },
};
