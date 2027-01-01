/**
 * The records a store still holds as files, as releases before the database kept them: listed once, by the keyspace's loader
 * (`keyspace.store.ts`), before this release migrates a store it never opened, and never again. Which name is a record is
 * `formerRecordOf`'s; whether it is one its own door takes is each door's own check, so a file the import would have left is no reason to
 * refuse a store. It reads names, and opens, moves and removes nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Option, Schema } from 'effect';
import type { FormerKind } from '../../contracts/former-record.contract.ts';
import { DEFAULT_NAMESPACE, factoryNameRefusal } from '../factory/factory.ts';
import { SubscriptionName } from '../feed/feed.model.ts';
import { CardName } from '../inbox/inbox.model.ts';
import { namespaceKept, UPLOAD_ID } from '../store-files/index.ts';
import { formerRecordOf } from './former-records.ts';

/** A record left as a file: its kind, and where it is from the store's root. */
export type FormerRecord = { readonly kind: FormerKind; readonly at: string };

/** The folders of the store whose own files were records, and those whose records were in a folder of theirs. */
const DIRECT = ['inbox', 'queue', 'tokens', 'person-tokens', 'subscriptions', 'factories'] as const;
const WITHIN = ['factories', 'files'] as const;

/** The entries of `dir`, by name; none where it is not there. */
const entriesOf = (dir: string) => {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT' || (err as NodeJS.ErrnoException).code === 'ENOTDIR') return [];
    throw err;
  }
};

/** Whether the entry `entry`, at `at`, is a folder or a link to one: a person may keep a factory's folder elsewhere and link it. */
const isFolder = (at: string, entry: fs.Dirent) =>
  entry.isDirectory() || (entry.isSymbolicLink() && fs.statSync(at, { throwIfNoEntry: false })?.isDirectory() === true);

/** `name` with `end` taken off, as it is where it does not end so. */
const without = (name: string, end: string) => (name.endsWith(end) ? name.slice(0, -end.length) : name);

/** Whether `name` is one `OnCreate` takes. */
const taken = (model: typeof CardName.OnCreate | typeof SubscriptionName.OnCreate, name: string) =>
  Option.isSome(Schema.decodeUnknownOption(model as Schema.Codec<string, string>)(name));

const isDigest = (name: string) => /^[0-9a-f]{64}$/.test(name);

/** Whether the door of each kind takes a file's name, `inside` the folder it is in where its folder is not the store's own. */
const TAKEN: Readonly<Record<FormerKind, (name: string, inside: string | null) => boolean>> = {
  card: (name) => taken(CardName.OnCreate, without(name, '.md')),
  'card-try': (name) => taken(CardName.OnCreate, without(name, '.json')),
  'session-token': (name) => isDigest(without(name, '.json')),
  'standing-token': (name) => isDigest(without(name, '.json')),
  subscription: (name) => taken(SubscriptionName.OnCreate, without(without(name, '.json'), '.state')),
  factory: (name, inside) =>
    inside === null
      ? without(name, '.json') !== DEFAULT_NAMESPACE && factoryNameRefusal(without(name, '.json')) === undefined
      : factoryNameRefusal(inside) === undefined,
  upload: (name, inside) => namespaceKept(inside ?? '') && UPLOAD_ID.test(without(name, '.json')),
  run: () => true,
};

/** The files directly in `dir`, those of `inside` of `folder`, that are records. */
const recordsIn = (home: string, folder: string, inside: string | null, fresh: boolean) =>
  entriesOf(path.join(home, folder, inside ?? '')).flatMap((entry) => {
    if (!entry.isFile()) return [];
    const kind = formerRecordOf({ folder, inside, name: entry.name }, fresh);
    if (kind === null || !TAKEN[kind](entry.name, inside)) return [];
    if (kind === 'upload' && !fs.existsSync(path.join(home, folder, inside ?? '', without(entry.name, '.json')))) return [];
    return [{ kind, at: path.posix.join(folder, inside ?? '', entry.name) } satisfies FormerRecord];
  });

/**
 * The records the store `home` still holds as files, none where it holds none or is not there.
 * @param home The store's root folder.
 * @param fresh Whether the store has no database yet: only such a store is asked of its runs, which every database already holds.
 */
export const formerRecordsLeft = (home: string, fresh: boolean) => [
  ...[...DIRECT, ...(fresh ? (['runs'] as const) : [])].flatMap((folder) => recordsIn(home, folder, null, fresh)),
  ...WITHIN.flatMap((folder) =>
    entriesOf(path.join(home, folder))
      .filter((entry) => isFolder(path.join(home, folder, entry.name), entry))
      .flatMap((entry) => recordsIn(home, folder, entry.name, fresh)),
  ),
];

/** How many records a refusal names before it says how many more there are. */
const NAMED = 5;

/** The last release that imports every kind of record but a run, and the last that imports a run too. */
const IMPORTS = 'v1.124.0';
const IMPORTS_RUNS = 'v1.72.0';

/** The last migration `IMPORTS` knows: it opens no database a later one migrated. */
const IMPORTS_SCHEMA = 26;

/**
 * The release that imports `left` and still opens a database at the migration `file`, null where only the one that migrated it does.
 * @param left The records left.
 * @param file The last migration the store's database recorded, 0 where it has none.
 */
export const importedBy = (left: readonly FormerRecord[], file: number) => {
  if (left.some((one) => one.kind === 'run')) return IMPORTS_RUNS;
  return file > IMPORTS_SCHEMA ? null : IMPORTS;
};

/** The command that installs `release`. */
const importer = (release: string | null) =>
  release === null
    ? 'install again the release this store was last opened with, which does (`nemia upgrade <its tag>`)'
    : `install ${release}, which does (\`nemia upgrade ${release}\`)`;

/**
 * What a store is refused with while it holds old records: how many, where the first are, and what imports them.
 * @param left The records left, at least one.
 * @param file The last migration the store's database recorded, 0 where it has none.
 */
export const formerRefusal = (left: readonly FormerRecord[], file: number) => {
  const more = left.length > NAMED ? ` and ${left.length - NAMED} more` : '';
  const named = left.slice(0, NAMED).map((one) => one.at);
  const uploads = left.some((one) => one.kind === 'upload') ? ', send one file to a card, which imports the uploads' : '';
  return `the store still holds ${left.length} ${left.length === 1 ? 'record' : 'records'} an earlier release kept as files, which this release does not import: ${named.join(', ')}${more}. To import them, ${importer(importedBy(left, file))}, start the daemon${uploads}, then upgrade again. One that is still there after that does not read as a record: move it out of the store. Nothing was changed.`;
};
