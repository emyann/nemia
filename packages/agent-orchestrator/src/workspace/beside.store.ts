/**
 * What a step's workspace needs besides itself, asked of the run's place (`beside`) as a session of the step, or a command beside it (a
 * check, a command node, a script condition), is about to be filed, and never before: the filing mounts what it answers
 * (`src/filed/beside/`). A place that refused or was not heard answers words for the run's log, and the filing waits for the next pass,
 * which asks again: no answer is never read as a workspace that needs nothing.
 */
import fs from 'node:fs';
import { Effect } from 'effect';
import type { Beside } from '../../contracts/beside-mounts.contract.ts';
import { PlaceService, type Place } from '../place/place.store.ts';
import { isRepositoryRun, type Run } from '../record/record.ts';
import { isRemoteHarness, type StepSpec } from '../workflow.ts';
import { cutForRun } from './workspace.ts';

/** What is asked about: a step by its name, and the harness its session runs on where it is a session's filing. */
type Placed = Pick<StepSpec, 'name' | 'harness'>;

/**
 * What `step`'s workspace needs besides itself (`{ beside }`), or why the place did not say (`{ unheard }`), in words for the run's log.
 * Nothing, and nothing asked, for a run in no repository, a session on a remote agent, whose process is no process of ours, and a
 * workspace that is gone from the disk: asked, the place would refuse it on every pass, where a session filed in it ends saying so.
 * @param run The run.
 * @param step The step about to be filed, by its name and its session's harness; a command beside it by its name alone, since it runs here.
 * @param workspace The step's workspace, absolute.
 * @param place The run's place, asked off the event loop.
 */
const besideOf = Effect.fn('besideOf')(function* (run: Run, step: Placed, workspace: string, place: Place) {
  const none: readonly Beside[] = [];
  if (!isRepositoryRun(run) || isRemoteHarness(step.harness) || !fs.existsSync(workspace)) return { beside: none };
  const outcome = yield* place.ask('beside', { workspace, run: cutForRun(run, workspace) });
  if ('answer' in outcome) return { beside: outcome.answer.beside };
  const said = 'refused' in outcome ? `the place refused: ${outcome.refused}` : `the place's beside was not heard: ${outcome.unread.said}`;
  return {
    unheard: `${step.name}: not filed — what its workspace needs besides itself is not known, ${said}; asked again on the next pass`,
  };
});

/**
 * What `step`'s workspace needs besides itself (`besideOf`), asked of the program's place before it is filed: undefined where the place did
 * not say, noted, and nothing is filed on this pass.
 * @param f The pass's filing: the run, and its notes, which an unheard answer is added to.
 * @param step The step about to be filed, as `besideOf` takes it.
 * @param workspace The step's workspace, absolute.
 */
export const besideHeard = Effect.fn('besideHeard')(function* (f: { run: Run; notes: string[] }, step: Placed, workspace: string) {
  const heard = yield* besideOf(f.run, step, workspace, yield* PlaceService);
  if ('beside' in heard) return heard.beside;
  f.notes.push(heard.unheard);
  return undefined;
});
