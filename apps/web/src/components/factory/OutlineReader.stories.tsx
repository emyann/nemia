import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ComponentProps } from 'react';
import { expect, fn, waitFor, within } from 'storybook/test';
import { OutlineReader } from './OutlineReader';
import { RULES_WORDS } from '../../../.storybook/fixtures/settings';

/** The reader as a page holds it: the words kept in state, and a save sets them, as the query's answer does, beside the spy. */
function Kept(args: ComponentProps<typeof OutlineReader>) {
  const [words, setWords] = useState(args.words);
  return (
    <div className="@container/page" style={{ width: 960 }}>
      <OutlineReader
        {...args}
        words={words}
        save={(next) => {
          void args.save(next);
          setWords(next);
          return Promise.resolve();
        }}
      />
    </div>
  );
}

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

/** Read: the outline with its groups, the file's own opening line first in the reader, Next and Previous. */
export const Reading: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement);
    await expect(canvasElement.querySelectorAll('[data-outline-item]').length).toBe(6);
    await expect(canvasElement.querySelector('[data-reader-place]')?.textContent).toBe('1 of 6');
    await expect(canvasElement.querySelector('[data-reader-text]')?.textContent).toContain('Told to every agent hired here.');
    await userEvent.click(page.getByRole('button', { name: 'Next' }));
    await expect(canvasElement.querySelector('[data-reader-place]')?.textContent).toBe('2 of 6');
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

/** Save sends the whole file with only the edited rule changed, and the reader shows the new words in place. */
export const Saved: Story = {
  render: (args) => <Kept {...args} />,
  play: async ({ canvasElement, userEvent, args }) => {
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('button', { name: /Ask first/ }));
    await userEvent.click(page.getByRole('button', { name: 'Edit' }));
    await userEvent.type(page.getByRole('textbox', { name: 'Words' }), ' Always.');
    await userEvent.click(page.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(args.save).toHaveBeenCalledWith(expect.stringContaining('reading it. Always.')));
    await waitFor(() => expect(canvasElement.querySelector('[data-reader-text]')?.textContent).toContain('Always.'));
    await expect(canvasElement.querySelector('[data-reader-place]')?.textContent).toBe('2 of 6');
  },
};

/** What a story's held save is answered with. */
const save = { refuse: (_why: Error) => {} };

/**
 * A save the api refuses while a person presses another rule: the outline takes no press until it is answered, and the refusal is said
 * above Save.
 */
export const Refused: Story = {
  args: {
    save: () =>
      new Promise((_done, refuse) => {
        save.refuse = refuse;
      }),
  },
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('button', { name: 'Edit' }));
    await userEvent.type(page.getByRole('textbox', { name: 'Words' }), ' Always.');
    await userEvent.click(page.getByRole('button', { name: 'Save' }));
    const other = page.getByRole('button', { name: /Ask first/ });
    await waitFor(() => expect(other).toBeDisabled());
    other.click();
    save.refuse(new Error('the file changed since you read it'));
    await expect(await page.findByText('Not saved: the file changed since you read it')).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Words' })).toHaveValue('Told to every agent hired here. Always.');
    await expect(other).toBeEnabled();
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

/** Save adds the new rule after the first group's last, and the reader moves to it. */
export const Added: Story = {
  render: (args) => <Kept {...args} />,
  play: async ({ canvasElement, userEvent, args }) => {
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('button', { name: 'Add a rule' }));
    await userEvent.type(page.getByRole('textbox', { name: 'New rule' }), '- **New.** A rule.');
    await userEvent.click(page.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(args.save).toHaveBeenCalledWith(expect.stringContaining('- **New.** A rule.')));
    await waitFor(() => expect(canvasElement.querySelector('[data-reader-place]')?.textContent).toBe('5 of 7'));
    await expect(canvasElement.querySelector('[data-reader-text]')?.textContent).toContain('New.');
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
