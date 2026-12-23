import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { atRest } from '../../../.storybook/play';
import { Button } from '@/components/ui/ds';
import { CountBadge } from './CountBadge';

/** A badge whose count a press here takes one from, beside the press. */
function Waiting({ from }: { from: number }) {
  const [count, setCount] = useState(from);
  return (
    <div className="flex items-center gap-4">
      <span data-badge-place className="inline-flex min-w-9">
        <CountBadge value={count} />
      </span>
      <Button size="small" variant="outlined" onPress={() => setCount(count - 1)}>
        One less
      </Button>
    </div>
  );
}

/** The kit's badge with a count of what waits on you, which rolls when it changes; nothing at 0, and the kit's `999+` past 999. */
const meta: Meta<typeof Waiting> = { title: 'Look/CountBadge', component: Waiting, args: { from: 3 } };
export default meta;

type Story = StoryObj<typeof Waiting>;

/** At rest: the figure on its pill, still until it changes. */
export const Still: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-rolling-count]')).toHaveAttribute('data-rolling-count', 'still');
    await expect(canvasElement.querySelector('[data-slot="badge"]')).toHaveTextContent('3');
  },
};

/** The last one goes: the count rolls to 1, and at 0 no badge is drawn. */
export const Gone: Story = {
  args: { from: 2 },
  play: async ({ canvasElement }) => {
    const less = within(canvasElement).getByRole('button', { name: 'One less' });
    await userEvent.click(less);
    await waitFor(() => expect(canvasElement.querySelector('[data-rolling-count="still"]')).toHaveTextContent('1'));
    await userEvent.click(less);
    await expect(canvasElement.querySelector('[data-badge-place]')).toBeEmptyDOMElement();
    atRest();
  },
};

/** Past 999, the kit's own words, which do not roll. */
export const Past999: Story = {
  args: { from: 1200 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-slot="badge"]')).toHaveTextContent('999+');
    await expect(canvasElement.querySelector('[data-rolling-count]')).toBeNull();
  },
};
