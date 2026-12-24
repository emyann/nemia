import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import type { SettingType } from 'objects';
import type { EditedValue } from '@/lib/settingEdit';
import { ValueField } from './ValueField';

/** What each story is given: the value's type, the value it starts at, whether it is long, and what hears each change. */
type Args = { type: SettingType; start: EditedValue | null; long: boolean; onChange: (value: EditedValue | null) => void };

/** The field holding what was last typed, as its form does. */
function Held({ type, start, long, onChange }: Args) {
  const [value, setValue] = useState(start);
  return (
    <div style={{ width: 420 }}>
      <ValueField
        type={type}
        label="heat"
        description="How hot the furnace runs."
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
  args: { type: 'number', start: 1200, long: false, onChange: fn() },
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
