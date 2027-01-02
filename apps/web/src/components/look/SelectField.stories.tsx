import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import { ON_PLAIN } from 'ui/stories/grounds';
import { atRest } from 'ui/stories/play';
import { SelectField } from './SelectField';

/** The factories the stories choose among. */
const FACTORIES = [
  { id: 'nemia', label: 'nemia' },
  { id: 'hiring', label: 'hiring' },
];

/** One choice among a few: its label above, the word chosen in the box, and the choices in a list beside it. */
const meta: Meta<typeof SelectField> = {
  title: 'Look/SelectField',
  component: SelectField,
  args: { label: 'Factory', choices: FACTORIES, value: '', onChange: fn() },
  render: ({ value: first, onChange, ...args }) => {
    const [value, setValue] = useState(first);
    return (
      <div style={{ ...ON_PLAIN, width: 360 }}>
        <SelectField
          {...args}
          value={value}
          onChange={(id) => {
            setValue(id);
            onChange(id);
          }}
        />
      </div>
    );
  },
};
export default meta;

type Story = StoryObj<typeof SelectField>;

/** Nothing chosen: the hint shows; opened, the choices list; picking one says it in the field. */
export const Choosing: Story = {
  args: { placeholder: 'No factory: chosen at start' },
  play: async ({ canvasElement, userEvent }) => {
    const button = within(canvasElement).getByRole('button', { name: /Factory/ });
    await expect(button).toHaveTextContent('No factory: chosen at start');
    await userEvent.click(button);
    await userEvent.click(await within(document.body).findByRole('option', { name: 'hiring' }));
    await expect(button).toHaveTextContent('hiring');
  },
};

/** Choices with a note each: the list shows it, and the field says the name alone, on its one line. */
export const WithNotes: Story = {
  args: {
    label: 'Agent',
    value: 'baker',
    choices: [
      { id: 'baker', label: 'baker', drawn: <span className="font-mono">baker</span>, note: 'Bakes the bread before the shop opens.' },
      { id: 'clerk', label: 'clerk', drawn: <span className="font-mono">clerk</span>, note: 'Counts the till.' },
    ],
  },
  play: async ({ canvasElement, userEvent }) => {
    const button = within(canvasElement).getByRole('button', { name: /Agent/ });
    await userEvent.click(button);
    const list = within(await within(document.body).findByRole('listbox'));
    await expect(list.getByText('Counts the till.')).toBeInTheDocument();
    await userEvent.click(list.getByRole('option', { name: /clerk/ }));
    await expect(within(button).getByText('clerk')).toBeVisible();
    await expect(within(button).getByText('Counts the till.')).not.toBeVisible();
    atRest();
  },
};

/** The keyboard on it: the whole edge lights. */
export const Focused: Story = {
  args: { value: 'nemia' },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.tab();
    await expect(within(canvasElement).getByRole('button', { name: /Factory/ })).toHaveFocus();
  },
};

/** What is chosen is refused: the edge says so, and why stands in the hint's place. */
export const Invalid: Story = {
  args: { value: 'hiring', hint: 'Where it runs.', isInvalid: true, errorMessage: 'It has no workflow.' },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('It has no workflow.')).toBeVisible();
    await expect(within(canvasElement).getByText('Where it runs.')).not.toBeVisible();
  },
};

/** Off: its words sink and it opens nothing. */
export const Disabled: Story = { args: { value: 'nemia', isDisabled: true } };

/** A pick still out: the look's wait stands in the chevron's place, no click and no key opens the list or picks, and the focus stays. */
export const PickOut: Story = {
  args: {
    label: 'Trust',
    pending: true,
    isDisabled: true,
    choices: [
      { id: 'read', label: 'Read only' },
      { id: 'full', label: 'In full' },
    ],
    value: 'read',
  },
  play: async ({ args, canvasElement, userEvent }) => {
    const button = within(canvasElement).getByRole('button', { name: /Trust/ });
    await userEvent.click(button);
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard('{ArrowDown}');
    await userEvent.keyboard('{ArrowRight}');
    await userEvent.keyboard('i');
    await expect(within(document.body).queryByRole('listbox')).toBeNull();
    await expect(args.onChange).not.toHaveBeenCalled();
    await expect(button).toHaveFocus();
    await expect(button.querySelector('[data-pending]')).toBeVisible();
    await expect(button.querySelector('[data-slot=select-chevron]')).not.toBeVisible();
  },
};

/** The label hidden, as under a column's heading, and the field as wide as its word: the button still says the label. */
export const LabelHidden: Story = {
  args: {
    label: 'Who gets tidy',
    hideLabel: true,
    className: 'w-fit max-w-full',
    choices: [
      { id: 'every-run', label: 'Every run' },
      { id: 'named', label: 'Only where named' },
    ],
    value: 'named',
  },
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole('button', { name: /Who gets tidy/ });
    await expect(button.getBoundingClientRect().width).toBeLessThan(240);
    const word = within(button).getByText('Only where named');
    await expect(word.scrollWidth, 'its word is whole').toBeLessThanOrEqual(word.clientWidth);
  },
};

/** In a narrow column a long choice is cut on its one line, clear of the chevron. */
export const Narrow: Story = {
  args: { label: 'Workflow', value: 'long', choices: [{ id: 'long', label: 'open-the-shop-before-the-market-square-fills' }] },
  render: (args) => (
    <div style={{ ...ON_PLAIN, width: 200 }}>
      <SelectField {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const word = within(within(canvasElement).getByRole('button')).getByText('open-the-shop-before-the-market-square-fills');
    const chevron = canvasElement.querySelector('[data-slot=select-chevron]')!;
    await expect(word.getBoundingClientRect().right).toBeLessThanOrEqual(chevron.getBoundingClientRect().left);
  },
};

/** In a wide one its chevron stays at the box's end. */
export const Wide: Story = {
  args: { value: 'nemia', hint: 'Where it runs.' },
  render: (args) => (
    <div style={{ ...ON_PLAIN, width: 960 }}>
      <SelectField {...args} />
    </div>
  ),
};
