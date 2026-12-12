import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { factoryInstructionQuery } from '@/lib/api/factories';
import { InstructionReader } from './InstructionReader';
import { FACTORY, seeded } from '../../../.storybook/fixtures/proposals';
import { instructionAnswer, NEMIA_WORDS } from '../../../.storybook/fixtures/settings';

/** What Nemia reads in a factory (NEMIA.md), read in place of the settings' cards. */
const meta: Meta<typeof InstructionReader> = {
  title: 'Factory/InstructionReader',
  component: InstructionReader,
  args: { name: FACTORY },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The reader over the api's answer `read`. */
const over = (read: ReturnType<typeof instructionAnswer>) => (args: { name: string }) => (
  <QueryClientProvider client={seeded([[factoryInstructionQuery(FACTORY).queryKey, read]])}>
    <div className="@container/page" style={{ width: 960 }}>
      <InstructionReader {...args} />
    </div>
  </QueryClientProvider>
);

/** Kept in the store: read, and edited in place. */
export const InTheStore: Story = {
  render: over(instructionAnswer(NEMIA_WORDS)),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(page.getByRole('link', { name: 'Factory' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit' })).toBeEnabled();
  },
};

/** Read from a folder's file: read only, said to be edited in the checkout. */
export const FromTheFolder: Story = {
  render: over({ ...instructionAnswer(NEMIA_WORDS), store: false, stored: false, file: '/work/nemia/NEMIA.md' }),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('button', { name: 'Edit' })).toBeNull();
    await expect(within(canvasElement).getByText(/edited in the checkout/)).toBeVisible();
  },
};
