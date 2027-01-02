import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { markedRows, unifiedRows } from '../facts/diffRows.ts';
import { DiffBar, DiffCount, DiffItem, DiffLines, DiffSquares } from './Diff.tsx';

/**
 * A diff as the board draws it: green for the lines added, rose for those removed, a stronger band on the words that changed inside a
 * line, the mark in a column of its own, both line numbers, and lines that wrap. One story a state.
 */
const meta: Meta<typeof DiffLines> = {
  title: 'Look/Diff',
  component: DiffLines,
  render: (args) => (
    <Column width={640}>
      <DiffLines {...args} />
    </Column>
  ),
};
export default meta;

type Story = StoryObj<typeof DiffLines>;

/** A diff's rows from its lines in unified form, paired and lit. */
const rowsOf = (...lines: string[]) => markedRows(unifiedRows(lines));

/** The well at a column's width. */
const Column = ({ width, children }: { width: number; children: React.ReactNode }) => (
  <div style={{ width, border: '1px solid var(--md-sys-color-outline-variant)' }}>{children}</div>
);

/** How many rows of `kind` the canvas draws. */
const rowsOfKind = (canvas: HTMLElement, kind: string) => canvas.querySelectorAll(`[data-line="${kind}"]`).length;

/** An implement step's body edited in two places: the words that changed are lit on both sides of each pair. */
export const Words: Story = {
  args: {
    rows: rowsOf(
      '@@ -61,6 +61,6 @@',
      ' Check your work: run the typecheck and the lint of what you changed.',
      '-Take no picture of a page and run no e2e: CI visits every page on the commit your check pushed.',
      '+Take no picture of a page, and CI visits every page on the commit your check pushed.',
      ' Sign off with what you had to work out.',
      '-Never weaken a test to pass it.',
      '+Never weaken a check to pass it.',
    ),
  },
  play: async ({ canvasElement }) => {
    await expect(rowsOfKind(canvasElement, 'removed')).toBe(2);
    await expect(canvasElement.querySelectorAll('[data-word-lit]').length).toBeGreaterThanOrEqual(4);
    await expect(canvasElement.querySelector('[data-line="removed"] [data-word-lit]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-line="context"] [data-word-lit]')).toBeNull();
  },
};

/** A long line in a narrow column wraps inside it, a Markdown item keeps its own dash, and a hunk stands for the lines left out. */
export const Wrapped: Story = {
  render: (args) => (
    <Column width={360}>
      <DiffLines {...args} />
    </Column>
  ),
  args: {
    rows: rowsOf(
      '@@ -37,5 +37,5 @@',
      ' - Never push, and never merge into the base branch or force-delete a branch of the run.',
      '-- Kill only a process you started, and keep its pid in a file of your step.',
      '+- Kill only a process you started, and keep its pid in a file of your step, never in /tmp.',
      ' - A subagent is not how the work is cut.',
    ),
  },
  play: async ({ canvasElement }) => {
    const well = canvasElement.querySelector('[data-diff-lines]');
    await expect(well?.scrollWidth ?? 0).toBeLessThanOrEqual((well?.clientWidth ?? 0) + 1);
    await expect(canvasElement.querySelector('[data-line="removed"]')?.textContent).toContain('- Kill only');
  },
};

/** A script's line that holds a direction-changing character and a zero-width one: each drawn as its code, neither on the page. */
export const HiddenCharacters: Story = {
  args: {
    rows: rowsOf(
      '@@ -3,3 +3,3 @@',
      " const level = process.env['LEVEL'];",
      "-if (level !== 'user') process.exit(1);",
      "+if (level !== 'user\u{202E} // only the owner') process\u{200B}.exit(1);",
      ' run();',
    ),
  },
  play: async ({ canvasElement }) => {
    const codes = [...canvasElement.querySelectorAll('[data-hidden-character]')].map((mark) => mark.getAttribute('data-hidden-character'));
    await expect(codes).toEqual(['U+202E', 'U+200B']);
    await expect(canvasElement.textContent).not.toMatch(/[\u{202E}\u{200B}]/u);
    await expect(canvasElement.querySelector('[data-line="added"]')?.textContent).toContain('hidden character U+202E');
    const well = canvasElement.querySelector('[data-diff-lines]');
    await expect(well?.scrollWidth ?? 0).toBeLessThanOrEqual((well?.clientWidth ?? 0) + 1);
  },
};

/** The same lines in a phone's column: a mark wraps with its line and is never cut. */
export const HiddenCharactersNarrow: Story = {
  ...HiddenCharacters,
  args: { ...HiddenCharacters.args },
  render: (args) => (
    <Column width={360}>
      <DiffLines {...args} />
    </Column>
  ),
};

/** A definition made: every line added, the first numbered 1 on the new side alone. */
export const Made: Story = {
  args: { rows: rowsOf('@@ -0,0 +1,3 @@', '+name: reviewer', '+role: Reads the change and says what is wrong with it.', '+model: opus') },
  play: async ({ canvasElement }) => {
    await expect(rowsOfKind(canvasElement, 'added')).toBe(3);
    await expect(rowsOfKind(canvasElement, 'removed')).toBe(0);
    await expect(canvasElement.querySelector('[data-line="added"]')?.getAttribute('data-now')).toBe('1');
    await expect(canvasElement.querySelector('[data-line="added"]')?.hasAttribute('data-was')).toBe(false);
  },
};

/** A file's git diff as the run gate shows it: headers, a hunk, numbers on both sides, and a no-newline note. */
export const Unified: Story = {
  args: {
    rows: rowsOf(
      'diff --git a/package.json b/package.json',
      'index 1111111..2222222 100644',
      '--- a/package.json',
      '+++ b/package.json',
      '@@ -12,5 +12,6 @@ {',
      '   "scripts": {',
      '-    "test": "node --test"',
      '+    "test": "node --test test/",',
      '+    "lint": "oxlint"',
      '   },',
      '   "private": true',
      '\\ No newline at end of file',
    ),
  },
  play: async ({ canvasElement }) => {
    await expect(rowsOfKind(canvasElement, 'meta')).toBe(5);
    await expect(rowsOfKind(canvasElement, 'hunk')).toBe(1);
    await expect(canvasElement.querySelector('[data-line="context"]')?.getAttribute('data-was')).toBe('12');
    await expect(canvasElement.querySelector('[data-line="added"]')?.getAttribute('data-now')).toBe('13');
  },
};

/** A diff's counts and its bar: a count in each tint, and a zero in grey. */
function Tally({ added, removed }: { added: number; removed: number }) {
  return (
    <div style={{ display: 'grid', gap: 12, width: 320, padding: 8 }}>
      <DiffCount added={added} removed={removed} />
      <DiffCount added={0} removed={removed} />
      <DiffCount added={0} removed={0} />
      <DiffBar added={60} removed={15} label={`+${added} −${removed}`} />
    </div>
  );
}

export const Counts: StoryObj<typeof Tally> = {
  args: { added: 120, removed: 30 },
  render: (args) => <Tally {...args} />,
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-diff-count]').length).toBe(3);
    await expect(canvasElement.querySelector('[data-bar]')?.getAttribute('aria-label')).toBe('+120 −30');
  },
};

/**
 * The five squares of an object chip beside the counts they stand for: nothing changed, only added, a removal beside it, a small one
 * beside a large.
 */
export const Squares: Story = {
  args: { rows: [] },
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 16 }}>
      {[
        [0, 0],
        [14, 0],
        [1, 15],
        [100, 1],
        [2, 2],
        [17, 9],
      ].map(([added, removed]) => (
        <div key={`${added}/${removed}`} data-case={`${added}/${removed}`} className="flex items-center gap-2">
          <DiffCount added={added} removed={removed} />
          <DiffSquares added={added} removed={removed} />
        </div>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const squaresOf = (at: string, square: string) =>
      canvasElement.querySelectorAll(`[data-case="${at}"] [data-square="${square}"]`).length;
    await expect([squaresOf('0/0', 'added'), squaresOf('0/0', 'removed'), squaresOf('0/0', 'rest')]).toEqual([0, 0, 5]);
    await expect([squaresOf('100/1', 'added'), squaresOf('100/1', 'removed')]).toEqual([4, 1]);
  },
};

/** The items of a list beside the list that replaces it: the one that goes is struck, the one that comes underlined. */
export const Items: Story = {
  args: { rows: [] },
  render: () => (
    <Column width={360}>
      <p>
        <DiffItem change="removed">--read-only</DiffItem> --output-dir
      </p>
      <p>
        <DiffItem change="added">--verbose</DiffItem> --output-dir
      </p>
    </Column>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('del')).toHaveTextContent('--read-only');
    await expect(canvasElement.querySelector('ins')).toHaveTextContent('--verbose');
  },
};
