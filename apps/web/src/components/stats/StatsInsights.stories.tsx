import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { AsksHer } from '../../../.storybook/asksHer';
import { statsOverviewWeek } from '../../../.storybook/fixtures/stats';
import { StatsInsights } from './StatsInsights';

/**
 * What is worth a look, with its filter: each finding with its kind on a tag and its action, See runs and See checks links and the two
 * about access ask Nemia.
 */
const meta: Meta<typeof StatsInsights> = {
  title: 'Pages/StatsInsights',
  component: StatsInsights,
  args: { insights: statsOverviewWeek.insights, factory: 'acme', range: 7, span: { from: '2026-12-05', to: '2026-12-11' } },
  decorators: [
    (Story) => (
      <AsksHer>
        <Story />
      </AsksHer>
    ),
    (Story) => (
      <div className="@container/page" style={{ width: 760 }}>
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof StatsInsights>;

/** Every insight, and Access keeps the two of that kind. */
export const All: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-stats-insight]')).toHaveLength(4);
    await userEvent.click(within(within(canvasElement).getByLabelText('Insights')).getByText('Access'));
    await expect(canvasElement.querySelectorAll('[data-stats-insight="access"]')).toHaveLength(2);
    await expect(canvasElement.querySelectorAll('[data-stats-insight]')).toHaveLength(2);
  },
};

/** Nothing stands out. */
export const None: Story = { args: { insights: [] } };

/** Review access asks her which of the agent's blocked actions to allow, and sends nothing. */
export const ReviewAccess: Story = {
  args: { insights: [{ ...statsOverviewWeek.insights[0], agent: 'implementer' }] },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Review access' }));
    await expect(canvasElement.querySelector('[data-asked]')?.textContent).toBe(
      "In the factory acme, from 2026-12-05 to 2026-12-11: Which of implementer's blocked actions should it be allowed? Propose the narrowest permission for each, for me to accept or refuse.",
    );
  },
};

/** Allow cd asks her whether the agent should be allowed that call in its step. */
export const AllowCd: Story = {
  args: { insights: [{ ...statsOverviewWeek.insights[3], agent: 'implementer', step: 'build' }] },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Allow cd' }));
    await expect(canvasElement.querySelector('[data-asked]')?.textContent).toBe(
      'In the factory acme, from 2026-12-05 to 2026-12-11: Should implementer be allowed cd in build? Propose the narrowest permission, or say why the block should stay.',
    );
  },
};

/** At 360 px a 60-character call is cut with an ellipsis in the button, and the row does not scroll sideways. */
export const Narrow: Story = {
  args: {
    insights: [{ ...statsOverviewWeek.insights[3], call: 'Bash(cd /srv/some/very/long/path/to/a/workspace/folder/here)' }],
  },
  decorators: [
    (Story) => (
      <div className="@container/page" style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector('[data-stats-insights]') as HTMLElement;
    await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
  },
};

/** A Review access on an insight that names a bare call asks about that call, not about all the agent's blocked actions. */
export const ReviewAccessBareCall: Story = {
  args: { insights: [{ ...statsOverviewWeek.insights[0], agent: 'implementer', step: 'build', call: 'Bash' }] },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Review access' }));
    await expect(canvasElement.querySelector('[data-asked]')?.textContent).toBe(
      'In the factory acme, from 2026-12-05 to 2026-12-11: implementer was blocked from Bash in build again and again. Propose the narrowest permission for it, or say why the block should stay.',
    );
  },
};
