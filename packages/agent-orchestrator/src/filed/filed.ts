/** The configuration a step's task is filed with, built in one place for its first filing, a try, a round, and the asks before them. */
import path from 'node:path';
import { isObject } from 'effect/Predicate';
import { modeOf, sessionContext, type StepSpec } from '../workflow.ts';
import { isFolderTeam, sandboxed, writesNothing, writesOutsideByRule } from '../workflow/index.ts';
import { fenceRules } from '../ending/ending.ts';
import { sessionModel, type RetryHow } from '../retry/index.ts';
import type { Mount, Run, StepRecord } from '../record/record.ts';
import { stepMounts } from '../factory/factory.ts';
import { volumeMounts } from '../factory/volume/index.ts';
import { handedMounts, type HandedFiles } from '../artifacts/artifacts.ts';
import { DEFAULT_HARNESS, declarationOf, isRemoteHarness } from '../harness/harness.ts';
import { addedFolderReadsOf, fenceReach, unruledIn } from 'agent-runtime/vocabulary';
import { filedSettings, SETTINGS_HARNESS } from '../harness-settings/harness-settings.ts';
import { splitServers, type HandedServer } from '../factory/servers/index.ts';
import { filledIn, type RecordFolders } from '../factory/local-servers/index.ts';
import type { HandedRunMounts } from '../../contracts/handed-runs.contract.ts';
import type { HandedRunFolders } from '../../contracts/handed-folders.contract.ts';
import { handedFolders } from './handed-folders/handed-folders.ts';
import { offeredNamesOf } from '../skills/index.ts';
import { inWorkspace, memoryFilesOf, offeredSkillFolders, sessionStart } from './session-start/session-start.ts';
import { DEPENDENCY_PLUGIN, GIVEN_PLUGIN } from '../step/step.ts';
import type { Beside, BesideMount } from '../../contracts/beside-mounts.contract.ts';
import { besideMounts } from './beside/beside.ts';
import type { SkillSource } from '../../contracts/session-home.contract.ts';
import { expandedIn } from './session-start/spelled.ts';

export type { HandedRunFolders } from '../../contracts/handed-folders.contract.ts';

/**
 * The harness's arguments a step is filed with, which the engine carries to the runner unread (`HarnessArgs`), all from the workflow the
 * run froze: its model and cap as the filing chooses them (`t`), its context window off the session it continues (`sessionContext`), its
 * deny and allow lists as the step has them, the folders the run mounts (`mounts`, frozen at start),
 * writable where the step's `writable:` names one (`stepMounts`), then its factory's volumes (`run.volumes`), a writable one writable only
 * where the step's fence writes (`volumeMounts`), then the folders its brief names beside them (`filedFolders`): its own
 * files directory, ruled by the step's own rules, for a step that writes outside its directory only by rule (`ownMounts`), the
 * artifacts folder of each step it comes after, read-only, then the store's folders its `reads:` names, read-only, the inbox at `t.inbox`,
 * then the run's inputs folder at `t.inputs`, read-only, given only for a run given inputs or cards, then the folders of each run it is
 * handed at `t.runs`, read-only (`handedRunMounts`), then the run's copy of its workflow folder
 * at `t.workflowFiles` and of its carried files at `t.carriedFiles`, each read-only (`workflowMounts`), then what the system that runs its
 * session alone is given (`backendMounts`): its own files directory, writable, the home it starts in, read-only, and what its workspace
 * needs besides itself (`t.beside`);
 * the MCP servers its sessions load, its factory's record first and the checkout's `.mcp.json` for the rest (`serversOf`), the step's files
 * directory and the run's copies of its workflow folder and its carried files, the run's labels and the try's session token in its
 * session's environment (`stepFilesEnv`) and named as the secret its token is (`secretEnv`), over the variables the step passes through
 * to a harness that reads them from the task's
 * (`own.env`), never under them, and the harness's own arguments (`own`) last, a step's settings given its factory's harness
 * settings beneath its own (`ownWith`), and the pictures it is shown in its first message (`t.pictures`). Where the run froze a home and
 * the step's harness adds a writable folder (`startOf`), its session
 * starts in the home: its workspace is added first, writable by the step's own rules or read-only where its fence writes nothing, the
 * home denied, every rule read against the workspace (`inWorkspace`), the workspace named as `WORKSPACE`, the servers read from the
 * home's `.mcp.json` where it has one and else the workspace's (`projectMcpFrom`), the skills of the home and of each added folder
 * switched on offered beside the step's own, and the memory files of the folders a person switched on loaded, the others skipped
 * (`memoryFilesOf`). A `${{ workspace }}` in a rule is the workspace wherever the session starts. The runtime judges no budget:
 * `budgetUsd` is the harness's own cap, and whether the step went over is this package's (`ownStatus`). Pure.
 * @param step The step to file, as the run froze it.
 * @param steps Every step of the run's workflow, as the run froze them.
 * @param run The run's record: its gates, mounts, volumes, harness settings, labels and the skills the factory turned off.
 * @param t What the filing chooses and the caller read for it: the model and cap, the run's folders, the harness's own arguments, the
 * deny list and the factory's servers.
 */
export const filedConfig = <Own extends object>(
  step: StepSpec,
  steps: readonly StepSpec[],
  run: Pick<Run, 'gates' | 'mounts' | 'volumes' | 'harnessSettings' | 'labels'> & Partial<Pick<Run, 'worked' | 'skillsOff'>>,
  t: {
    model: string | undefined;
    budgetUsd: number | undefined;
    runArtifacts: string;
    inbox: string;
    inputs?: string;
    /** The run's workflow folder kept in the store (`frozenDir`), shared and read-only, absolute: absent where the record names none. */
    workflowFiles?: string;
    /** The run's carried files kept in the store (`frozenDir`), shared and read-only, absolute: absent where the record names none. */
    carriedFiles?: string;
    /**
     * The folders of each run this one is handed, its `context` then its `handedThrough`, as the pass found them on disk
     * (`filedFoldersAt`): absent for a run handed none.
     */
    runs?: readonly HandedRunFolders[];
    own: Own;
    /**
     * The servers the run's factory records (`factoryServers`), read by the caller's store and handed in: a name the step's agent gives
     * resolves against these before the checkout's `.mcp.json`. One writer hands it — `filedAt`, which every caller spreads — because a
     * caller that passed none would silently give the step no factory server and have it refused for a name the checkout does not
     * declare. `{}` or absent: every name resolves against the checkout, as it did.
     */
    servers?: Readonly<Record<string, HandedServer>>;
    /**
     * The harness folder of the run's factory for a harness (`filedAt`, `harnessFolderFor`), so its sessions keep what they remember by a
     * server's name in the factory's own folder. Absent, or answering undefined (the default factory, a harness with no folder): none.
     */
    harnessFolderFor?: (harness: string) => string | undefined;
    /** The step's workspace, absolute: its worktree, or the run's. Absent: the filing of a step with none, as before homes were. */
    workspace?: string;
    /** What the run's place says the step's workspace needs besides itself (`besideOf`): absent where nothing is filed. */
    beside?: readonly Beside[];
    /** What the filing found on disk of where the session starts (`StartFound`): absent for a run that froze no home. */
    start?: StartFound;
    /**
     * Whether a token was minted for this try as it is filed (`stepToken`, token.store.ts): the task then names it as the secret
     * `SESSION_SECRET` for `SESSION_TOKEN`, which the engine gives at each spawn. Absent where nothing is filed — a check of the config a
     * try
     * or a start would file — and the variable left out.
     */
    sessionToken?: true;
    /**
     * The pictures the step is shown in its first message (`picturesFiled`), each a file and its media type: given only to a first step
     * filed a session of its own on a harness that shows pictures, and the key left out otherwise.
     */
    pictures?: readonly { readonly path: string; readonly mediaType: 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp' }[];
  },
) => {
  const others = [...(stepMounts(step, run.mounts) ?? []), ...volumeMounts(step, run.volumes), ...folders(filedFolders(step, steps, t))];
  const placed = placedOf(step, run, t, others);
  const { packages, ...served } = serversOf(step, t.servers, {
    [STEP_FILES]: stepFilesOf(step, t.runArtifacts),
    [WORKSPACE]: t.workspace,
  });
  const owned = placed.own(ownWith(step, run.harnessSettings, t.own));
  const told = placed.mounts.map(mountOf);
  const { env: passedEnv, ...ownRest } = owned.own as typeof owned.own & { env?: Record<string, string> };
  return {
    model: t.model,
    effort: step.effort,
    contextTokens: sessionContext(step, steps),
    permissionMode: modeOf(step),
    tools: step.tools,
    ...fenceRules(step, placed.rule, placed.denies),
    budgetUsd: t.budgetUsd,
    ...mountsOf([...told, ...backendMounts(step, told, { ...t, beside: [...placed.home, ...packages, ...(t.beside ?? [])] })]),
    ...served,
    ...placed.servedFrom,
    ...folderOf(step, t.harnessFolderFor),
    ...stepFilesEnv(step, t.runArtifacts, { workflowFiles: t.workflowFiles, carriedFiles: t.carriedFiles }, run.labels, {
      ...passedEnv,
      ...placed.env,
      ...owned.env,
    }),
    ...(t.sessionToken ? { secretEnv: { [SESSION_TOKEN]: SESSION_SECRET } } : {}),
    ...(t.pictures?.length ? { pictures: t.pictures.map((p) => ({ ...p })) } : {}),
    ...ownRest,
  };
};

/**
 * What a step's filing takes of where its session starts (`startOf`): how each of its rules is read (`rule`), what it is denied for its
 * start, its mounts with the workspace first where it starts in the home, the folder its project servers are read from, its environment's
 * part, its own arguments' (`inHomeOwn`), and the home it starts in (`home`), which every run of the same home shares and the next session
 * reads its instructions from: the system that runs the session gives it to read alone, where it would let a session write the folder it
 * starts in. As before homes were for a session in its workspace, but a `${{ workspace }}` put in.
 */
const placedOf = (
  step: StepSpec,
  run: Pick<Run, 'harnessSettings'> & Partial<Pick<Run, 'worked' | 'mounts' | 'volumes' | 'skillsOff'>>,
  t: { workspace?: string; start?: StartFound },
  others: Mount[],
) => {
  const ws = t.workspace;
  const start = ws === undefined ? undefined : startOf(step, ws, t.start);
  const worked = start?.worked ?? null;
  const offer = ws === undefined ? undefined : offeredSkills(t.start, ws, run);
  if (ws === undefined || start === undefined || worked === null)
    return {
      rule: (r) => (ws === undefined ? r : expandedIn(r, ws)),
      denies: [],
      mounts: others,
      servedFrom: {},
      env: {},
      own: (own) => ({ own: withOffer(own, step, offer), env: {} }),
      home: [],
    } satisfies {
      rule: (r: string) => string;
      denies: readonly string[];
      mounts: Mount[];
      servedFrom: { projectMcpFrom?: string };
      env: Record<string, string>;
      own: <Own extends object>(own: Own) => { own: Own; env: Record<string, string> };
      home: readonly Beside[];
    } as {
      rule: (r: string) => string;
      denies: readonly string[];
      mounts: Mount[];
      servedFrom: { projectMcpFrom?: string };
      env: Record<string, string>;
      own: <Own extends object>(own: Own) => { own: Own; env: Record<string, string> };
      home: readonly Beside[];
    };
  const mounts = [worked, ...others.filter((m) => m.path !== worked.path && m.path !== start.cwd)];
  const reads = addedFolderReadsOf(step.harness ?? DEFAULT_HARNESS);
  const memory = reads === undefined ? undefined : memoryFilesOf(memoryFolders(mounts, worked.path, run));
  return {
    rule: (r) => inWorkspace(r, ws),
    denies: start.denies,
    mounts,
    servedFrom: { projectMcpFrom: t.start?.mcp === true ? start.cwd : worked.path },
    env: { [WORKSPACE]: worked.path },
    own: (own) => {
      const given = inHomeOwn(withOffer(own, step, offer), step, { key: reads?.memoryExcludes, excludes: memory?.excludes ?? [] });
      const loads = memory?.load === true && reads !== undefined && given.skipped;
      return { own: given.own, env: loads ? { [reads.memoryEnv]: '1' } : {} };
    },
    home: [{ path: start.cwd, access: 'read' }],
  } satisfies {
    rule: (r: string) => string;
    denies: readonly string[];
    mounts: Mount[];
    servedFrom: { projectMcpFrom?: string };
    env: Record<string, string>;
    own: <Own extends object>(own: Own) => { own: Own; env: Record<string, string> };
    home: readonly Beside[];
  } as {
    rule: (r: string) => string;
    denies: readonly string[];
    mounts: Mount[];
    servedFrom: { projectMcpFrom?: string };
    env: Record<string, string>;
    own: <Own extends object>(own: Own) => { own: Own; env: Record<string, string> };
    home: readonly Beside[];
  };
};

/**
 * The `harnessFolder` a step is filed with: the one its factory has for its harness (`filedConfig`'s `harnessFolderFor`), where there
 * is one.
 */
const folderOf = (step: StepSpec, folderFor: ((harness: string) => string | undefined) | undefined) => {
  const folder = folderFor?.(step.harness ?? DEFAULT_HARNESS);
  return folder === undefined ? {} : { harnessFolder: folder };
};

/**
 * What the filing found on disk of where a step's session starts, for a run that froze a home: the run's copy of its factory's home
 * (`home`, absolute), whether it holds a `.mcp.json` (`mcp`), and the skills of each folder that may be added to the session, by its
 * path: the home's, the workspace's and each mounted volume's, each the names of the skills its harness lists there (`addedFolderReadsOf`).
 */
export type StartFound = {
  home?: string;
  mcp: boolean;
  skills: Readonly<Record<string, readonly string[]>>;
  dependencies?: { plugin: string; names: readonly string[] };
  given?: { plugin: string; names: readonly string[] };
};

/**
 * Where `step`'s session starts (`sessionStart`): in the run's home where it froze one (`found`), the step runs on this machine and its
 * harness adds a writable folder; else in its workspace.
 * @param step The step to file: its harness and its fence.
 * @param workspace The step's workspace, absolute.
 * @param found What the filing found of the run's home, or undefined where it froze none.
 */
export const startOf = (step: StepSpec, workspace: string, found: StartFound | undefined) => startedAt(step, workspace, found?.home);

/** `sessionStart`, asked of `step` with its workspace and the run's home where it froze one: the one rule the filing and the page read. */
const startedAt = (step: StepSpec, workspace: string, home: string | undefined) =>
  sessionStart({
    workspace,
    home,
    local: !isRemoteHarness(step.harness),
    addsFolders: declarationOf(step.harness ?? DEFAULT_HARNESS)?.can.includes('writableMount') === true,
    writes: !writesNothing(step),
  });

/**
 * Where `step`'s session starts, as a word: in the run's home, or in its workspace (`sessionStart`, as the filing asks it).
 * @param step The step: its harness and its fence.
 * @param hasHome Whether the factory has a home, which a run freezes.
 */
export const stepStartsIn = (step: StepSpec, hasHome: boolean) =>
  startedAt(step, '/workspace', hasHome ? '/home' : undefined).cwd === '/home' ? ('home' as const) : ('workspace' as const);

/**
 * A mount as the runtime takes it: its path, its mode, and whether its rules are the task's own; no switch of a volume's, which the
 * runtime's task refuses. Every task filed with a run's or a factory's mounts is given them through it: a step's, and Nemia's.
 * @param m The mount, frozen with its volume's switches or not.
 */
export const mountOf = (m: Mount) =>
  ({ path: m.path, readOnly: m.readOnly, ...(m.ruled === true ? { ruled: true as const } : {}) }) satisfies Mount as Mount;

/**
 * Each folder added to a session in the home, and whether its memory files are switched on: the workspace by the volume the run works
 * on (`run.worked`), each other by its own frozen switch.
 */
const memoryFolders = (mounts: readonly Mount[], workspace: string, run: Pick<Run, 'worked'>) =>
  mounts.map((m) => ({ path: m.path, claudeMd: m.path === workspace ? run.worked?.claudeMd === true : m.claudeMd === true }));

/**
 * The skills a session is offered beside its step's own: the names each offered folder lists, the run's dependency plugin where offered,
 * and the run's plugin of the skills its factory gives it (`GIVEN_PLUGIN`).
 */
type SkillOffer = {
  names: readonly string[];
  dependencies: { plugin: string; names: readonly string[] } | undefined;
  given: { plugin: string; names: readonly string[] } | undefined;
};

/**
 * The skills a step's session is offered (`offeredSkillFolders`), three layers and nothing else: the home's, the run's repository's with
 * the skills its dependencies ship (copied at start into the run's plugin, `found.dependencies`), and each shared read-only folder's by
 * its switch; never another repository's. What the step's agent and step name is its own plugin's, which no offer takes away.
 * @param found What the filing found on disk of where the session starts, or undefined where the run froze none.
 * @param workspace The step's workspace, the run's repository's.
 * @param run The run: the switches of its repository and its volumes, the other repositories it mounts, and the skills the factory
 *   turned off.
 */
const offeredSkills = (
  found: StartFound | undefined,
  workspace: string,
  run: Partial<Pick<Run, 'worked' | 'mounts' | 'volumes' | 'skillsOff'>>,
) => {
  if (found === undefined) return undefined;
  const worked = run.worked?.skills !== false;
  const sources: SkillSource[] = [
    ...(found.home === undefined ? [] : [{ path: found.home, layer: 'home' as const, switchedOn: true }]),
    { path: workspace, layer: 'worked' as const, switchedOn: worked },
    ...(found.dependencies === undefined ? [] : [{ path: found.dependencies.plugin, layer: 'dependency' as const, switchedOn: worked }]),
    ...(run.volumes ?? []).map((v) => ({ path: v.path, layer: 'shared' as const, switchedOn: v.skills !== false })),
    ...(run.mounts ?? []).map((m) => ({ path: m.path, layer: 'another-repository' as const, switchedOn: m.skills !== false })),
  ].filter((s, i, all) => all.findIndex((t) => t.path === s.path) === i);
  const offered = offeredSkillFolders(sources);
  const off = run.skillsOff ?? [];
  const dependencies =
    found.dependencies !== undefined && offered.includes(found.dependencies.plugin)
      ? { plugin: found.dependencies.plugin, names: offeredNamesOf(found.dependencies.names, off) }
      : undefined;
  return {
    names: offeredNamesOf(
      offered.flatMap((folder) => found.skills[folder] ?? []),
      off,
    ),
    dependencies,
    given: found.given,
  } satisfies SkillOffer;
};

/**
 * A step's own harness arguments with the skills it is offered (`offer`) added to its closed list (`enabledSkills`): each folder's names
 * as they are, the run's dependency skills as `<plugin>:<name>` and the skills its factory gives it (`GIVEN_PLUGIN`) the same, each
 * plugin's folder added to its harness's `pluginDir`, leaving out a name an offered folder lists (the repository's own is read before its
 * dependencies') or the step's own plugin holds, since a skill the agent or step names wins. A list left open (`'default'`) stays open.
 * @param own The step's own arguments.
 * @param step The step: its harness.
 * @param offer What the session is offered, or undefined for none.
 */
function withOffer<Own extends object>(own: Own, step: Pick<StepSpec, 'harness'>, offer: SkillOffer | undefined) {
  const listed: unknown = Reflect.get(own, 'enabledSkills');
  if (offer === undefined || !Array.isArray(listed)) return own;
  const named = (listed as string[]).filter((entry) => entry.includes(':'));
  const taken = (name: string) => offer.names.includes(name) || named.some((entry) => entry.endsWith(`:${name}`));
  const dependencyNames = offer.dependencies?.names.filter((name) => !taken(name)) ?? [];
  const givenNames = offer.given?.names.filter((name) => !taken(name) && !dependencyNames.includes(name)) ?? [];
  const enabledSkills = [
    ...new Set([
      ...listed,
      ...offer.names,
      ...dependencyNames.map((name) => `${DEPENDENCY_PLUGIN}:${name}`),
      ...givenNames.map((name) => `${GIVEN_PLUGIN}:${name}`),
    ]),
  ];
  const plugins = [
    ...(offer.dependencies !== undefined && dependencyNames.length ? [offer.dependencies.plugin] : []),
    ...(offer.given !== undefined && givenNames.length ? [offer.given.plugin] : []),
  ];
  if (!plugins.length) return { ...own, enabledSkills };
  const harness = step.harness ?? DEFAULT_HARNESS;
  const rendered: unknown = Reflect.get(own, harness);
  const flags = typeof rendered === 'object' && rendered !== null ? rendered : {};
  const dirs: unknown = 'pluginDir' in flags ? flags.pluginDir : undefined;
  const pluginDir = [...new Set([...(Array.isArray(dirs) ? (dirs as string[]) : []), ...plugins])];
  return { ...own, enabledSkills, [harness]: { ...flags, pluginDir } };
}

/**
 * A step's own harness arguments for a session in the home: its harness's settings given the folders whose memory files are skipped
 * (`skipped.excludes`, added to those the settings already skip, under the setting its harness reads them by, `skipped.key`) where an
 * added folder's load. A list left open (`'default'`) stays open.
 * Settings given as a file, which nothing rewrites, or that are no object, are left as they are, and the answer says the folders could
 * not be skipped (`skipped: false`), so the filing loads no added folder's memory file.
 */
function inHomeOwn<Own extends object>(
  own: Own,
  step: Pick<StepSpec, 'harness'>,
  skipped: { key: string | undefined; excludes: readonly string[] },
) {
  const { key, excludes } = skipped;
  if (!excludes.length) return { own, skipped: true };
  if (key === undefined) return { own, skipped: false };
  const harness = step.harness ?? DEFAULT_HARNESS;
  const rendered: unknown = Reflect.get(own, harness);
  const flags = typeof rendered === 'object' && rendered !== null ? rendered : {};
  const parsed = settingsObject('settings' in flags ? flags.settings : undefined);
  if (parsed === undefined) return { own, skipped: false };
  const kept: unknown = parsed[key];
  const before = Array.isArray(kept) ? kept.filter((e): e is string => typeof e === 'string') : [];
  const settings = JSON.stringify({ ...parsed, [key]: [...new Set([...before, ...excludes])] });
  return { own: { ...own, [harness]: { ...flags, settings } }, skipped: true };
}

/** A harness's settings given inline as a JSON object, read; none given reads as an empty one, and a file or no object as undefined. */
const settingsObject = (given: unknown) => {
  if (given === undefined) return {};
  if (typeof given !== 'string') return undefined;
  let read: unknown;
  try {
    read = JSON.parse(given);
  } catch {
    return undefined;
  }
  return isObject(read) ? read : undefined;
};

/**
 * The variable a step's session in its factory's home finds its workspace in: the folder it works on, added beside the home, where its
 * checks run and its work is committed.
 */
export const WORKSPACE = 'WF_WORKSPACE';

/**
 * A step's own harness arguments with its factory's harness settings (`frozen`, the run's) given on a step on the harness they are for
 * (`SETTINGS_HARNESS`): its rendered `settings` laid over the allowed ones (`filedSettings`), a step with no agent given the harness's key
 * for them. As they were for a run that froze none, on another harness, and on a remote agent.
 */
function ownWith<Own extends object>(step: Pick<StepSpec, 'harness'>, frozen: Run['harnessSettings'], own: Own) {
  const harness = step.harness ?? DEFAULT_HARNESS;
  const given = frozen?.[SETTINGS_HARNESS];
  if (harness !== SETTINGS_HARNESS || given === undefined) return own satisfies Own;
  const rendered: unknown = Reflect.get(own, harness);
  const flags = typeof rendered === 'object' && rendered !== null ? rendered : {};
  const settings = filedSettings(given, 'settings' in flags && typeof flags.settings === 'string' ? flags.settings : undefined);
  return (settings === undefined ? own : { ...own, [harness]: { ...flags, settings } }) satisfies Own;
}

/**
 * The variable a step's session finds its files directory in: the run's artifacts folder of the step (`artifactsDir`), outside every
 * workspace, where a file it or a process it starts writes is kept with the run and named in its closeout by its absolute path.
 */
export const STEP_FILES = 'WF_STEP_FILES';

/**
 * The variable a step's session, and its check, find the run's workflow folder, kept in the store, in (`frozenDir`): the folder's files
 * at their paths from it, as the run took them at start or at its last move of pins, so a script a step's note runs is the one its run
 * took, whatever the folder holds now.
 */
export const WORKFLOW_FILES = 'WF_WORKFLOW_FILES';

/**
 * The variable a step's session, and its check, find the run's carried files, kept in the store, in (`frozenDir`): the `carried/` folder
 * beside its workflow's, the files the workflows of a template share, frozen with the workflow's copy, so a script one of them names is
 * the one its run took.
 */
export const CARRIED_FILES = 'WF_CARRIED_FILES';

/**
 * The variable a step's session, as its check (`checkEnvOf`), is told its run's labels in: a JSON object of strings, `{}` where the run
 * has none, as Kubernetes' Downward API gives a container its own Pod's labels. Read when the session is filed: a label put on the run
 * after that reaches its next session and its check, not this one.
 */
export const RUN_LABELS = 'WF_LABELS';

/**
 * The variable a step's session finds its session token in: minted for its try as it is filed, kept by the store only as a digest
 * (`token.store.ts`), given to the session by the engine at each spawn as a secret and never written into its task, and presented to the
 * api as `Authorization: Bearer <token>`, which knows the session's agent, factory, run and step
 * by it while the try is the step's live one (`sessionCaller`, token/caller.verb.ts), as a Kubernetes bound ServiceAccount token is
 * mounted into its Pod.
 */
export const SESSION_TOKEN = 'WF_SESSION_TOKEN';

/**
 * The name the engine knows a session's token by: what a task's `secretEnv` names for `SESSION_TOKEN`, which the store answers
 * (`sessionSecrets`).
 */
export const SESSION_SECRET = 'session-token';

/**
 * A step's session's own environment: its files directory under `runArtifacts` as `STEP_FILES`, the run's copy of its workflow folder
 * as `WORKFLOW_FILES` and of its carried files as `CARRIED_FILES`, each where the record names one (`copies`), the run's labels as
 * `RUN_LABELS`.
 */
const stepFilesEnv = (
  step: Pick<StepSpec, 'name'>,
  runArtifacts: string,
  copies: { workflowFiles: string | undefined; carriedFiles: string | undefined },
  labels: Run['labels'],
  more: Record<string, string> = {},
) =>
  ({
    env: {
      ...more,
      [STEP_FILES]: stepFilesOf(step, runArtifacts),
      ...(copies.workflowFiles === undefined ? {} : { [WORKFLOW_FILES]: copies.workflowFiles }),
      ...(copies.carriedFiles === undefined ? {} : { [CARRIED_FILES]: copies.carriedFiles }),
      [RUN_LABELS]: JSON.stringify(labels ?? {}),
    },
  }) satisfies { env: Record<string, string> } as { env: Record<string, string> };

/** A step's files directory, the run's artifacts folder of that step under `runArtifacts`: what `STEP_FILES` names to its session. */
const stepFilesOf = (step: Pick<StepSpec, 'name'>, runArtifacts: string) => path.join(runArtifacts, step.name);

/**
 * What the system that runs a step's session is given and its harness is told nothing of (`backendOnly`), which only a machine that walls
 * its sessions reads: the step's own files directory (`stepFilesOf`), writable in every mode, where `told` does not name it already, and
 * the home it starts in with what its workspace needs besides itself (`t.beside`, `besideMounts`). In neither the step's brief nor the
 * folders its memory files and skills are read from. None on a remote agent, whose process no system of ours runs.
 */
const backendMounts = (
  step: StepSpec,
  told: readonly Mount[],
  t: { runArtifacts: string; workspace?: string; beside?: readonly Beside[] },
) => {
  if (isRemoteHarness(step.harness)) return [];
  const own: BesideMount = { path: stepFilesOf(step, t.runArtifacts), readOnly: false, backendOnly: true };
  const mounted = [...told.map((m) => m.path), ...(t.workspace === undefined ? [] : [t.workspace])];
  return [
    ...(mounted.includes(own.path) ? [] : [own]),
    ...besideMounts({ beside: t.beside ?? [], mounted: [...mounted, own.path], writes: !writesNothing(step) }),
  ];
};

/**
 * The step's own files directory (`stepFilesOf`), for a step whose permission mode writes outside its directory only where a
 * rule allows it (`writesOutsideByRule`): what its tools write there — a browser server's snapshots, screenshots and console logs — its
 * Read, Grep and Glob reach then, since a session reads no folder outside its working tree but a mounted one. Writable, and ruled by the
 * step's own rules (`ruled`): the harness denies it nothing there and allows it nothing more, and a machine that walls lets its programs
 * write. None for a step in a wider mode, one that writes outside its directory unasked: it
 * reaches the folder already and writes into it, and a mount told to its harness would allow by rule what its mode
 * judged call by call; the system that runs it is given the folder alone (`backendMounts`). None on a harness fenced by a sandbox, which
 * reads the disk already, nor on a remote agent, filed no local field. Nor where the harness's permission rules cannot carry a character
 * of its path (`unruledIn`, a store root holding a `(`), which would refuse the step: the session is given it as a step in a wider mode
 * is. No other step's folder: those are the handed ones (`handedMounts`).
 * @param step The step to file.
 * @param runArtifacts The run's artifacts folder, absolute, under which the step's files directory is.
 */
const ownMounts = (step: StepSpec, runArtifacts: string) => {
  const own = stepFilesOf(step, runArtifacts);
  return local(step.harness) && writesOutsideByRule(modeOf(step)) && unruledIn(step.harness ?? DEFAULT_HARNESS, own) === undefined
    ? ([{ path: own, readOnly: false, ruled: true }] satisfies Mount[])
    : [];
};

/**
 * The folders a step is filed with beyond its factory's, each read-only but its own: those the steps before it handed over, then the
 * store's, then the run's inputs folder, the folders of the runs it is handed. And `named`, for its brief alone and no part of the
 * filing: by the path of a handed folder, which of the files its step's closeout named are there as the step is filed (`HandedFiles`),
 * where the tick read them; and `closeouts`, the paths of the handed folders that hold the step's `closeout.json` (`HANDED_CLOSEOUT`),
 * whose files the brief does not list.
 */
export type FiledFolders = {
  /** The step's own files directory, ruled by the step's rules, where its mode writes outside its directory only by rule (`ownMounts`). */
  own?: Mount[];
  handed: Mount[];
  store: Mount[];
  inputs: Mount[];
  /** The run's copy of its workflow folder, read-only (`workflowMounts`): absent or empty where it is not mounted. */
  workflow?: Mount[];
  /** The run's copy of its carried files, read-only (`workflowMounts`): absent or empty where it is not mounted. */
  carried?: Mount[];
  /** The folders of each run this one is handed, read-only, on a local step (`handedRunMounts`). */
  runs?: Mount[];
  /** Each run this one is handed and its folders as the pass found them, for its brief alone (`mountsLine`): none of the filing. */
  runsFound?: readonly HandedRunFolders[];
  named?: Readonly<Record<string, HandedFiles>>;
  closeouts?: readonly string[];
};

/**
 * The folders a step is filed with beyond its factory's, the one source of the filing's (`filedConfig`) and of what its brief names
 * (`mountsLine`, `inputsLine`): its own files directory (`ownMounts`), the artifacts folder of each step it comes after, under
 * `t.runArtifacts` (`handedMounts`), the store's folders its `reads:` names, the inbox at `t.inbox` (`readsMounts`), the run's inputs
 * folder at `t.inputs`, given only for a run given inputs or cards (`inputsMounts`), and the folders of each run it is handed at
 * `t.runs` (`handedRunMounts`), on every step and not the roots alone, since they are read off the run's frozen record. Pure.
 * @param step The step to file.
 * @param steps Every step of the run's workflow.
 * @param t The run's folders, absolute: its artifacts, the inbox, its inputs, its copies of its workflow folder and carried files, and
 * the folders of the runs it is handed; each optional one absent where the run has none.
 */
export const filedFolders = (
  step: StepSpec,
  steps: readonly StepSpec[],
  t: {
    runArtifacts: string;
    inbox: string;
    inputs?: string;
    workflowFiles?: string;
    carriedFiles?: string;
    runs?: readonly HandedRunFolders[];
  },
) => ({
  own: ownMounts(step, t.runArtifacts),
  handed: handedMounts(step, steps, t.runArtifacts),
  store: readsMounts(step, t.inbox),
  inputs: inputsMounts(step, steps, t.inputs),
  workflow: workflowMounts(step, t.workflowFiles),
  carried: workflowMounts(step, t.carriedFiles),
  runs: handedRunMounts(step, t.runs ?? []),
  runsFound: t.runs ?? [],
});

/**
 * A step's folders beyond its factory's, in the order they are filed: its own, the handed ones, the handed runs', the store's, the run's
 * inputs, then the run's copies of its workflow folder and of its carried files.
 */
const folders = (f: FiledFolders) => [
  ...(f.own ?? []),
  ...f.handed,
  ...(f.runs ?? []),
  ...f.store,
  ...f.inputs,
  ...(f.workflow ?? []),
  ...(f.carried ?? []),
];

/** Whether a step's harness reads the disk only through what it is filed: neither a remote agent nor one fenced by a sandbox. */
const local = (harness: string | undefined) => !isRemoteHarness(harness) && !sandboxed(harness ?? DEFAULT_HARNESS);

/**
 * The store's folders a step's `reads:` names, each read-only: the inbox (`inbox`, its absolute path) when it names it. It reads the
 * cards and writes none of them, whatever its fence. None on a harness fenced by a sandbox, which reads the disk already, nor on a remote
 * agent, filed no local field.
 * @param step The step to file: its harness and its `reads:`.
 * @param inbox The store's inbox folder, absolute.
 */
export const readsMounts = (step: Pick<StepSpec, 'harness' | 'reads'>, inbox: string) =>
  local(step.harness) && step.reads?.includes('inbox') ? [{ path: inbox, readOnly: true }] : [];

/**
 * The run's inputs folder (`dir`, its absolute path, undefined for a run given no input), read-only, for a step of a repository run: it
 * reads the files `nemia start --input` gave the run and writes none of them. None on a harness fenced by a sandbox, which reads the disk
 * already, nor on a remote agent, filed no local field, nor in a folder team (`isFolderTeam`), whose steps read the copy in their own
 * folder.
 * @param step The step to file: its harness.
 * @param steps Every step of the run's workflow, which says whether it is a folder team.
 * @param dir The run's inputs folder, absolute, or undefined for a run given no input.
 */
export const inputsMounts = (step: Pick<StepSpec, 'harness'>, steps: readonly Pick<StepSpec, 'place'>[], dir: string | undefined) =>
  dir !== undefined && local(step.harness) && !isFolderTeam(steps) ? [{ path: dir, readOnly: true }] : [];

/**
 * The folders of each run this one is handed (`found`), each read-only, for a step whatever steps it comes after: it reads another run's
 * work and writes none of it, and Read, Grep and Glob reach them. Only the folders found are mounted. None on a harness fenced by a
 * sandbox, which reads the disk already, nor on a remote agent, filed no local field; the default harness (no `harness:`) is fenced by
 * its mode (`local`, spelled out so its proof reads no declaration).
 * @param step The step to file: its harness.
 * @param found Each run this one is handed and its folders, as the pass found them on disk.
 * @public
 */
export const handedRunMounts: HandedRunMounts = (step, found) =>
  !isRemoteHarness(step.harness) && (step.harness === undefined || !sandboxed(step.harness))
    ? handedFolders(found).map((folder) => ({ path: folder, readOnly: true }))
    : [];

/**
 * The run's copy of its workflow folder (`dir`, its absolute path, undefined where the record names none), read-only, for a step whose
 * harness fences it by a permission mode: it reads the scripts and notes its run took and writes none of them, folder teams included,
 * whose sessions, held to their own folder, read no folder outside it but a mounted one. None on a harness fenced by a sandbox,
 * which reads the disk already, on a harness fenced by neither — a command, which is filed its own mounts
 * (`checkMountsOf`) — nor on a remote agent, filed no local field. Nor where the harness's permission rules cannot carry a character
 * of its path (`unruledIn`), as for the step's own files directory (`ownMounts`): the session is still told the folder (`WORKFLOW_FILES`).
 * @param step The step to file: its harness.
 * @param dir The run's copy of the folder to mount, absolute, or undefined where the record names none.
 */
export const workflowMounts = (step: Pick<StepSpec, 'harness'>, dir: string | undefined) => {
  const harness = step.harness ?? DEFAULT_HARNESS;
  return dir !== undefined && fenceReach(harness)?.by === 'mode' && unruledIn(harness, dir) === undefined
    ? [{ path: dir, readOnly: true }]
    : [];
};

/**
 * The MCP servers a step's sessions load, as a config holds them: the names its frozen agent gives (`StepAgent.mcp`), split against the
 * factory's record (`splitServers`) — a name the factory records rides the task's own `mcp`, as the servers themselves, and is left out
 * of `projectMcp`; the rest stay `projectMcp`, names of the checkout's `.mcp.json`.
 *
 * The factory comes first, and the name is *removed* from `projectMcp` rather than left on both: a name on both lists trips the
 * runtime's own "one would hide the other" refusal (`projectMcpRefusalOf`) and refuses the step instead of resolving it.
 *
 * A local server's arguments and environment have the step's own folders put in (`filledIn`), so no harness is asked to; `packages` are the
 * folders of the local servers named, which the system that runs the session gives it to read.
 *
 * None for a step with no agent, and no key at all for an agent frozen before it named any, whose sessions load the whole file as they
 * did.
 */
const serversOf = (step: Pick<StepSpec, 'agent'>, record: Readonly<Record<string, HandedServer>> | undefined, folders: RecordFolders) => {
  type Served = { projectMcp?: string[]; mcp?: Record<string, HandedServer['server']>; packages: readonly Beside[] };
  if (step.agent === undefined) return { projectMcp: [], packages: [] } satisfies Served as Served;
  if (step.agent.mcp === undefined) return { packages: [] } satisfies Served as Served;
  const { mcp, checkout } = splitServers(step.agent.mcp, record);
  const handed = Object.entries(mcp ?? {});
  return {
    projectMcp: checkout,
    ...(mcp === undefined ? {} : { mcp: Object.fromEntries(handed.map(([name, h]) => [name, filledServer(h.server, folders)])) }),
    packages: handed.flatMap(([, h]) => (h.folder === undefined ? [] : [{ path: h.folder, access: 'read' as const }])),
  } satisfies Served as Served;
};

/** `server` with the step's folders put in each argument and environment value of a local one; a remote one as it is. */
const filledServer = (server: HandedServer['server'], folders: RecordFolders) =>
  ('command' in server
    ? {
        ...server,
        ...(server.args && { args: server.args.map((arg) => filledIn(arg, folders)) }),
        ...(server.env && {
          env: Object.fromEntries(Object.entries(server.env).map(([name, value]) => [name, filledIn(value, folders)])),
        }),
      }
    : server) satisfies HandedServer['server'];

/** `mounts` as a config holds them: the key, or none for no folder. */
const mountsOf = (mounts: (Mount | BesideMount)[]) =>
  (mounts.length ? { mounts } : {}) satisfies { mounts?: (Mount | BesideMount)[] } as { mounts?: (Mount | BesideMount)[] };

/**
 * The model a try runs on: a fresh one on the model it asked for, or the step's; any other on the one its session was started on.
 * @param step The step, whose `model` a try runs on where it asked for none and its session says none.
 * @param record The step's record, whose tries say the model its session was started on; undefined for a step with none.
 * @param how How the try runs: fresh or continued, and the model it asked for.
 */
export const tryModel = (step: StepSpec, record: StepRecord | undefined, how: Pick<RetryHow, 'mode' | 'model'>) =>
  how.mode === 'fresh' ? (how.model ?? step.model) : sessionModel(step, record);
