/**
 * A card another waits on, as the store says it: its work's runs, whether each has released its waiters, and the cards they passed the work
 * on to (`cardLooked`), which the inbox's waits (`waitingOf`) and a hold's or an ask's wait on a card (`waited.verb.ts`) read alike. A
 * verb: it reads the runs through the Run door.
 */
import { Effect } from 'effect';
import type { Run } from '../record/record.ts';
import { over, type Engine } from '../runtime-client.ts';
import { keptParent, type Parents } from '../views/views.verb.ts';
import type { Worked } from './card-work.ts';
import type { ReadFile } from './inbox.ts';
import { resentCardName } from './resend.ts';
import type { CardLook } from './waits.ts';

/**
 * Whether a run has released its waiters — it succeeded, or a person released them (`keptParent` over a pass's `Parents`, so each run is
 * read once): what the cards' waits read through. A read that fails releases nothing: the card waits, and the next pass reads it again.
 */
export type RunReleased = (run: string) => Effect.Effect<boolean>;

/**
 * Whether each run has released its waiters, read through `parents` with the engine `e`, each run once for as long as `parents` stands
 * (`keptParent`): a run whose read fails has released none.
 * @param e The engine, which a run's tasks are read through.
 * @param parents The pass's runs read so far.
 */
export const releasedThrough = (e: Engine, parents: Parents) =>
  ((id: string) =>
    keptParent(id, parents).pipe(
      Effect.map((p) => p.standing.kind === 'released'),
      over(e),
      Effect.orElseSucceed(() => false),
    )) satisfies RunReleased;

/** What the waits read of a run: its id, its card, the run that started it, when it was made and its steps. */
export type WaitedRuns = Pick<Run, 'id' | 'from'> & { readonly steps: SentSteps } & Worked;

/** The steps of a run, each by what it sent on. */
type SentSteps = Readonly<Record<string, Pick<Run['steps'][string], 'sent'>>>;

/**
 * Whether a run passed its work on to another card (`StepRecord.sent` of a card node that filed a copy): its own success then releases no
 * waiter; the card it filed is judged instead. A run whose node started runs is not: those runs are its work (`cardWork`), judged beside
 * it. A card node that sent the run's own card back passed nothing on: the card is judged by the runs that hold it.
 */
const sentCard = (run: Pick<WaitedRuns, 'steps' | 'from'>) =>
  Object.values(run.steps).some((s) => s.sent !== undefined && 'card' in s.sent && s.sent.card !== run.from?.inbox);

/** The names of the cards the inbox folder holds, from its entries. @param files The inbox folder's entries. */
export const inboxNamesOf = (files: readonly ReadFile[]) =>
  new Set(files.filter((f) => f.file.endsWith('.md')).map((f) => f.file.slice(0, -'.md'.length)));

/**
 * The cards a run passed its work on to: the card each workflow node of its steps filed (`StepRecord.sent`) and the card it was sent on as
 * (`resentCardName`), where the inbox has it.
 * @param inInbox The names of the cards the inbox holds.
 * @param run The run.
 */
export const onwardCards = (inInbox: ReadonlySet<string>, run: Pick<WaitedRuns, 'id' | 'steps' | 'from'>) => [
  ...Object.values(run.steps).flatMap((s) =>
    s.sent === undefined || !('card' in s.sent) || s.sent.card === run.from?.inbox ? [] : [s.sent.card],
  ),
  ...(inInbox.has(resentCardName(run.id)) ? [resentCardName(run.id)] : []),
];

/**
 * What the store says of a card a wait is on: whether it is known, each run of its work with whether it released its waiters, and the
 * cards they passed the work on to.
 * @param name The card's name.
 * @param own The runs of its work.
 * @param inInbox The names of the cards the inbox holds.
 * @param released Whether a run has succeeded or been released.
 */
export const cardLooked = Effect.fnUntraced(function* (
  name: string,
  own: readonly WaitedRuns[],
  inInbox: ReadonlySet<string>,
  released: RunReleased,
) {
  const ran: { id: string; released: boolean }[] = [];
  for (const run of own) ran.push({ id: run.id, released: !sentCard(run) && (yield* released(run.id)) });
  const onward = [...new Set(own.flatMap((run) => onwardCards(inInbox, run)))];
  return { known: inInbox.has(name) || own.length > 0, runs: ran, onward } satisfies CardLook;
});
