import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, useSyncExternalStore } from 'react';
import { expect, userEvent, waitFor } from 'storybook/test';
import { askedAgain, budgets, forgetSent, gateHandlers, gateRun, gateSent, tickedNow } from '../../../.storybook/fixtures/gate';
import { ASKS, CARDS } from 'ui/stories/asked';
import { clientFor } from '../../../.storybook/fixtures/runPage';
import { settled } from 'ui/stories/play';
import { Approved } from './Gate';

/** Every way an ask stands once the step is approved: what the open waits hold is held. */
const EVERY = [ASKS.toDo, ASKS.done, { ...ASKS.open, holds: true }, ASKS.met, { ...ASKS.never, holds: true }];

/** An approval of `design`, at a width: bare, or with what the step asks, the caps it set and the changes it left. */
function Given({ whole, width }: { whole: boolean; width: number }) {
  const done = useSyncExternalStore(tickedNow.subscribe, tickedNow.read);
  const [client] = useState(() => clientFor(gateRun({})));
  const asked = {
    asks: askedAgain(EVERY, done),
    budgets: { ...budgets(false), from: 'approved' as const },
    changes: [CARDS[0], { ...CARDS[1], declined: true }],
  };
  return (
    <QueryClientProvider client={client}>
      <div data-holder style={{ width, maxWidth: '100%' }}>
        <Approved
          run="r-1"
          step="design"
          approval={{
            try: 1,
            at: '2026-10-12T17:00:00.000Z',
            message: whole ? 'Keep it small.' : null,
            actor: { kind: 'user', user: 'kim' },
            ...(whole ? { decided: { how: 'relayed', of: 'ann' } as const } : {}),
          }}
          {...(whole ? asked : {})}
        />
      </div>
    </QueryClientProvider>
  );
}

/** A step's approval, as its page and Nemia's chat draw it. */
const meta: Meta<typeof Given> = {
  title: 'Run/Approved',
  component: Given,
  tags: ['network'],
  parameters: { msw: gateHandlers() },
  args: { whole: true, width: 680 },
  beforeEach: forgetSent,
};
export default meta;

type Story = StoryObj<typeof Given>;

/** With everything: what is still to do, what it waits for, the caps, and the card left unticked, which reads declined. */
export const EveryAsk: Story = {
  play: async ({ canvasElement }) => {
    const stands = [...canvasElement.querySelectorAll('[data-ask-stands]')].map((row) => row.getAttribute('data-ask-stands'));
    await expect(stands).toEqual(['toDo', 'done', 'waits', 'met', 'never']);
    await expect(canvasElement.querySelector(`[data-change$="${CARDS[1].name}"]`)).toHaveTextContent(/declined/);
    await expect(canvasElement.querySelector('[data-decided="relayed"]')).toHaveTextContent("on ann's word");
  },
};

/** The same at the width of Nemia's chat on a phone: nothing scrolls sideways. */
export const EveryAskNarrow: Story = {
  args: { width: 328 },
  play: async ({ canvasElement }) => {
    const holder = canvasElement.querySelector('[data-holder]')!;
    await expect(holder.scrollWidth).toBeLessThanOrEqual(holder.clientWidth);
  },
};

/** A thing left open at the gate is ticked here, for the try that was approved. */
export const TickedAfter: Story = {
  play: async ({ canvas, canvasElement }) => {
    await userEvent.click(canvas.getByRole('checkbox', { name: `Done: ${ASKS.toDo.words}` }));
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-ask-done]')).toHaveLength(2));
    await expect(gateSent.ticks).toEqual([{ ask: 'protect', body: { status: 'True', try: 1, message: '' } }]);
    await settled(canvasElement);
  },
};

/** A step that asked nothing more, approved with no words. */
export const Bare: Story = {
  args: { whole: false },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-decided="unsaid"]')).toHaveTextContent('decision not said');
  },
};
