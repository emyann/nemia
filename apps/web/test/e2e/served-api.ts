/**
 * The api as the e2e serves it: its own entry (`apps/api/src/main.ts`, started `--no-tick`) once every list of runs is answered after one
 * pass of the run controller over the store (`runStatusesPassed`), which the api, ticking nothing here, would not take: the board's
 * lists read the status records the controller writes, and a page that plants a run or acts on one reads its list at once. The pass is the
 * harness's, as `apps/api/test/passed.ts` is for the api's tests; the api's own request path judges and writes nothing. The passes are
 * taken one at a time (`oneAtATime`), each list after a pass that started once it was asked, as the controller, their one writer, takes
 * them.
 */
import { Effect } from 'effect';
import { app, runtime } from '../../../api/src/app.ts';
import { Engine, runStatusesPassed } from '../../../api/src/store.ts';
import { oneAtATime } from './onePass.ts';

const passed = oneAtATime(() =>
  runtime.runPromise(
    Effect.gen(function* () {
      yield* runStatusesPassed(yield* Engine);
    }),
  ),
);

const fetched = app.fetch;
app.fetch = async (request, ...rest) => {
  const { pathname } = new URL(request.url);
  if (request.method === 'GET' && /\/runs\/?$/.test(pathname)) await passed();
  return fetched(request, ...rest);
};

await import('../../../api/src/main.ts');
