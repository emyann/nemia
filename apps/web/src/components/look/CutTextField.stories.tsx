import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { page } from 'vitest/browser';
import { Button } from '@/components/ui/ds';
import { CutTextField } from './CutTextField';
import { ON_PLAIN } from './stories.fixture';

/** The look's one-line text field: its label above, the cut field, and a line of help under it. */
const meta: Meta<typeof CutTextField> = { title: 'Look/CutTextField', component: CutTextField };
export default meta;

type Story = StoryObj<typeof CutTextField>;

/**
 * Reads the field's input against its box: it spans the box's whole inner width, less the control at its end where there is one, and a
 * click at the box's right edge, half way down, lands on it and focuses it.
 */
async function fillsItsBox(canvasElement: HTMLElement, name: string) {
  const input = within(canvasElement).getByRole('textbox', { name });
  const box = input.closest<HTMLElement>('[data-cut-field]')!;
  const end = box.querySelector<HTMLElement>('[data-cut-end]');
  const room = end === null ? box.clientWidth : end.getBoundingClientRect().left - box.getBoundingClientRect().left;
  await expect(input.getBoundingClientRect().width).toBeGreaterThanOrEqual(room - (end === null ? 1 : 12));
  if (end !== null) return;
  const edge = box.getBoundingClientRect();
  const hit = document.elementFromPoint(edge.right - 4, edge.top + edge.height / 2);
  await expect(hit).toBe(input);
  await page.elementLocator(box).click({ position: { x: edge.width - 4, y: edge.height / 2 } });
  await expect(input).toHaveFocus();
}

/** A field with its label above and a hint inside; typing fills it. */
export const Plain: Story = {
  args: { label: 'Title', placeholder: 'What the card is about' },
  render: (args) => (
    <div style={{ ...ON_PLAIN, width: 420 }}>
      <CutTextField {...args} />
    </div>
  ),
  play: async ({ canvasElement, userEvent }) => {
    await fillsItsBox(canvasElement, 'Title');
    const field = within(canvasElement).getByRole('textbox', { name: 'Title' });
    await userEvent.type(field, 'A new card');
    await expect(field).toHaveValue('A new card');
  },
};

/** A field with a line of help under it, and a button at its end. */
export const WithHelpAndEnd: Story = {
  args: { label: 'Filter by labels', description: 'Labels as key=value, joined by commas.' },
  render: (args) => {
    const [value, setValue] = useState('team=core');
    return (
      <div style={{ ...ON_PLAIN, width: 480 }}>
        <CutTextField
          {...args}
          value={value}
          onChange={setValue}
          end={
            <Button type="submit" size="xsmall" variant="tonal">
              Filter
            </Button>
          }
        />
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    await fillsItsBox(canvasElement, 'Filter by labels');
    await expect(within(canvasElement).getByRole('textbox', { name: 'Filter by labels' })).toHaveAccessibleDescription(
      'Labels as key=value, joined by commas.',
    );
  },
};

/** A field whose label is for a screen reader alone, where its place says what it is. */
export const HiddenLabel: Story = {
  args: { label: 'Filter by labels', hideLabel: true, placeholder: 'Filter by labels: team=core' },
  render: (args) => (
    <div style={{ ...ON_PLAIN, width: 420 }}>
      <CutTextField {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('textbox', { name: 'Filter by labels' })).toBeVisible();
  },
};

/** In a wide column the input spans the whole box, and a click at its right edge focuses it. */
export const Wide: Story = {
  args: { label: 'Source', placeholder: 'owner/repo or a URL' },
  render: (args) => (
    <div style={{ ...ON_PLAIN, width: 960 }}>
      <CutTextField {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => fillsItsBox(canvasElement, 'Source'),
};

/** The same in a phone's column. */
export const Narrow: Story = {
  args: { label: 'Source', placeholder: 'owner/repo or a URL' },
  play: async ({ canvasElement }) => fillsItsBox(canvasElement, 'Source'),
  render: (args) => (
    <div style={{ ...ON_PLAIN, width: 320 }}>
      <CutTextField {...args} />
    </div>
  ),
};
