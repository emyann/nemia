/** What the gate's story files share: the gate in the frame its place gives it, and what a play function reads of it. */
import type { StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { useState, useSyncExternalStore } from 'react';
import { expect, waitFor, within } from 'storybook/test';
import { Gate, type GatePlace } from '@/components/gate/Gate';
import { CutFrame } from '@/components/look';
import { stepFileQuery } from '@/lib/api/steps';
import { whoamiQuery } from '@/lib/api/tokens';
import { askedAgain, budgets, gateRun, tickedNow, type GateAsks } from './fixtures/gate';
import { CARDS, OWED, OWED_TEXT, owedAt } from 'ui/stories/asked';
import { KEEP, TOLD } from 'ui/stories/questions';
import { clientFor } from './fixtures/runPage';
import { NOW } from './fixtures/steps';
import { signedIn } from './gateRole';

/** What a story draws: what its gate asks, the place that draws it, the width it has, and who looks: the owner unless it says, and null
 * where the api is still to be asked. */
export type GateArgs = GateAsks & { place: GatePlace; width: number; viewer?: string | null };

/** The gate in the frame its place gives it; a step's part draws it in its own, so here in none. */
export function Placed({ place, width, viewer = 'owner', ...told }: GateArgs) {
  const done = useSyncExternalStore(tickedNow.subscribe, tickedNow.read);
  const run = gateRun({ ...told, asks: askedAgain(told.asks ?? [], done) });
  const [client] = useState(() => {
    const made = clientFor(run);
    if (viewer !== null) made.setQueryData(whoamiQuery.queryKey, signedIn(viewer));
    made.setQueryData(stepFileQuery(owedAt(OWED.text.path)).queryKey, OWED_TEXT);
    return made;
  });
  const gate = <Gate run={run} step={run.steps[0]} place={place} now={NOW} {...(place === 'sheet' ? { onClose: () => undefined } : {})} />;
  return (
    <QueryClientProvider client={client}>
      <div style={{ width, maxWidth: '100%' }}>
        {place === 'part' ? (
          gate
        ) : (
          <CutFrame hue="yours" size={24} className="w-full">
            <div className={width < 480 ? 'p-4' : 'p-6'}>{gate}</div>
          </CutFrame>
        )}
      </div>
    </QueryClientProvider>
  );
}

/**
 * What a gate draws, in the order drawn: each section of its frame, each part of its view that waits for an answer, each group by its title
 * and the files handed on.
 */
export const drawnIn = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement>('[data-gate-section], [data-asked], [data-view-group], [data-view-files]')].map(
    (one) => one.dataset.gateSection ?? one.dataset.asked ?? one.querySelector('h3, h4')?.textContent,
  );

/** The heading over each part of a gate's view that waits for an answer, in the order drawn. */
export const headsIn = (root: HTMLElement) => [...root.querySelectorAll('[data-asked]')].map((one) => one.getAttribute('aria-label'));

export const gateIn = (root: HTMLElement) => within(within(root).getByRole('region', { name: 'The gate of design' }));
export const pressIn = (root: HTMLElement) => root.querySelector<HTMLButtonElement>('[data-gate-press]')!;

/** What the press says, its rolled-out figure aside. */
export const saysPress = (root: HTMLElement, words: string) =>
  waitFor(() => expect(within(root).getByRole('button', { name: words })).toBe(pressIn(root)));

/** Nothing of the gate is wider than its frame's inside: what holds it never scrolls sideways. */
export const fits = async (root: HTMLElement) => {
  const holder = root.querySelector('[data-gate]')!.closest('.p-4')!;
  await expect(holder.scrollWidth).toBeLessThanOrEqual(holder.clientWidth);
};

/** In the 360 px column: a story's asks, and nothing scrolling sideways. */
export const narrow = (args: Partial<GateArgs>) =>
  ({
    args: { ...args, width: 360 },
    play: async ({ canvasElement }) => {
      await fits(canvasElement);
    },
  }) satisfies StoryObj<GateArgs>;

export const CARDS_ASKS = { changes: CARDS, budgets: budgets(true) };
export const QUESTIONS_ASKS = { questions: [KEEP, TOLD], budgets: budgets(true) };
export const ANSWERED = 'Keep the closeouts, and drop the transcripts after a week. A run I pinned keeps everything, whatever its age.';
