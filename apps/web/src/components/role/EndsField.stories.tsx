import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { settled } from 'ui/stories/play';
import { type Ends, NO_END } from '@/lib/ends';
import { EndsField } from './EndsField';

/** When a role handed on ends, at a width: never, after a length, or at a time. */
const meta: Meta<{ ends: Ends; width: number }> = {
  title: 'Factory/EndsField',
  args: { ends: NO_END, width: 384 },
  render: function Field({ ends: first, width }) {
    const [ends, setEnds] = useState(first);
    return (
      <div className="@container/form" style={{ width, maxWidth: '100%' }}>
        <EndsField ends={ends} onEnds={setEnds} />
      </div>
    );
  },
};
export default meta;

type Story = StoryObj<{ ends: Ends; width: number }>;

/** New Year's Eve at six, a time still ahead. */
const AT: Ends = { ...NO_END, when: 'at', at: '2026-12-31T18:00' };

/** At first there is no end; After asks how long, eight hours to start with. */
export const After: Story = {
  play: async ({ canvas, canvasElement }) => {
    const ends = await canvas.findByRole('button', { name: /Ends/ });
    await expect(canvas.queryByRole('button', { name: /Length/ })).toBeNull();
    await userEvent.click(ends);
    await userEvent.click(await within(document.body).findByRole('option', { name: 'After' }));
    await waitFor(() => expect(canvas.getByRole('button', { name: /Length/ })).toHaveTextContent('8 hours'));
    await settled(canvasElement);
  },
};

/** At a time in a narrow column: nothing is cut. */
export const AtNarrow: Story = {
  args: { ends: AT, width: 328 },
  play: async ({ canvasElement }) => {
    const field = canvasElement.querySelector('[data-ends]')!;
    await expect(field.scrollWidth).toBeLessThanOrEqual(field.clientWidth);
  },
};

/** The same where the form has the room. */
export const AtWide: Story = { args: { ends: AT, width: 640 } };

/** A time that has passed is said so. */
export const Passed: Story = {
  args: { ends: { ...AT, at: '2026-01-02T18:00' } },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText('Time')).toHaveAccessibleDescription(/passed/);
  },
};

/** A year of more digits than a time takes is said so, never that it has passed. */
export const LongYear: Story = {
  args: { ends: { ...AT, at: '20300-12-31T18:00' } },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText('Time')).toHaveAccessibleDescription(/four digits/);
  },
};
