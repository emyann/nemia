/**
 * The Workflow door: the one way a program reads and writes a workflow — its folder of markdown, its steps and its WORKFLOW.md page
 * — an Effect service, `WorkflowDoor`, whose methods take a workflow's folder as `WorkflowDir` and answer an Effect failing with a
 * refusal. Its pattern is the Factory door's (`src/door/door.store.ts`, `src/factory/door/factories.store.ts`).
 *
 * Two layers: the files (`workflowFiles`, over `folder.store.ts`, `version.store.ts` and `write.store.ts` at a store's root, so a folder is
 * the very bytes today's writer writes), and the memory stand-in (`workflowDoorMemory`, `memory.store.ts`), which a test gives its
 * program. Both are built by `workflowDoorOver`, so each write is checked the one way on both, before the layer acts: the folder as
 * `WorkflowDir.OnCreate` checks it, its name as `WorkflowName.OnCreate`, each step's as `StepName.OnCreate`, and the workflow drafted
 * through the model's `Workflow`, whose checks are its invariants — one step at least, no name twice, every `after:` naming a step of it,
 * no steps waiting on each other — or `Invalid` names the check broken and nothing is written; then the write or the removal judged
 * against the version it was read at (`workflowVersionRefusal`), refused with the kind it chooses. A holder `list` reads is a place, not
 * an entity: a plain path, refused `Invalid` where it is not absolute.
 *
 * A workflow's steps are parsed against the agents and skills found through the Agent and Skill doors (`AgentDoor`, `SkillDoor`), never
 * their stores: the door finds them, at the places its layer says (`around`), and hands them to the layer's `read` and `write`. Those of
 * `workflowDoorOver`'s `defs` where given, else those the program is given, yielded at each call; so a program given `agentDoorMemory()`
 * and a store's root reads a workflow on the files whose step names an agent the memory holds.
 *
 * The door's default is rooted (`rootedDoor`): the files at the store's root the program is given (`StoreRoot`), refused where it was
 * given none (`test/root-given.test.ts`).
 */
import { listedModels } from '../harness/models.store.ts';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Context, Effect, Layer, Schema } from 'effect';
import { brokenBy, doorOf, fromThrow, rootedDoor, type DoorOf } from '../door/door.store.ts';
import { Invalid, refusalOf, type Refusal } from '../refusal/refusal.ts';
import { WorkflowError, type FileCause, type StepSpec as Step } from '../step/step.ts';
import { stepField } from '../step/step.ts';
import { cycleRefusal, cycleSteps, waitCauses, type StepDraft } from '../workflow/index.ts';
import type { Places } from '../skills/read.store.ts';
import {
  folderCause,
  isMarkdown,
  textIn,
  twiceRefusal,
  workflowNameReason,
  workflowPageParts,
  workflowPageRefusal,
  workflowPageRefusalMessage,
  workflowVersionRefusal,
  type Fills,
  type Found,
  type WorkflowThere,
} from '../folder/folder.ts';
import { StepName, Workflow, WorkflowDir, WorkflowName } from '../folder/folder.model.ts';
import {
  formerKeyLines,
  loadWorkflowsWith,
  workflowDescription,
  workflowDirAt,
  workflowBody,
  workflowPageRefused,
  workflowsIn,
} from '../folder/folder.store.ts';
import { versionDigest, versionGathered, versionNamed, type VersionGathered } from '../folder/version.store.ts';
import { nemiaWritesAt } from '../audit/ledger.store.ts';
import { knownIn, NO_KNOWN, type Known } from '../folder/known.store.ts';
import { placesAroundAt, removeWorkflowAt, writeWorkflowAt, type WorkflowRemoved, type WorkflowWritten } from '../folder/write.store.ts';
import { isStepText, type StepText } from '../step/step.ts';
import { frontmatterKey } from '../former/former.ts';
import { sentViewRefusal } from '../view/index.ts';
import { AgentDoor, agentDoorOver, agentFiles, type AgentDoorShape } from '../agents/agent-door.store.ts';
import { SkillDoor, skillDoorOver, skillFiles, type SkillDoorShape } from '../skills/skill-door.store.ts';

/**
 * A file a draft folder carries beside its steps and WORKFLOW.md — a script its check runs, a schema an `output:` names — by its
 * name in it.
 */
export type CarriedFile = { readonly path: string; readonly text: string };

/**
 * What a workflow is written from: its steps as the builder sends them, its WORKFLOW.md page where one is given, and the other
 * files its draft folder carries where given (`files`), which the command line reads off `--folder` and a Workflow's `spec.files`
 * gives. Where `whole`, the files are the whole set of the folder's other text files: one it does not carry is removed
 * (`writeWorkflowAt`), as a spec's `files` says; the command line's `--folder` never sets it. A step may be sent as its file's text
 * (`StepText`). Where `dryRun`, every judgement is made and nothing is written.
 */
export type WorkflowDraft = {
  readonly steps: readonly (StepDraft | StepText)[];
  readonly page?: string;
  readonly dryRun?: boolean;
  readonly files?: readonly CarriedFile[];
  readonly whole?: boolean;
};

/** What a write answers: what was written, and the version the folder is at after it, which the door reads once the layer wrote. */
type WorkflowSaved = WorkflowWritten & { readonly version: string };

/**
 * A layer of the Workflow door, as plain synchronous methods: the workflows a holder folder holds, by name; where a write of a folder finds
 * its agents and skills (`around`): `places`, or where the layer says a run of it would look; a workflow's steps, loaded as a start loads
 * them, against the agents and skills the door `found` and its hires `fills`; what is at a folder now and its version (`WorkflowThere`),
 * its version counting what the door `gathered` of the agents and skills its files name (`named`); a workflow written from a draft against
 * those `found` and its hires `fills`; the text of the file `file` directly in a folder (`text`), undefined where there is none; a
 * workflow removed whole (`users` the sentences of what still needs it); and the lines naming each former spelling its files still hold,
 * with the fix (`formerKeyLines`).
 */
export type WorkflowLayer = {
  readonly workflows: {
    readonly list: (holder: string) => readonly string[];
    readonly around: (dir: string, places?: Places) => Places | Effect.Effect<Places, Refusal>;
    readonly read: (dir: string, found: Found, fills?: Fills) => Step[];
    readonly named: (dir: string) => { readonly agents: readonly string[]; readonly added: readonly string[] };
    readonly there: (dir: string, gathered: VersionGathered) => WorkflowThere;
    readonly text: (dir: string, file: string) => string | undefined;
    readonly write: (
      dir: string,
      draft: WorkflowDraft,
      found: Found,
      places?: Places,
      fills?: Fills,
    ) => WorkflowWritten | Effect.Effect<WorkflowWritten, Refusal>;
    readonly remove: (dir: string, users: readonly string[]) => WorkflowRemoved | Effect.Effect<WorkflowRemoved, Refusal>;
    readonly hints: (dir: string) => readonly string[];
  };
};

type Methods = DoorOf<WorkflowLayer, WorkflowDir>['workflows'];

/**
 * The Workflow door's shape: each method of `WorkflowLayer` answering an Effect, a workflow's folder taken as `WorkflowDir`; but `list`,
 * which takes a holder's plain path, a read, whose agents and skills are found in `places`, and a write and a removal, each given the
 * version the folder was read at (none for a new one), a write judged with the hires `fills` of the factory it is written for, as a read
 * is, and `there`, whose version counts the agents and skills found through the doors in `places`. The layer's `around`, `named` and
 * `text` are the door's own to ask.
 */
export type WorkflowDoorShape = {
  readonly workflows: Omit<Methods, 'list' | 'around' | 'named' | 'text' | 'read' | 'there' | 'write' | 'remove'> & {
    readonly list: (holder: string) => Effect.Effect<readonly string[], Refusal>;
    readonly there: (dir: WorkflowDir, places?: Places) => Effect.Effect<WorkflowThere, Refusal>;
    readonly read: (dir: WorkflowDir, places?: Places, fills?: Fills) => Effect.Effect<Step[], Refusal>;
    readonly write: (
      dir: WorkflowDir,
      draft: WorkflowDraft,
      version?: string,
      places?: Places,
      fills?: Fills,
    ) => Effect.Effect<WorkflowSaved, Refusal>;
    readonly remove: (
      dir: WorkflowDir,
      version: string | undefined,
      users: readonly string[],
      places?: Places,
    ) => Effect.Effect<WorkflowRemoved, Refusal>;
  };
};

/**
 * `value` as given, or `Invalid` — the writer's `WorkflowError` — in the words of the check of `schema` it breaks, as they are: each is
 * the writer's own sentence (`stepNameRefusal`, `afterRefusal`, …), which names the step it is about, and the api answers a
 * `WorkflowError` naming the steps of its words.
 */
const inWritersWords =
  <S extends Schema.Top>(schema: S, causeOf: (value: S['Type'], message: string) => FileCause) =>
  <A>(value: A) => {
    const broken = brokenBy(schema, value);
    if (broken === null) return Effect.succeed(value);
    return Effect.fail(new WorkflowError([causeOf(value, broken)]));
  };

/** A folder a method is given, as `WorkflowDir.OnCreate` checks it. */
const dirChecked = inWritersWords(WorkflowDir.OnCreate, (dir, message) => folderCause(String(dir), message));

/** A workflow's name, its folder's, as `WorkflowName.OnCreate` checks it. */
const nameChecked = inWritersWords(WorkflowName.OnCreate, (name, message) => ({
  reason: workflowNameReason(String(name)),
  field: 'name',
  message,
}));

/** A step's name, as `StepName.OnCreate` checks it. */
const stepChecked = inWritersWords(StepName.OnCreate, (name, message) => ({
  reason: 'FieldValueInvalid',
  field: stepField(String(name), undefined),
  message,
}));

/**
 * Why a draft may not carry the file named `name`, or undefined where it may: a name in the folder, never a path, and no markdown, which
 * the folder reads as a step or its page, WORKFLOW.md. Pure, and asked by the door before either layer, so both refuse the same names.
 * @param name The name of the file the draft carries.
 */
function carriedNameRefusal(name: string) {
  if (name === '' || name === '.' || name === '..' || name.includes('/') || name.includes('\\'))
    return `${JSON.stringify(name)} is not a file's name in the workflow's folder: a draft carries the files directly in it. Move the file up into the draft folder, or leave it out.`;
  if (name.toLowerCase().endsWith('.md'))
    return `${name} is markdown, which a workflow's folder reads as a step or its page: write a step as a step of the draft, the page as the page, and carry no other .md.`;
  return undefined;
}

/** A draft's carried files, each name as `carriedNameRefusal` judges it, refused `Invalid` in its words; no name twice. */
const carriedChecked = (files: readonly CarriedFile[] = []) => {
  for (const [i, file] of files.entries()) {
    const why =
      carriedNameRefusal(file.path) ??
      (files.findIndex((other) => other.path === file.path) !== i
        ? `${file.path} is carried twice: give the draft one file of that name.`
        : undefined);
    if (why)
      return Effect.fail(
        new Invalid({ message: why, details: { causes: [{ reason: 'FieldValueInvalid', field: `files[${file.path}]` }] } }),
      );
  }
  return Effect.void;
};

/** Each view a step of `draft` names that the draft carries, once, with the first step and key that name it. */
const viewsCarried = (draft: WorkflowDraft) => {
  const files = new Map((draft.files ?? []).map((file) => [file.path, file] as const));
  const named = draft.steps.flatMap((step) =>
    (['view', 'gateView'] as const).flatMap((key) => {
      const line = isStepText(step) ? frontmatterKey(step.text, key) : step[key];
      const file = line == null ? undefined : files.get(path.normalize(line));
      return file === undefined ? [] : [{ step: step.name, key, file }];
    }),
  );
  const first = new Map<CarriedFile, (typeof named)[number]>();
  for (const one of named) if (!first.has(one.file)) first.set(one.file, one);
  return [...first.values()];
};

/** `draft`, refused where a view it carries is past the size a save takes (`sentViewRefusal`) and is not the one `held` at its name. */
const viewsSized = Effect.fnUntraced(function* (draft: WorkflowDraft, held: (file: string) => Effect.Effect<string | undefined, Refusal>) {
  const causes: FileCause[] = [];
  for (const { step, key, file } of viewsCarried(draft)) {
    if (sentViewRefusal(file.text, undefined) === undefined) continue;
    const why = sentViewRefusal(file.text, yield* held(file.path));
    if (why !== undefined)
      causes.push({ reason: 'FieldValueInvalid', field: stepField(step, key), message: `${step}: \`${key}: ${file.path}\` ${why}` });
  }
  const [first, ...rest] = causes;
  if (first !== undefined) return yield* Effect.fail(new WorkflowError([first, ...rest]));
});

/**
 * The page a draft writes, refused `Invalid` where it says no one-line description (`workflowPageRefusal`), in words that name the fix; a
 * draft with no page leaves the folder's own, which each layer judges (`leftPageChecked`).
 */
const pageChecked = (dir: string, page: string | undefined) => {
  if (page === undefined) return Effect.void;
  const refused = workflowPageRefusal({ found: true, description: workflowPageParts(page).description });
  return refused === undefined
    ? Effect.void
    : Effect.fail(
        new Invalid({
          message: workflowPageRefusalMessage(dir, refused.reason),
          details: { kind: 'Workflow', name: path.basename(dir), causes: [{ reason: 'FieldValueInvalid', field: 'page' }] },
        }),
      );
};

/**
 * The page a draft of steps alone leaves, the folder's own on disk, refused `Invalid` where the folder has none or its description
 * says no one line (`workflowPageRefused`): a write leaves no folder that cannot start.
 * @param dir The workflow's folder.
 */
const leftPageChecked = (dir: string) => {
  const unwritten = workflowPageRefused(dir);
  return unwritten === undefined
    ? Effect.void
    : Effect.fail(
        new Invalid({
          message: unwritten,
          details: { kind: 'Workflow', name: path.basename(dir), causes: [{ reason: 'FieldValueInvalid', field: 'page' }] },
        }),
      );
};

/** The model's `Workflow`, refused `Invalid` in the words of the invariant it breaks. */
const workflowChecked = <A extends { readonly steps: readonly { readonly name: string; readonly after: readonly string[] }[] }>(
  workflow: A,
) => {
  const twice = workflow.steps.find((step, i) => workflow.steps.findIndex((other) => other.name === step.name) !== i);
  const waits = waitCauses(workflow.steps);
  const looped = waits.length ? [] : cycleSteps(workflow.steps);
  const [first, ...rest] = [
    ...(twice === undefined
      ? []
      : [{ reason: 'FieldValueDuplicate' as const, field: stepField(twice.name, 'name'), message: twiceRefusal(twice.name) }]),
    ...waits,
    ...looped.map((name) => ({
      reason: 'FieldValueInvalid' as const,
      field: stepField(name, 'after'),
      message: cycleRefusal(workflow.steps) ?? '',
    })),
  ];
  return first === undefined
    ? inWritersWords(Workflow, (_, message) => ({ reason: 'FieldValueInvalid', message }))(workflow)
    : Effect.fail(new WorkflowError([first, ...rest]));
};

/**
 * The workflow at `dir` as the model holds it, from a draft: its name, its folder's, and each step's name and the keys that shape its
 * graph. Pure, and the one way both layers see a draft, so a draft one refuses the other refuses.
 * @param dir The workflow's folder.
 * @param draft The draft: its steps and the files it carries.
 */
const draftedWorkflow = (dir: string, draft: WorkflowDraft) => ({
  dir,
  name: path.basename(dir),
  steps: draft.steps.map((sent) => {
    const step = isStepText(sent) ? undefined : sent;
    return {
      name: sent?.name,
      after: step?.after ?? [],
      ...(step?.loop != null && { loop: step.loop }),
      ...(step?.gate != null && { gate: step.gate }),
      ...(step?.check != null && { check: step.check }),
    };
  }),
});

/** The Agent and Skill doors a Workflow door finds a workflow's agents and skills through. */
export type WorkflowDefs = { readonly agents: AgentDoorShape; readonly skills: SkillDoorShape };

/**
 * The door over `layer`: each method as `doorOf` makes it, each folder and each write checked before the layer acts, and a read and a
 * write given the agents and skills found through `defs`, or, given none, through the `AgentDoor` and `SkillDoor` the program is given,
 * yielded at the call.
 * @param layer The layer the door acts through.
 * @param defs The Agent and Skill doors to find agents and skills through; left out, those the program is given.
 */
export function workflowDoorOver(layer: WorkflowLayer, defs?: WorkflowDefs) {
  const door = doorOf<WorkflowLayer, WorkflowDir>(layer).workflows;
  const foundIn = (dir: WorkflowDir, places: Places) =>
    Effect.gen(function* () {
      const agents = defs?.agents ?? (yield* AgentDoor);
      const skills = defs?.skills ?? (yield* SkillDoor);
      return { agents: yield* agents.agents.found({ dir, places }), skills: yield* skills.skills.found({ dir, places }) };
    });
  const thereOf = (dir: WorkflowDir, places?: Places) =>
    Effect.gen(function* () {
      const named = yield* door.named(dir);
      const gathered = yield* versionGathered(dir, yield* door.around(dir, places), named, defs);
      return yield* door.there(dir, gathered);
    });
  const judged = (dir: WorkflowDir, does: 'write' | 'remove', version: string | undefined, places?: Places) =>
    Effect.flatMap(thereOf(dir, places), (there) => {
      const refused = workflowVersionRefusal(dir, does, there, version);
      return refused === null
        ? Effect.void
        : Effect.fail(refusalOf(refused.kind, { message: refused.message, details: { kind: 'Workflow', name: path.basename(dir) } }));
    });
  return {
    workflows: {
      list: (holder) =>
        path.isAbsolute(holder)
          ? door.list(holder as WorkflowDir)
          : Effect.fail(
              new Invalid({
                message: `${holder} is not absolute: name the folder that holds the workflows by its whole path.`,
                details: { causes: [{ reason: 'FieldValueInvalid', field: 'dir' }] },
              }),
            ),
      read: (dir, places, fills) =>
        Effect.gen(function* () {
          yield* dirChecked(dir);
          return yield* door.read(dir, yield* foundIn(dir, places ?? {}), fills);
        }),
      there: (dir, places) => Effect.andThen(dirChecked(dir), thereOf(dir, places)),
      hints: (dir) => Effect.andThen(dirChecked(dir), door.hints(dir)),
      write: (dir, draft, version, places, fills) =>
        Effect.gen(function* () {
          yield* dirChecked(dir);
          yield* nameChecked(path.basename(dir));
          for (const step of draft.steps) yield* stepChecked(step?.name);
          yield* workflowChecked(draftedWorkflow(dir, draft));
          yield* pageChecked(dir, draft.page);
          yield* carriedChecked(draft.files);
          yield* judged(dir, 'write', version, places);
          yield* viewsSized(draft, (file) => door.text(dir, file));
          const found = yield* foundIn(dir, yield* door.around(dir, places));
          const written = yield* door.write(dir, draft, found, places, fills);
          if (draft.dryRun === true) return { ...written, version: version ?? '' };
          const after = yield* thereOf(WorkflowDir.read(written.dir), places);
          if (after.kind !== 'folder')
            return yield* Effect.fail(
              new Invalid({
                message: `${written.dir} is not a folder after it was written: look at what is there, and write it again.`,
                details: { kind: 'Workflow', name: path.basename(written.dir) },
              }),
            );
          return { ...written, version: after.version };
        }),
      remove: (dir, version, users, places) =>
        Effect.gen(function* () {
          yield* dirChecked(dir);
          yield* judged(dir, 'remove', version, places);
          return yield* door.remove(dir, users);
        }),
    },
  } satisfies WorkflowDoorShape;
}

/**
 * The files of the store `home`, as a layer of the door: today's folders, read and written by the folder's own functions. A folder's
 * agents and skills are read in the places given, else, for a write and a version, where a run of it would look (`placesAroundAt`); a
 * read given none looks beside the folder alone.
 * @param home The store's root folder.
 */
function workflowFiles(home: string) {
  const around = (dir: string, places?: Places) =>
    places === undefined ? Effect.map(knownIn(home), (known) => placesAroundAt(home, dir, known)) : places;
  return {
    workflows: {
      list: (holder) => workflowsIn(holder),
      around,
      read: (dir, found, fills) => loadWorkflowsWith(dir, found, fills, listedModels(home)),
      named: (dir) => versionNamed(dir),
      text: (dir, file) => {
        const at = path.join(dir, file);
        return fs.statSync(at, { throwIfNoEntry: false })?.isFile() === true ? fs.readFileSync(at, 'utf8') : undefined;
      },
      there: (dir, gathered) => {
        const stat = fs.lstatSync(dir, { throwIfNoEntry: false });
        if (stat === undefined) return { kind: 'none' };
        return stat.isDirectory() ? { kind: 'folder', version: versionDigest(versionNamed(dir).files, gathered) } : { kind: 'file' };
      },
      write: (dir, draft, found, places, fills) => {
        const written = Effect.flatMap(draft.page === undefined ? leftPageChecked(dir) : Effect.void, () =>
          Effect.flatMap(knownIn(home), (known) =>
            fromThrow(() =>
              writeWorkflowAt(home, dir, draft.steps, draft.page, {
                found,
                known,
                ...(fills !== undefined && { fills }),
                ...(places !== undefined && { places }),
                ...(draft.files !== undefined && { files: draft.files }),
                ...(draft.whole !== undefined && { whole: draft.whole }),
                ...(draft.dryRun !== undefined && { dryRun: draft.dryRun }),
              }),
            ),
          ),
        );
        return draft.dryRun === true ? written : nemiaWritesAt(home, dir, written);
      },
      remove: (dir, users) =>
        nemiaWritesAt(
          home,
          dir,
          Effect.flatMap(knownIn(home), (known) => fromThrow(() => removeWorkflowAt(home, dir, users, known))),
        ),
      hints: (dir) => formerKeyLines(dir),
    },
  } satisfies WorkflowLayer;
}

/**
 * The Workflow door, as the service a program yields: a reference whose default is rooted (`rootedDoor`) — the door over the files at the
 * store's root the program is given, refused `Invalid` where it was given none — so a handler that yields it is run where its program is
 * composed with `StoreRoot` (`storeConfigLayer`, `src/config/root.store.ts`), and a test gives `workflowDoorMemory()` with no root at
 * all.
 */
export const WorkflowDoor = Context.Reference<WorkflowDoorShape>('agent-orchestrator/WorkflowDoor', {
  defaultValue: () => rootedDoor((root) => workflowDoorOver(workflowFiles(root)), 'Workflow door'),
});

/**
 * The Workflow door over the files of the store `root`, as a layer: for a program that names its root by the door, which finds a
 * workflow's agents and skills through the Agent and Skill doors over the same files.
 * @param root The store's root folder.
 */
export const workflowDoorFiles = (root: string) =>
  Layer.succeed(WorkflowDoor)(
    workflowDoorOver(workflowFiles(root), { agents: agentDoorOver(agentFiles(root)), skills: skillDoorOver(skillFiles(root)) }),
  );

/**
 * The agents and skills a workflow at `dir` finds beside it or in `places`, read off the files of the Agent and Skill doors (`agentFiles`,
 * `skillFiles`): what a synchronous reader parses a folder against. Their `found` reads `places`, never the root the layer is given.
 */
const foundOnDisk = (home: string, dir: string, places: Places) => {
  const where = { dir, places };
  return { agents: agentFiles(home).agents.found(where), skills: skillFiles(home).skills.found(where) };
};

/**
 * Read a folder of steps as a start reads one, synchronously: the door's files layer (`workflowFiles`) over the store `places.home`,
 * against the agents and skills the Agent and Skill doors' files find beside the folder or in `places`, and its hires `fills`. Refused
 * as the folder's own read refuses it, a `WorkflowError` naming what to write, with no check of the folder as the door's id before it: a
 * plain path is read as it is. No file of `src` calls it but this one; the root exports it, and the tests read a folder by it.
 * @param dir The folder of steps.
 * @param places The places its agents and skills are looked for in, and the store as `places.home`; none given, beside the folder alone.
 * @param fills The hires each step is filled with; undefined for none.
 */
export function loadWorkflows(dir: string, places: Places = {}, fills?: Fills) {
  const home = places.home ?? '';
  return workflowFiles(home).workflows.read(dir, foundOnDisk(home, dir, places), fills) satisfies Step[];
}

/**
 * `writeWorkflowAt` with the agents and skills the doors' files find where a run of the folder would look (`placesAroundAt`), or in
 * `places`: what a caller with no Agent and Skill doors writes with, which no file of `src` is.
 */
const writeWorkflowOnDisk = (
  home: string,
  dir: string,
  steps: readonly StepDraft[],
  page?: string,
  { anywhere, places, known = NO_KNOWN }: { anywhere?: boolean; places?: Places; known?: Known } = {},
) =>
  writeWorkflowAt(home, dir, steps, page, {
    ...(anywhere !== undefined && { anywhere }),
    ...(places !== undefined && { places }),
    known,
    found: foundOnDisk(home, path.resolve(dir), places ?? placesAroundAt(home, dir, known)),
  }) satisfies WorkflowWritten;

/** `writeWorkflowOnDisk`, under the name the package exports: the store's root first. */
export const writeWorkflow = writeWorkflowOnDisk;

/**
 * The steps of the draft folder `folder`, a plain path, read through the Workflow door the program is given with its agents and skills
 * found in `places`, filled with the hires `fills` where it is written for a factory: what `nemia apply -f workflow.yaml`
 * sends the builder. Refused where the folder is no workflow's (`workflowDirAt`) or does not load; anything else dies.
 */
export const draftSteps = Effect.fn('draftSteps')(function* (folder: string, places: Places, fills?: Fills) {
  const dir = yield* fromThrow(() => workflowDirAt(path.resolve(folder)));
  return yield* (yield* WorkflowDoor).workflows.read(dir, places, fills);
});

/**
 * What a workflow's folder, given as its files, says: its steps loaded as a start loads them, its description and its body, and
 * its other text files (`files`, no markdown, sorted by name), each null or none where the folder has none. What the api answers a read of
 * the files a person keeps (`POST /api/workflows/read`), so its steps are the loader's and never another reader's.
 */
export type WorkflowFilesRead = {
  readonly steps: Step[];
  readonly description: string | null;
  readonly body: string | null;
  readonly files: readonly CarriedFile[];
};

/**
 * Why a folder given as files may not hold the file named `name`, or undefined where it may: a name directly in the folder, never a path
 * nor one climbing out of it, and given once (`seen`, the names before it). Pure.
 */
const givenNameRefusal = (name: string, seen: readonly string[]) => {
  if (name === '' || name === '.' || name === '..' || name.includes('/') || name.includes('\\') || name.includes('\0'))
    return `${JSON.stringify(name)} is not a file's name in the workflow's folder: send the files directly in it, each by its name.`;
  if (seen.includes(name)) return `${name} is sent twice: send each file of the folder once.`;
  return undefined;
};

/**
 * The workflow `name` as its folder, given as its files (`files`, each a file directly in it by its name and its text), says it
 * (`WorkflowFilesRead`): read exactly as the Workflow door the program is given reads a folder on disk, its agents and skills found in
 * `places` and its steps filled with the hires `fills` where it is read for a factory, by writing the files into a scratch folder of
 * the machine's temporary folder, named `name`, which is removed whatever the read answers. The memory door holds a draft's steps
 * rendered, never the files a person wrote, so it cannot read them as the disk does.
 * Refused `Invalid` for a name that is not a workflow's, a file's name that is not one directly in the folder, and a folder that does not
 * load, in the loader's words, which name the step.
 */
export const workflowDraftOfFiles = Effect.fn('workflowDraftOfFiles')(function* (
  name: string,
  files: readonly CarriedFile[],
  places: Places = {},
  fills?: Fills,
) {
  yield* nameChecked(name);
  for (const [i, file] of files.entries()) {
    const why = givenNameRefusal(
      file.path,
      files.slice(0, i).map((f) => f.path),
    );
    if (why !== undefined)
      return yield* Effect.fail(
        new Invalid({
          message: why,
          details: { kind: 'Workflow', name, causes: [{ reason: 'FieldValueInvalid', field: `files[${file.path}]` }] },
        }),
      );
  }
  const door = yield* WorkflowDoor;
  return yield* Effect.acquireUseRelease(
    Effect.sync(() => fs.mkdtempSync(path.join(os.tmpdir(), 'nemia-workflow-read-'))),
    (scratch) =>
      Effect.gen(function* () {
        const folder = path.join(scratch, name);
        yield* Effect.sync(() => {
          fs.mkdirSync(folder);
          for (const file of files) fs.writeFileSync(path.join(folder, file.path), file.text);
        });
        const dir = yield* fromThrow(() => workflowDirAt(folder));
        const steps = yield* door.workflows.read(dir, places, fills);
        const carried = files
          .filter((f) => !isMarkdown(f.path) && textIn(new TextEncoder().encode(f.text)) !== null)
          .map((f) => ({ path: f.path, text: f.text }))
          .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
        return {
          steps,
          description: workflowDescription(folder),
          body: workflowBody(folder),
          files: carried,
        } satisfies WorkflowFilesRead;
      }),
    (scratch) => Effect.sync(() => fs.rmSync(scratch, { recursive: true, force: true })),
  );
});
