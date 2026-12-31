/**
 * Whether a try may still be asked of a run whose folders went (`foldersGone`), proved by `contracts/retry-folders.contract.ts`. Pure.
 */
import type { FoldersGoneOf } from '../../contracts/retry-folders.contract.ts';
import type { Run } from '../record/record.ts';

/**
 * Whether the transcript of the session of `task` was let go, so no try continues it. Pure.
 * @param run The run, with what was let go of it.
 * @param task The task whose session a try would continue, or null for none.
 */
export const transcriptGone = (run: Pick<Run, 'letGo'>, task: string | null | undefined) =>
  task != null && (run.letGo?.tasks.includes(task) ?? false);

/**
 * What a try is refused for of a run whose folders went, or null where it may be asked. Pure.
 * @param facts The way the try is asked, and whether the run's work folders and the transcript of the step's session are gone.
 */
export const foldersGone: FoldersGoneOf = (facts) => 
  facts.workGone ? 'WorkGone' : facts.mode === 'continue' && facts.transcriptGone ? 'TranscriptGone' : null;
