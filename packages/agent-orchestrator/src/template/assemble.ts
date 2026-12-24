/**
 * A template assembled with add-ons (`assembled`): another template's tree, the one a factory is rendered from, so a factory's base, its
 * merge and its runs read plain workflow files and know nothing of add-ons. Each add-on's own files go in as they are, each step it
 * inserts into its workflows (`insert.ts`), and what it adds to the template's steps into them (`extend.ts`), in the order the factory
 * lists them. Whatever cannot go in is refused, naming the add-on, and then nothing is assembled. Pure.
 */
import type { TreeFile } from '../archive/archive.ts';
import { withValuesAt } from '../frontmatter/frontmatter.ts';
import { DEFAULT_HARNESS } from '../harness/harness.ts';
import { expressionsIn } from '../setting/setting.ts';
import { FRONTMATTER } from '../step/step.ts';
import {
  addOnsOwnFiles,
  addOnSpec,
  blocksListed,
  stepFileOf,
  stepGateViewOf,
  stepSchemaOf,
  stepViewOf,
  type AddOnSpec,
  type Insert,
} from './add-on.ts';
import { extended, schemaIn } from './extend.ts';
import { insertedInto, insertRefusal, settled, type Node, type Where } from './insert.ts';
import { isMap, type ReadFolder, type TemplateSetting } from './layout.ts';
import { inRange } from './range.ts';
import { keysIn, namesIn, withStepKey } from './step-text.ts';

/** A package as read: its folder's files and its documents, parsed. */
/** A package: its folder as read, its files, and where it is kept (a repository's URL, a folder, a builtin's name), where known. */
export type Package = { folder: ReadFolder; files: readonly TreeFile[]; source?: string };

/** Why an add-on does not go in: the add-on, the keys of its manifest that ask for what cannot be, and the words. */
export type AddOnRefusal = { addOn: string; at: ReadonlyArray<string | number>; message: string };

/**
 * The tree being assembled: each file by its path, the workflows as their order reads them, who brought each step, the
 * add-ons that list each block (`spec.blocks`), the agent an add-on hired into each step, the last step put after each place, the settings
 * the add-ons declared, and the refusals.
 */
type Draft = {
  files: Map<string, TreeFile>;
  workflows: Map<string, readonly Node[]>;
  brought: Map<string, string>;
  shared: Map<string, Set<string>>;
  hired: Map<string, string>;
  last: Map<string, string>;
  declared: Set<string>;
  refusals: AddOnRefusal[];
};

/** The words of `file`, or none where the tree lacks it. */
const textOf = (file: TreeFile | undefined) => (file === undefined ? undefined : Buffer.from(file.bytes).toString('utf8'));

/** Writes `text` at `path`, with the mode of the file there, or a plain file's. */
const write = (draft: Draft, path: string, text: string) =>
  draft.files.set(path, { path, mode: draft.files.get(path)?.mode ?? 0o644, bytes: Buffer.from(text, 'utf8') });

/** The step `name` as its place in the order reads it, off its file's text. */
function nodeOf(file: string, name: string, text: string) {
  const keys = keysIn(file, text);
  const routes = keys.get('routes');
  const produces = keys.get('produces');
  return {
    name,
    after: namesIn(keys.get('after')),
    consumes: namesIn(keys.get('consumes')),
    ...(typeof produces === 'string' && { produces }),
    starts: isMap(routes) ? Object.values(routes).flatMap((to) => namesIn(to as string)) : [],
  } satisfies Node;
}

/** The workflows of `template`, each as its steps' order. */
function workflowsIn(template: Package) {
  const workflows = new Map<string, readonly Node[]>();
  for (const file of template.files) {
    const [holder, workflow, leaf, ...more] = file.path.split('/');
    if (holder !== 'workflows' || workflow === undefined || leaf === undefined || more.length || !leaf.endsWith('.md')) continue;
    if (/^(workflow|readme)\.md$/i.test(leaf)) continue;
    const name = leaf.slice(0, -'.md'.length);
    workflows.set(workflow, [...(workflows.get(workflow) ?? []), nodeOf(file.path, name, textOf(file) ?? '')]);
  }
  return workflows;
}

/** What the versions an add-on needs refuse: this Nemia's, and the template's name and version. */
function needRefusals(addOn: string, spec: AddOnSpec, template: Package, nemia: string) {
  const manifest = template.folder.documents.get('nemia.yaml');
  const version = isMap(manifest) && isMap(manifest.spec) ? String(manifest.spec.version) : '';
  const { needs } = spec;
  const refusals: AddOnRefusal[] = [];
  if (needs?.nemia !== undefined && !inRange(nemia, needs.nemia))
    refusals.push({ addOn, at: ['spec', 'needs', 'nemia'], message: `it needs nemia ${needs.nemia}, and this is nemia ${nemia}.` });
  const wanted = needs?.template;
  if (wanted === undefined) return refusals;
  const at = ['spec', 'needs', 'template'];
  if (wanted.name !== template.folder.name)
    refusals.push({
      addOn,
      at,
      message: `it goes into the template ${wanted.name}, and this factory is made from ${template.folder.name}.`,
    });
  else if (wanted.version !== undefined && !inRange(version, wanted.version))
    refusals.push({ addOn, at, message: `it needs ${wanted.name} ${wanted.version}, and this factory's is ${version}.` });
  return refusals;
}

/** The address of a repository, so one typed with or without a trailing `/` or `.git` is one. */
const repositoryOf = (source: string) => source.replace(/\/+$/, '').replace(/\.git$/, '');

/**
 * Why the shared workflow `addOn` plugs into (`needs.workflow`) is not this factory's: missing, or brought from another source. The
 * workflow is never added for it: the person attaches it first, and it cannot be detached while an add-on plugs into it.
 */
function sharedRefusals(
  draft: Draft,
  addOn: Package,
  spec: AddOnSpec,
  template: Package,
  read: readonly (readonly [Package, AddOnSpec])[],
) {
  const wanted = spec.needs?.workflow;
  if (wanted === undefined) return [];
  const at = ['spec', 'needs', 'workflow'];
  const name = addOn.folder.name;
  const bringer = draft.brought.get(`workflows/${wanted.name}`);
  const from = bringer === undefined ? undefined : read.find(([one]) => one.folder.name === bringer)?.[0];
  if (!draft.workflows.has(wanted.name))
    return [
      {
        addOn: name,
        at,
        message: `it plugs into the workflow ${wanted.name} from ${wanted.source}, which this factory has not: attach it first, as a block of a catalog of that repository (--block workflow/${wanted.name}@<catalog>), and the add-on after it.`,
      },
    ];
  const source = from?.source ?? template.source;
  if (source !== undefined && repositoryOf(source) === repositoryOf(wanted.source)) return [];
  return [
    {
      addOn: name,
      at,
      message: `it plugs into the workflow ${wanted.name} from ${wanted.source}, and this factory's ${wanted.name} is ${bringer === undefined ? "the template's" : `${bringer}'s`}, from ${source ?? 'a source not recorded'}.`,
    },
  ];
}

/** Whether the files of `block` in `addOn` are the tree's, file for file. */
function sameBlock(draft: Draft, addOn: Package, block: string) {
  const within = (path: string) => path.startsWith(`${block}/`);
  const own = addOn.files.filter((file) => within(file.path));
  const there = [...draft.files.keys()].filter(within);
  return own.length === there.length && own.every((file) => textOf(draft.files.get(file.path)) === textOf(file));
}

/**
 * The blocks `addOn` lists that another add-on listing them brought: each the same one, files and all, and left as it is, or refused, since
 * a factory has one version of a block.
 */
function blocksShared(draft: Draft, addOn: Package) {
  const name = addOn.folder.name;
  const shared = new Set<string>();
  for (const block of blocksListed(addOn.folder.documents.get('nemia.yaml'))) {
    const before = draft.shared.get(block);
    draft.shared.set(block, new Set([...(before ?? []), name]));
    if (before === undefined) continue;
    shared.add(block);
    if (sameBlock(draft, addOn, block)) continue;
    draft.refusals.push({
      addOn: name,
      at: ['spec', 'blocks'],
      message: `${block} is there from ${[...before].join(', ')} with other files, and a factory has one version of a block: move both add-ons to versions that list the same one.`,
    });
  }
  return shared;
}

/** Puts the add-on's own files in the tree, refusing a file, or a folder of one, that is there already, but for a block both list. */
function carry(draft: Draft, addOn: Package) {
  const own = addOnsOwnFiles(addOn.folder);
  const shared = blocksShared(draft, addOn);
  for (const file of addOn.files) {
    const [holder, name] = file.path.split('/');
    const block = holder === 'carried' ? file.path : `${holder}/${name}`;
    if (own.has(file.path) || shared.has(block)) continue;
    const before =
      draft.brought.get(block) ??
      ([...draft.files.keys()].some((p) => p === block || p.startsWith(`${block}/`)) ? 'the template' : undefined);
    if (before !== undefined && before !== addOn.folder.name) {
      if (!draft.refusals.some((r) => r.addOn === addOn.folder.name && r.message.startsWith(`${block} `)))
        draft.refusals.push({
          addOn: addOn.folder.name,
          at: [],
          message: `${block} is there already, from ${before}: two packages cannot both bring it.`,
        });
      continue;
    }
    draft.brought.set(block, addOn.folder.name);
    draft.files.set(file.path, file);
  }
}

/** The place the insert names, after what an earlier add-on put at that same place, so add-ons run in the order listed. */
const placeOf = (draft: Draft, workflow: string, insert: Insert) =>
  (insert.before !== undefined
    ? { before: insert.before }
    : { after: draft.last.get(`${workflow}/${insert.after}`) ?? insert.after ?? '' }) satisfies Where as Where;

/** Inserts one step of the add-on into `workflow`, its file beside the workflow's own, with the schema it names. */
function insertOne(draft: Draft, addOn: Package, insert: Insert, workflow: string, at: AddOnRefusal['at']) {
  const name = addOn.folder.name;
  const refuse = (message: string) => void draft.refusals.push({ addOn: name, at, message });
  const nodes = draft.workflows.get(workflow);
  if (nodes === undefined)
    return refuse(
      `${insert.node} goes into the workflow ${workflow}, which the template has not: it has ${[...draft.workflows.keys()].join(', ')}.`,
    );
  const key = `${workflow}/${insert.node}`;
  if (nodes.some((node) => node.name === insert.node))
    return refuse(
      `${workflow} has a step ${insert.node} already, from ${draft.brought.get(key) ?? 'the template'}: a workflow has one step of a name.`,
    );
  const where = placeOf(draft, workflow, insert);
  const why = insertRefusal(nodes, where);
  if (why !== undefined) return refuse(`${insert.node} has no place in ${workflow}: ${why}.`);
  const text = textOf(addOn.files.find((file) => file.path === stepFileOf(insert.node))) ?? '';
  const path = `workflows/${key}.md`;
  draft.workflows.set(workflow, insertedInto(nodes, nodeOf(path, insert.node, text), where));
  if (insert.after !== undefined) draft.last.set(`${workflow}/${insert.after}`, insert.node);
  draft.brought.set(key, name);
  write(draft, path, text);
  for (const [from, ext] of [
    [stepSchemaOf(insert.node), 'schema.json'],
    [stepViewOf(insert.node), 'view.json'],
    [stepGateViewOf(insert.node), 'gate-view.json'],
  ]) {
    const beside = addOn.files.find((file) => file.path === from);
    if (beside !== undefined) draft.files.set(`workflows/${key}.${ext}`, { ...beside, path: `workflows/${key}.${ext}` });
  }
}

/** The harness the step `key` runs on and the closeout fields its agent declares, off the agent hired into it. */
function hiredInto(draft: Draft, template: Package, key: string) {
  const manifest = template.folder.documents.get('nemia.yaml');
  const hires = isMap(manifest) && isMap(manifest.spec) && isMap(manifest.spec.hires) ? manifest.spec.hires : {};
  const agent = String(hires[key]);
  const doc = template.folder.documents.get(`agents/${agent}/agent.yaml`);
  const spec = isMap(doc) && isMap(doc.spec) ? doc.spec : {};
  const path = isMap(spec.output) ? String(spec.output.path) : '';
  const schema = textOf(draft.files.get(path) ?? draft.files.get(`agents/${agent}/${path}`));
  const fields = Object.keys(schemaIn(schema ?? '')?.properties ?? {});
  return { harness: typeof spec.harness === 'string' ? spec.harness : DEFAULT_HARNESS, agentFields: fields };
}

/** Adds to each step of the template what the add-on's manifest adds to it. */
function extendSteps(draft: Draft, template: Package, addOn: Package, spec: AddOnSpec) {
  for (const [key, extend] of Object.entries(spec.extend ?? {})) {
    const [workflow = '', step = ''] = key.split('/');
    const at = ['spec', 'extend', key];
    const refuse = (message: string) => draft.refusals.push({ addOn: addOn.folder.name, at, message });
    const from = draft.brought.get(key);
    const file = `workflows/${key}.md`;
    if (!draft.files.has(file) || from !== undefined) {
      refuse(
        from === undefined ? `the template has no step ${key}.` : `${key} is ${from}'s own step, and an add-on extends the template's.`,
      );
      continue;
    }
    const own = keysIn(file, textOf(draft.files.get(file)) ?? '').get('harness');
    const hired = hiredInto(draft, template, key);
    const done = extended({ workflow, step, ...hired, ...(typeof own === 'string' && { harness: own }) }, extend, {
      read: (path) => textOf(draft.files.get(path)),
      own: (path) => textOf(addOn.files.find((f) => f.path === path)) ?? '',
    });
    for (const why of done.refused) refuse(`${key} cannot be extended: ${why}.`);
    for (const [path, text] of done.written) write(draft, path, text);
    const nodes = draft.workflows.get(workflow) ?? [];
    const consumes = [...(nodes.find((node) => node.name === step)?.consumes ?? []), ...(extend.consumes ?? [])];
    draft.workflows.set(
      workflow,
      nodes.map((node) => (node.name === step ? { ...node, consumes } : node)),
    );
  }
}

/** The names of the settings the texts an add-on puts into `workflow` read. */
function settingsRead(addOn: Package, spec: AddOnSpec, workflow: string) {
  const own = (path: string) => textOf(addOn.files.find((file) => file.path === path)) ?? '';
  const inserted = (spec.insert ?? []).filter((insert) => insert.workflow.includes(workflow)).map((insert) => own(stepFileOf(insert.node)));
  const added = Object.entries(spec.extend ?? {})
    .filter(([key]) => key.startsWith(`${workflow}/`))
    .flatMap(([, extend]) => [
      typeof extend.instructions === 'object' ? own(extend.instructions.path) : (extend.instructions ?? ''),
      ...(extend.checks ?? []).flatMap((check) => Object.values(check).filter((value) => typeof value === 'string')),
    ]);
  return new Set([...inserted, ...added].flatMap(namesRead));
}

/** The settings an expression of `text` names; none for a text whose expressions do not read, which the assembled tree's check refuses. */
function namesRead(text: string) {
  try {
    return expressionsIn(text).map((found) => found.name);
  } catch {
    return [];
  }
}

/** Declares `settings` on the workflow page at `path`, whose steps read them, as the manifest declares them to a person. */
function declareOn(draft: Draft, path: string, settings: ReadonlyArray<readonly [string, TemplateSetting]>) {
  const text = textOf(draft.files.get(path));
  if (text === undefined || settings.length === 0) return;
  const read = FRONTMATTER.exec(text);
  const declared = settings.map(([name, { whenOrigin: _origin, ask: _ask, ...page }]) => [['settings', name], page] as const);
  write(draft, path, `---\n${withValuesAt(read?.[1] ?? '', declared)}---\n${read ? text.slice(read[0].length) : text}`);
}

/** Declares the add-on's settings and hires its agents in the manifest, refusing a setting declared already and a hire not its own. */
function manifested(draft: Draft, addOn: Package, spec: AddOnSpec, declared: ReadonlySet<string>) {
  const name = addOn.folder.name;
  const held = new Set([...declared, ...draft.declared]);
  const set: Array<readonly [string[], unknown]> = [];
  for (const [setting, value] of Object.entries(spec.settings ?? {})) {
    const at = ['spec', 'settings', setting];
    if (held.has(setting))
      draft.refusals.push({ addOn: name, at, message: `the setting ${setting} is declared already: give it another name.` });
    else set.push([at, value]);
    draft.declared.add(setting);
  }
  for (const [key, agent] of Object.entries(spec.hires ?? {})) {
    const at = ['spec', 'hires', key];
    const [workflow = ''] = key.split('/');
    const brings = `workflows/${workflow}`;
    const before = draft.hired.get(key);
    if (before !== undefined && before !== agent)
      draft.refusals.push({ addOn: name, at, message: `${key} has ${before} hired into it by another add-on: a step has one agent.` });
    else if (draft.brought.get(key) !== name && draft.brought.get(brings) !== name && !draft.shared.get(brings)?.has(name))
      draft.refusals.push({ addOn: name, at, message: `${key} is not a step it brings, and an add-on hires only into its own.` });
    else {
      draft.hired.set(key, agent);
      set.push([at, agent]);
    }
  }
  if (set.length) write(draft, 'nemia.yaml', withValuesAt(textOf(draft.files.get('nemia.yaml')) ?? '', set));
}

/** Writes each step's waits where its place in the order moved them, what its `consumes:` already says left out. */
function writeWaits(draft: Draft) {
  for (const [workflow, nodes] of draft.workflows)
    for (const node of nodes) {
      const path = `workflows/${workflow}/${node.name}.md`;
      const text = textOf(draft.files.get(path)) ?? '';
      const before = namesIn(keysIn(path, text).get('after'));
      const { after } = settled(node, nodes);
      if (before.join() !== after.join()) write(draft, path, withStepKey(path, text, 'after', after.length ? after.join(', ') : undefined));
    }
}

/**
 * The files of `template` with each of `addOns` in it, or why they do not go in, every reason at once. Each package is checked by itself
 * before (`checkTemplate`, `checkAddOn`), and the tree this gives is checked as a template's is, and named and versioned as `template`.
 * @param template The template the factory is made from.
 * @param addOns The factory's add-ons, in the order it lists them.
 * @param nemia This Nemia's version, which an add-on's `needs` are read against.
 * @param declared The settings the template declares, its workflow pages' among them (`declaredSettings`).
 */
export function assembled(template: Package, addOns: readonly Package[], nemia: string, declared: ReadonlySet<string>) {
  const draft: Draft = {
    files: new Map(template.files.map((file) => [file.path, file])),
    workflows: workflowsIn(template),
    brought: new Map(),
    shared: new Map(),
    hired: new Map(),
    last: new Map(),
    declared: new Set(),
    refusals: [],
  };
  const read = addOns.map((addOn) => [addOn, addOnSpec(addOn.folder)] as const);
  for (const [addOn, spec] of read) draft.refusals.push(...needRefusals(addOn.folder.name, spec, template, nemia));
  for (const [addOn] of read) carry(draft, addOn);
  for (const [workflow, nodes] of workflowsIn({ folder: template.folder, files: [...draft.files.values()] }))
    if (!draft.workflows.has(workflow)) draft.workflows.set(workflow, nodes);
  for (const [addOn, spec] of read) draft.refusals.push(...sharedRefusals(draft, addOn, spec, template, read));
  for (const [addOn, spec] of read) {
    (spec.insert ?? []).forEach((insert, i) => {
      for (const workflow of insert.workflow) insertOne(draft, addOn, insert, workflow, ['spec', 'insert', i]);
    });
  }
  for (const [addOn, spec] of read) {
    extendSteps(draft, template, addOn, spec);
    for (const workflow of draft.workflows.keys()) {
      const names = settingsRead(addOn, spec, workflow);
      const own = Object.entries(spec.settings ?? {}).filter(([name]) => names.has(name) && !declared.has(name));
      declareOn(draft, `workflows/${workflow}/WORKFLOW.md`, own);
    }
    manifested(draft, addOn, spec, declared);
  }
  writeWaits(draft);
  const files = [...draft.files.values()].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { files: draft.refusals.length ? template.files : files, refusals: draft.refusals };
}
