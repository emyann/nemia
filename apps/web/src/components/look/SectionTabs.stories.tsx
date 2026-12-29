import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import { Body, Tag } from 'ui/ds';
import { ON_PLAIN } from 'ui/stories/grounds';
import { atRest } from 'ui/stories/play';
import { SectionTabs, type SectionTab } from './SectionTabs';

/** Two sections of a made-up shelf, the second one empty. */
const SHELF: readonly SectionTab<string>[] = [
  { id: 'lent', count: 12, word: 'Lent out', content: <Body size="medium">Twelve books are out.</Body> },
  { id: 'back', count: 0, word: 'Back', content: <Body size="medium">None is back yet.</Body> },
];

/** A page's sections as tabs drawn as its count chips, over what each holds; its `open` tab moves as its page would move it. */
const meta: Meta<typeof SectionTabs<string>> = {
  title: 'Look/SectionTabs',
  component: SectionTabs<string>,
  args: { label: 'Books', open: 'lent', onOpen: fn(), tabs: SHELF },
  render: function Held(args) {
    const [open, setOpen] = useState(args.open);
    return (
      <div style={{ ...ON_PLAIN, display: 'block' }}>
        <SectionTabs
          {...args}
          open={open}
          onOpen={(id) => {
            args.onOpen(id);
            setOpen(id);
          }}
        />
      </div>
    );
  },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Each tab's tone, by its place in the row. */
const tones = (root: HTMLElement) =>
  within(root)
    .getAllByRole('tab')
    .map((tab) => tab.getAttribute('data-count-tone'));

/**
 * The first tab open. A press opens the other, over its own panel; by the keyboard the arrow moves the focus alone, and Enter opens the tab
 * it stands on.
 */
export const FirstOpen: Story = {
  play: async ({ canvasElement, userEvent, args }) => {
    const root = within(canvasElement);
    const [lent, back] = root.getAllByRole('tab');
    await expect(tones(canvasElement)).toEqual(['rest', 'quiet']);
    await userEvent.click(back);
    await expect(args.onOpen).toHaveBeenLastCalledWith('back');
    await waitFor(() => expect(root.queryByText('Twelve books are out.')).toBeNull());
    await expect(root.getByText('None is back yet.')).toBeVisible();
    await userEvent.keyboard('{ArrowLeft}');
    await expect(lent).toHaveFocus();
    await expect(tones(canvasElement), 'the arrow alone opens nothing').toEqual(['quiet', 'rest']);
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(root.queryByText('None is back yet.')).toBeNull());
    await expect(tones(canvasElement)).toEqual(['rest', 'quiet']);
    atRest();
  },
};

/** The tab that counts nothing open: light grey as any open tab is, since the fill says which is open. */
export const ZeroOpen: Story = {
  args: { open: 'back' },
  play: async ({ canvasElement }) => {
    await expect(tones(canvasElement)).toEqual(['quiet', 'rest']);
  },
};

/** What stands at the end, at the row's right. */
export const WithEnd: Story = {
  args: { end: <Tag variant="outlined">by title</Tag> },
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    await expect(root.getByText('by title').getBoundingClientRect().left).toBeGreaterThan(
      root.getByRole('tablist').getBoundingClientRect().right,
    );
  },
};

/** What stands beside the tabs, wide and in a column of 360 pixels, where it goes under them. */
export const WithBeside: Story = {
  args: { beside: <Tag variant="outlined">as covers</Tag>, end: <Tag variant="outlined">by title</Tag> },
  render: (args) => (
    <div style={{ ...ON_PLAIN, display: 'grid', gap: 24 }}>
      <SectionTabs {...args} />
      <div style={{ width: 300 }}>
        <SectionTabs {...args} />
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    const [wide, narrow] = root.getAllByRole('tablist').map((list) => list.getBoundingClientRect());
    const [right, under] = root.getAllByText('as covers').map((tag) => tag.getBoundingClientRect());
    await expect(right!.left).toBeGreaterThan(wide!.right);
    await expect(under!.top).toBeGreaterThan(narrow!.bottom);
  },
};

/** The same in a column of 360 pixels: the tabs on one line at their left edge, what stands at the end under them. */
export const Narrow: Story = {
  args: { end: <Tag variant="outlined">by the title each book has</Tag> },
  render: (args) => (
    <div style={{ ...ON_PLAIN, padding: 0, width: 360 }}>
      <SectionTabs {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    const [lent, back] = root.getAllByRole('tab').map((tab) => tab.getBoundingClientRect());
    await expect(back?.top).toBe(lent?.top);
    await expect(lent?.left).toBe(root.getByRole('tablist').closest('[data-slot="tabs"]')?.getBoundingClientRect().left);
    await expect(root.getByText('by the title each book has').getBoundingClientRect().top).toBeGreaterThan(lent.bottom);
  },
};
