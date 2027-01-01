/**
 * The Factory door's contract (`FactoryDoor`, `src/factory/door/factories.store.ts`), as walks (`door-walks.ts`): every method's rows, run
 * on the files by `src/factory/door/factories.store.test.ts` and on the memory stand-in by `src/factory/door/memory.store.test.ts`. A
 * factory filed is listed and read back, written back and read again, removed and gone; rules and servers written are read back,
 * and taken back. And the write check: a new factory under a name that is no slug, under the default factory's, or at a name taken, and a
 * factory written that breaks an invariant of the model's `Factory` — no repository, a hire into a workflow it does not offer — is refused
 * and nothing is written. And the folder as a whole, which a move reads and places: every file under it but those that stay with the
 * store (`proposals/`), placed only where no folder is, and removed whole.
 *
 * Each walk is on a side of its own: a fresh store, or a fresh stand-in.
 */
import type { Status } from '../src/factory/applied/applied.store.ts';
import assert from 'node:assert/strict';
import { Cause, Effect, Exit } from 'effect';
import type { DoorWalk } from './door-walks.ts';
import { act, done } from './door-walks.ts';
import type { FactoryDoorShape } from '../src/factory/door/factories.store.ts';
import { FactoryName, isDefaultFactory } from '../src/factory/factory.model.ts';
import type { Factory } from '../src/factory/factory.ts';
import { FOLDER_WALKS } from './factory-folder-walks.ts';

/** The `details` of the refusal an act of a door fails with, which a walk of a refusal says beside its kind. */
const detailsOf = (effect: Effect.Effect<unknown, { readonly details?: unknown }>) => {
  const exit = Effect.runSyncExit(effect);
  const failed = Exit.isFailure(exit) ? exit.cause.reasons.find(Cause.isFailReason) : undefined;
  return failed === undefined ? assert.fail('it was not refused') : failed.error.details;
};

type Walk = DoorWalk<FactoryDoorShape>;
type Door = FactoryDoorShape;

const nameOf = (name: string) => FactoryName.read(name) satisfies FactoryName;

/** A factory as `nemia factory add` files one: one writable volume, the repository it works on, nothing attached, hired or scheduled. */
export const aFactory = (name: string, more: Partial<Factory> = {}) =>
  ({
    name,
    volumes: [{ path: '/repo', readOnly: false }],
    workflows: [],
    hires: {},
    schedules: {},
    ...more,
  }) satisfies Factory;

/** The factory `name` read back from `door` as filed: a read that answers the default factory's record fails the walk. */
export const readFiled = (door: Door, name: string) => {
  const record = done(door.factories.read(nameOf(name)));
  if (isDefaultFactory(record)) assert.fail(`${name} read as the default factory`);
  return record satisfies Factory;
};

/** `name` filed on `door`. */
const filed = (door: Door, name: string, more: Partial<Factory> = {}) => done(door.factories.create(aFactory(name, more)));

/** A delete that keeps the files and cancels nothing. */
const ASK = { products: 'keep', cancelRuns: false } as const;

/** The delete of `acme` asked on `door`. */
const asked = (door: Door, products: 'keep' | 'delete' = 'keep') => done(door.deletions.ask(nameOf('acme'), { ...ASK, products }));

const stateOf = ({ state }: { readonly state: string }) => state;

const since = '2026-11-01T00:00:00.000Z';

/** What the controller observed of a factory made from a template at `version`: rendered, applied. */
const aStatus = (version: string) =>
  ({
    version,
    digest: null,
    params: {},
    conditions: [{ type: 'Applied', status: 'True', reason: 'Rendered', message: 'ok' }],
  }) satisfies Status;

export const FACTORY_WALKS: Readonly<Record<string, readonly Walk[]>> = {
  ...FOLDER_WALKS,
  'factories.list': [
    { name: 'the default factory alone in an empty store', walk: ({ door }) => done(door.factories.list()), says: ['default'] },
    {
      name: 'the default factory first, then each filed, by name, sorted',
      walk: ({ door }) => {
        filed(door, 'zeta');
        filed(door, 'alpha');
        return done(door.factories.list());
      },
      says: ['default', 'alpha', 'zeta'],
    },
  ],
  'factories.listed': [
    {
      name: 'each filed as it reads, with its file, by name; the default factory, which is no file, not among them',
      walk: ({ door }) => {
        filed(door, 'zeta', { workflows: ['build'] });
        filed(door, 'alpha');
        return done(door.factories.listed()).map((l) => ({ name: l.name, file: l.file, workflows: 'workflows' in l ? l.workflows : [] }));
      },
      says: [
        { name: 'alpha', file: '/registry/factories/alpha', workflows: [] },
        { name: 'zeta', file: '/registry/factories/zeta', workflows: ['build'] },
      ],
    },
  ],
  'factories.read': [
    { name: 'no factory is NotFound', walk: ({ door }) => act(door.factories.read(nameOf('acme'))), says: { refused: 'NotFound' } },
    {
      name: 'the default factory is its record, in an empty store, with no file written',
      walk: ({ door }) => ({ read: done(door.factories.read(nameOf('default'))), list: done(door.factories.list()) }),
      says: { read: { kind: 'default', name: 'default' }, list: ['default'] },
    },
    {
      name: 'what was filed',
      walk: ({ door }) => {
        filed(door, 'acme', { workflows: ['build'], hires: { 'build/implement': 'implementer' } });
        const { name, volumes, workflows, hires, schedules } = readFiled(door, 'acme');
        return { name, volumes, workflows, hires, schedules };
      },
      says: {
        name: 'acme',
        volumes: [{ path: '/repo', readOnly: false }],
        workflows: ['build'],
        hires: { 'build/implement': 'implementer' },
        schedules: {},
      },
    },
  ],
  'factories.create': [
    { name: 'filed at its name', walk: ({ door }) => filed(door, 'acme'), says: '/registry/factories/acme' },
    {
      name: 'REFUSED: a name taken is AlreadyExists, the first left as it was',
      walk: ({ door }) => {
        filed(door, 'acme');
        const again = act(door.factories.create(aFactory('acme', { volumes: [{ path: '/other', readOnly: false }] })));
        return { again, volumes: readFiled(door, 'acme').volumes };
      },
      says: { again: { refused: 'AlreadyExists' }, volumes: [{ path: '/repo', readOnly: false }] },
    },
    {
      name: 'REFUSED: a name taken names the Factory it is taken by, and the default factory is held under its own name',
      walk: ({ door }) => {
        filed(door, 'acme');
        return {
          taken: detailsOf(door.factories.create(aFactory('acme'))),
          held: detailsOf(door.factories.create(aFactory('default'))),
        };
      },
      says: {
        taken: { kind: 'Factory', name: 'acme' },
        held: { kind: 'Factory', name: 'default' },
      },
    },
    {
      name: 'REFUSED: a name that is no slug is Invalid, nothing filed',
      walk: ({ door }) => ({ made: act(door.factories.create(aFactory('Bad Name'))), list: done(door.factories.list()) }),
      says: { made: { refused: 'Invalid' }, list: ['default'] },
    },
    {
      name: 'REFUSED: the default factory is a Conflict, nothing filed',
      walk: ({ door }) => ({ made: act(door.factories.create(aFactory('default'))), list: done(door.factories.list()) }),
      says: { made: { refused: 'Conflict' }, list: ['default'] },
    },
    {
      name: 'a factory with no volume is filed: it is given its volumes after',
      walk: ({ door }) => ({ made: done(door.factories.create(aFactory('acme', { volumes: [] }))), list: done(door.factories.list()) }),
      says: { made: '/registry/factories/acme', list: ['default', 'acme'] },
    },
    {
      name: 'REFUSED: a volume named twice is Invalid, nothing filed',
      walk: ({ door }) => ({
        made: act(
          door.factories.create(
            aFactory('acme', {
              volumes: [
                { path: '/repo', readOnly: false },
                { path: '/repo', readOnly: true },
              ],
            }),
          ),
        ),
        list: done(door.factories.list()),
      }),
      says: { made: { refused: 'Invalid' }, list: ['default'] },
    },
  ],
  'factories.preview': [
    {
      name: 'a hire previewed answers the file and the factory the rewrite leaves, nothing written',
      walk: ({ door }) => {
        filed(door, 'acme', { workflows: ['build'] });
        const next = aFactory('acme', { workflows: ['build'], hires: { 'build/review': 'reviewer' } });
        const previewed = done(door.factories.preview(next));
        const kept = readFiled(door, 'acme').hires;
        done(door.factories.rewrite(next));
        return { file: previewed.file, kept, same: JSON.stringify(readFiled(door, 'acme')) === JSON.stringify(previewed.factory) };
      },
      says: { file: '/registry/factories/acme', kept: {}, same: true },
    },
    {
      name: 'REFUSED: as the rewrite is — Invalid, NotFound, and the default factory a Conflict',
      walk: ({ door }) => {
        filed(door, 'acme', { workflows: ['build'] });
        return [
          act(door.factories.preview(aFactory('acme', { workflows: ['build'], hires: { 'ship/land': 'shipper' } }))),
          act(door.factories.preview(aFactory('nobody'))),
          act(door.factories.preview(aFactory('default'))),
        ];
      },
      says: [{ refused: 'Invalid' }, { refused: 'NotFound' }, { refused: 'Conflict' }],
    },
  ],
  'factories.rewrite': [
    {
      name: 'a hire written is read back',
      walk: ({ door }) => {
        filed(door, 'acme', { workflows: ['build'] });
        const file = done(door.factories.rewrite(aFactory('acme', { workflows: ['build'], hires: { 'build/review': 'reviewer' } })));
        return { file, hires: readFiled(door, 'acme').hires };
      },
      says: { file: '/registry/factories/acme', hires: { 'build/review': 'reviewer' } },
    },
    {
      name: 'REFUSED: a hire into a workflow it does not offer is Invalid, nothing written',
      walk: ({ door }) => {
        filed(door, 'acme', { workflows: ['build'] });
        const written = act(door.factories.rewrite(aFactory('acme', { workflows: ['build'], hires: { 'ship/land': 'shipper' } })));
        return { written, hires: readFiled(door, 'acme').hires };
      },
      says: { written: { refused: 'Invalid' }, hires: {} },
    },
    {
      name: 'REFUSED: no factory is NotFound',
      walk: ({ door }) => act(door.factories.rewrite(aFactory('acme'))),
      says: { refused: 'NotFound' },
    },
    {
      name: 'REFUSED: the default factory is a Conflict, nothing written',
      walk: ({ door }) => ({ written: act(door.factories.rewrite(aFactory('default'))), list: done(door.factories.list()) }),
      says: { written: { refused: 'Conflict' }, list: ['default'] },
    },
    {
      name: 'filed at generation 1, a hire counts one change more, a schedule none, and a generation sent is not taken',
      walk: ({ door }) => {
        filed(door, 'acme', { workflows: ['build'] });
        const generation = () => readFiled(door, 'acme').generation;
        const filedAt = generation();
        done(door.factories.rewrite(aFactory('acme', { workflows: ['build'], hires: { 'build/review': 'reviewer' } })));
        const hired = generation();
        const schedule = { cron: '0 9 * * 1', brief: 'weekly', since };
        done(
          door.factories.rewrite(
            aFactory('acme', { workflows: ['build'], hires: { 'build/review': 'reviewer' }, schedules: { build: schedule } }),
          ),
        );
        const scheduled = generation();
        done(
          door.factories.rewrite(
            aFactory('acme', {
              workflows: ['build'],
              hires: { 'build/review': 'reviewer' },
              schedules: { build: schedule },
              generation: 9,
            }),
          ),
        );
        return { filedAt, hired, scheduled, sent: generation() };
      },
      says: { filedAt: 1, hired: 2, scheduled: 2, sent: 2 },
    },
  ],
  'factories.remove': [
    {
      name: 'removed, then NotFound on a read and on a second remove',
      walk: ({ door }) => {
        filed(door, 'acme');
        return {
          file: done(door.factories.remove(nameOf('acme'))),
          read: act(door.factories.read(nameOf('acme'))),
          again: act(door.factories.remove(nameOf('acme'))),
        };
      },
      says: { file: '/registry/factories/acme', read: { refused: 'NotFound' }, again: { refused: 'NotFound' } },
    },
    {
      name: 'REFUSED: the default factory is a Conflict, and still read',
      walk: ({ door }) => ({ removed: act(door.factories.remove(nameOf('default'))), read: done(door.factories.read(nameOf('default'))) }),
      says: { removed: { refused: 'Conflict' }, read: { kind: 'default', name: 'default' } },
    },
  ],
  'deletions.ask': [
    {
      name: 'asked, it is under way, and a second ask answers it as it stands',
      walk: ({ door }) => (filed(door, 'acme'), [stateOf(asked(door)), asked(door, 'delete').products]),
      says: ['removing', 'keep'],
    },
    {
      name: 'REFUSED: a name with no factory is NotFound, and the default factory a Conflict',
      walk: ({ door }) => [act(door.deletions.ask(nameOf('ghost'), ASK)), act(door.deletions.ask(nameOf('default'), ASK))],
      says: [{ refused: 'NotFound' }, { refused: 'Conflict' }],
    },
  ],
  'deletions.read': [
    {
      name: 'REFUSED: a factory whose delete nobody asked is NotFound',
      walk: ({ door }) => (filed(door, 'acme'), act(door.deletions.read(nameOf('acme')))),
      says: { refused: 'NotFound' },
    },
  ],
  'deletions.underway': [
    {
      name: 'the factories being deleted, by name',
      walk: ({ door }) => (filed(door, 'acme'), asked(door), done(door.deletions.underway()).map((one) => one.factory)),
      says: ['acme'],
    },
  ],
  'deletions.left': [
    {
      name: 'the factory itself is left, and nothing once no delete is under way',
      walk: ({ door }) => {
        filed(door, 'acme');
        const before = done(door.deletions.left(nameOf('acme'), 1));
        asked(door);
        return [before, done(door.deletions.left(nameOf('acme'), 1))?.factoryThere];
      },
      says: [undefined, true],
    },
  ],
  'deletions.learned': [
    {
      name: 'the transcripts left add up, each folder said once',
      walk: ({ door }) => {
        filed(door, 'acme');
        asked(door);
        for (const left of [1, 2]) done(door.deletions.learned(nameOf('acme'), { transcripts: { left, folders: ['/p'] } }));
        return done(door.deletions.read(nameOf('acme'))).transcripts;
      },
      says: { left: 3, folders: ['/p'] },
    },
  ],
  'deletions.over': [
    {
      name: 'said removed, a factory of the name may be made again, with no delete of its own',
      walk: ({ door }) => {
        filed(door, 'acme');
        asked(door);
        done(door.factories.remove(nameOf('acme')));
        const early = act(door.factories.create(aFactory('acme')));
        done(door.deletions.over(nameOf('acme')));
        const over = stateOf(done(door.deletions.read(nameOf('acme'))));
        filed(door, 'acme');
        return [early, over, act(door.deletions.read(nameOf('acme')))];
      },
      says: [{ refused: 'Conflict' }, 'removed', { refused: 'NotFound' }],
    },
  ],
  'factories.moveVolumes': [
    {
      name: 'a factory filed in one list of volumes is not moved, and nothing is left; an earlier shape is held by factory.store.test.ts',
      walk: ({ door }) => {
        filed(door, 'acme');
        return { moved: done(door.factories.moveVolumes()), volumes: readFiled(door, 'acme').volumes };
      },
      says: { moved: { moved: [], left: [], skillOverrides: [] }, volumes: [{ path: '/repo', readOnly: false }] },
    },
  ],
  'retention.read': [
    {
      name: 'no day of its own where none was set',
      walk: ({ door }) => done(door.retention.read(nameOf('acme'))),
      says: {},
    },
  ],
  'retention.write': [
    {
      name: 'read back as written, and none again once it sets none',
      walk: ({ door }) => {
        done(door.retention.write(nameOf('acme'), { succeeded: 1 }));
        const written = done(door.retention.read(nameOf('acme')));
        done(door.retention.write(nameOf('acme'), {}));
        return [written, done(door.retention.read(nameOf('acme')))];
      },
      says: [{ succeeded: 1 }, {}],
    },
  ],
  'access.read': [
    {
      name: 'record where none was written, for a factory and for the default one',
      walk: ({ door }) => [done(door.access.read(nameOf('acme'))), done(door.access.read(nameOf('default')))],
      says: ['record', 'record'],
    },
  ],
  'access.write': [
    {
      name: 'read back as written, and record once written record again; the default factory has a mode too',
      walk: ({ door }) => {
        done(door.access.write(nameOf('acme'), 'refuse'));
        done(door.access.write(nameOf('default'), 'refuse'));
        const written = [done(door.access.read(nameOf('acme'))), done(door.access.read(nameOf('default')))];
        done(door.access.write(nameOf('acme'), 'record'));
        return { written, after: done(door.access.read(nameOf('acme'))) };
      },
      says: { written: ['refuse', 'refuse'], after: 'record' },
    },
    {
      name: "a mode that changes counts one change more of the factory's generation; written again the same, it counts none",
      walk: ({ door }) => {
        filed(door, 'acme');
        done(door.access.write(nameOf('acme'), 'refuse'));
        const changed = readFiled(door, 'acme').generation;
        done(door.access.write(nameOf('acme'), 'refuse'));
        return { changed, same: readFiled(door, 'acme').generation };
      },
      says: { changed: 2, same: 2 },
    },
    {
      name: 'REFUSED: a name that is no slug is Invalid',
      walk: ({ door }) => act(door.access.write(nameOf('Bad Name'), 'refuse')),
      says: { refused: 'Invalid' },
    },
  ],
  'instruction.read': [
    {
      name: "none in its first folder where its file names no place; no factory is NotFound; the default factory's is a Conflict",
      walk: ({ door }) => {
        const none = act(door.instruction.read(nameOf('acme')));
        filed(door, 'acme');
        return { none, read: done(door.instruction.read(nameOf('acme'))), default: act(door.instruction.read(nameOf('default'))) };
      },
      says: {
        none: { refused: 'NotFound' },
        read: { name: 'acme', path: null, store: false, file: '/repo/NEMIA.md', words: null, error: null, stored: false },
        default: { refused: 'Conflict' },
      },
    },
  ],
  'instruction.write': [
    {
      name: 'kept in the store, written and read back, trimmed',
      walk: ({ door }) => {
        filed(door, 'acme', { instruction: { store: true } });
        const file = done(door.instruction.write(nameOf('acme'), '  Ship small.\n\n'));
        const { words, stored } = done(door.instruction.read(nameOf('acme')));
        return { file, words, stored };
      },
      says: { file: '<root>/factories/acme/NEMIA.md', words: 'Ship small.\n', stored: true },
    },
    {
      name: 'REFUSED: one kept in its first folder is a Conflict; blank words are Invalid; nothing written',
      walk: ({ door }) => {
        filed(door, 'acme');
        filed(door, 'kept', { instruction: { store: true } });
        return {
          folder: act(door.instruction.write(nameOf('acme'), 'Ship small.')),
          blank: act(door.instruction.write(nameOf('kept'), '  \n')),
          stored: done(door.instruction.read(nameOf('kept'))).stored,
        };
      },
      says: { folder: { refused: 'Conflict' }, blank: { refused: 'Invalid' }, stored: false },
    },
    {
      name: 'REFUSED: the default factory is a Conflict',
      walk: ({ door }) => act(door.instruction.write(nameOf('default'), 'Ship small.')),
      says: { refused: 'Conflict' },
    },
  ],
  'instruction.clear': [
    {
      name: 'cleared once, then nothing to clear; the default factory is a Conflict',
      walk: ({ door }) => {
        filed(door, 'acme', { instruction: { store: true } });
        done(door.instruction.write(nameOf('acme'), 'Ship small.'));
        return {
          first: done(door.instruction.clear(nameOf('acme'))),
          second: done(door.instruction.clear(nameOf('acme'))),
          default: act(door.instruction.clear(nameOf('default'))),
        };
      },
      says: { first: true, second: false, default: { refused: 'Conflict' } },
    },
  ],
  'home.remove': [
    {
      name: 'a file of the home taken out, the rest of the folder kept, then none to take; the default factory is a Conflict',
      walk: ({ door }) => {
        const bytes = new TextEncoder().encode('{}\n');
        const at = (file: string) => ({ path: file, mode: 0o644, bytes });
        const wiring = { path: 'tree/factory.json', mode: 0o644, bytes: new TextEncoder().encode('{"workflows":[],"hires":{}}\n') };
        done(door.folder.place(nameOf('acme'), [wiring, ...['tree/home/notes/a.json', 'tree/home/b.json'].map(at)]));
        filed(door, 'acme', { template: { source: '/t/team', version: '1.0.0' } });
        return {
          first: done(door.home.remove(nameOf('acme'), 'notes/a.json')),
          second: done(door.home.remove(nameOf('acme'), 'notes/a.json')),
          left: done(door.folder.read(nameOf('acme')))
            .files.map((file) => file.path)
            .filter((file) => file.startsWith('tree/home/')),
          default: act(door.home.remove(nameOf('default'), 'b.json')),
        };
      },
      says: { first: true, second: false, left: ['tree/home/b.json'], default: { refused: 'Conflict' } },
    },
  ],
  'servers.read': [{ name: 'none where none was written', walk: ({ door }) => done(door.servers.read(nameOf('acme'))), says: {} }],
  'servers.write': [
    {
      name: 'read back as written, and gone once none is left',
      walk: ({ door }) => {
        done(door.servers.write(nameOf('acme'), { docs: { type: 'http', url: 'https://docs.example/mcp' } }));
        const written = done(door.servers.read(nameOf('acme')));
        done(door.servers.write(nameOf('acme'), {}));
        return { written, after: done(door.servers.read(nameOf('acme'))) };
      },
      says: { written: { docs: { type: 'http', url: 'https://docs.example/mcp' } }, after: {} },
    },
    {
      name: 'the default factory keeps servers of its own, every run and card that names no factory running in it',
      walk: ({ door }) => {
        done(door.servers.write(nameOf('default'), { docs: { type: 'http', url: 'https://docs.example/mcp' } }));
        return { read: done(door.servers.read(nameOf('default'))), list: done(door.factories.list()) };
      },
      says: { read: { docs: { type: 'http', url: 'https://docs.example/mcp' } }, list: ['default'] },
    },
  ],
  'status.read': [
    {
      name: 'none where the controller observed none',
      walk: ({ door }) => ({ read: done(door.status.read(nameOf('acme'))) }),
      says: { read: undefined },
    },
    {
      name: 'what was written, as it was written',
      walk: ({ door }) => {
        done(door.status.write(nameOf('acme'), aStatus('1.0.0')));
        return done(door.status.read(nameOf('acme')))?.version;
      },
      says: '1.0.0',
    },
  ],
  'status.write': [
    {
      name: 'a change is written and answers true, the same status again answers false',
      walk: ({ door }) => {
        const first = done(door.status.write(nameOf('acme'), aStatus('1.0.0')));
        const same = done(door.status.write(nameOf('acme'), aStatus('1.0.0')));
        const changed = done(door.status.write(nameOf('acme'), aStatus('1.1.0')));
        return { first, same, changed, read: done(door.status.read(nameOf('acme')))?.version };
      },
      says: { first: true, same: false, changed: true, read: '1.1.0' },
    },
    {
      name: 'the factory removed, its status goes with it',
      walk: ({ door }) => {
        filed(door, 'acme');
        done(door.status.write(nameOf('acme'), aStatus('1.0.0')));
        done(door.factories.remove(nameOf('acme')));
        return { read: done(door.status.read(nameOf('acme'))) };
      },
      says: { read: undefined },
    },
  ],
  'rules.read': [
    {
      name: 'none where none was written; no factory is NotFound',
      walk: ({ door }) => {
        const none = act(door.rules.read(nameOf('acme')));
        filed(door, 'acme');
        return { none, read: done(door.rules.read(nameOf('acme'))) };
      },
      says: { none: { refused: 'NotFound' }, read: { file: '<root>/factories/acme/RULES.md', words: null, error: null } },
    },
    {
      name: 'REFUSED: the default factory, which keeps none, is a Conflict',
      walk: ({ door }) => act(door.rules.read(nameOf('default'))),
      says: { refused: 'Conflict' },
    },
  ],
  'rules.write': [
    {
      name: 'read back as written, trimmed',
      walk: ({ door }) => {
        filed(door, 'acme');
        const file = done(door.rules.write(nameOf('acme'), '  Say what you changed.\n\n'));
        return { file, read: done(door.rules.read(nameOf('acme'))) };
      },
      says: {
        file: '<root>/factories/acme/RULES.md',
        read: { file: '<root>/factories/acme/RULES.md', words: 'Say what you changed.', error: null },
      },
    },
    {
      name: 'REFUSED: blank rules are Invalid, nothing written',
      walk: ({ door }) => {
        filed(door, 'acme');
        return { written: act(door.rules.write(nameOf('acme'), '  \n')), read: done(door.rules.read(nameOf('acme'))) };
      },
      says: { written: { refused: 'Invalid' }, read: { file: '<root>/factories/acme/RULES.md', words: null, error: null } },
    },
    {
      name: 'REFUSED: the default factory is a Conflict',
      walk: ({ door }) => act(door.rules.write(nameOf('default'), 'Say what you changed.')),
      says: { refused: 'Conflict' },
    },
  ],
  'rules.clear': [
    {
      name: 'cleared once, then nothing to clear',
      walk: ({ door }) => {
        filed(door, 'acme');
        done(door.rules.write(nameOf('acme'), 'Say what you changed.'));
        return { first: done(door.rules.clear(nameOf('acme'))), second: done(door.rules.clear(nameOf('acme'))) };
      },
      says: { first: true, second: false },
    },
    {
      name: 'REFUSED: the default factory is a Conflict',
      walk: ({ door }) => act(door.rules.clear(nameOf('default'))),
      says: { refused: 'Conflict' },
    },
  ],
};
