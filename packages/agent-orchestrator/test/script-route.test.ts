/**
 * A condition whose eval is a script (`route: { script: <path> }`), on the test engine: filed as a command task under its step's id, run
 * from the run's frozen workflow files with a request and an answer file in its environment, and read off its attempt — its exit and the
 * answer the runtime kept (`terminationMessage`) — as a route, or as the word its step reads instead.
 */
import { rewriteRun, runRecord, stepsRecorded } from '../testing.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { advanceRun, startRun, runWith as runEngine } from '../src/runner.ts';
import { main as cli } from '../src/cli/main.ts';
import { frozenDir } from '../src/store-files/paths.store.ts';
import { engineOf, over } from '../src/runtime-client.ts';
import { closeoutReader, taskPhasesRead } from '../src/views/views.verb.ts';
import { runWords } from '../src/route/routed/routed-words.ts';
import { listedWords, routedRows, routesSaid } from '../src/route/routed/routed-lines.ts';
import { staged } from './story.ts';
import type { Env } from '../src/config/config.store.ts';
import { typed } from './typed.ts';
import { COMMAND_WORDS } from 'objects';
import type { Place } from '../src/runner.ts';
import type { Engine } from '../src/cli/flags.ts';

const ROOT = scratch('wf-script-route-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_VERIFY_REST: '1',
  WF_MAX_CONCURRENT: undefined,
  WF_MAX_RUNS: undefined,
  WF_DEFAULT_FACTORY_STARTS: '1',
};
type Board = ReturnType<typeof stage.board>;
/**
 * A command line as a person types it: a verb the client holds (`objects`' `COMMAND_WORDS`) run on its entry's handler (`typed`), as the
 * api runs it; any other through this CLI's `cli`.
 */
const typedOrCli = (argv: string[], e?: Engine, _demand?: unknown, place?: Place, env?: Env) =>
  (COMMAND_WORDS.some((w) => w.name === argv[0] || w.name.startsWith(`${argv[0]} `))
    ? typed(argv, e, undefined, place, env)
    : cli(argv, e, undefined, place, env)) satisfies Promise<unknown>;
const stage = staged({ runWith: runEngine, main: typedOrCli, engineOf, env: ENV });

const SIGNED = { outcome: 'done', summary: 'the plan: a page', artifacts: [], needs: null };

/** plan, then the condition `pick` (a script over web and docs), then web and docs, each on its route. */
const folder = () => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  const write = (name: string, lines: string[]) =>
    fs.writeFileSync(
      path.join(dir, `${name}.md`),
      `---\nkind: ${lines.some((l) => l.startsWith('routes:')) ? 'condition' : 'step'}\n${['place: git', ...lines].join('\n')}\n---\n${name} it\n`,
    );
  write('plan', []);
  write('pick', ['after: plan', 'routes: { web: web, docs: docs }', 'route: { script: pick.ts }']);
  write('web', []);
  write('docs', []);
  fs.writeFileSync(path.join(dir, 'pick.ts'), "console.log('never run on the test engine');\n");
  return dir;
};

/** A run at its condition: plan signed off, `before` done, and the pass that files `pick` has run. */
async function atTheCondition(before: (id: string) => void = () => {}) {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, {});
  const b = stage.board();
  const { id } = await stage.runPlaced(startRun({ brief: 'route it', repo, workflowDir: folder() }));
  const tick = () => stage.runWith(b.e, advanceRun(runRecord(ROOT, id)));
  await tick();
  b.settle(`${id}-plan`, 'succeeded', SIGNED);
  before(id);
  await tick();
  return { id, b, tick };
}

/** Each step's word on a pass now, as the tick reads it (`runWords`, over the closeouts the pass reads). */
const wordsOf = async (b: Board, id: string) => {
  const run = runRecord(ROOT, id);
  const steps = stepsRecorded(ROOT, run);
  const { views, phaseOf } = await stage.runWith(b.e, taskPhasesRead(run).pipe(over(b.e)));
  return Object.fromEntries(runWords(steps, run, phaseOf, closeoutReader(views, run, steps)));
};

test("a script condition is filed as a command task from the frozen workflow files, told a check's names, its request and its answer", async () => {
  const { id, b } = await atTheCondition();
  const spec = b.specs.find((s) => s.id === `${id}-pick`);
  assert.ok(spec, 'the condition is filed under the id its step would get');
  assert.equal(spec.harness, 'command');
  const run = runRecord(ROOT, id);
  const config = spec.config as { command: string[]; env: Record<string, string>; terminationMessagePath: string };
  assert.equal(config.command[0], 'node');
  assert.ok(run.workflowFiles && config.command[1]?.endsWith(path.join(run.workflowFiles, 'pick.ts')), config.command[1]);
  assert.equal(config.env.WF_RUN, id);
  assert.equal(config.env.WF_STEP, 'pick');
  assert.ok(config.env.WF_WORKFLOW_FILES && config.command[1]?.startsWith(config.env.WF_WORKFLOW_FILES));
  assert.equal(config.terminationMessagePath, config.env.WF_ANSWER);
  assert.ok(path.isAbsolute(config.env.WF_ANSWER ?? ''));
  const request = JSON.parse(fs.readFileSync(config.env.WF_REQUEST ?? '', 'utf8'));
  assert.deepEqual([request.v, request.step, request.routes, Object.keys(request.closeouts)], [1, 'pick', ['web', 'docs'], ['plan']]);
  assert.ok(run.steps.plan?.workspace);
  assert.equal(spec.cwd, run.steps.plan.workspace, "its first parent's workspace");
  assert.equal(run.steps.pick?.taskId, `${id}-pick`);
});

test('a script condition whose script is not in the frozen workflow files is filed as a line that names it, and runs no program', async () => {
  const { id, b } = await atTheCondition((run) => {
    const frozen = frozenDir(ROOT, runRecord(ROOT, run).workflowFiles ?? assert.fail('the run froze its workflow'));
    fs.chmodSync(frozen, 0o755);
    fs.rmSync(path.join(frozen, 'pick.ts'));
  });
  const [shell, , line] = b.tasks.get(`${id}-pick`)?.spec.config?.command ?? assert.fail('the condition is filed');
  assert.equal(shell, 'sh');
  assert.ok(line?.includes('pick.ts') && line.includes('step pick'), line);
});

test('exit 0 with an answer naming a declared route takes it: the route is copied onto the record once, and its node is filed', async () => {
  const { id, b, tick } = await atTheCondition();
  b.end(`${id}-pick`, 'succeeded', { exitCode: 0, terminationMessage: '{"route":"web","why":"a page"}' });
  await tick();
  assert.deepEqual(runRecord(ROOT, id).steps.pick?.route, { route: 'web', try: 1, by: 'script' });
  assert.ok(b.filings.includes(`${id}-web`), 'the route taken is filed');
  assert.ok(!b.filings.includes(`${id}-docs`), 'the other is not');
  const kept = runRecord(ROOT, id).steps.pick?.route;
  await tick();
  assert.deepEqual(runRecord(ROOT, id).steps.pick?.route, kept, 'written once for the try');
  const words = await wordsOf(b, id);
  assert.deepEqual([words.pick, words.docs], ['unverified', 'skipped']);
  const { rows, routes } = await routingOf(b, id);
  assert.deepEqual(routes.get('pick'), { kind: 'took', route: 'web', by: 'script' });
  assert.equal(rows.get('pick'), undefined, 'its row says how its command ended, and nothing of the route');
});

const ENDS: [string, Record<string, unknown>, string][] = [
  ['exit 0 with no answer file reads unsigned', { exitCode: 0 }, 'unsigned'],
  ['exit 0 with an answer naming an undeclared route reads unsigned', { exitCode: 0, terminationMessage: '{"route":"api"}' }, 'unsigned'],
  ['exit 0 with an answer that is not one reads unsigned', { exitCode: 0, terminationMessage: '{"route":"web","unsure":"x"}' }, 'unsigned'],
  ['exit 0 with an unsure answer reads blocked', { exitCode: 0, terminationMessage: '{"unsure":"half web, half docs"}' }, 'blocked'],
  ['exit 1 reads failed, whatever it answered', { exitCode: 1, terminationMessage: '{"route":"web"}' }, 'failed'],
];

for (const [name, end, word] of ENDS)
  test(`a script condition: ${name}, and nothing after it is filed`, async () => {
    const { id, b, tick } = await atTheCondition();
    b.end(`${id}-pick`, end.exitCode === 0 ? 'succeeded' : 'failed', end);
    await tick();
    assert.equal(runRecord(ROOT, id).steps.pick?.route, undefined, 'no route on the record');
    assert.ok(!b.filings.some((f) => f === `${id}-web` || f === `${id}-docs`));
    assert.equal((await wordsOf(b, id)).pick, word);
  });

/** The routed row of each step on a pass now, as `nemia get runs` lays it, and its route as data, over the closeouts the tick reads. */
const routingOf = async (b: Board, id: string) => {
  const run = runRecord(ROOT, id);
  const steps = stepsRecorded(ROOT, run);
  const { views, phaseOf } = await stage.runWith(b.e, taskPhasesRead(run).pipe(over(b.e)));
  const signedOff = closeoutReader(views, run, steps);
  const read = { steps, run, phaseOf, signedOff, asked: () => false, verdictOf: () => undefined, spendOf: () => undefined };
  const input = { steps, run, closeoutOf: signedOff };
  return { rows: routedRows(input, listedWords(read)), routes: routesSaid(input, listedWords(read)) };
};

test('an unsure script reads blocked and offers nemia route; the route a person gives files its node, and the run goes on', async () => {
  const { id, b, tick } = await atTheCondition();
  b.end(`${id}-pick`, 'succeeded', { exitCode: 0, terminationMessage: '{"unsure":"half web, half docs"}' });
  await tick();
  assert.equal((await wordsOf(b, id)).pick, 'blocked');
  const blocked = (await routingOf(b, id)).rows.get('pick');
  assert.ok(blocked && 'note' in blocked && blocked.note?.includes(`nemia route ${id} pick <web|docs>`), JSON.stringify(blocked));
  await stage.main(['route', id, 'pick', 'web']);
  await tick();
  assert.ok(b.filings.includes(`${id}-web`), "the person's route is filed");
  assert.ok(!b.filings.includes(`${id}-docs`));
  const words = await wordsOf(b, id);
  assert.deepEqual([words.pick, words.docs], ['unverified', 'skipped']);
  assert.notEqual(words.web, 'unreachable');
  const { rows, routes } = await routingOf(b, id);
  assert.deepEqual(routes.get('pick'), { kind: 'took', route: 'web', by: 'person' });
  const routed = rows.get('pick');
  assert.ok(routed && 'message' in routed && routed.message === 'routed: web', JSON.stringify(routed));
  assert.equal(routed.note, undefined, 'no route offered once a node after it is filed');
});

test('a script that never exited (stopped) reads stopped, and routes nothing', async () => {
  const { id, b, tick } = await atTheCondition();
  b.end(`${id}-pick`, 'stopped', { terminationMessage: '{"route":"web"}' });
  await tick();
  assert.equal(runRecord(ROOT, id).steps.pick?.route, undefined);
  assert.equal((await wordsOf(b, id)).pick, 'stopped');
});

test('a restart adopts the task a pass filed and never recorded, by its id, and files it no second time', async () => {
  const { id, b, tick } = await atTheCondition();
  const run = runRecord(ROOT, id);
  delete run.steps.pick;
  rewriteRun(ROOT, run);
  assert.equal(runRecord(ROOT, id).steps.pick?.taskId, undefined, 'the pass died between the filing and the record');
  await tick();
  assert.equal(runRecord(ROOT, id).steps.pick?.taskId, `${id}-pick`);
  assert.equal(b.filings.filter((f) => f === `${id}-pick`).length, 1);
});
