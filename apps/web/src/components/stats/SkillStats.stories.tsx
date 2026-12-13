import { useRouterState } from '@tanstack/react-router';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { AsksHer } from '../../../.storybook/asksHer';
import { statsSkillsHandlers, statsSkillsWeek } from '../../../.storybook/fixtures/stats-skills';
import { definitionStatsSearch } from '@/lib/routeLoads';
import { SkillStatsSection } from './SkillStats';

/** The section in a column `width` wide, its range read from the address the story's router stands on. */
function Routed({ skill, width }: { skill: string; width: number }) {
  const { range } = definitionStatsSearch(useRouterState({ select: (state) => state.location.search }));
  return (
    <div className="@container/page" style={{ width }}>
      <SkillStatsSection skill={skill} factory="nemia" range={range ?? 7} />
    </div>
  );
}

/**
 * A skill's stats on its own page: the Stats heading with the range buttons and a link to the Stats page, then the figures the Skills
 * tab's panel draws, picked from the factory's skills view. A week wide and narrow, a skill the view does not hold, and one never loaded.
 */
const meta: Meta<typeof Routed> = {
  title: 'Pages/SkillStats',
  component: Routed,
  tags: ['network'],
  args: { skill: 'implement-a-change', width: 1136 },
  decorators: [
    (Story) => (
      <AsksHer>
        <Story />
      </AsksHer>
    ),
  ],
  parameters: { at: '/factories/nemia/skills/implement-a-change', msw: { handlers: statsSkillsHandlers(statsSkillsWeek) } },
};
export default meta;

type Story = StoryObj<typeof Routed>;

/** Waits for the figures or the line that stands for them. */
const loaded = (canvas: HTMLElement) =>
  waitFor(() => expect(canvas.querySelector('[data-skill-stats]')?.textContent).not.toContain('Reading'), { timeout: 5000 });

/** Nothing of the section scrolls sideways. */
const fits = async (canvas: HTMLElement) => {
  const section = canvas.querySelector('[data-skill-stats]') as HTMLElement;
  await expect(section.scrollWidth).toBeLessThanOrEqual(section.clientWidth);
};

/** At 1136 pixels: the Loaded and Load rate stickers, the sentence, the numbers, and Ask Nemia. */
export const Wide: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getByRole('button', { name: 'Ask Nemia' })).toBeEnabled(), { timeout: 5000 });
    await expect(canvas.getByRole('heading', { name: 'Stats' })).toBeVisible();
    await expect(canvas.getByText('Load rate')).toBeVisible();
    await expect(canvas.getByText('In numbers')).toBeVisible();
    await expect(canvas.getByRole('link', { name: 'See all skills' })).toHaveAttribute(
      'href',
      '/factories/nemia/stats?tab=skills&row=implement-a-change',
    );
    await fits(canvasElement);
  },
};

/** At 360 pixels nothing scrolls sideways. */
export const Narrow: Story = {
  args: { width: 360 },
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('button', { name: 'Ask Nemia' }, { timeout: 5000 });
    await fits(canvasElement);
  },
};

/** A skill the view does not hold says it was not offered, and the range buttons stay. */
export const NotOffered: Story = {
  args: { skill: 'no-such-skill' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getByText("Not offered to this factory's steps this week.")).toBeVisible(), { timeout: 5000 });
    await expect(canvas.getByRole('radiogroup', { name: 'Range' })).toBeVisible();
  },
};

/** A skill offered and never loaded: Loaded 0, and the link to the Stats page names no row, which the Skills tab has none for. */
export const NeverLoaded: Story = {
  args: { skill: 'code-review' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole('button', { name: 'Ask Nemia' }, { timeout: 5000 });
    await expect(canvasElement.querySelector('[data-skill-stats]')).toHaveTextContent(/Loaded\s*0/);
    await expect(canvas.getByRole('link', { name: 'See all skills' }).getAttribute('href')).not.toContain('row=');
  },
};

/** Pressing Month writes `range=30` in the address. */
export const MonthPressed: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await loaded(canvasElement);
    await userEvent.click(canvas.getByRole('radio', { name: 'Month' }));
    await waitFor(() =>
      expect(canvasElement.ownerDocument.querySelector('[data-story-ground]')?.getAttribute('data-at') ?? '').toContain('range=30'),
    );
  },
};
