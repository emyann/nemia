/**
 * A program's state is written by one process at a time and never lost, wherever the daemon is killed: the real functions run on real
 * files, killed before each write (`exploreKills`), and the recovery is the passes a daemon started again makes.
 *
 * Five worlds. The beat that replaces a program's process by its successor (`programsBeat`), over the engine's stand-in, whose filing and
 * stop each write a marker file first, so a kill there leaves them undone: it ends with the successor alone, and never files it beside the
 * process before it. A restart a person asks (`programRestarted`), the same. And the upgrade that renames a program (`reconcileOnce`), over
 * a template with an add-on, both read off builtin folders: it ends with the state under the new name, though the daemon started again
 * files the renamed program, which writes, before the upgrade's next pass. A planted fault in each shows it finds one: a daemon that
 * forgets what it filed, and one that forgets the renames it began. And two of a factory that leaves the program others share for one of
 * its own, and joins it again: the controller's beats killed before each write, then the beats against the program's own reads and words in
 * every order tried; no two processes ever work for the factory at once, which a controller that reads the program's word without its
 * number breaks.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { exploreKills, exploreOrders, NotExplored } from '@emyann/tsverify/lifecycle';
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
import { sharedDir } from '../src/program/serving.store.ts';
import { programStateDir, programStateMade, STATE_DIRECTORY } from '../src/program/state.store.ts';
import { engineOf, EngineService } from '../src/runtime-client.ts';
import { TemplateReadings, templateReadingsMemo } from '../src/template/readings.verb.ts';
import { tokenDoorAt } from '../src/token/token.store.ts';
import { programRestarted } from '../src/program/restart.verb.ts';
import { testPlace } from '../place/memory/index.ts';
import { createFactoryAt, plantFactory, readStatus } from '../testing.ts';
import { withBuiltins } from './templated.ts';
import { programsWritten } from '../src/program/record.store.ts';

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
    if (forgetful) Effect.runSync(programsWritten(root, []));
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

/**
 * The world of a program a person starts again: its process asked to stop, then the beats, the process ending between them, killed before
 * each write; the recovery is the beats of a daemon started since. `hasty`, the restart files the successor itself, waiting for nothing.
 */
const restarted = (hasty: boolean) => () => {
  const root = folder();
  const tree = path.join(root, 'factories/mill/tree');
  fs.mkdirSync(tree, { recursive: true });
  const programs = { watch: { run: 'node watch.ts', writes: [] } };
  fs.writeFileSync(path.join(tree, 'factory.json'), JSON.stringify({ workflows: [], hires: {}, programs }));
  plantFactory(root, 'mill', JSON.stringify({ volumes: [], template: { source: root, version: '1.0.0', params: {} } }));
  const stand = testEngine();
  const e = engineOf(stand.layer);
  const unsettled = () =>
    [...new Set(stand.specs.map((s) => s.id ?? ''))].filter((id) => {
      const { state } = Effect.runSync(e.view(id));
      return Boolean(state.filedAt) && !state.settled;
    });
  let acts = 0;
  let beside = false;
  const marked = Effect.sync(() => fs.writeFileSync(path.join(root, `act-${++acts}`), ''));
  const seen = Effect.sync(() => void (beside ||= unsettled().length > 0));
  const cut = {
    ...e,
    file: (spec: Parameters<typeof e.file>[0]) => Effect.andThen(marked, Effect.andThen(seen, e.file(spec))),
    stop: (id: string) => Effect.andThen(marked, e.stop(id)),
    forget: (...given: Parameters<typeof e.forget>) => Effect.andThen(marked, e.forget(...given)),
  };
  const over = <A, E>(program: Effect.Effect<A, E, any>) =>
    Effect.runSync(
      program.pipe(
        Effect.provide(EngineService.layer(cut)),
        Effect.provide(tokenDoorAt(root)),
        Effect.provide(StoreRoot.layer(root)),
        Effect.provide(testPlace().layer),
      ) as Effect.Effect<A, E>,
    );
  over(programsOnce());
  const [old = ''] = unsettled();
  const passes = () => {
    for (const _ of [1, 2, 3]) {
      over(programsOnce());
      const { state } = Effect.runSync(e.view(old));
      if (state.filedAt && !state.settled && state.stopRequested) stand.settle(old, 'stopped');
    }
  };
  return {
    program: () => {
      over(programRestarted(cut, root, 'mill', 'watch', { kind: 'user', name: 'owner' }));
      if (hasty) over(cut.file({ id: `${old}-again`, brief: 'watch', cwd: root, harness: 'program' }));
      passes();
    },
    recovery: passes,
    invariant: () => {
      if (beside) return 'a process was filed beside the one before it';
      const live = unsettled();
      return live.length === 1 && live[0] === old ? null : `${live.length} processes: ${live.join(', ')}`;
    },
    close: () => fs.rmSync(root, { recursive: true, force: true }),
  };
};

test('a program a person starts again runs alone, never beside the process before it, wherever the daemon is killed', async () => {
  await exploreKills(restarted(false));
});

test('REFUSED: a restart that waits for no end files a process beside the one before it', async () => {
  assert.equal(await verdictOf(restarted(true)), 'broken');
});

/** What the controller tells a shared program, and what the program says back. */
type Told = { generation: number; factories: { name: string }[] };
type Said = { observedGeneration: number; factories: string[] };

/**
 * The factories `press` and `mill`, on trees whose carried files are the same: `press` keeps the shared program and `mill` takes the
 * shared one or one of its own. The process of the shared task is a stand-in in the two steps of the SDK's: it says whom it works for, off
 * what it read, and then works for them. `trusting`, its word always reads as the answer to the last telling, which is what a controller
 * that does not compare the numbers sees.
 */
const sharing = (trusting: boolean) => {
  const root = folder();
  const tree = (name: string) => {
    const at = path.join(root, 'trees', name);
    fs.mkdirSync(path.join(at, 'workflows/carried'), { recursive: true });
    fs.writeFileSync(path.join(at, 'workflows/carried/watch.mjs'), 'watch\n');
    return at;
  };
  const trees = { mill: tree('mill'), press: tree('press') };
  const shares = { run: 'node watch.mjs', shared: true, writes: [] };
  const listing = (name: 'mill' | 'press', shared: boolean) =>
    ({
      ...mill(''),
      name,
      tree: trees[name],
      programs: { watch: shared ? shares : { run: 'node own.mjs', writes: [] } },
    }) as FactoryListing;
  const declared = (shared: boolean | 'no mill') =>
    declaredPrograms([listing('press', true), ...(shared === 'no mill' ? [] : [listing('mill', shared)])], root);
  const [common = assert.fail()] = declared(true).map((d) => d.id);
  const own = declared(false).find((d) => d.factory === 'mill')?.id ?? assert.fail();
  const stand = testEngine();
  const e = engineOf(stand.layer);
  const live = (id: string) => {
    const { state } = Effect.runSync(e.view(id));
    return Boolean(state.filedAt) && !state.settled;
  };
  let works: string[] = [];
  let beside = false;
  const seen = () => void (beside ||= works.includes('mill') && live(own));
  const at = (file: string) => path.join(sharedDir(root, common), file);
  const read = () => JSON.parse(fs.readFileSync(at('factories.json'), 'utf8')) as Told;
  const says = (observedGeneration: number, factories: string[]) => {
    fs.writeFileSync(at('serving.json'), JSON.stringify({ observedGeneration, factories } satisfies Said));
  };
  const stamped = () => {
    if (!trusting || !fs.existsSync(at('serving.json'))) return;
    says(read().generation, (JSON.parse(fs.readFileSync(at('serving.json'), 'utf8')) as Said).factories);
  };
  const starts = (told: Told) => {
    const named = told.factories.map((one) => one.name);
    says(told.generation, [...new Set([...works, ...named])]);
    works = [...new Set([...works, ...named])];
    seen();
    return named;
  };
  const leaves = (told: Told, named: string[]) => {
    works = named;
    says(told.generation, named);
  };
  const beat = (shared: boolean | 'no mill', engine: typeof e = e) =>
    Effect.andThen(Effect.sync(stamped), programsBeat(declared(shared))).pipe(
      Effect.tap(() => Effect.sync(seen)),
      Effect.provide(EngineService.layer(engine)),
      Effect.provide(tokenDoorAt(root)),
      Effect.provide(StoreRoot.layer(root)),
    );
  const stopped = () => {
    const { state } = Effect.runSync(e.view(own));
    if (live(own) && state.stopRequested) stand.settle(own, 'stopped');
  };
  return { root, e, common, own, live, read, starts, leaves, beat, stopped, beside: () => beside, works: () => works };
};

/**
 * The world of `mill` leaving the shared program for one of its own, and joining it again; `forgetful`, the daemon started again has lost
 * its record of the tasks it keeps.
 */
const leftAndBack = (forgetful: boolean) => () => {
  const w = sharing(false);
  const passes = (shared: boolean) => {
    for (const _ of [1, 2, 3, 4]) {
      Effect.runSync(w.beat(shared));
      const told = w.read();
      w.leaves(told, w.starts(told));
      w.stopped();
    }
  };
  passes(true);
  return {
    program: () => {
      passes(false);
      passes(true);
    },
    recovery: () => {
      if (forgetful) Effect.runSync(programsWritten(w.root, []));
      passes(true);
    },
    invariant: () => {
      if (w.beside()) return 'two processes worked for mill at once';
      const at = `shared ${w.live(w.common)} for ${[...w.works()].sort().join()}, own ${w.live(w.own)}`;
      return at === 'shared true for mill,press, own false' ? null : at;
    },
    close: () => fs.rmSync(w.root, { recursive: true, force: true }),
  };
};

/** The world of `mill` joining the shared program and leaving it at once, the program reading and answering at its own pace. */
const joinedAndLeft = (trusting: boolean) =>
  exploreOrders(({ through }) => {
    const w = sharing(trusting);
    Effect.runSync(w.beat('no mill'));
    w.leaves(w.read(), w.starts(w.read()));
    Effect.runSync(w.beat(true));
    const process = through('program', { read: async () => w.read(), hooksEnd: async () => {} });
    const engine = through('engine', { asked: async () => {}, moved: async () => {} });
    const waits = <A, E, R>(call: Effect.Effect<A, E, R>) =>
      Effect.andThen(
        Effect.promise(() => engine.asked()),
        call,
      );
    const cut = { ...w.e, file: (spec: Parameters<typeof w.e.file>[0]) => waits(w.e.file(spec)) };
    return {
      actors: {
        controller: async () => {
          for (const shared of [false, false, true]) {
            await engine.moved();
            await Effect.runPromise(w.beat(shared, cut));
          }
        },
        program: async () => {
          for (const _ of [1, 2]) {
            const told = await process.read();
            const named = w.starts(told);
            await process.hooksEnd();
            w.leaves(told, named);
          }
        },
      },
      invariant: (ended) => {
        for (const actor of ['controller', 'program'] as const)
          if (!ended(actor).ok) return `${actor} failed: ${String(ended(actor).error)}`;
        return w.beside() ? 'two processes worked for mill at once' : null;
      },
    };
  });

test('one process at a time works for a factory that leaves a shared program and joins it again, wherever the daemon is killed', async () => {
  await exploreKills(leftAndBack(false));
});

test('one process at a time works for a factory that joins a shared program and leaves it at once, in every order tried', async () => {
  await joinedAndLeft(false);
});

test('REFUSED: a daemon that forgets the tasks it keeps leaves a factory with a process of its own beside the one it shares', async () => {
  assert.equal(await verdictOf(leftAndBack(true)), 'broken');
});

test("REFUSED: a shared program's word read as the answer to a telling it has not read, two processes at work for one factory", async () => {
  await assert.rejects(joinedAndLeft(true), (failed) => failed instanceof NotExplored && failed.verdict.status === 'broken');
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
