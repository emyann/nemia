/**
 * Whether the Run door hands back the run it kept for an id or reads the run's row again (agent-orchestrator, src/runs/kept-run.ts,
 * `keptRunOf`): a run composed from its row — its record, a person's markers, its asks and the words said to it — is kept by the
 * row's `stamp_revision`, which every write of any of those moves, and handed back while the row's stamp is the one it was kept at. A
 * cache of a pure read: nothing it answers is a source of truth, and a read that verifies (`WF_VERIFY_REST`) reads afresh.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What a read of one run knows before it reads the row's record. */
export type KeptRunInputs = {
  /** The stamp the door kept the run at, none where it keeps no run for the id. */
  readonly kept: number | undefined;
  /** The row's `stamp_revision` as the read selected it, none where the store has no row for the id. */
  readonly stamp: number | undefined;
  /** Whether the program verifies what memory answers (`WF_VERIFY_REST`). */
  readonly verify: boolean;
};

/** What the read does: hand back the kept run, or read the row's record and keep what it composes. */
export type KeptRunVerdict = 'kept' | 'read';

const keptRunSpec = spec<(inputs: KeptRunInputs) => KeptRunVerdict>({
  ensures: {
    nothingKeptIsRead: {
      description: 'An id the door keeps no run for is read from its row',
      condition: ({ input: [i], output }) => i.kept !== undefined || output === 'read',
    },
    movedStampIsRead: {
      description: 'A run whose row was written since it was kept, or whose row is gone, is read again',
      condition: ({ input: [i], output }) => i.stamp === i.kept || output === 'read',
    },
    verifyReadsAfresh: {
      description: 'A program that verifies what memory answers reads every run afresh',
      condition: ({ input: [i], output }) => !i.verify || output === 'read',
    },
    heldStampIsKept: {
      description: 'A run kept at the stamp its row still has is handed back, its record not parsed again',
      condition: ({ input: [i], output }) => i.verify || i.kept === undefined || i.stamp !== i.kept || output === 'kept',
    },
  },
});

export type KeptRunOf = Implementation<typeof keptRunSpec>;
