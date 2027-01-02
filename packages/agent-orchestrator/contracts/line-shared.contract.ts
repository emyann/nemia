/**
 * Whether another command runs in the workspace a step would continue in after a command (agent-orchestrator,
 * src/workspace/workspace.ts, `lineShared`). A command stands in the workspace of the step before it, so two commands after one step stand
 * in one workspace, and the step after each would work there beside the other. The step is handed `line`: the command it follows and the
 * steps whose workspace that command stood in, back to the one that was given it. It continues there where the line is its own, and is
 * cut a workspace from it where another command follows a step of the line.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A step of the workflow as the line is read: its name, the steps it waits on, and whether it is a command. */
export type LineStep = { readonly name: string; readonly after: readonly string[]; readonly command: boolean };

/** Whether a step is a command outside the line that waits on a step of it. */
const beside = (s: LineStep, line: readonly string[]) => s.command && !line.includes(s.name) && s.after.some((a) => line.includes(a));

const lineSharedSpec = spec<(line: readonly string[], steps: readonly LineStep[]) => boolean>({
  ensures: {
    sharedWithACommandBeside: {
      description: 'A line is shared where a command outside it waits on a step of it: two steps never work in one workspace at once',
      condition: ({ input: [line, steps], output }) => output || !steps.some((s) => beside(s, line)),
    },
    ownOtherwise: {
      description: 'A line no command outside it waits on is its own, and the step after it continues there',
      condition: ({ input: [line, steps], output }) => !output || steps.some((s) => beside(s, line)),
    },
  },
});

/** `lineShared`'s type, which `src/workspace/workspace.ts` takes. */
export type LineShared = Implementation<typeof lineSharedSpec>;
