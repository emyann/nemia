import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { PROPOSABLE_KINDS } from 'objects';
import { ObjectChip } from './ObjectChip';
import { ON_CARD } from './stories.fixture';

/**
 * One object a proposal touches: the kind's own glyph, the name, the lines added and removed with their five squares, and WIDENS where
 * it widens access, yellow while the proposal waits and grey after. One story a state.
 */
const meta: Meta<typeof ObjectChip> = {
  title: 'Look/ObjectChip',
  component: ObjectChip,
  args: { kind: 'Workflow', name: 'build', phase: 'waiting', counts: { added: 17, removed: 9 } },
  render: (args) => (
    <div style={ON_CARD}>
      <ObjectChip {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof ObjectChip>;

/** How many squares of `square` the canvas draws. */
const squares = (canvas: HTMLElement, square: string) => canvas.querySelectorAll(`[data-square="${square}"]`).length;

/** An update with counts: the glyph, the name, +17 −9 and its squares. */
export const Counted: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-diff-count]')).not.toBeNull();
    await expect(canvasElement.querySelectorAll('[data-square]')).toHaveLength(5);
    await expect(canvasElement.querySelector('[data-glyph="workflows"]')).not.toBeNull();
  },
};

/** Nothing removed: the zero is grey and all five squares are green. */
export const ZeroCount: Story = {
  args: { counts: { added: 14, removed: 0 } },
  play: async ({ canvasElement }) => {
    const removed = canvasElement.querySelectorAll('[data-diff-count] span')[1]!;
    await expect(removed.className).not.toContain('text-diff-removed-mark');
    await expect(squares(canvasElement, 'added')).toBe(5);
  },
};

/** Widening access while the proposal waits: WIDENS in yellow. */
export const WidensWaiting: Story = {
  args: { access: 'widens', phase: 'waiting' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-widens]')).toHaveAttribute('data-meaning', 'yours');
  },
};

/** Widening access once judged: WIDENS in grey. */
export const WidensAfter: Story = {
  args: { access: 'widens', phase: 'applied' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-widens]')).toHaveAttribute('data-meaning', 'grey');
  },
};

/** Narrowing access: NARROWS in grey. */
export const Narrows: Story = {
  args: { access: 'narrows', kind: 'Role', name: 'reader' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-narrows]')).not.toBeNull();
  },
};

/** An object the proposal makes: NEW, no counts. */
export const New: Story = {
  args: { verb: 'create', kind: 'Agent', name: 'triage' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.textContent).toContain('NEW');
    await expect(canvasElement.querySelector('[data-diff-count]')).toBeNull();
  },
};

/** An object the proposal removes: REMOVED, no counts. */
export const Removed: Story = {
  args: { verb: 'delete', kind: 'Skill', name: 'old-notes' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.textContent).toContain('REMOVED');
    await expect(canvasElement.querySelector('[data-diff-count]')).toBeNull();
  },
};

/** An update with no counts, as a failed proposal has none: neither counts nor squares. */
export const NoCounts: Story = {
  args: { counts: undefined, phase: 'failed' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-diff-count]')).toBeNull();
    await expect(canvasElement.querySelector('[data-diff-squares]')).toBeNull();
  },
};

/** Each kind a proposal carries, drawn with its own glyph. */
export const EveryKind: Story = {
  render: () => (
    <div style={{ ...ON_CARD, display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>
      {PROPOSABLE_KINDS.map((kind) => (
        <ObjectChip key={kind} kind={kind} name={kind.toLowerCase()} phase="waiting" counts={{ added: 3, removed: 1 }} />
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-object-chip]')).toHaveLength(PROPOSABLE_KINDS.length);
    await expect(canvasElement.querySelectorAll('[data-glyph]').length).toBe(PROPOSABLE_KINDS.length);
  },
};
