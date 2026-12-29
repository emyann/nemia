/**
 * The factory a run is of (`runFactoryOf`), which a request that names the run alone is judged in: asked by the wrapper that judges a call
 * (`grantJudged`, objects/answer-bound.ts) and by the review of one (`auth.canI`, auth/auth.ts), so both judge it the same.
 */
import { Effect } from 'effect';
import { runFound, type ProposalCaller } from 'agent-orchestrator';
import { DEFAULT_NAMESPACE, OWNER_USER } from 'objects';

/**
 * The factory of the run `run` as `caller` is judged in it: its own run's off its token, and any other's read through the Run door. Null
 * with no read where no run is named, and for the owner, whom no factory bounds; null where the store holds no such run.
 * @param run The run a request names alone (`runNamedAlone`, grant.ts), or null where it names none.
 * @param caller Who calls.
 */
export const runFactoryOf = Effect.fnUntraced(function* (run: string | null, caller: ProposalCaller) {
  if (run === null || (caller.kind === 'user' && caller.name === OWNER_USER)) return null;
  if (caller.kind === 'agent' && caller.run === run) return caller.factory;
  const found = yield* runFound(run);
  return found === undefined ? null : (found.factory ?? DEFAULT_NAMESPACE);
});
