import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ReactNode } from 'react';
import { expect, fn, waitFor, within } from 'storybook/test';
import { settled } from '../../../.storybook/play';
import { FileTree, type FileTreeRow } from './FileTree';

/** The page's column at `width` pixels, as the frame's main is: the tree lays out by the room the page has. */
const column = (width: number, children: ReactNode) => (
  <div className="@container/page" style={{ width }}>
    {children}
  </div>
);

const ROWS: FileTreeRow[] = [
  { id: 'WORKFLOW.md', name: 'WORKFLOW.md', glyph: 'workflows', word: null, depth: 0 },
  { id: 'draft.md', name: 'draft.md', glyph: 'step', word: 'step', depth: 0 },
  { id: 'draft.md>draft.schema.json', name: 'draft.schema.json', glyph: 'schema', word: 'output', depth: 1 },
  { id: 'draft.md>editor.md', name: 'editor.md', glyph: 'agents', word: 'hired', depth: 1 },
  { id: 'draft.md>editor.md>editor.schema.json', name: 'editor.schema.json', glyph: 'schema', word: 'output', depth: 2 },
  { id: 'review.md', name: 'review.md', glyph: 'step', word: 'step', depth: 0 },
  { id: 'review.md>draft.schema.json', name: 'draft.schema.json', glyph: 'schema', word: 'output', depth: 1 },
  { id: 'notes.md', name: 'notes.md', glyph: 'step', word: null, depth: 0 },
];

/** A tree that keeps the row it is told to open, as a page does through its address. */
function Kept({ rows, first, onOpen }: { rows: FileTreeRow[]; first: string; onOpen: (id: string) => void }) {
  const [selected, setSelected] = useState(first);
  return (
    <FileTree
      label="Files of draft"
      rows={rows}
      selected={selected}
      onOpen={(id) => {
        onOpen(id);
        setSelected(id);
      }}
    />
  );
}

/** A folder's files as a tree: ordered by use, a file a node uses under it with the key that points to it, the open file selected. */
const meta: Meta<typeof FileTree> = {
  title: 'Look/FileTree',
  component: FileTree,
  args: { onOpen: fn() },
  render: (args) => column(1280, <Kept rows={ROWS} first="WORKFLOW.md" onOpen={args.onOpen} />),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** At a wide page: the tree is shown and the picker is not. A press opens a row, and the row open is the one selected. */
export const Wide: Story = {
  play: async ({ canvasElement, args, userEvent }) => {
    const tree = canvasElement.querySelector<HTMLElement>('[data-file-tree]')!;
    await expect(tree).toBeVisible();
    await expect(canvasElement.querySelector('[data-file-picker]')).not.toBeVisible();
    const names = [...tree.querySelectorAll('[data-file-name]')].map((name) => name.getAttribute('title'));
    await expect(names).toEqual(ROWS.map((row) => row.name));
    const words = [...tree.querySelectorAll('[data-file-word]')].map((word) => word.textContent);
    await expect(words).toEqual(['step', 'output', 'hired', 'output', 'step', 'output']);
    await expect(within(tree).getAllByRole('row', { name: /draft\.schema\.json/ })).toHaveLength(2);
    await userEvent.click(within(tree).getByRole('row', { name: /review\.md/ }));
    await expect(args.onOpen).toHaveBeenCalledWith('review.md');
    await expect(tree.querySelector('[data-file-row="review.md"]')).toHaveAttribute('aria-selected', 'true');
    await settled(canvasElement);
  },
};

/** At a narrow page (360 px): the tree folds into the File picker, which opens the same rows. */
export const Narrow: Story = {
  render: (args) => column(360, <Kept rows={ROWS} first="review.md" onOpen={args.onOpen} />),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-file-tree]')).not.toBeVisible();
    const picker = canvasElement.querySelector<HTMLElement>('[data-file-picker]')!;
    await expect(picker).toBeVisible();
    await expect(within(picker).getByRole('button', { name: /File/ })).toBeVisible();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    await settled(canvasElement);
  },
};

/** A file two nodes use is listed under each, as two rows with their own ids. */
export const UsedTwice: Story = {
  play: async ({ canvasElement }) => {
    const rows = canvasElement.querySelectorAll('[data-file-row$=">draft.schema.json"]');
    await expect(rows).toHaveLength(2);
    await settled(canvasElement);
  },
};

/** The files no node uses sit at the foot at the top, with no word. */
export const Foot: Story = {
  render: (args) => column(1280, <Kept rows={ROWS.slice(-1)} first="notes.md" onOpen={args.onOpen} />),
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector('[data-file-row="notes.md"]')!;
    await expect(row.querySelector('[data-file-word]')).toBeNull();
    await settled(canvasElement);
  },
};

const LONG: FileTreeRow[] = [
  { id: 'card.md', name: 'cache-the-engine-s-views-between-passes.md', glyph: 'inbox', word: 'card', depth: 0 },
  { id: 'files', name: 'files', glyph: 'folder', word: '2', depth: 0 },
  { id: 'files>shot', name: '1-files-tab-intake-read-the-whole-page.png', glyph: 'picture', word: 'picture', depth: 1 },
  { id: 'files>log', name: 'run.log', glyph: 'code', word: 'text', depth: 1 },
];

/** Each long name's tail, its extension and the six characters before it, reads whole and lies inside its row, the word beside it kept. */
const expectTailsWhole = async (canvasElement: HTMLElement) => {
  const tails = [
    ['files>shot', 'page.png'],
    ['files>log', 'run.log'],
  ] as const;
  for (const [id, text] of tails) {
    const row = canvasElement.querySelector(`[data-file-tree] [data-file-row="${id}"]`) as HTMLElement;
    const tail = row.querySelector('[data-file-name]')!.lastElementChild as HTMLElement;
    await expect(tail).toHaveTextContent(text);
    const word = row.querySelector('[data-file-word]') as HTMLElement;
    await expect(tail.getBoundingClientRect().right).toBeLessThanOrEqual(word.getBoundingClientRect().left);
  }
};

/**
 * Names too long for the tree are cut in their middle: each keeps its extension and the six characters before it, whole, and says
 * the name on hover.
 */
export const LongNames: Story = {
  render: (args) =>
    column(
      1280,
      <div style={{ width: 300 }}>
        <FileTree label="Files of the card" rows={LONG} selected="card.md" onOpen={args.onOpen} />
      </div>,
    ),
  play: async ({ canvasElement }) => {
    await expectTailsWhole(canvasElement);
    await settled(canvasElement);
  },
};

/** The same names where the page is wide: the tree shows them, the extension always whole. */
export const LongNamesWide: Story = {
  render: (args) => column(1280, <FileTree label="Files of the card" rows={LONG} selected="card.md" onOpen={args.onOpen} />),
  play: async ({ canvasElement }) => {
    await expectTailsWhole(canvasElement);
    await settled(canvasElement);
  },
};

const DEEP: FileTreeRow[] = [
  { id: 'notes.md', name: 'notes.md', glyph: 'step', word: '8.9 KB', depth: 0 },
  { id: 'shots/', name: 'shots', glyph: 'folder', word: '3', depth: 0, opens: false },
  { id: 'shots/a.png', name: 'the-files-of-a-step-opened-wide-dark.png', glyph: 'picture', word: '178 KB', depth: 1 },
  { id: 'shots/narrow/', name: 'narrow', glyph: 'folder', word: '2', depth: 1, opens: false },
  { id: 'shots/narrow/b.png', name: 'b.png', glyph: 'picture', word: '20 KB', depth: 2 },
  { id: 'shots/narrow/old.png', name: 'old.png', glyph: 'picture', word: 'pruned', depth: 2 },
  { id: 'trace.zip', name: 'trace.zip', glyph: 'doc', word: '2.3 MB', depth: 0 },
];

/** Folders in folders, each with its count, each file with its size. A press on a folder folds it, opens nothing, and unfolds it again. */
export const Folders: Story = {
  render: (args) => column(1280, <Kept rows={DEEP} first="notes.md" onOpen={args.onOpen} />),
  play: async ({ canvasElement, args, userEvent }) => {
    const tree = canvasElement.querySelector<HTMLElement>('[data-file-tree]')!;
    const shown = () =>
      [...tree.querySelectorAll('[data-file-row]:not([inert] *, [inert])')].map((row) => row.getAttribute('data-file-row'));
    await expect(shown()).toEqual(DEEP.map((row) => row.id));
    await userEvent.click(within(tree).getByRole('row', { name: /^shots/ }));
    await waitFor(() => expect(shown()).toEqual(['notes.md', 'shots/', 'trace.zip']));
    await userEvent.click(within(tree).getByRole('row', { name: /^shots/ }));
    await waitFor(() => expect(shown()).toEqual(DEEP.map((row) => row.id)));
    await expect(args.onOpen).not.toHaveBeenCalled();
    await expect(tree.querySelector('[data-file-row="notes.md"]')).toHaveAttribute('aria-selected', 'true');
    await settled(canvasElement);
  },
};

/** The same at 360 px, the picker open: the files alone, each with the folders it is in and its size. */
export const FoldersNarrow: Story = {
  tags: ['overlay'],
  render: (args) =>
    column(
      360,
      <div style={{ minHeight: 400 }}>
        <Kept rows={DEEP} first="notes.md" onOpen={args.onOpen} />
      </div>,
    ),
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: /File/ }));
    const options = await within(document.body).findAllByRole('option');
    await expect(options).toHaveLength(5);
    await expect(options[2]).toHaveTextContent('shots/narrow · 20 KB');
    await expect(options[1]).toHaveAccessibleName(/the-files-of-a-step-opened-wide-dark\.png/);
    const long = options[1].querySelector('[data-file-name]')!.lastElementChild!;
    await expect(long).toHaveTextContent('e-dark.png');
    await expect(long.getBoundingClientRect().right).toBeLessThanOrEqual(options[1].getBoundingClientRect().right);
  },
};

/** Something under the tree, and under the picker where it is narrow: the card's drop zone. */
export const WithFoot: Story = {
  render: (args) =>
    column(
      1280,
      <FileTree
        label="Files of the card"
        rows={ROWS.slice(-1)}
        selected="notes.md"
        onOpen={args.onOpen}
        foot={<p data-foot>Attach files</p>}
      />,
    ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-foot]')).toBeVisible();
    await settled(canvasElement);
  },
};
