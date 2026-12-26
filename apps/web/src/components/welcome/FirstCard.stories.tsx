import type { Meta, StoryObj } from '@storybook/react-vite';
import { delay, http } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import { filed, firstCardStore, STARTED_RUN } from '../../../.storybook/fixtures/firstCard';
import { FirstCard } from './FirstCard';
import { narrowColumn, readingColumn } from '../../../.storybook/reading';

/**
 * The welcome's first card, "What first?", its reads and writes answered by MSW from typed fixtures (`.storybook/fixtures/firstCard.ts`),
 * each story over a store of its own, one story a state.
 */
const meta: Meta<typeof FirstCard> = {
  tags: ['network'],
  title: 'Pages/Welcome first card',
  decorators: [readingColumn],
  args: {},
  parameters: { msw: firstCardStore() },
  render: () => <FirstCard />,
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The page in `canvas` once its cost line is read, as `kind` where named. */
const loaded = async (canvas: HTMLElement, kind?: string) => {
  await waitFor(
    async () => {
      const line = canvas.querySelector('[data-cost-line]');
      await expect(line).not.toBeNull();
      if (kind !== undefined) await expect(line).toHaveAttribute('data-cost-line', kind);
    },
    { timeout: 10_000 },
  );
  return canvas.querySelector<HTMLElement>('[data-first-card]')!;
};

/**
 * Quick offered, nothing measured yet: the cost line says the estimate. Picking a suggestion fills the card, and Start files it labelled
 * as the first card, in quick, then starts it gated at its last step before the wait, read off its workflow's listing, and opens the run's
 * page.
 */
export const Estimate: Story = {
  parameters: { msw: firstCardStore() },
  play: async ({ canvasElement, userEvent }) => {
    const page = await loaded(canvasElement, 'estimate');
    await expect(page.querySelectorAll('[data-first-suggestion]')).toHaveLength(3);
    const start = within(page).getByRole('button', { name: /^Start/ });
    await expect(start).toBeDisabled();
    await userEvent.click(page.querySelector<HTMLElement>('[data-first-suggestion="Say what the repository is"]')!);
    await expect(within(page).getByRole('textbox', { name: 'Your card' })).toHaveValue(
      'Add a one-line summary atop the README. Change nothing else.',
    );
    await expect(start).toBeEnabled();
    filed.length = 0;
    await userEvent.click(start);
    const ground = canvasElement.querySelector('[data-story-ground]');
    await waitFor(() => expect(ground?.getAttribute('data-at')).toBe(`/runs/${STARTED_RUN}`));
    await expect(filed.map((w) => w.route)).toEqual(['POST cards', 'POST start']);
    await expect(filed[0]?.body).toMatchObject({ workflow: 'quick', label: ['onboarding=first-card'] });
    await expect(filed[1]?.body).toMatchObject({ workflow: 'quick', gates: ['implement'] });
  },
};

/** Quick runs that merged on this store: the cost line says what one took and cost here. */
export const Measured: Story = {
  parameters: { msw: firstCardStore({ mergedRuns: 4 }) },
  play: async ({ canvasElement }) => {
    const page = await loaded(canvasElement, 'measured');
    await expect(page.querySelector('[data-cost-line]')).toHaveTextContent('$3.20');
  },
};

/**
 * A factory whose named first workflow it does not offer: its own workflows are offered to choose from, and Start waits for one. The one
 * picked is started gated at its ending step, read off the factory's listing of it, so its run waits on the person.
 */
export const NotOffered: Story = {
  parameters: { msw: firstCardStore({ workflows: ['build', 'janitor'] }) },
  play: async ({ canvasElement, userEvent }) => {
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-first-workflow]')).toHaveLength(2), { timeout: 5000 });
    await expect(canvasElement.querySelector('[data-cost-line]')).toBeNull();
    await userEvent.click(canvasElement.querySelector<HTMLElement>('[data-first-workflow="build"]')!);
    const page = await loaded(canvasElement, 'estimate');
    await userEvent.click(page.querySelector<HTMLElement>('[data-first-suggestion="Say what the repository is"]')!);
    const start = within(page).getByRole('button', { name: /^Start/ });
    await expect(start).toBeEnabled();
    filed.length = 0;
    await userEvent.click(start);
    await waitFor(() => expect(filed.map((w) => w.route)).toEqual(['POST cards', 'POST start']));
    await expect(filed[1]?.body).toMatchObject({ workflow: 'build', gates: ['implement'] });
  },
};

/** A start the api refuses: its words are said, and the page stays. */
export const Refused: Story = {
  parameters: { msw: firstCardStore({ refuses: 'the factory acme wires quick to no repository: attach it first' }) },
  play: async ({ canvasElement, userEvent }) => {
    const page = await loaded(canvasElement);
    await userEvent.click(page.querySelector<HTMLElement>('[data-first-suggestion="Fix a typo"]')!);
    const start = within(page).getByRole('button', { name: /^Start/ });
    await userEvent.click(start);
    await waitFor(() =>
      expect(page.querySelector('[data-refused="first"] [role="alert"]')).toHaveTextContent('wires quick to no repository'),
    );
  },
};

/** What answers each workflow listing `GatesOut` holds. */
const listings: (() => void)[] = [];

/**
 * Start pressed while its workflow's listing is still out: it waits, and files nothing before the gates are known. Answered, the card is
 * filed and its start asked, which stays out: the story ends with nothing left to ask, since a request made after it is the next story's.
 */
export const GatesOut: Story = {
  parameters: {
    msw: [
      http.get('/api/namespaces/:namespace/workflows', async () => {
        await new Promise<void>((resolve) => listings.push(resolve));
      }),
      http.post('/api/namespaces/:namespace/cards/:name/start', async () => {
        filed.push({ route: 'POST start', body: {} });
        await delay('infinite');
      }),
      ...firstCardStore(),
    ],
  },
  play: async ({ canvasElement, userEvent }) => {
    listings.length = 0;
    const page = await loaded(canvasElement);
    await userEvent.click(page.querySelector<HTMLElement>('[data-first-suggestion="Fix a typo"]')!);
    const start = within(page).getByRole('button', { name: /^Start/ });
    filed.length = 0;
    await userEvent.click(start);
    await expect(start).toHaveAttribute('aria-disabled', 'true');
    await expect(start.querySelector('[data-pending]')).not.toBeNull();
    await waitFor(() => expect(listings).not.toHaveLength(0));
    await expect(filed).toEqual([]);
    for (const answer of listings.splice(0)) answer();
    await waitFor(() => expect(filed.map((w) => w.route)).toEqual(['POST cards', 'POST start']));
    await expect(start.querySelector('[data-pending]')).not.toBeNull();
  },
};

/** The same page at a phone's width: it stacks, nothing clips or scrolls sideways. */
export const Narrow: Story = { ...Estimate, decorators: [narrowColumn] };
