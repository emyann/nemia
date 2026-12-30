/**
 * Whether the scripts a step is filed to run are in the folders it is told, asked as a check, a command node or a script condition is
 * filed. Only where one is missing is the factory's add-on that brings the step looked for (`addOnInserting`), to name it. A verb: it
 * reads the frozen folders and the factory's add-ons.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { addOnInserting } from '../factory/applied/add-ons.verb.ts';
import { WORKFLOW_FILES } from '../filed/filed.ts';
import type { Run } from '../record/record.ts';
import type { stepFilesAt } from '../record/places.store.ts';
import { sayingOnFailure, scriptGoneWords, scriptsNamed, type ScriptNamed } from './script-gone.ts';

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
  return scriptGoneWords(step, missing, yield* addOnInserting(run.factory, path.basename(run.workflowDir), step));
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
