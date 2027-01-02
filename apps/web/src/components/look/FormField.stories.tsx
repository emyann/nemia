import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { atRest, fillsItsBox } from 'ui/stories/play';
import { Form } from './Form';
import { FormField } from './FormField';
import { ON_PLAIN } from 'ui/stories/grounds';

/** A form's text field: a line or a growing box, its hint beneath it. */
const meta: Meta<typeof FormField> = {
  title: 'Look/FormField',
  component: FormField,
  render: ({ value: first = '', ...args }) => {
    const [value, setValue] = useState(first);
    return (
      <div style={{ ...ON_PLAIN, width: 420 }}>
        <Form>
          <FormField {...args} value={value} onChange={setValue} />
        </Form>
      </div>
    );
  },
};
export default meta;

type Story = StoryObj<typeof FormField>;

/** A line, its hint said as what describes it. */
export const Line: Story = {
  args: { label: 'Title', hint: 'Defaults to the name.', value: 'Night shift' },
  play: async ({ canvasElement }) => {
    const field = within(canvasElement).getByRole('textbox', { name: 'Title' });
    await expect(field).toHaveAccessibleDescription('Defaults to the name.');
    await expect(field.tagName).toBe('INPUT');
  },
};

/** A line in the mono face, for a name or a list. */
export const Mono: Story = { args: { label: 'Tools', hint: 'Comma-separated.', value: 'Read, Grep', mono: true } };

/** A box of several lines, which grows as it is typed in. */
export const Area: Story = {
  args: { label: 'Examples', hint: 'One a line.', value: 'Open the shop\nClose the shop', area: 'small' },
  play: async ({ canvasElement, userEvent }) => {
    const field = within(canvasElement).getByRole('textbox', { name: 'Examples' });
    const was = field.getBoundingClientRect().height;
    await userEvent.type(field, '\nCount the till\nSweep the floor\nLock the door');
    await expect(field.getBoundingClientRect().height, 'it grew with its lines').toBeGreaterThan(was);
    atRest();
  },
};

/** Read-only: it takes no words, and an empty one shows no placeholder. */
export const ReadOnly: Story = {
  args: { label: 'Name', hint: 'Not renamed here.', placeholder: 'night-shift', mono: true, isReadOnly: true },
  play: async ({ canvasElement, userEvent }) => {
    const field = within(canvasElement).getByRole('textbox', { name: 'Name' });
    await userEvent.type(field, 'day-shift');
    await expect(field).toHaveValue('');
    await expect(field).not.toHaveAttribute('placeholder', 'night-shift');
    atRest();
  },
};

/** Invalid: the error stands in the hint's place, and the form leaves the judging to its owner, never to the browser. */
export const Invalid: Story = {
  args: {
    label: 'Name',
    hint: 'Lowercase, dashes.',
    value: 'Night Shift',
    isRequired: true,
    isInvalid: true,
    errorMessage: 'It has a space.',
  },
  play: async ({ canvasElement }) => {
    const field = within(canvasElement).getByRole('textbox', { name: /^Name/ });
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(within(canvasElement).getByText('It has a space.')).toBeVisible();
    await expect(within(canvasElement).getByText('Lowercase, dashes.')).not.toBeVisible();
    await expect(field, 'the browser is not asked to judge it').not.toHaveAttribute('required');
    await expect(field.closest('form')).toHaveAttribute('novalidate');
  },
};

/** The focus in it: the whole edge lights, its diagonals with its sides, and a click anywhere in the box puts it there. */
export const Focused: Story = {
  args: { label: 'Title', placeholder: 'What the card is about' },
  play: async ({ canvasElement, userEvent }) => fillsItsBox(userEvent, within(canvasElement).getByRole('textbox', { name: 'Title' })),
};

/** Off: its words sink and it takes none. */
export const Disabled: Story = { args: { label: 'Title', value: 'Night shift', isDisabled: true } };
