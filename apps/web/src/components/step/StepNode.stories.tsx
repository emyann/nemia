import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { ReactFlowProvider, type NodeProps } from '@xyflow/react';
import { StepNode, type StepFlowNode } from './StepNode';
import { CODES, stepOf } from '../../../.storybook/fixtures/steps';

/** A step's node on the run's canvas: a wait node, which runs no session and stands on its conditions. */
type Args = { node: StepFlowNode['data']; width?: number };

const meta: Meta<Args> = {
  title: 'Run/StepNode',
  render: ({ node, width }) => (
    <ReactFlowProvider>
      <div style={width === undefined ? undefined : { width }}>
        <StepNode {...({ id: 'ready', data: node, selected: false } as unknown as NodeProps<StepFlowNode>)} />
      </div>
    </ReactFlowProvider>
  ),
};
export default meta;

/** A wait node whose conditions are laid and none yet written: it reads checking and says it runs no session. */
export const WaitingOnItsConditions: StoryObj<Args> = {
  args: {
    node: {
      step: { ...stepOf(CODES.come, []), name: 'ready', message: 'checking' },
      index: 1,
      runCancelled: false,
      runHeld: false,
      waitingOnYou: false,
      node: { name: 'ready', kind: 'wait' },
    },
  },
  play: async ({ canvasElement }) => {
    const node = canvasElement.querySelector<HTMLElement>('[data-node-kind="wait"]')!;
    await expect(node.textContent).toContain('no session');
  },
};

/** A card node of a verb, with no run yet: what it does, in plain words, on its second line, and that it runs no session. */
const cardNode = (card: 'create' | 'patch' | 'delete', forEach?: string) => ({
  step: { ...stepOf(CODES.come, []), name: 'cards', message: 'waiting' },
  index: 2,
  runCancelled: false,
  runHeld: false,
  waitingOnYou: false,
  node: { name: 'cards', kind: 'card' as const, card, ...(forEach === undefined ? {} : { forEach }) },
});

const says = async (canvasElement: HTMLElement, words: string) => {
  const node = canvasElement.querySelector<HTMLElement>('[data-node-kind="card"]')!;
  await expect(node.textContent).toContain(words);
};

/** `card: create` over a list: it adds cards. */
export const AddsCards: StoryObj<Args> = {
  args: { node: cardNode('create', 'design.cards') },
  play: ({ canvasElement }) => says(canvasElement, 'adds cards'),
};

/** `card: patch` over a list: it edits cards. */
export const EditsCards: StoryObj<Args> = {
  args: { node: cardNode('patch', 'design.cards') },
  play: ({ canvasElement }) => says(canvasElement, 'edits cards'),
};

/** `card: delete` over a list: it removes cards. */
export const RemovesCards: StoryObj<Args> = {
  args: { node: cardNode('delete', 'design.cards') },
  play: ({ canvasElement }) => says(canvasElement, 'removes cards'),
};

/** `card: patch` with no list: it sends the run's own card back. */
export const SendsItsCardBack: StoryObj<Args> = {
  args: { node: cardNode('patch') },
  play: ({ canvasElement }) => says(canvasElement, 'sends its card back'),
};

/** A card node that acted on a list: how many cards it did and left, the card names and what became of each on hover. */
const acted = () => ({
  ...cardNode('patch', 'design.cards'),
  sent: {
    cards: [
      { card: 'cache-the-views', act: 'patch' as const },
      { card: 'a-card-with-a-name-long-enough-to-need-cutting-short-in-a-narrow-column', act: 'written' as const },
    ],
    at: '2026-12-09T09:00:00.000Z',
  },
});

/** The sent band in a narrow column (360 px): one line, cut with the whole of it on hover, and no sideways scroll. */
export const ActedNarrow: StoryObj<Args> = {
  args: { node: acted(), width: 360 },
  play: async ({ canvasElement }) => {
    const band = canvasElement.querySelector<HTMLElement>('[data-sent]')!;
    await expect(band.textContent).toContain('1 changed, 1 skipped');
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** The same band in a very wide window (1200 px): the node keeps its own width. */
export const ActedWide: StoryObj<Args> = {
  args: { node: acted(), width: 1200 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-sent]')?.textContent).toContain('1 changed, 1 skipped');
  },
};
