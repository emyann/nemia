import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { card, TITLE } from '../../../.storybook/fixtures/cards';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { settled } from '../../../.storybook/play';
import { CardFile } from './CardFile';

/** The card's own file in the file reader: its keys, then its body without its title line; or its source alone where it does not read. */
const meta: Meta<typeof CardFile> = {
  title: 'Pages/Card file',
  component: CardFile,
  args: { card: card() },
  render: (args) => (
    <QueryClientProvider client={seeded([])}>
      <div className="@container/page" style={{ width: 720 }}>
        <CardFile {...args} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** The card read: its keys and its body, the title line left to the page's heading. */
export const Read: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByText(TITLE)).toBeNull();
    await expect(within(canvasElement).getByText('The heading says "Runs" twice.')).toBeVisible();
    await settled(canvasElement);
  },
};

/** The card as written, highlighted: Source pressed. */
export const Source: Story = {
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Source' }));
    await expect(canvasElement.querySelectorAll('[data-line]')).toHaveLength(8);
    await settled(canvasElement);
  },
};

/** An entry that does not read as a card: its source alone, with no keys and no switch. */
export const NotACard: Story = {
  args: { card: card({ error: 'no workflow', keys: null, body: null, title: null }) },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('button', { name: 'Source' })).toBeNull();
    await expect(canvasElement.querySelector('[data-source]')).toBeVisible();
    await settled(canvasElement);
  },
};
