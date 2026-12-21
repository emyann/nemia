import { CircleDashed } from 'lucide-react';

import { stateClass, stepState, type StepCodes } from '../../lib/status';
import { chipTitle, stateWordsOf } from '../../lib/words';
import { stepQueuedSaid } from '../../lib/queued';
import { Body } from '@/components/ui/ds';

/**
 * A step's state, from its codes (`phase`, `reason`, `on`, `via`), in a person's word (`PERSON`'s rail word, never the CLI's sentence),
 * coloured by what it means, and what that is on hover.
 *
 * `unverified` carries a dashed circle before its words: its colour is neutral, like a step still to do,
 * and the mark says it is not one — it signed off, and nothing but its own word says it worked.
 * `data-state` is the state the colour was chosen for, so a check can read it without reading a colour.
 *
 * `runHeld` is whether a person holds the run (the CLI's `hold`): a gate is drawn `held`, and a step not
 * started is drawn as one to come whose hover says the hold.
 *
 * A step queued for room (`queued`) says on hover why, with the api's figures (`stepQueuedSaid`): memory, a slot or the server paused.
 *
 * A step the store's pause parked (`paused`) says on hover, after its meaning, the api's sentence (`message`), which names the call it
 * stopped after or the call cut (`chipTitle`).
 *
 * `note` is what the CLI's `ls` prints beside the status — `try 2, by retries: 1`, `round 2 of 3` — on its own line after
 * the meaning, on hover: for where there is no room under the chip, on a canvas or in a list. Where there is, `StepNote`.
 *
 * No wider than where it is put: the word is short, and is cut short where even it has no room.
 */
export function StatusChip({
  codes,
  runCancelled,
  runHeld,
  note = null,
}: {
  codes: StepCodes & { readonly message?: string };
  runCancelled: boolean;
  runHeld: boolean;
  note?: string | null;
}) {
  const state = stepState(codes, runCancelled, runHeld);
  const { rail, meaning: said } = stateWordsOf(state, codes.on, runHeld);
  const meaning = state === 'queued' && codes.queuedFor ? stepQueuedSaid(codes.queuedFor) : said;
  return (
    <Body
      size="small"
      component="span"
      title={chipTitle(state, meaning, codes.message, note)}
      data-state={state}
      className={`inline-flex max-w-full min-w-0 items-center gap-1 whitespace-nowrap px-1.5 py-0.5 font-mono leading-none ${stateClass[state]}`}
    >
      {state === 'unverified' && <CircleDashed aria-hidden strokeWidth={2.5} className="size-2.5 shrink-0" />}
      <span className="truncate">{rail}</span>
    </Body>
  );
}

/** What the CLI's `ls` prints beside a step's status, under its chip: the try or round it is on, or the one due; nothing for none. */
export function StepNote({ note }: { note: string | null }) {
  if (!note) return null;
  return (
    <Body size="small" colorRole="on-surface-variant" data-note className="font-mono leading-snug">
      {note}
    </Body>
  );
}
