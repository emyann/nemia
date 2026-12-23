import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import { fillsItsBox } from '../../../.storybook/play';
import { CutComboBox } from './CutComboBox';
import { ON_PLAIN } from './stories.fixture';

/** The look's line of text with suggestions: its label above, the cut field, and the suggestions in a list beside it. */
const meta: Meta<typeof CutComboBox> = { title: 'Look/CutComboBox', component: CutComboBox };
export default meta;

type Story = StoryObj<typeof CutComboBox>;

/**
 * The labels in use, each with how many cards hold it: picking one is `onPick`, Enter on text no suggestion is on is `onSubmit`. The
 * input fills the field, so a click at its right edge opens the suggestions.
 */
export const Suggesting: Story = {
  args: { label: 'Labels', placeholder: 'key=value', onPick: fn(), onSubmit: fn() },
  render: (args) => {
    const [text, setText] = useState('');
    return (
      <div style={{ ...ON_PLAIN, width: 360, minHeight: 240 }}>
        <CutComboBox
          {...args}
          text={text}
          onText={setText}
          suggestions={[
            { id: 'area=board', label: 'area: board', hint: '4' },
            { id: 'work=feature', label: 'work: feature', hint: '2' },
          ]}
        />
      </div>
    );
  },
  play: async ({ args, canvasElement, userEvent }) => {
    await fillsItsBox(userEvent, within(canvasElement).getByRole('combobox', { name: 'Labels' }));
    await userEvent.click(await within(document.body).findByRole('option', { name: /area: board/ }));
    await expect(args.onPick).toHaveBeenCalledWith('area=board');
  },
};

/** The suggestions for what is typed now are still read: the ones of before stay under the thin line. */
export const ReadingAgain: Story = {
  args: {
    label: 'After',
    text: 'board',
    reading: true,
    suggestions: [{ id: 'board-a-card', label: 'board: A card' }],
    onText: fn(),
    onPick: fn(),
    onSubmit: fn(),
  },
  render: (args) => (
    <div style={{ ...ON_PLAIN, width: 360, minHeight: 240 }}>
      <CutComboBox {...args} />
    </div>
  ),
  play: async ({ args, canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('combobox', { name: 'After' }));
    const page = within(document.body);
    if (args.suggestions.length > 0) {
      await expect(await page.findByRole('progressbar', { name: 'Reading suggestions…' })).toBeInTheDocument();
      await expect(page.getByRole('option', { name: 'board: A card' })).toBeVisible();
    } else {
      await expect(await page.findByText('Reading suggestions…')).toBeInTheDocument();
      await expect(page.queryByRole('progressbar')).toBeNull();
    }
  },
};

/** None is held yet: the shape of a few. */
export const ReadingFirst: Story = { ...ReadingAgain, args: { ...ReadingAgain.args, suggestions: [] } };

/** What was given is still out: the look's wait stands at the field's end, typing goes on, and no Enter and no pick is heard. */
export const GivenOut: Story = {
  args: { label: 'Labels', onPick: fn(), onSubmit: fn(), pending: true },
  render: (args) => {
    const [text, setText] = useState('area=board');
    return (
      <div style={{ ...ON_PLAIN, width: 280, minHeight: 240 }}>
        <CutComboBox {...args} text={text} onText={setText} suggestions={[{ id: 'area=board-two', label: 'area: board-two' }]} />
      </div>
    );
  },
  play: async ({ args, canvasElement, userEvent }) => {
    const field = within(canvasElement).getByRole('combobox', { name: 'Labels' });
    await userEvent.type(field, 's');
    await userEvent.click(await within(document.body).findByRole('option', { name: /board-two/ }));
    await userEvent.keyboard('{Enter}');
    await expect(field).toHaveValue('area=boards');
    await expect(args.onSubmit).not.toHaveBeenCalled();
    await expect(args.onPick).not.toHaveBeenCalled();
    await expect(field).toHaveFocus();
    await expect(canvasElement.querySelector('[data-pending]')).not.toBeNull();
  },
};
