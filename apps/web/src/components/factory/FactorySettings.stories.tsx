import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { DEFAULT_NAMESPACE } from 'objects';
import type { ReactNode } from 'react';
import type { Trigger } from 'objects';
import { expect, waitFor, within } from 'storybook/test';
import { factoryTriggersQuery } from '@/lib/api/factories';
import { FactorySettings } from './FactorySettings';
import { FACTORY, factoryView } from '../../../.storybook/fixtures/proposals';
import { RULES_WORDS, instructionAnswer, rulesAnswer, settingsFactory, settingsSeeded } from '../../../.storybook/fixtures/settings';

/** The page's column at `width` pixels, as the frame's main is: its parts lay out by the room it has. */
const column = (width: number, children: ReactNode) => (
  <div className="@container/page" style={{ width }}>
    {children}
  </div>
);

/** The page over `seed`, `width` pixels wide, at `search`. */
const shaped = (
  seed: ReturnType<typeof settingsSeeded>,
  width: number,
  search: Parameters<typeof FactorySettings>[0]['search'] = {},
  name = FACTORY,
) => <QueryClientProvider client={seed}>{column(width, <FactorySettings name={name} search={search} />)}</QueryClientProvider>;

/** The sideways scroll of the page is none. */
const noSideways = () => expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth);

/**
 * A factory's settings page, one story a state: a factory made from a template, wide and narrow; one with no template; the default
 * factory; what waits on the person; the Rules tab, read and edited in place; what Nemia reads; and a name no factory has.
 */
const meta: Meta<typeof FactorySettings> = {
  title: 'Pages/Factory settings',
  component: FactorySettings,
  args: { name: FACTORY, search: {} },
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** A templated factory, wide: four tabs, the four cards in two columns, Rules with its count; a press on Rules puts it in the address. */
export const WithTemplate: Story = {
  render: () => shaped(settingsSeeded(settingsFactory()), 1100),
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement);
    await page.findByRole('tablist', { name: 'Settings' });
    await expect(page.getAllByRole('tab').map((tab) => tab.textContent?.replace(/\s+\d+$/, ''))).toEqual([
      'General',
      'Template',
      'Automation',
      'Rules',
    ]);
    for (const card of [
      '[data-factory-volumes]',
      '[data-nemia-factory-binding]',
      '[data-factory-programs]',
      '[data-factory-access-section]',
    ])
      await expect(canvasElement.querySelector(card), card).not.toBeNull();
    await expect(canvasElement.querySelector('[data-settings-waits]'), 'nothing waits').toBeNull();
    await userEvent.click(page.getByRole('tab', { name: /Rules/ }));
    await waitFor(() => expect(canvasElement.querySelector('[data-at]')?.getAttribute('data-at')).toContain('tab=rules'));
    await noSideways();
  },
};

/** The same at 360 pixels: the cards stack, the status line wraps, the tab strip scrolls inside its own box, nothing scrolls sideways. */
export const WithTemplateNarrow: Story = {
  render: () => shaped(settingsSeeded(settingsFactory()), 360),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('tablist', { name: 'Settings' });
    const cards = [...canvasElement.querySelectorAll('[data-settings-cards] > *')].map((card) => card.getBoundingClientRect());
    await expect(new Set(cards.map((box) => Math.round(box.left))).size, 'stacked in one column').toBe(1);
    await noSideways();
  },
};

/** A factory with no template: no Template tab and no Programs card. */
export const WithoutTemplate: Story = {
  render: () => shaped(settingsSeeded(settingsFactory({ template: null }), RULES_WORDS, null, false), 1100),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await page.findByRole('tablist', { name: 'Settings' });
    await expect(page.queryByRole('tab', { name: 'Template' })).toBeNull();
    await expect(canvasElement.querySelector('[data-factory-programs]')).toBeNull();
    await expect(canvasElement.querySelector('[data-glance="programs"]')).toBeNull();
  },
};

/** The default factory: General alone with no strip, Nemia and Access only. */
export const DefaultFactory: Story = {
  render: () => shaped(settingsSeeded({ ...factoryView(DEFAULT_NAMESPACE, true), upgrade: null }), 1100, {}, DEFAULT_NAMESPACE),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('tablist')).toBeNull();
    await expect(canvasElement.querySelector('[data-nemia-factory-binding]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-factory-access-section]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-factory-volumes]')).toBeNull();
  },
};

/** The factory with all five waits. */
const waiting = () =>
  settingsSeeded(
    settingsFactory({
      error: 'factory.yaml line 4: workflows must be a list',
      upgrade: {
        from: '3.10.0',
        to: '3.11.0',
        conflicts: [
          { at: 'templates/flow/WORKFLOW.md', proposal: { name: 'resolve-build', phase: 'Pending' } },
          { at: 'agents/implementer.md', proposal: null },
        ],
      },
      untrusted: [{ place: '/work/nemia', harness: 'sandbox', withheld: 'its hooks and MCP servers', never: null }],
    }),
    RULES_WORDS,
    'RULES.md opens with a frontmatter block.',
  );

/** Everything waiting, in the order of what it stops: the file, the rules, the upgrade, a program Down, a place not trusted. */
export const Waiting: Story = {
  render: () => shaped(waiting(), 1100),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('region', { name: 'Waits on you' });
    await expect([...canvasElement.querySelectorAll('[data-wait]')].map((row) => row.getAttribute('data-wait'))).toEqual([
      'error',
      'rules',
      'conflicts',
      'down',
      'untrusted',
    ]);
    await expect(within(canvasElement.querySelector<HTMLElement>('[data-wait="down"]')!).getByText('Down')).toBeVisible();
    await expect(within(canvasElement).getByRole('button', { name: 'Trust' })).toBeEnabled();
  },
};

/** The same waits at 360 pixels: the rows wrap, nothing scrolls sideways. */
export const WaitingNarrow: Story = {
  render: () => shaped(waiting(), 360),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('region', { name: 'Waits on you' });
    await noSideways();
  },
};

/** The triggers the Automation tab's stories read: one card trigger and one schedule. */
const AUTOMATION = [
  {
    apiVersion: 'nemia/v1',
    kind: 'Trigger',
    metadata: { name: 'bugs-cards', namespace: FACTORY, creationTimestamp: '2026-11-19T00:00:00.000Z', resourceVersion: 'v1' },
    spec: { when: { kind: 'cards', labelSelector: 'area=cli,work=fix' }, target: { kind: 'Workflow', name: 'quick' } },
    status: { since: '2026-11-19T00:00:00.000Z', from: 'factory', quota: 'spends', quotaBy: 'quick', queued: ['fix-login'] },
  },
  {
    apiVersion: 'nemia/v1',
    kind: 'Trigger',
    metadata: { name: 'janitor', namespace: FACTORY, creationTimestamp: '2026-11-19T00:00:00.000Z', resourceVersion: 'v1' },
    spec: { when: { kind: 'time', cron: '0 3 * * *', brief: 'Sweep the stats' }, target: { kind: 'Workflow', name: 'janitor' } },
    status: { since: '2026-11-19T00:00:00.000Z', from: 'factory', quota: 'spends', quotaBy: 'janitor', next: '2026-12-14T03:00:00.000Z' },
  },
] satisfies Trigger[];

/** The page seeded with `AUTOMATION` as the factory's triggers, at `width` pixels, on its Automation tab. */
const automation = (width: number) => {
  const seed = settingsSeeded(settingsFactory());
  seed.setQueryData(factoryTriggersQuery(FACTORY).queryKey, AUTOMATION);
  return shaped(seed, width, { tab: 'automation' });
};

/** The Automation tab, wide: the Triggers and Schedules cards, and the tab's count of both. */
export const Automation: Story = {
  render: () => automation(1100),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-automation="triggers"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-automation="schedules"]')).not.toBeNull();
    await expect(within(canvasElement).getByRole('tab', { name: 'Automation 2' })).toBeVisible();
  },
};

/** The Automation tab at 360 pixels: the cards stack, each row's cells under their labels. */
export const AutomationNarrow: Story = {
  render: () => automation(360),
  play: async () => {
    await noSideways();
  },
};

/** The Rules tab, wide: the outline of the file's headings and leads beside the reader of the first rule. */
export const Rules: Story = {
  render: () => shaped(settingsSeeded(settingsFactory()), 1100, { tab: 'rules' }),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await page.findByRole('navigation', { name: 'Rules' });
    await expect(canvasElement.querySelectorAll('[data-outline-item]').length).toBe(5);
    await expect(canvasElement.querySelector('[data-reader-place]')?.textContent).toBe('1 of 5');
  },
};

/** The Rules tab at 360 pixels: the outline above the reader. */
export const RulesNarrow: Story = {
  render: () => shaped(settingsSeeded(settingsFactory()), 360, { tab: 'rules' }),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('navigation', { name: 'Rules' });
    const outline = canvasElement.querySelector('[data-outline]')!.getBoundingClientRect();
    const reader = canvasElement.querySelector('[data-reader]')!.getBoundingClientRect();
    await expect(outline.bottom, 'the outline above the reader').toBeLessThanOrEqual(reader.top + 1);
    await noSideways();
  },
};

/** The body each edit of the rules sent. */
const sent: unknown[] = [];

/** A rule edited in place: Edit, a new word, Save sends the whole file with only that rule changed. */
export const RuleEditing: Story = {
  tags: ['network'],
  parameters: {
    msw: {
      handlers: [
        http.get('*/api/factories/:name/words', () =>
          HttpResponse.json({
            name: FACTORY,
            rules: rulesAnswer((sent.at(-1) as { rules: string } | undefined)?.rules ?? RULES_WORDS),
            instruction: instructionAnswer(null),
          }),
        ),
        http.put('*/api/factories/:name/words', async ({ request }) => {
          const body = (await request.json()) as { rules: string };
          sent.push(body);
          return HttpResponse.json({ name: FACTORY, rules: rulesAnswer(body.rules), instruction: instructionAnswer(null) });
        }),
      ],
    },
  },
  render: () => shaped(settingsSeeded(settingsFactory()), 1100, { tab: 'rules' }),
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement);
    const next = await page.findByRole('button', { name: 'Next' });
    for (let n = 0; n < 3; n++) await userEvent.click(next);
    await userEvent.click(await page.findByRole('button', { name: 'Edit' }));
    const box = await page.findByRole('textbox', { name: 'Words' });
    await userEvent.clear(box);
    await userEvent.type(box, '- **intake**: an idea, said plainly.');
    await userEvent.click(page.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sent.length).toBe(1));
    await expect(sent[0]).toEqual({
      rules: RULES_WORDS.replace('- **intake**: an idea still loose.', '- **intake**: an idea, said plainly.'),
    });
    await waitFor(() => expect(canvasElement.querySelector('[data-reader-text]')?.textContent).toContain('said plainly'));
    await expect(canvasElement.querySelector('[data-reader-place]')?.textContent).toBe('4 of 5');
  },
};

/** What Nemia reads here, read in place of the cards, with its back link. */
export const NemiaReads: Story = {
  render: () => shaped(settingsSeeded(settingsFactory()), 1100, { open: 'instruction' }),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await page.findByRole('heading', { name: 'What Nemia reads here' });
    await expect(page.getByRole('link', { name: 'Factory' })).toBeVisible();
    await expect(canvasElement.querySelector('[data-reader-text]')?.textContent ?? '').toContain('Ask before a change');
  },
};

/** A name no factory has: said as it always was. */
export const Unknown: Story = {
  render: () => shaped(settingsSeeded(settingsFactory()), 1100, {}, 'nowhere'),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-no-factory="nowhere"]')).not.toBeNull();
  },
};
