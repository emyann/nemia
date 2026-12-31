import type { Meta, StoryObj } from '@storybook/react-vite';
import { http } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import { unreadRuns, withParts } from '../../../.storybook/fixtures/runsGraph';
import { farthestEnd, framesOf, graphIn, GraphInRoom, resting } from '../../../.storybook/runsGraph';

/** What stands in a place besides a run that was read: the parts a run has still to start, and a run that could not be read. */
const meta: Meta<typeof GraphInRoom> = {
  title: 'Run/RunsGraphPlace',
  component: GraphInRoom,
  tags: ['network'],
  args: { width: 1152, height: 520 },
  parameters: { msw: withParts },
};
export default meta;

type Story = StoryObj<typeof GraphInRoom>;

/** A run with nine parts still to start: one dashed box under it with their number, which a press opens and closes. */
export const WithParts: Story = {
  args: { height: 640 },
  play: async ({ canvasElement, userEvent }) => {
    const graph = await graphIn(canvasElement);
    await expect(within(canvasElement).getByText('To come', { selector: '[data-figure] *' }).closest('li')).toHaveTextContent('9');
    await expect(farthestEnd(graph)).toBeLessThan(1);
    const fold = within(graph).getByRole('button', { name: /9 parts to come of f821 · show/ });
    await userEvent.click(fold);
    await expect(fold).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(fold);
    await expect(fold).toHaveAttribute('aria-expanded', 'false');
    await resting(graph);
  },
};

/** The run by name each read of `Unreadable` asked for, in order: emptied before it is drawn. */
const askedFor: string[] = [];

/** Notes the run a read names and answers nothing, so the handler after it does. */
const noted = http.get('/api/runs/:name', ({ params }) => void askedFor.push(String(params['name'])));

/**
 * A run it needs that cannot be read is a row that says why; one that is gone is not drawn. It ends once the refused read has been sent
 * its four times, so no try of it is left for the story after it.
 */
export const Unreadable: Story = {
  parameters: { msw: [noted, ...unreadRuns] },
  beforeEach: () => {
    askedFor.length = 0;
  },
  play: async ({ canvasElement }) => {
    const graph = await graphIn(canvasElement);
    await expect(within(graph).getByRole('button', { name: /^4ewu: could not be read, / })).toBeInTheDocument();
    await expect(Object.keys(framesOf(graph)).sort()).toEqual(['4ewu', 'csan', 'yobs']);
    const figures = [...canvasElement.querySelectorAll('[data-figure]')].map((one) => [one.getAttribute('data-figure'), one.textContent]);
    await expect(figures, 'it is counted as nothing').toEqual([
      ['yours', expect.stringMatching(/^1/)],
      ['alive', expect.stringMatching(/^0/)],
      ['failure', expect.stringMatching(/^0/)],
      ['waits', expect.stringMatching(/^1/)],
      ['lone', expect.stringMatching(/^0/)],
      ['toCome', expect.stringMatching(/^0/)],
    ]);
    await expect(graph.querySelector('[data-link*="4ewu>"]')).toHaveAttribute('data-says', 'unknown');
    await waitFor(() => expect(askedFor.filter((name) => name.endsWith('-4ewu')).length).toBeGreaterThanOrEqual(4));
  },
};
