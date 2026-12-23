import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { delay, http } from 'msw';
import { within } from 'storybook/test';
import { customInstructionsQuery, type CustomInstructions as Words } from '@/lib/api/agents';
import { atRest } from '../../../.storybook/play';
import { onlyWaits } from '../../../.storybook/waits';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { CustomInstructions } from './CustomInstructions';
import { saysReading, Unread } from '../../../.storybook/unread';

/** An agent's custom instructions: here while they are read, the shape of their box and its Save. */
const meta: Meta<typeof CustomInstructions> = {
  title: 'Run/CustomInstructions',
  component: CustomInstructions,
  args: { name: 'writer' },
  render: (args) => (
    <Unread>
      <div style={{ width: 640 }}>
        <CustomInstructions {...args} />
      </div>
    </Unread>
  ),
};
export default meta;

/** The custom instructions still read. */
export const Reading: StoryObj<typeof meta> = {
  play: saysReading('Reading instructions…'),
};

/** A clear still out: its question stays open and Clear alone waits, and Save is off under its own word. */
export const Clearing: StoryObj<typeof meta> = {
  tags: ['network'],
  parameters: { msw: [http.all('/api/*', () => delay('infinite'))] },
  render: (args) => (
    <QueryClientProvider
      client={seeded([
        [
          customInstructionsQuery('writer').queryKey,
          { name: 'writer', file: 'custom/writer.md', words: 'Write short sentences.', error: null } satisfies Words,
        ],
      ])}
    >
      <div style={{ width: 640 }}>
        <CustomInstructions {...args} />
      </div>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement);
    await userEvent.type(page.getByRole('textbox', { name: 'Words' }), ' And plain ones.');
    await userEvent.click(page.getByRole('button', { name: 'Clear…' }));
    await userEvent.click(page.getByRole('button', { name: 'Clear' }));
    await onlyWaits(canvasElement, 'Clearing…', ['Save', 'Keep them']);
    atRest();
  },
};
