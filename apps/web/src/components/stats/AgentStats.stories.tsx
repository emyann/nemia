import { useRouterState } from '@tanstack/react-router';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { AsksHer } from '../../../.storybook/asksHer';
import { statsAgentsHandlers, statsAgentsWeek } from '../../../.storybook/fixtures/statsAgents';
import { definitionStatsSearch } from '@/lib/routeLoads';
import { AgentStatsSection } from './AgentStats';

/** The section in a column `width` wide, its range read from the address the story's router stands on. */
function Routed({ agent, width }: { agent: string; width: number }) {
  const { range } = definitionStatsSearch(useRouterState({ select: (state) => state.location.search }));
  return (
    <div className="@container/page" style={{ width }}>
      <AgentStatsSection agent={agent} factory="acme" range={range ?? 7} />
    </div>
  );
}

/**
 * An agent's stats on its own page: the Stats heading with the range buttons and a link to the Stats page, then the figures the
 * Agents tab's panel draws, read from the agents view kept to this agent. Interviewer's week, wide and narrow, with no row, refused,
 * and a press on Month.
 */
const meta: Meta<typeof Routed> = {
  title: 'Pages/AgentStats',
  component: Routed,
  tags: ['network'],
  args: { agent: 'interviewer', width: 1136 },
  decorators: [
    (Story) => (
      <AsksHer>
        <Story />
      </AsksHer>
    ),
  ],
  parameters: { at: '/factories/acme/agents/interviewer', msw: { handlers: statsAgentsHandlers(statsAgentsWeek) } },
};
export default meta;

type Story = StoryObj<typeof Routed>;

/** Waits for the figures. */
const loaded = (canvas: HTMLElement) =>
  waitFor(() => expect(canvas.querySelector('[data-agent-stats]')?.textContent).toContain('Review access'), { timeout: 5000 });

/** The address the story's router stands on. */
const at = (canvas: HTMLElement) => canvas.ownerDocument.querySelector('[data-story-ground]')?.getAttribute('data-at') ?? '';

/** Nothing of the section scrolls sideways. */
const fits = async (canvas: HTMLElement) => {
  const section = canvas.querySelector('[data-agent-stats]') as HTMLElement;
  await expect(section.scrollWidth).toBeLessThanOrEqual(section.clientWidth);
};

/** At 1136 pixels: the range buttons sit on the Stats line, and the figures follow it. */
export const Wide: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await loaded(canvasElement);
    await expect(canvas.getByRole('heading', { name: 'Stats' })).toBeVisible();
    await expect(canvas.getByText('Tries')).toBeVisible();
    await expect(canvas.getByText('Most blocked')).toBeVisible();
    await expect(canvas.getByText('Skills loaded')).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'Review access' })).toBeEnabled();
    await expect(canvas.getByRole('link', { name: 'See all agents' })).toHaveAttribute(
      'href',
      '/factories/acme/stats?tab=agents&row=interviewer',
    );
    const head = canvas.getByRole('heading', { name: 'Stats' }).getBoundingClientRect();
    const range = canvas.getByRole('radiogroup', { name: 'Range' }).getBoundingClientRect();
    await expect(Math.abs(head.top - range.top)).toBeLessThan(40);
    await fits(canvasElement);
  },
};

/** At 360 pixels: the heading row wraps and nothing scrolls sideways. */
export const Narrow: Story = {
  args: { width: 360 },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    await fits(canvasElement);
  },
};

/** An agent no try ran: a line says so, and the range buttons stay. */
export const NoRow: Story = {
  args: { agent: 'ghost' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getByText('No try ran this week.')).toBeVisible(), { timeout: 5000 });
    await expect(canvas.getByRole('radiogroup', { name: 'Range' })).toBeVisible();
  },
};

/** A read the api refused says so, in its words. */
export const ReadFailed: Story = {
  parameters: { msw: { handlers: statsAgentsHandlers('refused') } },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-read-trouble]')).not.toBeNull(), { timeout: 5000 });
  },
};

/** The asks the range story's handler saw. */
const asked: URLSearchParams[] = [];

/** Pressing Month writes `range=30` in the address and asks the agents view for this agent over 30 days. */
export const MonthPressed: Story = {
  parameters: {
    msw: {
      handlers: [
        http.get('/api/stats', ({ request }) => {
          const one = new URL(request.url).searchParams;
          asked.push(one);
          return HttpResponse.json({ ...statsAgentsWeek, from: one.get('from'), to: one.get('to') });
        }),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await loaded(canvasElement);
    await userEvent.click(canvas.getByRole('radio', { name: 'Month' }));
    await waitFor(() => expect(at(canvasElement)).toContain('range=30'));
    const days = (one: URLSearchParams) =>
      Math.round((Date.parse(one.get('to') ?? '') - Date.parse(one.get('from') ?? '')) / 86_400_000) + 1;
    await waitFor(() =>
      expect(asked.some((one) => one.get('agent') === 'interviewer' && one.get('view') === 'agents' && days(one) === 30)).toBe(true),
    );
  },
};
