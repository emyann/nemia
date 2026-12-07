/**
 * The api as the e2e serves it: its own entry (`apps/api/src/main.ts`, started `--no-tick`) once every list of runs is answered after one
 * pass of the run controller over the store (`runStatusesPassed`), which the api, ticking nothing here, would not take: the board's
 * lists read the status records the controller writes, and a page that plants a run or acts on one reads its list at once. The pass is the
 * harness's, as `apps/api/test/passed.ts` is for the api's tests; the api's own request path judges and writes nothing.
 */
import { Effect } from 'effect';
import { runStatusesPassed } from 'agent-orchestrator';
import { app, runtime } from '../../../api/src/app.ts';
import { Engine } from '../../../api/src/store.ts';

const fetched = app.fetch;
app.fetch = async (request, ...rest) => {
  const { pathname } = new URL(request.url);
  if (request.method === 'GET' && /\/runs\/?$/.test(pathname))
    await runtime.runPromise(
      Effect.gen(function* () {
        yield* runStatusesPassed(yield* Engine);
      }),
    );
  return fetched(request, ...rest);
};

await import('../../../api/src/main.ts');
