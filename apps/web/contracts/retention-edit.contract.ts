/**
 * What the board asks while a person edits how long a factory keeps what its finished runs leave (apps/web, src/lib/retentionEdit.ts):
 * for one clock, what its draft asks of the factory (`clockAsk`).
 *
 * A factory that follows the server's 3 days and one that keeps 3 days of its own are not the same: the server's may move later. So who
 * set the days counts as much as how many. A clock that asks nothing is left out of the write, which then leaves it as it is, and one
 * that holds no number of days yet is never sent.
 *
 * The form sets days from 1: 0, which removes a folder as its run ends, is the command line's alone. A factory that keeps 0 by it is shown
 * as it is, and asks nothing until it is changed.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { Retention, RetentionClock } from 'objects';

/** How long a clock keeps a thing, and who set it, as the api serves it: null days for never. */
export type ClockHeld = Retention[RetentionClock];

/** A clock as the person has it in the form: whose days, or never; and the days in its field, null while it is empty. */
export type ClockDraft = { readonly keep: 'server' | 'days' | 'never'; readonly days: number | null };

/** What a draft asks: nothing, nothing that can be sent yet, or a value written, in the api's own words for one. */
export type ClockAsk =
  | { readonly kind: 'unchanged' }
  | { readonly kind: 'blank' }
  | { readonly kind: 'set'; readonly value: number | 'never' | 'server' };

/** The most days a factory sets: one more reads as never. */
const MOST_DAYS = 99_998;

/** Whether `days` is a count of days a factory may keep a thing, as the api serves one. */
const isDays = (days: number) => Number.isInteger(days) && days >= 0 && days <= MOST_DAYS;

/** Whether the days in the field are ones the form sets: whole, and from 1. */
const isSettable = (days: number | null) => days !== null && isDays(days) && days >= 1;

/** Whether the factory already keeps what the draft says, by the same hand. */
const isHeld = (held: ClockHeld, draft: ClockDraft) => {
  if (draft.keep === 'server') return held.by === 'server';
  if (draft.keep === 'never') return held.by === 'factory' && held.days === null;
  return held.by === 'factory' && held.days !== null && held.days === draft.days;
};

const clockAskSpec = spec<(held: ClockHeld, draft: ClockDraft) => ClockAsk>({
  /** The api serves whole days or never, and the field gives a whole number or none. */
  requires: ({ input: [held, draft] }) =>
    (held.days === null || isDays(held.days)) && (draft.days === null || Number.isInteger(draft.days)),
  ensures: {
    sameAsksNothing: {
      description: 'A draft asks nothing exactly when the factory already keeps that, set by the same hand',
      condition: ({ input: [held, draft], output }) => (output.kind === 'unchanged') === isHeld(held, draft),
    },
    noDaysIsNotSent: {
      description:
        'Days of its own that are empty, under 1 or past the most are not sent, unless already kept, and nothing else is held back',
      condition: ({ input: [held, draft], output }) =>
        (output.kind === 'blank') === (draft.keep === 'days' && !isSettable(draft.days) && !isHeld(held, draft)),
    },
    setAsChosen: {
      description: 'What is sent is what the person chose: the days in the field, never, or the server',
      condition: ({ input: [, draft], output }) =>
        output.kind === 'set' ? output.value === (draft.keep === 'days' ? draft.days : draft.keep) : true,
    },
  },
});
export type ClockAskOf = Implementation<typeof clockAskSpec>;
