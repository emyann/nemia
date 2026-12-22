import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import type { FactoryUpgradePlan, FactoryUpgradeWrite } from 'objects';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { page } from 'vitest/browser';
import { Body } from '@/components/ui/ds';
import { factoryNamesQuery } from '@/lib/api/factories';
import { addPlan, addPlanMissing, addPlanWithStart } from '../../../.storybook/fixtures/catalogs';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { CatalogAddSheet } from './CatalogAddSheet';

/** The asks the dry run was sent, in order, and the body the filing was sent. */
const sent: { asks: FactoryUpgradeWrite[]; filed: FactoryUpgradeWrite | null } = { asks: [], filed: null };

/**
 * The api's upgrade endpoint for a story: the dry run answers `plan` (given the ask), the filing keeps its body.
 * @param plan What the dry run answers, from the ask.
 */
const upgrade = (plan: (ask: FactoryUpgradeWrite) => FactoryUpgradePlan) =>
  http.post('*/api/factories/:name/upgrade', async ({ request }) => {
    const body = (await request.json()) as FactoryUpgradeWrite;
    if (new URL(request.url).searchParams.get('dryRun') === 'All') {
      sent.asks.push(body);
      return HttpResponse.json(plan(body));
    }
    sent.filed = body;
    return HttpResponse.json({ name: 'forge', to: '2.1.0', file: 'factories/forge.yaml', dropped: [], conflicts: 0 });
  });

/** The plan with its start, named by the workflow's name in the ask, accepted where the ask accepts it. */
const withStart = (ask: FactoryUpgradeWrite) => {
  const workflow = ask.renames?.[0]?.name ?? 'writer';
  return addPlanWithStart((ask.accept ?? []).includes(workflow), workflow);
};

/** A phone's window for the story, put back after it: the portaled sheet lays out by the window, not by the page's column. */
const phone = async () => {
  const { innerWidth, innerHeight } = window;
  await page.viewport(360, 800);
  return async () => {
    await page.viewport(innerWidth, innerHeight);
  };
};

/** The sheet of the workflow `writer` of a repository of packages, over the catalog's page; its dry run answered from typed plans. */
const meta: Meta<typeof CatalogAddSheet> = {
  title: 'Pages/CatalogAddSheet',
  tags: ['network', 'overlay'],
  component: CatalogAddSheet,
  parameters: { layout: 'fullscreen', msw: { handlers: [upgrade(() => addPlan())] } },
  args: { shape: 'packages', catalog: 'nemia-packages', item: { kind: 'workflow', name: 'writer' }, onClose: fn() },
  beforeEach: () => {
    sent.asks = [];
    sent.filed = null;
  },
  render: (args) => (
    <div className="min-h-svh p-6">
      <Body size="medium" component="p">
        The catalog's page, behind the sheet.
      </Body>
      <CatalogAddSheet {...args} />
    </div>
  ),
  decorators: [
    (Story) => (
      <QueryClientProvider client={seeded([[factoryNamesQuery.queryKey, ['forge', 'mill']]])}>
        <Story />
      </QueryClientProvider>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The open sheet. */
const sheet = () => within(document.body).findByRole('dialog', { name: 'Add writer' });

/** Picks the factory forge, which the sheet leaves unpicked as it opens. */
const pick = async (open: HTMLElement) => {
  await userEvent.click(within(open).getByRole('button', { name: /Factory/ }));
  await userEvent.click(await within(document.body).findByRole('option', { name: 'forge' }));
};

/** What every plan shows, once forge is picked: the sections it brings and the one that runs code on the machine. */
const shows = async () => {
  const open = await sheet();
  await pick(open);
  await waitFor(() => expect(open.querySelector('[data-add-section="brings"]')).toHaveTextContent('add writer/draft'));
  await expect(open.querySelector('[data-add-section="runs"]')).toHaveTextContent('carried/spell-check.ts');
  return open;
};

/** Everything it relies on is there, and it suggests a start: the start is a checkbox, unticked, and Add is the one filled press. */
export const ReadyWithStart: Story = {
  parameters: { msw: { handlers: [upgrade(withStart)] } },
  play: async () => {
    const open = await shows();
    await expect(open.querySelector('[data-has="missing"]')).toBeNull();
    await expect(open.querySelector('[data-relied="github"]')).toHaveAttribute('data-has', 'ready');
    await expect(open.querySelector('[data-relied="a spelling dictionary"]')).toHaveAttribute('data-has', 'later');
    await expect(within(open).getByRole('checkbox', { name: /writer/ })).not.toBeChecked();
    await expect(open.querySelector('[data-add-section="starts"]')).toHaveTextContent('At 09:00 AM, only on Monday');
    await expect(open.querySelector('[data-add-section="starts"]')).not.toHaveTextContent('0 9 * * 1');
    await expect(open.querySelectorAll('[data-cut-button="press"]')).toHaveLength(1);
  },
};

/** The sheet opens with no factory picked, so it asks no dry run and says no refusal until one is. */
export const NoFactoryYet: Story = {
  play: async () => {
    const open = await sheet();
    await expect(within(open).getByRole('button', { name: /Factory/ })).toHaveTextContent('Choose');
    await expect(open.querySelector('[data-upgrade-plan]')).toBeNull();
    await expect(open.querySelector('[data-refused]')).toBeNull();
    await expect(sent.asks).toEqual([]);
  },
};

/** The same, as a phone's window shows it (board 14). */
export const ReadyWithStartNarrow: Story = {
  ...ReadyWithStart,
  beforeEach: phone,
  play: async (context) => {
    await ReadyWithStart.play?.(context);
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  },
};

/** Everything it relies on is there, and it suggests no start. */
export const ReadyWithoutStart: Story = {
  play: async () => {
    const open = await shows();
    await expect(open.querySelector('[data-add-section="starts"]')).toBeNull();
    await expect(open.querySelector('[data-has="missing"]')).toBeNull();
  },
};

/** The same, as a phone's window shows it. */
export const ReadyWithoutStartNarrow: Story = {
  ...ReadyWithoutStart,
  beforeEach: phone,
  play: async (context) => {
    await ReadyWithoutStart.play?.(context);
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  },
};

/** The factory lacks a server it relies on: Missing, in the failure colour, beside the start. */
export const MissingWithStart: Story = {
  parameters: {
    msw: { handlers: [upgrade((ask) => addPlanMissing({ suggests: withStart(ask).suggests }))] },
  },
  play: async () => {
    const open = await shows();
    const missing = open.querySelector('[data-relied="github"]');
    await expect(missing).toHaveAttribute('data-has', 'missing');
    await expect(missing).toHaveTextContent('Missing');
    await expect(missing?.querySelector('.text-failure')).not.toBeNull();
    await expect(open.querySelector('[data-add-section="starts"]')).not.toBeNull();
  },
};

/** The same, as a phone's window shows it. */
export const MissingWithStartNarrow: Story = {
  ...MissingWithStart,
  beforeEach: phone,
  play: async (context) => {
    await MissingWithStart.play?.(context);
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  },
};

/** The factory lacks a server it relies on and the workflow suggests no start. */
export const MissingWithoutStart: Story = {
  parameters: { msw: { handlers: [upgrade(() => addPlanMissing())] } },
  play: async () => {
    const open = await shows();
    await expect(open.querySelector('[data-relied="github"]')).toHaveAttribute('data-has', 'missing');
    await expect(open.querySelector('[data-add-section="starts"]')).toBeNull();
  },
};

/** The same, as a phone's window shows it. */
export const MissingWithoutStartNarrow: Story = {
  ...MissingWithoutStart,
  beforeEach: phone,
  play: async (context) => {
    await MissingWithoutStart.play?.(context);
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  },
};

/** A plan only a person files: the sheet says so. */
export const PersonOnly: Story = {
  parameters: { msw: { handlers: [upgrade(() => addPlan({ personOnly: true }))] } },
  play: async () => {
    const open = await shows();
    await expect(open.querySelector('[data-person-only]')).toHaveTextContent('A person approves this');
  },
};

/** A plan that would break a workflow: the sheet says it is held and offers no Add. */
export const Held: Story = {
  parameters: { msw: { handlers: [upgrade(() => addPlan({ breaks: ['workflows/writer/WORKFLOW.md: no review step'] }))] } },
  play: async () => {
    const open = await sheet();
    await pick(open);
    await waitFor(() => expect(open.querySelector('[data-add-section="breaks"]')).toHaveTextContent('no review step'));
    await expect(open.querySelector('[data-upgrade-held]')).not.toBeNull();
    await expect(open.querySelector('[data-upgrade-press]')).toBeNull();
  },
};

/** Ticking the start asks a new dry run that accepts it; a renamed workflow asks one that renames it; Add files the plan shown. */
export const TickRenameAdd: Story = {
  parameters: { msw: { handlers: [upgrade(withStart)] } },
  play: async ({ userEvent }) => {
    const open = await shows();
    await expect(sent.asks.at(-1)).toEqual({ addOns: [{ name: 'workflow/writer@nemia-packages' }] });
    const name = within(open).getByRole('textbox', { name: 'Name' });
    await userEvent.clear(name);
    await userEvent.type(name, 'weekly');
    await userEvent.tab();
    await waitFor(() =>
      expect(sent.asks.at(-1)).toEqual({
        addOns: [{ name: 'workflow/writer@nemia-packages' }],
        renames: [{ block: 'workflow/writer@nemia-packages', name: 'weekly' }],
      }),
    );
    await userEvent.click(await within(open).findByRole('checkbox', { name: /weekly/ }));
    await waitFor(() => expect(sent.asks.at(-1)?.accept).toEqual(['weekly']));
    await waitFor(() => expect(open.querySelector('[data-upgrade-press]')).not.toBeNull());
    await userEvent.click(open.querySelector<HTMLElement>('[data-upgrade-press]')!);
    await waitFor(() =>
      expect(sent.filed).toEqual({
        addOns: [{ name: 'workflow/writer@nemia-packages' }],
        renames: [{ block: 'workflow/writer@nemia-packages', name: 'weekly' }],
        accept: ['weekly'],
        plan: 'sha256-fixture',
      }),
    );
  },
};

/**
 * A start ticked stays ticked when the workflow is renamed: its name follows the workflow's, so the dry run of the new name accepts the
 * start under that name, and Add files it.
 */
export const RenameAfterTick: Story = {
  parameters: { msw: { handlers: [upgrade(withStart)] } },
  play: async ({ userEvent }) => {
    const open = await shows();
    await userEvent.click(await within(open).findByRole('checkbox', { name: /writer/ }));
    await waitFor(() => expect(sent.asks.at(-1)?.accept).toEqual(['writer']));
    const name = within(open).getByRole('textbox', { name: 'Name' });
    await userEvent.clear(name);
    await userEvent.type(name, 'weekly');
    await userEvent.tab();
    await waitFor(() =>
      expect(sent.asks.at(-1)).toEqual({
        addOns: [{ name: 'workflow/writer@nemia-packages' }],
        renames: [{ block: 'workflow/writer@nemia-packages', name: 'weekly' }],
        accept: ['weekly'],
      }),
    );
    await expect(await within(open).findByRole('checkbox', { name: /weekly/ })).toBeChecked();
    await waitFor(() => expect(open.querySelector('[data-upgrade-press]')).not.toBeNull());
    await userEvent.click(open.querySelector<HTMLElement>('[data-upgrade-press]')!);
    await waitFor(() => expect(sent.filed?.accept).toEqual(['weekly']));
  },
};

/** Cancel closes the sheet and files nothing. */
export const Cancelled: Story = {
  play: async ({ args, userEvent }) => {
    const open = await shows();
    await userEvent.click(within(open).getByRole('button', { name: 'Cancel' }));
    await expect(args.onClose).toHaveBeenCalled();
    await expect(sent.filed).toBeNull();
  },
};
