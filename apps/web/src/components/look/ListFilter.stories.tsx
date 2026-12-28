import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, waitFor } from 'storybook/test';
import { settled } from '../../../.storybook/play';
import { Body } from '@/components/ui/ds';
import { ListFilter, NothingMatches } from './ListFilter';

/** What the filter is over here. */
const SHELVES = ['Bread', 'Milk'];

/** The filter over a short list, holding `text` first. */
function Filtered({ text: first }: { text: string }) {
  const [text, setText] = useState(first);
  const kept = SHELVES.filter((name) => name.toLowerCase().includes(text.trim().toLowerCase()));
  return (
    <div className="flex flex-col gap-4">
      <ListFilter label="Filter shelves" text={text} onText={setText} />
      {kept.length ? <Body size="medium">{kept.join(', ')}</Body> : <NothingMatches text={text} onClear={() => setText('')} />}
    </div>
  );
}

/** The filter over a whole list, and what the list says when it keeps none of it. */
const meta: Meta<typeof Filtered> = { title: 'Look/ListFilter', component: Filtered, args: { text: '' } };
export default meta;

type Story = StoryObj<typeof Filtered>;

/** Empty: named by its hint. */
export const Empty: Story = {};

/** Holding a text that keeps some of the list, with its clear button. */
export const Typed: Story = { args: { text: 'mil' } };

/** Holding a text that keeps none: what was typed, and a press that clears the filter. */
export const NothingKept: Story = { args: { text: 'candles' } };

/** Cleared by that press: the whole list again. */
export const Cleared: Story = {
  args: { text: 'candles' },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Clear the filter' }));
    await waitFor(() => expect(canvas.getByText('Bread, Milk')).toBeVisible());
    await expect(canvas.getByRole('searchbox')).toHaveValue('');
    await settled(canvasElement);
  },
};
