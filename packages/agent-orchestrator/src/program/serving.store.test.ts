/**
 * A program factories share, as the controller keeps it (`programsBeat`) over the engine's stand-in and trees on a real disk: one task for
 * every factory whose declaration and carried files are the same, told whom to serve in its own folder, which a factory joins and leaves
 * while it runs, and leaves for another task only once the task says it left it; its token, in no factory; where it stands, as each factory
 * reads it; and a factory whose carried files do not read, apart. What a beat serves, files and stops is proved
 * (`contracts/programs-kept.contract.ts`), and the kills and the orders are `test/program-state-kills.test.ts`'s.
 */
import fs from 'node:fs';
import path from 'node:path';
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import type { ProgramServing } from 'objects';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { StoreRoot } from '../config/root.store.ts';
import { engineOf, EngineService } from '../runtime-client.ts';
import type { FactoryListing } from '../factory/factory.ts';
import { TokenDoor, tokenDoorAt } from '../token/token.store.ts';
import { declaredPrograms, programsBeat, standingOf } from './program.verb.ts';
import { fileReadsMemo, lookOpened, readingIn } from '../file-reads/file-reads.store.ts';
import { programsKept } from './record.store.ts';
import { sharedCarried, sharedDir } from './serving.store.ts';
import { programStateDir } from './state.store.ts';

/** A store, the trees of its factories, a beat over those named, and what a shared program's process would write. */
const world = () => {
  const root = scratch('wf-shared-');
  const trees = scratch('wf-shared-trees-');
  const stand = testEngine();
  const e = engineOf(stand.layer);
  const carried = (name: string, text = 'land') => {
    const dir = path.join(trees, name, 'workflows/carried');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'land.mjs'), text);
    return dir;
  };
  const listed = (name: string, over: { readonly generation?: number; readonly run?: string } = {}) => {
    if (!fs.existsSync(path.join(trees, name))) carried(name);
    return {
      name,
      file: `/f/${name}.json`,
      volumes: [],
      workflows: [],
      hires: {},
      schedules: {},
      tree: path.join(trees, name),
      generation: over.generation ?? 1,
      programs: { land: { run: over.run ?? 'node "$WF_CARRIED_FILES/land.mjs"', writes: ['landed'], shared: true } },
    } as FactoryListing;
  };
  const beat = (...factories: readonly FactoryListing[]) =>
    Effect.runPromise(
      programsBeat(declaredPrograms(factories, root)).pipe(
        Effect.provide(EngineService.layer(e)),
        Effect.provide(tokenDoorAt(root)),
        Effect.provide(StoreRoot.layer(root)),
      ),
    );
  const told = (task: string) =>
    JSON.parse(fs.readFileSync(path.join(sharedDir(root, task), 'factories.json'), 'utf8')) as {
      generation: number;
      factories: { name: string; stateDirectory: string }[];
    };
  const says = (task: string, serving: ProgramServing) => {
    fs.writeFileSync(path.join(sharedDir(root, task), 'serving.json'), JSON.stringify(serving));
  };
  const answers = (task: string) => {
    const { generation, factories } = told(task);
    says(task, { observedGeneration: generation, factories: factories.map((one) => one.name) });
  };
  const servedBy = (factory: string) => programsKept(root).find((one) => one.factories.includes(factory))?.id;
  const standing = async (...factories: readonly FactoryListing[]) => {
    const read = await Effect.runPromise(standingOf(e, root, declaredPrograms(factories, root)));
    return new Map([...read].map(([factory, [one]]) => [factory, one]));
  };
  return { root, stand, carried, listed, beat, told, says, answers, servedBy, standing };
};

/** The one id `stand` was asked to file last. */
const lastFiled = ({ specs }: ReturnType<typeof testEngine>) => specs.at(-1)?.id ?? assert.fail('a task was filed');

test('four factories whose program is the same are served by one task, told each with its state folder, under a token of no factory', async () => {
  const { root, stand, listed, beat, told } = world();
  const names = ['forge', 'mill', 'press', 'yard'];
  await beat(...names.map((name) => listed(name)));
  assert.equal(stand.specs.length, 1);
  const id = lastFiled(stand);
  assert.deepEqual(told(id), {
    generation: 1,
    factories: names.map((name) => ({ name, stateDirectory: programStateDir(root, name, 'land') })),
  });
  for (const name of names) assert.equal(fs.statSync(programStateDir(root, name, 'land')).mode & 0o777, 0o700);
  const [spec] = stand.specs;
  assert.ok(spec);
  const { env } = spec.config as { env: Record<string, string> };
  assert.equal(spec.cwd, sharedCarried(root, id));
  assert.deepEqual([env.RUNTIME_DIRECTORY, env.WF_CARRIED_FILES], [sharedDir(root, id), sharedCarried(root, id)]);
  assert.deepEqual(
    Object.keys(env).filter((name) => !['PATH', 'NEMIA_TOOLS', 'WF_CARRIED_FILES', 'RUNTIME_DIRECTORY'].includes(name)),
    [],
    'it is told no factory and no state folder of one',
  );
  const copy = path.join(sharedCarried(root, id), 'land.mjs');
  assert.deepEqual([fs.readFileSync(copy, 'utf8'), fs.statSync(copy).mode & 0o222], ['land', 0]);
  const token = await Effect.runPromise(Effect.flatMap(TokenDoor, (door) => door.tokens.of(id)).pipe(Effect.provide(tokenDoorAt(root))));
  assert.deepEqual([token?.holds, token?.agent, token?.factory], ['program', 'land', null]);
});

test('a factory given settings, added or removed changes what the task is told and nothing else, and the last to leave stops it', async () => {
  const { stand, listed, beat, told } = world();
  await beat(listed('mill'), listed('press'));
  const id = lastFiled(stand);
  await beat(listed('mill', { generation: 2 }), listed('press'));
  assert.equal(told(id).generation, 1, 'a new setting tells the task nothing');
  await beat(listed('mill'), listed('press'), listed('yard'));
  assert.deepEqual([told(id).generation, told(id).factories.map((one) => one.name)], [2, ['mill', 'press', 'yard']]);
  await beat(listed('mill'), listed('yard'));
  assert.deepEqual([told(id).generation, told(id).factories.map((one) => one.name)], [3, ['mill', 'yard']]);
  assert.deepEqual([stand.specs.length, stand.stopped], [1, []]);
  await beat();
  assert.deepEqual(stand.stopped, [id]);
});

test('a factory whose state folder cannot be made is left out alone, at the first filing and on a live task, and served once it is put right', async () => {
  const { root, stand, listed, beat, told, answers, servedBy, standing } = world();
  const names = (id: string) => told(id).factories.map((one) => one.name);
  const broken = (factory: string) => {
    const dir = programStateDir(root, factory, 'land');
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(path.dirname(dir), { recursive: true });
    fs.writeFileSync(dir, 'a file where the folder goes');
    return () => fs.rmSync(dir);
  };
  const phases = async (...factories: readonly FactoryListing[]) =>
    [...(await standing(...factories))].map(([factory, one]) => [factory, one?.phase]);

  const healPress = broken('press');
  assert.deepEqual((await beat(listed('press'))).file, [], 'a task no factory is ready for is not filed');
  assert.equal(stand.specs.length, 0);
  assert.deepEqual(await phases(listed('press')), [['press', 'Waiting']], 'one that no task was filed for says to read why');
  await beat(listed('mill'), listed('press'));
  const id = lastFiled(stand);
  assert.deepEqual([names(id), servedBy('mill'), servedBy('press')], [['mill'], id, undefined]);
  assert.equal((await phases(listed('mill'), listed('press'))).at(1)?.[1], 'Waiting', 'press reads no task that does not serve it');

  await beat(listed('mill'), listed('press'), listed('yard'));
  assert.deepEqual(names(id), ['mill', 'yard'], 'one that joins is told beside it');
  await beat(listed('press'), listed('yard'));
  assert.deepEqual([names(id), servedBy('mill')], [['yard'], undefined], 'one that leaves is told beside it');

  healPress();
  await beat(listed('press'), listed('yard'));
  answers(id);
  assert.deepEqual([names(id), servedBy('press')], [['press', 'yard'], id]);
  const healYard = broken('yard');
  await beat(listed('press'), listed('yard'));
  assert.deepEqual([names(id), servedBy('yard')], [['press'], undefined], 'one served whose folder breaks is served no more');
  assert.equal((await phases(listed('press'), listed('yard'))).at(1)?.[1], 'Waiting');
  healYard();
  await beat(listed('press'), listed('yard'));
  assert.deepEqual([names(id), stand.specs.length, stand.stopped], [['press', 'yard'], 1, []]);
});

test('one request reads the record of the programs once, however many programs it answers', async () => {
  const { root, listed, beat } = world();
  await beat(listed('mill'), listed('press'));
  const read = vi.spyOn(fs, 'readFileSync');
  readingIn(lookOpened({ memo: fileReadsMemo(), look: undefined }), () => {
    for (const _ of [1, 2, 3]) assert.equal(programsKept(root).length, 1);
  });
  const reads = read.mock.calls.filter(([file]) => file === path.join(root, 'programs.json')).length;
  read.mockRestore();
  assert.equal(reads, 1);
});

test('a factory whose carried files changed is served by a task of its own once the shared one says it left, and joins it again after', async () => {
  const { root, stand, carried, listed, beat, told, says, answers, servedBy, standing } = world();
  const both = () => [listed('mill'), listed('press')];
  await beat(...both());
  const shared = lastFiled(stand);
  answers(shared);
  carried('press', 'changed');
  await beat(...both());
  assert.deepEqual(
    told(shared).factories.map((one) => one.name),
    ['mill'],
  );
  says(shared, { observedGeneration: 1, factories: ['mill'] });
  await beat(...both());
  says(shared, { observedGeneration: 2, factories: ['mill', 'press'] });
  await beat(...both());
  assert.equal(stand.specs.length, 1, 'an answer to an older telling, or one that still names it, lets nothing go');
  const waiting = (await standing(...both())).get('press');
  assert.equal(waiting?.phase, 'Waiting');
  assert.match(waiting.message ?? '', new RegExp(shared), 'it names the task it waits on');
  answers(shared);
  await beat(...both());
  const own = lastFiled(stand);
  assert.notEqual(own, shared);
  assert.deepEqual([servedBy('mill'), servedBy('press')], [shared, own]);
  carried('press');
  await beat(...both());
  assert.deepEqual(stand.stopped, [own]);
  assert.equal(servedBy('press'), undefined, 'the shared task waits for the end of its own');
  stand.settle(own, 'stopped');
  await beat(...both());
  assert.equal(servedBy('press'), shared);
  assert.equal(fs.existsSync(sharedDir(root, own)), false, 'the folder of the task that is over is gone');
  assert.equal(stand.specs.length, 2);
});

test('a shared program that is down reads Down in each factory it serves, and a word of the process before it answers nothing once filed again', async () => {
  const { stand, listed, beat, answers, root, standing } = world();
  const both = [listed('mill'), listed('press')];
  await beat(...both);
  const id = lastFiled(stand);
  answers(id);
  stand.settle(id, 'failed');
  await beat(...both);
  const down = await standing(...both);
  assert.deepEqual([down.get('mill')?.phase, down.get('press')?.phase], ['Down', 'Down']);
  assert.equal(stand.specs.length, 1);
  await beat();
  await beat(...both);
  assert.equal(stand.specs.length, 1, 'the runtime settled it with no stop asked');
  assert.equal(fs.existsSync(path.join(sharedDir(root, id), 'factories.json')), true);
});

test('a shared program stopped on request is filed again under its id, with nothing its last process said', async () => {
  const { stand, listed, beat, answers, root } = world();
  await beat(listed('mill'));
  const id = lastFiled(stand);
  answers(id);
  await beat();
  await beat(listed('mill'));
  stand.settle(id, 'stopped');
  await beat(listed('mill'));
  assert.deepEqual(
    stand.specs.map((one) => one.id),
    [id, id],
  );
  assert.equal(fs.existsSync(path.join(sharedDir(root, id), 'serving.json')), false);
});

test('a factory whose carried files hold a link runs its program apart, from its own tree, and leaves the others theirs', async () => {
  const { stand, carried, listed, beat, servedBy } = world();
  fs.symlinkSync('/etc/hostname', path.join(carried('press'), 'link'));
  await beat(listed('mill'), listed('press'), listed('yard'));
  assert.equal(stand.specs.length, 2);
  assert.equal(servedBy('mill'), servedBy('yard'));
  const apart = stand.specs.find((one) => one.id === servedBy('press'));
  assert.equal((apart?.config as { env: Record<string, string> } | undefined)?.env.WF_FACTORY, 'press');
});

test('a factory that starts to share its program is served by the shared task once its own has ended, beside those served already', async () => {
  const { stand, listed, beat, servedBy } = world();
  const own = listed('mill');
  assert.ok('programs' in own && own.programs?.land);
  const { shared: _shared, ...land } = own.programs.land;
  await beat({ ...own, programs: { land } });
  const before = lastFiled(stand);
  await beat(listed('mill'), listed('press'));
  const shared = lastFiled(stand);
  assert.deepEqual([stand.stopped, servedBy('press'), servedBy('mill')], [[before], shared, undefined]);
  stand.settle(before, 'stopped');
  await beat(listed('mill'), listed('press'));
  assert.deepEqual([stand.specs.length, servedBy('mill')], [2, shared]);
});
