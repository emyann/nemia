import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect } from 'storybook/test';
import { markedRows, unifiedRows } from '@/lib/diffRows';
import { fieldChanges } from '@/lib/proposalDiff';
import { Button } from '@/components/ui/ds';
import { DiffBar, DiffCount, DiffLines } from './Diff';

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

/** A definition made: every line added, the first numbered 1 on the new side alone. */
export const Made: Story = {
  render: () => (
    <Column width={520}>
      <DiffLines
        rows={rowsOf('@@ -0,0 +1,3 @@', '+name: reviewer', '+role: Reads the change and says what is wrong with it.', '+model: opus')}
      />
    </Column>
  ),
  play: async ({ canvasElement }) => {
    await expect(rowsOfKind(canvasElement, 'added')).toBe(3);
    await expect(rowsOfKind(canvasElement, 'removed')).toBe(0);
    await expect(canvasElement.querySelector('[data-line="added"]')?.getAttribute('data-now')).toBe('1');
    await expect(canvasElement.querySelector('[data-line="added"]')?.hasAttribute('data-was')).toBe(false);
  },
};

/** The tools of an agent, as they stood and as proposed, read as a set with its lines a press away. */
function AsSet({ was, now }: { was: string; now: string }) {
  const [lines, setLines] = useState(false);
  const [field] = fieldChanges('Agent', 'grace', { tools: was }, { tools: now });
  const set = field?.set;
  return (
    <Column width={520}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 8 }}>
        <span data-diff-set>{set ? `${set.entered.length} in, ${set.left.length} out, ${set.kept} kept` : ''}</span>
        <Button variant="text" size="xsmall" onPress={() => setLines(!lines)}>
          {lines ? 'Hide the lines' : 'Show it as lines'}
        </Button>
      </div>
      <DiffLines rows={(lines ? field?.lines : set?.rows) ?? []} numbered={lines} />
    </Column>
  );
}

/** One tool in and three out of six, read as a set; pressing Show it as lines draws the numbered lines. */
export const AsASet: StoryObj<typeof AsSet> = {
  args: {
    was: 'Read, Grep, Glob, Edit, Write, Bash(git log --format=%H,%s)',
    now: 'Read, Grep, Bash(git log --format=%H,%s), WebFetch',
  },
  render: (args) => <AsSet {...args} />,
  play: async ({ canvasElement, userEvent }) => {
    await expect(canvasElement.querySelector('[data-diff-set]')?.textContent).toBe('1 in, 3 out, 3 kept');
    await expect(rowsOfKind(canvasElement, 'removed')).toBe(3);
    await expect(canvasElement.querySelector('[data-line="added"]')?.hasAttribute('data-now')).toBe(false);
    const toggle = [...canvasElement.querySelectorAll('button')].find((b) => b.textContent === 'Show it as lines');
    if (toggle) await userEvent.click(toggle);
    await expect(rowsOfKind(canvasElement, 'removed')).toBe(1);
    await expect(canvasElement.querySelector('[data-line="removed"]')?.hasAttribute('data-was')).toBe(true);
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
