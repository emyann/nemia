import { type QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import type { Program, ProgramList } from 'objects';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { factoryProgramsQuery } from '@/lib/api/programs';
import { ProgramsCard } from './ProgramsCard';
import { saysReading, Unread } from '../../../.storybook/unread';
import { FACTORY, seeded } from '../../../.storybook/fixtures/proposals';
import { given, listening, mayRestart, programs } from '../../../.storybook/fixtures/settings';

/** The cache over `list`, each of which the person may restart but those `no` names. */
const held = (list: readonly Program[], no: readonly string[] = []) =>
  seeded([[factoryProgramsQuery(FACTORY).queryKey, list], mayRestart(list, no)]);

/** A factory's programs, a card of its settings: one line each, its state in one word. */
const meta: Meta<typeof ProgramsCard> = {
  title: 'Factory/ProgramsCard',
  component: ProgramsCard,
  args: { name: FACTORY },
  render: (args) => (
    <QueryClientProvider client={held(programs(true))}>
      <div style={{ width: 480 }}>
        <ProgramsCard {...args} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The first program as it reads while the process before it ends. */
const ending = {
  ...given[2],
  metadata: { ...given[2].metadata, name: 'github' },
  spec: { run: 'node $WF_CARRIED_FILES/writer.ts', writes: ['ci'], duties: [] },
  status: { phase: 'Waiting', restarts: 0, message: 'it starts again once its last process has ended' },
} satisfies Program;

/** Running, Waiting and Down: each a word and nothing else. */
export const States: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(canvasElement.querySelectorAll('[data-program-phase]').length).toBe(3);
    for (const word of ['Running', 'Waiting', 'Down']) await expect(page.getByText(word)).toBeVisible();
  },
};

/** The card over programs that listen, in a column of `width` px. */
const heardAt = (width: number) =>
  ({
    render: (args) => (
      <QueryClientProvider client={held(listening)}>
        <div style={{ width }}>
          <ProgramsCard {...args} />
        </div>
      </QueryClientProvider>
    ),
    play: async ({ canvasElement }) => {
      const lines = [...canvasElement.querySelectorAll('[data-program-listens]')];
      await expect(lines.length).toBe(2);
      for (const line of lines) await expect(line.scrollWidth).toBeLessThanOrEqual(line.clientWidth);
      await expect(within(canvasElement).queryByText(/no condition/)).toBeNull();
    },
  }) satisfies Story;

/** One that writes and listens, and one that only listens, in a narrow column (360 px): what each listens to wraps. Nothing moves. */
export const ListensNarrow: Story = heardAt(360);

/** The same two in a wide column. */
export const ListensWide: Story = heardAt(960);

/** One that waits for a Secret's value, one down, and a shared one the person may not restart, in a column of `width` px. */
const givenAt = (width: number) =>
  ({
    render: (args) => (
      <QueryClientProvider client={held(given, ['lander'])}>
        <div style={{ width }}>
          <ProgramsCard {...args} />
        </div>
      </QueryClientProvider>
    ),
    play: async ({ canvasElement }) => {
      for (const line of canvasElement.querySelectorAll('[data-program-message], [data-program-secrets]'))
        await expect(line.scrollWidth).toBeLessThanOrEqual(line.clientWidth);
      const presses = within(canvasElement).getAllByRole('button');
      await expect(presses.map((press) => press.getAttribute('aria-label'))).toEqual(['Restart vault-copy']);
    },
  }) satisfies Story;

/** Narrow (360 px): a line stacks, its message and its Secrets wrap, and Restart stands under them. */
export const SecretsNarrow: Story = givenAt(360);

/** Wide: the state and Restart stand at the right. */
export const SecretsWide: Story = givenAt(960);

/** `client` with its queries asked of the network again once they are invalidated. */
const asking = (client: QueryClient) => {
  client.setDefaultOptions({ queries: { enabled: true, retry: false, staleTime: Infinity } });
  return client;
};

/**
 * Restart pressed: the press dips and waits, and the state changes in place to Waiting while the one before ends. Nothing else moves, and
 * under reduced motion, as the stories run, the wait stands still.
 */
export const Restarting: Story = {
  tags: ['network'],
  render: (args) => (
    <QueryClientProvider client={asking(held(programs(false).slice(0, 1)))}>
      <div style={{ width: 480 }}>
        <ProgramsCard {...args} />
      </div>
    </QueryClientProvider>
  ),
  parameters: {
    msw: {
      handlers: [
        http.post(`/api/namespaces/${FACTORY}/programs/github/restart`, () => HttpResponse.json(ending)),
        http.get(`/api/namespaces/${FACTORY}/programs`, () =>
          HttpResponse.json({
            apiVersion: 'nemia/v1',
            kind: 'ProgramList',
            metadata: { remainingItemCount: 0 },
            items: [ending],
          } satisfies ProgramList),
        ),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    const press = within(canvasElement).getByRole('button', { name: 'Restart github' });
    await userEvent.click(press);
    await waitFor(() => expect(canvasElement.querySelector('[data-program-phase="Waiting"]')).not.toBeNull());
    await expect(press).toHaveAttribute('aria-disabled', 'true');
  },
};

/** A template that declares none. */
export const None: Story = {
  render: (args) => (
    <QueryClientProvider client={seeded([[factoryProgramsQuery(FACTORY).queryKey, []]])}>
      <div style={{ width: 480 }}>
        <ProgramsCard {...args} />
      </div>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('No programs')).toBeVisible();
  },
};

/** Its programs still read. */
export const Reading: Story = {
  render: (args) => (
    <Unread>
      <div style={{ width: 480 }}>
        <ProgramsCard {...args} />
      </div>
    </Unread>
  ),
  play: saysReading('Reading programs…'),
};
