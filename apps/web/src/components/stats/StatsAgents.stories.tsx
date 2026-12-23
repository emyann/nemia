import { useRouterState } from '@tanstack/react-router';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { AsksHer } from '../../../.storybook/asksHer';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { statsAgentsEmpty, statsAgentsHandlers, statsAgentsWeek } from '../../../.storybook/fixtures/statsAgents';
import { statsSearch } from '@/lib/routeLoads';
import { statsSpanOf } from '@/lib/stats';
import { StatsAgents } from './StatsAgents';

/** The last day of the week the fixture holds. */
const TODAY = Date.parse('2026-12-11');

/** The tab as the page draws it: the row read from the address the story's router stands on, in a column of `width` pixels. */
function Routed({ width }: { width: number }) {
  const search = statsSearch(useRouterState({ select: (state) => state.location.search }));
  const range = search.range ?? 7;
  return (
    <div className="@container/page" style={{ width }}>
      <StatsAgents factory="acme" range={range} span={statsSpanOf(TODAY, range)} row={search.row} />
    </div>
  );
}

/**
 * The Agents tab on its own over a week of a factory: a card for each agent that ran, most spend first, and the selected agent's panel,
 * wide, in a middle column and in a narrow one. The selected agent is the address's `row`.
 */
const meta: Meta<typeof StatsAgents> = {
  title: 'Pages/StatsAgents',
  component: StatsAgents,
  tags: ['network'],
  args: { factory: 'acme', range: 7, span: statsSpanOf(TODAY, 7), row: undefined },
  decorators: [
    (Story) => (
      <AsksHer>
        <Story />
      </AsksHer>
    ),
  ],
  parameters: { at: '/factories/acme/stats?tab=agents&row=interviewer', msw: { handlers: statsAgentsHandlers(statsAgentsWeek) } },
};
export default meta;

type Story = StoryObj<typeof StatsAgents>;

/** The names on the cards, in the order they are drawn. */
const namesOf = (canvas: HTMLElement) =>
  [...canvas.querySelectorAll('[data-stats-agent]')].map((card) => card.getAttribute('data-stats-agent'));

/** Waits for the loaded tab. */
const loaded = (canvas: HTMLElement) =>
  waitFor(() => expect(canvas.querySelector('[data-stats-agents]:not([data-stats-agents="reading"])')).not.toBeNull(), { timeout: 5000 });

/** The address the story's router stands on. */
const at = (canvas: HTMLElement) => canvas.ownerDocument.querySelector('[data-story-ground]')?.getAttribute('data-at') ?? '';

/** Nothing of the page scrolls sideways. */
const fits = async (canvas: HTMLElement) => {
  const page = canvas.querySelector('.\\@container\\/page');
  await expect(page === null || page.scrollWidth <= page.clientWidth).toBe(true);
};

/**
 * At 1440 pixels: three cards to a row and the panel beside them, on interviewer, which the address names. Its play checks the order of the
 * cards, the name's link, Review access asking her, a refused command, and a press on another card moving the address and the panel.
 */
export const Wide: Story = {
  render: () => <Routed width={1136} />,
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    await loaded(canvasElement);
    await step('the cards follow the spend, and the address picks interviewer', async () => {
      await expect(namesOf(canvasElement)).toEqual(['implementer', 'designer', 'reviewer', 'interviewer', 'shipper', 'greeter']);
      await expect(canvasElement.querySelector('[data-stats-agent="interviewer"]')).toHaveAttribute('aria-selected', 'true');
      await expect(canvasElement.querySelector('[data-stats-agent-panel]')).toHaveAttribute('data-stats-agent-panel', 'interviewer');
      await expect(canvas.getByRole('link', { name: 'interviewer' })).toHaveAttribute('href', '/factories/acme/agents/interviewer');
    });
    await step('Review access asks Nemia for the narrowest permission', async () => {
      await userEvent.click(canvas.getByRole('button', { name: 'Review access' }));
      await expect(canvasElement.querySelector('[data-asked]')?.textContent).toBe(
        "In the factory acme, from 2026-12-05 to 2026-12-11: Propose the narrowest permissions for interviewer's blocked actions.",
      );
      await expect(canvasElement.querySelector('[data-stats-agent-panel]')).toHaveTextContent('cd apps/web');
    });
    await step('the steps that name no agent are counted in a line, not drawn', async () => {
      await expect(canvas.getByText('5 tries with no agent not shown.')).toBeInTheDocument();
    });
  },
};

/** At a month the card's link to the agent's page carries the range, so its page opens on the same days. */
export const LinkKeepsRange: Story = {
  render: () => <Routed width={1136} />,
  parameters: { at: '/factories/acme/stats?tab=agents&range=30' },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    await expect(within(canvasElement).getByRole('link', { name: 'implementer' })).toHaveAttribute(
      'href',
      expect.stringContaining('range=30'),
    );
  },
};

/** A press on a card, away from its name, moves the address's row and the panel to that agent. */
export const PressACard: Story = {
  render: () => <Routed width={1136} />,
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    await userEvent.click(canvasElement.querySelector('[data-stats-agent="implementer"]') as HTMLElement);
    await waitFor(() => expect(at(canvasElement)).toContain('row=implementer'));
    await expect(canvasElement.querySelector('[data-stats-agent-panel]')).toHaveAttribute('data-stats-agent-panel', 'implementer');
  },
};

/** With no `row`, the panel shows the first card by spend, and the address gains none until a press. */
export const FirstByDefault: Story = {
  render: () => <Routed width={1136} />,
  parameters: { at: '/factories/acme/stats?tab=agents' },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    await expect(canvasElement.querySelector('[data-stats-agent-panel]')).toHaveAttribute('data-stats-agent-panel', 'implementer');
    await expect(at(canvasElement)).not.toContain('row=');
  },
};

/** A `row` the view does not hold (a stale link) shows the first card. */
export const StaleRow: Story = {
  render: () => <Routed width={1136} />,
  parameters: { at: '/factories/acme/stats?tab=agents&row=auditor' },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    await expect(canvasElement.querySelector('[data-stats-agent-panel]')).toHaveAttribute('data-stats-agent-panel', 'implementer');
  },
};

/** The arrow keys move between cards, Space selects, and Escape keeps the choice. */
export const Keyboard: Story = {
  render: () => <Routed width={1136} />,
  parameters: { at: '/factories/acme/stats?tab=agents' },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    (canvasElement.querySelector('[data-stats-agent="implementer"]') as HTMLElement).focus();
    await userEvent.keyboard('{ArrowRight} ');
    await waitFor(() => expect(at(canvasElement)).toContain('row=designer'));
    await userEvent.keyboard('{Escape}');
    await expect(at(canvasElement)).toContain('row=designer');
  },
};

/** In a 720 px column the cards go two to a row and the panel stands under them. */
export const Middle: Story = {
  render: () => <Routed width={720} />,
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    const panel = canvasElement.querySelector('[data-stats-panel]') as HTMLElement;
    const last = [...canvasElement.querySelectorAll('[data-stats-agent]')].at(-1)?.getBoundingClientRect();
    await expect(panel.getBoundingClientRect().top).toBeGreaterThanOrEqual(last?.bottom ?? 0);
    await fits(canvasElement);
  },
};

/** In a 360 px column the cards stack one to a row, the panel stands under them, and a 300-character command breaks inside its line. */
export const Narrow: Story = {
  render: () => <Routed width={360} />,
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    const cards = [...canvasElement.querySelectorAll('[data-stats-agent]')];
    await expect(new Set(cards.map((card) => card.getBoundingClientRect().left)).size).toBe(1);
    const last = cards.at(-1)?.getBoundingClientRect();
    await expect(canvasElement.querySelector('[data-stats-panel]')?.getBoundingClientRect().top ?? 0).toBeGreaterThanOrEqual(
      last?.bottom ?? 0,
    );
    await fits(canvasElement);
  },
};

/** While the read is out, skeletons stand in the shape of the cards and the panel. */
export const Reading: Story = {
  render: () => <Routed width={1136} />,
  parameters: { msw: { handlers: statsAgentsHandlers('out') } },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-stats-agents="reading"]')).not.toBeNull());
  },
};

/** A read the api refused says so, in its words. */
export const ReadFailed: Story = {
  render: () => <Routed width={1136} />,
  parameters: { msw: { handlers: statsAgentsHandlers('refused') } },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-read-trouble]')).not.toBeNull(), { timeout: 5000 });
  },
};

/** A range in which no agent ran: a line says so, with no cards and no panel. */
export const NothingRan: Story = {
  render: () => <Routed width={1136} />,
  parameters: { msw: { handlers: statsAgentsHandlers(statsAgentsEmpty) } },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    await expect(within(canvasElement).getByText('No agent ran this week.')).toBeInTheDocument();
    await expect(canvasElement.querySelector('[data-stats-agent]')).toBeNull();
    await expect(canvasElement.querySelector('[data-stats-panel]')).toBeNull();
  },
};
