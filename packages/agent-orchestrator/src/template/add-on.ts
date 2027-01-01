/**
 * An add-on: a package that extends a factory, a folder in the template's own layout whose `nemia.yaml` is of kind
 * `AddOn`. It holds whole building blocks (workflows, agents, skills, programs, access, carried files), each step it inserts as
 * `steps/<node>.md`, and says in its manifest where each goes (`spec.insert`) and what it adds to steps the template has
 * (`spec.extend`). What an add-on breaks by itself (`checkAddOn`); what it breaks with a template is told once it is assembled with one
 * (`assembled`, `assemble.ts`). Pure.
 */
import { iconRefusals } from './icon.ts';
import {
  documentFile,
  documentRefusals,
  folderRefusals,
  inLayout,
  isMap,
  isPathItem,
  type ReadFolder,
  type Refusal,
  type TemplateSetting,
} from './layout.ts';
import { renameRefusals } from './add-on-renames.ts';
import { rangeRefusal } from './range.ts';
import { keysIn } from './step-text.ts';

/** Where an add-on inserts a step: the step `node` of its `steps/`, in each workflow of `workflow`, after one step or before one. */
export type Insert = { workflow: readonly string[]; node: string; after?: string; before?: string };

/** A file of the add-on named in its manifest. */
type Named = { path: string };

/**
 * What an add-on adds to a step the template has: fields of its closeout (a schema file), a section at the end of its instructions, named
 * checks, skills, MCP servers, things it reads from an earlier step, and calls it is denied. Nothing here changes or takes away what the
 * step has.
 */
export type Extend = {
  output?: Named;
  instructions?: string | Named;
  checks?: ReadonlyArray<{ name: string; run?: string; [key: string]: unknown }>;
  skills?: readonly string[];
  mcp?: readonly string[];
  consumes?: readonly string[];
  deny?: readonly string[];
};

/** The blocks an add-on lists by name, each kept once beside the `add-ons/` folder it is in. */
type BlocksListed = { workflows?: readonly string[]; agents?: readonly string[]; skills?: readonly string[] };

/** A block's name, as its folder is called. */
export const BLOCK_NAME = /^[a-z0-9][a-z0-9-]*$/;

/**
 * The folder of each block the manifest `manifest` lists under `spec.blocks` (`agents/writer`), in its order, a name no folder may have
 * left out; none for a package that is no add-on or lists none.
 * @param manifest The package's `nemia.yaml`, parsed.
 */
export function blocksListed(manifest: unknown) {
  if (!isMap(manifest) || manifest.kind !== 'AddOn' || !isMap(manifest.spec) || !isMap(manifest.spec.blocks)) return [];
  const { blocks } = manifest.spec;
  return ['workflows', 'agents', 'skills'].flatMap((holder) => {
    const names: unknown = blocks[holder];
    return Array.isArray(names) ? names.filter((name) => BLOCK_NAME.test(String(name))).map((name) => `${holder}/${String(name)}`) : [];
  });
}

/** What `spec.blocks` breaks: a name no folder may have, one listed twice, and a block the add-on was not read with. */
function blockRefusals(folder: ReadFolder, spec: AddOnSpec) {
  const blocks = isMap(spec.blocks) ? (spec.blocks as Record<string, readonly string[]>) : {};
  return Object.entries(blocks).flatMap(([holder, names]) =>
    names.flatMap((name, i) => {
      const at = ['spec', 'blocks', holder, i];
      const refused = (message: string) => [{ file: 'nemia.yaml', at, message }];
      if (!BLOCK_NAME.test(name)) return refused(`${JSON.stringify(name)} is no name of a block: lowercase words joined by dashes.`);
      if (names.indexOf(name) < i) return refused(`${name} is listed twice under ${holder}: keep one.`);
      if (folder.files.some((file) => file.startsWith(`${holder}/${name}/`))) return [];
      return refused(
        `${holder}/${name} is not beside the add-ons/ folder the add-on is in: write it there, or take the name off the list.`,
      );
    }),
  ) satisfies Refusal[];
}

/**
 * An add-on's manifest: its version, its picture, what it works with, its settings, who fills the steps it brings, where it goes, and what
 * its versions renamed (`upgrade.renames`): each entry the major it was made in, the name the add-on had, each program's old name with
 * the one this version has, and each setting that gave way to another.
 */
export type AddOnSpec = {
  version: string;
  icon?: Named;
  needs?: { nemia?: string; template?: { name: string; version?: string }; workflow?: { name: string; source: string } };
  settings?: Readonly<Record<string, TemplateSetting>>;
  blocks?: BlocksListed;
  hires?: Readonly<Record<string, string>>;
  insert?: readonly Insert[];
  extend?: Readonly<Record<string, Extend>>;
  upgrade?: {
    renames?: readonly {
      version: string;
      addOn?: string;
      programs?: Readonly<Record<string, string>>;
      settings?: readonly { from: string; to: string; whenValue?: string | number | boolean; valueOf?: string; says?: string }[];
    }[];
  };
};

/** The folder an add-on keeps the steps it inserts in. */
const STEPS = 'steps/';

/**
 * The file of the step `node` an add-on inserts.
 * @param node The step's name.
 */
export const stepFileOf = (node: string) => `${STEPS}${node}.md`;

/**
 * The closeout schema of the step `node` an add-on inserts, where it has one.
 * @param node The step's name.
 */
export const stepSchemaOf = (node: string) => `${STEPS}${node}.schema.json`;

/**
 * The closeout view of the step `node` an add-on inserts, where it has one.
 * @param node The step's name.
 */
export const stepViewOf = (node: string) => `${STEPS}${node}.view.json`;

/**
 * The gate view of the step `node` an add-on inserts, where it has one.
 * @param node The step's name.
 */
export const stepGateViewOf = (node: string) => `${STEPS}${node}.gate-view.json`;

/**
 * The manifest's spec of the add-on `folder`, as its check holds it.
 * @param folder The add-on's folder as read.
 */
export const addOnSpec = (folder: ReadFolder) => {
  const manifest = folder.documents.get('nemia.yaml');
  return (isMap(manifest) && isMap(manifest.spec) ? manifest.spec : { version: '' }) as AddOnSpec;
};

/**
 * Whether the manifest of `folder` says it is an add-on.
 * @param folder The package's folder as read.
 */
export const isAddOn = (folder: ReadFolder) => {
  const manifest = folder.documents.get('nemia.yaml');
  return isMap(manifest) && manifest.kind === 'AddOn';
};

/**
 * The files of the add-on its manifest reads and no factory receives: the manifest, the picture at its root the manifest names, the steps
 * it inserts, which are written into the workflows they go in, and the files its `extend` names, which are added to the steps they extend.
 * @param folder The add-on's folder as read.
 */
export function addOnsOwnFiles(folder: ReadFolder) {
  const { icon, extend: extended } = addOnSpec(folder);
  const picture = isPathItem(icon) && !icon.path.includes('/') ? [icon.path] : [];
  const named = Object.values(extended ?? {}).flatMap((extend) =>
    [extend.output, extend.instructions].flatMap((one) => (isPathItem(one) ? [one.path] : [])),
  );
  return new Set(['nemia.yaml', ...picture, ...folder.files.filter((file) => file.startsWith(STEPS)), ...named]);
}

/** The files a factory has one of, which its template writes and no add-on brings. */
const TEMPLATES_OWN = ['NEMIA.md', 'RULES.md', 'nemia.lock.yaml'];

/** Where an add-on's file may be, said once for each refused. */
const LAYOUT =
  'An add-on holds nemia.yaml, the picture its icon names, steps/<step>.md for each step it inserts, the closeout of one at steps/<step>.schema.json and its views at steps/<step>.view.json and steps/<step>.gate-view.json where it has them, and whole workflows/, agents/, skills/, programs/, roles/, rolebindings/, clusterrolebindings/ and carried/ as a template lays them out';

/** What an add-on's files break: no manifest, a file that is the template's own, one outside the layout, and a block without its file. */
function fileRefusals(folder: ReadFolder) {
  const named = new Set([...addOnsOwnFiles(folder)].filter((file) => !file.startsWith(STEPS)));
  const outside = folder.files.flatMap((file) => {
    if (TEMPLATES_OWN.includes(file) || file.startsWith('home/'))
      return [{ file, at: [], message: `${file} is the template's to write, and an add-on only adds beside it: remove it.` }];
    if (/^steps\/[^/]+(?:\.md|\.schema\.json|\.view\.json|\.gate-view\.json)$/.test(file) || inLayout(file, named, new Set())) return [];
    return [{ file, at: [], message: `${file} is outside an add-on's layout. ${LAYOUT}. Move it there, or remove it.` }];
  });
  return [...outside, ...folderRefusals(folder.files)] satisfies Refusal[];
}

/** What each insert breaks: not one of `after` and `before`, no file of its step, or a step inserted twice in one workflow. */
function insertRefusals(folder: ReadFolder, spec: AddOnSpec) {
  const inserts = spec.insert ?? [];
  const places = inserts.flatMap((insert, i) => insert.workflow.map((workflow) => ({ i, key: `${workflow}/${insert.node}` })));
  const each = inserts.flatMap((insert, i) => {
    const at = ['spec', 'insert', i];
    const refusals: string[] = [];
    if ((insert.after === undefined) === (insert.before === undefined))
      refusals.push(`the insert of ${insert.node} says where it goes once: write \`after: <step>\` or \`before: <step>\`.`);
    if (!folder.files.includes(stepFileOf(insert.node)))
      refusals.push(`the insert names ${insert.node}, and ${stepFileOf(insert.node)} is not there: write the step, or name one there is.`);
    if (places.some((place) => place.i < i && places.some((own) => own.i === i && own.key === place.key)))
      refusals.push(`${insert.node} is inserted twice in one workflow: a workflow has one step of a name. Remove one insert.`);
    return refusals.map((message) => ({ file: 'nemia.yaml', at, message }));
  });
  const inserted = new Set(
    inserts.flatMap((insert) => [stepFileOf(insert.node), stepSchemaOf(insert.node), stepViewOf(insert.node), stepGateViewOf(insert.node)]),
  );
  const unplaced = folder.files
    .filter((file) => file.startsWith(STEPS) && !inserted.has(file))
    .map((file) => ({ file, at: [], message: `${file} is inserted nowhere: name it under spec.insert of nemia.yaml, or remove it.` }));
  return [...each, ...unplaced] satisfies Refusal[];
}

/** What each `<workflow>/<step>` the manifest keys by breaks: not a step's address, or a file it names that is not there. */
function extendRefusals(folder: ReadFolder, spec: AddOnSpec) {
  return Object.entries(isMap(spec.extend) ? (spec.extend as Record<string, Extend>) : {}).flatMap(([key, extend]) => {
    const at = ['spec', 'extend', key];
    const refusals: Refusal[] = [];
    if (key.split('/').length !== 2 || key.split('/').includes(''))
      refusals.push({ file: 'nemia.yaml', at, message: `${key} is not <workflow>/<step>: name the step it extends.` });
    for (const word of ['output', 'instructions'] as const) {
      const value = isMap(extend) ? extend[word] : undefined;
      if (isPathItem(value) && !folder.files.includes(value.path))
        refusals.push({
          file: 'nemia.yaml',
          at: [...at, word],
          message: `${value.path} is not in the add-on: carry the file, or name one there is.`,
        });
    }
    return refusals;
  });
}

/**
 * What `spec.needs` breaks: a range that does not read, no template named by an add-on that goes into one, and a step put anywhere but
 * the shared workflow it names.
 */
function needsRefusals(spec: AddOnSpec) {
  const needs = isMap(spec.needs) ? spec.needs : {};
  const ranges: Array<[string[], string | undefined]> = [
    [['spec', 'needs', 'nemia'], needs.nemia],
    [['spec', 'needs', 'template', 'version'], isMap(needs.template) ? needs.template.version : undefined],
  ];
  const unread = ranges.flatMap(([at, range]) => {
    const why = typeof range === 'string' ? rangeRefusal(range) : undefined;
    return why === undefined ? [] : [{ file: 'nemia.yaml', at, message: why }];
  });
  const sharedName = isMap(needs.workflow) && typeof needs.workflow.name === 'string' ? needs.workflow.name : undefined;
  const placed = (spec.insert ?? []).length > 0 || Object.keys(spec.extend ?? {}).length > 0;
  if (sharedName !== undefined && needs.template === undefined) {
    const elsewhere = [
      ...(spec.insert ?? []).flatMap((insert, i) =>
        insert.workflow.filter((workflow) => workflow !== sharedName).map(() => ['spec', 'insert', i]),
      ),
      ...Object.keys(spec.extend ?? {}).map((key) => ['spec', 'extend', key]),
    ];
    return [
      ...unread,
      ...elsewhere.map((at) => ({
        file: 'nemia.yaml',
        at,
        message: `the add-on plugs into the shared workflow ${sharedName} alone, and inserts only there, extending nothing: name ${sharedName}, or name a template in needs.`,
      })),
    ] satisfies Refusal[];
  }
  if (!placed || needs.template !== undefined) return unread satisfies Refusal[];
  return [
    ...unread,
    {
      file: 'nemia.yaml',
      at: ['spec', 'needs'],
      message:
        'the add-on inserts or extends steps of a template and names none: write needs: { template: { name: <template>, version: "<range>" } }, or needs: { workflow: { name: <workflow>, source: <repository> } } for a shared workflow.',
    },
  ] satisfies Refusal[];
}

/** Each step an add-on inserts whose own file says where it goes, which its manifest does, or does not read. */
const stepRefusals = (folder: ReadFolder, text: (file: string) => string) =>
  folder.files
    .filter((file) => file.startsWith(STEPS) && file.endsWith('.md'))
    .flatMap((file) => {
      try {
        return keysIn(file, text(file)).has('after')
          ? [{ file, at: [], message: `${file} says \`after:\`, and spec.insert of nemia.yaml says where it goes: remove the line.` }]
          : [];
      } catch (err) {
        return [{ file, at: [], message: err instanceof Error ? err.message : String(err) }];
      }
    }) satisfies Refusal[];

/** An add-on's version, x.y.z, as a template's. */
const VERSION = /^\d+\.\d+\.\d+$/;

/**
 * Every problem the add-on `folder` has by itself: its files, each document's shape, its version, its picture, what it needs, each insert
 * and extension that names no file of it, and each rename it declares wrongly. What it names of a template is read once it is assembled
 * with one.
 * @param folder The add-on's folder as read: its files and documents.
 * @param text The words of one of the folder's files, by its path.
 * @param bytesOf The bytes of one of the folder's files, by its path; undefined for one it does not hold.
 */
export function checkAddOn(folder: ReadFolder, text: (file: string) => string, bytesOf: (file: string) => Uint8Array | undefined) {
  const documents = [...folder.documents].flatMap(([file, doc]) =>
    documentFile(file, folder.name, 'AddOn') ? documentRefusals(file, doc, folder.name, 'AddOn') : [],
  );
  const files = fileRefusals(folder);
  if (documents.length) return [...documents, ...files] satisfies Refusal[];
  const spec = addOnSpec(folder);
  const version = VERSION.test(spec.version)
    ? []
    : [{ file: 'nemia.yaml', at: ['spec', 'version'], message: `version ${spec.version} is not x.y.z: write three numbers.` }];
  return [
    ...files,
    ...version,
    ...iconRefusals(spec.icon, bytesOf),
    ...needsRefusals(spec),
    ...blockRefusals(folder, spec),
    ...stepRefusals(folder, text),
    ...insertRefusals(folder, spec),
    ...extendRefusals(folder, spec),
    ...renameRefusals(folder, spec.version),
  ] satisfies Refusal[];
}
