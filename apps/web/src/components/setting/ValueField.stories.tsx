import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import type { SettingChoice, SettingType } from 'objects';
import type { EditedValue } from '@/lib/settingEdit';
import { ValueField } from './ValueField';

/** What a story is given: the value's type, those it takes, where it starts, whether it is long, its column, its refusal, what hears it. */
type Args = {
  type: SettingType;
  choices: readonly SettingChoice[] | null;
  start: EditedValue | null;
  long: boolean;
  width: number;
  error: string | undefined;
  onChange: (value: EditedValue | null) => void;
};

/** The shifts a mill works, each with what it means: what a setting that lists its values hands the field. */
const SHIFTS: readonly SettingChoice[] = [
  { const: 'Day', description: 'The furnace is lit at six and put out at dusk.' },
  { const: 'Night', description: 'The furnace burns from dusk until the foreman comes back in the morning.' },
  { const: 'Both', description: 'It is never put out.' },
];

/** The field holding what was last typed, as its form does. */
function Held({ type, choices, start, long, width, error, onChange }: Args) {
  const [value, setValue] = useState(start);
  return (
    <div style={{ width }}>
      <ValueField
        type={type}
        choices={choices}
        label={choices === null ? 'heat' : 'shift'}
        description={choices === null ? 'How hot the furnace runs.' : 'When the floor works.'}
        error={error}
        value={value}
        long={long}
        onChange={(to) => {
          setValue(to);
          onChange(to);
        }}
      />
    </div>
  );
}

/** The field of a value by its type, which says each change as it is typed. */
const meta: Meta<Args> = {
  title: 'Factory/Value field',
  args: { type: 'number', choices: null, start: 1200, long: false, width: 420, error: undefined, onChange: fn() },
  render: (args) => <Held {...args} />,
};
export default meta;
type Story = StoryObj<typeof meta>;

/** A number typed: every digit is kept, below zero too, none grouped or rounded, and an emptied field says null. */
export const Number: Story = {
  play: async ({ args, canvasElement, userEvent }) => {
    const field = within(canvasElement).getByRole('textbox');
    await expect(field).toHaveValue('1200');
    await userEvent.clear(field);
    await expect(args.onChange).toHaveBeenLastCalledWith(null);
    await userEvent.type(field, '-0.12345');
    await expect(args.onChange).toHaveBeenLastCalledWith(-0.12345);
    await userEvent.tab();
    await expect(field).toHaveValue('-0.12345');
  },
};

/** A text of several lines: the field grows to hold it. */
export const SeveralLines: Story = {
  args: { type: 'string', start: 'Close the north door.\nSweep the floor twice.\nCall the foreman past eight.', long: true },
  play: async ({ canvasElement }) => {
    const field = within(canvasElement).getByRole('textbox');
    await expect(field.scrollHeight).toBeLessThanOrEqual(field.clientHeight + 1);
  },
};

/** The values the setting lists, a tile each in the order it gives them: a press or an arrow key picks one, and says it. */
export const Choice: Story = {
  args: { type: 'string', choices: SHIFTS, start: 'Day', width: 560 },
  play: async ({ args, canvasElement, userEvent }) => {
    const group = within(within(canvasElement).getByRole('radiogroup', { name: 'shift' }));
    await expect(group.getAllByRole('radio').map((one) => (one as HTMLInputElement).value)).toEqual(['Day', 'Night', 'Both']);
    await expect(group.getByRole('radio', { name: /Day/ })).toBeChecked();
    await userEvent.click(group.getByRole('radio', { name: /Both/ }));
    await expect(args.onChange).toHaveBeenLastCalledWith('Both');
    await userEvent.keyboard('{ArrowUp}');
    await expect(args.onChange).toHaveBeenLastCalledWith('Night');
  },
};

/** The same in a phone's column, a value refused: the tiles stay stacked, each description wraps, and why stands under them. */
export const ChoiceNarrow: Story = {
  args: { ...Choice.args, width: 312, error: 'The furnace is out for repair until Monday.' },
  play: async ({ canvasElement }) => {
    const group = within(canvasElement).getByRole('radiogroup', { name: 'shift' });
    await expect(group).toHaveAttribute('aria-invalid', 'true');
    const { right } = group.getBoundingClientRect();
    const tiles = [...group.querySelectorAll('label')].map((one) => one.getBoundingClientRect());
    await expect(tiles).toHaveLength(3);
    for (const tile of tiles) await expect([tile.left, tile.right]).toEqual([tiles[0]?.left, right]);
  },
};
