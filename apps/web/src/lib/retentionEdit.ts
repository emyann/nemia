/**
 * What the board decides while a person edits how long a factory keeps its finished runs' folders and transcripts: a clock as the form
 * opens on it (`clockDraft`), what its draft asks (`clockAsk`, proved by contracts/retention-edit.contract.ts), what a save of the
 * three sends (`retentionAsk`), and which of them keep a thing for less than now (`soonerAsk`). Pure.
 */
import { type FactoryRetentionSet, NEVER_DAYS, type Retention, RETENTION_CLOCKS, type RetentionClock } from 'objects';
import type { ClockAskOf, ClockDraft, ClockHeld } from '../../contracts/retention-edit.contract.ts';

export type { ClockDraft };

/** The fewest and the most days the form sets: a day more reads as never. */
export const FORM_DAYS = { least: 1, most: NEVER_DAYS - 1 } as const;

/** The three clocks as the person has them in the form. */
export type RetentionDrafts = Readonly<Record<RetentionClock, ClockDraft>>;

/**
 * What a clock's draft asks of the factory: a clock left as it is is never sent, and neither is one with no days to send yet.
 * @param held How long the factory keeps it now, and who set that.
 * @param draft The clock as it is in the form.
 */
export const clockAsk: ClockAskOf = (held, draft) => {
  if (draft.keep === 'server') return held.by === 'server' ? { kind: 'unchanged' } : { kind: 'set', value: 'server' };
  if (draft.keep === 'never') return held.by === 'factory' && held.days === null ? { kind: 'unchanged' } : { kind: 'set', value: 'never' };
  if (draft.days === null) return { kind: 'blank' };
  if (held.by === 'factory' && held.days === draft.days) return { kind: 'unchanged' };
  return draft.days < FORM_DAYS.least || draft.days > FORM_DAYS.most ? { kind: 'blank' } : { kind: 'set', value: draft.days };
};

/**
 * A clock as the form opens on it: the server's days stay beside `server`, for a person who then sets their own.
 * @param held How long the factory keeps it now, and who set that.
 */
export const clockDraft = (held: ClockHeld) =>
  ({ keep: held.by === 'server' ? 'server' : held.days === null ? 'never' : 'days', days: held.days }) satisfies ClockDraft as ClockDraft;

/**
 * What a save of `drafts` sends: the clocks they change alone, none where they change none, or null while one has no days to send.
 * @param retention How long the factory keeps each thing now.
 * @param drafts The clocks as they are in the form.
 */
export const retentionAsk = (retention: Retention, drafts: RetentionDrafts) => {
  const asks = RETENTION_CLOCKS.map((clock) => ({ clock, ask: clockAsk(retention[clock], drafts[clock]) }));
  if (asks.some(({ ask }) => ask.kind === 'blank')) return null;
  return Object.fromEntries(
    asks.flatMap(({ clock, ask }) => (ask.kind === 'set' ? [[clock, ask.value]] : [])),
  ) satisfies FactoryRetentionSet;
};

/** Days as a number to compare, never the longest. */
const lasting = (days: number | null) => days ?? NEVER_DAYS;

/**
 * The part of `set` that keeps a thing for less than now. What it puts past its days is what `set` does, and no clock made longer in the
 * same save hides any of it from a count.
 * @param set What a save would send.
 * @param now How long the factory keeps each thing now.
 * @param then How long it would keep each once `set` is written.
 */
export const soonerAsk = (set: FactoryRetentionSet, now: Retention, then: Retention) =>
  Object.fromEntries(
    Object.entries(set).filter(([key]) =>
      RETENTION_CLOCKS.some((clock) => clock === key && lasting(then[clock].days) < lasting(now[clock].days)),
    ),
  ) satisfies FactoryRetentionSet;
