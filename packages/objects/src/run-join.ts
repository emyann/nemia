/**
 * A join as a run serves it: on its own step (`RunStepStatus.join`), each part with its run, and on the run that waits at it
 * (`RunStatus.joining`), the parts that need a person alone.
 */
import { Schema } from 'effect';
import { Blocker } from './remedy.ts';
import { PART_ON, PART_STANDINGS, RUN_STATES } from './words.ts';

const List = <S extends Schema.Top>(item: S) => Schema.mutable(Schema.Array(item));
const Strings = List(Schema.String);
const NullString = Schema.NullOr(Schema.String);

/**
 * How far a join is, in the words a person reads everywhere: `3 of 5 done`, `4 of 5 done, 1 released`, and `no part` where its split
 * started none.
 * @param standing The parts done, released and in all.
 */
export const joinCountWords = (standing: { readonly done: number; readonly released: number; readonly of: number }) => {
  if (standing.of === 0) return 'no part';
  return `${standing.done} of ${standing.of} done${standing.released > 0 ? `, ${standing.released} released` : ''}`;
};

/** How far a join is: the parts done, released and in all, and the line that says it. */
const joinCounts = {
  done: Schema.Finite.annotate({ description: 'How many of its parts succeeded.' }),
  released: Schema.Finite.annotate({ description: 'How many of its parts a person released, having not succeeded.' }),
  of: Schema.Finite.annotate({ description: 'How many parts its split started.' }),
  words: Schema.String.annotate({
    description: 'How far the join is, in words: 3 of 5 done, then each part it asks a person about, then each that asks a person itself.',
  }),
};

/** A join as its step serves it (`RunStepStatus.join`): the split it waits for, how far it is, and each part. */
export const RunStepJoin = Schema.Struct({
  split: Schema.String.annotate({ description: 'The step whose runs the join waits for.' }),
  ...joinCounts,
  parts: List(
    Schema.Struct({
      part: Schema.String.annotate({ description: 'The name of the part of the list.' }),
      run: Schema.String.annotate({ description: 'The id of the run started for that part.' }),
      standing: Schema.Literals(PART_STANDINGS).annotate({
        description:
          'Where the part stands for the join: succeeded, released (by a person), waiting, failed, cancelled or missing (the store has no such run).',
      }),
      state: Schema.NullOr(Schema.Literals(RUN_STATES)).annotate({
        description: "The state of the part's own run in the list of runs; null where none is recorded.",
      }),
      needs: NullString.annotate({ description: "What the part's own run asks of a person, in words; null where it asks nothing." }),
      needsYou: Schema.Boolean.annotate({
        description:
          'Whether the part needs a person: the join asks about it, as it failed, was called off or is missing, or its own run waits on a person.',
      }),
      on: Schema.NullOr(Schema.Literals(PART_ON)).annotate({
        description:
          "What the part's own run is on, as the join last read it: work while a session or a check's command of it runs on this machine, condition once all that is left of what it has started is a condition another writes; null for anything else.",
      }),
      blocker: Schema.optionalKey(Blocker),
    }),
  ).annotate({
    description:
      'Each part, in the order of the split, as the join last read it, with its blocker where the join asks a person about it; absent for every other part, one whose own run asks among them.',
  }),
  passedAt: NullString.annotate({ description: 'When the join passed, ISO; null while it waits. No part changes it afterwards.' }),
}).annotate({ identifier: 'RunStepJoin' });
export type RunStepJoin = typeof RunStepJoin.Type;

/** The join a run waits at (`RunStatus.joining`): how far it is, and the parts that need a person, apart. */
export const RunJoining = Schema.Struct({
  step: Schema.String.annotate({ description: 'The join.' }),
  ...joinCounts,
  stopped: Strings.annotate({
    description: 'The runs of the parts the join asks a person about: each failed, was called off or is missing, and nobody released it.',
  }),
  asking: Strings.annotate({ description: 'The runs of the parts that wait on a person on their own account.' }),
}).annotate({ identifier: 'RunJoining' });
export type RunJoining = typeof RunJoining.Type;

/** The join a run waits at, as its status holds it: null where none waits, absent on a status written before runs had joins. */
export const JoiningHeld = Schema.optionalKey(
  Schema.NullOr(RunJoining).annotate({
    description:
      'The join the run waits at for the runs its split started: how far it is, and which of them need a person; null where none waits, absent on a status written before runs had joins.',
  }),
);
