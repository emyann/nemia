/**
 * Which lifecycle events of a run a pass writes (agent-orchestrator, src/run-events/run-events.ts), and what the run's row of
 * `run_events` keeps of them after: pure, and asked inside the one transaction that writes the lines and the row, before the pass files
 * anything, so a process killed at any point neither loses an occurrence nor says it twice.
 *
 * A fact is one occurrence the run's record and its status show now, by a key that names it alone. One that happened stays shown for
 * ever (a step's second try started): it is written once, its key kept in `said`. One that stands (the run failed, a step waits on a
 * person) is shown while it is so: it is written when it begins to stand, and again only once a pass has read it no longer standing.
 *
 * A run with no row (`null`) was made before this store told events, or came from another store: what its first pass reads already
 * happened, so it writes none of it and keeps it all as told. The same holds, event by event, of one the row does not name in `tells`:
 * an event a later release adds is told of a run only after the pass that first knew it.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** One occurrence the run shows now: the key that names it alone, the event it is, and whether it stands or happened once. */
export type RunFact = { readonly key: string; readonly event: string; readonly standing: boolean };

/** What a run's row keeps: the events told of it, the keys of what happened, and the keys of what stood when it was last read. */
export type RunTold = { readonly tells: readonly string[]; readonly said: readonly string[]; readonly standing: readonly string[] };

/** What a pass writes: the facts whose lines are due, and the run's row after them. */
export type RunEventsDecided = { readonly write: readonly RunFact[]; readonly told: RunTold };

/** Whether no two facts share a key. */
const distinctFacts = (facts: readonly RunFact[]) => facts.every((f, i) => facts.slice(0, i).every((g) => g.key !== f.key));

/** Whether the row says `fact` was told before: its key among what happened, or among what stood. */
const toldBefore = (told: RunTold, fact: RunFact) => (fact.standing ? told.standing.includes(fact.key) : told.said.includes(fact.key));

/** Whether `fact` is one of `facts`, by its key. */
const among = (facts: readonly RunFact[], fact: RunFact) => facts.some((f) => f.key === fact.key);

const keysKeptSpec = spec<(held: readonly string[], shown: readonly string[]) => readonly string[]>({
  ensures: {
    eachHeldIsKept: {
      description: 'Every key held is kept',
      condition: ({ input: [held], output }) => held.every((k) => output.includes(k)),
    },
    eachShownIsKept: {
      description: 'Every key shown now is kept',
      condition: ({ input: [, shown], output }) => shown.every((k) => output.includes(k)),
    },
    nothingElseIsKept: {
      description: 'No key is kept that was neither held nor shown',
      condition: ({ input: [held, shown], output }) => output.every((k) => held.includes(k) || shown.includes(k)),
    },
  },
});

/** `keysKept`'s type, which `src/run-events/run-events.ts` takes: what `runEventsDue`'s laws of the keys kept lean on. */
export type KeysKept = Implementation<typeof keysKeptSpec>;

const runEventsDueSpec = spec<(known: readonly string[], told: RunTold | null, facts: readonly RunFact[]) => RunEventsDecided>({
  requires: ({ input: [known, , facts] }) => distinctFacts(facts) && facts.every((f) => known.includes(f.event)),
  ensures: {
    aRunNeverToldWritesNothing: {
      description: 'A run with no row, made before events were told, writes no event for what already happened',
      condition: ({ input: [, told], output }) => told !== null || output.write.length === 0,
    },
    anEventNewToTheRunWritesNothing: {
      description: 'An event the row does not name, added by a later release, is not written for what already happened',
      condition: ({ input: [, told], output }) => told === null || output.write.every((w) => told.tells.includes(w.event)),
    },
    aNewOccurrenceIsWritten: {
      description: 'An occurrence of an event told of the run is written where the row does not hold it',
      condition: ({ input: [, told, facts], output }) =>
        told === null || facts.every((f) => !told.tells.includes(f.event) || toldBefore(told, f) || among(output.write, f)),
    },
    aToldOccurrenceIsNotWrittenAgain: {
      description: 'An occurrence the row holds is not written again',
      condition: ({ input: [, told], output }) => told === null || output.write.every((w) => !toldBefore(told, w)),
    },
    onlyWhatIsShownIsWritten: {
      description: 'Only an occurrence the run shows now is written, as the event it is',
      condition: ({ input: [, , facts], output }) =>
        output.write.every((w) => facts.some((f) => f.key === w.key && f.event === w.event && f.standing === w.standing)),
    },
    eachIsWrittenOnce: {
      description: 'No occurrence is written twice by one pass',
      condition: ({ output }) => distinctFacts(output.write),
    },
    whatHappenedIsKept: {
      description: 'The row keeps every key it held of what happened, and gains the key of each that is shown now',
      condition: ({ input: [, told, facts], output }) =>
        (told === null || told.said.every((k) => output.told.said.includes(k))) &&
        facts.every((f) => f.standing || output.told.said.includes(f.key)),
    },
    nothingElseIsSaidToHaveHappened: {
      description: 'The row keeps no key of what happened that it did not hold and the run does not show',
      condition: ({ input: [, told, facts], output }) =>
        output.told.said.every((k) => (told !== null && told.said.includes(k)) || facts.some((f) => !f.standing && f.key === k)),
    },
    whatStandsIsKept: {
      description: 'The row keeps the key of each occurrence that stands now',
      condition: ({ input: [, , facts], output }) => facts.every((f) => !f.standing || output.told.standing.includes(f.key)),
    },
    whatNoLongerStandsIsDropped: {
      description: 'The row drops the key of what no longer stands, so that it is written again if it comes back',
      condition: ({ input: [, , facts], output }) => output.told.standing.every((k) => facts.some((f) => f.standing && f.key === k)),
    },
    everyKnownEventIsToldFromNow: {
      description: 'After the pass, the events told of the run are those this release knows',
      condition: ({ input: [known], output }) =>
        known.every((e) => output.told.tells.includes(e)) && output.told.tells.every((e) => known.includes(e)),
    },
  },
});

/** `runEventsDue`'s type, which `src/run-events/run-events.ts` takes. */
export type RunEventsDue = Implementation<typeof runEventsDueSpec>;
