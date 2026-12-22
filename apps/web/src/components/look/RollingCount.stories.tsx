import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { Button, Title } from '@/components/ui/ds';
import { atRest } from '../../../.storybook/play';
import { RollingCount } from '@/components/look';

/** A count a person's press moves, in the words around it. */
function Counted({ from }: { from: number }) {
  const [count, setCount] = useState(from);
  return (
    <div className="flex items-center gap-4">
      <Title size="medium" component="p" data-words>
        File <RollingCount value={count} /> cards
      </Title>
      <Button size="small" variant="outlined" onPress={() => setCount(count - 1)}>
        One less
      </Button>
    </div>
  );
}

/** A count that rolls once where a press changes it: down where it falls, up where it rises; under reduced motion it changes at once. */
const meta: Meta<typeof Counted> = {
  title: 'Look/RollingCount',
  component: Counted,
  args: { from: 10 },
};
export default meta;

type Story = StoryObj<typeof Counted>;

/** At rest, one figure drawn: nothing moves until a press changes it. */
export const Still: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-rolling-count]')).toHaveAttribute('data-rolling-count', 'still');
    await expect(canvasElement.querySelector('[data-words]')).toHaveTextContent('File 10 cards');
  },
};

/** A press takes one: the count rolls down to it, then stands still. */
export const Rolled: Story = {
  play: async ({ canvasElement }) => {
    const count = canvasElement.querySelector('[data-rolling-count]')!;
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'One less' }));
    await waitFor(() => expect(count).toHaveAttribute('data-rolling-count', 'still'));
    await expect(canvasElement.querySelector('[data-words]')).toHaveTextContent('File 9 cards');
    atRest();
  },
};
