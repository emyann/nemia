/**
 * What a step's workspace needs besides itself, asked of the run's place (`beside`) as a session of the step is about to be filed, and
 * never before: the filing mounts what it answers (`src/filed/beside/`). A place that refused or was not heard answers words for the
 * run's log, and the filing waits for the next pass, which asks again: no answer is never read as a workspace that needs nothing.
 */
import fs from 'node:fs';
import { Effect } from 'effect';
import type { Beside } from '../../contracts/beside-mounts.contract.ts';
import { isCommandNode } from '../command-node/index.ts';
import type { Place } from '../place/place.store.ts';
import { isRepositoryRun, type Run } from '../record/record.ts';
import { isRemoteHarness, type StepSpec } from '../workflow.ts';

/**
 * What `step`'s workspace needs besides itself (`{ beside }`), or why the place did not say (`{ unheard }`), in words for the run's log.
 * Nothing, and nothing asked, for a run in no repository, a step on a remote agent, whose process is no process of ours, a command
 * node, which starts no session, and a workspace that is gone from the disk: asked, the place would refuse it on every pass, where a
 * session filed in it ends saying so.
 * @param run The run.
 * @param step The step about to be filed.
 * @param workspace The step's workspace, absolute.
 * @param place The run's place, asked off the event loop.
 */
export const besideOf = Effect.fn('besideOf')(function* (run: Run, step: StepSpec, workspace: string, place: Place) {
  const none: readonly Beside[] = [];
  if (!isRepositoryRun(run) || isRemoteHarness(step.harness) || isCommandNode(step) || !fs.existsSync(workspace)) return { beside: none };
  const outcome = yield* place.ask('beside', { workspace });
  if ('answer' in outcome) return { beside: outcome.answer.beside };
  const said = 'refused' in outcome ? `the place refused: ${outcome.refused}` : `the place's beside was not heard: ${outcome.unread.said}`;
  return {
    unheard: `${step.name}: not filed — what its workspace needs besides itself is not known, ${said}; asked again on the next pass`,
  };
});
