import { DEFAULT_NAMESPACE } from 'objects';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { activityHandlers } from '../../../.storybook/fixtures/idle';
import { FactoryActivityLine } from './FactoryActivityLine';

/**
 * Whether a factory is at work now, or idle, for how long and why: one line over its runs. Nothing moves: the state changes by itself,
 * never from a press.
 */
const meta: Meta<typeof FactoryActivityLine> = {
  title: 'Factory/ActivityLine',
  component: FactoryActivityLine,
  tags: ['network'],
  args: { factory: 'nemia' },
};
export default meta;

type Story = StoryObj<typeof FactoryActivityLine>;

/** A story of a factory in `state`, whose line says `words`. */
const saying = (state: Parameters<typeof activityHandlers>[0], words: string, minutes?: number) =>
  ({
    parameters: { msw: { handlers: activityHandlers(state, minutes) } },
    play: async ({ canvasElement }) => {
      await waitFor(() => expect(canvasElement.querySelector('[data-factory-activity]')).toHaveTextContent(words), { timeout: 5000 });
    },
  }) satisfies Story;

export const AtWork: Story = saying('busy', 'At work');
export const WaitingOnYou: Story = saying('person', 'Idle 42m · Waiting on you');
export const WaitingOutside: Story = saying('outside', 'Idle 1h 05m · Waiting outside', 65);
export const Held: Story = saying('held', 'Idle 42m · Held');
export const NothingQueued: Story = saying('empty', 'Idle 1d 2h · Nothing queued', 26 * 60);
export const NotSeen: Story = saying(null, 'Not seen lately');

/** The default factory with no run and no card, which is not measured then: the line says nothing. */
export const DefaultFactory: Story = {
  ...saying(null, ''),
  args: { factory: DEFAULT_NAMESPACE },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-factory-activity="unseen"]')).toBeEmptyDOMElement(), { timeout: 5000 });
  },
};

/** In a column too narrow for it, the line wraps and nothing is cut. */
export const Narrow: Story = {
  ...WaitingOutside,
  decorators: [
    (Story) => (
      <div style={{ width: 120 }}>
        <Story />
      </div>
    ),
  ],
};
