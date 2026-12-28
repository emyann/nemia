import type { Meta, StoryObj } from '@storybook/react-vite';
import { LayoutGrid, List } from 'lucide-react';
import { useState } from 'react';
import { expect, fn } from 'storybook/test';
import { atRest } from '../../stories/play.ts';
import { Choice, ChoiceGroup } from './ChoiceGroup.tsx';

/** One choice a story draws: its id, its word, and whether it cannot be made. */
type One = { id: string; word: string; off?: boolean };

/** What a story draws: the choices, the one chosen at first, whether each has an icon, the width of its place, and what is told. */
type Args = { choices: readonly One[]; chosen: string | null; icons: boolean; width: number; onChange: (id: string) => void };

/** Three words, as a range is chosen. */
const RANGE: readonly One[] = [
  { id: '7', word: 'Week' },
  { id: '14', word: '2 weeks' },
  { id: '30', word: 'Month' },
];

/** A quick choice of one among a few peers, the chosen one filled with ink, checked and cut. What moves: the choice, once, when made. */
const meta: Meta<Args> = {
  title: 'Look/ChoiceGroup',
  args: { choices: RANGE, chosen: '14', icons: false, width: 420, onChange: fn() },
  render: function Render({ choices, chosen, icons, width, onChange }) {
    const [value, setValue] = useState(chosen);
    return (
      <div style={{ width }}>
        <ChoiceGroup
          aria-label="Range"
          value={value}
          onChange={(id) => {
            setValue(id);
            onChange(id);
          }}
        >
          {choices.map((one, i) => (
            <Choice key={one.id} id={one.id} isDisabled={one.off} icon={icons ? [LayoutGrid, List][i % 2] : undefined}>
              {one.word}
            </Choice>
          ))}
        </ChoiceGroup>
      </div>
    );
  },
};
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * Words alone: a radio group of one tab stop. The arrow keys move the focus, Space chooses, and the one already chosen, pressed again,
 * changes nothing.
 */
export const Words: Story = {
  play: async ({ args, canvas, userEvent }) => {
    const [week, two, month] = canvas.getAllByRole('radio');
    await expect(canvas.getByRole('radiogroup', { name: 'Range' })).toContainElement(week);
    await userEvent.tab();
    await expect(week).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    await expect(month).toHaveFocus();
    await expect(month).not.toBeChecked();
    await userEvent.keyboard(' ');
    await expect(month).toBeChecked();
    await expect(two).not.toBeChecked();
    await userEvent.click(two);
    await expect(args.onChange).toHaveBeenCalledTimes(2);
    await userEvent.click(two);
    await expect(two).toBeChecked();
    await expect(args.onChange).toHaveBeenCalledTimes(2);
    atRest();
  },
};

/** An icon before each word: the check takes the chosen one's place. */
export const Icons: Story = {
  args: {
    choices: [
      { id: 'grid', word: 'Grid' },
      { id: 'list', word: 'List' },
    ],
    chosen: 'grid',
    icons: true,
  },
};

/** One that cannot be chosen: faded, passed over by the arrow keys, and deaf to a press. */
export const OneDisabled: Story = {
  args: {
    choices: [
      { id: 'write', word: 'Write' },
      { id: 'read', word: 'Read', off: true },
      { id: 'diff', word: 'Diff' },
    ],
    chosen: 'write',
  },
  play: async ({ canvas, userEvent }) => {
    const [, read, diff] = canvas.getAllByRole('radio');
    await expect(read).toBeDisabled();
    await userEvent.tab();
    await userEvent.keyboard('{ArrowRight}');
    await expect(diff).toHaveFocus();
    atRest();
  },
};

/** The keyboard's focus on the chosen one: its ring is drawn whole around it. */
export const Focused: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await userEvent.keyboard('{ArrowRight}');
    await expect(canvas.getAllByRole('radio')[1]).toHaveFocus();
  },
};

/** More than a narrow column holds on one line: the group wraps, and nothing passes its box. */
export const Wrapping: Story = {
  args: {
    choices: ['All 128', 'Allowed 96', 'Denied 32', 'Unread 4', 'By the factory'].map((word) => ({ id: word, word })),
    chosen: 'By the factory',
    width: 336,
  },
  play: async ({ canvas }) => {
    const group = canvas.getByRole('radiogroup');
    const { left, right } = group.getBoundingClientRect();
    await expect(right - left).toBeLessThanOrEqual(336);
    for (const radio of canvas.getAllByRole('radio')) {
      const box = radio.getBoundingClientRect();
      await expect(box.left >= left - 0.5 && box.right <= right + 0.5, radio.textContent ?? '').toBe(true);
    }
  },
};

/** A choice not made yet: none is chosen. */
export const NotMadeYet: Story = { args: { chosen: null } };

/** The first choice made: from then on one is always chosen. */
export const FirstMade: Story = {
  args: { chosen: null },
  play: async ({ args, canvas, userEvent }) => {
    const [week, two] = canvas.getAllByRole('radio');
    await expect(week).not.toBeChecked();
    await expect(two).not.toBeChecked();
    await userEvent.click(week);
    await expect(args.onChange).toHaveBeenCalledWith('7');
    await userEvent.click(week);
    await expect(week).toBeChecked();
    atRest();
  },
};
