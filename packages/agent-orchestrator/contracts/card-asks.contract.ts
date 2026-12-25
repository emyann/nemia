/**
 * Which runs of a card's work wait on a person (agent-orchestrator, src/inbox/card-asks.ts, `cardAsks`), so that a card says which part to
 * go to, and not only that something waits. A run whose phase is `waiting` waits on a person: at a gate, on a question, or at a join that
 * asks what becomes of a stopped part (contracts/parts-joined.contract.ts). In that last case the run to go to is the part's own, which is
 * over and reads `failed` or `cancelled`, so it is named in place of the run that waits at the join. A part of which the store has no run
 * cannot be gone to: the run that waits at the join is named then, as any other. Each run is named once, in the order of the work.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import { waitsOnAPerson, type RunPhase } from 'objects';

/**
 * A run of a card's work: its id, the part of a split it was started for (null for none), its phase as last observed, whether the join of
 * a run of the work that waits on a person asks about it (`stopped`, off `RunJoining.stopped`), and whether what it asks itself is about
 * such a part, so that the part is named in its place (`stoodFor`).
 */
export type CardAsksRun = {
  readonly run: string;
  readonly part: string | null;
  readonly phase: RunPhase;
  readonly stopped: boolean;
  readonly stoodFor: boolean;
};

/** A run a card's reader is sent to, and the part it was started for, null for none. */
export type CardAsk = { readonly run: string; readonly part: string | null };

/** The run is where the person acts: a join asks about it, or it waits on them and no part stands for what it asks. */
const isNamed = (r: CardAsksRun) => r.stopped || (waitsOnAPerson(r.phase) && !r.stoodFor);

const cardAsksSpec = spec<(runs: readonly CardAsksRun[]) => readonly CardAsk[]>({
  ensures: {
    countsWhatWaitsOnAPerson: {
      description: 'A card names as many runs as wait on a person, a stopped part counted in place of the run whose join asks about it',
      condition: ({ input: [runs], output }) => output.length === runs.filter(isNamed).length,
    },
    namesEachInOrder: {
      description: 'A card names each such run with the part it was started for, in the order of the work, and no other',
      condition: ({ input: [runs], output }) => {
        const due = runs.filter(isNamed);
        return due.every((r, i) => output.at(i)?.run === r.run && output.at(i)?.part === r.part);
      },
    },
  },
});

/** `cardAsks`' type, which src/inbox/card-asks.ts takes: the runs of a card's work that wait on a person. */
export type CardAsksOf = Implementation<typeof cardAsksSpec>;
