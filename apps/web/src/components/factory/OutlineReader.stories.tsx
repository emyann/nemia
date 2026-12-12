import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import { OutlineReader } from './OutlineReader';
import { RULES_WORDS } from '../../../.storybook/fixtures/settings';

/** A markdown file read one part at a time: an outline beside a reader, edited in place. */
const meta: Meta<typeof OutlineReader> = {
  title: 'Factory/OutlineReader',
  component: OutlineReader,
  args: { words: RULES_WORDS, label: 'Rules', editable: true, noun: 'rule', save: fn(() => Promise.resolve()) },
  render: (args) => (
    <div className="@container/page" style={{ width: 960 }}>
      <OutlineReader {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Read: the outline with its groups, the first rule in the reader, Next and Previous. */
export const Reading: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement);
    await expect(canvasElement.querySelectorAll('[data-outline-item]').length).toBe(5);
    await expect(canvasElement.querySelector('[data-reader-place]')?.textContent).toBe('1 of 5');
    await userEvent.click(page.getByRole('button', { name: 'Next' }));
    await expect(canvasElement.querySelector('[data-reader-place]')?.textContent).toBe('2 of 5');
  },
};

/** Edit: the rule's own words in a box, Save the one filled action, and a line beside it; open, as a person sees it mid-edit. */
export const Editing: Story = {
  args: { note: 'Runs already started keep the words they had.' },
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('button', { name: 'Edit' }));
    await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
    await userEvent.type(page.getByRole('textbox', { name: 'Words' }), ' Always.');
    await expect(page.getByRole('button', { name: 'Save' })).toBeEnabled();
  },
};

/** Save sends the whole file with only the edited rule changed. */
export const Saved: Story = {
  play: async ({ canvasElement, userEvent, args }) => {
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('button', { name: 'Edit' }));
    await userEvent.type(page.getByRole('textbox', { name: 'Words' }), ' Always.');
    await userEvent.click(page.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(args.save).toHaveBeenCalledWith(expect.stringContaining('reading it. Always.')));
  },
};

/** Add a rule: an empty box, with the new rule typed in and Save ready. */
export const Adding: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('button', { name: 'Add a rule' }));
    await userEvent.type(page.getByRole('textbox', { name: 'New rule' }), '- **New.** A rule.');
    await expect(page.getByRole('button', { name: 'Save' })).toBeEnabled();
  },
};

/** Save adds the new rule after the first group's last. */
export const Added: Story = {
  play: async ({ canvasElement, userEvent, args }) => {
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('button', { name: 'Add a rule' }));
    await userEvent.type(page.getByRole('textbox', { name: 'New rule' }), '- **New.** A rule.');
    await userEvent.click(page.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(args.save).toHaveBeenCalledWith(expect.stringContaining('- **New.** A rule.')));
  },
};

/** At 360 pixels: the outline above the reader. */
export const Narrow: Story = {
  render: (args) => (
    <div className="@container/page" style={{ width: 360 }}>
      <OutlineReader {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const outline = canvasElement.querySelector('[data-outline]')!.getBoundingClientRect();
    const reader = canvasElement.querySelector('[data-reader]')!.getBoundingClientRect();
    await expect(outline.bottom).toBeLessThanOrEqual(reader.top + 1);
  },
};

/** A file with no bold lead: read whole. */
export const NoItem: Story = {
  args: { words: 'Just some words.\n\nAnd more.\n', noun: undefined },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-outline]')).toBeNull();
    await expect(canvasElement.querySelector('[data-reader-place]')?.textContent).toBe('The whole file');
  },
};
