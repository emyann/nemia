/**
 * The uploads' contract (`Uploads`, `src/store-files/uploads.store.ts`), as walks (`door-walks.ts`, awaited by `walkedOn`): every method's
 * rows, run on the rooted keyspace and on the memory stand-in by `src/store-files/uploads.test.ts`. A File kept is read back in its own
 * namespace alone, its digest sha256 of its bytes, and named by its pointer; one let go of is read nowhere and its bytes are gone. The
 * prune lets go of a File past its day, and keeps one an inbox card names (a card that does not read included) and one a live record of
 * the keyspace points to, until that record is gone. A namespace the store keeps no Files under is begun nothing, and a File's record is
 * checked by objects' `FileObject`. `names` names every File with a row.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { FILE_KEPT_FOR, type FileObject } from 'objects';
import type { Keyspace } from '../src/keyspace/keyspace.store.ts';
import { uploadsDir } from '../src/store-files/paths.store.ts';
import type { UploadsShape } from '../src/store-files/uploads.store.ts';
import type { AsyncDoorWalk, DoorSide } from './door-walks.ts';
import { acted, settled } from './door-walks.ts';

/** A side of the uploads: the door, its root, and the keyspace it holds its records in, where a walk points a record of its own. */
export type FileSide = DoorSide<UploadsShape> & { readonly keyspace: () => Promise<Keyspace> };

type Walk = Omit<AsyncDoorWalk<UploadsShape>, 'walk'> & { readonly walk: (side: FileSide) => Promise<unknown> };

/**
 * A card named `name` in the empty namespace made, its `card_files` row naming the File `file` of `namespace`: what the Card door writes
 * of a card whose text names a File.
 * @param ks The keyspace the card is made in.
 * @param name The card's name.
 * @param namespace The File's namespace.
 * @param file The File's id.
 */
const cardNaming = (ks: Keyspace, name: string, namespace: string, file: string) =>
  Effect.runPromise(
    ks.within((tx) =>
      Effect.gen(function* () {
        yield* tx.put('cards', { verb: 'create', namespace: '', name, expected: null, columns: { filed_at: '', doc: '{}' }, files: [] });
        yield* tx.rows.run('INSERT INTO card_files (card_namespace, card, namespace, file) VALUES (?, ?, ?, ?)', [
          '',
          name,
          namespace,
          file,
        ]);
      }),
    ),
  );

/**
 * The card `name` deleted.
 * @param ks The keyspace the card is in.
 * @param name The card's name.
 */
const cardDropped = (ks: Keyspace, name: string) =>
  Effect.runPromise(ks.within((tx) => tx.put('cards', { verb: 'delete', namespace: '', name, expected: null, columns: {}, files: [] })));

/** The time the walks run at. */
export const NOW = Date.parse('2026-11-16T00:00:00.000Z');

/** The bytes a walk uploads. */
const BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0xff, 0x00]);

/** sha256 of `bytes`, as a digest. */
export const digestOf = (bytes: Buffer) => `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`;

/**
 * A File of `namespace` uploaded through `door` at `at`, its bytes written in two pieces, and kept.
 * @param door The uploads.
 * @param namespace The namespace it is uploaded to.
 * @param at When it is uploaded, in milliseconds.
 * @param bytes Its bytes.
 */
async function uploaded(door: UploadsShape, namespace: string, at = NOW, bytes = BYTES) {
  const begun = await settled(door.uploads.begin(namespace, at));
  if (begun === undefined) throw new Error(`no file is begun in ${namespace}`);
  begun.write(bytes.subarray(0, 2));
  begun.write(bytes.subarray(2));
  begun.close();
  return settled(
    door.uploads.keep(namespace, {
      id: begun.id,
      name: 'shot.png',
      mediaType: 'image/png',
      size: bytes.length,
      digest: begun.digest(),
      createdAt: new Date(at).toISOString(),
    } satisfies FileObject),
  );
}

/** Two days before the walks run: a File uploaded then is past its day. */
const OLD = NOW - 2 * FILE_KEPT_FOR;

/** A card filed in the inbox of `root` whose text is `text`. */
function carded(root: string, name: string, text: string) {
  fs.mkdirSync(path.join(root, 'inbox'), { recursive: true });
  fs.writeFileSync(path.join(root, 'inbox', name), text);
}

/** What a walk reads of a File held: its name, its digest against its bytes', and whether its bytes are there. */
const seen = (held: { readonly file: FileObject; readonly path: string } | undefined) =>
  held && { name: held.file.name, digest: held.file.digest === digestOf(fs.readFileSync(held.path)), bytes: fs.existsSync(held.path) };

export const FILE_WALKS: Readonly<Record<string, readonly Walk[]>> = {
  'uploads.begin': [
    {
      name: 'a File begun in a namespace kept has an id of its own',
      walk: async ({ door }) => {
        const a = await settled(door.uploads.begin('acme', NOW));
        const b = await settled(door.uploads.begin('default', NOW));
        return [/^file_[0-9a-f]{32}$/.test(a?.id ?? ''), a?.id !== b?.id];
      },
      says: [true, true],
    },
    {
      name: 'REFUSED: a namespace the store keeps no Files under, or a name that climbs out, is begun nothing',
      walk: async ({ door }) =>
        Promise.all(['..', '../x', 'A', ''].map(async (namespace) => (await settled(door.uploads.begin(namespace, NOW))) === undefined)),
      says: [true, true, true, true],
    },
  ],
  'uploads.keep': [
    {
      name: 'a File kept answers its file object, its digest sha256 of its bytes',
      walk: async ({ door }) => {
        const file = await uploaded(door, 'acme');
        return { id: /^file_[0-9a-f]{32}$/.test(file.id), digest: file.digest === digestOf(BYTES), size: file.size };
      },
      says: { id: true, digest: true, size: BYTES.length },
    },
    {
      name: 'REFUSED Invalid: a File whose digest is none',
      walk: async ({ door }) => {
        const begun = await settled(door.uploads.begin('acme', NOW));
        return acted(
          door.uploads.keep('acme', {
            id: begun?.id ?? '',
            name: 'a',
            mediaType: 'text/plain',
            size: 0,
            digest: 'md5:00',
            createdAt: new Date(NOW).toISOString(),
          }),
        );
      },
      says: { refused: 'Invalid' },
    },
    {
      name: 'REFUSED NotFound: a File never begun',
      walk: ({ door }) =>
        acted(
          door.uploads.keep('acme', {
            id: `file_${'0'.repeat(32)}`,
            name: 'a',
            mediaType: 'text/plain',
            size: 0,
            digest: digestOf(Buffer.alloc(0)),
            createdAt: new Date(NOW).toISOString(),
          }),
        ),
      says: { refused: 'NotFound' },
    },
  ],
  'uploads.read': [
    {
      name: 'a File kept is read in its own namespace, its bytes as they were written, and in no other',
      walk: async ({ door }) => {
        const file = await uploaded(door, 'acme');
        return [
          seen(await settled(door.uploads.read('acme', file.id))),
          await settled(door.uploads.read('other', file.id)),
          await settled(door.uploads.read('default', file.id)),
        ];
      },
      says: [{ name: 'shot.png', digest: true, bytes: true }, undefined, undefined],
    },
    {
      name: 'an id that is none, or that climbs out, reads nothing',
      walk: async ({ door }) =>
        Promise.all(
          ['file_x', '../file_0', `file_${'0'.repeat(32)}`].map(async (id) => (await settled(door.uploads.read('acme', id))) === undefined),
        ),
      says: [true, true, true],
    },
    {
      name: 'a File whose bytes are gone reads nothing',
      walk: async ({ door, root }) => {
        const file = await uploaded(door, 'acme');
        fs.rmSync(path.join(uploadsDir(root, 'acme'), file.id));
        return settled(door.uploads.read('acme', file.id));
      },
      says: undefined,
    },
  ],
  'uploads.drop': [
    {
      name: 'a File let go of on its way, or kept, reads nothing, and nothing of it is left',
      walk: async ({ door, root }) => {
        const begun = await settled(door.uploads.begin('acme', NOW));
        begun?.write(Buffer.from('half'));
        begun?.close();
        await settled(door.uploads.drop('acme', begun?.id ?? ''));
        const kept = await uploaded(door, 'acme');
        await settled(door.uploads.drop('acme', kept.id));
        return [await settled(door.uploads.read('acme', kept.id)), fs.readdirSync(uploadsDir(root, 'acme'))];
      },
      says: [undefined, []],
    },
    {
      name: 'REFUSED Conflict: a File a live card names, kept with its bytes',
      walk: async ({ door, keyspace }) => {
        const file = await uploaded(door, 'acme');
        const ks = await keyspace();
        await cardNaming(ks, 'one', 'acme', file.id);
        return [await acted(door.uploads.drop('acme', file.id)), seen(await settled(door.uploads.read('acme', file.id)))?.bytes];
      },
      says: [{ refused: 'Conflict' }, true],
    },
  ],
  'uploads.pruned': [
    {
      name: 'a File past its day is let go of, a younger one kept',
      walk: async ({ door }) => {
        const young = await uploaded(door, 'default', NOW - FILE_KEPT_FOR + 60 * 60 * 1000);
        const old = await uploaded(door, 'acme', OLD);
        const gone = await settled(door.uploads.pruned(NOW));
        return [
          gone.length === 1 && gone[0] === `acme/${old.id}`,
          await settled(door.uploads.read('acme', old.id)),
          seen(await settled(door.uploads.read('default', young.id)))?.bytes,
        ];
      },
      says: [true, undefined, true],
    },
    {
      name: 'a File past its day an inbox card names is kept, by a card that does not read too, and let go of once no card names it',
      walk: async ({ door, root }) => {
        const named = await uploaded(door, 'acme', OLD);
        const strayNamed = await uploaded(door, 'acme', OLD);
        carded(root, 'one.md', `---\nfiles:\n  - file: ${named.id}\n---\nA card.\n`);
        carded(root, 'broken.md', `---\n: : not yaml [\n---\n${strayNamed.id}\n`);
        const first = await settled(door.uploads.pruned(NOW));
        fs.rmSync(path.join(root, 'inbox', 'one.md'));
        const second = await settled(door.uploads.pruned(NOW));
        return [
          first,
          second.length === 1 && second[0] === `acme/${named.id}`,
          seen(await settled(door.uploads.read('acme', strayNamed.id)))?.bytes,
        ];
      },
      says: [[], true, true],
    },
    {
      name: 'a File past its day a live card names is kept, and let go of once that record is gone',
      walk: async ({ door, keyspace }) => {
        const file = await uploaded(door, 'acme', OLD);
        const ks = await keyspace();
        await cardNaming(ks, 'one', 'acme', file.id);
        const first = await settled(door.uploads.pruned(NOW));
        const kept = seen(await settled(door.uploads.read('acme', file.id)))?.bytes;
        await cardDropped(ks, 'one');
        const second = await settled(door.uploads.pruned(NOW));
        return [first, kept, second.length, await settled(door.uploads.read('acme', file.id))];
      },
      says: [[], true, 1, undefined],
    },
    {
      name: 'an upload lets go of what is past its day first',
      walk: async ({ door }) => {
        const old = await uploaded(door, 'acme', OLD);
        await uploaded(door, 'acme');
        return settled(door.uploads.read('acme', old.id));
      },
      says: undefined,
    },
  ],
  'uploads.pointer': [
    {
      name: 'a File kept is named by its key and its pointer: its id, media type, size and digest',
      walk: async ({ door }) => {
        const file = await uploaded(door, 'acme');
        const pointed = await settled(door.uploads.pointer('acme', file.id));
        return [
          pointed?.key === `/registry/files/acme/${file.id}`,
          pointed && { ...pointed.pointer, file: pointed.pointer.file === file.id, digest: pointed.pointer.digest === digestOf(BYTES) },
        ];
      },
      says: [true, { file: true, mediaType: 'image/png', size: BYTES.length, digest: true }],
    },
    {
      name: 'a File not kept has none',
      walk: ({ door }) => settled(door.uploads.pointer('acme', `file_${'0'.repeat(32)}`)),
      says: undefined,
    },
  ],
  'uploads.names': [
    {
      name: 'every File with a row is named by its namespace and id, one let go of and a part no row is made for are not',
      walk: async ({ door }) => {
        const here = await uploaded(door, 'acme');
        const other = await uploaded(door, 'default');
        const gone = await uploaded(door, 'acme');
        await settled(door.uploads.drop('acme', gone.id));
        (await settled(door.uploads.begin('acme', NOW)))?.close();
        const names = await settled(door.uploads.names());
        return [names.size, names.has(`acme/${here.id}`), names.has(`default/${other.id}`)];
      },
      says: [2, true, true],
    },
  ],
};
