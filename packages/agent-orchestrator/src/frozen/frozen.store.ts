/**
 * What a run freezes, kept once in the store under the digest of its content: the workflow folder (`WF_WORKFLOW_FILES`), the carried folder
 * (`WF_CARRIED_FILES`), the dependencies' plugin, the parsed steps (`steps.json`) and each step's rendered agent folder are each
 * `<WF_ROOT>/frozen/<hex>/` (`frozenDir`),
 * `<hex>` the digest of what it holds, shared by every run that froze the same content, with a record of its own at
 * `/registry/frozen/<hex>` (`FrozenDoor`); a run's record names each by its hex and points to each record (`frozenKeysOf`), so the keyspace
 * refuses to delete content a live run names. Its checks and sessions are told the folders, so a script a check line runs is the
 * one the run
 * took at `nemia start`, or at the pass that last moved its pins (`renderAgain`), whatever the folder holds now.
 *
 * Written once per content and never again: into a sibling folder first, then renamed into place, so a reader never sees half a copy;
 * content the store holds is not written twice. Every directory and file's write bits are cleared. Deleting a run leaves its
 * frozen content for the
 * daemon's sweep (`pruned`, `src/frozen/sweep.verb.ts`), which removes what no run names once a day has passed since it was last kept.
 * The factory's home is kept the same way (`runHomeAt`), and is the folder each local session of a run starts in. Every folder of content
 * and every file of it is written without its write bits, so a session that starts there cannot change it.
 */
import { ADDED_FOLDER_READS } from 'agent-runtime/vocabulary';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { SkillApplies } from '../../contracts/due-applies.contract.ts';
import type { Run } from '../record/record.ts';
import { appliesOf } from '../skills/index.ts';
import { Context, Effect, Option, Schema } from 'effect';
import { fromThrow, rootedDoor } from '../door/door.store.ts';
import { raced } from '../runs/marks.store.ts';
import { keyspaceAt, keyspaceFile, type DocRecord, type Keyspace } from '../keyspace/keyspace.store.ts';
import { frozenDir } from '../record/places.store.ts';
import { formerHomeOf } from './former.store.ts';
import { workflowFilesDigest, workflowFilesOf, type WorkflowFile } from './files.store.ts';
import { FROZEN_KEPT_FOR, frozenKey, frozenLetGo } from './frozen-keys.ts';
import { Conflict, type Refusal } from '../refusal/refusal.ts';
import { CARRIED_FOLDER, GIVEN_FOLDER, HOME_FOLDER } from '../step/step.ts';

/**
 * The home folder of a factory's tree (`tree`), `home/` in it, where its template gave one.
 * @param tree The factory's tree, or undefined for a factory made by hand, which has none.
 */
const homeDirOf = (tree: string | undefined) => (tree === undefined ? undefined : path.join(tree, HOME_FOLDER));

/**
 * The factory's home in its tree (`homeDirOf`), where it is a folder; undefined where the factory has no tree or its tree no `home/`.
 * A look at the folder alone, none of its files read.
 * @param tree The factory's tree, or undefined for a factory made by hand.
 */
export const homeAt = (tree: string | undefined) => {
  const dir = homeDirOf(tree);
  return dir !== undefined && fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory() ? dir : undefined;
};

/**
 * Every file of the factory's home in its tree (`homeAt`), read and refused as `workflowFilesOf` reads and refuses them; undefined
 * where the factory has no tree or its tree no `home/`.
 * @param tree The factory's tree, or undefined for a factory made by hand.
 */
export const homeFilesOf = (tree: string | undefined) => {
  const dir = homeAt(tree);
  return dir === undefined ? undefined : workflowFilesOf(dir);
};

/**
 * The folder a run's local sessions start in (`sessionStart`), its factory's home: the one kept in the store (`frozen/<hex>`,
 * `Run.frozenHome`), shared and read-only; else the run's own copy of a run started before the store kept it (`Run.homeFiles`), until the
 * home conversion (`homeConverted`) keeps that in the store; undefined where the run froze no home.
 * @param home The store's root.
 * @param run The run: its id and the digest of its home.
 */
export const runHomeAt = (home: string, run: Pick<Run, 'id' | 'frozenHome' | 'homeFiles'>) =>
  run.frozenHome !== undefined
    ? frozenDir(home, run.frozenHome)
    : run.homeFiles === undefined
      ? undefined
      : formerHomeOf(home, run.id, run.homeFiles);

/**
 * The carried folder of the workflow at `workflowDir`: `carried/` beside it, the files the workflows of its folder share.
 * @param workflowDir The workflow's folder.
 */
export const carriedDirOf = (workflowDir: string) => path.join(path.dirname(path.resolve(workflowDir)), CARRIED_FOLDER);

/**
 * Every file of the carried folder beside the workflow at `workflowDir`, read and refused as `workflowFilesOf` reads and refuses them;
 * undefined where no such folder is there.
 * @param workflowDir The workflow's folder, beside which the carried folder lies.
 */
export const carriedFilesOf = (workflowDir: string) => {
  const dir = carriedDirOf(workflowDir);
  return fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory() ? workflowFilesOf(dir) : undefined;
};

/** The directories under `dir` and `dir` itself, deepest first. */
const directoriesUnder = (dir: string) =>
  [
    dir,
    ...fs
      .readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => path.join(e.parentPath, e.name)),
  ].sort((a, b) => b.split(path.sep).length - a.split(path.sep).length);

/**
 * Gives write back to every directory under `dir` and to `dir`, so what holds it can be removed: a folder of the store is kept read-only.
 * @param dir The folder.
 */
function writable(dir: string) {
  let found: string[];
  try {
    found = directoriesUnder(dir);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw err;
  }
  for (const each of found.reverse()) fs.chmodSync(each, 0o755);
}

/**
 * Copies `files`, a folder as read, under its digest into `parent`, and answers the hex. A content already there is kept as it is and not
 * written again. Written into a sibling folder and renamed into place, each file and, last, each directory with its write bits
 * cleared; the sibling is
 * removed where a write fails, and the error thrown.
 * @param parent The folder the content's own folder is made in.
 * @param files The folder's files, sorted by path (`workflowFilesOf`).
 */
function freezeAt(parent: string, files: readonly WorkflowFile[]) {
  const hex = workflowFilesDigest(files);
  const target = path.join(parent, hex);
  if (fs.existsSync(target)) return hex;
  fs.mkdirSync(parent, { recursive: true });
  const temp = fs.mkdtempSync(path.join(parent, `.${hex.slice(0, 12)}-`));
  try {
    for (const file of files) {
      const to = path.join(temp, ...file.path.split('/'));
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.writeFileSync(to, file.bytes);
      fs.chmodSync(to, file.mode & 0o555);
    }
    for (const dir of directoriesUnder(temp)) fs.chmodSync(dir, 0o555);
    fs.renameSync(temp, target);
  } catch (err) {
    writable(temp);
    fs.rmSync(temp, { recursive: true, force: true });
    if (fs.existsSync(target)) return hex;
    throw err;
  }
  return hex;
}

/** The Frozen door's shape: content kept once, its bytes and then its record. */
export type FrozenDoorShape = {
  readonly frozen: {
    readonly keep: (files: readonly WorkflowFile[]) => Effect.Effect<string, Refusal>;
    readonly pruned: (now: number) => Effect.Effect<readonly string[], Refusal>;
  };
};

/** A content's record as the door writes it: when it was first kept and when last, as dates. */
const FrozenRecord = Schema.Struct({ createdAt: Schema.optionalKey(Schema.String), keptAt: Schema.optionalKey(Schema.String) });

/** A record's value decoded: none where it does not read. */
const recordIn = Schema.decodeUnknownOption(Schema.fromJsonString(FrozenRecord));

/** When a record's content was last kept, in milliseconds: its `keptAt`, else its `createdAt`, else 0 where it does not read. */
function keptAtOf(value: string) {
  const read = Option.getOrUndefined(recordIn(value));
  for (const stamp of [read?.keptAt, read?.createdAt]) {
    const time = stamp === undefined ? Number.NaN : Date.parse(stamp);
    if (!Number.isNaN(time)) return time;
  }
  return 0;
}

/** A content's folder name: its digest, 64 hexadecimal digits. */
const CONTENT = /^[0-9a-f]{64}$/;

/** A folder a write left half done: a sibling of its content, `.<hex12>-<random>`. */
const HALF_WRITTEN = /^\.[0-9a-f]{12}-/;

/** A folder the sweep moved aside once it had deleted or found no record of its content. */
const ASIDE = '.gone-';

/** The names of the entries of `dir`, none where it is not there. */
const entriesOf = (dir: string) => {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
};

/** Moves the folder `name` of `parent` aside to a name of its own beside it and answers that path; undefined where it is not there. */
function movedAside(parent: string, name: string) {
  const to = path.join(parent, `${ASIDE}${name}-${crypto.randomBytes(6).toString('hex')}`);
  try {
    fs.renameSync(path.join(parent, name), to);
    return to;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
}

/** Removes folders off the event loop, whatever they hold. */
const removed = (dirs: readonly string[]) =>
  Effect.tryPromise({
    try: () =>
      Promise.all(
        dirs.map(async (dir) => {
          writable(dir);
          await fs.promises.rm(dir, { recursive: true, force: true });
        }),
      ),
    catch: (err) =>
      new Conflict({
        message: `frozen content moved aside could not be removed: ${String(err)}; the next sweep tries again.`,
        details: {},
      }),
  });

/** What a sweep did with the content it let go of: the digests, and the folders moved aside to remove. */
type LetGo = { readonly gone: string[]; readonly aside: string[] };

/**
 * Each record past its grace deleted through the keyspace, which refuses while a run names it, and its folder moved aside in the same
 * transaction: a refused one is kept, whole.
 */
const recordsLetGo = (keyspace: Keyspace, parent: string, records: readonly DocRecord[], now: number) =>
  Effect.gen(function* () {
    const done: LetGo = { gone: [], aside: [] };
    for (const record of records) {
      const hex = record.key.slice(frozenKey('').length);
      if (frozenLetGo({ kind: 'record', keptAt: keptAtOf(record.value) }, now, FROZEN_KEPT_FOR) !== 'delete') continue;
      const moved = yield* Effect.result(
        keyspace.within((tx) =>
          Effect.gen(function* () {
            yield* tx.docWrite(record.key, { verb: 'delete', expected: record.revision, value: '' });
            return yield* fromThrow(() => movedAside(parent, hex));
          }),
        ),
      );
      if (moved._tag === 'Failure') continue;
      done.gone.push(hex);
      if (moved.success !== undefined) done.aside.push(moved.success);
    }
    return done;
  });

/** A folder with no record, moved aside where no record has been made since: undefined where one has. */
const strayAside = (keyspace: Keyspace, parent: string, hex: string) =>
  keyspace
    .within((tx) =>
      Effect.gen(function* () {
        if ((yield* tx.docGet(frozenKey(hex))) !== undefined) return undefined;
        return yield* fromThrow(() => movedAside(parent, hex));
      }),
    )
    .pipe(Effect.catchTag('KeyRefused', (err) => Effect.fail(raced(err))));

/** What of a folder of the store is the sweep's to remove at `now`, none where a record names it or it is within its grace. */
function removable(parent: string, name: string, named: ReadonlySet<string>, now: number) {
  if (name.startsWith(ASIDE)) return true;
  if (CONTENT.test(name) ? named.has(frozenKey(name)) : !HALF_WRITTEN.test(name)) return false;
  const written = fs.statSync(path.join(parent, name), { throwIfNoEntry: false })?.mtimeMs;
  return written !== undefined && frozenLetGo({ kind: 'stray', writtenAt: Math.floor(written) }, now, FROZEN_KEPT_FOR) === 'remove';
}

/** Each folder no record names removed once past its grace, one a record may be made for moved aside first; the aside ones removed. */
const straysLetGo = (keyspace: Keyspace, parent: string, named: ReadonlySet<string>, now: number) =>
  Effect.gen(function* () {
    const done: LetGo = { gone: [], aside: [] };
    for (const name of entriesOf(parent).filter((entry) => removable(parent, entry, named, now))) {
      if (!CONTENT.test(name)) {
        done.aside.push(path.join(parent, name));
        continue;
      }
      const moved = yield* strayAside(keyspace, parent, name);
      if (moved === undefined) continue;
      done.gone.push(name);
      done.aside.push(moved);
    }
    return done;
  });

/** Makes the record of the content `hex` or stamps it kept now, where its folder is there: whether it did, in one transaction. */
const stamped = (keyspace: Keyspace, parent: string, hex: string) =>
  keyspace.within((tx) =>
    Effect.gen(function* () {
      if (fs.statSync(path.join(parent, hex), { throwIfNoEntry: false })?.isDirectory() !== true) return false;
      const at = new Date().toISOString();
      const was = yield* tx.docGet(frozenKey(hex));
      const created = was === undefined ? undefined : Option.getOrUndefined(recordIn(was.value))?.createdAt;
      yield* tx.docWrite(frozenKey(hex), {
        verb: was === undefined ? 'create' : 'update',
        expected: was === undefined ? null : was.revision,
        value: JSON.stringify({ createdAt: created ?? at, keptAt: at }),
      });
      return true;
    }),
  );

/**
 * Keeps `files` once under their digest in `home`'s `frozen/` (`freezeAt`) and, in one transaction, makes the record
 * `/registry/frozen/<hex>` or stamps it kept now, so a record that points to it never dangles and a sweep moving the folder aside is never
 * missed; answers the hex. For a caller that already holds the keyspace open.
 * @param keyspace The keyspace the records are held in.
 * @param home The store's root, whose `frozen/` holds the bytes.
 * @param files The folder's files, sorted by path.
 */
export const keptIn = (keyspace: Keyspace, home: string, files: readonly WorkflowFile[]) =>
  Effect.gen(function* () {
    const parent = frozenDir(home);
    for (let tries = 0; tries < 2; tries++) {
      const hex = yield* fromThrow(() => freezeAt(parent, files));
      if (yield* stamped(keyspace, parent, hex).pipe(Effect.mapError(raced))) return hex;
    }
    return yield* Effect.fail(new Conflict({ message: 'the frozen content was removed as it was kept, twice: start again.', details: {} }));
  });

/**
 * The Frozen door's methods over the keyspace `open` opens, the bytes under `home`: `keep` keeps the folder (`keptIn`);
 * `pruned` lets go of what no run names.
 * @param open Opens the keyspace the records are held in.
 * @param home The store's root, whose `frozen/` holds the bytes.
 * @public
 */
export function frozenRecords(open: Effect.Effect<Keyspace, Refusal>, home: string) {
  const parent = frozenDir(home);
  return {
    frozen: {
      keep: (files) => Effect.flatMap(open, (keyspace) => keptIn(keyspace, home, files)),
      pruned: (now) =>
        Effect.gen(function* () {
          const keyspace = yield* open;
          const records = (yield* keyspace.docList('frozen')).records;
          const first = yield* recordsLetGo(keyspace, parent, records, now);
          const second = yield* straysLetGo(keyspace, parent, new Set(records.map((r) => r.key)), now);
          yield* removed([...first.aside, ...second.aside]);
          return [...first.gone, ...second.gone];
        }),
    },
  } satisfies FrozenDoorShape;
}

/** The Frozen door, as the service a program yields: rooted, refused `Invalid` where the program was given no store root. */
export const FrozenDoor = Context.Reference<FrozenDoorShape>('agent-orchestrator/FrozenDoor', {
  defaultValue: () => rootedDoor((root) => frozenRecords(keyspaceAt(keyspaceFile(root)), root), 'Frozen door'),
});

/**
 * What a filing finds on disk of where a step's session starts (`StartFound`), for every run: the copy of the home's path and whether it
 * holds a `.mcp.json`, where the run froze a home; the skills of the home, of the workspace and of each shared folder (`run.volumes`),
 * read now; and the run's plugin of dependency skills where it holds one. Not another repository's (`run.mounts`): those are named, not
 * offered.
 * @param home The store's root.
 * @param run The run: its frozen home and its volumes.
 * @param workspace The step's workspace.
 */
export const startFoundAt = (
  home: string,
  run: Pick<Run, 'id' | 'frozenHome' | 'homeFiles' | 'volumes' | 'dependencyFiles'>,
  workspace: string,
) => {
  const at = runHomeAt(home, run);
  const plugin = run.dependencyFiles === undefined ? undefined : frozenDir(home, run.dependencyFiles);
  const listed = (dir: string | undefined) =>
    dir !== undefined && fs.existsSync(path.join(dir, 'skills')) ? fs.readdirSync(path.join(dir, 'skills')).sort() : [];
  const names = listed(plugin);
  const givenPlugin = plugin === undefined ? undefined : path.join(plugin, GIVEN_FOLDER);
  const givenNames = listed(givenPlugin);
  const folders = [...(at === undefined ? [] : [at]), workspace, ...(run.volumes ?? []).map((m) => m.path)];
  return {
    start: {
      ...(at === undefined ? {} : { home: at }),
      mcp: at !== undefined && fs.statSync(path.join(at, '.mcp.json'), { throwIfNoEntry: false })?.isFile() === true,
      skills: Object.fromEntries(folders.map((folder) => [folder, projectSkillsIn(folder)])),
      ...(plugin !== undefined && names.length ? { dependencies: { plugin, names } } : {}),
      ...(givenPlugin !== undefined && givenNames.length ? { given: { plugin: givenPlugin, names: givenNames } } : {}),
    },
  };
};

/**
 * The names of the skills a harness lists of a folder, each folder of its skills folder (`ADDED_FOLDER_READS`' `skills`) that holds a
 * `SKILL.md`, sorted, once each; none where it has none or cannot be read.
 * @param folder The folder.
 */
const projectSkillsIn = (folder: string) => [...projectSkillFilesIn(folder).keys()].sort();

/**
 * Each skill a harness lists of a folder, by name, to its `SKILL.md`: each folder of a harness's skills folder (`ADDED_FOLDER_READS`'
 * `skills`) that holds one, the first harness holding a name winning; none where it has none or cannot be read.
 * @param folder The folder.
 */
const projectSkillFilesIn = (folder: string) => {
  const files = new Map<string, string>();
  for (const reads of Object.values(ADDED_FOLDER_READS)) {
    const dir = path.join(folder, ...reads.skills);
    try {
      for (const name of fs.readdirSync(dir)) {
        const file = path.join(dir, name, 'SKILL.md');
        if (!files.has(name) && fs.statSync(file, { throwIfNoEntry: false })?.isFile() === true) files.set(name, file);
      }
    } catch {
      continue;
    }
  }
  return files;
};

/**
 * The paths of the work (`appliesOf`) each skill of the run's frozen home declares, by skill name, sorted by name, read off the run's own
 * copy (`runHomeAt`) and never the factory's live home: a skill declaring none is left out, and a run that froze no home has none.
 * @param home The store's root.
 * @param run The run: its id and its frozen home.
 */
export const homeSkillApplies = (home: string, run: Pick<Run, 'id' | 'frozenHome' | 'homeFiles'>) => {
  const at = runHomeAt(home, run);
  if (at === undefined) return [] satisfies SkillApplies[] as SkillApplies[];
  const files = projectSkillFilesIn(at);
  return [...files]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([skill, file]) => ({ skill, globs: appliesOf(fs.readFileSync(file, 'utf8')) }))
    .filter(({ globs }) => globs.length > 0) satisfies SkillApplies[];
};
