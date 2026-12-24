/**
 * A factory template's tree, checked: each YAML document parsed with the line every value stands on, and every problem at once
 * (`checkedTree`), pure over a tree the Template door read (`src/template/door/templates.store.ts`); a tree opened for a render
 * (`openedTree`); and the tree a repository's workflows, agents and skills and a factory's hires, instruction and rules make
 * (`exportTree`), read through the loader's own readers and checked before the door writes it. What a template is read from and
 * written to is the door's: nothing here writes the disk.
 */
import { Result, Schema } from 'effect';
import type { AccessKind } from '../../contracts/access-applied.contract.ts';
import type { AccessDocument } from '../role/index.ts';
import { ClusterRoleBindingSpec, refusedIn, RoleBindingSpec, RoleSpec } from 'objects';
import type { ModelLists } from '../workflow/index.ts';
import { SHIPPED_PLACE_NEEDS } from '../place/place.ts';
import fs from 'node:fs';
import path from 'node:path';
import { LineCounter, parse, parseAllDocuments, stringify, type Document } from 'yaml';
import type { Agent, SkillsFound } from '../agents/agents.ts';
import { outsideRefusal, type Factory, workedOn } from '../factory/factory.ts';
import { BUILTIN_WORKFLOW_NAMES, workflowsIn } from '../folder/folder.store.ts';
import { needsDeclaredIn } from '../folder/needs.model.ts';
import { stepFiles } from '../folder/folder.ts';
import { placesOf } from '../folder/lookup.store.ts';
import { readKeys } from '../former/former.ts';
import { MAP_KEYS } from '../frontmatter/frontmatter.ts';
import { givenSkillOf } from '../keys/index.ts';
import { Invalid, NotFound } from '../refusal/refusal.ts';
import { entriesOf, isBuiltinSkill, lookupRoots, packageSkillFolders, skillFiles } from '../skills/read.store.ts';
import { splitFrontmatter, WorkflowError } from '../step/step.ts';
import { firstPiece } from '../piece/piece.ts';
import { contentDigest, pathRefusals, type TreeFile } from '../archive/archive.ts';
import { walkFolder, type TemplateTree } from './door/templates.store.ts';
import { templateNameRefusal, type Problem } from './door/templates.ts';
import {
  assembled,
  checkAddOn,
  checkTemplate,
  declaredSettings,
  documentFile,
  draftOf,
  isAddOn,
  spelled,
  type Draft,
  type ReadFolder,
  type Source,
} from './index.ts';
import type { Refusal } from './layout.ts';

export type { Problem } from './door/templates.ts';

/**
 * The lines a file of shared lines holds, read from its text: a YAML list of strings, a comment beside a line saying why it is there.
 * Undefined for a text that does not parse, or parses to anything else, which the lint refuses at the file (`checkTemplate`).
 * @param text The file's text.
 */
export const sharedLinesOf = (text: string) => {
  let read: unknown;
  try {
    read = parse(text);
  } catch {
    return undefined;
  }
  return Array.isArray(read) && read.every((line) => typeof line === 'string') ? read : undefined;
};

/** A document as parsed, with what turns its offsets into lines. */
type Parsed = { doc: Document.Parsed | undefined; lines: LineCounter };

/** The document `file` holds, parsed, or the problems of it: one that does not parse, at its line, or a second document, the first kept. */
function parseDocument(file: string, text: string, problems: Problem[]) {
  const lines = new LineCounter();
  const docs = parseAllDocuments(text, { lineCounter: lines, uniqueKeys: true, prettyErrors: true });
  if (!Array.isArray(docs)) return { doc: undefined, lines };
  const errors = docs.flatMap((doc) => doc.errors);
  for (const error of errors) {
    const [at] = error.linePos ?? [];
    problems.push({ file, line: at?.line, col: at?.col, message: `does not parse: ${firstPiece(error.message, '\n')}` });
  }
  if (errors.length) return undefined;
  const second = docs[1];
  if (second !== undefined) {
    const at = lines.linePos(second.range[0]);
    problems.push({ file, ...at, message: 'holds a second document, and a file of a template holds one: split it, or remove the second.' });
  }
  return { doc: docs[0], lines };
}

/** Where in `parsed` the value at `at` stands: its own line, or the nearest that holds it, where it is missing. */
function lineOf(parsed: Parsed, at: ReadonlyArray<string | number>) {
  const { doc } = parsed;
  if (!doc) return {} satisfies { line?: number; col?: number } as { line?: number; col?: number };
  for (let i = at.length; i >= 0; i--) {
    const node: unknown = i === 0 ? doc.contents : doc.getIn(at.slice(0, i), true);
    const range = (node as { range?: [number, number, number] } | null)?.range;
    if (range) return parsed.lines.linePos(range[0]) satisfies { line?: number; col?: number } as { line?: number; col?: number };
  }
  return {} satisfies { line?: number; col?: number } as { line?: number; col?: number };
}

/** What reading YAML gives: why it does not parse, or its data. */
type YamlRead = { why: string; data?: undefined } | { why?: undefined; data: unknown };

/**
 * The YAML in `text` as plain data, or why it does not parse: how the tree of a factory's access is read.
 * @param text The file's text.
 */
function yamlDataOf(text: string) {
  try {
    return { data: parse(text) as unknown } satisfies YamlRead as YamlRead;
  } catch (err) {
    return { why: err instanceof Error ? err.message : String(err) } satisfies YamlRead as YamlRead;
  }
}

/** Where each kind of access sits in a factory's tree, and the Schema of its spec. */
const ACCESS_FILES = [
  { kind: 'Role', holder: 'roles', leaf: 'role.yaml' },
  { kind: 'RoleBinding', holder: 'rolebindings', leaf: 'rolebinding.yaml' },
  { kind: 'ClusterRoleBinding', holder: 'clusterrolebindings', leaf: 'clusterrolebinding.yaml' },
] as const;

/** What reading one access document gives: why it does not read, or its spec. */
type SpecRead = { why: string; spec?: undefined } | { why?: undefined; spec: unknown };

/** The spec of the document `file` of `tree` as `kind`'s Schema decodes it, or why it does not read. */
function accessSpecIn(tree: string, file: string, kind: AccessKind) {
  const text = yamlDataOf(fs.readFileSync(path.join(tree, file), 'utf8'));
  if (text.why !== undefined) return { why: text.why } satisfies SpecRead as SpecRead;
  const doc = text.data as { spec?: unknown } | null;
  const decoded = Schema.decodeUnknownResult(ACCESS_SPECS[kind])(doc?.spec);
  return (Result.isFailure(decoded)
    ? { why: `its spec is not what a ${kind} holds` }
    : { spec: decoded.success }) satisfies SpecRead as SpecRead;
}

/**
 * The documents of access a factory's tree `tree` holds (`roles/<name>/role.yaml`, `rolebindings/<name>/rolebinding.yaml`,
 * `clusterrolebindings/<name>/clusterrolebinding.yaml`), each spec decoded by objects' Schema for its kind; or the first file that does
 * not read, and why.
 * @param tree The factory's tree folder.
 */
export function accessIn(tree: string) {
  const documents: AccessDocument[] = [];
  for (const { kind, holder, leaf } of ACCESS_FILES) {
    const dir = path.join(tree, holder);
    const names = fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [];
    for (const name of names.filter((n) => fs.existsSync(path.join(dir, n, leaf)))) {
      const file = `${holder}/${name}/${leaf}`;
      const read = accessSpecIn(tree, file, kind);
      if (read.why !== undefined) return { unread: file, why: read.why };
      documents.push({ kind, name, spec: read.spec });
    }
  }
  return { documents };
}

/** The Schema of the spec each kind of access document holds: objects' own, which the Role door decodes a write by. */
const ACCESS_SPECS = { Role: RoleSpec, RoleBinding: RoleBindingSpec, ClusterRoleBinding: ClusterRoleBindingSpec } as const;

/**
 * Each access document (`roles/`, `rolebindings/`, `clusterrolebindings/`) of `folder` whose spec objects' Schema for its kind
 * refuses: a rule naming a resource or verb the api does not serve, a role reference of the wrong kind, a missing key, each at the key.
 * @param folder The template's folder as read.
 */
function accessSpecRefusals(folder: ReadFolder) {
  return [...folder.documents].flatMap(([file, doc]) => {
    const kind = documentFile(file, folder.name)?.kind;
    const spec = typeof doc === 'object' && doc !== null && 'spec' in doc ? doc.spec : undefined;
    if ((kind !== 'Role' && kind !== 'RoleBinding' && kind !== 'ClusterRoleBinding') || spec === undefined) return [];
    const decoded = Schema.decodeUnknownResult(ACCESS_SPECS[kind])(spec, { reportInput: true });
    if (Result.isSuccess(decoded)) return [];
    const place = refusedIn(decoded.failure.issue)[0];
    const at: Array<string | number> = ['spec', ...(place?.path ?? []).map((part) => (typeof part === 'number' ? part : String(part)))];
    const words =
      place === undefined
        ? `is not what a ${kind} holds`
        : place._tag === 'MissingKey'
          ? 'is missing'
          : `is ${JSON.stringify(place.input) ?? 'undefined'}, where ${place.message ?? `a ${kind} holds ${place.expected}`}`;
    return [{ file, at, message: `${spelled(at)} ${words}` }];
  });
}

/** The template `name` of the tree `files`, read: its files, each document parsed, and what stops one being read, at its line. */
function readTemplateFolder(name: string, files: readonly TreeFile[], problems: Problem[]) {
  const parsed = new Map<string, Parsed>();
  for (const file of files) {
    if (!documentFile(file.path, name)) continue;
    const doc = parseDocument(file.path, Buffer.from(file.bytes).toString('utf8'), problems);
    if (doc) parsed.set(file.path, doc);
  }
  const documents = new Map([...parsed].map(([file, { doc }]) => [file, doc === undefined ? null : (doc.toJS() as unknown)]));
  return { folder: { name, files: files.map((f) => f.path), documents }, parsed };
}

/** The names of Nemia's own skills, the place's and the builtin ones (`packageSkillFolders`), each present to a template that names it. */
export const packageSkillNames = () => packageSkillFolders().map(([name]) => name) satisfies string[];

/**
 * A problem as a person reads it: `<file>:<line>:<col>: <words>`, or `<file>: <words>` where it has no line.
 * @param p The problem.
 */
export const problemLine = (p: Problem) => `${p.file}${p.line === undefined ? '' : `:${p.line}:${p.col ?? 1}`}: ${p.message}`;

/**
 * A problem of the document `file` of `tree`, at the line the value at `at` in it stands on, or the nearest one that has a line.
 * Pure.
 * @param tree The template's tree as read.
 * @param file The document's path in it.
 * @param at The keys and indexes from the document's root to the value.
 * @param message The words of the problem.
 */
export function problemAt(tree: TemplateTree, file: string, at: ReadonlyArray<string | number>, message: string) {
  const found = tree.files.find((one) => one.path === file);
  const parsed = found && parseDocument(file, Buffer.from(found.bytes).toString('utf8'), []);
  return { file, ...(parsed && lineOf(parsed, at)), message } satisfies Problem;
}

/** A template as read and checked: every problem, sorted, its documents read (`folder`), and the version its manifest gives. */
export type CheckedTemplate = TemplateTree & { folder: ReadFolder; version: unknown };

/**
 * The tree `tree` checked: every problem at once, sorted by file then line — what its read found (a link, a path longer than an archive
 * holds), a document that does not parse, and each that `checkTemplate` refuses, at the line its value stands on. An add-on's tree is
 * checked as one (`checkAddOn`): what it names of a template is read once it is in one (`assembledTree`). `packageSkills` names
 * Nemia's own skills, the place's and the builtin ones, a template may name (`packageSkillNames`). Pure.
 * @param tree The template's tree as read: its files and the problems the read found.
 * @param packageSkills Nemia's own skills, the place's and the builtin ones, a template may name.
 * @param lists The models each harness lists, as the store recorded them, which the agents' models are judged against; none where
 * undefined.
 */
export function checkedTree(tree: TemplateTree, packageSkills: readonly string[], lists?: ModelLists) {
  const problems = [...tree.problems];
  const { folder, parsed } = readTemplateFolder(tree.name, tree.files, problems);
  const byPath = new Map(tree.files.map((f) => [f.path, f]));
  const text = (file: string) => {
    const found = byPath.get(file);
    return found === undefined ? '' : Buffer.from(found.bytes).toString('utf8');
  };
  const refusals: Refusal[] = [
    ...(isAddOn(folder)
      ? checkAddOn(folder, text)
      : checkTemplate(folder, [...packageSkills], text, (file) => sharedLinesOf(text(file)), needsDeclaredIn, SHIPPED_PLACE_NEEDS, lists)),
    ...accessSpecRefusals(folder),
  ];
  for (const refusal of refusals) {
    const doc = parsed.get(refusal.file);
    const at = doc ? lineOf(doc, refusal.at) : { line: refusal.line, col: refusal.col };
    problems.push({ file: refusal.file, ...at, message: refusal.message });
  }
  problems.sort((a, b) => a.file.localeCompare(b.file) || (a.line ?? 0) - (b.line ?? 0) || (a.col ?? 0) - (b.col ?? 0));
  const manifest = folder.documents.get('nemia.yaml') as { spec?: { version?: unknown } } | null | undefined;
  return { ...tree, problems, folder, version: manifest?.spec?.version };
}

/**
 * The tree of `template` with each add-on of `addOns` in it, in their order, as `checkedTree` checks any template's: under the template's
 * name and version, its digest the assembled content's. Where a package does not pass by itself, or an add-on has no place in the
 * template, the tree stays the template's and its problems say so, an add-on's under its name: `<add-on>/nemia.yaml`. Pure.
 * @param template The template's tree as read.
 * @param addOns Each add-on's tree as read, in the order the factory lists them, with where it is kept (a shared workflow's source is
 * matched against it).
 * @param nemia This Nemia's version, which an add-on's `needs` are read against.
 * @param packageSkills Nemia's own skills, the place's and the builtin ones, a template may name.
 * @param lists The models each harness lists, as the store recorded them; none where undefined.
 */
export function assembledTree(
  template: TemplateTree & { source?: string },
  addOns: readonly (TemplateTree & { source?: string })[],
  nemia: string,
  packageSkills: readonly string[],
  lists?: ModelLists,
) {
  const checked = checkedTree(template, packageSkills, lists);
  const own = addOns.map((addOn) => {
    const read = checkedTree(addOn, packageSkills, lists);
    const kind = isAddOn(read.folder) ? [] : [{ file: 'nemia.yaml', message: 'is no add-on: its kind is AddOn.' }];
    return { ...read, problems: [...kind, ...read.problems], ...(addOn.source !== undefined && { source: addOn.source }) };
  });
  const under = (name: string, problem: Problem) => ({ ...problem, addOn: name, file: `${name}/${problem.file}` });
  const alone = [...checked.problems, ...own.flatMap((addOn) => addOn.problems.map((problem) => under(addOn.name, problem)))];
  if (alone.length) return { ...checked, problems: alone } satisfies CheckedTemplate;
  const texts = new Map(template.files.map((file) => [file.path, file]));
  const text = (file: string) => Buffer.from(texts.get(file)?.bytes ?? []).toString('utf8');
  const declared = new Set(Object.keys(declaredSettings(checked.folder, text)));
  const { files, refusals } = assembled(
    { ...checked, ...(template.source !== undefined && { source: template.source }) },
    own,
    nemia,
    declared,
  );
  if (refusals.length) {
    const problems = refusals.map(({ addOn, at, message }) => {
      const manifest = addOns.find((one) => one.name === addOn)?.files.find((file) => file.path === 'nemia.yaml');
      const parsed = parseDocument('nemia.yaml', Buffer.from(manifest?.bytes ?? []).toString('utf8'), []);
      return under(addOn, { file: 'nemia.yaml', ...(parsed && lineOf(parsed, at)), message });
    });
    return { ...checked, problems } satisfies CheckedTemplate;
  }
  return checkedTree(folderTreeOf(template.name, [...files]), packageSkills, lists) satisfies CheckedTemplate;
}

/**
 * A template opened for a render: `checkedTree`'s, one of its files by its path in it (`file`), that file's text (`text`), and the lines
 * of a file of shared lines (`lines`, `sharedLinesOf`).
 */
export type OpenTemplate = CheckedTemplate & {
  file: (at: string) => TreeFile;
  text: (at: string) => string;
  lines: (at: string) => string[] | undefined;
};

/**
 * The tree read from `source`, checked (`checkedTree`), each of its files then read off the tree. Refused: a file asked for that is no
 * file of the template (Invalid), so a `{path}` cannot reach out. Pure.
 * @param source The template's place the tree was read from.
 * @param tree The template's tree as read.
 * @param packageSkills Nemia's own skills, the place's and the builtin ones, a template may name.
 */
export function openedTree(source: string, tree: TemplateTree, packageSkills: readonly string[]) {
  const checked = checkedTree(tree, packageSkills);
  const byPath = new Map(checked.files.map((f) => [f.path, f]));
  const file = (at: string) => {
    const found = byPath.get(at);
    if (found === undefined)
      throw new Invalid({
        message: `${at} is no file of the template ${source}: name a file of the template, by its path in it.`,
        details: { kind: 'Template', name: tree.name, causes: [{ reason: 'FieldValueNotFound', field: `files[${at}]` }] },
      });
    return found;
  };
  const text = (at: string) => Buffer.from(file(at).bytes).toString('utf8');
  return { ...checked, file, text, lines: (at) => sharedLinesOf(text(at)) } satisfies OpenTemplate;
}

/**
 * The tree `name` of `files` as a read of a folder answers it: each path longer than an archive holds a problem, else its digest.
 * @param name The template's name.
 * @param files The folder's files as read.
 */
function folderTreeOf(name: string, files: TreeFile[]) {
  const problems = pathRefusals(name, files);
  return { name, files, problems, digest: problems.length ? undefined : contentDigest(name, files) };
}

/** The files of the workflow folder `dir`, by path from it; a link refused by name. */
function filesOf(dir: string, refusals: string[]) {
  const problems: Problem[] = [];
  const files = walkFolder(dir, problems);
  refusals.push(...problems.map((p) => `${path.join(dir, p.file)}: ${p.message}`));
  return files satisfies string[];
}

/** The step `file` of a workflow as its file writes it, its own keys by the names the parser reads; or why it does not read. */
function stepSource(dir: string, file: string, refusals: string[]) {
  const at = path.join(dir, file);
  try {
    if (fs.lstatSync(at).isSymbolicLink()) throw new Error(`${at} is a link, and a step's file is its own: copy what it points at here.`);
    const text = fs.readFileSync(at, 'utf8');
    const { block } = splitFrontmatter(at, text);
    const read = block === null ? undefined : readKeys<string>(at, block, () => undefined, MAP_KEYS);
    const passed = read?.block?.passed;
    return [
      {
        name: path.basename(file, '.md'),
        keys: (read?.meta ?? {}) as Record<string, string>,
        file: at,
        text,
        ...(passed && { passed }),
      },
    ];
  } catch (err) {
    refusals.push((err as Error).message);
    return [];
  }
}

/** The workflows `names` of the repository's folder of workflows `root`, each read; a name it holds no workflow of refused, by name. */
function workflowSources(root: string, names: readonly string[], factory: string | undefined, refusals: string[]) {
  const held = new Set(workflowsIn(root));
  return names.flatMap((name) => {
    if (!held.has(name)) {
      refusals.push(
        `the factory ${factory} attaches ${name}, and ${root} holds no workflow ${name}: write it there, or detach it — nemia edit factories/${factory}.`,
      );
      return [];
    }
    const dir = path.join(root, name);
    const steps = stepFiles(entriesOf(dir)).flatMap((file) => stepSource(dir, file, refusals));
    return [{ name, dir, steps, files: filesOf(dir, refusals) }];
  });
}

/**
 * Where an export of the repository `from` looks for the agents and skills its workflows name, as a workflow of its `workflows/` looks:
 * a workflow folder of it (`workflowDir`, a name no workflow has), its places, and each folder of agents, first root first.
 * @param home The store's root folder.
 * @param from The repository's folder exported from.
 */
export function lookupsOf(home: string, from: string) {
  const workflowDir = path.join(path.resolve(from), 'workflows', '_');
  const places = placesOf(home, path.resolve(from));
  return { workflowDir, places, agentDirs: lookupRoots(workflowDir, places).map((r) => path.join(r, 'agents')) };
}

/**
 * What an export's program read through the Agent and Skill doors over the roots of `lookupsOf`: each folder of agents, first root first,
 * with each agent it holds, read or the refusal of it; and where each skill a workflow of it may name is found.
 */
export type ExportFound = {
  agents: ReadonlyArray<{ dir: string; found: ReadonlyMap<string, Agent | Error> }>;
  skills: SkillsFound['at'];
};

/** The loader's answer for an agent and a skill, over what the doors found (`ExportFound`), the first root that has a name winning. */
function lookups({ agents, skills }: ExportFound) {
  return {
    agent: (name) => {
      const at = agents.find(({ found }) => found.has(name));
      const agent = at?.found.get(name);
      if (!at || agent === undefined) return undefined;
      if (agent instanceof Error) return { refused: agent.message };
      const beside = (file: string | undefined) => (file ? fs.readFileSync(path.join(at.dir, file), 'utf8') : undefined);
      return {
        name,
        file: path.join(at.dir, `${name}.md`),
        agent,
        output: beside(agent.keys.output),
        view: beside(agent.keys.view),
        gateView: beside(agent.keys.gateView),
      };
    },
    skill: (name) => {
      const dir = skills.get(name);
      if (dir === undefined) return undefined;
      if (dir instanceof Error) return { refused: dir.message };
      if (givenSkillOf(name)?.folder !== undefined || givenSkillOf(name)?.volume !== undefined) return { named: dir };
      return isBuiltinSkill(dir) ? 'builtin' : { dir };
    },
  } satisfies Pick<Source, 'agent' | 'skill'>;
}

/** The factory's parts a draft holds, as its door read them; one whose repositories do not hold `from` refused. */
function factorySource(parts: FactoryParts, from: string, refusals: string[]) {
  const { factory, instruction, rules } = parts;
  const { name } = factory;
  const outside = outsideRefusal(factory, from);
  if (outside) {
    const worked = workedOn(factory).sort();
    if (!worked.length)
      throw new Invalid({
        message: outside.replace('Nothing was started.', 'Nothing was written.'),
        details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueInvalid', field: 'from' }] },
      });
    throw new Invalid({
      message: `${from}: the factory ${name} works on ${worked.join(', ')}, and its workflows are read from one of them: --from ${worked[0]}. Nothing was written.`,
      details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueInvalid', field: 'from' }] },
    });
  }
  if (instruction.error) refusals.push(`the factory ${name}'s instruction: ${instruction.error}`);
  if (rules.error) refusals.push(`the factory ${name}'s rules: ${rules.error}`);
  return {
    source: {
      name,
      file: parts.file,
      hires: factory.hires,
      instruction: instruction.words === null ? undefined : { words: instruction.words, file: instruction.file },
      rules: rules.words === null ? undefined : { words: rules.words, file: rules.file },
      ...(factory.revisions === undefined ? {} : { revisions: factory.revisions }),
    },
    workflows: [...factory.workflows],
  };
}

/** The files of the file or folder `from`, under `at` in a tree, each with its mode; a link refused by name. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
function copiedFiles(from: string, at: string): TreeFile[] {
  const stat = fs.lstatSync(from);
  if (stat.isSymbolicLink())
    throw new Invalid({
      message: `${from} is a link, and a template's files are its own: copy what it points at there.`,
      details: { kind: 'Template', causes: [{ reason: 'FieldValueInvalid', field: `files[${at}]` }] },
    });
  if (stat.isDirectory())
    return fs
      .readdirSync(from)
      .sort()
      .flatMap((name) => copiedFiles(path.join(from, name), `${at}/${name}`));
  return [{ path: at, mode: stat.mode & 0o777, bytes: fs.readFileSync(from) }];
}

/** The files of the skill folder `dir` under `at` (`skillFiles`), each a regular file with its mode; refused with its link refusal. */
function skillTree(dir: string, at: string) {
  return skillFiles(dir).map((file) => {
    if ('refused' in file) throw new WorkflowError([file.refused]);
    return { path: `${at}/${file.path}`, mode: fs.statSync(file.real).mode & 0o777, bytes: fs.readFileSync(file.real) };
  }) satisfies TreeFile[];
}

/** The mode a document or a text of a draft is written with: a plain file's. */
const PLAIN = 0o644;

/**
 * The draft's files as a tree: a document as YAML on lines of any length, a text as it is, a copy with its modes, and a skill as its
 * real files (`skillFiles`); a path given twice holds what was given last. Reads the copies and skills the draft names.
 * @param draft The draft, as `draftOf` made it.
 */
function treeOfDraft(draft: Draft) {
  const files = new Map<string, TreeFile>();
  for (const file of draft.files) {
    const made =
      'copy' in file
        ? copiedFiles(file.copy, file.path)
        : 'skill' in file
          ? skillTree(file.skill, file.path)
          : [
              {
                path: file.path,
                mode: PLAIN,
                bytes: Buffer.from('document' in file ? stringify(file.document, { lineWidth: 0 }) : file.text),
              },
            ];
    for (const one of made) files.set(one.path, one);
  }
  return [...files.values()];
}

/** A factory's words as read where they are kept: its words, or null where there are none, why they do not read, and its file. */
type WordsRead = { words: string | null; error: string | null; file: string };

/**
 * A factory an export holds the parts of, as the api of the context in use answers them: the factory's name, repositories, attached
 * workflows, hires and revisions policy, where it is kept, its instruction and its rules.
 */
export type FactoryParts = {
  factory: Pick<Factory, 'name' | 'volumes' | 'workflows' | 'hires' | 'revisions'>;
  file: string;
  instruction: WordsRead;
  rules: WordsRead;
};

/** What `nemia template export` asks: the folder to write, the repository to read, and the factory whose parts it holds. */
export type ExportAsk = { dir: string; from: string; factory?: FactoryParts };

/**
 * The tree of a template to be written at `ask.dir` from the repository `ask.from`: each workflow of its `workflows/` (with `factory`,
 * only those it attaches), the agents and skills they name as the Agent and Skill doors found them over `lookupsOf`'s roots (`found`),
 * the factory's hires, instruction and rules; and checked. Answers the folder, its name, its tree, and where each part came from; the
 * Template door writes it. Refused, nothing written: a folder that is no name, a factory whose repositories are not `from`, a workflow it
 * attaches that `from` lacks (but a builtin one, which every factory lists and no repository holds), what `draftOf` refuses, and a
 * draft that does not pass its own check (Invalid), each problem by name; a `from` with no workflows/ (NotFound).
 * @param ask Where the template is written (`dir`), the repository it is exported from (`from`), and the factory, where one is given.
 * @param packageSkills Nemia's own skills, the place's and the builtin ones, a template may name.
 * @param found The agents and skills the Agent and Skill doors found over `lookupsOf`'s roots.
 */
export function exportTree(ask: ExportAsk, packageSkills: readonly string[], found: ExportFound) {
  const dir = path.resolve(ask.dir);
  const from = path.resolve(ask.from);
  const name = path.basename(dir);
  const misnamed = templateNameRefusal(name);
  if (misnamed !== null)
    throw new Invalid({
      message: `${dir}: ${misnamed}`,
      details: { kind: 'Template', name, causes: [{ reason: 'FieldValueInvalid', field: 'dir' }] },
    });
  const root = path.join(from, 'workflows');
  if (!fs.statSync(root, { throwIfNoEntry: false })?.isDirectory())
    throw new NotFound({
      message: `${from} holds no workflows/, the folder export reads: name the repository that does, with --from.`,
      details: { kind: 'Template', name, causes: [{ reason: 'FieldValueNotFound', field: 'from' }] },
    });
  const refusals: string[] = [];
  const factory = ask.factory === undefined ? undefined : factorySource(ask.factory, from, refusals);
  const held = new Set(workflowsIn(root));
  const own = (factory?.workflows ?? [...held]).filter((name) => held.has(name) || !BUILTIN_WORKFLOW_NAMES.includes(name));
  const workflows = workflowSources(root, own, ask.factory?.factory.name, refusals);
  const draft = draftOf({ template: name, workflows, factory: factory?.source, ...lookups(found) });
  refusals.push(...draft.refusals);
  if (refusals.length)
    throw new Invalid({
      message: `${dir} was not written:\n${refusals.map((r) => `  ${r}`).join('\n')}`,
      details: { kind: 'Template', name },
    });
  const files = treeOfDraft(draft);
  const { problems } = checkedTree(folderTreeOf(name, files), packageSkills);
  if (problems.length)
    throw new Invalid({
      message: `${dir} was not written, since the draft does not pass:\n${problems.map((p) => `  ${problemLine(p)}`).join('\n')}`,
      details: { kind: 'Template', name },
    });
  return { dir, name, files, from: draft.from };
}

/** The words a version may hold to name a default archive: one file-name part, never a slash, a backslash or a part that climbs. */
const VERSION_PART = /^[0-9A-Za-z][0-9A-Za-z.+-]*$/;

/** The archive pack writes where `--out` names none, `<name>-<version>.tgz` in `cwd`; a version that is no file-name part refused. */
function defaultOut(dir: string, name: string, version: unknown) {
  const text = String(version);
  if (!VERSION_PART.test(text))
    throw new Invalid({
      message: `${dir}: the version ${JSON.stringify(text)} in nemia.yaml names no file, and pack names its archive <name>-<version>.tgz: write a version of letters, digits, dots, + and -, or name the archive with --out.`,
      details: { kind: 'Template', name, causes: [{ reason: 'FieldValueInvalid', field: 'version' }] },
    });
  return `${name}-${text}.tgz`;
}

/**
 * The folder `dir`, as a template's place, or refused where it is no folder (NotFound): what pack packs.
 * @param dir The folder's path.
 */
export function folderAsked(dir: string) {
  if (!fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory())
    throw new NotFound({
      message: `${dir} is no folder: name a template's folder, the one that holds its nemia.yaml.`,
      details: { kind: 'Template', name: path.basename(dir), causes: [{ reason: 'FieldValueNotFound', field: 'dir' }] },
    });
  return path.resolve(dir);
}

/**
 * The archive `archive`, as a template's place, or refused where it is no file (NotFound): what unpack reads.
 * @param archive The archive's path.
 */
export function archiveAsked(archive: string) {
  if (!fs.statSync(archive, { throwIfNoEntry: false })?.isFile())
    throw new NotFound({
      message: `${archive} is no file: name an archive nemia template pack wrote.`,
      details: { kind: 'Template', causes: [{ reason: 'FieldValueNotFound', field: 'archive' }] },
    });
  return path.resolve(archive);
}

/** What `nemia template pack` asks: the template's folder, the archive to write (by default `<name>-<version>.tgz`), and where from. */
export type PackAsk = { dir: string; out?: string; cwd: string };

/**
 * Where pack writes the archive of the checked folder `read`: `ask.out` resolved from `ask.cwd`, by default `<name>-<version>.tgz` there.
 * Refused: a folder that does not pass its check, every problem at its line, and a version that names no file where no `out` is given
 * (Invalid).
 * @param ask The folder packed, the archive's path where one is given (`out`), and the working folder it resolves from (`cwd`).
 * @param read The folder, read and checked.
 */
export function packOut(ask: PackAsk, read: CheckedTemplate) {
  if (read.problems.length)
    throw new Invalid({
      message: `${ask.dir} was not packed, since it does not pass:\n${read.problems.map((p) => `  ${problemLine(p)}`).join('\n')}`,
      details: { kind: 'Template', name: read.name },
    });
  return path.resolve(ask.cwd, ask.out ?? defaultOut(ask.dir, read.name, read.version));
}
