/**
 * The builtin add-ons as objects (`AddOn`, `AddOnList`, from `objects`), cluster-scoped, by name: each folder of `add-ons/` beside the
 * builtin templates (`builtinTemplatesIn`, under `BuiltinTemplates`) read through the Template door, with the blocks it lists, and
 * checked (`templateReads`). Its `spec` is its manifest's spec as written, each key kept only where it decodes as the object's
 * (`AddOnSpec`), its `description` the manifest's `metadata.description`; its `status` where it is read from, its content's digest, the
 * picture it is drawn by where one is taken (`iconTaken`), the names of the workflows, agents, skills and programs its tree brings, and
 * every problem: the check's, a key left out of the spec, and a
 * manifest not of kind AddOn. An add-on that does not read is listed all the same, its problems saying why. Read only: attaching one is a
 * factory's upgrade. Its `resourceVersion` is its content's digest, no record of the store being made of it.
 */
import path from 'node:path';
import { Effect, Result, Schema } from 'effect';
import { API_VERSION, type AddOn, AddOnSpec, type AddOnStatus } from 'objects';
import { bornAt, objectsListed, type ObjectQuery } from '../../object/listed.verb.ts';
import { NotFound } from '../../refusal/refusal.ts';
import { tried } from '../../runtime-client.ts';
import { problemLine } from '../template.store.ts';
import { templateReads } from '../readings.verb.ts';
import { declaredSettings } from '../declared.ts';
import { iconTaken } from '../icon.ts';
import { isAddOn, isMap } from '../index.ts';
import { TemplateSource } from '../door/templates.model.ts';
import { BuiltinTemplates, builtinTemplatesIn, TemplateDoor } from '../door/templates.store.ts';

/** The folder the builtin add-ons are in, beside the builtin templates. */
const addOnsFolder = Effect.map(BuiltinTemplates, (folder) => path.join(folder, 'add-ons'));

/** The folders whose blocks an add-on brings, each a folder of its own under them. */
const BLOCK_HOLDERS = ['workflows', 'agents', 'skills', 'programs'] as const;

/**
 * The names of the blocks among an add-on's `files`, by holder: each folder directly under `workflows/`, `agents/`, `skills/` and
 * `programs/` that holds a file, sorted.
 * @param files The paths of the add-on's files, its listed blocks among them.
 */
export function addOnBlocksOf(files: readonly string[]) {
  const named = (holder: string) =>
    [
      ...new Set(
        files.map((file) => file.split('/')).flatMap((parts) => (parts.length >= 3 && parts[0] === holder ? [parts[1] ?? ''] : [])),
      ),
    ]
      .filter((name) => name !== '')
      .sort();
  const [workflows, agents, skills, programs] = BLOCK_HOLDERS.map(named);
  return { workflows: workflows ?? [], agents: agents ?? [], skills: skills ?? [], programs: programs ?? [] };
}

/** The keys a manifest gives the spec in, in the order they are read: `description` from its `metadata`, the rest from its `spec`. */
const SPEC_KEYS = ['version', 'description', 'icon', 'needs', 'blocks', 'settings', 'hires', 'insert', 'extend'] as const;

/** What the manifest gives the spec's `key`: `metadata` for the description, the settings `declared` for `settings`, else `spec`. */
const specKeyValue = (key: (typeof SPEC_KEYS)[number], manifest: Record<string, unknown>, declared: Readonly<Record<string, unknown>>) => {
  const written = isMap(manifest.spec) ? manifest.spec : {};
  const metadata = isMap(manifest.metadata) ? manifest.metadata : {};
  if (key === 'description') return metadata.description;
  if (key === 'settings') return Object.keys(declared).length ? declared : undefined;
  return written[key];
};

/** The spec the manifest `doc` writes, each key kept where it decodes as `AddOnSpec`'s; each other a problem of `place`'s manifest. */
function servedSpec(doc: unknown, place: string, declared: Readonly<Record<string, unknown>>) {
  const manifest = isMap(doc) ? doc : {};
  let spec: AddOnSpec = {};
  const problems: string[] = [];
  for (const key of SPEC_KEYS) {
    const value = specKeyValue(key, manifest, declared);
    if (value === undefined) continue;
    const decoded = Schema.decodeUnknownResult(AddOnSpec)({ ...spec, [key]: value });
    if (Result.isSuccess(decoded)) spec = decoded.success;
    else
      problems.push(
        `nemia.yaml: ${key === 'description' ? 'metadata' : 'spec'}.${key} does not read as an add-on's ${key}, so it is left out of the spec served: fix it, then check it with nemia template lint ${place}.`,
      );
  }
  return { spec, problems };
}

/**
 * An AddOn of `meta`, `spec` and `status`, its `resourceVersion` its content's digest, or `0` where its tree does not read.
 */
const object = (meta: { name: string; creationTimestamp: string }, spec: AddOnSpec, status: AddOnStatus) =>
  ({
    apiVersion: API_VERSION,
    kind: 'AddOn',
    metadata: { ...meta, resourceVersion: status.digest ?? '0' },
    spec,
    status,
  }) satisfies AddOn;

/** The add-on at `place` read through the door and checked, or `unread`, why its tree does not read. */
const readAt = Effect.fn('addOnReadAt')(function* (place: string) {
  const door = yield* TemplateDoor;
  const read = yield* Effect.result(door.templates.read(TemplateSource.read(place)));
  if (Result.isFailure(read)) return { unread: read.failure.message };
  const reads = yield* templateReads();
  return { checked: yield* tried(() => reads.checked(read.success)) };
});

/** The bytes of the file `file` of a tree read, undefined where it holds none. */
const bytesIn = (files: readonly { readonly path: string; readonly bytes: Uint8Array }[], file: string) =>
  files.find((one) => one.path === file)?.bytes;

/**
 * The add-on `name`, at `place`, as an object: read through the door and checked, or listed with why it does not read.
 * @param name The add-on's name.
 * @param place The folder the add-on is read from.
 */
const addOnAt = Effect.fn('addOnAt')(function* (name: string, place: string) {
  const { checked, unread } = yield* readAt(place);
  const meta = { name, creationTimestamp: bornAt(place) };
  if (checked === undefined)
    return object(meta, {}, { source: place, workflows: [], agents: [], skills: [], programs: [], problems: [unread] });
  const bytesOf = new Map(checked.files.map((file) => [file.path, Buffer.from(file.bytes).toString('utf8')]));
  const declared = declaredSettings(checked.folder, (file) => bytesOf.get(file) ?? '');
  const { spec, problems } = servedSpec(checked.folder.documents.get('nemia.yaml'), place, declared);
  const kind = isAddOn(checked.folder) ? [] : ['nemia.yaml: its kind is not AddOn, so it is no add-on: write kind: AddOn.'];
  const every = [...checked.problems.map(problemLine), ...problems, ...kind];
  const icon = spec.icon && iconTaken(spec.icon.path, bytesIn(checked.files, spec.icon.path));
  const status: AddOnStatus = {
    source: place,
    ...(checked.digest === undefined ? {} : { digest: checked.digest }),
    ...(icon ? { icon } : {}),
    ...addOnBlocksOf(checked.files.map((file) => file.path)),
    ...(every.length ? { problems: every } : {}),
  };
  return object(meta, spec, status);
});

/** The folder of the builtin add-on `name`, or `NotFound` naming the list and the builtin add-ons there are. */
const builtinNamed = Effect.fn('builtinNamed')(function* (name: string) {
  const folder = yield* addOnsFolder;
  const builtins = builtinTemplatesIn(folder);
  if (builtins.includes(name)) return path.join(folder, name);
  const has = builtins.length ? `the builtin add-ons are ${builtins.join(', ')}` : 'Nemia has no builtin add-on';
  return yield* Effect.fail(
    new NotFound({
      message: `Nemia has no builtin add-on named ${name}: ${has}. Name one of them; GET /api/addons lists them.`,
      details: { kind: 'AddOn', name },
    }),
  );
});

/** A page of the builtin add-ons, as an `AddOnList`, sorted by name; one that does not read listed with its problems. */
export const addOnList = Effect.fn('addOnList')(function* (query: ObjectQuery) {
  const folder = yield* addOnsFolder;
  const items = yield* Effect.forEach(builtinTemplatesIn(folder), (name) => addOnAt(name, path.join(folder, name)));
  return yield* objectsListed('AddOn', items, query, 'add-on');
});

/** The builtin add-on `name`, as an `AddOn`; `NotFound` where no builtin add-on has that name. */
export const addOnObject = Effect.fn('addOnObject')(function* (name: string) {
  return yield* addOnAt(name, yield* builtinNamed(name));
});

/**
 * The picture of the builtin add-on `name`, as its file's name and bytes; `NotFound` where no builtin add-on has that name, or where it
 * names no picture, or one that is refused.
 */
export const addOnIcon = Effect.fn('addOnIcon')(function* (name: string) {
  const { checked } = yield* readAt(yield* builtinNamed(name));
  const { icon } = checked === undefined ? {} : servedSpec(checked.folder.documents.get('nemia.yaml'), checked.name, {}).spec;
  const bytes = icon && checked && bytesIn(checked.files, icon.path);
  if (icon && bytes && iconTaken(icon.path, bytes)) return { file: icon.path, bytes };
  return yield* Effect.fail(
    new NotFound({
      message: `The add-on ${name} has no picture. Put an SVG or a PNG beside its nemia.yaml, name it there under spec as icon: { path: icon.svg }, and check it with nemia template lint.`,
      details: { kind: 'AddOn', name },
    }),
  );
});
