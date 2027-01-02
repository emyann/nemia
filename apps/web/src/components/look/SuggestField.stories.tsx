import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import { ON_PLAIN } from 'ui/stories/grounds';
import { fillsItsBox } from 'ui/stories/play';
import { SuggestField } from './SuggestField';

/** A line of text with suggestions: its label above, the box, and the suggestions in a list beside it. */
const meta: Meta<typeof SuggestField> = {
  title: 'Look/SuggestField',
  component: SuggestField,
  args: {
    label: 'Labels',
    text: '',
    onText: fn(),
    onPick: fn(),
    onSubmit: fn(),
    suggestions: [
      { id: 'area=board', label: 'area: board', hint: '4' },
      { id: 'work=feature', label: 'work: feature', hint: '2' },
    ],
  },
  render: ({ text: first, ...args }) => {
    const [text, setText] = useState(first);
    return (
      <div style={{ ...ON_PLAIN, width: 360, minHeight: 240 }}>
        <SuggestField {...args} text={text} onText={setText} />
      </div>
    );
  },
};
export default meta;

type Story = StoryObj<typeof SuggestField>;

/**
 * The labels in use, each with how many cards hold it: picking one is `onPick`, Enter on text no suggestion is on is `onSubmit`. A click
 * at the input's right edge opens the suggestions.
 */
export const Suggesting: Story = {
  args: { placeholder: 'key=value' },
  play: async ({ args, canvasElement, userEvent }) => {
    const field = within(canvasElement).getByRole('combobox', { name: 'Labels' });
    await userEvent.type(field, ' team=core {Enter}');
    await expect(args.onSubmit).toHaveBeenCalledWith('team=core');
    await userEvent.clear(field);
    await userEvent.tab();
    await fillsItsBox(userEvent, field);
    await userEvent.click(await within(document.body).findByRole('option', { name: /area: board/ }));
    await expect(args.onPick).toHaveBeenCalledWith('area=board');
  },
};

/** The suggestions for what is typed now are still read: the ones of before stay under the thin line. */
export const ReadingAgain: Story = {
  args: { label: 'After', text: 'board', reading: true, suggestions: [{ id: 'board-a-card', label: 'board: A card' }] },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('combobox', { name: 'After' }));
    const page = within(document.body);
    await expect(await page.findByRole('progressbar', { name: 'Reading suggestions…' })).toBeInTheDocument();
    await expect(page.getByRole('option', { name: 'board: A card' })).toBeInTheDocument();
  },
};

/** None is held yet: the shape of a few, and nothing says there are none. */
export const ReadingFirst: Story = {
  args: { label: 'After', text: 'board', reading: true, suggestions: [] },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('combobox', { name: 'After' }));
    const page = within(document.body);
    await expect(await page.findByText('Reading suggestions…')).toBeInTheDocument();
    await expect(page.queryByRole('progressbar')).toBeNull();
    await expect(document.querySelector('[data-slot=combo-box-empty]')).toBeNull();
  },
};

/** What was given is still out: the look's wait stands at the field's end, typing goes on, and no Enter and no pick is heard. */
export const GivenOut: Story = {
  args: { text: 'area=board', pending: true, suggestions: [{ id: 'area=board-two', label: 'area: board-two' }] },
  play: async ({ args, canvasElement, userEvent }) => {
    const field = within(canvasElement).getByRole('combobox', { name: 'Labels' });
    await userEvent.type(field, 's');
    await userEvent.click(await within(document.body).findByRole('option', { name: /board-two/ }));
    await userEvent.keyboard('{Enter}');
    await expect(field).toHaveValue('area=boards');
    await expect(args.onSubmit).not.toHaveBeenCalled();
    await expect(args.onPick).not.toHaveBeenCalled();
    await expect(field).toHaveFocus();
    await expect(canvasElement.querySelector('[data-pending]')).toBeVisible();
  },
};

/** The focus in it and its list folded: the whole edge lights. */
export const Focused: Story = {
  args: { text: 'area=board', menuTrigger: 'input' },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.tab();
    await expect(within(canvasElement).getByRole('combobox', { name: 'Labels' })).toHaveFocus();
    await expect(within(document.body).queryByRole('listbox')).toBeNull();
  },
};

/** Off: its words sink and it opens nothing. */
export const Disabled: Story = { args: { text: 'area=board', isDisabled: true } };

/** In a narrow column. */
export const Narrow: Story = {
  args: { placeholder: 'key=value', hint: 'Labels as key=value, one at a time.' },
  render: (args) => (
    <div style={{ ...ON_PLAIN, width: 200 }}>
      <SuggestField {...args} />
    </div>
  ),
};

/** In a wide one the press that opens the list stays at the box's end. */
export const Wide: Story = {
  args: { placeholder: 'key=value' },
  render: (args) => (
    <div style={{ ...ON_PLAIN, width: 960 }}>
      <SuggestField {...args} />
    </div>
  ),
};
