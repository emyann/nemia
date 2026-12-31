/**
 * The closeout of the step a check judges, on disk where the check reads it (`WF_CLOSEOUT`): a store, written only by the pass that files
 * the check (`fileCheck`). And a check's whole output, as files in the folder of the step handed it (`writeCheckOutputs`), written only by
 * the pass that files that step.
 */
import type { Closeout } from '../closeout/index.ts';
import type { Run } from '../record/record.ts';
import { checkCloseoutWritten, checkOutputWritten } from '../store-files/step-files.store.ts';
import { REFUSAL_FILE_BYTES, type KeptFile, type RefusalKept } from './check.ts';

/**
 * Write the closeout of the step a check judges where the check reads it (`WF_CLOSEOUT`): flat, as the harness returned it, the fields its
 * `output:` declares at the top level beside the four, so a check reads the names the agent's schema uses, and `artifacts` the paths of the
 * files it named, each a string. Returns the path.
 * @param home The store's root folder.
 * @param taskId The id of the check's task.
 * @param closeout The closeout of the step the check judges, as the harness returned it.
 */
export const writeCheckCloseout = (home: string, taskId: string, closeout: Closeout) => {
  const { output, ...four } = closeout;
  const flat = { ...four, artifacts: four.artifacts.map((file) => file.path), ...output };
  return checkCloseoutWritten(home, taskId, `${JSON.stringify(flat, null, 2)}\n`);
};

/** A stream of a check's task. */
type Stream = 'stdout' | 'stderr';

/**
 * Write both streams of a check as kept (`keptOutput`) into a step's files folder, and answer what the step is handed of them
 * (`RefusalKept`): each file, its lines and its cut; or, where a write throws, why, naming the check's task, so the step is filed all the
 * same with the tail alone.
 * @param home The store's root folder.
 * @param run The run.
 * @param step The name of the step handed them.
 * @param taskId The id of the check's task.
 * @param whole Each stream as kept, with its lines and whether it was cut.
 */
export const writeCheckOutputs = (
  home: string,
  run: Pick<Run, 'id'>,
  step: string,
  taskId: string,
  whole: Record<Stream, { text: string; lines: number; cut: boolean }>,
) => {
  try {
    const file = (stream: Stream) =>
      ({
        path: checkOutputWritten(home, run, step, taskId, stream, whole[stream].text),
        lines: whole[stream].lines,
        cut: whole[stream].cut,
      }) satisfies KeptFile;
    return { stdout: file('stdout'), stderr: file('stderr'), capBytes: REFUSAL_FILE_BYTES } satisfies RefusalKept as RefusalKept;
  } catch (err) {
    return {
      unwritten: `${err instanceof Error ? err.message : String(err)}; the check is task ${taskId}`,
    } satisfies RefusalKept as RefusalKept;
  }
};
