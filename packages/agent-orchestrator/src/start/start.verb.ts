/**
 * Starting a workflow folder's run: the program `startRun`. It refuses what it can before anything is written, and writes the run's record;
 * nothing is filed here — the tick files a run's first steps on its next pass. `nemia start <folder>` and the inbox start their runs
 * through it. A verb whose program requires nothing: the runtime it reads, through the client (`runtime-client.ts`), is its
 * harnesses, which say which steps a session can be bridged for, and never the engine.
 */
import type { Refusal } from '../refusal/refusal.ts';
import fs from 'node:fs';
import path from 'node:path';
import { frozenDuties } from '../duty/index.ts';
import { configRefusal, readRemote, tried } from '../runtime-client.ts';
import { remoteAgentsFile } from '../harness/a2a.store.ts';
import { type StepSpec } from '../step/step.ts';
import { DEFAULT_HARNESS, isRemoteHarness, remoteNameOf } from '../harness/harness.ts';
import { filedRefusal, lineOf } from '../keys/index.ts';
import { filedConfig } from '../filed/filed.ts';
import { budgetUsdFor } from '../status/status.ts';
import { renderedFlags } from '../agents/agents.ts';
import { ownOf } from '../tick/told.verb.ts';
import { isFolderTeam, stepSetRefusal, unallowedRefusal } from '../workflow/index.ts';
import { pageHanding } from '../folder/folder.ts';
import { formerModesWritten, workflowDirAt, workflowPageRefused } from '../folder/folder.store.ts';
import { type Places } from '../skills/read.store.ts';
import { SkillDoor } from '../skills/skill-door.store.ts';
import { WorkflowDoor } from '../workflows/workflows.store.ts';
import type { SkillsFound } from '../agents/agents.ts';
import { placesOf } from '../folder/lookup.store.ts';
import { addedOf } from '../library/library.store.ts';
import { pinsOf } from '../revisions/pin.verb.ts';
import { workRoot } from '../record/places.store.ts';
import { gateRefusal } from '../ending/ending.ts';
import { modelsRefusal, withModels, type RunModels } from './models.ts';
import { isRepositoryRun, type Mount, type Run } from '../record/record.ts';
import { harnessSettingsRefusal, isHarnessSettings, type HarnessSettings } from '../harness-settings/harness-settings.ts';
import { afterRefusal } from '../wait/wait.ts';
import { contextRefusal } from './context.ts';
import { handedChain } from './handed-chain.ts';
import { cardsRefusal, inputName, inputRefusal, type InputFile } from './inputs.ts';
import { CardDoor } from '../cards/cards.store.ts';
import { CardName } from '../inbox/inbox.model.ts';
import { cardNodeRefusal, inboxNameRefusal } from '../inbox/index.ts';
import { inboxDir } from '../record/files.store.ts';
import { trustRunHome } from '../trust/home.verb.ts';
import { storeRootRefusal } from './store-root.ts';
import { artifactsDir, cardsDir, inputsDir, runId, runsDir } from '../record/record.store.ts';
import { agentFilesOf, dependencyFilesOf } from '../agents/agents.store.ts';
import { skillsOfRun } from '../skills/given.store.ts';
import { carriedFilesOf, FrozenDoor, homeFilesOf } from '../frozen/frozen.store.ts';
import { stepsFilesOf } from '../frozen/steps.store.ts';
import { workflowFilesOf } from '../frozen/files.store.ts';
import { PlaceService, openPlace } from '../place/place.store.ts';
import { parentRecord } from '../steps/steps.verb.ts';
import { Invalid, NotFound } from '../refusal/refusal.ts';
import { NO_ALLOWS, repoAllows, type Allows } from '../trust/allows.verb.ts';
import {
  factoryMountRefusal,
  factoryMounts,
  factoryVolumes,
  switchesOf,
  readOnlyVolumes,
  volumeMountRefusal,
  writableMountRefusal,
  writableRefusal,
  factoryRepo,
  wiredRepo,
  outsideRefusal,
  unattachedRefusal,
  unfilledRefusal,
  type Factory,
  DEFAULT_NAMESPACE,
} from '../factory/factory.ts';
import { factoryOrNone, labelValuesJudged } from '../factory/door/factories.store.ts';
import { factoryVolumesNamed, placedVolumes } from '../factory/volume/index.ts';
import { dependencySkillsOf } from '../skills/read.store.ts';
import { factoryFills } from '../factory/rules/rules.store.ts';
import { Context, Effect } from 'effect';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { inheritedLabels, parseLabelEdits, type Inherited, type LabelChange, type Labels, type LeftOut } from '../labels/labels.ts';
import { StoreRoot } from '../config/root.store.ts';
import { listedModels } from '../harness/models.store.ts';

/**
 * The harness settings of `factory` a run in it freezes, or why it cannot start (`harnessSettingsRefusal`, a key a person wrote by hand
 * that a factory may not set); none in the default factory, and for a factory that names none.
 * @param factory The factory the run starts in, or undefined for the default factory.
 */
const settingsAt = (factory: Factory | undefined) => {
  const settings = factory?.harnessSettings;
  if (factory === undefined || settings === undefined) return Effect.succeed(undefined);
  if (isHarnessSettings(settings)) return Effect.succeed(settings);
  return Effect.fail(
    new Invalid({
      message: harnessSettingsRefusal(settings, factory.name) ?? 'its harness settings do not read',
      details: { kind: 'Factory', name: factory.name, causes: [{ reason: 'FieldValueInvalid', field: 'harnessSettings' }] },
    }),
  );
};

/**
 * A workflow folder's steps, as a run in `factory` runs them: each step its hires fill (`factoryFills`, by the folder's name) resolved
 * against the agent hired, as if its file named it. Refused: first, a workflow the factory has not attached (`unattachedRefusal`), before
 * its folder is read, since a factory offers only its workflows; then every workflow node whose workflow the factory does not offer; then
 * every step left with no agent (`unfilledRefusal`), since a factory's steps are filled by its hires; and a hire into a step whose file
 * names its own agent (`parseWorkflow`). With no factory — the default — every workflow is offered, and a step that names no agent is a
 * plain session, as it always was.
 *
 * The factory's rules are read here, once, with its hires (`factoryFills`), and handed to every step: the run freezes them with its
 * steps. Refused (`Invalid`), naming the file, before a run is written: a rules file that cannot be told — a link, anything that is no
 * file, one that does not read, and a frontmatter block, since rules only add words.
 */
const stepsIn = Effect.fnUntraced(function* (workflowDir: string, places: Places, factory: Factory | undefined) {
  const home = yield* StoreRoot;
  const workflows = (yield* WorkflowDoor).workflows;
  const dir = yield* tried(() => workflowDirAt(workflowDir));
  const workflowName = path.basename(path.resolve(workflowDir));
  const unwritten = workflowPageRefused(dir);
  if (unwritten !== undefined)
    return yield* Effect.fail(
      new Invalid({
        message: `${unwritten} Nothing was started.`,
        details: { kind: 'Workflow', name: workflowName, causes: [{ reason: 'FieldValueInvalid' }] },
      }),
    );
  if (!factory) return yield* workflows.read(dir, places);
  const workflow = workflowName;
  const unattached = unattachedRefusal(factory, workflow);
  if (unattached)
    return yield* Effect.fail(
      new Invalid({
        message: unattached,
        details: { kind: 'Factory', name: factory.name, causes: [{ reason: 'Unoffered', field: 'payload.workflow' }] },
      }),
    );
  const { fills, error } = factoryFills(home, factory, workflow);
  if (error !== null)
    return yield* Effect.fail(
      new Invalid({
        details: { kind: 'Factory', name: factory.name, causes: [{ reason: 'FieldValueInvalid', field: 'rules' }] },
        message: `${error} Or remove the rules: nemia factory words ${factory.name} --clear-rules. Nothing was started.`,
      }),
    );
  const steps = yield* workflows.read(dir, places, fills);
  for (const node of steps) {
    const unoffered = node.workflow === undefined ? undefined : unattachedRefusal(factory, node.workflow);
    if (unoffered)
      return yield* Effect.fail(
        new Invalid({
          message: `The node ${node.name} starts a run of another workflow. ${unoffered}`,
          details: { kind: 'Workflow', name: workflowName, causes: [{ reason: 'Unoffered', field: `steps[${node.name}]` }] },
        }),
      );
  }
  const unfilled = unfilledRefusal(steps, factory.name, workflow);
  if (unfilled)
    return yield* Effect.fail(
      new Invalid({ message: unfilled, details: { kind: 'Factory', name: factory.name, causes: [{ reason: 'Unfilled' }] } }),
    );
  return steps;
});

/**
 * A workflow folder's steps as a start in `factory` on `repo` reads them (`stepsIn`), its agents and skills looked up where the start
 * looks (`startPlaces`): what a card's own `gate:` is judged against, so a card's gate and `--gate` read the same workflow.
 * @param workflowDir The workflow's folder.
 * @param repo The repository the run is started on; undefined where the factory works on none.
 * @param factory The factory the run is started in, or undefined for the default.
 */
export const startedSteps = Effect.fn('startedSteps')(function* (
  workflowDir: string,
  repo: string | undefined,
  factory: Factory | undefined,
) {
  const home = yield* StoreRoot;
  return yield* stepsIn(workflowDir, startPlaces(home, { repo, ...(factory ? { factory: factory.name } : {}) }, factory), factory);
});

/**
 * A workflow folder's steps, refused as `start` refuses them before a run is written, with the fix. What `startPlan` asks of every card
 * before the first run is started. Refused:
 * - a folder that is not a workflow (the Workflow door's `read`), and, in a factory, a workflow it has not attached, or a step its hires
 *   leave unfilled or fill twice (`stepsIn`);
 * - a step set no run may take (`stepSetRefusal`, pure, asked of a folder a waiting run takes again too): a step named for another step's
 *   check or try, and, with `isolate: false` (`--no-worktree`), a `place: folder` team and one that fans out;
 * - a remote agent not declared (`undeclaredRefusal`): the engine refuses it only when the step is filed, with the run on the record;
 * - a store (`WF_ROOT`) whose path a permission rule a step would be filed cannot carry (`storeRootRefusal`), in the store's words, asked
 *   before the runtime's, which would speak of a rule or a folder the person never wrote; the run's inputs folder among them when
 *   `given`, for a run `nemia start --input` gives files;
 * - a step whose first filing's config its harness refuses (`refused`, `configRefused` unless a caller gives another), the run started at
 *   `gates` beside the workflow's own and given the factory's judged `harnessSettings`: a word, a window, a cap or a bridge
 *   (`remote: true`) its harness does not take;
 * - a step `models` names that it cannot run on (`modelsRefusal`): one the workflow does not have, one on a remote agent, and one whose
 *   mode the model drops; the steps are then judged with their models set (`withModels`), so what the harness
 *   refuses of a step's config on its model is refused as `refused` refuses it;
 * - a step whose `tools:` names a tool nothing its session would be allowed (`unallowedRefusal`, pure, asked of a folder a waiting run
 *   takes again too), judged against `allows`, the allow rules the run's own repository grants a session started in it (`repoAllows`).
 */
export const stepsToStart = Effect.fn('stepsToStart')(function* (
  workflowDir: string,
  isolate: boolean,
  places: Places,
  factory?: Factory,
  gates: readonly string[] = [],
  refused: ConfigRefused = configRefused,
  given = false,
  allows: Allows = NO_ALLOWS,
  harnessSettings?: HarnessSettings,
  models: RunModels = {},
  modelSaid: (step: string) => string = (step) => `--model ${step}=${models[step] ?? ''}`,
) {
  const home = yield* StoreRoot;
  const read = yield* stepsIn(workflowDir, places, factory);
  const unmodelled = modelsRefusal(read, models, modelSaid, listedModels(home));
  if (unmodelled)
    return yield* Effect.fail(
      new Invalid({ message: unmodelled, details: { causes: [{ reason: 'FieldValueInvalid', field: 'payload.models' }] } }),
    );
  const steps = withModels(read, models);
  const asked = { refused, given, allows, harnessSettings };
  return yield* tried(() => startable(home, steps, workflowDir, isolate, places, gates, asked));
});

/** `stepsToStart`'s judgement of the steps read, past the folder's load: each refusal it names thrown as `Invalid`. */
function startable(
  home: string,
  steps: StepSpec[],
  workflowDir: string,
  isolate: boolean,
  places: Places,
  gates: readonly string[],
  {
    refused,
    given,
    allows,
    harnessSettings,
  }: { refused: ConfigRefused; given: boolean; allows: Allows; harnessSettings?: HarnessSettings },
) {
  const shape = { kind: 'Workflow', name: path.basename(path.resolve(workflowDir)), causes: [{ reason: 'FieldValueInvalid' }] } as const;
  const set = stepSetRefusal(steps, isolate);
  if (set) throw new Invalid({ message: set, details: shape });
  const unallowed = unallowedRefusal(steps, allows.rules, allows.untrusted);
  if (unallowed) throw new Invalid({ message: unallowed, details: shape });
  const undeclared = undeclaredRefusal(steps, home);
  if (undeclared) throw new Invalid({ message: undeclared, details: shape });
  const unruled = storeRootRefusal(home, steps, {
    runArtifacts: startArtifacts(home),
    inbox: inboxDir(home),
    ...(given ? { inputs: inputsDir(home, { id: 'run' }) } : {}),
  });
  if (unruled) throw new Invalid({ message: unruled, details: shape });
  const refusedConfig = refused(home, steps, places, gates, formerModesWritten(workflowDir), harnessSettings);
  if (refusedConfig) throw new Invalid({ message: refusedConfig, details: shape });
  return steps;
}

/**
 * The first step whose config, as its first filing would file it (`filedConfig`) in a run started at `gates`, the runtime refuses on its
 * harness (`configRefusal`), in the runtime's words after the step's line they come from (`filedRefusal`); undefined where every step's
 * is taken. A step on a remote agent is configured by its operator, and asked nothing. Its agent's flags name the folder the run renders
 * it to, not there yet. The runtime judges which flags a step has, and of a path a
 * permission rule names, a mount's or an allow's, whether the rule can carry it, never whether it is there; a store whose own path no
 * rule can carry is refused before it, in the store's words (`storeRootRefusal`). A step whose sandbox its file writes as
 * `permissionMode:` (`written`, by the step's name) is quoted by that line.
 * @param home The store's root.
 * @param steps The workflow's steps.
 * @param places The repository and the store's root the run's agents and skills are found in.
 * @param gates The gates the run is started at, beside the workflow's own.
 * @param written The mode line each step's file writes, by the step's name; none where not given.
 * @param harnessSettings The factory's judged harness settings, or undefined where it sets none.
 */
export const configRefused = (
  home: string,
  steps: readonly StepSpec[],
  places: Places,
  gates: readonly string[],
  written: Readonly<Record<string, string>> = {},
  harnessSettings?: HarnessSettings,
) => refusedStep(home, steps, places, gates, written, [], [], harnessSettings)?.why;

/** A run's artifacts folder as a start asks of its steps' first filing, before the run has an id. */
const startArtifacts = (home: string) => path.dirname(artifactsDir(home, { id: 'run' }, 'step'));

/**
 * `configRefused`'s refusal with the step it refuses, in a run that mounts `mounts` (`factoryMounts`) and the volumes `volumes`
 * (`volumesAt`), given the factory's harness settings `harnessSettings` (`settingsAt`).
 */
function refusedStep(
  home: string,
  steps: readonly StepSpec[],
  places: Places,
  gates: readonly string[],
  written: Readonly<Record<string, string>>,
  mounts: readonly Mount[],
  volumes: readonly Mount[] = [],
  harnessSettings?: HarnessSettings,
) {
  for (const step of steps.filter((s) => !isRemoteHarness(s.harness))) {
    const own = ownOf(step, renderedFlags(step, '.'), () => places.repo);
    const runArtifacts = startArtifacts(home);
    const config = filedConfig(
      step,
      steps,
      {
        gates: [...gates],
        ...(mounts.length ? { mounts: [...mounts] } : {}),
        ...(volumes.length ? { volumes: [...volumes] } : {}),
        ...(harnessSettings ? { harnessSettings } : {}),
      },
      { model: step.model, budgetUsd: budgetUsdFor(step.budget), runArtifacts, inbox: inboxDir(home), own },
    );
    const former = written[step.name];
    const lines = (field: string) =>
      field === 'permissionMode' && former !== undefined ? `permissionMode: ${former}` : lineOf(step)(field);
    const why = filedRefusal((c) => configRefusal(step.harness ?? DEFAULT_HARNESS, c), step.name, config, lines);
    if (why) return { step, why };
  }
  return undefined;
}

/** What `stepsToStart` asks last of a folder's steps: why the runtime refuses one's first filing, or undefined (`configRefused`). */
export type ConfigRefused = (
  home: string,
  steps: readonly StepSpec[],
  places: Places,
  gates: readonly string[],
  written?: Readonly<Record<string, string>>,
  harnessSettings?: HarnessSettings,
) => string | undefined;

/** The refusal `startRun` asks of a folder's steps before a run is written: `configRefused`, unless a layer gives another. */
export const StartRefusal = Context.Reference<ConfigRefused>('orchestrator/StartRefusal', { defaultValue: () => configRefused });

/**
 * The first step whose `harness: a2a:<name>` names an agent the store's `a2a-agents.json` does not give the engine, refused with the fix,
 * or undefined. Read here, before the run is written, since the engine would otherwise refuse the filing on the first pass, with the run on
 * the record. A name the file does not declare is refused with the entry to add; a file refused as it stands, or the entry a step names
 * refused by the runtime, in the file's words (`readRemote`) — and only when a step names a remote agent, and only the entry it names:
 * `engine()` leaves out what is refused, and every other command and run works on.
 */
function undeclaredRefusal(steps: readonly StepSpec[], home: string) {
  const remote = steps
    .map((s) => ({ s, name: remoteNameOf(s.harness) }))
    .filter((r): r is { s: StepSpec; name: string } => r.name !== undefined);
  const [first] = remote;
  if (first === undefined) return undefined;
  const read = readRemote(home);
  if (read.unread)
    return `${first.s.name}: \`harness: ${first.s.harness}\` names a remote A2A agent, and the file that declares them is refused. ${read.unread}`;
  const refused = remote.find(({ name }) => read.refused.has(name));
  if (refused)
    return `${refused.s.name}: \`harness: ${refused.s.harness}\` names a remote A2A agent whose entry is refused. ${read.refused.get(refused.name)}`;
  const missing = remote.find(({ name }) => !read.agents.has(name));
  if (!missing) return undefined;
  const file = remoteAgentsFile(home);
  const has = read.agents.size === 0 ? 'declares none' : `declares ${[...read.agents.keys()].map((n) => `\`${n}\``).join(', ')}`;
  return `${missing.s.name}: \`harness: ${missing.s.harness}\` names a remote A2A agent \`${missing.name}\`, and ${file} ${has}. Add it there — \`{ "${missing.name}": { "url": "https://…" } }\`, the agent's base URL, where its card is served — or name a declared one.`;
}

/** What `nemia start` is told: the brief, the repository and the workflow folder, and what `startRun` says of each of the rest. */
export type StartOptions = {
  brief: string;
  /** The repository the run works on; none where the factory works on none, which only a run of folders is started in. */
  repo?: string | undefined;
  repoNamed?: boolean;
  workflowDir: string;
  isolate?: boolean;
  after?: readonly string[];
  context?: readonly string[];
  inputs?: readonly string[];
  /**
   * The files of the card it is started from (`startFromInbox`), each by the name the card gives it and the path the store keeps it at:
   * copied into its `inputs/` under that name, beside `inputs`, and judged with them (`inputRefusal`).
   */
  cardFiles?: readonly { readonly name: string; readonly path: string }[];
  /** The inbox cards to hand the run (`nemia start --card`), by name: each copied into its `inputs/cards/` (`cardsDir`). */
  cards?: readonly string[];
  from?: { inbox: string };
  /** The run and the workflow node that start this run directly (`sendCards`), frozen on the record as `startedBy`, held once per node. */
  startedBy?: { run: string; node: string; part?: string };
  scheduled?: { factory: string; workflow: string; due: string };
  gates?: readonly string[];
  /**
   * The model each step it names runs on, for this run alone (`nemia start --model <step>=<model>`, a card's `model:`), by the step's
   * name: refused before anything is written where a step cannot run on its model (`modelsRefusal`), set on the steps the run freezes
   * (`withModels`), and frozen on the record as `models`. Left out, every step runs on its agent's.
   */
  models?: RunModels;
  /** How a refusal of `models` names where a step's model was said: a card's line, by the step's name. Left out, `--model <step>=<m>`. */
  modelSaid?: (step: string) => string;
  factory?: string;
  /**
   * The labels the run is created with, beside what its `after` and `context` runs agree on: the card's own (`card`), and the start's
   * typed edits (`nemia start --label`, `key=value` / `key-`), each over the last (`inheritedLabels`).
   */
  labels?: { card?: Labels; edits?: readonly string[] };
};

/**
 * A run as `startRun` answers it: its record, its person labels as they were written (`labels`, absent for none), and each key its
 * named runs disagreed on, which it was not given (`labelsLeftOut`, absent for none): said by `nemia start`, never written in the record.
 */
export type StartedRun = Run & { readonly labelsLeftOut?: readonly LeftOut[] };

/** The `startedBy` a run freezes: the run and node that started it, and the part where it was started for one; nothing for none. */
const frozenStartedBy = (by: StartOptions['startedBy']) =>
  by ? { startedBy: { run: by.run, node: by.node, ...(by.part === undefined ? {} : { part: by.part }) } } : {};

/** What a run is told at `nemia start` and frozen on its record, whatever its place: the brief and each option given. */
type Told = Pick<
  Run,
  | 'brief'
  | 'workflowDir'
  | 'after'
  | 'context'
  | 'inputs'
  | 'cards'
  | 'from'
  | 'startedBy'
  | 'scheduled'
  | 'gates'
  | 'models'
  | 'factory'
  | 'mounts'
  | 'volumes'
  | 'harnessSettings'
  | 'costLine'
  | 'gatesTimed'
  | 'deniedCounted'
  | 'settlesCounted'
  | 'runTimed'
>;

/** Why a folder team refuses `--repo`: its run works in folders it makes, and would never look at the repository named. */
const repoNamedRefusal = (home: string, repo: string) =>
  `--repo ${repo}: this workflow's steps say \`place: folder\`, so the run works in folders it makes under ${workRoot(runsDir(home), '<run>')}, with no git repository, and would never look at ${repo}.\n` +
  `Start it without --repo, or start a workflow whose steps work on a repository.`;

/**
 * The files `nemia start --input` names, each resolved from where it is typed, and what is there: a file, a directory, other or nothing.
 */
function inputsOf(given: readonly string[], cardFiles: StartOptions['cardFiles'] = []) {
  const ofCard = cardFiles.map((f) => {
    const at = fs.statSync(f.path, { throwIfNoEntry: false });
    return {
      given: `the card's file ${f.name}`,
      resolved: f.path,
      name: f.name,
      kind: !at ? 'missing' : at.isFile() ? 'file' : at.isDirectory() ? 'directory' : 'other',
    } satisfies InputFile;
  });
  const typed = given.map((g) => {
    const resolved = path.resolve(g);
    const at = fs.statSync(resolved, { throwIfNoEntry: false });
    return {
      given: g,
      resolved,
      kind: !at ? 'missing' : at.isFile() ? 'file' : at.isDirectory() ? 'directory' : 'other',
    } satisfies InputFile;
  });
  return [...ofCard, ...typed] satisfies InputFile[];
}

/** Whether `at` is a directory now. */
const isDirectory = (at: string) => fs.statSync(at, { throwIfNoEntry: false })?.isDirectory() === true;

/**
 * The folders a run in `factory` on `repo` mounts (`factoryMounts`), each a directory now; none in the default factory. A folder run gives
 * no `repo`.
 */
const mountsAt = (factory: Factory | undefined, repo: string | undefined) =>
  factory ? factoryMounts(factory, repo).filter((m) => isDirectory(m.path)) : [];

/**
 * The read-only volumes of `factory` a run in it mounts (`factoryVolumes` of `readOnlyVolumes`), each a directory now; none in the default
 * factory. Its writable ones are the repositories it works on, mounted as `mounts` (`mountsAt`).
 */
const volumesAt = (factory: Factory | undefined) =>
  factory ? factoryVolumes({ volumes: readOnlyVolumes(factory) }).filter((v) => isDirectory(v.path)) : [];

/**
 * Why `steps`, started from `opts` in `factory` on `own` (none for a folder run), cannot be given `mounts`: a `writable:` name no folder
 * answers (`writableRefusal`), or a step whose harness cannot hold its mounts: asked first of every folder read-only, as the run mounts
 * them (`factoryMountRefusal`), then of the folders its `writable:` names writable (`writableMountRefusal`), then of the factory's volumes
 * as each step is filed them (`volumeMountRefusal`). Nothing when every step can.
 */
function mountRefusal(
  home: string,
  opts: StartOptions,
  steps: StepSpec[],
  places: Places,
  factory: Factory | undefined,
  own: string | undefined,
  mounts: readonly Mount[],
  { volumes, harnessSettings }: { volumes: readonly Mount[]; harnessSettings: HarnessSettings | undefined },
) {
  const workflow = path.basename(path.resolve(opts.workflowDir));
  const unwritable = writableRefusal(steps, workflow, factory, own, mounts);
  if (unwritable) return { ...unwritable, field: 'writable' };
  if (!factory || (!mounts.length && !volumes.length)) return undefined;
  const ask = (asked: readonly StepSpec[], given: readonly Mount[] = []) =>
    refusedStep(home, asked, places, opts.gates ?? [], formerModesWritten(opts.workflowDir), mounts, given, harnessSettings);
  const reading = ask(steps.map(({ writable: _, ...step }) => step));
  const unsupported = (words: string) => ({ words, reason: 'FieldValueNotSupported' as const, field: undefined });
  if (reading) return unsupported(factoryMountRefusal(factory, `${workflow}/${reading.step.name}`, reading.why));
  const writing = ask(steps);
  if (writing) return unsupported(writableMountRefusal(factory, `${workflow}/${writing.step.name}`, writing.why));
  const volume = volumes.length ? ask(steps, volumes) : undefined;
  return volume && unsupported(volumeMountRefusal(factory, `${workflow}/${volume.step.name}`, volume.why));
}

/**
 * The factory's folders `startRun` left out of `run`'s mounts, as `nemia start` says them: each of its repositories but the run's own that
 * is no directory now, as none was at start. None for a run in the default factory, or in one whose file no longer reads.
 * @param run The run started.
 */
export const leftOutMounts = (run: Run) => Effect.map(leftOut(run), (left) => left.mounts);

/**
 * The factory's volumes `startRun` left out of `run`'s volumes, as `nemia start` says them: each no directory now, as none was at start.
 * @param run The run started.
 */
export const leftOutVolumes = (run: Run) => Effect.map(leftOut(run), (left) => left.volumes);

/** The factory's folders and volumes `startRun` left out of `run`, each no directory now; none where the factory does not read. */
const leftOut = Effect.fnUntraced(function* (run: Run) {
  const none = { mounts: [] as string[], volumes: [] as string[] };
  if (!run.factory) return none;
  const factory = yield* Effect.orElseSucceed(factoryOrNone(run.factory), () => undefined);
  if (factory === undefined) return none;
  const mounted = new Set([...(run.mounts ?? []), ...(run.volumes ?? [])].map((m) => m.path));
  const missing = (at: string) => !mounted.has(at) && !isDirectory(at);
  return {
    mounts: factoryMounts(factory, isRepositoryRun(run) ? run.repo : undefined)
      .map((m) => m.path)
      .filter(missing),
    volumes: factoryVolumes({ volumes: readOnlyVolumes(factory) })
      .map((v) => v.path)
      .filter(missing),
  };
});

/** The models a run is started with, as its record freezes them: none where it names none. */
const frozenModels = (models: RunModels | undefined) =>
  models !== undefined && Object.keys(models).length ? { models: { ...models } } : {};

/**
 * The skills the factory's list withholds from the run and those it gives that no offered folder holds, as the run's record freezes
 * them: none of either where the list changes nothing.
 */
const frozenSkills = ({ skillsOff, skillsGiven }: ReturnType<typeof skillsOfRun>) => ({
  ...(skillsOff.length ? { skillsOff } : {}),
  ...(Object.keys(skillsGiven).length ? { skillsGiven } : {}),
});

/** The duties the factory's programs take in the run, as its record is made with them: none where they take none. */
const dutiesFrozen = (factory: Factory | undefined) => {
  const duties = frozenDuties(factory?.programs ?? {});
  return duties.length > 0 ? { duties } : {};
};

/**
 * What `opts` tells the run, with `inputs` by name, `factory` the one it is started in, `mounts`
 * the folders it gives each local step, `volumes` the factory's volumes, and `harnessSettings` its harness settings, and the cost line
 * the factory sets for the workflow, by its folder's name (`costLine`); an option not given is
 * left out, and so are the default
 * factory, no mounts and no volumes. No gate of it is
 * timed yet (`gatesTimed`), no denied call counted (`deniedCounted`), no settle counted (`settlesCounted`), and its timeline not handed
 * to the metrics (`runTimed`).
 */
function toldOf(
  opts: StartOptions,
  inputs: readonly InputFile[],
  factory: Factory | undefined,
  mounts: Mount[],
  volumes: Mount[],
  harnessSettings: HarnessSettings | undefined,
  skills: ReturnType<typeof skillsOfRun>,
) {
  const after = opts.after ?? [];
  const context = opts.context ?? [];
  const gates = opts.gates ?? [];
  const costLine = factory?.costLines?.[path.basename(opts.workflowDir)];
  return {
    brief: opts.brief,
    workflowDir: path.resolve(opts.workflowDir),
    ...(after.length ? { after: [...after] } : {}),
    ...(context.length ? { context: [...context] } : {}),
    ...(inputs.length ? { inputs: inputs.map(inputName) } : {}),
    ...(opts.cards?.length ? { cards: [...opts.cards] } : {}),
    ...(opts.from ? { from: { inbox: opts.from.inbox } } : {}),
    ...frozenStartedBy(opts.startedBy),
    ...(opts.scheduled
      ? { scheduled: { factory: opts.scheduled.factory, workflow: opts.scheduled.workflow, due: opts.scheduled.due } }
      : {}),
    ...(gates.length ? { gates: [...gates] } : {}),
    ...frozenModels(opts.models),
    ...(factory ? { factory: factory.name, settings: factory.settings ?? {} } : {}),
    ...dutiesFrozen(factory),
    ...(mounts.length ? { mounts } : {}),
    ...(volumes.length ? { volumes } : {}),
    ...(harnessSettings ? { harnessSettings } : {}),
    ...(costLine === undefined ? {} : { costLine }),
    ...frozenSkills(skills),
    gatesTimed: [],
    deniedCounted: [],
    settlesCounted: [],
    runTimed: false,
  };
}

/** Each run an `--after` names, as its record says it (`parentRecord`), read before the edges are judged. */
const parentsOf = (after: readonly string[]) =>
  Effect.map(
    Effect.forEach(new Set(after), (id) => Effect.map(parentRecord(id), (parent) => [id, parent] as const)),
    (pairs) => new Map(pairs),
  );

/**
 * An `--after` refused, as the run it is about: `Invalid`, as a start's refusals are, whether the run is not there, is named twice or
 * was called off.
 * @param refused What `afterRefusal` found: the cause, the run it is about, and the words.
 */
const afterRefused = (refused: NonNullable<ReturnType<typeof afterRefusal>>) =>
  new Invalid({
    message: refused.message,
    details: { kind: 'Run', name: refused.run, causes: [{ reason: refused.cause, field: 'payload.after' }] },
  });

/**
 * A folder run's record, its workspace its own directory in the store: fails with an `--after`'s refusal (`afterRefusal`), where the runs
 * it waits on read now.
 */
const folderRun = Effect.fn('folderRun')(function* (id: string, told: Told, steps: Run['steps']) {
  const home = yield* StoreRoot;
  const parents = yield* parentsOf(told.after ?? []);
  const refusedAfter = yield* tried(() => afterRefusal(told.after ?? [], (id) => parents.get(id) ?? {}));
  if (refusedAfter) return yield* Effect.fail(afterRefused(refusedAfter));
  const run: Run = {
    id,
    place: { kind: 'folder' },
    workspace: workRoot(runsDir(home), id),
    ...told,
    steps,
    createdAt: new Date().toISOString(),
  };
  return run;
});

/** How long a start waits for the remote before it starts from the checkout as it is: half a minute, since a person waits on it. */
const START_FOLLOW_MS = 30_000;

/**
 * The skills of a run on `repo` (`skillsOfRun`), and before them, for a run that cuts worktrees (`isolate`), the checkout brought up to its
 * remote (the place's `follow`): the run then starts from the newest commit, not the one the last step left the checkout at. A follow that
 * is refused, not heard or left undone keeps no run from starting: each step's cut asks it again, and says why in the run's log
 * (`workspaceFor`).
 */
const skillsFollowed = Effect.fn('skillsFollowed')(function* (
  home: string,
  factory: Factory | undefined,
  repo: string | undefined,
  isolate: boolean,
) {
  if (repo !== undefined && isolate) yield* (yield* PlaceService).ask('follow', { repo }, { deadlineMs: START_FOLLOW_MS });
  return yield* tried(() => skillsOfRun(home, factory, repo));
});

/**
 * A repository run's record on `repo`, as the place the program was given opens it (`openPlace`): the commit HEAD is at and the
 * branch checked out there. Fails with the place's refusal, or an `--after`'s (`afterRefusal`), where the runs it waits on
 * read now.
 */
const repositoryRun = Effect.fn('repositoryRun')(function* (id: string, told: Told, steps: Run['steps'], repo: string, isolate: boolean) {
  const place = yield* PlaceService;
  const { baseRef, branch } = yield* tried(() => openPlace(place, repo, isolate));
  const parents = yield* parentsOf(told.after ?? []);
  const refusedAfter = yield* tried(() => afterRefusal(told.after ?? [], (id) => parents.get(id) ?? {}));
  if (refusedAfter) return yield* Effect.fail(afterRefused(refusedAfter));
  const run: Run = {
    id,
    repo,
    workspace: repo,
    baseRef,
    isolate,
    ...told,
    branch,
    steps,
    createdAt: new Date().toISOString(),
  };
  return run;
});

/**
 * Copies `inputs` into the run's own `inputs/` (`inputsDir`), and the text of each card handed (`cards`, by name) into its `cards/`
 * (`cardsDir`) as `<name>.md`, each exclusively; throws with exit 1 when one cannot be, the run's directory removed.
 */
function copyInputs(home: string, run: Run, inputs: readonly InputFile[], cards: ReadonlyMap<string, string>) {
  if (!inputs.length && !cards.size) return;
  const dir = inputsDir(home, run);
  try {
    fs.mkdirSync(dir, { recursive: true });
    for (const f of inputs) fs.copyFileSync(f.resolved, path.join(dir, inputName(f)), fs.constants.COPYFILE_EXCL);
    if (cards.size) fs.mkdirSync(cardsDir(home, run));
    for (const [name, text] of cards) fs.writeFileSync(path.join(cardsDir(home, run), `${name}.md`), text, { flag: 'wx' });
  } catch (err) {
    throw Object.assign(
      new Error(
        `--input: the run's files could not be copied into ${dir} — ${(err as Error).message}. Nothing was started: start it again once that directory can be written.`,
      ),
      { exitCode: 1 },
    );
  }
}

/**
 * Renders the steps' agents (`agentFilesOf`), with the skills the Skill door `found` in the folder's places, reads the workflow folder
 * and the carried folder beside it where one is there, and the plugin of the dependencies' skills where it holds any, as the folders to
 * keep, and the factory's home, where its tree (`tree`) holds one, as the folders to keep. Throws with
 * exit 1 when one cannot be read or written. A link or a file of another kind in either folder is refused before the run has an id
 * (`workflowFilesOf`), so what fails here is a write.
 */
function renderedFolders(
  home: string,
  run: Run,
  steps: readonly StepSpec[],
  found: SkillsFound,
  factory: Factory | undefined,
  given: ReadonlyMap<string, string>,
) {
  let what = "the steps' agents could not be rendered";
  try {
    const agents = steps.flatMap((step) => {
      const files = agentFilesOf(step, found);
      return files === undefined ? [] : [[step.name, files] as const];
    });
    what = "the workflow's files could not be read";
    const workflow = workflowFilesOf(run.workflowDir);
    what = 'the carried files could not be read';
    const carried = carriedFilesOf(run.workflowDir);
    what = "the skills the repository's dependencies ship could not be read";
    const dependencies = dependencyFilesOf(dependencySkillsOfRun(factory, run), given);
    what = "the factory's home could not be read";
    const homeFiles = homeFilesOf(factory?.tree);
    return { agents, workflow, carried, dependencies, homeFiles };
  } catch (err) {
    throw Object.assign(
      new Error(`${what} — ${(err as Error).message}. Nothing was started: put right what it names and start it again.`),
      { exitCode: 1 },
    );
  }
}

/**
 * Keeps the folders of a start (`renderedFolders`) once in the frozen store (`FrozenDoor`), each under the digest of its content, before
 * the run's record that names them is written, and answers the fields the record takes: `workflowFiles`, `stepsFiles` (the parsed steps),
 * `carriedFiles`, `frozenHome`, `dependencyFiles` and `agentFiles` (`{}` where no step renders an agent: the mark of a record kept in the
 * store).
 */
const renderAgents = Effect.fn('renderAgents')(function* (
  home: string,
  run: Run,
  steps: readonly StepSpec[],
  found: SkillsFound,
  factory: Factory | undefined,
  given: ReadonlyMap<string, string>,
) {
  const folders = yield* tried(() => renderedFolders(home, run, steps, found, factory, given));
  const door = yield* FrozenDoor;
  const stepsFiles = yield* door.frozen.keep(stepsFilesOf(steps));
  const agentFiles: Record<string, string> = {};
  for (const [name, files] of folders.agents) agentFiles[name] = yield* door.frozen.keep(files);
  const workflowFiles = yield* door.frozen.keep(folders.workflow);
  const carriedFiles = folders.carried === undefined ? undefined : yield* door.frozen.keep(folders.carried);
  const dependencyFiles = folders.dependencies === undefined ? undefined : yield* door.frozen.keep(folders.dependencies);
  const frozenHome = folders.homeFiles === undefined ? undefined : yield* door.frozen.keep(folders.homeFiles);
  return {
    workflowFiles,
    stepsFiles,
    agentFiles,
    ...(carriedFiles === undefined ? {} : { carriedFiles }),
    ...(frozenHome === undefined ? {} : { frozenHome }),
    ...(dependencyFiles === undefined ? {} : { dependencyFiles }),
  };
});

/**
 * The skills the dependencies of the volume `run` works on in `factory` ship under the paths it declares (`dependencySkills`), by name;
 * none where it declares none, the run works on no volume of the factory or on no repository.
 */
const dependencySkillsOfRun = (factory: Factory | undefined, run: Run) => {
  if (factory === undefined || !isRepositoryRun(run)) return new Map<string, string>();
  const at = path.resolve(run.repo);
  const volume = factoryVolumesNamed(factory).find((v) => path.resolve(v.path) === at);
  return volume?.dependencySkills?.length
    ? dependencySkillsOf(volume.path, volume.name, volume.dependencySkills)
    : new Map<string, string>();
};

/**
 * The switches of the volume `run` in `factory` works on, its repository, as the run freezes them (`switchesOf`), as the record's
 * `worked`; none where they are the defaults, the run works on no volume of the factory or on no repository, or it is in no factory.
 */
const workedSwitches = (factory: Factory | undefined, run: Run) => {
  if (factory === undefined || !isRepositoryRun(run)) return {};
  const at = path.resolve(run.repo);
  const volume = factory.volumes.find((v) => !v.readOnly && path.resolve(v.path) === at);
  const switches = volume === undefined ? {} : switchesOf(volume);
  return Object.keys(switches).length ? { worked: switches } : {};
};

/**
 * Reads, and refuses as `workflowFilesOf` refuses, every folder a start freezes: the workflow's, the carried folder beside it, and the
 * factory's home where its tree holds one; before the run has an id, so a link refuses the start with nothing written.
 * @param workflowDir The workflow's folder.
 * @param factory The run's factory, whose tree holds its home; none for the default factory.
 */
const frozenRead = (workflowDir: string, factory: Factory | undefined) => {
  workflowFilesOf(workflowDir);
  carriedFilesOf(workflowDir);
  homeFilesOf(factory?.tree);
};

/**
 * The repository a run started by `nemia start` in the factory `name` works on where no wiring places it (`factoryRepo`): `named`, else
 * the factory's one repository, else `fallback`. Kept for the command line's start in the default factory alone: a card, a brief and a
 * schedule are placed by the factory's wiring (`wiredRepoFor`). Refused as `start` refuses the factory: none by that name, or one whose
 * file does not read (`readFactory`).
 * @param name The factory's name, or undefined for the default factory.
 * @param named The repository `--repo` names, or undefined where none is named.
 * @param fallback The repository taken where neither names one.
 */
export const repoFor = (name: string | undefined, named: string | undefined, fallback: string) =>
  Effect.map(factoryOrNone(name), (factory) => factoryRepo(factory, named, fallback));

/**
 * The repository a run of the workflow named `workflow` works on in the factory `name` (`wiredRepo`): the one its wiring names by folder
 * name, else its only one; undefined for the default factory, which is no file and has no wiring, and null for a factory that works on none
 * (a start there is refused where the workflow works on a repository: `startRun`). Refused, `Invalid`, in
 * `workflowRepoRefusal`'s words naming `nemia edit factories/<factory>`: a
 * factory of several repositories that names none for it, or a name none or two of them have; and as `start` refuses the factory.
 * @param name The factory's name.
 * @param workflow The workflow's name.
 */
export const wiredRepoFor = Effect.fnUntraced(function* (name: string, workflow: string) {
  const factory = yield* factoryOrNone(name);
  if (factory === undefined) return undefined;
  const of = wiredRepo(factory, workflow);
  if ('repo' in of) return of.repo;
  if (of.refused === 'none') return null;
  return yield* Effect.fail(
    new Invalid({
      message: of.message,
      details: { kind: 'Factory', name: name, causes: [{ reason: 'FieldValueInvalid', field: 'query.repo' }] },
    }),
  );
});

/**
 * Starts a run of `opts.workflowDir`'s steps, and returns its record, written. Requires nothing: it reads no engine.
 *
 * `after` names the runs this one waits on (`nemia start --after`): refused before anything is written when one is not in the
 * store, is named twice, is this run or is one that waits on it, or is cancelled (`afterRefusal`), and frozen on the record. Any other
 * run may
 * be waited on, a folder run's included: the wait ends when it has succeeded, or when a person releases it (`nemia release`). Left out,
 * the record has no `after`.
 *
 * `context` names the runs this one is handed as context (`nemia start --from`): refused before anything is written when one is not in the
 * store, is named twice or is also in `after` (`contextRefusal`), and frozen on the record. A run in flight is taken. Never waited on.
 * Left out, the record has no `context`.
 *
 * `inputs` are files to hand every step (`nemia start --input`), by path from where `nemia start` is typed: refused before anything is
 * written when one is not a file or two would take one name (`inputRefusal`), then copied into the run's own `inputs/` (`inputsDir`), and
 * their names frozen on the record. Left out, no directory is made, and the record has no `inputs`.
 *
 * `cards` are inbox cards to hand every step (`nemia start --card`), by name: refused before anything is written when one is no card's
 * name, is named twice, is not in the inbox (`NotFound`), or an `--input` would take their folder (`cardsRefusal`), then each copied as it
 * reads now into the run's `inputs/cards/<name>.md` (`cardsDir`), and their names frozen on the record. Left out, the record has no
 * `cards`.
 *
 * `from` says where the brief came from — the inbox card `startFromInbox` starts — and is frozen on the record. Left out, the record has
 * none.
 *
 * `gates` are the steps whose closeout waits for a person before anything after them is filed, beside those the workflow gates itself
 * (`nemia start --gate`, a card's `gate:`): refused before anything is written when one is given twice or names no step of the workflow
 * (`gateRefusal`), and frozen on the record. Left out, the record has none.
 *
 * `models` names the model a step runs on in this run alone (`nemia start --model <step>=<model>`, a card's `model:`): refused before
 * anything is written where a step cannot run on it (`stepsToStart`), set on the steps the record freezes, and frozen on the record as
 * `models`, which every revision the run takes after it keeps (`withModels`). Left out, the record has none.
 *
 * A team that says `place: folder` runs no git: the repository is not looked at, and refused when a person named it (`repoNamed`); the
 * run's own directory in the store is its workspace, each step's folder made beneath it when the step is filed (`folderPlace`).
 *
 * The record's steps are keyed in the order the steps run, as `loadWorkflows` gives them: the order `nemia get runs`, `nemia decide` and
 * the board list them in. The inputs are copied and the steps' agents rendered (`agentFilesOf`) and kept in the frozen store before the
 * record is written, so a record never names a file that is not there: a copy or a render that fails removes the run's directory, and is an
 * `Error` with exit 1.
 *
 * The workflow folder is kept whole in the store's `frozen/<hex>/` (`FrozenDoor`), its digest frozen on the record as
 * `workflowFiles`, so each check and session reads the folder's files as they were now (`WF_WORKFLOW_FILES`), whatever repository the
 * run is on and whatever the folder holds later; the carried folder beside it (`carried/`), where one is there, is kept the same way,
 * frozen as `carriedFiles` and told as `WF_CARRIED_FILES`. A link or a file of another kind in either folder is
 * refused (`Invalid`) before anything is written (`workflowFilesOf`).
 *
 * `factory` names the factory the run is started in (`nemia start --factory`): its hires fill the workflow's steps (`stepsToStart`), read
 * as they are now and frozen into the run's steps, so a later hire changes no run started. Refused before anything is written when it names
 * no factory, or one whose file does not read (`readFactory`), when it has not attached the workflow (`stepsIn`), and, for a repository
 * run, when `repo` is not one of its repositories (`outsideRefusal`); a folder team works on none. Its name is frozen on the record. Left
 * out, or the default factory, nothing is read, and the record has no `factory`: a record that names none is the default factory's.
 *
 * In a factory, the run mounts its folders (`factoryMounts`): every repository of the factory but the one a repository run works on, each
 * read-only, and all of them for a folder run, which works on none. A folder that is no directory at start is left out, and `nemia start`
 * says it (`leftOutMounts`); a step whose harness cannot hold them is refused before anything is written (`configRefused`). A step's
 * `writable:` names the folders it alone is filed writable (`stepMounts`), each refused unless one folder of the factory has the name and
 * is mounted or the run's own (`writableRefusal`), and on a harness that holds no writable mount (`writableMountRefusal`). The list
 * is frozen on the record as `mounts`, filed with every local step and named on its brief, so a later change to the factory changes
 * no run started. Left out when none is mounted, and in the default factory. Its volumes (`factoryVolumes`), each a directory now, are
 * frozen beside them as `volumes` (`volumesAt`), filed with every local step as marked, a writable one only where the step's fence
 * writes (`volumeMounts`); a step whose harness cannot hold one is refused before anything is written (`volumeMountRefusal`). Its harness
 * settings are frozen beside them as `harnessSettings`, given to every step on their harness (`filedConfig`); a key a factory may not
 * set, written into its file by hand, refuses the start `Invalid` before anything is written (`settingsAt`). The cost line it sets for the
 * workflow, by its folder's name (`costLines`), is frozen beside them as `costLine`: a gate whose caps pass it says so, and holds auto
 * back (`gateBudgets`, `withinBudget`).
 *
 * The revision of every kind the run resolved — its workflow, each agent, each of their skills and the factory's rules — is numbered at the
 * definition index's revision and pinned on the record as `pinned` (`pinsOf`); a run that has filed nothing resolves them again on every
 * pass, so an edit made while it waits `--after` reaches its first filing.
 *
 * `labels` are the run's person labels, copied once, at creation (`inheritedLabels`): every key the `after` and `context` runs agree on,
 * the card's own over them, and the typed edits over those. A key two of those runs disagree on that neither the card nor an edit sets is
 * left out, and answered on `labelsLeftOut` for `nemia start` to say. Refused before anything is written: an edit that is not `key=value`
 * or `key-`, or names a key or value a label cannot hold (`parseLabelEdits`). Written beside the record (`runs.labels.put`) only when
 * there are any.
 *
 * Fails with the refusal it met, every one before anything is written (`stepsToStart`, the place's `open` — a `.worktreeinclude` it
 * refuses among them, for a run that cuts worktrees — and those above); dies of anything else, an `open` not heard and the copy's and the
 * render's `Error` included (`tried`).
 */
/**
 * Where a start on `opts.repo` looks for its agents and skills, its factory's library adds among them (`addedOf`) and its volumes
 * (`placedVolumes`).
 */
const startPlaces = (home: string, opts: Pick<StartOptions, 'repo' | 'factory'>, factory: Factory | undefined) =>
  placesOf(home, opts.repo, addedOf(home, opts.factory ?? DEFAULT_NAMESPACE), placedVolumes(factory));

/**
 * Why a run started from no card is refused a workflow with a send-back node (a card node with no `forEach:`): the node sends the
 * run's own card
 * back, and there is none.
 * @param steps The workflow's steps.
 * @param card The card the run is started from, or null for none.
 */
const cardlessRefusal = (steps: readonly Pick<StepSpec, 'name' | 'kind' | 'forEach'>[], card: string | null) => {
  const node = cardNodeRefusal(steps, card);
  return node === null
    ? undefined
    : `the node ${node} sends the run's own card back to the inbox, and this run has no card: file the idea as a card (nemia inbox add "<idea>") and start the card (nemia start <card>). Nothing was started.`;
};

/**
 * Why a run of the workflow at `dir` cannot start with nothing handed: its page takes a thing a run must have (not `optional`), which
 * only a workflow node that consumes it hands. Undefined where the page takes none that is required, or has no page.
 * @param dir The workflow's folder.
 */
const requiredTakeOf = (dir: string) => {
  try {
    const take = pageHanding(fs.readFileSync(path.join(dir, 'WORKFLOW.md'), 'utf8')).takes.find((t) => !t.optional);
    const workflow = path.basename(path.resolve(dir));
    return take === undefined
      ? undefined
      : `${workflow} takes \`${take.name}\`, which only a workflow node that starts it hands, so no start of it by hand or from a card hands it. Start it from a workflow node that writes \`consumes: [${take.name}]\`, or write \`optional: true\` on it in ${workflow}'s WORKFLOW.md \`takes:\`. Nothing was started.`;
  } catch {
    return undefined;
  }
};

/** Why the start is refused before anything is made: a gate that names no step, or no card for a send-back node (`cardlessRefusal`). */
const refusedAtStart = (opts: Pick<StartOptions, 'gates' | 'from' | 'startedBy' | 'workflowDir'>, steps: readonly StepSpec[]) =>
  gateRefusal(opts.gates ?? [], steps) ??
  cardlessRefusal(steps, opts.from?.inbox ?? null) ??
  (opts.startedBy === undefined ? requiredTakeOf(opts.workflowDir) : undefined);

/**
 * Why a start may not go on with the repository it was given, or undefined: a repository named for a run of folders, which has none; no
 * repository for a run that works on one, in the factory's wiring's words (`nemia apply -f volume.yaml`); and a repository outside the
 * factory's volumes.
 * @param opts What the start is told.
 * @param folder Whether the steps are a run of folders.
 * @param factory The factory the run is started in, or undefined for the default.
 * @param home The store's root.
 */
function repoRefusal(opts: StartOptions, folder: boolean, factory: Factory | undefined, home: string) {
  const { repo } = opts;
  if (folder) return opts.repoNamed && repo !== undefined ? repoNamedRefusal(home, repo) : undefined;
  if (repo !== undefined) return factory ? outsideRefusal(factory, repo) : undefined;
  const wired = factory === undefined ? undefined : wiredRepo(factory, path.basename(path.resolve(opts.workflowDir)));
  return wired !== undefined && 'message' in wired ? wired.message : 'the factory works on no repository, and this workflow works on one.';
}

export const startRun = Effect.fn('start')(function* (opts: StartOptions) {
  const home = yield* StoreRoot;
  const edits = yield* labelEditsOf(opts);
  const isolate = opts.isolate ?? true;
  const factory = yield* factoryOrNone(opts.factory);
  const places = startPlaces(home, opts, factory);
  const harnessSettings = yield* settingsAt(factory);
  const refused = yield* StartRefusal;
  const found = yield* (yield* SkillDoor).skills.found({ dir: opts.workflowDir, places });
  const steps = yield* stepsToStart(
    opts.workflowDir,
    isolate,
    places,
    factory,
    opts.gates,
    refused,
    givenAny(opts),
    yield* tried(() => repoAllows(opts.repo, opts.factory, home)),
    harnessSettings,
    opts.models,
    opts.modelSaid,
  );
  const folder = isFolderTeam(steps);
  const { repo } = opts;
  const unplaced = repoRefusal(opts, folder, factory, home);
  if (unplaced)
    return yield* Effect.fail(
      new Invalid({ message: unplaced, details: { causes: [{ reason: 'FieldValueInvalid', field: 'query.repo' }] } }),
    );
  const refusedGates = refusedAtStart(opts, steps);
  if (refusedGates)
    return yield* Effect.fail(
      new Invalid({ message: refusedGates, details: { causes: [{ reason: 'FieldValueInvalid', field: 'payload.gates' }] } }),
    );
  const inputs = yield* tried(() => inputsOf(opts.inputs ?? [], opts.cardFiles));
  const refusedInputs = inputRefusal(inputs);
  if (refusedInputs)
    return yield* Effect.fail(
      new Invalid({ message: refusedInputs, details: { causes: [{ reason: 'FieldValueInvalid', field: 'payload.inputs' }] } }),
    );
  const cards = yield* cardsOf(opts.cards ?? [], inputs);
  yield* tried(() => frozenRead(opts.workflowDir, factory));
  let id = runId(opts.brief);
  const door = yield* RunDoor;
  while (yield* door.runs.taken(RunId.read(id))) id = runId(opts.brief);
  const known = new Set(yield* door.runs.ids());
  const refusedContext = contextRefusal(opts.context ?? [], opts.after ?? [], (runId) => known.has(runId), id);
  if (refusedContext) return yield* Effect.fail(refusedContext);
  const { inherited, handedThrough } = yield* inheritedOf(id, opts, edits);
  const mounts = mountsAt(factory, folder ? undefined : opts.repo);
  const volumes = volumesAt(factory);
  const unmounted = mountRefusal(home, opts, steps, places, factory, folder ? undefined : opts.repo, mounts, {
    volumes,
    harnessSettings,
  });
  if (unmounted)
    return yield* Effect.fail(
      new Invalid({
        message: unmounted.words,
        details: { causes: [{ reason: unmounted.reason, ...(unmounted.field === undefined ? {} : { field: unmounted.field }) }] },
      }),
    );
  const skills = yield* skillsFollowed(home, factory, folder ? undefined : repo, isolate);
  const told = {
    ...toldOf(opts, inputs, factory, mounts, volumes, harnessSettings, skills),
    ...handedSaved(handedThrough),
  };
  const stepRecords = Object.fromEntries(steps.map((s) => [s.name, { taskId: null }]));
  const run = yield* folder || repo === undefined ? folderRun(id, told, stepRecords) : repositoryRun(id, told, stepRecords, repo, isolate);
  const forgotten = <A>(effect: Effect.Effect<A, Refusal>) =>
    Effect.onError(effect, () => Effect.ignore(door.runs.forget(RunId.read(run.id))));
  yield* forgotten(tried(() => copyInputs(home, run, inputs, cards)));
  Object.assign(run, yield* forgotten(renderAgents(home, run, steps, found, factory, skills.given)));
  Object.assign(run, workedSwitches(factory, run));
  const pinned = yield* pinsOf(run, steps);
  if (pinned.length) run.pinned = pinned;
  yield* homeTrusted(home, run, steps);
  yield* (yield* RunDoor).runs.create(run);
  return yield* labelled(run, inherited);
});

/**
 * The run's home trusted by the harness of each step that starts there (`trustRunHome`), before the run is written: where it cannot be,
 * the run's files are forgotten and the start refused `Invalid`, in words that name the harness's file and the fix.
 */
const homeTrusted = Effect.fnUntraced(function* (home: string, run: Run, steps: readonly StepSpec[]) {
  const untrusted = trustRunHome(home, run, steps);
  if (untrusted === undefined) return;
  yield* (yield* RunDoor).runs.forget(RunId.read(run.id));
  return yield* Effect.fail(
    new Invalid({
      message: `${untrusted}; then start the run again. Nothing was started.`,
      details: { ...(run.factory === undefined ? {} : { kind: 'Factory', name: run.factory }), causes: [{ reason: 'Untrusted' }] },
    }),
  );
});

/** Whether a start hands its run anything to copy into its inputs: a file (`--input`) or a card (`--card`). */
const givenAny = (opts: Pick<StartOptions, 'inputs' | 'cards' | 'cardFiles'>) =>
  Boolean(opts.inputs?.length || opts.cards?.length || opts.cardFiles?.length);

/**
 * The text of each inbox card `cards` names, by name, read through the Card door: refused before anything is written where they cannot
 * be handed (`cardsRefusal`) — `NotFound` where the only fault is a card the inbox does not have, else `Invalid`.
 */
const cardsOf = Effect.fn('cardsOf')(function* (cards: readonly string[], inputs: readonly InputFile[]) {
  const door = yield* CardDoor;
  const texts = new Map<string, string>();
  for (const card of new Set(cards)) {
    if (inboxNameRefusal(card) !== undefined) continue;
    const text = yield* door.cards.read(CardName.read(card));
    if (text !== null) texts.set(card, text);
  }
  const names = inputs.map(inputName);
  const unnamed = cards.filter((card) => inboxNameRefusal(card) !== undefined);
  const refused = cardsRefusal(cards, unnamed, [...texts.keys()], names);
  if (refused === null) return texts;
  const onlyMissing = cardsRefusal(cards, unnamed, cards, names) === null;
  return yield* Effect.fail(
    onlyMissing
      ? new NotFound({ message: refused, details: { causes: [{ reason: 'FieldValueNotFound', field: 'payload.cards' }] } })
      : new Invalid({ message: refused, details: { causes: [{ reason: 'FieldValueInvalid', field: 'payload.cards' }] } }),
  );
});

/**
 * The start's `--label` edits, parsed: refused `Invalid`, naming `--label`, where one does not parse (`parseLabelEdits`), or where one
 * sets a value its factory does not take for its key (`labelValuesJudged`). Only the start's own edits are judged, never the card's
 * labels nor those its runs hand down: a queued card the daemon starts is never refused for a label that stands.
 */
const labelEditsOf = Effect.fnUntraced(function* (opts: StartOptions) {
  const parsed = parseLabelEdits(opts.labels?.edits ?? []);
  if ('refused' in parsed)
    return yield* Effect.fail(
      new Invalid({
        message: `--label: ${parsed.refused}`,
        details: { causes: [{ reason: 'FieldValueInvalid', field: 'payload.label' }] },
      }),
    );
  const sets = Object.fromEntries(parsed.edits.flatMap((e) => (e.op === 'set' ? [[e.key, e.value]] : [])));
  yield* labelValuesJudged(opts.factory, sets, 'Nothing was started.');
  return parsed.edits;
});

/** What a run's record freezes of the runs it is handed through its `context` (`handedChain`): nothing for a run handed none. */
const handedSaved = (handedThrough: readonly { run: string; through: string }[]) => (handedThrough.length ? { handedThrough } : {});

/**
 * The labels a run of `opts` is created with (`inheritedLabels`), and the runs it is handed through its `context` runs (`handedChain`): its
 * `after` and `context` runs' read through the Run door.
 */
const inheritedOf = Effect.fnUntraced(function* (id: string, opts: StartOptions, edits: readonly LabelChange[]) {
  const door = yield* RunDoor;
  const named = [...new Set([...(opts.after ?? []), ...(opts.context ?? [])])];
  const parents = yield* Effect.forEach(named, (parent) =>
    Effect.map(
      door.runs.find(RunId.read(parent), () => {}),
      (found) => ({
        run: parent,
        labels: found?.labels ?? {},
        context: found?.context ?? [],
        handedThrough: found?.handedThrough ?? [],
      }),
    ),
  );
  const card = opts.labels?.card;
  return {
    inherited: inheritedLabels({
      parents: parents.map(({ run, labels }) => ({ run, labels })),
      ...(card !== undefined ? { card } : {}),
      edits,
    }),
    handedThrough: handedChain(
      id,
      opts.context ?? [],
      parents.map(({ run, context, handedThrough }) => ({ run, context, handedThrough })),
    ),
  };
});

/** `run`, just created, with its labels written beside it when it has any, and answered with them and what was left out. */
const labelled = Effect.fnUntraced(function* (run: Run, inherited: Inherited) {
  const any = Object.keys(inherited.labels).length > 0;
  if (any) yield* (yield* RunDoor).labels.put(RunId.read(run.id), inherited.labels);
  const started: StartedRun = {
    ...run,
    ...(any ? { labels: inherited.labels } : {}),
    ...(inherited.leftOut.length ? { labelsLeftOut: inherited.leftOut } : {}),
  };
  return started;
});
