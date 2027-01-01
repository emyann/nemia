/**
 * `nemia template`, its forms entries of the command table, the command line's alone: `check`, which reads a template's folder or
 * archive and refuses every problem it has at once, each at its file and line; `export`, which writes a draft of one from a repository
 * and, with `--factory`, the factory's hires, instruction and rules, which the client (`apps/cli`) reads through the api of the context in
 * use and hands on stdin (`--factory-parts -`), so no store is read here; `pack`, which writes a checked folder into one archive, and
 * `unpack`, which writes an archive's folder back. Their handlers answer data, and the CLI prints it.
 */
import { listedModels } from '../harness/models.store.ts';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Result, Schema } from 'effect';
import { READS_DISK, REVISIONS_POLICIES, type StatusCause } from 'objects';
import { tried } from '../runtime-client.ts';
import { leftOut, type Flag, type Spec } from '../command/command.ts';
import type { Command } from '../command/entry.verb.ts';
import { Invalid } from '../refusal/refusal.ts';
import { writerText as textOf } from '../yours/yours.ts';
import { TemplateDoor, templatePlace } from './door/templates.store.ts';
import { sourceGiven } from './door/templates.ts';
import { isAddOn } from './index.ts';
import { unloadedWorkflows } from '../factory/applied/rendered.verb.ts';
import { startingProblems } from './starting.verb.ts';
import { upgradeProblems } from './upgrade-add-ons.verb.ts';
import { VERSION } from '../version/version.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { AgentDoor } from '../agents/agent-door.store.ts';
import { SkillDoor } from '../skills/skill-door.store.ts';
import type { AgentName } from '../agents/agents.model.ts';
import type { Agent } from '../agents/agents.ts';
import { TemplateSource } from './door/templates.model.ts';
import {
  archiveAsked,
  assembledTree,
  checkedTree,
  exportTree,
  openedTree,
  folderAsked,
  lookupsOf,
  packOut,
  packageSkillNames,
  problemCause,
  problemLine,
  writtenProblems,
  type ExportFound,
  type FactoryParts,
} from './template.store.ts';

const TEMPLATE_HELP = `nemia template lint <folder|archive> [--template <template>]
nemia template export <folder> --from <repo> [--factory <name>]
nemia template pack <folder> [--out <file>]
nemia template unpack <archive> <dir>

A factory template is a folder: nemia.yaml, its manifest, with the factory's hires; NEMIA.md, its instruction;
RULES.md, the rules its agents are told; workflows/<workflow>/WORKFLOW.md and each step's <step>.md, its keys in the frontmatter;
agents/<agent>/agent.yaml, instructions.md, output.schema.json, view.json and gate-view.json; skills/<skill>/SKILL.md
and what is beside it. Each .yaml holds one document, of apiVersion nemia.dev/v1alpha1.

  nemia template lint   reads the folder and refuses every problem at once, each at its file and line,
                 sorted by file: a file outside the layout, a document that does not parse, a wrong apiVersion,
                 kind or name, a hire, a skill, an after: or loop: naming nothing the folder holds, a
                 a setting its page or nemia.yaml does not declare, a harness block's key, word or option its harness lacks
                 or the runtime sets itself, any block on an a2a: agent, and a git or url source, not yet read.
                 and a workflow a start would refuse to load, its settings at their defaults, and the add-ons its spec.addOns
                 lists as a factory's start, on each origin their conditions name: one that is not builtin, a setting the
                 add-on does not declare, two that clash where both are attached, and the same of the add-ons
                 its spec.upgrade.addOns picks on a factory's settings.
                 A folder with none prints that it passes, and the digest of its content. An archive is
                 checked as the folder it holds. An add-on's folder, whose nemia.yaml is of kind AddOn, is linted
                 too: by itself, and with --template in that template, a builtin one by its name or a folder
                 or archive by its path, where each step it inserts and each step it extends must be there.
  nemia template export writes a new folder from the repository --from: each workflow of its workflows/ —
                 with --factory, only those the factory attaches, and its hires, instruction and rules — the
                 agents their steps name and the skills those agents and steps name, found where a run finds them;
                 a builtin skill of Nemia's is left out. It prints each part and where it came from, and writes
                 nothing while a key has no place in a template, or the draft does not pass its own check.
  nemia template pack   writes a folder that passes its check into one archive, a gzipped tar of the folder
                 any tar opens (tar xzf), at --out, by default <name>-<version>.tgz here; it prints the
                 archive and the digest of its content: the sha256 of the tar inside, not of the .tgz
                 file, the same for the folder, its archive and the folder unpacked from it.
  nemia template unpack writes the folder an archive holds at <dir>/<name>, each file's bytes and mode
                 as packed, and prints it with the digest of its content. It runs no check: check it.

Refused, and nothing written: a folder that holds files already, or whose name is not lowercase words joined
by dashes; a --from with no workflows/, or not one of the factory's repositories; a factory not filed; a
workflow the factory attaches that --from lacks; a step filled both by its own agent: and a hire; a pack
whose --out is there already, or whose folder does not pass; an unpack whose <dir>/<name> holds files, or
whose archive holds an entry that is no file of the folder: a path that climbs out of it or is absolute, a
link, a device, an extended header, a second top folder, a path given twice. An archive repacked by hand
with such entries is refused: pack the folder with nemia template pack.`;

/** Why the api serves no template: a template is a folder on the machine nemia runs on. */
const HERE = { side: 'cli', why: 'a template is a folder on the machine nemia runs on; the board reads none yet' } as const;

/** `nemia template lint`'s spec: the folder or archive, and the template an add-on's is linted in. */
const CHECK_SPEC: Spec = {
  positionals: [{ key: 'folder', takes: 'required', kind: 'text' }],
  flags: [
    {
      flag: '--template',
      kind: 'text',
      key: 'template',
      takes: 'nemia template lint --template takes the template the add-on goes into: --template <template>',
    },
  ],
  unknown: (arg) =>
    `nemia template lint reads one folder or archive, and does not take ${arg}: nemia template lint <folder|archive> [--template <template>].`,
  missing: "nemia template lint takes a template's folder or archive: nemia template lint <folder|archive>.",
};

/** The line that says the digest of a template's content. */
const digestLine = (digest: string | undefined) => `digest of the content: ${digest ?? 'none'}`;

/** A problem said as a sentence alone, as a refusal's cause: about no field, its file and line in its words. */
const saidCause = (message: string) => ({ reason: 'FieldValueInvalid', message }) satisfies StatusCause;

/**
 * The folder or archive `folder`, read through the Template door and checked: it passes with its digest, or every problem is refused. With
 * `into`, the template an add-on goes into, what the two make together is checked too (`assembledTree`). The workflows of a template, or of
 * the two together, are loaded as a start loads them (`unloadedWorkflows`).
 */
export const lintedTemplate = Effect.fn('templateLint')(function* (folder: string, into: string | undefined) {
  const { templates } = yield* TemplateDoor;
  const read = yield* templates.read(TemplateSource.read(path.resolve(folder)));
  const lists = listedModels(yield* StoreRoot);
  const alone = checkedTree(read, packageSkillNames(), lists);
  const { digest } = alone;
  const whole =
    into === undefined || alone.problems.length
      ? alone
      : assembledTree(yield* templates.read(TemplateSource.read(yield* templatePlace(sourceGiven(into)))), [read], VERSION, (tree) =>
          checkedTree(tree, packageSkillNames(), lists),
        );
  const judged = whole.problems.length > 0 || isAddOn(whole.folder) ? [] : unloadedWorkflows(openedTree(folder, whole));
  const starting =
    whole.problems.length > 0 || isAddOn(whole.folder)
      ? []
      : [...(yield* startingProblems(read, lists)), ...(yield* upgradeProblems(read, lists))];
  const said = [...starting, ...judged];
  const written = writtenProblems(whole);
  const problems = [...written.map(problemLine), ...said];
  if (problems.length)
    return yield* Effect.fail(
      new Invalid({
        message: `${folder} does not pass, with ${problems.length} problem${problems.length === 1 ? '' : 's'}:\n${problems.join('\n')}`,
        details: { kind: 'Template', name: read.name, causes: [...written.map(problemCause), ...said.map(saidCause)] },
      }),
    );
  return { folder, digest };
});

/** `nemia template lint`: the folder or archive passes, with the digest of its content, or every problem it has, refused at once. */
const TEMPLATE_CHECK: Command<{ folder: string; digest: string | undefined }> = {
  name: 'template lint',
  usage: '<folder|archive> [--template <template>]',
  help: ["check a template's or an add-on's folder or archive: every problem at once,", 'each at its file and line'],
  spec: CHECK_SPEC,
  check: (args) => leftOut(CHECK_SPEC, args),
  writes: false,
  class: 'read',
  only: HERE,
  port: READS_DISK,
  manual: TEMPLATE_HELP,
  handler: (args) => lintedTemplate(textOf(args, 'folder') ?? '', textOf(args, 'template')),
  print: ({ folder, digest }) => [`${folder} passes`, digestLine(digest)],
};

/** `--from <repo>`: the repository export reads. */
const FROM: Flag = {
  flag: '--from',
  kind: 'text',
  key: 'from',
  takes: 'nemia template export takes the repository to read: --from <repo>',
};

/** `--factory <name>`: the factory whose attached workflows, hires, instruction and rules the draft holds. */
const FACTORY: Flag = {
  flag: '--factory',
  kind: 'name',
  key: 'factory',
  takes: 'nemia template export --factory takes a factory: --factory <name>',
};

/**
 * `--factory-parts <file|->`: where the factory's parts are read, stdin for `-`, as the client hands them; the command line's alone,
 * since the parts are what the client read through the api of the context in use, and a person types `--factory <name>`.
 */
const FACTORY_PARTS: Flag = {
  flag: '--factory-parts',
  kind: 'text',
  key: 'factoryParts',
  takes: "nemia template export --factory-parts takes where the factory's parts are read: --factory-parts -",
};

/** `nemia template export`'s spec: the folder to write, `--from`, `--factory`, and the parts the client hands. */
const EXPORT_SPEC: Spec = {
  positionals: [{ key: 'folder', takes: 'required', kind: 'text' }],
  flags: [FROM, FACTORY, FACTORY_PARTS],
  unknown: (arg) =>
    arg.startsWith('-')
      ? `nemia template export does not take ${arg}: nemia template export <folder> --from <repo> [--factory <name>].`
      : `nemia template export writes one folder, and ${arg} is a second: nemia template export <folder> --from <repo>.`,
  missing: 'nemia template export takes the folder to write and the repository to read: nemia template export <folder> --from <repo>.',
};

/** What an export answers: the folder written, and where each part came from. */
type Exported = { dir: string; from: ReadonlyArray<{ part: string; from: string }> };

/** A factory's words as the client hands them: its words, or null where there are none, why they do not read, and its file. */
const WordsGiven = Schema.Struct({ words: Schema.NullOr(Schema.String), error: Schema.NullOr(Schema.String), file: Schema.String });

/**
 * A factory's parts as the client hands them on stdin (`--factory-parts -`), read through the api of the context in use: the factory's
 * name, volumes, attached workflows, hires and revisions policy, where it is kept, its instruction and its rules.
 */
const PartsGiven = Schema.Struct({
  factory: Schema.Struct({
    name: Schema.String,
    volumes: Schema.Array(Schema.Struct({ path: Schema.String, readOnly: Schema.Boolean })),
    workflows: Schema.Array(Schema.String),
    hires: Schema.Record(Schema.String, Schema.String),
    revisions: Schema.optionalKey(Schema.Literals(REVISIONS_POLICIES)),
  }),
  file: Schema.String,
  instruction: WordsGiven,
  rules: WordsGiven,
});

/**
 * The parts of the factory `name` handed at `from` — `-`, stdin, or a file — read and decoded; refused, naming the command that hands
 * them, where they do not read, do not decode, or are another factory's.
 */
const partsGiven = Effect.fn('partsGiven')(function* (name: string, from: string) {
  const handOn = `the client hands them: nemia template export <folder> --from <repo> --factory ${name}`;
  const text = yield* Effect.try({
    try: () => fs.readFileSync(from === '-' ? 0 : from, 'utf8'),
    catch: (err) =>
      new Invalid({
        message: `the parts of the factory ${name} do not read at ${from}: ${String(err)}; ${handOn}.`,
        details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueInvalid', field: 'from' }] },
      }),
  });
  const parts = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(PartsGiven))(text).pipe(
    Effect.mapError(
      (err) =>
        new Invalid({
          message: `the parts of the factory ${name} are not a factory's: ${err.message}; ${handOn}.`,
          details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueInvalid', field: 'from' }] },
        }),
    ),
  );
  if (parts.factory.name !== name)
    return yield* Effect.fail(
      new Invalid({
        message: `the parts handed are the factory ${parts.factory.name}'s, not ${name}'s; ${handOn}.`,
        details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueInvalid', field: 'factory.name' }] },
      }),
    );
  return parts satisfies FactoryParts;
});

/**
 * The agents and skills an export of the repository `from` may name, read through the Agent and Skill doors over the roots it looks in
 * (`lookupsOf`): each folder of agents' names, each read or the refusal of it (a name the door refuses among them), and the skills found.
 */
const exportFound = Effect.fnUntraced(function* (from: string) {
  const home = yield* StoreRoot;
  const { workflowDir, places, agentDirs } = lookupsOf(home, from);
  const { agents } = yield* AgentDoor;
  const found: Array<ExportFound['agents'][number]> = [];
  for (const dir of agentDirs) {
    const held = new Map<string, Agent | Error>();
    for (const name of yield* agents.list(dir)) {
      const read = yield* Effect.result(agents.read(name as AgentName, { dir }));
      held.set(name, Result.isSuccess(read) ? read.success : read.failure);
    }
    found.push({ dir, found: held });
  }
  const skills = yield* (yield* SkillDoor).skills.found({ dir: workflowDir, places });
  return { agents: found, skills: skills.at } satisfies ExportFound;
});

/** The template `nemia template export` asks for, made and checked (`exportTree`), then written through the Template door. */
export const exportedTemplate = Effect.fn('templateExport')(function* (dir: string, from: string, parts: FactoryParts | undefined) {
  const found = yield* exportFound(from);
  const tree = yield* tried(() => exportTree({ dir, from, factory: parts }, packageSkillNames(), found));
  yield* (yield* TemplateDoor).templates.create(TemplateSource.read(tree.dir), tree);
  return { dir: tree.dir, from: tree.from };
});

/** The folder `dir` read, checked and packed through the Template door at `out` (`packOut`): the archive and its digest. */
export const packedTemplate = Effect.fn('templatePack')(function* (dir: string, out: string | undefined, cwd: string) {
  const door = yield* TemplateDoor;
  const source = yield* tried(() => folderAsked(dir));
  const read = yield* door.templates.read(TemplateSource.read(source));
  const starting = [...(yield* startingProblems(read)), ...(yield* upgradeProblems(read))];
  if (starting.length)
    return yield* Effect.fail(
      new Invalid({
        message: `${dir} does not pass, with ${starting.length} problem${starting.length === 1 ? '' : 's'}:\n${starting.join('\n')}\nNothing was written.`,
        details: { kind: 'Template', name: read.name, causes: starting.map(saidCause) },
      }),
    );
  const at = yield* tried(() => packOut({ dir, out, cwd }, checkedTree(read, packageSkillNames())));
  const written = yield* door.templates.pack(TemplateSource.read(at), read);
  return { out: written.source, digest: written.digest };
});

/** The archive `archive` read through the Template door and written as a folder at `<dir>/<name>`, checked by nothing but its name. */
export const unpackedTemplate = Effect.fn('templateUnpack')(function* (archive: string, dir: string) {
  const door = yield* TemplateDoor;
  const read = yield* door.templates.read(TemplateSource.read(yield* tried(() => archiveAsked(archive))));
  const at = yield* door.templates.create(TemplateSource.read(path.join(path.resolve(dir), read.name)), read);
  return { dir: at, digest: read.digest };
});

/** `nemia template export`: a draft written, each part and where it came from. */
const TEMPLATE_EXPORT: Command<Exported> = {
  name: 'template export',
  usage: '<folder> --from <repo> [--factory <name>]',
  help: ['write a template from a repository and a factory, and say where each', 'part came from'],
  spec: EXPORT_SPEC,
  check: (args) =>
    leftOut(EXPORT_SPEC, args) ??
    (textOf(args, 'from') === undefined ? 'nemia template export takes the repository to read: --from <repo>.' : null) ??
    ((textOf(args, 'factory') === undefined) !== (textOf(args, 'factoryParts') === undefined)
      ? "nemia template export reads a factory's parts handed with it: type `nemia template export <folder> --from <repo> --factory <name>`, which reads them through the api."
      : null),
  writes: true,
  class: 'ask',
  only: HERE,
  port: READS_DISK,
  manual: TEMPLATE_HELP,
  handler: (args) =>
    Effect.gen(function* () {
      const factory = textOf(args, 'factory');
      const handed = textOf(args, 'factoryParts');
      const parts = factory === undefined || handed === undefined ? undefined : yield* partsGiven(factory, handed);
      return yield* exportedTemplate(textOf(args, 'folder') ?? '', textOf(args, 'from') ?? '', parts);
    }),
  print: ({ dir, from }) => [
    ...from.map(({ part, from: at }) => `${part}  ${at}`),
    `written: ${dir}`,
    `lint it: nemia template lint ${dir}`,
  ],
};

/** `--out <file>`: the archive pack writes. */
const OUT: Flag = { flag: '--out', kind: 'text', key: 'out', takes: 'nemia template pack --out takes the archive to write: --out <file>' };

/** `nemia template pack`'s spec: the folder, and `--out`. */
const PACK_SPEC: Spec = {
  positionals: [{ key: 'folder', takes: 'required', kind: 'text' }],
  flags: [OUT],
  unknown: (arg) =>
    arg.startsWith('-')
      ? `nemia template pack does not take ${arg}: nemia template pack <folder> [--out <file>].`
      : `nemia template pack packs one folder, and ${arg} is a second: nemia template pack <folder> [--out <file>].`,
  missing: "nemia template pack takes a template's folder: nemia template pack <folder> [--out <file>].",
};

/** `nemia template pack`: the archive written, and the digest of its content. */
const TEMPLATE_PACK: Command<{ out: string; digest: string }> = {
  name: 'template pack',
  usage: '<folder> [--out <file>]',
  help: ["pack a template's folder that passes its check into one archive, and print", 'the digest of its content'],
  spec: PACK_SPEC,
  check: (args) => leftOut(PACK_SPEC, args),
  writes: true,
  class: 'ask',
  only: HERE,
  port: READS_DISK,
  manual: TEMPLATE_HELP,
  handler: (args) => packedTemplate(textOf(args, 'folder') ?? '', textOf(args, 'out'), process.cwd()),
  print: ({ out, digest }) => [`written: ${out}`, digestLine(digest)],
};

/** `nemia template unpack`'s spec: the archive, and the folder to write its template in. */
const UNPACK_SPEC: Spec = {
  positionals: [
    { key: 'archive', takes: 'required', kind: 'text' },
    { key: 'dir', takes: 'required', kind: 'text' },
  ],
  flags: [],
  unknown: (arg) => `nemia template unpack takes an archive and a folder, and does not take ${arg}: nemia template unpack <archive> <dir>.`,
  missing: 'nemia template unpack takes an archive and the folder to write it in: nemia template unpack <archive> <dir>.',
};

/** `nemia template unpack`: the folder written, the digest of its content, and how to check it. */
const TEMPLATE_UNPACK: Command<{ dir: string; digest: string | undefined }> = {
  name: 'template unpack',
  usage: '<archive> <dir>',
  help: ["write the folder a template's archive holds at <dir>/<name>, each file's", 'bytes and mode as packed'],
  spec: UNPACK_SPEC,
  check: (args) => leftOut(UNPACK_SPEC, args),
  writes: true,
  class: 'ask',
  only: HERE,
  port: READS_DISK,
  manual: TEMPLATE_HELP,
  handler: (args) => unpackedTemplate(textOf(args, 'archive') ?? '', textOf(args, 'dir') ?? ''),
  print: ({ dir, digest }) => [`written: ${dir}`, digestLine(digest), `lint it: nemia template lint ${dir}`],
};

/** `nemia template`'s forms. */
export const TEMPLATES: readonly Command[] = [TEMPLATE_CHECK, TEMPLATE_EXPORT, TEMPLATE_PACK, TEMPLATE_UNPACK] as readonly Command[];
