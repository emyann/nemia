/**
 * Resolving a run's kinds now, and the person's ask to take the new ones.
 *
 * `pinsOf` reads the four kinds a run resolves — its workflow folder, each step's agent, each skill those agents are given, and its
 * factory's rules — digests each as the package already digests it, numbers each at the definition's revision in the run's namespace
 * (the definition index's, swept first where the pass pins) and answers with the run's pins. `resolvedNow` does that for a run that has
 * filed nothing, reading the folder again so an edit made while the run waited reaches its first step;
 * `refreshedNow` does it for a run that has filed, keeping the steps and links it already names — on a person's ask (every step's
 * content), or where the run's factory follows revisions (`revisions: follow`) and a filing is due (`followPass`: the steps that file take
 * it). `refreshRun` is
 * `nemia refresh <run>`: it writes a person's ask that the next pass re-pins on. `driftNow` is what the run's next filing would take,
 * against its pins, read and numbered without a write: the board's band, and, for a pinned run, the feed's `revisions behind`
 * (`behindNow`).
 *
 * A verb: it gathers digests from four stores, which only a verb may do (`VERB` in `test/boundary.test.ts`).
 */
import { withModels } from '../start/index.ts';
import { StoreRoot } from '../config/root.store.ts';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { Cache, Cause, Effect } from 'effect';
import { AGENTS_FOLDER, type StepSpec } from '../step/step.ts';
import { stepSetRefusal, unallowedRefusal } from '../workflow/index.ts';
import { lookupRoots, type Places } from '../skills/read.store.ts';
import { placesOf } from '../folder/lookup.store.ts';
import { agentFilesOf } from '../agents/agents.store.ts';
import { carriedFilesOf, FrozenDoor } from '../frozen/frozen.store.ts';
import { workflowFilesDigest, workflowFilesOf } from '../frozen/files.store.ts';
import { stepsFilesOf } from '../frozen/steps.store.ts';
import { rulesFilesOf } from '../frozen/rules.store.ts';
import { isDirectory } from '../record/record.store.ts';
import { workflowVersion } from '../folder/version.store.ts';
import { AgentDoor } from '../agents/agent-door.store.ts';
import { SkillDoor } from '../skills/skill-door.store.ts';
import { WorkflowDoor } from '../workflows/workflows.store.ts';
import { WorkflowDir } from '../folder/folder.model.ts';
import { AgentName, SkillName } from '../agents/agents.model.ts';
import type { Refusal } from '../refusal/refusal.ts';
import { factoryFills, rulesNow, rulesVersion } from '../factory/rules/rules.store.ts';
import { revisionsOf, type Factory } from '../factory/factory.ts';
import { factoryOrNone } from '../factory/door/factories.store.ts';
import { placedVolumes } from '../factory/volume/index.ts';
import { runNamespace } from '../run-list/index.ts';
import { within, withinEffect } from '../meter/tally.store.ts';
import { stepsOf } from '../steps/steps.verb.ts';
import { hasStarted } from '../wait/wait.ts';
import { Conflict } from '../refusal/refusal.ts';
import type { SkillsFound } from '../agents/agents.ts';
import { setAside, type Run, type Spent, type StepRecord } from '../record/record.ts';
import { repoAllows, untrustedSaid, type Allows } from '../trust/allows.verb.ts';
import { definitionRevisionsNow, definitionsSwept } from '../definition-index/definition-index.store.ts';
import type { FrozenFolders } from '../../contracts/step-folders.contract.ts';
import {
  foldersKept,
  followedSteps,
  gatesKept,
  kindsDrift,
  stepsDrift,
  takenOnFollow,
  type Drift,
  type KindName,
  type Pin,
} from './revisions.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { secretsKeptIn } from '../secret/workflow-kept.store.ts';
import { RunId } from '../record/record.model.ts';
import { firstPiece } from '../piece/piece.ts';

/**
 * What a run resolved on a pass: the steps it now holds, the names of those that took the folder's copy, every other being kept as the run
 * froze it, and the revision of each kind they were read at.
 */
export type Resolved = { steps: StepSpec[]; taken: readonly string[]; pins: Pin[] };

/** Why a pass took nothing of the world and the run keeps what it froze, in one line, for the note the pass says. */
export type Kept = { kept: string };

/** A refusal's or an error's first line, which is what a note on the feed has room for. */
const firstLine = (said: string) => firstPiece(said, '\n');

/** The name a workflow folder is known by, within its kind: the folder's own, as a factory attaches it. */
const workflowName = (dir: string) => path.basename(path.resolve(dir));

/**
 * The run's workflow folder read now through the Workflow door, with its factory's hires and rules filled in as `nemia start` filled
 * them (`factoryFills`), and its settings as the run started with them (a run keeps its values: a setting is filled in when the workflow
 * loads, never while a run moves). The folder is the run's stored record's, which names it as it was resolved at the start.
 *
 * Lenient where `nemia start` refuses: a folder whose factory no longer attaches the workflow, or whose rules file has stopped reading, is
 * loaded with what reads, since nothing is being started here — a run that has already frozen a workflow keeps it, and this is only read to
 * see whether the content moved. A folder that does not load at all fails, and its caller keeps the freeze; so does one that names a
 * Secret where a branch may write it (`secretsKeptIn`), which `nemia start` refuses too.
 */
const stepsNow = (
  home: string,
  run: Pick<Run, 'workflowDir' | 'repo' | 'factory' | 'settings'>,
  places: Places,
  factory: Factory | undefined,
) =>
  Effect.gen(function* () {
    const fills = factory
      ? factoryFills(home, run.settings === undefined ? factory : { ...factory, settings: run.settings }, workflowName(run.workflowDir))
          .fills
      : undefined;
    const steps = yield* (yield* WorkflowDoor).workflows.read(WorkflowDir.read(run.workflowDir), places, fills);
    return yield* secretsKeptIn(factory, run.workflowDir, steps);
  });

/** The agents and skills `steps` name, each once, in the order the steps run. */
function kindsIn(run: Pick<Run, 'workflowDir' | 'factory'>, steps: readonly StepSpec[]) {
  const named: KindName[] = [{ kind: 'workflow', name: workflowName(run.workflowDir) }];
  for (const step of steps) {
    const agent = step.agent;
    if (!agent) continue;
    named.push({ kind: 'agent', name: agent.name });
    for (const skill of agent.skills ?? []) named.push({ kind: 'skill', name: skill });
  }
  named.push({ kind: 'rules', name: runNamespace(run.factory) });
  return named.filter((k, i) => named.findIndex((o) => o.kind === k.kind && o.name === k.name) === i);
}

/**
 * The digest of one kind and name as the package already takes it, read through the doors: a workflow folder's files, agents and added
 * skills (`workflowVersion`), an agent's file and its skills, counted as found beside the workflow (the Agent door's `there`), a skill's
 * folder (the Skill door's `there`), a factory's rules (`rulesVersion`). Null for a kind that is not there — an agent no root holds, a
 * skill folder no skill is in, a factory with no rules — which is pinned at no revision and left out of the run's pins.
 */
const digestFor = (
  home: string,
  of: KindName,
  run: Pick<Run, 'workflowDir' | 'factory'>,
  places: Places,
  factory: Factory | undefined,
  found: SkillsFound,
) =>
  Effect.gen(function* () {
    if (of.kind === 'workflow') return yield* workflowVersion(run.workflowDir, places);
    if (of.kind === 'rules') return factory ? rulesVersion(home, factory) : null;
    if (of.kind === 'skill') {
      const at = found.at.get(of.name);
      if (typeof at !== 'string') return null;
      const there = yield* (yield* SkillDoor).skills.there(SkillName.read(path.basename(at)), path.dirname(at));
      return there.kind === 'held' ? there.version : null;
    }
    const agents = yield* AgentDoor;
    for (const root of lookupRoots(run.workflowDir, places)) {
      const there = yield* agents.agents.there(AgentName.read(of.name), { dir: path.join(root, AGENTS_FOLDER), skills: found });
      if (there.kind === 'held') return there.version;
    }
    return null;
  });

/** A folder's run, as every memo of a pass's reader is keyed on it: the folder, the repository it looks beside, and its factory. */
type FolderRun = Pick<Run, 'workflowDir' | 'repo' | 'factory'>;

/**
 * `f` read once for each `key`, its outcome kept — a throw included, kept and thrown again — and each read of the world charged to the
 * `revisions` phase while a pass is metered (`within`): the memo of the pass's synchronous reads, the factory, the allow rules and the
 * index's numbers, whose stores are not yet behind a door this reader yields. The reads through a door are `Cache`s (`passRevisions`). A
 * key is exactly what its `f` reads, so a memo never answers for a world it did not read; `key` is given the same arguments as `f`, and
 * may take fewer than it, leaving out those `f` does not read by (a stamp).
 */
function once<A extends unknown[], T>(f: (...args: A) => T, key: (...args: A) => string) {
  const held = new Map<string, { value: T } | { thrown: unknown }>();
  return (...args: A) => {
    const k = key(...args);
    let had = held.get(k);
    if (!had) {
      try {
        had = { value: within('revisions', () => f(...args)) };
      } catch (err) {
        had = { thrown: err };
      }
      held.set(k, had);
    }
    if ('thrown' in had) throw had.thrown;
    return had.value;
  };
}

/**
 * What one pass reads once for every run whose kinds it resolves: the factory a run is in, that factory's rules, its workflow folder
 * loaded, the skills found beside that folder (the Skill door's `found`), the allow rules that folder's repository grants a session, the
 * digest of one kind and name (through the Agent, Skill and Workflow doors), and the definitions' revisions — read after one sweep of the
 * index (`revision`), or only read (`looked`), which writes nothing. Ten runs waiting on one folder read and digest that folder once a
 * pass between them, not ten times, and the reads are charged to the `revisions` phase.
 *
 * It shares a read of the world, never a judgement: what stays per run is judged per run —
 * `refreshedNow`'s intersection with the step set the run already names, the `rules` kind named by the run's own factory, and the steps
 * each run is handed, which are its own copy. A read that fails is kept as the failure it was (a `Cache` keeps the `Exit`), so a folder
 * that has stopped reading costs one read a pass and every run on it still says `unread` for itself.
 *
 * Made by the pass and dropped with it (`PassRead`): nothing is carried between passes, and a one-off verb that is handed none reads the
 * world for itself.
 */
export type PassRevisions = {
  readonly factory: (run: Pick<Run, 'factory'>) => Effect.Effect<Factory | undefined, Refusal>;
  /** The rules of the run's factory as their file reads now (`rulesNow`), or null where it, or the factory, does not read. */
  readonly rules: (run: Pick<Run, 'factory'>) => Effect.Effect<string | null>;
  readonly skills: (run: FolderRun) => Effect.Effect<SkillsFound, Refusal>;
  readonly steps: (run: FolderRun) => Effect.Effect<StepSpec[], Refusal>;
  readonly allows: (run: FolderRun) => Allows;
  readonly digest: (of: KindName, run: FolderRun) => Effect.Effect<string | null, Refusal>;
  readonly revision: Numbering;
  readonly looked: Numbering;
};

/**
 * How a kind is given its number: the revision of its definition in the run's namespace, read after a sweep of the index (`revision`) or
 * as it stands (`looked`).
 */
type Numbering = (of: KindName, run: FolderRun) => Effect.Effect<number, Refusal>;

/** As many keys as one pass's `Cache` holds: more than a pass can name, so nothing a pass read is let go before the pass is. */
const PASS_KEYS = Number.MAX_SAFE_INTEGER;

/** The run a folder's key names (`where`, JSON), read back for the lookup: the folder, its repository and its factory. */
const runOfKey = (key: string) => {
  const [workflowDir, repo, factory] = JSON.parse(key) as [string, string | null, string | null];
  return { workflowDir, ...(repo !== null && { repo }), ...(factory !== null && { factory }) };
};

/**
 * A pass's reader of a factory's rules (`PassRevisions.rules`), each factory's file read once.
 * @param factory The pass's reader of a run's factory.
 */
const rulesRead = (home: string, factory: PassRevisions['factory']) =>
  Effect.map(
    Cache.make({
      capacity: PASS_KEYS,
      lookup: (name: string) =>
        factory({ factory: name }).pipe(
          Effect.map((owner) => (owner === undefined ? null : within('revisions', () => rulesNow(home, owner)))),
          Effect.orElseSucceed(() => null),
        ),
    }),
    (read) => (run: Pick<Run, 'factory'>) => Cache.get(read, runNamespace(run.factory)),
  );

/**
 * A pass's one reader of what a resolve reads (`PassRevisions`), holding nothing yet: a program, since each read through a door is a
 * `Cache` of that pass, keyed by what it reads and holding the `Exit`, so a concurrent miss waits on the one lookup and a failure is kept.
 */
export const passRevisions = Effect.fn('passRevisions')(function* () {
  const home = yield* StoreRoot;
  const where = (run: FolderRun) => [
    path.resolve(run.workflowDir),
    run.repo === undefined ? null : path.resolve(run.repo),
    run.factory ?? null,
  ];
  const factoryCache = yield* Cache.make({
    capacity: PASS_KEYS,
    lookup: (name: string) => withinEffect('revisions', factoryOrNone(name)),
  });
  const factory = (run: Pick<Run, 'factory'>) => Cache.get(factoryCache, runNamespace(run.factory));
  const rules = yield* rulesRead(home, factory);
  const skillsCache = yield* Cache.make({
    capacity: PASS_KEYS,
    lookup: (key: string) =>
      Effect.gen(function* () {
        const [dir, repo, named] = JSON.parse(key) as [string, string | null, string | null];
        const owner = yield* Cache.get(factoryCache, runNamespace(named ?? undefined));
        return yield* (yield* SkillDoor).skills.found({
          dir,
          places: placesOf(home, repo ?? undefined, undefined, placedVolumes(owner)),
        });
      }).pipe((read) => withinEffect('revisions', read)),
  });
  const skills = (run: FolderRun) => Cache.get(skillsCache, JSON.stringify(where(run)));
  const stepsCache = yield* Cache.make({
    capacity: PASS_KEYS,
    lookup: (key: string) => {
      const run = runOfKey(key);
      return Effect.flatMap(factory(run), (named) =>
        stepsNow(home, run, placesOf(home, run.repo, undefined, placedVolumes(named)), named),
      ).pipe((read) => withinEffect('revisions', read));
    },
  });
  const steps = (run: FolderRun) => Cache.get(stepsCache, JSON.stringify(where(run)));
  const allows = once(
    (run: FolderRun) => repoAllows(run.repo, run.factory, home),
    (run) => JSON.stringify(where(run).slice(1)),
  );
  const digestCache = yield* Cache.make({
    capacity: PASS_KEYS,
    lookup: (key: string) => {
      const [kind, name, ...rest] = JSON.parse(key) as [KindName['kind'], string, ...Array<string | null>];
      const run = runOfKey(JSON.stringify(rest));
      return Effect.gen(function* () {
        const owner = yield* factory(run);
        return yield* digestFor(
          home,
          { kind, name },
          run,
          placesOf(home, run.repo, undefined, placedVolumes(owner)),
          owner,
          yield* skills(run),
        );
      }).pipe((read) => withinEffect('revisions', read));
    },
  });
  const digest = (of: KindName, run: FolderRun) => Cache.get(digestCache, JSON.stringify([of.kind, of.name, ...where(run)]));
  const tables = yield* Cache.make({
    capacity: 2,
    lookup: (swept: boolean) =>
      withinEffect(
        'revisions',
        Effect.gen(function* () {
          if (swept) yield* definitionsSwept();
          return yield* definitionRevisionsNow(true);
        }),
      ),
  });
  const numbered = (swept: boolean) =>
    ((of, run) =>
      Effect.map(Cache.get(tables, swept), (table) =>
        of.kind === 'rules'
          ? table.words(of.name)
          : table.of(of.kind === 'workflow' ? 'Workflow' : of.kind === 'agent' ? 'Agent' : 'Skill', runNamespace(run.factory), of.name),
      )) satisfies Numbering;
  return { factory, rules, skills, steps, allows, digest, revision: numbered(true), looked: numbered(false) } satisfies PassRevisions;
});

/** The pass's reader `read` where one was handed, else one made for this call alone. */
const readOr = (read: PassRevisions | undefined) => (read ? Effect.succeed(read) : passRevisions());

/**
 * The pins of `steps` as the world holds them now, each given its revision by `number`: after a sweep of the index
 * (`read.revision`, the default), or as it stands (`read.looked`). A kind that is not there is left out: a pin says what was resolved, and
 * nothing was.
 */
export const pinsOf = Effect.fn('pinsOf')(function* (
  run: FolderRun,
  steps: readonly StepSpec[],
  given?: PassRevisions,
  numbering?: Numbering,
) {
  const read = yield* readOr(given);
  const number = numbering ?? read.revision;
  const pins: Pin[] = [];
  for (const of of kindsIn(run, steps)) {
    const hash = yield* read.digest(of, run);
    if (hash === null) continue;
    const n = yield* number(of, run);
    pins.push({ kind: of.kind, name: of.name, n, hash });
  }
  return pins;
});

/**
 * The run's workflow folder as it stands now, read through `read` so a pass loads it once for every run on it, or undefined where it does
 * not load, so the run keeps the workflow it froze. Each run is handed its own copy of the steps, since `firstResolve` puts them on the
 * record and a write onto one run's must leave the other's alone. Each step the run names a model for is on it (`withModels`), as the
 * run froze it at start, so a revision it takes keeps the model the run was started with.
 */
const folderNow = (run: FolderRun & Pick<Run, 'models'>, read: PassRevisions) =>
  read.steps(run).pipe(
    Effect.map((steps) => withModels(structuredClone(steps), run.models)),
    Effect.catchCause(() => Effect.succeed(undefined)),
  );

/**
 * The run's workflow folder and kinds resolved again, for a run that has filed nothing: the steps the folder holds now — new and removed
 * steps included, as a run that has filed nothing takes the folder's step set whole — and their pins.
 *
 * Undefined where the folder does not load. `kept`, with the reason's first line, where the folder loads but its steps are no set a run
 * may take (`stepSetRefusal`): `nemia start` refuses that folder, and a run taking it afresh keeps the set it froze rather than file a
 * step whose task id another step's check is read under. `kept` too where
 * a step's `tools:` names a tool nothing its session would be allowed (`unallowedRefusal`), which `nemia start` refuses as well, judged
 * against the allow rules of the run's own repository, read once a pass for every run on it: a session that could never call what it is
 * given is not filed by an edit made while the run waited.
 */
export const resolvedNow = Effect.fn('resolvedNow')(function* (
  run: Pick<Run, 'workflowDir' | 'repo' | 'factory' | 'models'>,
  given?: PassRevisions,
) {
  const read = yield* readOr(given);
  const steps = yield* folderNow(run, read);
  if (!steps) return undefined;
  const allows = read.allows(run);
  const refused = stepSetRefusal(steps) ?? unallowedRefusal(steps, allows.rules, () => untrustedSaid(allows));
  return refused
    ? ({ kept: firstLine(refused) } satisfies Kept)
    : ({ steps, taken: steps.map((step) => step.name), pins: yield* pinsOf(run, steps, read) } satisfies Resolved);
});

/**
 * The run's steps and kinds resolved again for a run that has filed, on a person's ask: the folder's copy of each step in `taken` the
 * run already
 * names, in the order the run has them, with the links the run froze (`followedSteps`), and a step the folder no longer has kept as the run
 * froze it — the verb takes new content, never a new step set or shape. Undefined where the folder does not load, so the run keeps what
 * it froze and its pins.
 */
const refreshedNow = Effect.fn('refreshedNow')(function* (run: Run, taken: readonly string[], given?: PassRevisions) {
  const read = yield* readOr(given);
  const next = yield* refreshedSteps(run, read, taken);
  return next && ({ ...next, pins: yield* pinsOf(run, next.steps, read) } satisfies Resolved);
});

/**
 * The steps a filed run's next filing would take (`refreshedNow`'s, `followedSteps`), and those of `taken` the folder holds, which took its
 * copy: undefined where the folder does not load.
 */
const refreshedSteps = (run: Run, read: PassRevisions, taken: readonly string[]) =>
  Effect.flatMap(folderNow(run, read), (found) =>
    found
      ? Effect.map(Effect.orDie(stepsOf(run)), (frozen) => ({
          steps: gatesKept(frozen, followedSteps(frozen, found, taken)),
          taken: taken.filter((name) => found.some((step) => step.name === name)),
        }))
      : Effect.succeed(undefined),
  );

/** The names of the steps a run holds, in its order: every step takes the folder's content, as a person's ask or a drift read gives it. */
const everyStep = (run: Run) => Effect.map(Effect.orDie(stepsOf(run)), (steps) => steps.map((s) => s.name));

/**
 * What the run's next filing would take that its pins and its filed steps' pins are not (`kindsDrift`, `stepsDrift`): the kinds resolved
 * as `refreshedNow` resolves them, compared by digest, and numbered at the definitions' revisions without a write
 * (`read.looked`) — a content nobody has swept reads as the next number, and the index stays as it was. So an edit later reverted is no
 * drift, and a revert to an older content is, its `now` a new, higher revision.
 *
 * `[]` for a run that has filed nothing, which takes the folder afresh at its first filing anyway; for a record that pinned nothing; and
 * where the folder does not load or a kind does not read, since there is then nothing a filing would take.
 */
export const driftNow = Effect.fn('driftNow')(function* (run: Run, given?: PassRevisions) {
  const now = yield* pinsNow(run, yield* readOr(given));
  const ran = Object.entries(run.steps).map(([name, record]) => [name, record.pinned] as const);
  const drift: Drift[] = [...kindsDrift(run.pinned, now), ...stepsDrift(ran, run.pinned, now)];
  return drift;
});

/** The pins the run's next filing would take, numbered without a write (`driftNow`'s): none where nothing would be filed or read. */
const pinsNow = (run: Run, read: PassRevisions) =>
  !hasStarted(run) || !run.pinned?.length
    ? Effect.succeed([])
    : Effect.gen(function* () {
        const next = yield* refreshedSteps(run, read, yield* everyStep(run));
        return next ? yield* pinsOf(run, next.steps, read, read.looked) : [];
      }).pipe(Effect.catchCause(() => Effect.succeed<Pin[]>([])));

/** One kind a pinned run is behind on (`behindNow`): its drift, and the digest of what the files hold now, which tells two edits apart. */
export type Behind = Drift & { hash: string };

/**
 * The run's own pins its next filing would not take (`driftNow`'s, without the steps that already ran), for a run whose factory keeps its
 * revisions until a refresh: what the feed says as `revisions behind` (`behindOf`). Each carries the digest of what the files hold, since
 * two edits nobody has resolved read as the one next number. `[]` for a run that follows revisions, whose next filing takes the files
 * whatever they hold, and for a run that will file nothing again — one that succeeded (`succeeded`, the pass's own judgement), one called
 * off, one pruned. A run that failed or waits at a gate keeps it: a retry or an approval files again, and so does a held one, which files
 * again once the hold lifts (`setAside`). Read every pass, never written.
 */
export const behindNow = Effect.fn('behindNow')(function* (run: Run, succeeded: boolean, given?: PassRevisions) {
  if (succeeded || setAside(run) || !hasStarted(run)) return [];
  const read = yield* readOr(given);
  if (yield* follows(run, read)) return [];
  const now = yield* pinsNow(run, read);
  return kindsDrift(run.pinned, now).flatMap((d) => {
    const at = now.find((p) => p.kind === d.kind && p.name === d.name);
    return at ? [{ ...d, hash: at.hash }] : [];
  });
});

/**
 * The folders each step of `steps` holds of its own (`Run.stepFolders`, `foldersKept`) once the run's own are `now`: undefined where every
 * step reads the run's.
 */
const stepFoldersOf = (run: Run, steps: readonly StepSpec[], taken: readonly string[], now: FrozenFolders) => {
  const held = steps.flatMap(({ name }) => {
    const own = run.stepFolders?.[name];
    const kept = foldersKept(
      taken.includes(name),
      own && { workflow: own.workflowFiles, carried: own.carriedFiles },
      { workflow: run.workflowFiles, carried: run.carriedFiles },
      now,
    );
    return kept === undefined
      ? []
      : [
          [
            name,
            {
              ...(kept.workflow === undefined ? {} : { workflowFiles: kept.workflow }),
              ...(kept.carried === undefined ? {} : { carriedFiles: kept.carried }),
            },
          ] as const,
        ];
  });
  return held.length === 0 ? undefined : Object.fromEntries(held);
};

/**
 * The record of each step whose task was given other rules of its factory than `steps`, the set the run is about to hold, says: marked
 * with those its session holds (`StepRecord.rulesHeld`), which only the frozen step it was filed from still says. One marked already for
 * its task holds what the mark says.
 */
const rulesHeldBefore = Effect.fnUntraced(function* (run: Run, steps: readonly StepSpec[]) {
  const door = yield* FrozenDoor;
  const marked: [name: string, record: StepRecord][] = [];
  if (!hasStarted(run)) return marked;
  for (const { name, agent } of yield* Effect.orDie(stepsOf(run))) {
    const record = run.steps[name];
    const taskId = record?.taskId;
    if (!agent || !record || !taskId || record.rulesHeld?.taskId === taskId) continue;
    const held = agent.factoryRules ?? '';
    const next = steps.find((step) => step.name === name);
    if ((next?.agent?.factoryRules ?? '') === held) continue;
    marked.push([name, { ...record, rulesHeld: { taskId, files: yield* door.frozen.keep(rulesFilesOf(held)) } }]);
  }
  return marked;
});

/**
 * Render again the agent files (`agentFilesOf`) of each step that took the folder's copy (`taken`), so a pin the run took reaches the
 * prompt its next filing is given; and read the workflow folder again, setting `run.workflowFiles` to its digest, so a check line the run
 * took and the scripts it runs are the one revision: a refresh can no longer give a run a check whose scripts are not where its line reads
 * them. A step the run kept as it froze it keeps what its definition was read with: the folders it read (`Run.stepFolders`) and its
 * rendered agent, rendered only where it has none, so an add-on detached or a skill removed takes nothing from it. Each is kept in the
 * frozen store (`FrozenDoor`) under the digest of its content, new content under a new digest, and never written over: a step at work keeps
 * the folder it was filed with, and its record the rules it was given (`rulesHeldBefore`). The record's fields are set last, so a write
 * that throws leaves the run the copies it had. The carried folder beside the workflow is kept again with it, and `run.carriedFiles` set
 * to what is there now: none where the folder is gone. A folder that is no directory on the disk — a workflow read through another door —
 * keeps the copies the run had.
 */
const renderAgain = Effect.fn('renderAgain')(function* (run: Run, resolved: Pick<Resolved, 'steps' | 'taken'>, given?: PassRevisions) {
  const { steps, taken } = resolved;
  const agentKept = (name: string) => (taken.includes(name) ? undefined : run.agentFiles?.[name]);
  const found = yield* (yield* readOr(given)).skills(run);
  const door = yield* FrozenDoor;
  const folders = yield* Effect.try({
    try: () =>
      within('act', () => ({
        workflow: isDirectory(run.workflowDir) ? workflowFilesOf(run.workflowDir) : undefined,
        carried: isDirectory(run.workflowDir) ? carriedFilesOf(run.workflowDir) : undefined,
        agents: steps.flatMap((step) => {
          const files = agentKept(step.name) === undefined ? agentFilesOf(step, found) : undefined;
          return files === undefined ? [] : [[step.name, files] as const];
        }),
      })),
    catch: (err) => err,
  });
  const workflowFiles = folders.workflow === undefined ? run.workflowFiles : yield* door.frozen.keep(folders.workflow);
  const carriedFiles = !isDirectory(run.workflowDir)
    ? run.carriedFiles
    : folders.carried === undefined
      ? undefined
      : yield* door.frozen.keep(folders.carried);
  const agentFiles: Record<string, string> = {};
  for (const { name } of steps) {
    const hex = agentKept(name);
    if (hex !== undefined) agentFiles[name] = hex;
  }
  for (const [name, files] of folders.agents) agentFiles[name] = yield* door.frozen.keep(files);
  const stepsFiles = yield* door.frozen.keep(stepsFilesOf(steps));
  const stepFolders = stepFoldersOf(run, steps, taken, { workflow: workflowFiles, carried: carriedFiles });
  const rulesHeld = yield* rulesHeldBefore(run, steps);
  for (const [name, record] of rulesHeld) run.steps[name] = record;
  if (stepFolders !== undefined) run.stepFolders = stepFolders;
  else delete run.stepFolders;
  if (workflowFiles !== undefined) run.workflowFiles = workflowFiles;
  if (carriedFiles !== undefined) run.carriedFiles = carriedFiles;
  else delete run.carriedFiles;
  run.agentFiles = agentFiles;
  run.stepsFiles = stepsFiles;
});

/** What one pass did about the run's revisions: whether it changed the record, what to say, and whether a refresh ask is spent. */
export type PinnedPass = { wrote: boolean; notes: string[]; lift: boolean };

const NOTHING: PinnedPass = { wrote: false, notes: [], lift: false };

/**
 * Resolve the run's kinds for this pass, before the pass reads anything of it, and write what moved onto the record it will write.
 *
 * Level-triggered, and read from the world on every pass: a run that has filed nothing — one waiting `--after`, which may sit for hours —
 * takes the workflow folder as it stands now, step set and all, so an edit made while it waited reaches its first step; a run that has
 * filed keeps its frozen workflow, and re-pins only where a person asked (`nemia refresh`) — or, its factory following revisions, once
 * the pass has a filing due (`followPass`) — neither of which adds or removes a step. Nothing is carried between passes: what has moved
 * is the digests against the run's own pins.
 *
 * Writes nothing where no digest moved, so a run resolved twice with no edit leaves the record alone. A run a person called off is
 * left alone: it files nothing, so there is nothing for a revision to reach. The agent files of the steps that took the folder's copy are
 * rendered again wherever the pins moved (`renderAgain`), since a pin the board shows and a prompt the session reads must be the one
 * content.
 *
 * One run's world stops that run alone: a resolve that throws leaves it the revisions, the step set and the prompts it had and says why
 * (`unread`), and so does a folder whose steps are a set no run may take (`stepSetRefusal`), which `nemia start` refuses too — the pass
 * judges every other run either way. A run called off or pruned is never resolved (`setAside`); a held one is, since it files again
 * once the hold lifts, on the pins this keeps.
 *
 * @param read What this pass reads once for every run it resolves (`PassRevisions`), so ten runs on one workflow folder read and digest
 *   it once between them. A one-off verb that hands none — `advanceRun`, `nemia refresh`, `nemia start` — reads the world for itself.
 */
export const pinPass = Effect.fn('pinPass')(function* (run: Run, given?: PassRevisions) {
  if (setAside(run)) return NOTHING;
  const filed = hasStarted(run);
  const read = yield* readOr(given);
  const door = yield* RunDoor;
  return yield* (filed ? refreshDue(run, read) : firstResolve(run, read)).pipe(
    Effect.catchCause((cause) =>
      Effect.map(filed ? door.refresh.stands(RunId.read(run.id)) : Effect.succeed(false), (stands) => unread(Cause.squash(cause), stands)),
    ),
  );
});

/**
 * What the pass says where resolving the world threw — a skill folder a person renamed or deleted between passes, which `agentFilesOf`
 * refuses, a digest of a file that has stopped reading, an index the store could not read — and the run keeps the revisions and the
 * workflow it had: a kind that stopped reading stops this run's resolve, never the pass, which judges every other run.
 *
 * The record is changed last, after the one write of the pass that can throw (`renderAgain`), so a run that keeps its revisions keeps its
 * prompts too. A person's refresh ask is spent all the same, as it is where the folder does not load: an ask nothing acts on is an ask the
 * tick reads for ever.
 */
const unread = (err: unknown, lift: boolean) => ({
  wrote: false,
  notes: [`the run keeps the revisions it had, since resolving them did not read: ${firstLine(String((err as Error)?.message ?? err))}`],
  lift,
});

/** The run's workflow and pins taken afresh, for a run that has filed nothing: `run` is changed where anything moved, and last. */
const firstResolve = Effect.fnUntraced(function* (run: Run, read: PassRevisions) {
  const resolved = yield* resolvedNow(run, read);
  if (!resolved) return NOTHING;
  if ('kept' in resolved)
    return { wrote: false, notes: [`the run keeps the step set it froze: ${resolved.kept}`], lift: false } satisfies PinnedPass;
  const names = resolved.steps.map((s) => s.name);
  const moved = !isDeepStrictEqual([...(run.pinned ?? [])], resolved.pins) || !isDeepStrictEqual(Object.keys(run.steps), names);
  if (!moved) return NOTHING;
  yield* renderAgain(run, resolved, read);
  run.pinned = resolved.pins;
  run.steps = Object.fromEntries(names.map((name) => [name, run.steps[name] ?? { taskId: null }]));
  return { wrote: true, notes: [`took the revisions of ${resolved.pins.length} kinds: nothing of it is filed yet`], lift: false };
});

/**
 * Whether the run's factory follows revisions (`revisions: follow`), read through the pass's memo of it. A factory that no longer reads —
 * its file removed or broken since the run started — follows nothing: the run keeps what it resolved, as a pinned run does, and the
 * factory's refusal is the start's and the verbs' to say, not every pass's.
 * @param run The run, whose factory is read.
 * @param read What the pass reads once of each factory.
 */
export const follows = (run: Run, read: PassRevisions) =>
  read.factory(run).pipe(
    Effect.map((factory) => revisionsOf(factory) === 'follow'),
    Effect.orElseSucceed(() => false),
  );

/**
 * The run's steps and pins taken again on a person's ask (`nemia refresh`), for a run that has filed: the ask is spent either way. The ask
 * is read off its own file every pass (the Run door's `refresh.stands`), never off the record, which never holds it. A filed run nobody
 * asked resolves nothing here: a resolve is every `.md` of the folder and a digest of every agent and skill file it names, which a pass may
 * not pay per run for a number nothing files on. A run whose factory follows revisions is resolved by `followPass`, once the pass knows it
 * has something to file. So a pinned run's edit after a filing is read at the index's revision when something resolves that content —
 * another run's filing, or this run's `nemia refresh`, which resolves to answer.
 */
const refreshDue = Effect.fnUntraced(function* (run: Run, read: PassRevisions) {
  if (!(yield* (yield* RunDoor).refresh.stands(RunId.read(run.id)))) return NOTHING;
  const resolved = yield* refreshedNow(run, yield* everyStep(run), read);
  if (!resolved)
    return {
      wrote: false,
      notes: ["nemia refresh: the run's workflow folder does not load, so it keeps the revisions it had"],
      lift: true,
    } satisfies PinnedPass;
  yield* renderAgain(run, resolved, read);
  run.pinned = resolved.pins;
  return { wrote: true, notes: ['nemia refresh: every filing after this takes the new revisions'], lift: true } satisfies PinnedPass;
});

/**
 * Whether a step of `names` reads what an earlier move of the run kept for it and not what the run would give it now: folders of its own
 * (`Run.stepFolders`), or an agent rendered from other files (`Run.agentFiles`). The run's pins do not say it, since they moved on the pass
 * that kept the step. A step the folder no longer holds takes nothing, so it is never behind.
 */
const keptBehind = Effect.fnUntraced(function* (run: Run, resolved: Resolved, names: readonly string[], read: PassRevisions) {
  const asked = names.filter((name) => resolved.taken.includes(name));
  if (asked.some((name) => run.stepFolders?.[name] !== undefined)) return true;
  const found = yield* read.skills(run);
  return within('act', () =>
    resolved.steps.some((step) => {
      const held = asked.includes(step.name) ? run.agentFiles?.[step.name] : undefined;
      const files = held === undefined ? undefined : agentFilesOf(step, found);
      return files !== undefined && workflowFilesDigest(files) !== held;
    }),
  );
});

/**
 * Follow (`revisions: follow`): a filed run whose pass has a filing due — `due`, the names of the steps the pass files: a step started, a
 * retry, a round's target — takes its kinds as the files hold them now before anything of it is filed. The pass that re-pins files
 * nothing, and the next one, which the record's write wakes, files on the new pins, its brief and prompt read from them.
 *
 * A run takes new content, never a new shape, and a step takes it at its own filing (`takenOnFollow`, `followedSteps`): the steps due, and
 * those whose place holds no task, read the folder's copy; a step whose task the run holds keeps the definition it was filed on, so a
 * signed-off step is not asked to sign off again, an approved gate stays approved with the caps it set, and no step is added or linked
 * to another the run never filed. The run is re-pinned where the pins moved, where a step that takes the folder's copy differs from
 * the one it holds, or where a step filed again still reads what an earlier move kept for it (`keptBehind`).
 *
 * A run with nothing due is never resolved: a finished run, or one stopped on a person, keeps the pins and the prompts its steps were
 * given, whatever reaches it a full pass (a restarted daemon, a stamp moved), and a run at rest acts on no pass a memo would have
 * skipped. Level-triggered: it reads the factory, the files and the run's pins on the pass, and writes only where something moved, so a
 * due filing with no edit is filed on that pass. A folder that does not load, and a factory that no longer reads (`follows`), leave the
 * run what it had, unsaid, since it would be said on every pass. A held run has no filing due, so it is left alone by `due` alone, its
 * pins kept for the lift; one called off or pruned is left alone whatever it is handed (`setAside`).
 * @param run The run, changed where it takes the files.
 * @param due The names of the steps this pass files: none, and the run is left alone.
 * @param given What this pass reads once for every run it resolves (`PassRevisions`).
 */
export const followPass = Effect.fn('followPass')(function* (run: Run, due: readonly string[], given?: PassRevisions) {
  if (!due.length || setAside(run) || !hasStarted(run)) return NOTHING;
  const read = yield* readOr(given);
  if (!(yield* follows(run, read))) return NOTHING;
  return yield* Effect.gen(function* () {
    const frozen = yield* Effect.orDie(stepsOf(run));
    const names = frozen.map((step) => step.name);
    const filed = names.filter((name) => run.steps[name]?.taskId != null);
    const resolved = yield* refreshedNow(run, takenOnFollow(names, filed, due), read);
    if (!resolved) return NOTHING;
    const again = filed.filter((name) => due.includes(name));
    if (
      isDeepStrictEqual([...(run.pinned ?? [])], resolved.pins) &&
      isDeepStrictEqual(JSON.parse(JSON.stringify(resolved.steps)), JSON.parse(JSON.stringify(frozen))) &&
      !(yield* keptBehind(run, resolved, again, read))
    )
      return NOTHING;
    yield* renderAgain(run, resolved, read);
    run.pinned = resolved.pins;
    return { wrote: true, notes: ['the factory follows revisions: the next pass files on the new ones'], lift: false } satisfies PinnedPass;
  }).pipe(Effect.catchCause((cause) => Effect.succeed(unread(Cause.squash(cause), false))));
});

/**
 * `nemia refresh <run>`: write down that a person asked this run to take the new revisions, so every filing after it — a new step, a retry,
 * a round — is filed on them, and answers with the drift it was asked on.
 *
 * It resolves the kinds now to answer, which numbers an edit at the index's revision, and compares by digest, as the board's band
 * does (`driftNow`).
 *
 * Refused (`Conflict`): a run that has filed nothing, which resolves its kinds afresh at its first filing anyway; a run whose factory
 * follows revisions, whose every filing takes what the files hold with no ask; a run whose pins are
 * already the newest of every kind, since nothing would be taken, and an ask nothing acts on is an ask the tick reads for ever; and a run
 * whose folder does not load, which has no revision to take. A run with no record is refused `NotFound` by the store's read.
 */
export const refreshRun = Effect.fn('refresh')(function* (id: string) {
  const run = yield* (yield* RunDoor).runs.read(RunId.read(id));
  if (!hasStarted(run))
    return yield* Effect.fail(
      new Conflict({
        message: `run ${id} has filed nothing yet: it resolves its kinds afresh at its first filing, so an edit made while it waits reaches its first step with no refresh. Nothing was written.`,
        details: { kind: 'Run', name: id, causes: [{ reason: 'FieldValueRequired', field: 'pinned' }] },
      }),
    );
  const read = yield* passRevisions();
  if (yield* follows(run, read))
    return yield* Effect.fail(
      new Conflict({
        message: `run ${id} is in the factory ${run.factory}, which follows revisions: its every filing takes what the files hold, so there is nothing to refresh. To keep a run's revisions until a refresh, nemia edit factories/${run.factory} pinned. Nothing was written.`,
        details: { kind: 'Run', name: id, causes: [{ reason: 'FieldValueNotSupported', field: 'factory' }] },
      }),
    );
  const resolved = yield* refreshedNow(run, yield* everyStep(run), read);
  if (!resolved)
    return yield* Effect.fail(
      new Conflict({
        message: `run ${id}: its workflow folder, ${run.workflowDir}, does not load, so there is no revision to take. Mend the folder, and nemia refresh ${id} again. Nothing was written.`,
        details: { kind: 'Run', name: id, causes: [{ reason: 'FieldValueInvalid', field: 'workflowDir' }] },
      }),
    );
  const drift = kindsDrift(run.pinned, resolved.pins);
  if (!drift.length)
    return yield* Effect.fail(
      new Conflict({
        message: `run ${id} is already on the newest revision of every kind it resolved: there is nothing to take. Edit a workflow, an agent, a skill or the factory's rules, and nemia refresh ${id} again. Nothing was written.`,
        details: { kind: 'Run', name: id, causes: [{ reason: 'FieldValueDuplicate', field: 'pinned' }] },
      }),
    );
  if (!(yield* (yield* RunDoor).refresh.put(RunId.read(id))))
    return yield* Effect.fail(
      new Conflict({
        message: `run ${id} is already asked to refresh: the next pass takes the new revisions.`,
        details: { kind: 'Run', name: id, causes: [{ reason: 'FieldValueDuplicate', field: 'refresh' }] },
      }),
    );
  return drift;
});

/**
 * What a pass owes the store once it has decided: the record, written where this pass or the pins changed it, with the asks it answers set
 * aside, in one transaction (`runs.settle`); and then the refresh ask the pins answered, lifted — in that order, so an ask is never spent
 * on a record that was not written. The meter counts the asks set aside as one act and the record written as another, as it counted their
 * files.
 */
export const pinsWritten = Effect.fn('pinsWritten')(function* (run: Run, took: PinnedPass, wrote: boolean, spent: Omit<Spent, 'write'>) {
  const door = yield* RunDoor;
  const write = wrote || took.wrote;
  const settled = door.runs.settle(run, { ...spent, write });
  yield* withinEffect('act', write ? withinEffect('act', settled) : settled);
  if (took.lift) yield* door.refresh.lift(RunId.read(run.id));
});
