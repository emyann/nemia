import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { factoryInstructionQuery } from '@/lib/api/factories';
import { nemiaQuery } from '@/lib/api/nemia';
import { NemiaCard } from './NemiaCard';
import { nemiaStatus } from '../../../.storybook/fixtures/agents';
import { FACTORY, seeded } from '../../../.storybook/fixtures/proposals';
import { instructionAnswer, NEMIA_WORDS } from '../../../.storybook/fixtures/settings';

/** Nemia in a factory, a card of its settings: On or Off, her page, Turn on and Turn off, and what she reads here. */
const meta: Meta<typeof NemiaCard> = {
  title: 'Factory/NemiaCard',
  component: NemiaCard,
  args: { name: FACTORY },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The card over her status, bound here or not, and the instruction. */
const over = (on: boolean, words: string | null) => (args: { name: string }) => (
  <QueryClientProvider
    client={seeded([
      [nemiaQuery.queryKey, { ...nemiaStatus(null), bindings: on ? [{ factory: FACTORY, binding: 'nemia', role: 'edit' }] : [] }],
      [factoryInstructionQuery(FACTORY).queryKey, instructionAnswer(words)],
    ])}
  >
    <div style={{ width: 480 }}>
      <NemiaCard {...args} />
    </div>
  </QueryClientProvider>
);

/** On: her role here, Turn off, and what she reads, with its items. */
export const On: Story = {
  render: over(true, NEMIA_WORDS),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(page.getByRole('button', { name: 'Turn off' })).toBeEnabled();
    await expect(page.getByRole('link', { name: 'Read it' })).toBeVisible();
  },
};

/** Off: the role to choose and Turn on; nothing read yet. */
export const Off: Story = {
  render: over(false, null),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(page.getByRole('button', { name: 'Turn on' })).toBeEnabled();
    await expect(page.getByText('Nothing yet')).toBeVisible();
  },
};
