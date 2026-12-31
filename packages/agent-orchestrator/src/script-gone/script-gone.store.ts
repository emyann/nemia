/**
 * Whether the scripts a step is filed to run are in the folders it is told, asked as a check, a command node or a script condition is
 * filed. Only where one is missing is what brings the step looked for, to name it, through a service (`StepBringer`) and not an import:
 * add-ons are packaging, which the run engine imports none of (`docs/architecture.md`, rule 6), so whoever composes a program gives it.
 * It reads the frozen folders, and writes nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Context, Effect } from 'effect';
import type { StoreRoot } from '../config/root.store.ts';
import { WORKFLOW_FILES } from '../filed/filed.ts';
import type { Run } from '../record/record.ts';
import type { stepFilesAt } from '../store-files/paths.store.ts';
import { sayingOnFailure, scriptGoneWords, scriptsNamed, type Brought, type ScriptNamed } from './script-gone.ts';

/** What brings the step `step` into the workflow `workflow` of the factory `factory`, undefined for the default one. */
export type StepBrought = (factory: string | undefined, workflow: string, step: string) => Effect.Effect<Brought, never, StoreRoot>;

/** What a missing script's sentence asks the step's add-on of: `unknown` of every step, for a program composed without one. */
export const StepBringer = Context.Reference<StepBrought>('agent-orchestrator/StepBringer', {
  defaultValue: () => () => Effect.succeed('unknown'),
});

/** The run a step is of, by what names its workflow and its factory. */
type RunOf = Pick<Run, 'workflowDir' | 'factory'>;

/**
 * The sentence that says which of the files `named` are not in the step's folders, or undefined where each is.
 * @param run The run, by its workflow's folder and its factory.
 * @param step The step's name.
 * @param named The files the step is to run.
 * @param folders The step's two folders (`stepFilesAt`).
 */
export const scriptGone = Effect.fn('scriptGone')(function* (
  run: RunOf,
  step: string,
  named: readonly ScriptNamed[],
  folders: ReturnType<typeof stepFilesAt>,
) {
  const missing = named.filter(({ variable, file }) => {
    const folder = variable === WORKFLOW_FILES ? folders.workflowFiles : folders.carriedFiles;
    return folder === undefined || !fs.existsSync(path.join(folder, file));
  });
  if (missing.length === 0) return undefined;
  return scriptGoneWords(step, missing, yield* (yield* StepBringer)(run.factory, path.basename(run.workflowDir), step));
});

/**
 * The shell line a step is filed to run: `line` as it is where every script it names is there, else one that says which is missing when
 * it fails (`sayingOnFailure`).
 * @param run The run, by its workflow's folder and its factory.
 * @param step The step's name.
 * @param line The shell line the run froze.
 * @param folders The step's two folders (`stepFilesAt`).
 */
export const lineSaid = Effect.fn('lineSaid')(function* (run: RunOf, step: string, line: string, folders: ReturnType<typeof stepFilesAt>) {
  const gone = yield* scriptGone(run, step, scriptsNamed(line), folders);
  return gone === undefined ? line : sayingOnFailure(line, gone);
});
