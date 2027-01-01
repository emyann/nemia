/**
 * The Factory door in a dry run (`inDryRun`, `dry-run.store.ts`), on the memory stand-in: a rewrite judged as the real one is and held, not
 * written, read back as the real write leaves it; each refusal the real rewrite gives, the same kind, the store unchanged; the servers
 * written held; and every other write of the door dying.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { factoryDoorMemory } from './memory.store.ts';
import { FactoryDoor } from './factories.store.ts';
import { inDryRun } from './dry-run.store.ts';
import { act, done, doorFrom } from '../../../test/door-walks.ts';
import { aFactory, readFiled } from '../../../test/factory-walks.ts';
import { FactoryName } from '../factory.model.ts';
import type { Factory } from '../factory.ts';

const nameOf = (name: string) => FactoryName.read(name);

/** A fresh stand-in with `acme` filed. */
const side = () => {
  const door = doorFrom(FactoryDoor, factoryDoorMemory());
  done(door.factories.create(aFactory('acme')));
  return door;
};

/** `program` run in a dry run over `door`. */
const dry = <A>(door: ReturnType<typeof side>, program: Effect.Effect<A, { readonly _tag: string }>) =>
  act(Effect.provideService(inDryRun(program), FactoryDoor, door));

const wider = () =>
  aFactory('acme', {
    volumes: [
      { path: '/repo', readOnly: false },
      { path: '/more', readOnly: true },
    ],
  });

describe('a rewrite in a dry run', () => {
  test('is answered as the real rewrite is, held for a read in the program, and written nowhere', () => {
    const real = side();
    const realFile = done(real.factories.rewrite(wider()));
    const door = side();
    const before = readFiled(door, 'acme');
    const held = dry(
      door,
      Effect.gen(function* () {
        const d = yield* FactoryDoor;
        const file = yield* d.factories.rewrite(wider());
        const read = yield* d.factories.read(nameOf('acme'));
        const listed = (yield* d.factories.listed()).find((f) => f.name === 'acme');
        return { file, read, listed };
      }),
    );
    assert.ok(!('refused' in held));
    assert.equal(held.file, realFile);
    assert.deepEqual(held.read, readFiled(real, 'acme'), 'the program reads what the real write leaves');
    assert.deepEqual(held.listed && 'error' in held.listed, false);
    assert.deepEqual(readFiled(door, 'acme'), before, 'the store is as it was');
  });
  test('is refused as the real rewrite is: a factory the model refuses, one never filed, the default factory; the store as it was', () => {
    const unoffered = aFactory('acme', { hires: { 'build/implement': 'implementer' } });
    const cases: Factory[] = [unoffered, aFactory('nobody'), aFactory('default')];
    for (const factory of cases) {
      const door = side();
      const before = readFiled(door, 'acme');
      const real = act(door.factories.rewrite(factory));
      assert.ok(typeof real === 'object' && 'refused' in real, `${factory.name}: the real write refuses`);
      assert.deepEqual(
        dry(
          door,
          Effect.andThen(FactoryDoor, (d) => d.factories.rewrite(factory)),
        ),
        real,
        `${factory.name}: a dry run refuses the same`,
      );
      assert.deepEqual(readFiled(door, 'acme'), before);
    }
  });
});

describe('the servers written in a dry run', () => {
  test('are held for a read in the program, and the door under it keeps its own', () => {
    const door = side();
    const kept = done(door.servers.read(nameOf('acme')));
    const server = { type: 'http', url: 'https://x.example/mcp' } as const;
    const read = dry(
      door,
      Effect.gen(function* () {
        const d = yield* FactoryDoor;
        yield* d.servers.write(nameOf('acme'), { docs: server });
        return yield* d.servers.read(nameOf('acme'));
      }),
    );
    assert.deepEqual(read, { docs: server });
    assert.deepEqual(done(door.servers.read(nameOf('acme'))), kept);
  });
});

describe('every other write of the door, in a dry run', () => {
  test('dies, and the store is as it was', () => {
    const door = side();
    const before = readFiled(door, 'acme');
    const writes: [string, (d: ReturnType<typeof side>) => Effect.Effect<unknown, { readonly _tag: string }>][] = [
      ['factories.create', (d) => d.factories.create(aFactory('more'))],
      ['factories.remove', (d) => d.factories.remove(nameOf('acme'))],
      ['factories.moveVolumes', (d) => d.factories.moveVolumes()],
      ['access.write', (d) => d.access.write(nameOf('acme'), 'refuse')],
      ['rules.write', (d) => d.rules.write(nameOf('acme'), 'words')],
      ['rules.clear', (d) => d.rules.clear(nameOf('acme'))],
      ['instruction.write', (d) => d.instruction.write(nameOf('acme'), 'words')],
      ['instruction.clear', (d) => d.instruction.clear(nameOf('acme'))],
      ['status.write', (d) => d.status.write(nameOf('acme'), { version: '1', digest: null, params: {}, conditions: [] })],
      ['folder.place', (d) => d.folder.place(nameOf('acme'), [])],
      ['home.remove', (d) => d.home.remove(nameOf('acme'), 'notes.md')],
      ['folder.remove', (d) => d.folder.remove(nameOf('acme'))],
    ];
    for (const [method, write] of writes) assert.throws(() => dry(door, Effect.andThen(FactoryDoor, write)), Error, `${method} dies`);
    assert.deepEqual(readFiled(door, 'acme'), before);
  });
});
