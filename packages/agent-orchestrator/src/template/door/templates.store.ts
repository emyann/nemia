/**
 * The Template door: the one way a program reads and writes a factory template — a folder that holds its `nemia.yaml`, or an archive
 * `nemia template pack` wrote — an Effect service, `TemplateDoor`, whose methods take where a template is (`TemplateSource`) and answer
 * an Effect failing with a refusal. Its pattern is the Factory door's (`src/door/door.store.ts`, `src/factory/door/factories.store.ts`).
 *
 * Two layers: the files (`templateFiles`, today's folders and archives, each file with its bytes and mode, a write staged beside its
 * place and renamed into it), and the memory stand-in (`templateDoorMemory`, `memory.store.ts`), which a test gives its program. Both
 * are built by `templateDoorOver`, so each write is checked the one way on both: its place as `TemplateSource.OnCreate` checks it, and
 * its tree as `TemplateTreeWrite` does — a name that is a template's, each path one in its folder and short enough for an archive —
 * or `Invalid` names what is broken and nothing is written. The template's lint (`checkTemplate`) is the verbs', not the door's: a door
 * holds what a stored tree must be, and `nemia template unpack` writes what an archive holds, checked by none. The walks of
 * `test/template-walks.ts` hold both layers to one table.
 *
 * The door's default is rooted (`rootedDoor`), as every definition door's after the Factory door: it is refused where the program was
 * given no `StoreRoot`. Its files layer reads no file under the root — a template is a folder on the machine, outside the store.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Context, Effect, Layer } from 'effect';
import { fileReads } from '../../file-reads/file-reads.store.ts';
import { checked, doorOf, rootedDoor, type DoorOf } from '../../door/door.store.ts';
import { AlreadyExists, Invalid, NotFound, type Refusal } from '../../refusal/refusal.ts';
import { ARCHIVE_LIMIT, contentDigest, packArchive, pathRefusals, unpackArchive, type TreeFile } from '../../archive/archive.ts';
import { TemplateSource, TemplateTreeWrite } from './templates.model.ts';
import { catalogNamed, templateNameRefusal, type Problem } from './templates.ts';
import { frontmatterValues } from '../../frontmatter/frontmatter.ts';
import { blocksListed } from '../index.ts';

/** A template's tree as read: its name (its folder's, or an archive's top folder), its files, what stops one being read, its digest. */
export type TemplateTree = { name: string; files: TreeFile[]; problems: Problem[]; digest: string | undefined };

/** A tree a write takes: the template's name, and its files. */
export type TreeWrite = { readonly name: string; readonly files: readonly TreeFile[] };

/**
 * A layer of the Template door, as plain synchronous methods: a template read from its folder or archive (`NotFound` where it is
 * neither), a tree written as a new folder (`AlreadyExists` where its place is no folder, or holds files), answering the folder, and a tree
 * packed as a new archive (`AlreadyExists` where its place is taken), answering the archive and the digest of its content.
 */
export type TemplateLayer = {
  readonly templates: {
    readonly read: (source: string) => TemplateTree;
    readonly create: (at: string, tree: TreeWrite) => string;
    readonly pack: (at: string, tree: TreeWrite) => { source: string; digest: string };
  };
};

/** The Template door's shape: each method of `TemplateLayer` answering an Effect, a template's place taken as `TemplateSource`. */
export type TemplateDoorShape = DoorOf<TemplateLayer, TemplateSource>;

/** A place a template is written at, as `TemplateSource.OnCreate` checks it. */
const placeChecked = checked(TemplateSource.OnCreate, (at: string) => ({
  words: `a template at ${JSON.stringify(at)}`,
  kind: 'Template',
  field: 'spec.source',
}));

/** A tree written: what `TemplateTreeWrite` refuses of it. */
const treeChecked = checked(TemplateTreeWrite, (tree: TreeWrite) => ({
  words: `the template ${tree.name}`,
  kind: 'Template',
  name: tree.name,
}));

/**
 * The door over `layer`: each method as `doorOf` makes it, each write's place and tree checked before the layer writes.
 * @param layer The layer that reads and writes the templates: the files or the memory.
 */
export function templateDoorOver(layer: TemplateLayer) {
  const door = doorOf<TemplateLayer, TemplateSource>(layer);
  const written =
    <A>(write: (at: TemplateSource, tree: TreeWrite) => Effect.Effect<A, Refusal>) =>
    (at: TemplateSource, tree: TreeWrite) =>
      Effect.gen(function* () {
        yield* placeChecked(at);
        yield* treeChecked(tree);
        return yield* write(at, tree);
      });
  const create = written(door.templates.create);
  return {
    templates: {
      read: door.templates.read,
      create: (at, tree) => (path.basename(at) === tree.name ? create(at, tree) : Effect.fail(misnamed(at, tree.name))),
      pack: written(door.templates.pack),
    },
  } satisfies TemplateDoorShape;
}

/** The refusal of a folder written under a name that is not its tree's: a template is named by its folder. */
const misnamed = (at: string, name: string) =>
  new Invalid({
    message: `${at} is not written: a template is named by its folder, and this one holds the template ${name}. Write it at a folder named ${name}.`,
    details: {
      kind: 'Template',
      name,
      causes: [{ reason: 'FieldValueInvalid', field: 'dir', message: `${at} is not named ${name}` }],
    },
  });

/**
 * The refusal of a template's place that is neither a folder nor a file.
 * @param source The place given.
 */
export const noTemplateAt = (source: string) =>
  new NotFound({
    message: `${source} is neither a folder nor a file: name a template's folder, the one that holds its nemia.yaml, or an archive nemia template pack wrote.`,
    details: {
      kind: 'Template',
      name: path.basename(source),
      causes: [{ reason: 'FieldValueNotFound', field: 'source', message: `${source} is neither a folder nor a file` }],
    },
  });

/**
 * The refusal of a new folder's place that is taken — `null` where it is free — as both layers word it: something there that is no
 * folder, or a folder that holds files.
 * @param at The new folder's place.
 * @param kind What is there: a folder, a file, a folder that holds files, or undefined where nothing is.
 */
export function takenFolder(at: string, kind: 'folder' | 'file' | 'files' | undefined) {
  if (kind === 'file')
    return new AlreadyExists({
      message: `${at} is there, and is no folder: a template is written as a new folder. Move it away, or name another.`,
      details: { kind: 'Template', name: path.basename(at) },
    });
  if (kind === 'files')
    return new AlreadyExists({
      message: `${at} holds files already, and a template is written as a new folder: name one that is not there, or is empty.`,
      details: { kind: 'Template', name: path.basename(at) },
    });
  return null;
}

/**
 * The refusal of a new archive's place that is taken.
 * @param at The new archive's place.
 */
export const takenArchive = (at: string) =>
  new AlreadyExists({
    message: `${at} is there already, and pack writes a new file: name another with --out, or remove it.`,
    details: { kind: 'Template', causes: [{ reason: 'FieldValueDuplicate', field: 'out', message: `${at} is there already` }] },
  });

/**
 * The files under `dir`, by path from it with `/` between parts, sorted; each link a problem by name, never followed, and each entry
 * that is neither a file nor a folder (a pipe, a socket, a device), never read.
 * @param dir The folder walked.
 * @param problems Given a problem for each link found.
 * @param under The path under `dir` walked now; empty for `dir` itself.
 */
export function walkFolder(dir: string, problems: Problem[], under = '') {
  return (
    fileReads
      .readdirSync(path.join(dir, under), { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name))
      // oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
      .flatMap((entry): string[] => {
        const file = under ? `${under}/${entry.name}` : entry.name;
        if (entry.isSymbolicLink()) {
          problems.push({ file, message: `${file} is a link, and a template's files are its own: copy what it points at here.` });
          return [];
        }
        if (entry.isDirectory()) return walkFolder(dir, problems, file);
        if (entry.isFile()) return [file];
        problems.push({ file, message: `${file} is neither a file nor a folder, and a template holds files: remove it.` });
        return [];
      })
  );
}

/** The tree of the folder `dir`, or of `under` in it: each file's path, permission bits and bytes, as `walk` finds them. */
function readTree(dir: string, problems: Problem[], under = '') {
  return walkFolder(dir, problems, under).map((file) => {
    const at = path.join(dir, file);
    return { path: file, mode: fileReads.statSync(at).mode & 0o777, bytes: fileReads.readFileSync(at) };
  }) satisfies TreeFile[];
}

/** Whether `at` is a folder, and no link to one. */
const isFolder = (at: string) => fileReads.lstatSync(at, { throwIfNoEntry: false })?.isDirectory() === true;

/**
 * The folder whose blocks the add-on at `dir` may list: the one that holds the `add-ons/` folder the add-on is in; undefined for an add-on
 * kept anywhere else.
 */
const sharedWith = (dir: string) => {
  const holder = path.dirname(path.resolve(dir));
  return path.basename(holder) === 'add-ons' ? path.dirname(holder) : undefined;
};

/** The manifest among `files`, as YAML's values; undefined where there is none or it does not read, which the check refuses at its line. */
function manifestIn(files: readonly TreeFile[]) {
  const manifest = files.find((file) => file.path === 'nemia.yaml');
  if (manifest === undefined) return undefined;
  try {
    return frontmatterValues(Buffer.from(manifest.bytes).toString('utf8'));
  } catch {
    return undefined;
  }
}

/**
 * The files of the blocks the add-on at `dir` lists (`spec.blocks`), read from beside its `add-ons/` folder as if they were its own, so its
 * digest, its archive and whatever assembles it hold them. A block its own folder has is not read again, and one found nowhere is the
 * check's to refuse.
 */
function blocksAround(dir: string, files: readonly TreeFile[], problems: Problem[]) {
  const wanted = blocksListed(manifestIn(files)).filter((block) => !files.some((file) => file.path.startsWith(`${block}/`)));
  const around = wanted.length ? sharedWith(dir) : undefined;
  if (around === undefined) return [];
  return [...new Set(wanted)].filter((block) => isFolder(path.join(around, block))).flatMap((block) => readTree(around, problems, block));
}

/** What is at `at`: a folder that holds files, an empty one, something else, or nothing. */
function placeOf(at: string) {
  const stat = fs.lstatSync(at, { throwIfNoEntry: false });
  if (stat === undefined) return undefined;
  if (!stat.isDirectory()) return 'file';
  return fs.readdirSync(at).length ? 'files' : 'folder';
}

/** `write` made at a place beside `at` and renamed into it, the place removed whatever happens. */
function staged(at: string, write: (to: string) => void, replace: boolean) {
  fs.mkdirSync(path.dirname(at), { recursive: true });
  const to = path.join(path.dirname(at), `.${path.basename(at)}.write-${process.pid}`);
  fs.rmSync(to, { recursive: true, force: true });
  try {
    write(to);
    if (replace) fs.rmSync(at, { recursive: true, force: true });
    fs.renameSync(to, at);
  } finally {
    fs.rmSync(to, { recursive: true, force: true });
  }
}

/** The templates on this machine's disk, as a layer of the door: today's folders and archives, wherever their places name them. */
export function templateFiles() {
  return {
    templates: {
      read: (source) => {
        const stat = fileReads.statSync(source, { throwIfNoEntry: false });
        if (stat?.isFile()) return { ...unpackArchive(fileReads.readFileSync(source), ARCHIVE_LIMIT, source), problems: [] };
        if (!stat?.isDirectory()) throw noTemplateAt(source);
        const name = path.basename(source);
        const problems: Problem[] = [];
        const own = readTree(source, problems);
        const files = [...own, ...blocksAround(source, own, problems)];
        const long = pathRefusals(name, files);
        problems.push(...long);
        return { name, files, problems, digest: long.length ? undefined : contentDigest(name, files) };
      },
      create: (at, tree) => {
        const taken = takenFolder(at, placeOf(at));
        if (taken) throw taken;
        staged(
          at,
          (to) => {
            fs.mkdirSync(to, { recursive: true });
            for (const file of tree.files) {
              const into = path.join(to, file.path);
              fs.mkdirSync(path.dirname(into), { recursive: true });
              fs.writeFileSync(into, file.bytes, { flag: 'wx' });
              fs.chmodSync(into, file.mode);
            }
          },
          true,
        );
        return at;
      },
      pack: (at, tree) => {
        if (fs.lstatSync(at, { throwIfNoEntry: false })) throw takenArchive(at);
        const { archive, digest } = packArchive(tree.name, tree.files);
        staged(at, (to) => fs.writeFileSync(to, archive), false);
        return { source: at, digest };
      },
    },
  } satisfies TemplateLayer;
}

/**
 * The Template door, as the service a program yields: a reference whose default is rooted (`rootedDoor`) — the door over the files,
 * refused `Invalid` where the program was given no `StoreRoot` — so a program composed as the CLI's and the daemon's are reads them, and
 * a test gives `templateDoorMemory()` with no root at all (`docs/architecture.md`, *The Template door*).
 */
export const TemplateDoor = Context.Reference<TemplateDoorShape>('agent-orchestrator/TemplateDoor', {
  defaultValue: () => rootedDoor(() => templateDoorOver(templateFiles()), 'Template door'),
});

/** The Template door over the files, as a layer: for a program that names the door rather than a `StoreRoot`. */
export const templateDoorFiles = () => Layer.succeed(TemplateDoor)(templateDoorOver(templateFiles()));

/**
 * The builtin templates: the templates workspace beside this package, found by its path and never imported, as the package's own
 * skills and servers are found (`BUILTIN_SKILLS`, `BUILTIN_SERVERS`).
 */
const BUILTIN_TEMPLATES = path.join(import.meta.dirname, '..', '..', '..', '..', 'templates');

/** The folder a template's name is looked for in: `BUILTIN_TEMPLATES`, unless a program is given another (a test, its scratch folder). */
export const BuiltinTemplates = Context.Reference<string>('agent-orchestrator/BuiltinTemplates', {
  defaultValue: () => BUILTIN_TEMPLATES,
});

/**
 * The names of the templates `folder` holds, sorted: each folder in it whose `nemia.yaml` is a file. None where `folder` is not there.
 * @param folder The folder of builtin templates.
 */
export function builtinTemplatesIn(folder: string) {
  if (!fileReads.statSync(folder, { throwIfNoEntry: false })?.isDirectory()) return [];
  return fileReads
    .readdirSync(folder, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() && fileReads.statSync(path.join(folder, entry.name, 'nemia.yaml'), { throwIfNoEntry: false })?.isFile(),
    )
    .map((entry) => entry.name)
    .sort();
}

/** The builtin `what` named `source` in `folder`, or `source` as it is where it is a path; refused `NotFound` where none has that name. */
const builtinAt = Effect.fn('builtinAt')(function* (what: 'template' | 'add-on', folder: string, source: string) {
  if (catalogNamed(source) !== undefined)
    return yield* Effect.fail(
      new Invalid({
        message:
          what === 'template'
            ? `${source} names a template a catalog lists, which only nemia factory add --template and nemia factory upgrade --template take: here, name a builtin template, or its folder by its path.`
            : `${source} names an add-on a catalog lists, and a ${what} is taken from a catalog only as an add-on yet: name a builtin ${what}, or its folder by its path.`,
        details: { kind: 'Template', name: source, causes: [{ reason: 'FieldValueInvalid', field: 'template' }] },
      }),
    );
  if (templateNameRefusal(source) !== null) return source;
  const builtins = builtinTemplatesIn(folder);
  if (builtins.includes(source)) return path.join(folder, source);
  const has = builtins.length ? `its builtin ${what}s are ${builtins.join(', ')}` : `it has no builtin ${what}`;
  return yield* Effect.fail(
    new NotFound({
      message: `Nemia has no builtin ${what} named ${source} (looked in ${folder}): ${has}. Name one of them, or a folder of that name by its path, ./${source}.`,
      details: { kind: 'Template', name: source },
    }),
  );
});

/**
 * The whole path a template's source is read at: a path as it is, and a template's name its folder among the builtin templates
 * (`BuiltinTemplates`). Refused `NotFound` where no builtin template has that name, naming those there are and the `./<name>` spelling
 * of a folder.
 */
export const templatePlace = Effect.fn('templatePlace')(function* (source: string) {
  return yield* builtinAt('template', yield* BuiltinTemplates, source);
});

/**
 * The whole path an add-on's source is read at, as `templatePlace` reads a template's: a name is a builtin add-on's, in `add-ons/` beside
 * the builtin templates.
 */
export const addOnPlace = Effect.fn('addOnPlace')(function* (source: string) {
  return yield* builtinAt('add-on', path.join(yield* BuiltinTemplates, 'add-ons'), source);
});
