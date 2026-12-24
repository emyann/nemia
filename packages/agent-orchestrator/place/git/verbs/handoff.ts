/**
 * `handoff`: commit whatever a step left uncommitted in its workspace, so the workspace it hands on is the workspace it made; the tick
 * asks it of every finished step of a repository run. Takes `{ workspace, step, why }`, `why` added to the commit's message; answers
 * `{ commit }`, or `{ commit: null }` when nothing is uncommitted, so it may run on every pass. The repository's signing is
 * honoured and its hooks are not run, since the session may have written them: refuses, in git's words, when git will not commit — a
 * signature that failed, no repository there. A repository the step made or left inside its workspace is entered by none of it, and what
 * it holds uncommitted stays there; the commit it is at is recorded, as git records it.
 */
import { ENTERS_NONE, failedWords, git, isDirectory, nestedIn, refused } from '../git.ts';
import type { PlaceRequests } from '../../../src/place/place.ts';

/**
 * Everything changed in `workspace` staged, git entering no repository inside it: those its index records are left out, then recorded at
 * the commit each is at.
 */
function* staged(workspace: string) {
  const nested = yield* nestedIn(workspace);
  if (nested.length === 0) return void (yield* git(workspace, ['add', '-A']));
  yield* git(workspace, ['add', '-A', '--', '.', ...nested.map((file) => `:(exclude,literal)${file}`)]);
  yield* git(workspace, ['update-index', '--', ...nested]);
}

/** The verb's body. */
export function* handoff({ workspace, step, why }: PlaceRequests['handoff']) {
  if (!isDirectory(workspace)) return refused(`${workspace} is not a directory, so nothing of ${step} is there to hand off`);
  try {
    if (!(yield* git(workspace, ['status', '--porcelain', ENTERS_NONE]))) return { commit: null };
    yield* staged(workspace);
    yield* git(workspace, [
      '-c',
      'user.email=wf@local',
      '-c',
      'user.name=wf',
      'commit',
      '-m',
      `${step}: hand off what was left uncommitted${why}`,
    ]);
    return { commit: yield* git(workspace, ['rev-parse', 'HEAD']) };
  } catch (err) {
    return refused(failedWords(err));
  }
}
