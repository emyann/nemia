import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { expect } from 'storybook/test';
import { ASKS, CARDS, gateRun, WIDENING } from '../../../.storybook/fixtures/gate';
import { clientFor } from '../../../.storybook/fixtures/runPage';
import { shapedRun } from '../../../.storybook/fixtures/viewParts';
import type { Unchecked } from './GateChanges';
import { GateToDo } from './GateToDo';

/** Every kind of change: a card filed, one patched, one that can no longer be deleted, a definition changed with its diff, one widening. */
const EVERY = [
  CARDS[0],
  { ...CARDS[1], action: 'patch' as const, name: 'move-the-reads', title: 'Move the reads' },
  {
    ...CARDS[1],
    action: 'delete' as const,
    name: 'an-old-card',
    title: 'Clear the old records by hand',
    message: 'the card is started: its run is at work',
  },
  ...(shapedRun().step.gate?.changes ?? []),
  WIDENING,
];

/** The rows over what the person answered, at a width. */
function Rows({ width }: { width: number }) {
  const [unchecked, setUnchecked] = useState<Unchecked>(new Set());
  const [accepted, setAccepted] = useState<Unchecked>(new Set());
  const [client] = useState(() => clientFor(gateRun({})));
  return (
    <QueryClientProvider client={client}>
      <div className="@container/gate" style={{ width, maxWidth: '100%' }}>
        <GateToDo
          things={[ASKS.toDo, ASKS.done]}
          at={{ run: 'r-1', step: 'design', try: 1 }}
          changes={EVERY}
          unchecked={unchecked}
          accepted={accepted}
          onAnswer={(no, yes) => {
            setUnchecked(no);
            setAccepted(yes);
          }}
        />
      </div>
    </QueryClientProvider>
  );
}

/** What a gate asks a person to do, a row a thing; each change is a yes until it is unticked, but one that widens access. */
const meta: Meta<typeof Rows> = { title: 'Run/GateToDo', component: Rows, args: { width: 680 } };
export default meta;

type Story = StoryObj<typeof Rows>;

/**
 * Things to do, then every kind of change: why one cannot apply is said on its row, a definition's diff is folded, and what widens is
 * unanswered.
 */
export const EveryKind: Story = {
  play: async ({ canvasElement, canvas }) => {
    await expect(canvasElement.querySelectorAll('[data-change]')).toHaveLength(EVERY.length);
    await expect(canvasElement.querySelectorAll('[data-unanswered]')).toHaveLength(1);
    await expect(canvas.getByText(/its run is at work/)).toBeVisible();
    await expect(canvasElement.querySelectorAll('[data-change-object]').length).toBeGreaterThan(1);
  },
};

/** The same in a 360 px column: each answer drops under its row, and nothing scrolls sideways. */
export const EveryKindNarrow: Story = {
  args: { width: 360 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};
