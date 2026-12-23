import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { librarySkillQuery, type LibrarySkill } from '@/lib/api/skills';
import { LibraryUse } from './LibraryUse';
import { saysReading, Unread } from '../../../.storybook/unread';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { refusal } from '../../../.storybook/fixtures/refusal';

/** Who uses a skill of the library, and its Remove: here one no factory uses. */
const meta: Meta<typeof LibraryUse> = {
  title: 'Store/LibraryUse',
  component: LibraryUse,
  args: { origin: 'user', name: 'write-a-note', givers: [], onRemoved: fn() },
  render: (args) => (
    <QueryClientProvider
      client={seeded([
        [
          librarySkillQuery(args.origin, args.name).queryKey,
          { origin: args.origin, dir: `/store/skills/${args.name}`, version: '7', factories: [] } satisfies LibrarySkill,
        ],
      ])}
    >
      <LibraryUse {...args} />
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<typeof LibraryUse>;

/** Used by no factory: Remove… asks first, and Keep it takes the question back. */
export const Unused: Story = {
  play: async ({ canvasElement }) => {
    const part = within(canvasElement);
    await userEvent.click(await part.findByRole('button', { name: 'Remove…' }));
    await userEvent.click(part.getByRole('button', { name: 'Keep it' }));
    await expect(part.getByRole('button', { name: 'Remove…' })).toBeVisible();
    await expect(canvasElement.querySelector('[data-library-skill-asks]')).toBeNull();
  },
};

/** A factory took it up meanwhile: the api refuses, its words stay beside the question, and the page is not left. */
export const RemoveRefused: Story = {
  tags: ['network'],
  parameters: {
    msw: [
      http.delete('/api/skills/write-a-note', () =>
        HttpResponse.json(refusal(409, 'write-a-note is used by forge: take it off that factory first.'), { status: 409 }),
      ),
    ],
  },
  play: async ({ canvasElement, args }) => {
    const part = within(canvasElement);
    await userEvent.click(await part.findByRole('button', { name: 'Remove…' }));
    await userEvent.click(part.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(part.getByText(/used by forge/)).toBeVisible());
    await expect(args.onRemoved).not.toHaveBeenCalled();
  },
};

/** Who uses it still read. */
export const Reading: Story = {
  render: (args) => (
    <Unread>
      <LibraryUse {...args} />
    </Unread>
  ),
  play: saysReading('Reading factories…'),
};
