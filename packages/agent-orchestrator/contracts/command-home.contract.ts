/**
 * Whose workspace a node with no session of its own runs in (agent-orchestrator, src/workspace/workspace.ts, `commandHome`): a command
 * node and a wait node stand where the nearest step before them stood, and never where a person works. Handed the steps before the node
 * as the run's record has them, nearest first, it answers the name of that step. Null where none of them stood in a workspace of the
 * run's: a command is then cut one of its own, as a first session step is, and a wait node, which runs nothing, records none.
 *
 * In a repository run a workspace counts only with the branch it was cut on. A record with a workspace and no branch names the person's own
 * clone, which a wait node's record held before this contract: no command runs there, a run started before it included.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A step before the node, as its record says where it stood: null for what the record does not name. */
export type Stood = { readonly step: string; readonly workspace: string | null; readonly branch: string | null };

/** Whether a step stood in a workspace the run made: a folder of a folder run, or a workspace on a branch of the run's. */
const ofTheRun = (stood: Stood, repository: boolean) => stood.workspace !== null && (!repository || stood.branch !== null);

const commandHomeSpec = spec<(before: readonly Stood[], repository: boolean) => string | null>({
  ensures: {
    neverWhereAPersonWorks: {
      description: 'The workspace answered is one the run made: in a repository run, one with a branch of the run',
      condition: ({ input: [before, repository], output }) =>
        output === null || before.some((s) => s.step === output && ofTheRun(s, repository)),
    },
    ownOnlyWhereNoneStood: {
      description: 'No home is answered exactly where no step before the node stood in a workspace of the run',
      condition: ({ input: [before, repository], output }) => (output === null) === !before.some((s) => ofTheRun(s, repository)),
    },
    theNearest: {
      description: 'The home is the nearest step before the node that stood in a workspace of the run',
      condition: ({ input: [before, repository], output }) =>
        output === null || output === before.find((s) => ofTheRun(s, repository))?.step,
    },
  },
});

/** `commandHome`'s type, which `src/workspace/workspace.ts` takes. */
export type CommandHome = Implementation<typeof commandHomeSpec>;
