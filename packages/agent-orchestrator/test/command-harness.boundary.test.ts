/**
 * The runtime's command harness on the daemon's own engine (`engine(env)`, built from `HARNESSES`), never the stand-in, which takes any
 * harness: a need's fix (`startFix`, on `machine`) and a script condition (`fileScripts`, through a run's pass, on `command`) are each
 * filed and run to their end — the fix's output read back as it succeeded, the condition's answer taken as its route. An engine whose
 * harnesses lacked either name would refuse it at its filing. A fix sees the variables `NEMIA_PASS_ENV` lets through and none other of the
 * daemon's.
 */
import { runRecord } from '../testing.ts';
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { until, WAITED, type Waiter } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { allowBare } from 'test-kit/unwalled';
import type { Need } from 'objects';
import { testPlace } from '../place/memory/index.ts';
import { declared } from '../place/memory/place.ts';
import { eachTest, runOver } from './placed.ts';
import { engine, runWith, type Engine } from '../src/runtime-client.ts';
import { advanceRun, startRun, runWith as runEngine } from '../src/runner.ts';
import { main as cli } from '../src/cli/main.ts';
import { engineOf } from '../src/runtime-client.ts';
import { PlaceService } from '../src/place/place.store.ts';
import { fixOf, startFix } from '../src/needs/fix.verb.ts';
import { staged } from './story.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-command-harness-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_VERIFY_REST: '1',
  WF_MAX_CONCURRENT: '4',
  WF_MAX_RUNS: undefined,
  WF_DEFAULT_FACTORY_STARTS: '1',
};

/** A need of the machine, fixed by a command that prints what it did and needs no answer. */
const TOOL: Need = {
  name: 'tool',
  message: 'the tool is installed',
  check: 'exit 1',
  fixes: [{ command: 'echo installed', message: 'install it' }],
};

const stand = eachTest(testPlace);
const stage = staged({ runWith: runEngine, main: cli, engineOf, env: ENV });

/** Tick `e` until the task `id` has settled, and answer its view. */
const settled = (t: Waiter, e: Engine, id: string) => {
  let phase = '';
  return until(
    t,
    async () => {
      await Effect.runPromise(e.tick());
      const v = await Effect.runPromise(e.view(id));
      phase = v.phase;
      return Boolean(v.state.settled) && v;
    },
    () => `${id} settled; phase ${phase}`,
    { everyMs: 150 },
  );
};

test("LIVE: a need's fix is filed on the daemon's engine, runs on its command harness, and reads back succeeded", WAITED, async (t) => {
  const e = engine(ENV);
  const run = runOver(runWith, () => PlaceService.layer({ ...stand().place, declared: { ...declared, needs: [TOOL] } }), ENV);
  const fix = await run(e, startFix({ need: 'tool' }));
  assert.equal(fix.phase, 'pending');
  const v = await settled(t, e, fix.id);
  assert.equal(v.state.settled, 'succeeded');
  const ended = await run(e, fixOf(fix.id));
  assert.equal(ended.phase, 'succeeded');
  assert.equal(ended.exitCode, 0);
  assert.equal(ended.output, 'installed\n');
});

test(
  "LIVE: a task is let have Nemia's own names and those NEMIA_PASS_ENV lists that may pass, and one that may not is said",
  WAITED,
  async (t) => {
    t.onTestFinished(() => void vi.unstubAllEnvs());
    vi.stubEnv('JAVA_HOME', '/java');
    vi.stubEnv('DEPLOY_TOKEN', 'planted');
    const said = vi.spyOn(console, 'error');
    const e = engine({ ...ENV, NEMIA_PASS_ENV: 'JAVA_HOME,WF_ROOT' });
    assert.equal(said.mock.calls.filter(([line]) => String(line).includes('NEMIA_PASS_ENV')).length, 1, 'why WF_ROOT is left out');
    const names: Need = { ...TOOL, fixes: [{ command: 'env | cut -d= -f1', message: 'print the names' }] };
    const run = runOver(runWith, () => PlaceService.layer({ ...stand().place, declared: { ...declared, needs: [names] } }), ENV);
    const fix = await run(e, startFix({ need: 'tool' }));
    await settled(t, e, fix.id);
    const seen = ((await run(e, fixOf(fix.id))).output ?? '').split('\n');
    assert.deepEqual(
      ['JAVA_HOME', 'WF_ROOT', 'NEMIA_DAEMON_START', 'DEPLOY_TOKEN'].map((name) => seen.includes(name)),
      [true, true, true, false],
    );
  },
);

test(
  "LIVE: a script condition is filed on the daemon's engine, runs on its command harness, and its answer is taken as its route",
  WAITED,
  async (t) => {
    allowBare(ROOT);
    t.onTestFinished(() => fs.rmSync(path.join(ROOT, 'bare.json')));
    const e = engine(ENV);
    const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
    fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    const write = (name: string, lines: string[]) =>
      fs.writeFileSync(
        path.join(dir, `${name}.md`),
        `---\nkind: ${lines.some((l) => l.startsWith('routes:')) ? 'condition' : 'step'}\n${['place: git', ...lines].join('\n')}\n---\n${name} it\n`,
      );
    write('pick', ['routes: { web: web, docs: docs }', 'route: { script: pick.ts }']);
    write('web', []);
    write('docs', []);
    fs.writeFileSync(
      path.join(dir, 'pick.ts'),
      "import fs from 'node:fs';\nfs.writeFileSync(process.env.WF_ANSWER ?? '', JSON.stringify({ route: 'docs', why: 'a page of docs' }));\n",
    );
    const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
    stage.place().world.repository(repo, {});
    const { id } = await stage.runPlaced(startRun({ brief: 'route it', repo, workflowDir: dir }));

    await stage.runWith(e, advanceRun(runRecord(ROOT, id)));
    assert.equal(runRecord(ROOT, id).steps.pick?.taskId, `${id}-pick`, 'the condition is filed on the engine');
    const v = await settled(t, e, `${id}-pick`);
    assert.equal(v.state.settled, 'succeeded');

    await stage.runWith(e, advanceRun(runRecord(ROOT, id)));
    assert.deepEqual(runRecord(ROOT, id).steps.pick?.route, { route: 'docs', try: 1, by: 'script' });
  },
);
