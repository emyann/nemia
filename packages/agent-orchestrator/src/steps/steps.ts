/**
 * What is said of a run's steps without reading them: where they are read from (`stepsReadOf`, typed by
 * `contracts/frozen-steps.contract.ts`), and the refusal of a run whose steps do not read (`UnloadedFolder`): one that froze none whose
 * folder does not load, or one whose frozen steps do not read (`unreadSteps`); it stops that run alone, never the pass. The read itself
 * is a program (`stepsOf`, `steps.verb.ts`).
 */
import type { StepsReadOf } from '../../contracts/frozen-steps.contract.ts';
import { Invalid } from '../refusal/refusal.ts';
import type { Run } from '../record/record.ts';

/**
 * A run whose steps cannot be read: it froze none at `nemia start` and its workflow folder does not load (missing, unreadable, or
 * refused by the parser), it has filed and its record names none (`noFrozenSteps`), or the steps it names do not read
 * (`unreadSteps`). It stops that run alone, never the pass. Its message names the run, the load's own words (`why`), and the way on.
 */
export class UnloadedFolder extends Invalid {
  readonly why: string;
  /**
   * @param run The run, named by its id, and by its folder where that is what did not load.
   * @param field What of the served Run did not read: its `spec.workflowDir` (the folder does not load) or its `spec.steps`
   * (the frozen steps).
   * @param why The words of the load that failed.
   * @param message The whole message, where the way on is not to mend the folder.
   */
  constructor(run: Pick<Run, 'id' | 'workflowDir'>, field: 'spec.workflowDir' | 'spec.steps', why: string, message?: string) {
    super({
      details: { kind: 'Run', name: run.id, causes: [{ reason: 'FieldValueInvalid', field }] },
      message:
        message ??
        `run ${run.id}: it froze no workflow at nemia start, and its workflow folder, ${run.workflowDir}, does not load: ` +
          `${/[.!?]$/.test(why) ? why : `${why}.`} Mend the folder, and the next pass reads it; or nemia delete runs/${run.id}.`,
    });
    this.why = why;
  }
}

/**
 * The words of `err` when it is a run's steps that do not read, an unfrozen folder or the steps it froze (`UnloadedFolder`); undefined
 * for any other failure.
 * @param err The failure of a read of the run's steps.
 */
export const unloadedFolder = (err: unknown) => (err instanceof UnloadedFolder ? err.message : undefined);

/**
 * Where a run's steps are read from: its frozen steps where its record names them, the workflow's folder as it stands where it names
 * none and has filed nothing, and nowhere, refused, where it has filed and names none.
 * @param run Whether the record names frozen steps and whether any step of the run has filed.
 */
export const stepsReadOf: StepsReadOf = (run) => {
  if (run.frozen) return 'frozen';
  return run.filed ? 'refused' : 'folder';
};

/** What the refusal of a run whose frozen steps once read says of the way on: the run is kept, never removed, its record its history. */
const KEPT =
  'The run and its history are kept as they are, and it is not advanced: report these words to whoever maintains your nemia, and a release that reads it reads the run again.';

/**
 * The refusal of a run whose record names frozen steps that do not read: the `steps.json` under their digest is missing, unreadable, or
 * in a shape no release reads. Like a folder that does not load, it leaves that run out of a pass and stops no other. It says to keep the
 * run (`KEPT`), never to remove it: the steps read when the run was started.
 * @param run The run, named by its id.
 * @param hex The digest of the frozen steps its record names (`stepsFiles`).
 * @param why The words of the read that failed.
 */
export const unreadSteps = (run: Pick<Run, 'id' | 'workflowDir'>, hex: string, why: string) => {
  const said = `the steps it froze at nemia start, ${hex}, do not read: ${/[.!?]$/.test(why) ? why : `${why}.`}`;
  return new UnloadedFolder(run, 'spec.steps', said, `run ${run.id}: ${said} ${KEPT}`);
};

/**
 * The refusal of a run that has filed and names no frozen steps: none is read from the folder, which anybody may have edited since. Like
 * a folder that does not load, it leaves that run out of a pass and stops no other.
 * @param run The run, named by its id.
 */
export const noFrozenSteps = (run: Pick<Run, 'id' | 'workflowDir'>) =>
  new UnloadedFolder(
    run,
    'spec.steps',
    'it has filed, and its record names no frozen steps, so none can be read for it',
    `run ${run.id}: it has filed, and its record names no frozen steps, so none can be read for it. Remove the run, nemia delete runs/${run.id}, and start it again.`,
  );
