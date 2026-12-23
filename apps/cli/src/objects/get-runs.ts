/**
 * What `nemia get runs` prints beside the server's table of the runs, of what is no run: the pause first (`GET /api/pause`,
 * `pausedLines`), and after the table how old what it shows of where the result branches stand is, where the server says so
 * (`Daemon.branchesLine`), a line per schedule of each factory (`GET /api/namespaces/<factory>/schedules`, `scheduleLines`) and the
 * daemon's line last, the server's own (`GET /api/daemon`). One run named is read as its object and printed a step a line (`oneRun`),
 * under any context, or asked for some of its keys alone (`runKeys`).
 */
import { Effect } from 'effect';
import { type Table, type TableAsked, tableLines, wholeOf } from 'objects';
import { asked, everyPage, type ObjectsClient, pageOf } from '../objects.ts';
import { runLines } from '../reads/run-lines.ts';
import { pausedLines, scheduleLines } from '../reads/standing.ts';

/** The store's pause, the part of the pause read the board and `get runs` show. */
const pausedOf = (client: ObjectsClient) =>
  client.server
    .paused({ query: {} })
    .pipe(Effect.flatMap(({ paused }) => (paused === undefined ? Effect.die('the api answered no pause') : Effect.succeed(paused))));

/** The daemon, the part of the daemon read `get runs` shows: its lease line and how old the result branches are. */
const daemonOf = (client: ObjectsClient) =>
  client.server
    .daemon({ query: {} })
    .pipe(Effect.flatMap(({ daemon }) => (daemon === undefined ? Effect.die('the api answered no daemon') : Effect.succeed(daemon))));

/** What `nemia get runs` says beside the runs: the pause, each factory's schedules, and the daemon. */
const standing = (client: ObjectsClient) =>
  Effect.all(
    {
      paused: pausedOf(client),
      daemon: daemonOf(client),
      factories: pageOf(everyPage((page) => client.factories.listAll({ query: page }))),
    },
    { concurrency: 'unbounded' },
  ).pipe(
    Effect.flatMap(({ paused, daemon, factories }) =>
      Effect.forEach(
        factories.items,
        ({ metadata: { name } }) =>
          pageOf(everyPage((page) => client.schedules.list({ params: { namespace: name }, query: page }))).pipe(
            Effect.map((listed) => ({ factory: name, schedules: listed.items })),
          ),
        { concurrency: 'unbounded' },
      ).pipe(Effect.map((schedules) => ({ paused, daemon, schedules }))),
    ),
  );

/**
 * `nemia get runs <run>`: the pause first, the run's lines off its object (`GET /api/runs/:name`, `runLines`), how old where the
 * branches stand is and the daemon's line, under any context; a run the api cannot judge is its refusal, in its words.
 * @param name The run's id.
 * @param how The columns the person asked, `-o wide`, `--show-labels` and `-L`.
 * @param env The environment read for the context in use, the store and the token.
 */
export async function oneRun(name: string, how: TableAsked, env: NodeJS.ProcessEnv = process.env) {
  const [run, around] = await Promise.all([
    asked('get', (client) => client.runs.show({ params: { name }, query: {} }).pipe(Effect.map(wholeOf)), env),
    asked('get', (client) => Effect.all({ paused: pausedOf(client), daemon: daemonOf(client) }, { concurrency: 'unbounded' }), env),
  ]);
  for (const line of [
    ...pausedLines(around.paused, new Date()),
    ...runLines(run, how),
    ...(around.daemon.branchesLine ? [around.daemon.branchesLine] : []),
    around.daemon.line,
  ])
    process.stdout.write(`${line}\n`);
  return 0;
}

/**
 * What the api answers of the run `name` asked for `keys` alone (`?keys=`, its `PartialAnswer`), in its namespace where one is named.
 * @param name The run's id.
 * @param keys The keys asked, comma-separated, as `--keys` was given them.
 * @param namespace The namespace `-n` names, none for the run's own wherever it is.
 */
export const runKeys = (name: string, keys: string, namespace: string | undefined) =>
  asked('get', (client) =>
    namespace === undefined
      ? client.runs.show({ params: { name }, query: { keys } })
      : client.runs.get({ params: { namespace, name }, query: { keys } }),
  );

/**
 * Prints the runs' table with the pause before it and the branches, schedules and daemon lines after it; answers 0.
 * @param table The runs the api answered, as its table.
 * @param how The columns the person asked, `-o wide`, `--show-labels` and `-L`.
 * @param selector The label selectors typed with `-l`, named where no run matches.
 * @param env The environment read for the context in use, the store and the token.
 */
export async function runsPrinted(table: Table, how: TableAsked, selector: readonly string[], env: NodeJS.ProcessEnv = process.env) {
  const around = await asked('get', standing, env);
  const lines = tableLines(table, how);
  const none = selector.length
    ? `no run matches -l ${selector.join(' -l ')} — see them all with nemia get runs --show-labels`
    : 'no run yet — start one with nemia start';
  const now = Date.now();
  for (const line of [
    ...pausedLines(around.paused, new Date(now)),
    ...(lines.length ? lines : [none]),
    ...(around.daemon.branchesLine ? [around.daemon.branchesLine] : []),
    ...scheduleLines(around.schedules, now),
    around.daemon.line,
  ])
    process.stdout.write(`${line}\n`);
  return 0;
}
