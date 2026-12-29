import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import { settled } from 'ui/stories/play';
import { StepCheck } from './StepCheck';

const PLACED = {
  above: [
    {
      step: 'other',
      key: 'consumes',
      line: null,
      column: null,
      reason: 'FieldValueInvalid',
      message: 'other: waits on a step that is not there.',
      fix: null,
      hint: null,
    },
  ],
  placed: [
    {
      step: 'review',
      key: 'consumes',
      line: 5,
      column: 11,
      reason: 'FieldValueInvalid',
      message: 'review: reads `specs`, which no node produces.',
      fix: 'spec',
      hint: null,
    },
    {
      step: 'review',
      key: 'effort',
      line: 6,
      column: 9,
      reason: 'FieldValueNotSupported',
      message: '`medum` is not an effort.',
      fix: 'medium',
      hint: null,
    },
  ],
} as const;

/**
 * Nemia's check beside the editor: its word, the problems of no line first, each problem on a line with a press to go to it, and the
 * changes since the file was read. A problem carries the api's fix as a press, or its hint in words: the board works out no suggestion.
 */
const meta: Meta<typeof StepCheck> = {
  title: 'Run/StepCheck',
  component: StepCheck,
  args: { word: '3 problems', failing: true, placed: PLACED, step: 'review', changes: [], onGoTo: fn(), onFix: fn() },
  render: (args) => (
    <div style={{ width: 340 }}>
      <StepCheck {...args} />
    </div>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** Three problems: the one of another step first, then those on lines; a press on a line goes to it, one on a fix writes that fix. */
export const Problems: Story = {
  play: async ({ canvasElement, args, userEvent }) => {
    await expect(canvasElement.querySelectorAll('[data-problem]').length).toBe(3);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Line 6' }));
    await expect(args.onGoTo).toHaveBeenCalledWith(6);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Write medium' }));
    await expect(args.onFix).toHaveBeenCalledWith(PLACED.placed[1]);
    await settled(canvasElement);
  },
};

/** A clean check: no problem, and no change yet. */
export const Clean: Story = {
  args: { word: 'Valid', failing: false, placed: { above: [], placed: [] } },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-problem]').length).toBe(0);
    await expect(canvasElement.querySelector('[data-changes]')).toHaveTextContent('Nothing changed yet.');
    await settled(canvasElement);
  },
};

/** A problem whose near word is not sure: the api's question in words, and no press. */
export const Hint: Story = {
  args: {
    word: '1 problem',
    placed: {
      above: [],
      placed: [
        {
          step: 'review',
          key: 'model',
          line: 4,
          column: 8,
          reason: 'FieldValueNotSupported',
          message: '`claude-opus-4` is no model its harness lists.',
          fix: null,
          hint: 'Did you mean `claude-opus-5`?',
        },
      ],
    },
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-hint]')).toHaveTextContent('Did you mean claude-opus-5?');
    await expect(within(canvasElement).queryByRole('button', { name: /^Write/ })).toBeNull();
    await settled(canvasElement);
  },
};

/** The text was typed since, or a check is out: the problems stand, and no fix can be written. */
export const Checking: Story = {
  args: { word: 'Checking', failing: false, onFix: null },
  play: async ({ canvasElement }) => {
    for (const fix of within(canvasElement).getAllByRole('button', { name: /^Write/ })) await expect(fix).toBeDisabled();
    await expect(within(canvasElement).getByRole('button', { name: 'Line 6' })).toBeEnabled();
    await settled(canvasElement);
  },
};

const LONG = 'reviewer-of-payments-security-and-privacy-in-every-region';

/** At 360 pixels with a long name: the press keeps inside its row, its words cut, and the whole of them is its name. */
export const Narrow: Story = {
  args: {
    word: '1 problem',
    placed: {
      above: [],
      placed: [
        {
          step: 'review',
          key: 'agent',
          line: 3,
          column: 8,
          reason: 'FieldValueNotFound',
          message: `review: \`agent: ${LONG}s\` is not an agent here. The agents are: ${LONG}.`,
          fix: LONG,
          hint: null,
        },
      ],
    },
  },
  render: (args) => (
    <div style={{ width: 360 }}>
      <StepCheck {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const fix = within(canvasElement).getByRole('button', { name: `Write ${LONG}` });
    const row = canvasElement.querySelector('[data-problem]')!;
    await expect(fix.getBoundingClientRect().right).toBeLessThanOrEqual(row.getBoundingClientRect().right);
    await expect(row.scrollWidth, 'nothing runs past the row').toBeLessThanOrEqual(row.clientWidth);
    await settled(canvasElement);
  },
};

/** The check as a page answers it: a fix written takes its problem away. */
function Answering(args: Parameters<typeof StepCheck>[0]) {
  const [placed, setPlaced] = useState(args.placed);
  return (
    <div style={{ width: 340 }}>
      <StepCheck
        {...args}
        placed={placed}
        onFix={(done) => setPlaced({ ...placed, placed: placed.placed.filter((one) => one !== done) })}
      />
    </div>
  );
}

/**
 * A press on a fix, once the check answers: its row folds away and those under it close the gap; under reduced motion it is gone at once.
 * Pictured before the press; `test/e2e/motion.test.ts` reads the move.
 */
export const Folds: Story = {
  render: (args) => <Answering {...args} />,
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('button', { name: 'Write spec' })).toBeEnabled();
    await settled(canvasElement);
  },
};
