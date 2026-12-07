/**
 * The run controller's pass a test takes before the runs' lists are read, since a test's api runs none: the runs' lists answer from the
 * status records the controller writes (`runStatusesPassed`), and a test plants runs by writing their records. Installed as this module
 * loads, after the harness, on the app every test imports (`app`) and on each `appOver` makes (`passing`): a request for a list of runs,
 * or the MCP port, which reads one, is answered once every run the store holds has been judged and recorded as the controller would,
 * and the app's cache has read them. A test whose app is its own (`appOf`) takes the pass itself (`passed`). The product's own request
 * path judges and writes nothing.
 */
import { Effect } from 'effect';
import { runStatusesPassed } from 'agent-orchestrator';
import type { Hono } from 'hono';
import { app, runtime } from '../src/app.ts';
import type { ApiEnv, ApiRuntime } from '../src/layer.ts';
import { Engine } from '../src/store.ts';

/**
 * Whether a request reads what the status records answer: the runs' list (a GET of a path that ends in `/runs`), the cards' list or one
 * card (a GET of `/cards` or `/cards/<name>`), whose state is its run's recorded phase, or any call of the MCP port.
 */
const readsRuns = (request: Request) => {
  const { pathname } = new URL(request.url);
  return (
    (request.method === 'GET' && /\/(runs|cards(\/[^/]+)?)\/?$/.test(pathname)) ||
    pathname.startsWith('/mcp') ||
    pathname.startsWith('/api/mcp')
  );
};

/**
 * The controller's pass over `runtime`'s store, taken now: every run judged and recorded, the app's cache brought up to them. A test
 * that changes a run while a list is watched takes it to have the change recorded.
 * @param runtime The runtime of the app the test asks.
 */
export const passed = (runtime: ApiRuntime) =>
  runtime.runPromise(
    Effect.gen(function* () {
      yield* runStatusesPassed(yield* Engine);
    }),
  );

/**
 * `app` answering a request for a list of runs only after the pass over `runtime`, the app's own: the app, as given.
 * @param app The app a test asks.
 * @param runtime The runtime the app's handlers run on, whose cache the pass brings up to date.
 */
export const passing = (app: Hono<ApiEnv>, runtime: ApiRuntime) => {
  const fetched = app.fetch;
  app.fetch = async (request, ...rest) => {
    if (readsRuns(request)) await passed(runtime);
    return fetched(request, ...rest);
  };
  return app;
};

passing(app, runtime);
