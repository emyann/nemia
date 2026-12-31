/**
 * A step as the tick tells it (`toldOf`): the step its brief is composed for, the harness's own arguments it is filed with (`ownOf`), and
 * what its place says to it (`placeTold`); the files its last closeout lacked (`lacksTold`), and which files the steps before it named
 * are there (`foldersTold`); and what a pass named, found or thrown as its fault (`found`, `recordNamed`). And what one pass reads of a
 * run before it adopts or files anything (`readRun`): the engine's views of its tasks, the readers made of them, and the asks beside
 * it, through the Run door — the asks waiting, and every answer a person gave, waiting or consumed, which the steps after each are told.
 * A verb: it reads the run's rendered agent folder, the skills where a start of the run's folder finds them, and the run's place.
 */
import path from 'node:path';
import { Effect, Result } from 'effect';
import { ownArgsOf } from 'agent-runtime/vocabulary';
import { assess, refusedTold, type AssessRead } from './assess.ts';
import { standingReader, type PassStanding } from '../standing/standing.verb.ts';
import { askedStandings } from '../branches/branches.store.ts';
import { declarationOf, DEFAULT_HARNESS, isRemoteHarness } from '../harness/harness.ts';
import { asked, mcpServerOf, over, type ClaudeFlags, type CodexArgs, type Engine, type TaskView } from '../runtime-client.ts';
import {
  isRepositoryRun,
  lackedOf,
  refusedAsksOf,
  unhandedOf,
  type CloseoutAsked,
  type Run,
  type SaidBefore,
  type StepRecord,
  type StepStatus,
  type TaskPhase,
} from '../record/record.ts';
import type { Closeout } from '../closeout/index.ts';
import { filedFolders, readsMounts, startOf } from '../filed/filed.ts';
import { artifactFiles, filesHanded, holdsCloseout } from '../artifacts/artifacts.store.ts';
import { lackLines } from '../artifacts/artifacts.ts';
import type { RetryBriefing } from '../brief/index.ts';
import { budgetOf, type SpendOf } from '../status/status.ts';
import type { Retry, RetryAsk } from '../retry/index.ts';
import {
  checkKills,
  closeoutAsked,
  closeoutReader,
  exitVerdicts,
  harnessBlocked,
  heardIn,
  neverBegan,
  saidIn,
  spendReader,
  taskPhasesRead,
} from '../views/views.verb.ts';
import { phaseOfView } from '../views/views-words.ts';
import { saidByFactory } from '../say/say.ts';
import { RunId } from '../record/record.model.ts';
import { stepsOf } from '../steps/steps.verb.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { splitFrontmatter, type StepSpec } from '../step/step.ts';
import { refusedCallsOf } from '../keys/index.ts';
import { realRepoOf } from '../workspace/worktree.store.ts';
import { agentFilesAt, renderedIn } from '../agents/agents.store.ts';
import { placesOf } from '../folder/lookup.store.ts';
import { addedOf } from '../library/library.store.ts';
import { workflowBody, workflowDescription } from '../folder/folder.store.ts';
import type { JudgeTargets } from '../route/index.ts';
import { SkillDoor } from '../skills/skill-door.store.ts';
import { SkillName } from '../agents/agents.model.ts';
import { enabledSkillsOf, renderedFlags, rendersAgent, unrendered, type SkillAgain } from '../agents/agents.ts';
import { FOLDER_CONTRACT } from '../record/places.store.ts';
import type { Beside } from '../../contracts/beside-mounts.contract.ts';
import type { Place } from '../place/place.store.ts';
import type { PlaceSay } from '../place/place.ts';
import { composeBrief, remoteBrief } from '../brief/index.ts';
import { filesUnder, foldersIn, inputsDir, isDirectory } from '../record/record.store.ts';
import { artifactsDir } from '../store-files/paths.store.ts';
import { startFoundAt } from '../frozen/frozen.store.ts';
import { stepFilesAt } from '../record/places.store.ts';
import { DEFAULT_NAMESPACE } from '../factory/factory.ts';
import { factoryOrNone, FactoryDoor } from '../factory/door/factories.store.ts';
import { placedVolumes } from '../factory/volume/index.ts';
import { harnessFolderFor } from '../factory/harness-folder/harness-folder.ts';
import { FactoryName } from '../factory/factory.model.ts';
import { isLocalServer, type FactoryServer, type FactoryServers, type HandedServer } from '../factory/servers/index.ts';
import { secretsNamed } from '../factory/local-servers/index.ts';
import { engineSecretOf } from '../secret/secret.store.ts';
import { serverProgram } from '../factory/local-servers/install.store.ts';
import { addedServers } from '../library/library.verb.ts';
import { cardsViewed } from '../cards/cards.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { NeedsMemory, runNeeds } from '../needs/needs.verb.ts';
import { stepMeaningOf } from '../step-meaning/step-meaning.ts';

/**
 * A step as the tick tells it and files it: with its agent's instructions in Claude Code's prompt and its skills in a plugin, where
 * `nemia start` rendered them (`rendersAgent`, `renderedFlags`); a step it does not render — a codex step, a record that gives no agent —
 * is filed with no flags and told everything in its brief. Where the rendered folder is not there as its flags name it (`unrendered`,
 * `renderedIn`) — gone, or rendered under the plugin's former name — a flag naming a file that is not there would end the session at its
 * start, so its brief tells it its skills whole, read again through the Skill door from where a start of this run's folder finds them
 * (`skillsTold`), asked only of such a step. Bridged to
 * claude.ai, where anyone signed in can drive it, only when the step says `remote: true`, never by default: as Claude Code's own flag,
 * first among its others (`claude.remoteControl`). A codex step of a repository run is filed with its repository's real path as the
 * directory Codex's trust extends from (`codex.trustFrom`), so a `--repo` given through a symlink names what the operator's Codex config
 * lists; a folder run has no repository, and a step on another harness takes no Codex arguments, so either is filed with none, as is one
 * whose repository is no longer there to resolve (`realRepoOf`). And the skills its session is given, and no other (`enabledSkillsOf`),
 * off the step as it is told: one whose rendered folder is gone holds none, and is told them in its brief. All are the harness's own
 * arguments (`own`), which the first filing, a try and a round each spread into its `config`.
 */
export const toldOf = Effect.fnUntraced(function* (run: Run, step: StepSpec) {
  const home = yield* StoreRoot;
  const dir = agentFilesAt(home, run, step.name);
  const told: StepSpec =
    rendersAgent(step) && !renderedIn(dir, step) ? unrendered(step, step.agent?.skills?.length ? yield* skillsTold(step, run) : []) : step;
  return {
    step: told,
    own: { ...ownOf(told, renderedFlags(told, dir), () => realRepoOf(run)), enabledSkills: enabledSkillsOf(told) },
    servers: recordedServers(run.factory, home, yield* ownServersOf(run.factory)),
  } satisfies StepTold;
});

/**
 * The skills of `step`, each read again through the Skill door from where a start of `run`'s folder finds it (`SkillDoor.skills.found`):
 * its body, or why it could not be told — none found, refused, or a SKILL.md the door reads none of. The one read of a skill after a run
 * started, since the copy `nemia start` froze went with the folder; asked of the door, so a program given its memory tells what it holds.
 */
const skillsTold = Effect.fnUntraced(function* (step: StepSpec, run: Run) {
  const home = yield* StoreRoot;
  const door = (yield* SkillDoor).skills;
  const found = yield* door.found({
    dir: run.workflowDir,
    places: placesOf(
      home,
      run.repo,
      addedOf(home, run.factory ?? DEFAULT_NAMESPACE),
      placedVolumes(yield* Effect.orElseSucceed(factoryOrNone(run.factory), () => undefined)),
    ),
  });
  const told: SkillAgain[] = [];
  for (const name of step.agent?.skills ?? []) {
    const from = found.at.get(name);
    if (typeof from !== 'string') {
      told.push({ name, missing: from ? from.message : `no folder holds it in ${found.looked.join(', ')}.` });
      continue;
    }
    const read = yield* Effect.result(door.read(SkillName.read(path.basename(from)), path.dirname(from)));
    told.push(
      Result.isSuccess(read)
        ? skillAgainOf(name, from, read.success.text, read.success.error ?? 'it holds nothing')
        : skillAgainOf(name, from, '', read.failure.message),
    );
  }
  return told;
});

/** The skill `name` of the folder `from` as its brief tells it: the body of its SKILL.md's `text`, or why it could not be read. Pure. */
function skillAgainOf(name: string, from: string, text: string, why: string) {
  const file = path.join(from, 'SKILL.md');
  if (!text) return { name, missing: `${file} could not be read — ${why}.` };
  try {
    return { name, text: splitFrontmatter(`${name}/SKILL.md`, text).body };
  } catch (err) {
    return { name, missing: `${file} could not be read — ${err instanceof Error ? err.message : String(err)}.` };
  }
}

/**
 * The harness's own arguments a step is filed with (`toldOf`): what its harness's declaration makes of the neutral asks (`ownArgsOf`) —
 * trust the repository, at its real path, asked only of a step whose harness takes it; a remote control where the step says `remote:
 * true` — with the flags its agent rendered to spread over them. A remote control its harness has no word for is filed in the words of
 * the default harness's, which has one, so the runtime refuses it by its line at `nemia start` rather than the run dropping it. Pure but
 * for `repoOf`. A step that says `codeMode: true` is filed as its harness's own key of that name, which a harness with none
 * refuses at `nemia start`. What the step passes through (`passed`) and its `tracing: false` are filed as the declaration says: the
 * variables in the harness's own `env` or the task's, the flags under the harness's own key, as they were written.
 * @param step The step, read down to its harness and whether it asks for remote control, Code Mode or no tracing, and what it passes
 *   through.
 * @param rendered The flags its agent rendered, or undefined where it rendered none.
 * @param repoOf The real path of the run's repository, or undefined where it has none; asked only where the harness takes it.
 */
export const ownOf = (
  step: Pick<StepSpec, 'harness' | 'remote' | 'codeMode' | 'tracing' | 'passed'>,
  rendered: ClaudeFlags | undefined,
  repoOf: () => string | undefined,
) => {
  const declaration = declarationOf(step.harness);
  const remoteControl = step.remote === true;
  const unanswered = remoteControl && declaration?.asks?.remoteControl === undefined;
  const asked = {
    ...(unanswered ? ownArgsOf(declarationOf(DEFAULT_HARNESS), { remoteControl }) : {}),
    ...ownArgsOf(declaration, {
      trustRepository: repoOf,
      remoteControl,
      env: step.passed?.env,
      options: step.passed?.options,
      tracing: step.tracing,
    }),
  };
  const codeMode = step.codeMode === true ? ({ codeMode: true } as const) : undefined;
  const given = asked.claude === undefined && codeMode === undefined ? rendered : { ...asked.claude, ...codeMode, ...rendered };
  return { ...asked, claude: given };
};

/**
 * What a step's place says to it (`placeTold`): its commands (`say`), undefined for a folder run's step, its workspace contract
 * (`contract`), and, for a judge, what each workflow it routes to is for (`targets`).
 */
export type PlaceTold = {
  readonly say: PlaceSay | undefined;
  readonly contract: string;
  readonly targets?: JudgeTargets;
};

/**
 * A step as the tick tells it (`toldOf`): the step its brief is composed for, and the harness's own arguments it is filed with.
 */
export type StepTold = {
  readonly step: StepSpec;
  readonly own: { claude?: ClaudeFlags; codex?: CodexArgs; env?: Readonly<Record<string, string>>; enabledSkills: string[] | 'default' };
  readonly servers: ReturnType<typeof recordedServers>;
};

/** A step as a try files it (`toldOf`), with what its place says to it (`PlaceTold`). */
export type Told = StepTold & PlaceTold;

/**
 * For a judge (`route: judge`), what each workflow a node after it routes to says it is for: its page's description and body
 * (`WORKFLOW.md`), read from the folder beside the run's own workflow, where a team keeps its workflows. Empty for any other step,
 * and for a workflow with no description.
 * @param run The run, whose workflow folder's siblings are read.
 * @param steps The steps the run is judged by.
 * @param step The step asked of.
 */
export function workflowTargets(run: Run, steps: readonly StepSpec[], step: StepSpec) {
  if (step.route?.kind !== 'judge') return {};
  const named = steps.filter((s) => s.after.includes(step.name)).flatMap((s) => (s.workflow === undefined ? [] : [s.workflow]));
  return Object.fromEntries(
    named.flatMap((w) => {
      const dir = path.join(path.dirname(run.workflowDir), w);
      const description = workflowDescription(dir);
      return description ? [[w, { description, body: workflowBody(dir) }]] : [];
    }),
  );
}

/**
 * The words `place` gives the briefs of `run`'s steps: its commands (`say`) and its workspace contract (`contract`) for a repository run;
 * for a folder run no commands and the folder's contract (`FOLDER_CONTRACT`).
 * @param run The run's record.
 * @param place The run's place, whose declaration is read.
 */
export function placeWords(run: Run, place: Place) {
  return isRepositoryRun(run)
    ? { say: place.declared.say, contract: place.declared.contract }
    : { say: undefined, contract: FOLDER_CONTRACT };
}

/**
 * What `step` of `run`, among its `steps`, is told by `place` (`placeWords`), and, for a judge, what each workflow it routes to is for
 * (`workflowTargets`).
 * @param run The run.
 * @param steps The steps the run is judged by.
 * @param step The step told.
 * @param place The run's place, whose declaration says the words.
 */
export function placeTold(run: Run, steps: readonly StepSpec[], step: StepSpec, place: Place) {
  const targets = workflowTargets(run, steps, step);
  return {
    ...placeWords(run, place),
    ...(Object.keys(targets).length ? { targets } : {}),
  };
}

/**
 * The view of the inbox's cards a step of `run` that reads the inbox is filed with (`inboxViewed`): a folder of the run's own.
 * @param home The store's root folder.
 * @param run The run, by its id.
 */
export const inboxViewOf = (home: string, run: Pick<Run, 'id'>) =>
  path.join(path.dirname(path.dirname(artifactsDir(home, run, 'step'))), 'inbox');

/**
 * The inbox's cards written whole into the run's view of them (`inboxViewOf`, `cardsViewed`) where `step` is filed it as a mount — it
 * reads the inbox (`reads: inbox`) on a harness filed folders — and nothing done otherwise: asked as each try of a step is filed, so the
 * step reads the cards as they stand then.
 * @param home The store's root folder.
 * @param run The run, by its id.
 * @param step The step filed: its harness and its `reads:`.
 */
export const inboxViewed = (home: string, run: Pick<Run, 'id'>, step: Pick<StepSpec, 'harness' | 'reads'>) =>
  readsMounts(step, inboxViewOf(home, run)).length ? cardsViewed(inboxViewOf(home, run)) : Effect.void;

/**
 * The folders a step of `run` is filed from (`filedFolders`): the run's artifacts folder, the run's view of the inbox, the run's inputs
 * folder (`inputsDir`) only when its record names an input or a card, so a run given none is filed and told as before, the folders of
 * each run it is handed (`handedRunsAt`), and the copies of its workflow folder and of its carried files the step reads
 * (`stepFilesAt`), each only when the record names one. What a *brief* reads, which asks for no server; `filedAt` is what a filing
 * takes.
 * @param home The store's root folder.
 * @param run The run, read down to what names its folders.
 * @param step The step's name.
 */
const filedFoldersAt = (
  home: string,
  run: Pick<Run, 'id' | 'inputs' | 'cards' | 'context' | 'handedThrough' | 'workflowFiles' | 'carriedFiles' | 'stepFolders'>,
  step: string,
) => ({
  runArtifacts: path.dirname(artifactsDir(home, run, 'step')),
  inbox: inboxViewOf(home, run),
  ...(run.inputs?.length || run.cards?.length ? { inputs: inputsDir(home, run) } : {}),
  ...(run.context?.length ? { runs: handedRunsFor(home, run) } : {}),
  ...stepFilesAt(home, run, step),
});

/**
 * The folders of the runs `run` is handed and is handed through them (`handedRunsAt`): none for a run handed none.
 * @param home The store's root folder.
 * @param run The run, read down to its `context` and its `handedThrough`.
 */
export const handedRunsFor = (home: string, run: Pick<Run, 'context' | 'handedThrough'>) =>
  run.context?.length ? handedRunsAt(home, run.context, run.handedThrough ?? []) : [];

/**
 * The folders of each run a run is handed, as they are on disk now, read on every filing: the runs in `ids` (its `context`), then those it
 * is handed through them (`through`, its `handedThrough`). For each, its `artifacts/` and its `inputs/` in the store `home`, each only
 * where it is a directory, so a run forgotten since is mounted nothing, with the files in its `inputs/` and the step folders in its
 * `artifacts/`.
 */
const handedRunsAt = (home: string, ids: readonly string[], through: readonly { run: string; through: string }[]) =>
  [...[...new Set(ids)].map((id) => ({ id, through: undefined })), ...through.map((h) => ({ id: h.run, through: h.through }))]
    .filter((e, at, all) => all.findIndex((o) => o.id === e.id) === at)
    .map((e) => {
      const artifacts = path.dirname(artifactsDir(home, { id: e.id }, 'step'));
      const inputs = inputsDir(home, { id: e.id });
      const hasInputs = isDirectory(inputs);
      const hasArtifacts = isDirectory(artifacts);
      return {
        run: e.id,
        ...(e.through === undefined ? {} : { through: e.through }),
        ...(hasArtifacts ? { artifacts, stepFolders: foldersIn(artifacts) } : {}),
        ...(hasInputs ? { inputs, inputFiles: filesUnder(inputs) } : {}),
      };
    });

/**
 * What a step of `run` is filed with (`filedConfig`): its folders, the MCP servers the run's factory records (`servers`, as `toldOf` read
 * them), its workspace, and what the filing finds of the run's home where it froze one (`startFoundAt`). The root is a
 * parameter and has no default: a caller that passes none does not compile, so no filing reads a store nobody named
 * (`test/root-given.test.ts`).
 * @param run The run, read down to what names its folders and its factory.
 * @param step The name of the step filed.
 * @param home The store's root folder.
 * @param workspace The step's workspace, absolute.
 * @param servers The MCP servers the step is told (`StepTold.servers`).
 * @param beside What the run's place says the step's workspace needs besides itself (`besideOf`).
 *
 * The filing's `harnessFolderFor` is the harness folder of the run's named factory for a harness (`harnessFolderFor`), none for the
 * default factory.
 */
export const filedAt = (
  run: Pick<
    Run,
    | 'id'
    | 'inputs'
    | 'cards'
    | 'context'
    | 'handedThrough'
    | 'factory'
    | 'workflowFiles'
    | 'carriedFiles'
    | 'stepFolders'
    | 'frozenHome'
    | 'homeFiles'
    | 'mounts'
    | 'volumes'
  >,
  step: string,
  home: string,
  workspace: string,
  servers: StepTold['servers'],
  beside: readonly Beside[],
) => ({
  ...filedFoldersAt(home, run, step),
  servers,
  workspace,
  beside,
  harnessFolderFor: (harness: string) => harnessFolderFor(home, run.factory, harness),
  ...startFoundAt(home, run, workspace),
});

/**
 * The folder a step's session starts in (`startOf`): the run's factory's home, kept in the store (`runHomeAt`), where it froze
 * one and the step's harness adds
 * its workspace beside it, else its workspace, as before homes were.
 * @param step The step filed.
 * @param run The run: its frozen home, its mounts and its volumes.
 * @param home The store's root.
 * @param workspace The step's workspace, absolute.
 */
export const sessionCwd = (
  step: StepSpec,
  run: Pick<Run, 'id' | 'frozenHome' | 'homeFiles' | 'mounts' | 'volumes'>,
  home: string,
  workspace: string,
) => startOf(step, workspace, startFoundAt(home, run, workspace).start).cwd;

/**
 * The MCP servers the factory `factory` records, beside the library's it has added (its own winning a name), each through `mcpServerOf` —
 * the runtime's one producer of the bytes a harness sees, applied here and nowhere else on this road, so a session is handed the spelling
 * a state read was handed and finds the sign-in filed under it. `{}` for a factory that records none — and `{}`, silently here, for a
 * record that does not read: this is spread into every filing, and a throw would be a defect that stops the whole pass over one bad file.
 * The pass refuses the step itself and says why (`fileReady`), where a note can carry the file and the command to type, and `nemia get
 * mcpservers -n <factory>` refuses it loudly to the person who asks.
 * @param factory The run's factory, or undefined for the default one.
 * @param home The store's root.
 * @param own The factory's own servers record.
 */
export const recordedServers = (factory: string | undefined, home: string, own: FactoryServers) => {
  try {
    const record = { ...addedServers(home, factory ?? DEFAULT_NAMESPACE), ...own };
    return Object.fromEntries(
      Object.entries(record).map(([name, server]) => [name, handedServer(home, factory ?? DEFAULT_NAMESPACE, server)]),
    );
  } catch {
    return {};
  }
};

/**
 * One recorded server as a filing is handed it: a local one by the program its installed package starts, with the folder it is kept in. One
 * not installed is handed the folder itself, which starts nothing: a pass
 * holds the step before it comes to that (`servers-ready.verb.ts`). A variable that names a key of a Secret of `factory` is handed as the
 * name the engine asks its value by, never the value, since what is filed is journalled.
 */
const handedServer = (home: string, factory: string, server: FactoryServer) => {
  if (!isLocalServer(server)) return { server: mcpServerOf(server) } satisfies HandedServer;
  const found = serverProgram(home, server);
  const command = found.program ?? found.folder;
  const { type, args, env } = server;
  const plain = Object.entries(env ?? {}).flatMap(([as, value]) => (typeof value === 'string' ? [[as, value] as const] : []));
  const secrets = secretsNamed(env).map((named) => [named.as, engineSecretOf(factory, named)] as const);
  return {
    server: mcpServerOf({
      type,
      command,
      ...(args && { args: [...args] }),
      ...(env && { env: Object.fromEntries(plain) }),
      ...(secrets.length > 0 && { secretEnv: Object.fromEntries(secrets) }),
    }),
    folder: found.folder,
  } satisfies HandedServer;
};

/**
 * The factory's own servers record (`FactoryDoor`'s `servers.read`): `{}` for a factory with none, and `{}` for a record that does not
 * read, as `recordedServers` is said.
 * @param factory The run's factory, or undefined for the default one.
 */
const ownServersOf = Effect.fnUntraced(function* (factory: string | undefined) {
  const door = yield* FactoryDoor;
  return yield* Effect.orElseSucceed(door.servers.read(FactoryName.read(factory ?? DEFAULT_NAMESPACE)), () => ({}));
});

/**
 * What `step` of `run`, not yet filed, would be told now from `steps` (`composeBrief`), with what its place says to it (`placeTold`):
 * what the board shows of a step to come; a step on a remote agent is told its remote brief (`remoteBrief`), which names no
 * place.
 * @param step The step to come.
 * @param run The run.
 * @param steps The steps the run is judged by.
 * @param place The run's place.
 */
export function briefNow(step: StepSpec, run: Run, steps: readonly StepSpec[], place: Place) {
  if (isRemoteHarness(step.harness)) return remoteBrief(step, run, steps);
  const told = placeTold(run, steps, step, place);
  const none = [undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined] as const;
  return composeBrief(step, run, steps, ...none, told);
}

/**
 * The files the closeout of the try that ended named that the run did not have (`lackedOf`), as its next try is told them: a line each,
 * with a near name off what the step's files directory holds now (`lackLines`). Nothing for a try that lacked none.
 * @param home The store's root folder.
 * @param run The run.
 * @param name The step's name.
 * @param record The step's record, whose ended try's closeout is read.
 */
export const lacksTold = (home: string, run: Run, name: string, record: StepRecord) => {
  const lacked = lackedOf(record);
  if (!lacked.length) return {};
  const there = artifactFiles(home, run, name).map((file) => file.path);
  return { lacks: lackLines(lacked, artifactsDir(home, run, name), there) };
};

/**
 * The folders a step is filed with and its brief names (`filedFolders`), those a step before it handed over that hold its
 * `closeout.json` (`holdsCloseout`), which the brief sends the step to, and for each other, which of the files that step's closeout named
 * are there now (`filesHanded`): the brief lists those, and hands on no name with no file.
 * @param home The store's root folder.
 * @param run The run.
 * @param reads The steps the run is judged by, and the closeout each step signed off with, by its name.
 * @param step The step filed.
 */
export const foldersTold = (
  home: string,
  run: Run,
  reads: { steps: readonly StepSpec[]; signedOff: (step: string) => Closeout | undefined },
  step: StepSpec,
) => {
  const folders = filedFolders(step, reads.steps, filedFoldersAt(home, run, step.name));
  const closeouts = folders.handed.filter((m) => holdsCloseout(home, run, path.basename(m.path))).map((m) => m.path);
  const named = folders.handed
    .filter((m) => !closeouts.includes(m.path))
    .map((m) => {
      const from = path.basename(m.path);
      return [m.path, filesHanded(home, run, from, reads.signedOff(from))] as const;
    });
  return { ...folders, named: Object.fromEntries(named), closeouts };
};

/** What a try's telling reads of its pass (`Filing`): the run, and what the pass read of its steps, tasks and closeouts. */
type TriedReads = {
  run: Run;
  reads: {
    steps: readonly StepSpec[];
    views: ReadonlyMap<string, TaskView>;
    phaseOf: (taskId: string) => TaskPhase;
    signedOff: (step: string) => Closeout | undefined;
    asked: (taskId: string) => CloseoutAsked;
    spendOf: SpendOf;
  };
};

/**
 * What a pass read and named (`what`), found: one it does not have is thrown, naming it, as a fault of the pass.
 * @param value What the pass read, or undefined where it has none.
 * @param what What it is, as the thrown words name it.
 */
export const found = <T>(value: T | undefined, what: string) => {
  if (value === undefined) throw new Error(`the pass named ${what}, which it does not have: report it as a defect of the tick`);
  return value;
};

/**
 * The run's record of the step of this name, which the pass named: one the run has none of is thrown (`found`).
 * @param run The run.
 * @param name The step's name.
 */
export const recordNamed = (run: Run, name: string) => found(run.steps[name], `the record of step ${name} of run ${run.id}`);

/**
 * The task of the session a try stops first (`Retry.stopFirst`), which runs: a step with none on the record is thrown (`found`).
 * @param run The run.
 * @param name The step's name.
 */
export const taskToStop = (run: Run, name: string) =>
  found(recordNamed(run, name).taskId ?? undefined, `a task of step ${name} of run ${run.id}`);

/**
 * The step of this name, which the pass's assessment named: one the pass did not read is thrown (`found`).
 * @param f What the pass read: the run and its steps.
 * @param name The step's name.
 */
export const stepNamed = (f: TriedReads, name: string) =>
  found(
    f.reads.steps.find((s) => s.name === name),
    `the step ${name}`,
  );

/**
 * What was said to the step and read by no session of it, in the order said: the words kept for each try just behind the one being filed
 * whose session never began (`neverBegan`), walked back to the first try that began, and, where none did, those kept before the step was
 * filed (the run's `saidBefore`). What its factory told it of its rules is left out: the try's own prompt holds them. An earlier try's
 * task is read off the engine only while every try after it never began. Fails with what the engine refuses of a read.
 * @param e The engine.
 * @param f What the pass read: the run and the engine's views of its tasks.
 * @param name The step's name.
 * @param record The step's record before the try.
 */
export const unheardFor = Effect.fn('unheardFor')(function* (e: Engine, f: TriedReads, name: string, record: StepRecord) {
  const behind = [record.taskId, ...(record.tries ?? []).map((t) => t.taskId).reverse()].filter((id) => id !== null);
  const kept: SaidBefore[] = [];
  for (const taskId of behind) {
    const view = f.reads.views.get(taskId) ?? (yield* asked('view', e.view(taskId)));
    if (!neverBegan(view)) return kept;
    const said = saidIn(view).filter((s) => !saidByFactory(s));
    kept.unshift(...said.map(({ at, text, by }) => ({ at, text, ...(by === undefined ? {} : { by }) })));
  }
  return [...(f.run.saidBefore?.[name] ?? []), ...kept];
});

/**
 * What a local try's brief is told of its try (`RetryBriefing`): how it came and on whose word, the session it continues and what was said
 * to it, how the try before it ended, what its check refused and what was denied it.
 * @param home The store's root folder.
 * @param f What the pass read: the run, its steps and the engine's views of its tasks.
 * @param r The try filed.
 * @param record The step's record before the try.
 * @param t How the try before it ended (`status`), the session it continues (`resumeFrom`), what its check refused, and what was
 * said to the step that no session read (`unheard`, `unheardFor`).
 */
export const tryTold = (
  home: string,
  f: TriedReads,
  r: Retry,
  record: StepRecord,
  t: Pick<RetryBriefing, 'refusal' | 'refusals' | 'unheard'> & { status: StepStatus; resumeFrom: string | undefined },
) => ({
  try: r.try,
  by: r.by,
  mode: r.mode,
  ...(r.model ? { model: r.model } : {}),
  ...(r.message !== undefined ? { message: r.message } : {}),
  ...(r.budget !== undefined ? { budget: r.budget } : {}),
  ...(r.pastCap ? { pastCap: true as const } : {}),
  resumed: Boolean(t.resumeFrom),
  ...(t.resumeFrom ? { said: heardIn(record.taskId === null ? undefined : f.reads.views.get(record.taskId)) } : {}),
  ...(t.unheard?.length ? { unheard: t.unheard } : {}),
  status: t.status,
  ...(t.refusal ? { refusal: t.refusal } : {}),
  ...(t.refusals ? { refusals: t.refusals } : {}),
  ...(stepMeaningOf(t.status).deniedACall
    ? { refusedCalls: refusedCallsOf(record.taskId === null ? undefined : f.reads.spendOf(record.taskId)) }
    : {}),
  ...(stepMeaningOf(t.status).closeoutRefused ? lacksTold(home, f.run, r.step, record) : {}),
  ...(stepMeaningOf(t.status).closeoutRefused
    ? refusedTold(stepNamed(f, r.step), f.reads.signedOff(r.step), f.reads.steps, [...refusedAsksOf(record), ...unhandedOf(record)])
    : {}),
});

/**
 * Whether any step of this run has a cap in force on it (`budgetOf`: its `budget:`, or the last a person raised it to) — read off the
 * record, with nothing asked of the engine. What the tick's pass reads the earlier tries for (`taskPhases`): with no cap anywhere, what
 * they cost is a number nothing in the pass looks at, and a step answered without limit would grow that read for ever.
 */
const underBudget = (steps: readonly StepSpec[], run: Run) => steps.some((s) => budgetOf(s, run) !== undefined);

/**
 * The readers a run is judged by, made once of the engine's views of its tasks: each task's phase, how each step signed off, whether a
 * task was asked its closeout, each step's check's exit, whether a session is blocked by its harness, and what each task cost. Pure: the
 * one place they are made, so the pass, the verbs and the screens read a run through the same ones.
 * @param views The engine's view of each task of the run, by task id.
 * @param run The run.
 * @param steps The steps the run is judged by.
 */
export const readersOf = (views: ReadonlyMap<string, TaskView>, run: Run, steps: readonly StepSpec[]) => ({
  phaseOf: (taskId: string) => phaseOfView(views.get(taskId)),
  signedOff: closeoutReader(views, run, steps),
  asked: closeoutAsked(views),
  verdictOf: exitVerdicts(views, run, steps),
  checkKillOf: checkKills(views, run, steps),
  sessionBlocked: harnessBlocked(views),
  spendOf: spendReader(views),
});

/** How a caller of `readRun` reads beside the pass: the steps or views it read already, and which earlier tries it views. */
export type RunReadHow = {
  readonly steps?: StepSpec[];
  readonly views?: Map<string, TaskView>;
  /**
   * Which earlier tries are viewed: `every` (a verb, whose cost and timeline read them all) or `budgeted`, only where a step has a cap in
   * force (`underBudget`), as the tick's pass reads them. Left out, `every`.
   */
  readonly earlierTries?: 'every' | 'budgeted';
};

/**
 * The one read of a run (`RunRead`) every reader of it judges it by — the tick's pass, every verb, `nemia get runs`, the api's listing
 * and the run object: its frozen steps, the engine's views of its tasks and the readers made of them (`readersOf`), and a person's asks,
 * through the Run door; and its needs — of a run that has filed nothing, its workflow's, its place's and those of the harnesses its frozen
 * steps run on; of any run, the machine's wall — as this process's memory of them reads them (`runNeeds`, `NeedsMemory`), none where it
 * keeps none. Where the result branches stand is a
 * caller's to add, read where it reads it (`standings`): left as none here. With it, the notes the
 * asks' read said (`askNotes`).
 */
export const readRun = Effect.fnUntraced(function* (e: Engine, run: Run, how: RunReadHow = {}) {
  const steps = how.steps ?? (yield* stepsOf(run));
  const earlierTries = how.earlierTries === 'budgeted' ? underBudget(steps, run) : true;
  const views = how.views ?? (yield* taskPhasesRead(run, { earlierTries }).pipe(over(e))).views;
  const door = yield* RunDoor;
  const { asks, rounds: roundAsks, notes: askNotes } = yield* door.asks.read(RunId.read(run.id));
  const answers = yield* door.asks.answers(RunId.read(run.id));
  const needs = yield* runNeeds(yield* NeedsMemory, run, steps, e);
  const read: RunRead = {
    run,
    steps,
    views,
    ...readersOf(views, run, steps),
    asks,
    roundAsks,
    answers,
    standings: [],
    ...(needs.length ? { needs } : {}),
  };
  return { read, askNotes };
});

/**
 * `read` with where its result branches stand, as `standing` read them (`askedStandings` over `standingReader`: no process, a branch no
 * pass read is unread): what says a finished run with no gated ending is one nobody has decided. Read only of the branches the judgement
 * and `nemia decide` read too (`branchesAsked`), none of a run still going or called off; none where no standing is given.
 * @param read The pass's read of the run.
 * @param standing The pass's reading of the branches, or undefined where none is given.
 */
export const withStandings = <R extends AssessRead>(read: R, standing: PassStanding | undefined) => {
  if (!standing) return read;
  const { status } = assess(read);
  if (status === 'running' || status === 'cancelled') return read;
  return { ...read, standings: askedStandings(read.run, read.steps, status, standingReader(standing)) };
};

/**
 * One read of a run (`readRun`): what `assess` reads (`AssessRead`), and what a filing reads besides — the engine's views themselves and
 * every answer a person gave. One for the pass: every phase of it reads the same.
 */
export type RunRead = AssessRead & {
  readonly steps: StepSpec[];
  readonly views: Map<string, TaskView>;
  /** Every answer a person gave with `nemia retry --message` on the run, waiting or consumed: what the steps after each are handed. */
  readonly answers: readonly RetryAsk[];
};
