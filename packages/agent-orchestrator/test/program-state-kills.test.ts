/**
 * A program's state is written by one process at a time and never lost, wherever the daemon is killed: the real functions run on real
 * files, killed before each write (`exploreKills`), and the recovery is the passes a daemon started again makes.
 *
 * Two worlds. The beat that replaces a program's process by its successor (`programsBeat`), over the engine's stand-in, whose filing and
 * stop each write a marker file first, so a kill there leaves them undone: it ends with the successor alone, and never files it beside the
 * process before it. And the upgrade that renames a program (`reconcileOnce`), over a template with an add-on, both read off builtin
 * folders: it ends with the state under the new name, though the daemon started again files the renamed
 * program, which writes, before the upgrade's next pass. A planted fault in each shows it finds one: a daemon that forgets what it filed,
 * and one that forgets the renames it began.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { exploreKills, NotExplored } from '@emyann/tsverify/lifecycle';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { StoreRoot } from '../src/config/root.store.ts';
import { addOnsWanted } from '../src/factory/applied/add-ons.verb.ts';
import { treeDir } from '../src/factory/applied/applied.store.ts';
import { reconcileOnce } from '../src/factory/applied/applied.verb.ts';
import { START_CALL } from '../src/fixes/fixes.ts';
import { FactoryDoor, factoryOrNone } from '../src/factory/door/factories.store.ts';
import type { FactoryListing } from '../src/factory/factory.ts';
import { declaredPrograms, programsBeat, programsOnce } from '../src/program/program.verb.ts';
import { programStateDir, programStateMade, STATE_DIRECTORY } from '../src/program/state.store.ts';
import { engineOf, EngineService } from '../src/runtime-client.ts';
import { TemplateReadings, templateReadingsMemo } from '../src/template/readings.verb.ts';
import { tokenDoorAt } from '../src/token/token.store.ts';
import { createFactoryAt, readStatus } from '../testing.ts';
import { withBuiltins } from './templated.ts';

const HELD = scratch('wf-program-kills-');
const folder = () => fs.mkdtempSync(path.join(HELD, 'w-'));

/** The verdict of the search over `world`: `explored`, or how it failed. */
const verdictOf = (world: Parameters<typeof exploreKills>[0]) =>
  exploreKills(world).then(
    () => 'explored',
    (failed: unknown) => {
      if (failed instanceof NotExplored) return failed.verdict.status;
      throw failed;
    },
  );

/** The factory `mill`, whose one program runs `run`. */
const mill = (run: string) =>
  ({
    name: 'mill',
    file: '/f/mill.json',
    volumes: [],
    workflows: [],
    hires: {},
    schedules: {},
    tree: '/trees/mill',
    programs: { watch: { run, writes: [] } },
  }) as FactoryListing;

/** The world of a program whose line changed: the beats that stop its process and file its successor, the old one ending between them. */
const replaced = (forgetful: boolean) => () => {
  const root = folder();
  const stand = testEngine();
  const e = engineOf(stand.layer);
  const unsettled = () => {
    const live: string[] = [];
    for (const id of new Set(stand.specs.map((s) => s.id ?? ''))) {
      const { state } = Effect.runSync(e.view(id));
      if (state.filedAt && !state.settled) live.push(id);
    }
    return live;
  };
  let acts = 0;
  let beside = false;
  const marked = Effect.sync(() => fs.writeFileSync(path.join(root, `act-${++acts}`), ''));
  const cut = {
    ...e,
    file: (spec: Parameters<typeof e.file>[0]) =>
      Effect.andThen(
        marked,
        Effect.andThen(
          Effect.sync(() => {
            beside ||= unsettled().length > 0;
          }),
          e.file(spec),
        ),
      ),
    stop: (id: string) => Effect.andThen(marked, e.stop(id)),
  };
  const beat = (run: string) =>
    Effect.runSync(
      programsBeat(declaredPrograms([mill(run)], root)).pipe(
        Effect.provide(EngineService.layer(cut)),
        Effect.provide(tokenDoorAt(root)),
        Effect.provide(StoreRoot.layer(root)),
      ),
    );
  beat('node before.ts');
  const [old = ''] = unsettled();
  const ended = () => {
    const { state } = Effect.runSync(e.view(old));
    if (state.filedAt && !state.settled && state.stopRequested) stand.settle(old, 'stopped');
  };
  const passes = () => {
    if (forgetful) fs.writeFileSync(path.join(root, 'programs.json'), '[]');
    for (const _ of [1, 2, 3]) {
      beat('node after.ts');
      ended();
    }
  };
  const [after] = declaredPrograms([mill('node after.ts')], root);
  return {
    program: passes,
    recovery: passes,
    invariant: () => {
      if (beside) return 'a process was filed beside the one before it';
      const live = unsettled();
      return live.length === 1 && live[0] === after?.id ? null : `${live.length} processes: ${live.join(', ')}`;
    },
    close: () => fs.rmSync(root, { recursive: true, force: true }),
  };
};

test('a program is replaced by its successor alone, never beside it, wherever the daemon is killed', async () => {
  await exploreKills(replaced(false));
});

test('REFUSED: a daemon that forgets what it filed leaves the process before running beside its successor', async () => {
  assert.equal(await verdictOf(replaced(true)), 'broken');
});

/** `text` written at `at`, its folders made. */
const put = (at: string, text: string) => {
  fs.mkdirSync(path.dirname(at), { recursive: true });
  fs.writeFileSync(at, text);
};

/** A document of a template: its kind, its name and its spec's lines. */
const document = (kind: string, name: string, spec: readonly string[], about = '') =>
  [
    'apiVersion: nemia.dev/v1alpha1',
    `kind: ${kind}`,
    'metadata:',
    `  name: ${name}`,
    about,
    'spec:',
    ...spec.map((line) => `  ${line}`),
    '',
  ]
    .filter((line, i, all) => line !== '' || i === all.length - 1)
    .join('\n');

/**
 * A builtin folder: `mill`, one workflow of one step, and the add-on `proof` at `version`, with one program and what its version renamed.
 */
const builtinsWith = (version: string, program: string, upgrade: readonly string[] = []) => {
  const dir = folder();
  const about = '  description: One step.';
  put(path.join(dir, 'mill/nemia.yaml'), document('FactoryTemplate', 'mill', ['version: 0.1.0', 'hires: { dev/build: worker }'], about));
  put(path.join(dir, 'mill/workflows/dev/WORKFLOW.md'), '---\ndescription: One step.\n---\n');
  put(path.join(dir, 'mill/workflows/dev/build.md'), '---\nkind: step\nplace: git\n---\nBuild it.\n');
  put(
    path.join(dir, 'mill/agents/worker/agent.yaml'),
    document('Agent', 'worker', ['role: Worker', 'description: Works.', 'harness: claude']),
  );
  put(path.join(dir, 'mill/agents/worker/instructions.md'), 'You work.\n');
  const needs = 'needs: { template: { name: mill, version: ">=0.1 <2" } }';
  put(path.join(dir, 'add-ons/proof/nemia.yaml'), document('AddOn', 'proof', [`version: ${version}`, needs, ...upgrade], about));
  put(path.join(dir, `add-ons/proof/programs/${program}/program.yaml`), document('Program', program, ['run: node watch.ts']));
  return dir;
};
const FROM = builtinsWith('1.0.0', 'watch');
const TO = builtinsWith('2.0.0', 'follow', ['upgrade:', '  renames:', '    - { version: 2.0.0, programs: { watch: follow } }']);
const MEMOS = new Map([FROM, TO].map((builtins) => [builtins, templateReadingsMemo()]));

/**
 * The world of an upgrade that renames the program `watch`, whose state folder holds a file. The recovery is the programs' beat, each
 * program it files writing in its folder at once, then the upgrade's passes; `forgetful`, it has lost the renames begun.
 */
const renamed = (forgetful: boolean) => () => {
  const root = folder();
  const run = <A>(builtins: string, program: Effect.Effect<A, unknown, StoreRoot>) =>
    Effect.runSync(
      withBuiltins(program, builtins).pipe(
        Effect.provideService(StoreRoot, root),
        Effect.provideService(TemplateReadings, MEMOS.get(builtins)),
      ),
    );
  const pinned = (builtins: string) =>
    run(
      builtins,
      addOnsWanted([], {
        factory: 'press',
        attach: ['proof'],
        detach: [],
        renames: [],
        verb: 'test',
        notDone: 'Nothing was filed.',
        call: START_CALL,
      }),
    );
  createFactoryAt(root, {
    name: 'press',
    volumes: [{ path: folder(), readOnly: false }],
    workflows: [],
    hires: {},
    schedules: {},
    template: { source: 'mill', version: '0.1.0', addOns: pinned(FROM) },
    tree: treeDir(root, 'press'),
  });
  run(FROM, reconcileOnce());
  const applied = readStatus(root, 'press')?.conditions.find((one) => one.type === 'Applied');
  assert.equal(applied?.status, 'True', applied?.message);
  programStateMade(root, 'press', 'watch');
  fs.writeFileSync(path.join(programStateDir(root, 'press', 'watch'), 'cursor'), '42');
  const addOns = pinned(TO);
  run(
    TO,
    Effect.gen(function* () {
      const held = yield* factoryOrNone('press');
      assert.ok(held?.template !== undefined);
      yield* (yield* FactoryDoor).factories.rewrite({ ...held, template: { ...held.template, addOns } });
    }),
  );
  const passes = () => run(TO, Effect.andThen(reconcileOnce(), reconcileOnce()));
  return {
    program: passes,
    recovery: () => {
      if (forgetful) fs.rmSync(programStateDir(root, 'press', '.renames.json'), { force: true });
      const stand = testEngine();
      run(TO, programsOnce().pipe(Effect.provide(EngineService.layer(engineOf(stand.layer))), Effect.provide(tokenDoorAt(root))));
      for (const { config } of stand.specs) {
        const { env } = config as { env: Record<string, string> };
        fs.writeFileSync(path.join(env[STATE_DIRECTORY] ?? '', 'started'), 'now');
      }
      passes();
    },
    invariant: () => {
      const wiring = fs.readFileSync(path.join(treeDir(root, 'press'), 'factory.json'), 'utf8');
      if (!wiring.includes('"follow"')) return 'the upgrade did not rename the program';
      const cursor = path.join(programStateDir(root, 'press', 'follow'), 'cursor');
      return fs.existsSync(cursor) && fs.readFileSync(cursor, 'utf8') === '42' ? null : 'the state is not under the new name';
    },
    close: () => fs.rmSync(root, { recursive: true, force: true }),
  };
};

test('the state of a program an upgrade renames is under its new name, wherever the daemon is killed', async () => {
  await exploreKills(renamed(false));
});

test('REFUSED: a daemon that forgets the renames it began leaves the state under the old name', async () => {
  assert.equal(await verdictOf(renamed(true)), 'broken');
});
