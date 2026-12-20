/**
 * Factories, told as a person's stories on the stage (`story.ts`): a factory filed from nothing, given its workflows, its hires and a
 * schedule, listed, started in from a subfolder and removed with its rules and instruction; a start in it refused step by step, each
 * refusal by kind (`_tag`), exit 2 and the facts it names, with no run written; and an inbox card started in its factory.
 *
 * The rest of the area: the argument refusals of `nemia factory <verb>` as tables, and two adds racing, in
  * `src/factory/factory.store.test.ts`;
 * names and holders, pure, in `src/factory/factory.test.ts`; the rules and the instruction in
 * `factory-rules.test.ts`, `src/factory/rules/` and `src/factory/instruction.store.test.ts`; schedules over time in `schedule.test.ts`.
 *
 * The test's store is its own, at `ROOT`, given as `ENV`. Every run here is filed in a factory as shipped,
 * or in the default one where `WF_DEFAULT_FACTORY_STARTS` (which `test/ambient.ts` sets, and `ENV` keeps) lets it: `asShipped` takes
 * the switch out of `ENV` for a checkpoint.

 */
import { factoryKey } from '../src/factory/door/index.ts';
import { clearFactories, dropFactory, factoryNamesAt, factoryText, plantFactory, runFolderNames, runIds, runText } from '../testing.ts';
import { cardText, factoriesNow, plantKey, recordText, runRecord, stepsOfRecord } from '../testing.ts';
import { beforeAll, describe, test, vi } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { workedOn } from '../src/factory/factory.ts';
import { teamCopy } from './team.ts';
import { names } from './assessed.ts';
import { staged, story } from './story.ts';
import { advanceRun, inboxDir, parseArgv, repoFor, START, startRun, startFromInbox, runWith as runEngine } from '../src/runner.ts';
import {
  addFactoryAt,
  attachWorkflowAt,
  fireAgentAt,
  hireAgentAt,
  readFactoriesAt,
  readFactoryAt,
  setInstructionAt,
  setScheduleAt,
} from '../testing.ts';
import { volumeBase } from '../src/factory/volume/volume.ts';
import { detached } from './factory-planted.ts';
import { engineOf } from '../src/runtime-client.ts';
import { nemiaDefinition } from '../src/nemia/nemia.store.ts';
import { writeRules } from '../src/factory/rules/rules.store.ts';
import { writeInstructionText } from '../src/factory/instruction.store.ts';
import { factsOf, told, type StartedAnswer } from './typed.ts';
import { startFactory, wiredRepoFor, workflowFolder, type StartInput } from '../src/runner.ts';
import { inboxNameAt } from '../src/inbox/inbox.store.ts';
import { Effect } from 'effect';
import { StoreRoot } from '../src/config/root.store.ts';
import { settingsOf } from '../src/config/config.store.ts';

const ROOT = scratch('wf-factory-start-');
const FACTORIES = path.join(ROOT, 'factories');
/** The test's store and its settings: `asShipped` takes the default factory's switch out of it, for a checkpoint's scope. */
const ENV: Record<string, string | undefined> = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1' };
/** A command line as a person types it: a verb the client holds on its entry's handler, its lines said (`told`); else `main`. */
const stage = staged({ runWith: runEngine, main: told, engineOf, env: ENV });
/** The test place of this test, as the focused test below reads it. */
const stand = stage.place;
const { runPlaced } = stage;

type Refusal = Error & { exitCode?: number; _tag?: string };

/**
 * What `act` was refused with: its class, exit 2, and what `about` gives of its details (`kind`) and first cause (`reason`, `field`);
 * each of `facts` named too, for a refusal that carries no cause.
 */
async function refusedBy(
  act: () => unknown,
  tag: 'NotFound' | 'Invalid' | 'Conflict',
  about: { kind?: string; reason?: string; field?: string },
  ...facts: string[]
) {
  let caught: Refusal | undefined;
  try {
    await act();
  } catch (err) {
    caught = err as Refusal;
  }
  assert.ok(caught, 'refused');
  assert.deepEqual([caught._tag, caught.exitCode], [tag, 2], caught.message);
  const refused = caught as Refusal & { details?: { kind?: string; causes?: { reason: string; field?: string }[] } };
  if (about.kind !== undefined) assert.equal(refused.details?.kind, about.kind);
  if (about.reason !== undefined) assert.equal(refused.details?.causes?.[0]?.reason, about.reason);
  if (about.field !== undefined) assert.equal(refused.details?.causes?.[0]?.field, about.field);
  names(caught.message, ...facts);
  return caught.message;
}

/** The runs written under the store: none after a refusal. */
const runsWritten = () => [...runFolderNames(ROOT), ...runIds(ROOT)] satisfies string[];

/** `refusedBy`, and no run written by it. */
async function startRefused(act: () => unknown, tag: 'NotFound' | 'Invalid', about: Parameters<typeof refusedBy>[2], ...facts: string[]) {
  const before = runsWritten();
  const said = await refusedBy(act, tag, about, ...facts);
  assert.deepEqual(runsWritten(), before, 'no run written');
  return said;
}

/** A repository with one commit on `main`, for a run with no worktree to stand on. */
function aRepo() {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stand().world.repository(repo, { 'README.md': 'x\n' });
  return repo;
}

/**
 * The tests' team with one more workflow, `build`: `implement` and `review` name no agent, and `named` names its own, `reviewer`; no
 * factory filed.
 */
function aTeam() {
  clearFactories(ROOT);
  const team = teamCopy();
  const build = path.join(team, 'build');
  fs.mkdirSync(build);
  fs.writeFileSync(path.join(build, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(build, 'implement.md'), '---\nkind: step\nplace: git\n---\nBuild what was asked.\n');
  fs.writeFileSync(path.join(build, 'review.md'), '---\nkind: step\nafter: implement\nplace: git\n---\nReview it.\n');
  fs.writeFileSync(path.join(build, 'named.md'), '---\nkind: step\nafter: review\nplace: git\nagent: reviewer\n---\nSay what you found.\n');
  return { build, dev: path.join(team, 'dev') } satisfies { build: string; dev: string };
}

/** `aTeam`, and the factory `pipao` filed on a repository of its own, hiring no one, with `attached` attached. */
function fresh(attached: readonly string[] = ['build']) {
  const team = aTeam();
  const repo = aRepo();
  addFactoryAt(ROOT, { name: 'pipao', volumes: [repo].map((r) => `${r}:rw`) });
  for (const workflow of attached) attachWorkflowAt(ROOT, { factory: 'pipao', workflow });
  return { repo, ...team } satisfies { repo: string; build: string; dev: string };
}

/** Every step of `build` filled in `factory`: `implement` and `review` hired, `named` naming its own. */
function hired(factory = 'pipao') {
  hireAgentAt(ROOT, { factory, agent: 'implementer', step: 'build/implement' });
  hireAgentAt(ROOT, { factory, agent: 'reviewer', step: 'build/review' });
}

/** A factory `name` filed on `repos`, with `build` attached and every step of it hired. */
function filed(name: string, ...repos: string[]) {
  addFactoryAt(ROOT, { name, volumes: repos.map((r) => `${r}:rw`) });
  attachWorkflowAt(ROOT, { factory: name, workflow: 'build' });
  hired(name);
}

/** What `nemia <argv>` prints, typed from `cwd`, a line each. */
async function typedFrom(cwd: string, argv: string[]) {
  if (argv[0] === 'start') throw new Error('a start answers its facts, not lines: call startTypedFrom');
  const lines: string[] = [];
  const log = vi.spyOn(console, 'log');
  const was = process.cwd();
  process.chdir(cwd);
  try {
    await stage.main(argv);
  } finally {
    process.chdir(was);
    lines.push(...log.mock.calls.map((args) => args.join(' ')));
    log.mockRestore();
  }
  return lines.join('\n').split('\n');
}

/**
 * `nemia start <argv>` typed in `cwd`, as the client and the api run it together: a file there read as the brief; else an inbox card, by
 * its path or its name, started as the
 * Card's `start` starts it (`START` given the `card`, from `cwd`); any other brief in the factory `--factory` names, else the one whose
 * repository holds `--repo` or `cwd`, as the Run's `create` finds it (`startFactory`), on the repository its wiring names for the
 * workflow (`wiredRepoFor`), a `--repo` that names another said to have only found the factory. What it answers, with the facts the
 * client words.
 */
async function startTypedFrom(cwd: string, argv: string[]) {
  const args = parseArgv(START.spec, argv.slice(1)) ?? {};
  const text = (key: string) => (typeof args[key] === 'string' ? args[key] : undefined);
  const named = text('repo') === undefined ? undefined : path.resolve(cwd, text('repo') ?? '');
  const file = path.resolve(cwd, text('brief') ?? '');
  const was = process.cwd();
  process.chdir(cwd);
  try {
    const card = await Effect.runPromise(Effect.provideService(inboxNameAt(ROOT, text('brief') ?? ''), StoreRoot, ROOT));
    const here = fs.statSync(file, { throwIfNoEntry: false })?.isFile() === true;
    if (card !== null)
      return factsOf(
        await stage.runWith(
          stage.board().e,
          START.handler({ ...args, brief: undefined, card, at: cwd, fix: '--factory <name>', repo: named }),
        ),
      );
    const found = factoriesNow(ROOT, startFactory(text('factory'), named ?? cwd, '--factory <name>', settingsOf(ENV).defaultFactoryStarts));
    const typed = text('workflows');
    const wired =
      found.factory === undefined || typed === undefined
        ? undefined
        : factoriesNow(ROOT, wiredRepoFor(found.factory.name, path.basename(path.resolve(cwd, typed))));
    const repo = wired ?? found.repo ?? factoriesNow(ROOT, repoFor(found.factory?.name, named, cwd));
    const foundFactory = wired !== undefined && named !== undefined && named !== wired ? text('repo') : undefined;
    const workflows = typed === undefined ? undefined : workflowFolder(typed, cwd, repo, found.factory?.tree);
    const brief = here ? fs.readFileSync(file, 'utf8').trim() : text('brief');
    const given = {
      ...args,
      brief,
      repo,
      repoNamed: named !== undefined && foundFactory === undefined,
      factory: found.factory?.name,
      ...(workflows !== undefined ? { workflows } : {}),
      ...(foundFactory !== undefined ? { repoFoundFactory: foundFactory } : {}),
    } as StartInput;
    return factsOf(await stage.runWith(stage.board().e, START.handler(given)));
  } finally {
    process.chdir(was);
  }
}

/** The id of the run `nemia start` answered. */
const startedId = (answer: StartedAnswer) => answer.id;

/** The switch off, as shipped, for the test or checkpoint `t`: put back as it was once it ends. */
function asShipped(t: { onTestFinished: (fn: () => void) => void }) {
  const was = ENV.WF_DEFAULT_FACTORY_STARTS;
  ENV.WF_DEFAULT_FACTORY_STARTS = undefined;
  t.onTestFinished(() => {
    ENV.WF_DEFAULT_FACTORY_STARTS = was;
  });
}

/** The factory `name`'s record, as JSON. */
const fileOf = (name: string) => JSON.parse(factoryText(ROOT, name) ?? '{}') as Record<string, unknown>;

/** The factories the store holds a record of, by name. */
const factoryFiles = () => factoryNamesAt(ROOT);

/** The workspaces the place lists under the store's worktrees for `repo`, as a string to compare. */
const worktrees = (repo: string) => {
  const read = stand().place.askNow('inventory', { repo, under: path.join(ROOT, 'worktrees'), run: 'r', base: 'main' });
  assert.ok('answer' in read, 'the place answered');
  return JSON.stringify(read.answer.workspaces.map((w) => w.path));
};

/** A plan folder of two cards on `build`, `b` after `a`. */
function aPlanOf(build: string) {
  const dir = fs.mkdtempSync(path.join(ROOT, 'plan-'));
  fs.writeFileSync(path.join(dir, 'a.md'), `---\nworkflow: ${build}\n---\nThe first.\n`);
  fs.writeFileSync(path.join(dir, 'b.md'), `---\nworkflow: ${build}\nafter: a\n---\nThe second.\n`);
  return dir;
}

/** A card filed in the inbox as `<name>.md`, with `text` whole: its path. */
function aCard(name: string, text: string) {
  fs.mkdirSync(inboxDir(ROOT), { recursive: true });
  const card = path.join(inboxDir(ROOT), `${name}.md`);
  fs.writeFileSync(card, text);
  return card;
}

describe('a factory from nothing to a run: filed, given workflows, hires and a schedule, listed, started in, and removed', () => {
  let a!: string;
  let b!: string;
  beforeAll(() => {
    [a, b] = [aRepo(), aRepo()];
  });
  let build!: string;
  let file!: string;
  beforeAll(() => {
    const t = teardowns();
    ({ build } = aTeam());
    file = factoryKey('pipao');
    return t.end;
  });
  const s = story(test);
  let run = '';
  s.test("no factory is filed before the first `nemia factory add` (its listing and help are the client's: apps/cli/test)", async () => {
    assert.deepEqual(readFactoriesAt(ROOT), []);
  });
  s.test(
    '`nemia factory add` files its record, each writable volume absolute and named once, in the order given, listing only the workflows Nemia ships',
    async () => {
      await typedFrom(ROOT, [
        'factory',
        'add',
        'pipao',
        '--volume',
        `${a}:rw`,
        '--volume',
        `${path.relative(ROOT, a)}:rw`,
        '--volume',
        `${b}:rw`,
      ]);
      assert.deepEqual(factoryFiles(), ['pipao']);
      const volumes = [a, b].map((r) => ({ path: r, readOnly: false, name: volumeBase(r) }));
      assert.deepEqual(
        fileOf('pipao'),
        { volumes, workflows: ['instructions-review', 'stats-review'], generation: 1 },
        'an add lists the shipped review, and its generation 1',
      );
      assert.deepEqual(readFactoryAt(ROOT, 'pipao'), {
        name: 'pipao',
        volumes,
        workflows: ['instructions-review', 'stats-review'],
        hires: {},
        schedules: {},
        generation: 1,
      });
      const listed = readFactoriesAt(ROOT).find((f) => f.name === 'pipao');
      assert.ok(
        listed && !('error' in listed) && listed.workflows.join() === 'instructions-review,stats-review',
        'it has attached only the shipped review, and hired and scheduled none',
      );
    },
  );
  s.test(
    '`nemia edit factories/<factory>` adds a workflow by name, sorted and once, keeping every other key; detach takes it back',
    async () => {
      plantKey(ROOT, file, JSON.stringify({ ...fileOf('pipao'), later: { kept: true } }));
      await typedFrom(ROOT, ['factory', 'attach', 'pipao', 'intake']);
      const attach = (workflow: string) => attachWorkflowAt(ROOT, { factory: 'pipao', workflow });
      attach('build');
      attach('notes');
      const before = recordText(ROOT, file);
      await typedFrom(ROOT, ['factory', 'attach', 'pipao', 'build']);
      assert.deepEqual(attach('build'), { file, already: true });
      assert.deepEqual(recordText(ROOT, file), before, 'an attach of one attached already writes nothing');
      assert.deepEqual(readFactoryAt(ROOT, 'pipao').workflows, ['build', 'instructions-review', 'intake', 'notes', 'stats-review']);
      assert.deepEqual(factoryFiles(), ['pipao'], 'no hidden file left behind');
    },
  );
  s.test(
    '`nemia apply -f hire.yaml -n <factory>` files one agent a step, a second hire replacing the first; fire takes one back and keeps the rest',
    async () => {
      await typedFrom(ROOT, ['factory', 'hire', 'pipao', 'otto', '--step', 'build/implement']);
      await typedFrom(ROOT, ['factory', 'hire', 'pipao', 'implementer', '--step=build/implement']);
      assert.deepEqual(hireAgentAt(ROOT, { factory: 'pipao', agent: 'reviewer', step: 'build/review' }), { file });
      hireAgentAt(ROOT, { factory: 'pipao', agent: 'shipper', step: 'intake/frame' });
      await typedFrom(ROOT, ['factory', 'fire', 'pipao', '--step', 'intake/frame']);
      await typedFrom(ROOT, ['factory', 'detach', 'pipao', 'intake']);
      assert.deepEqual(fileOf('pipao'), {
        volumes: [a, b].map((r) => ({ path: r, readOnly: false, name: volumeBase(r) })),
        later: { kept: true },
        workflows: ['build', 'instructions-review', 'notes', 'stats-review'],
        hires: { 'build/implement': 'implementer', 'build/review': 'reviewer' },
        generation: 10,
      });
      assert.deepEqual(factoryFiles(), ['pipao']);
    },
  );
  s.test(
    'REFUSED: `nemia apply -f schedule.yaml -n <factory>` of a workflow the wiring places on neither repository, or naming one, each naming the attach',
    async () => {
      const f = path.basename(file, '.json');
      const typed = ['factory', 'schedule', f, 'notes', '--cron', '0 9 * * 1', '--brief', 'Read the stats'];
      const before = JSON.stringify(fileOf(f));
      await refusedBy(() => typedFrom(ROOT, typed), 'Invalid', { kind: 'Schedule' }, `nemia edit factories/${f}`, path.basename(a));
      await refusedBy(() => typedFrom(ROOT, [...typed, '--repo', a]), 'Invalid', { kind: 'Schedule' }, `nemia edit factories/${f}`);
      assert.equal(JSON.stringify(fileOf(f)), before);
    },
  );
  s.test(
    '`nemia apply -f schedule.yaml -n <factory>` of a wired workflow writes a schedule stamped with since and no repository, read back, written again whole',
    async () => {
      const f = path.basename(file, '.json');
      await typedFrom(ROOT, ['factory', 'attach', f, 'notes', '--repo', path.basename(a)]);
      const typed = ['factory', 'schedule', f, 'notes', '--cron', '0 9 * * 1', '--brief', 'Read the stats', '--tz', 'UTC'];
      await typedFrom(ROOT, typed);
      const first = readFactoryAt(ROOT, f).schedules.notes;
      assert.deepEqual([first.brief, first.tz, first.repo], ['Read the stats', 'UTC', undefined]);
      const before = Date.now();
      const again = setScheduleAt(ROOT, { factory: f, workflow: 'notes', cron: '0 9 * * 1', brief: 'Read the stats' });
      assert.deepEqual(again.replaced, first);
      assert.ok(Date.parse(again.schedule.since) >= before - 1000 && Date.parse(again.schedule.since) <= Date.now());
      assert.deepEqual(
        readFactoryAt(ROOT, f).schedules,
        { notes: { cron: '0 9 * * 1', brief: 'Read the stats', since: again.schedule.since } },
        'a schedule written again is written whole: no zone',
      );
      assert.deepEqual((fileOf(f) as { later: unknown }).later, { kept: true });
    },
  );
  s.test(
    'the factory as the store reads it holds its repositories, its workflows and its hires, and unschedule takes its schedule back',
    async () => {
      const read = readFactoryAt(ROOT, 'pipao');
      assert.deepEqual(workedOn(read), [a, b]);
      assert.deepEqual([...read.workflows].sort(), ['build', 'instructions-review', 'notes', 'stats-review']);
      assert.deepEqual(read.hires, { 'build/implement': 'implementer', 'build/review': 'reviewer' });
      await typedFrom(ROOT, ['factory', 'unschedule', 'pipao', 'notes']);
      assert.deepEqual(readFactoryAt(ROOT, 'pipao').schedules, {});
    },
  );
  s.test(
    'REFUSED: a start of a workflow the factory of two repositories names none for, naming the attach; the attach names one',
    async () => {
      await startRefused(() => startTypedFrom(a, ['start', 'build it', '--workflows', build, '--no-worktree']), 'Invalid', {
        kind: 'Factory',
        reason: 'FieldValueInvalid',
        field: 'query.repo',
      });
      const attach = ['factory', 'attach', 'pipao', 'build', '--repo', path.basename(a)];
      await typedFrom(ROOT, attach);
      assert.equal(readFactoryAt(ROOT, attach[2]).workflowRepos?.build, path.basename(a), 'the attach names the repository build works on');
    },
  );
  s.test('as shipped, `nemia start` typed in a subfolder of a repository it alone holds runs in it, on that root', async (sub) => {
    asShipped(sub);
    const deep = path.join(a, 'src', 'deep');
    fs.mkdirSync(deep, { recursive: true });
    const out = await startTypedFrom(deep, ['start', 'build it', '--workflows', build, '--no-worktree']);
    run = startedId(out);
    assert.deepEqual([runRecord(ROOT, run).factory, runRecord(ROOT, run).repo], ['pipao', a]);
    assert.deepEqual(
      [out.facts.factory, out.facts.repo, out.facts.repository],
      ['pipao', a, true],
      'the start says its factory and the repository it is on',
    );
    const named = runRecord(
      ROOT,
      startedId(await startTypedFrom(ROOT, ['start', 'again', '--workflows', build, '--repo', deep, '--no-worktree'])),
    );
    assert.deepEqual([named.factory, named.repo], ['pipao', a], '--repo is the folder the factory is found from');
  });
  s.test('the run names its factory on its record, and runs each step as its hire, frozen as started', () => {
    const record = JSON.parse(runText(ROOT, run) ?? '');
    assert.equal(record.factory, 'pipao');
    const steps = Object.fromEntries(stepsOfRecord(ROOT, run).map((st) => [st.name, st]));
    assert.equal(steps.implement.agent?.name, 'implementer');
    assert.match(
      steps.implement.body,
      /^## 1\. [^\n]+\n\nMake the change you were asked for, in this repository\.[\s\S]*\n## 5\. [^\n]+\n\nBuild what was asked\.$/,
    );
    assert.equal(steps.implement.model, 'opus', "the hire's keys are the step's");
    assert.equal(steps.review.agent?.name, 'reviewer');
    assert.equal(steps.named.agent?.name, 'reviewer', 'a step that names its own agent is filled in any factory');
  });
  s.test('a later hire and fire change no step of the run started', () => {
    const before = runText(ROOT, run) ?? '';
    hireAgentAt(ROOT, { factory: 'pipao', agent: 'shipper', step: 'build/implement' });
    fireAgentAt(ROOT, { factory: 'pipao', step: 'build/review' });
    assert.equal(runText(ROOT, run) ?? '', before);
    assert.equal(stepsOfRecord(ROOT, run)[0].agent?.name, 'implementer');
    hired();
  });
  s.test(
    '`nemia apply -f volume.yaml -n <factory>` writes a marked volume into the file, a second of its path replacing it; REFUSED unmarked or on default',
    async () => {
      const f = path.basename(file, '.json');
      const [notes, pad] = [scratch('wf-volume-notes-'), scratch('wf-volume-pad-')];
      stand().world.repository(pad, { 'README.md': 'x\n' });
      const before = (fileOf(f) as { volumes: unknown[] }).volumes;
      await refusedBy(() => typedFrom(ROOT, ['factory', 'volume', 'add', f, `${notes}:rw`]), 'Invalid', {
        kind: 'Volume',
        reason: 'FieldValueInvalid',
        field: 'spec.path',
      });
      await typedFrom(ROOT, ['factory', 'volume', 'add', f, `${notes}:ro`]);
      await typedFrom(ROOT, ['factory', 'volume', 'add', f, `${pad}:ro`]);
      await typedFrom(ROOT, ['factory', 'volume', 'add', f, `${pad}:rw`]);
      const volumes = [
        ...before,
        { path: notes, readOnly: true, name: volumeBase(notes) },
        { path: pad, readOnly: false, name: volumeBase(pad) },
      ];
      assert.deepEqual((fileOf(f) as { volumes: unknown }).volumes, volumes, 'a new one last, one of its path replaced in place');
      assert.deepEqual((fileOf(f) as { later: unknown }).later, { kept: true }, 'every other key kept');
      await typedFrom(ROOT, ['factory', 'detach', f, 'notes']);
      await typedFrom(ROOT, ['factory', 'attach', f, 'notes']);
      assert.deepEqual((fileOf(f) as { volumes: unknown }).volumes, volumes, 'a wiring change keeps the volumes');
      await refusedBy(() => typedFrom(ROOT, ['factory', 'volume', 'add', f, notes]), 'Invalid', {
        kind: 'Volume',
        reason: 'FieldValueInvalid',
        field: 'spec.path',
      });
      await refusedBy(() => typedFrom(ROOT, ['factory', 'volume', 'add', 'default', `${notes}:ro`]), 'Conflict', { kind: 'Factory' });
      await refusedBy(() => typedFrom(ROOT, ['factory', 'volume', 'add', f, `${ROOT}:ro`]), 'Invalid', {
        kind: 'Volume',
        reason: 'FieldValueInvalid',
        field: 'spec.path',
      });
      const read = readFactoryAt(ROOT, f);
      assert.deepEqual(
        read.volumes.filter((v) => v.readOnly).map((v) => v.path),
        [notes],
        'the read-only volumes apart; the writable ones are what it works on',
      );
      assert.ok(workedOn(read).includes(pad));
    },
  );
  s.test(
    'a run started then mounts the volumes, frozen on its record and said at its start; a volume removed after changes no run started; REFUSED the repository a run in play works on, taken off or made read-only',
    async () => {
      const f = path.basename(file, '.json');
      const filed = readFactoryAt(ROOT, f).volumes;
      const readOnly = filed.filter((v) => v.readOnly).map(({ path: at }) => ({ path: at, readOnly: true }));
      const out = await startTypedFrom(b, ['start', 'x', '--workflows', build, '--factory', f, '--no-worktree']);
      const id = startedId(out);
      assert.deepEqual(runRecord(ROOT, id).volumes, readOnly, 'a run mounts the read-only volumes; the writable ones are its repositories');
      assert.deepEqual(
        [out.facts.volumes ?? [], out.facts.writableVolumes ?? []],
        [readOnly.map((v) => v.path), []],
        'the start says the volumes it mounts',
      );
      const before = runText(ROOT, id) ?? '';
      const unwired = filed.filter((v) => v.readOnly || ![a, b].includes(v.path));
      for (const v of unwired) await typedFrom(ROOT, ['factory', 'volume', 'rm', f, v.path]);
      assert.deepEqual(
        readFactoryAt(ROOT, f).volumes.map((v) => v.path),
        [a, b],
      );
      assert.equal(runText(ROOT, id) ?? '', before);
      const gone = unwired[0]?.path ?? '';
      await refusedBy(() => typedFrom(ROOT, ['factory', 'volume', 'rm', f, gone]), 'NotFound', { kind: 'Volume' }, gone);
      await refusedBy(() => typedFrom(ROOT, ['factory', 'volume', 'rm', f, a]), 'Conflict', { kind: 'Volume' }, 'nemia edit factories/');
      assert.equal(runRecord(ROOT, id).repo, a, 'the run works on the repository build is wired to');
      await typedFrom(ROOT, ['factory', 'attach', f, path.basename(build), '--repo', path.basename(b)]);
      const wired = recordText(ROOT, file);
      await refusedBy(() => typedFrom(ROOT, ['factory', 'volume', 'rm', f, a]), 'Conflict', { kind: 'Volume' }, id, `nemia cancel ${id}`);
      await refusedBy(
        () => typedFrom(ROOT, ['factory', 'volume', 'add', f, `${a}:ro`]),
        'Conflict',
        { kind: 'Volume' },
        id,
        `nemia cancel ${id}`,
      );
      assert.equal(recordText(ROOT, file), wired, 'nothing written');
      await typedFrom(ROOT, ['factory', 'attach', f, path.basename(build), '--repo', path.basename(a)]);
    },
  );
  s.test(
    '`nemia edit factories/<factory>` writes a harness setting into the file, listed and kept by a wiring change; REFUSED a widening key or on default',
    async () => {
      const f = path.basename(file, '.json');
      const off = { commit: '', pr: '' };
      await typedFrom(ROOT, ['factory', 'setting', 'set', f, 'claude.attribution', JSON.stringify(off)]);
      assert.deepEqual(fileOf(f).harnessSettings, { claude: { attribution: off } });
      assert.deepEqual((fileOf(f) as { later: unknown }).later, { kept: true }, 'every other key kept');
      const before = recordText(ROOT, file);
      await refusedBy(() => typedFrom(ROOT, ['factory', 'setting', 'set', f, 'claude.permissions', '{"allow":["Bash(*)"]}']), 'Invalid', {
        kind: 'Factory',
        reason: 'FieldValueInvalid',
        field: 'spec.harnessSettings',
      });
      await refusedBy(() => typedFrom(ROOT, ['factory', 'setting', 'set', f, 'codex.model', '"x"']), 'Invalid', {
        kind: 'Factory',
        reason: 'FieldValueInvalid',
        field: 'spec.harnessSettings',
      });
      await refusedBy(() => typedFrom(ROOT, ['factory', 'setting', 'set', f, 'claude.language', 'french']), 'Invalid', {}, 'french');
      await refusedBy(() => typedFrom(ROOT, ['factory', 'setting', 'set', 'default', 'claude.attribution', 'false']), 'Conflict', {
        kind: 'Factory',
      });
      assert.equal(recordText(ROOT, file), before, 'nothing written');
      await typedFrom(ROOT, ['factory', 'detach', f, 'notes']);
      await typedFrom(ROOT, ['factory', 'attach', f, 'notes']);
      assert.deepEqual(fileOf(f).harnessSettings, { claude: { attribution: off } }, 'a wiring change keeps the settings');
    },
  );
  s.test(
    "a run started then freezes the settings, says them, and files them to each Claude Code step's session; a setting removed after changes no run started",
    async () => {
      const f = path.basename(file, '.json');
      const out = await startTypedFrom(b, ['start', 'x', '--workflows', build, '--factory', f, '--no-worktree']);
      const id = startedId(out);
      assert.deepEqual(runRecord(ROOT, id).harnessSettings, { claude: { attribution: { commit: '', pr: '' } } });
      assert.deepEqual(out.facts.settings, ['claude.attribution'], 'the start says the settings it froze');
      await stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));
      const filed = stage.board().specs.filter((spec) => Object.values(runRecord(ROOT, id).steps).some((st) => st.taskId === spec.id));
      assert.ok(filed.length, 'a step was filed');
      for (const spec of filed) {
        const settings = spec.config?.claude?.settings;
        assert.deepEqual(JSON.parse(settings ?? '{}').attribution, { commit: '', pr: '' }, spec.id);
      }
      const record = runText(ROOT, id) ?? '';
      await typedFrom(ROOT, ['factory', 'setting', 'rm', f, 'claude.attribution']);
      assert.equal('harnessSettings' in fileOf(f), false, 'the key is gone once none is left');
      assert.equal(runText(ROOT, id) ?? '', record);
    },
  );
  s.test(
    "a run started then freezes its workflow's cost line, and no other's; a run in the default factory has none; a line changed after changes no run started",
    async () => {
      const f = path.basename(file, '.json');
      const start = async (cwd: string, ...factory: string[]) =>
        runRecord(ROOT, startedId(await startTypedFrom(cwd, ['start', 'x', '--workflows', build, ...factory, '--no-worktree'])));
      await typedFrom(ROOT, ['factory', 'cost-line', 'set', f, 'notes', '30']);
      assert.equal((await start(b, '--factory', f)).costLine, undefined, "notes' line is not build's");
      await typedFrom(ROOT, ['factory', 'cost-line', 'set', f, 'build', '80']);
      const frozen = await start(b, '--factory', f);
      assert.equal(frozen.costLine, 80);
      assert.equal((await start(aRepo())).costLine, undefined, 'a run in the default factory');
      const record = runText(ROOT, frozen.id) ?? '';
      await typedFrom(ROOT, ['factory', 'cost-line', 'set', f, 'build', '95']);
      await typedFrom(ROOT, ['factory', 'cost-line', 'rm', f, 'notes']);
      assert.equal(runText(ROOT, frozen.id) ?? '', record, 'the run keeps the line it began with');
      await refusedBy(() => typedFrom(ROOT, ['factory', 'detach', f, 'build']), 'Invalid', { kind: 'Factory' });
      await typedFrom(ROOT, ['factory', 'cost-line', 'rm', f, 'build']);
      assert.equal('costLines' in fileOf(f), false, 'the key is gone once none is left');
    },
  );
  s.test('REFUSED: a start in a factory whose file a person gave a widening setting by hand, naming it, and no run written', async () => {
    const f = path.basename(file, '.json');
    const before = recordText(ROOT, file);
    plantFactory(ROOT, f, JSON.stringify({ ...fileOf(f), harnessSettings: { claude: { hooks: {} } } }));
    const runs = runsWritten();
    await refusedBy(() => startTypedFrom(b, ['start', 'x', '--workflows', build, '--factory', f, '--no-worktree']), 'Invalid', {
      kind: 'Factory',
      reason: 'FieldValueInvalid',
      field: 'harnessSettings',
    });
    assert.deepEqual(runsWritten(), runs);
    plantFactory(ROOT, f, before ?? '');
  });
  s.test('of two repositories: the one its wiring names, wherever it is typed and whatever --repo names, saying so', async () => {
    const inside = await startTypedFrom(b, ['start', 'x', '--workflows', build, '--factory', 'pipao', '--no-worktree']);
    assert.equal(runRecord(ROOT, startedId(inside)).repo, a);
    const named = await startTypedFrom(ROOT, ['start', 'x', '--workflows', build, '--factory', 'pipao', '--repo', b, '--no-worktree']);
    assert.equal(runRecord(ROOT, startedId(named)).repo, a);
    assert.deepEqual(
      [named.repoFoundFactory, named.facts.workflow, named.facts.repo],
      [b, 'build', a],
      '--repo only found the factory, whose wiring places build on a',
    );
    const elsewhere = await startTypedFrom(ROOT, ['start', 'x', '--workflows', build, '--factory', 'pipao', '--no-worktree']);
    assert.equal(runRecord(ROOT, startedId(elsewhere)).repo, a, 'typed outside its repositories, on the one wired');
  });
  s.test('a factory of one repository gives the run its repository, from any directory', async () => {
    const c = aRepo();
    await typedFrom(ROOT, ['factory', 'add', 'mono', '--volume', `${c}:rw`]);
    attachWorkflowAt(ROOT, { factory: 'mono', workflow: 'build' });
    hired('mono');
    assert.equal(factoriesNow(ROOT, repoFor('mono', undefined, ROOT)), c);
    assert.equal(
      factoriesNow(ROOT, repoFor('mono', '/elsewhere', ROOT)),
      '/elsewhere',
      'a repository named is kept, for the start to judge',
    );
    assert.equal(factoriesNow(ROOT, repoFor(undefined, undefined, ROOT)), ROOT);
    const out = await startTypedFrom(ROOT, ['start', 'build it', '--workflows', build, '--factory', 'mono', '--no-worktree']);
    assert.deepEqual([runRecord(ROOT, startedId(out)).repo, runRecord(ROOT, startedId(out)).factory], [c, 'mono']);
    assert.deepEqual(
      [out.facts.factory, out.facts.repo, out.facts.repository],
      ['mono', c, true],
      'the start says its factory and the repository it is on',
    );
    const mono = readFactoriesAt(ROOT).find((l) => l.name === 'mono');
    assert.deepEqual(mono !== undefined && !('error' in mono) ? workedOn(mono) : undefined, [c], 'listed by name, not as filed');
  });
  s.test('a folder team started in the factory names it and works on no repository', async () => {
    const notes = path.join(path.dirname(build), 'notes');
    fs.mkdirSync(notes);
    fs.writeFileSync(path.join(notes, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    fs.writeFileSync(path.join(notes, 'write.md'), '---\nkind: step\nworkspace: folder\nagent: implementer\n---\nWrite it.\n');
    const folder = await runPlaced(startRun({ brief: 'a note', repo: ROOT, workflowDir: notes, factory: 'pipao' }));
    assert.deepEqual([folder.place?.kind, folder.factory, runRecord(ROOT, folder.id).repo], ['folder', 'pipao', undefined]);
  });
  s.test(
    'with WF_DEFAULT_FACTORY_STARTS=1, a start no factory holds is in the default factory: plain sessions, no factory recorded',
    async () => {
      plantFactory(ROOT, 'default', '{"volumes": [], "hires": {"build/implement": "shipper"}}\n');
      const loose = aRepo();
      for (const factory of [undefined, 'default']) {
        const started = await runPlaced(
          startRun({ brief: 'build it', repo: loose, workflowDir: build, isolate: false, ...(factory ? { factory } : {}) }),
        );
        const steps = Object.fromEntries(stepsOfRecord(ROOT, started.id).map((st) => [st.name, st]));
        assert.deepEqual([steps.implement.agent, steps.review.agent], [undefined, undefined], String(factory));
        assert.equal(steps.implement.body, 'Build what was asked.');
        assert.deepEqual(['factory' in started, started.repo, 'factory' in runRecord(ROOT, started.id)], [false, loose, false]);
      }
      const typed = runRecord(ROOT, startedId(await startTypedFrom(loose, ['start', 'build it', '--workflows', build, '--no-worktree'])));
      assert.deepEqual(['factory' in typed, typed.repo], [false, loose]);
      dropFactory(ROOT, 'default');
    },
  );
  s.test('`nemia delete factories/<name>` removes the record, its rules and its instruction, and nothing of another factory', async () => {
    const rules = writeRules(ROOT, { name: 'pipao' }, 'Be kind.');
    setInstructionAt(ROOT, { factory: 'pipao', at: { store: true } });
    writeInstructionText(ROOT, 'pipao', 'Ship small.');
    const mono = factoryText(ROOT, 'mono');
    await typedFrom(ROOT, ['factory', 'rm', 'pipao']);
    assert.deepEqual([fs.existsSync(rules), fs.existsSync(path.join(FACTORIES, 'pipao'))], [false, false]);
    assert.deepEqual(factoryFiles(), ['mono']);
    assert.deepEqual(factoryText(ROOT, 'mono'), mono);
    plantFactory(ROOT, 'torn', '{');
    await typedFrom(ROOT, ['factory', 'rm', 'torn']);
    await typedFrom(ROOT, ['factory', 'rm', 'mono']);
    assert.deepEqual(factoryFiles(), []);
  });
  s.test('REFUSED: an rm of a name with no factory touches no folder of that name', async () => {
    fs.mkdirSync(path.join(FACTORIES, 'orphan'), { recursive: true });
    fs.writeFileSync(path.join(FACTORIES, 'orphan', 'NEMIA.md'), 'kept\n');
    await refusedBy(() => typedFrom(ROOT, ['factory', 'rm', 'orphan']), 'NotFound', { kind: 'Factory' }, 'orphan');
    assert.ok(fs.existsSync(path.join(FACTORIES, 'orphan', 'NEMIA.md')), 'a refused rm leaves the folder');
    fs.rmSync(path.join(FACTORIES, 'orphan'), { recursive: true });
  });
});

describe('a start in a factory refused step by step, each naming its fix, until it starts', () => {
  let repo!: string;
  let build!: string;
  let dev!: string;
  beforeAll(() => {
    const t = teardowns();
    ({ repo, build, dev } = fresh([]));
    return t.end;
  });
  const s = story(test);
  const start = (factory = 'pipao') => runPlaced(startRun({ brief: 'build it', repo, workflowDir: build, isolate: false, factory }));
  s.test('REFUSED: a factory that has attached no workflow offers none, naming the attach, never the default factory', async () => {
    const said = await startRefused(start, 'Invalid', { kind: 'Factory', reason: 'Unoffered', field: 'payload.workflow' });
    assert.ok(!said.includes('default factory'), "only the factory's own fix");
  });
  s.test('REFUSED: a workflow it has not attached, before its steps are judged, naming what it offers', async () => {
    attachWorkflowAt(ROOT, { factory: 'pipao', workflow: 'dev' });
    await startRefused(start, 'Invalid', { kind: 'Factory', reason: 'Unoffered', field: 'payload.workflow' });
    attachWorkflowAt(ROOT, { factory: 'pipao', workflow: 'build' });
    detached(ROOT, 'pipao', 'dev');
    await startRefused(
      () => runPlaced(startRun({ brief: 'dev it', repo, workflowDir: dev, isolate: false, factory: 'pipao' })),
      'Invalid',
      { kind: 'Factory', reason: 'Unoffered', field: 'payload.workflow' },
    );
  });
  s.test('REFUSED: once attached, every step no one fills, a hire line for each', async () => {
    await startRefused(
      start,
      'Invalid',
      { kind: 'Factory', reason: 'Unfilled' },
      'build',
      'pipao',
      'implement, review',
      'nemia apply -f hire.yaml -n pipao (a Hire named build.review)',
    );
  });
  s.test("REFUSED: hires into another workflow's steps of the same names fill none of this one's", async () => {
    for (const workflow of ['builder', 'other']) attachWorkflowAt(ROOT, { factory: 'pipao', workflow });
    hireAgentAt(ROOT, { factory: 'pipao', agent: 'implementer', step: 'other/implement' });
    hireAgentAt(ROOT, { factory: 'pipao', agent: 'reviewer', step: 'builder/review' });
    hireAgentAt(ROOT, { factory: 'pipao', agent: 'reviewer', step: 'build/review' });
    const said = await startRefused(
      start,
      'Invalid',
      { kind: 'Factory', reason: 'Unfilled' },
      'implement',
      'nemia apply -f hire.yaml -n pipao',
    );
    assert.ok(!said.includes('a Hire named build.review'), 'review is filled');
  });
  s.test('REFUSED: a hire of an agent there is not, naming the agents there are', async () => {
    hireAgentAt(ROOT, { factory: 'pipao', agent: 'ada', step: 'build/implement' });
    await startRefused(start, 'Invalid', { reason: 'FieldValueNotFound', field: 'steps[implement].agent' });
  });
  s.test('REFUSED: Nemia is never a hire, her folder and her words in the store being no agent', async () => {
    fs.mkdirSync(path.join(ROOT, 'nemia'), { recursive: true });
    fs.copyFileSync(nemiaDefinition(), path.join(ROOT, 'nemia', 'nemia.md'));
    fs.mkdirSync(path.join(ROOT, 'custom-instructions'), { recursive: true });
    fs.writeFileSync(path.join(ROOT, 'custom-instructions', 'nemia.md'), 'Answer in French.\n');
    hireAgentAt(ROOT, { factory: 'pipao', agent: 'nemia', step: 'build/implement' });
    await startRefused(start, 'Invalid', { reason: 'FieldValueNotFound', field: 'steps[implement].agent' });
  });
  s.test('REFUSED: a hire into a step whose file names its own agent, naming both and the fire', async () => {
    hireAgentAt(ROOT, { factory: 'pipao', agent: 'implementer', step: 'build/implement' });
    hireAgentAt(ROOT, { factory: 'pipao', agent: 'implementer', step: 'build/named' });
    await startRefused(start, 'Invalid', { reason: 'FieldValueInvalid', field: 'steps[named].agent' });
    fireAgentAt(ROOT, { factory: 'pipao', step: 'build/named' });
  });
  s.test('REFUSED: a factory the store does not have is NotFound, naming those it has', async () => {
    await startRefused(() => start('nope'), 'NotFound', { kind: 'Factory' }, 'nope', 'pipao');
  });
  s.test("REFUSED: a repository outside the factory, naming the factory's list, the --repo and the volume's add", async () => {
    const other = aRepo();
    const said = await startRefused(
      () => runPlaced(startRun({ brief: 'build it', repo: other, repoNamed: true, workflowDir: build, isolate: false, factory: 'pipao' })),
      'Invalid',
      { reason: 'FieldValueInvalid', field: 'query.repo' },
    );
    assert.ok(!said.includes('default factory'), "only the factory's own fix");
  });
  s.test('REFUSED: `nemia start` reads --factory once', () => {
    const factoryOf = (...argv: string[]) => parseArgv(START.spec, ['build it', ...argv])?.factory;
    assert.deepEqual([factoryOf('--factory', 'pipao'), factoryOf('--factory=pipao'), factoryOf()], ['pipao', 'pipao', undefined]);
    assert.throws(
      () => factoryOf('--factory', 'pipao', '--factory', 'nemia'),
      (err: Refusal) => {
        assert.deepEqual([err._tag, err.exitCode], ['Invalid', 2]);
        assert.deepEqual(
          (err as { details?: { causes?: { reason: string; field?: string }[] } }).details?.causes?.map(({ reason, field }) => [
            reason,
            field,
          ]),
          [['FieldValueInvalid', undefined]],
        );
        return true;
      },
    );
  });
  s.test('every step filled, it starts', async () => {
    assert.equal((await start()).factory, 'pipao');
  });
  s.test('REFUSED as shipped: no --factory in a folder two factories hold, naming each and the fix, no worktree made', async (sub) => {
    asShipped(sub);
    const shared = aRepo();
    filed('a', shared);
    filed('b', shared);
    const trees = worktrees(shared);
    await startRefused(() => startTypedFrom(shared, ['start', 'build it', '--workflows', build]), 'Invalid', {
      kind: 'Factory',
      reason: 'FieldValueInvalid',
      field: 'folder',
    });
    assert.equal(worktrees(shared), trees, 'no worktree made');
    const run = runRecord(
      ROOT,
      startedId(await startTypedFrom(shared, ['start', 'build it', '--workflows', build, '--factory', 'b', '--no-worktree'])),
    );
    assert.equal(run.factory, 'b', '--factory picks one');
  });
  s.test('REFUSED as shipped: nested repositories of two factories are two holders, with no deepest chosen', async (sub) => {
    asShipped(sub);
    const outer = aRepo();
    const inner = path.join(outer, 'inner');
    fs.mkdirSync(inner);
    stand().world.repository(inner, {});
    filed('outer', outer);
    filed('inner', inner);
    await startRefused(() => startTypedFrom(inner, ['start', 'build it', '--workflows', build, '--no-worktree']), 'Invalid', {
      kind: 'Factory',
      reason: 'FieldValueInvalid',
      field: 'folder',
    });
  });
  s.test('REFUSED as shipped: no --factory in a repository no factory holds, naming --factory and the add', async (sub) => {
    asShipped(sub);
    const loose = aRepo();
    await startRefused(() => startTypedFrom(loose, ['start', 'build it', '--workflows', build, '--no-worktree']), 'Invalid', {
      kind: 'Factory',
      reason: 'FieldValueNotFound',
      field: 'folder',
    });
  });
  s.test(
    'REFUSED as shipped: `nemia start <folder>` where no factory, or two, holds the folder, before its first card starts',
    async (sub) => {
      asShipped(sub);
      const plan = aPlanOf(build);
      await startRefused(() => startTypedFrom(aRepo(), ['start', plan]), 'Invalid', {
        kind: 'Factory',
        reason: 'FieldValueNotFound',
        field: 'folder',
      });
      const shared = aRepo();
      filed('c', shared);
      filed('d', shared);
      await startRefused(() => startTypedFrom(ROOT, ['start', plan, '--repo', shared]), 'Invalid', {
        kind: 'Factory',
        reason: 'FieldValueInvalid',
        field: 'folder',
      });
    },
  );
  s.test('REFUSED: `nemia start --factory default`, with WF_DEFAULT_FACTORY_STARTS=1 and as shipped', async (sub) => {
    const typed = ['start', 'x', '--workflows', build, '--factory', 'default', '--no-worktree'];
    await startRefused(() => startTypedFrom(repo, typed), 'Invalid', { kind: 'Factory' }, '`default`', '--factory <name>', 'pipao');
    asShipped(sub);
    await startRefused(() => startTypedFrom(repo, typed), 'Invalid', { kind: 'Factory' }, '`default`', '--factory <name>', 'pipao');
  });
  s.test('REFUSED with WF_DEFAULT_FACTORY_STARTS=1 all the same: a folder two factories hold', async () => {
    const shared = aRepo();
    filed('e', shared);
    filed('f', shared);
    await startRefused(() => startTypedFrom(shared, ['start', 'x', '--workflows', build, '--no-worktree']), 'Invalid', {
      kind: 'Factory',
      reason: 'FieldValueInvalid',
      field: 'folder',
    });
  });
});

test('the workspaces a refused start is compared by are read off the place: one cut under the store lists, and the reading changes', () => {
  const repo = aRepo();
  const none = worktrees(repo);
  const at = path.join(ROOT, 'worktrees', 'cut-by-hand', 'implement');
  const made = stand().place.askNow('make', { repo, at, run: 'cut-by-hand', leaf: 'implement', from: 'main', also: [] });
  assert.ok('answer' in made, JSON.stringify(made));
  assert.notEqual(worktrees(repo), none, 'a workspace cut since is a reading that differs');
  assert.deepEqual(JSON.parse(worktrees(repo)), [fs.realpathSync(at)]);
});

describe('an inbox card started in its factory, or refused with the card kept', () => {
  let repo!: string;
  let build!: string;
  beforeAll(() => {
    const t = teardowns();
    ({ repo, build } = fresh());
    hired();
    teamIn(repo);
    return t.end;
  });
  const s = story(test);
  const teamIn = (at: string) => {
    fs.cpSync(path.dirname(build), path.join(at, 'workflows'), { recursive: true });
    return at;
  };
  s.test('`nemia start <card> --factory` starts it in the factory, on its one repository from any directory, and keeps it', async () => {
    const card = aCard('build-it', 'Build it.\n');
    const out = await startTypedFrom(ROOT, ['start', card, '--workflows', 'build', '--factory', 'pipao', '--no-worktree']);
    const run = runRecord(ROOT, startedId(out));
    assert.deepEqual([run.factory, run.repo, run.from], ['pipao', repo, { inbox: 'build-it' }]);
    assert.deepEqual(
      [out.facts.factory, out.facts.repo, out.facts.repository],
      ['pipao', repo, true],
      'the start says its factory and the repository it is on',
    );
    assert.ok(cardText(ROOT, path.basename(card, '.md')) !== null, 'the card is kept');
  });
  s.test("a card's factory: starts it there, its workflow: found in the factory's repository; --factory is over it", async () => {
    aCard('in-pipao', '---\nworkflow: build\nfactory: pipao\n---\nBuild it.\n');
    const run = runRecord(
      ROOT,
      startedId(await startTypedFrom(ROOT, ['start', path.join(inboxDir(ROOT), 'in-pipao.md'), '--no-worktree'])),
    );
    assert.deepEqual([run.factory, run.repo, run.workflowDir], ['pipao', repo, path.join(repo, 'workflows', 'build')]);
    const other = teamIn(aRepo());
    filed('other', other);
    aCard('over', '---\nfactory: pipao\n---\nBuild it.\n');
    const over = await runPlaced(startFromInbox({ name: 'over', workflow: 'build', callerRepo: ROOT, isolate: false, factory: 'other' }));
    assert.deepEqual([over.run.factory, runRecord(ROOT, over.run.id).repo], ['other', other]);
  });
  s.test(
    "a card's `gate:` starts its run as `--gate` does, its workflow read with the factory's hires: a hired step's `skills:` holds",
    async () => {
      const skilled = path.join(repo, 'workflows', 'skilled');
      fs.mkdirSync(skilled);
      fs.writeFileSync(path.join(skilled, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
      fs.writeFileSync(
        path.join(skilled, 'implement.md'),
        '---\nkind: step\nplace: git\nskills: review-a-change\n---\nBuild what was asked.\n',
      );
      fs.writeFileSync(path.join(skilled, 'review.md'), '---\nkind: step\nafter: implement\nplace: git\n---\nReview it.\n');
      addFactoryAt(ROOT, { name: 'acme', volumes: [repo].map((r) => `${r}:rw`) });
      attachWorkflowAt(ROOT, { factory: 'acme', workflow: 'skilled' });
      hireAgentAt(ROOT, { factory: 'acme', agent: 'implementer', step: 'skilled/implement' });
      hireAgentAt(ROOT, { factory: 'acme', agent: 'reviewer', step: 'skilled/review' });
      aCard('gated-by-card', '---\nworkflow: skilled\nfactory: acme\ngate: review\n---\nBuild it.\n');
      aCard('gated-by-flag', '---\nworkflow: skilled\nfactory: acme\n---\nBuild it.\n');
      const byCard = runRecord(ROOT, startedId(await startTypedFrom(ROOT, ['start', 'gated-by-card', '--no-worktree'])));
      const byFlag = runRecord(
        ROOT,
        startedId(await startTypedFrom(ROOT, ['start', 'gated-by-flag', '--gate', 'review', '--no-worktree'])),
      );
      const filed = (run: typeof byCard) => [run.factory, run.workflowDir, run.gates];
      assert.deepEqual(filed(byCard), ['acme', skilled, ['review']]);
      assert.deepEqual(filed(byFlag), filed(byCard), 'the flag files the same run');
    },
  );
  s.test(
    '`nemia start <name>` of a card starts it as its path does; a name no card has is a brief, a file of that name over it',
    async () => {
      const before = await runPlaced(startRun({ brief: 'read first', repo, workflowDir: build, isolate: false, factory: 'pipao' }));
      const card = aCard('by-its-name', `---\nworkflow: build\nfactory: pipao\nfrom: ${before.id}\n---\nBuild it by name.\n`);
      const elsewhere = fs.mkdtempSync(path.join(ROOT, 'typed-'));
      const run = runRecord(ROOT, startedId(await startTypedFrom(elsewhere, ['start', 'by-its-name', '--no-worktree'])));
      assert.deepEqual(
        [run.brief, run.factory, run.workflowDir, run.context, run.from],
        ['Build it by name.', 'pipao', path.join(repo, 'workflows', 'build'), [before.id], { inbox: 'by-its-name' }],
      );
      assert.ok(cardText(ROOT, path.basename(card, '.md')) !== null, 'the card is kept');
      const flags = ['--factory', 'pipao', '--workflows', build, '--no-worktree'];
      const text = runRecord(ROOT, startedId(await startTypedFrom(elsewhere, ['start', 'no-such-card', ...flags])));
      assert.deepEqual([text.brief, 'from' in text], ['no-such-card', false], 'a name no card has stays a text brief');
      const shadowed = aCard('shadowed', 'From the card.\n');
      fs.writeFileSync(path.join(elsewhere, 'shadowed'), 'From the file.\n');
      const file = runRecord(ROOT, startedId(await startTypedFrom(elsewhere, ['start', 'shadowed', ...flags])));
      assert.equal(file.brief, 'From the file.', 'a file of that name where it is typed is the brief');
      assert.ok(cardText(ROOT, path.basename(shadowed, '.md')) !== null, 'the card of that name stays in the inbox');
    },
  );
  s.test(
    'a card of a factory of two repositories runs on the one its wiring names, wherever it is started; REFUSED unwired, the card kept',
    async () => {
      const [first, second] = [teamIn(aRepo()), teamIn(aRepo())];
      filed('duo', first, second);
      const card = aCard('in-duo', '---\nfactory: duo\n---\nBuild it.\n');
      await startRefused(
        () => runPlaced(startFromInbox({ name: 'in-duo', workflow: 'build', callerRepo: first, isolate: false })),
        'Invalid',
        { kind: 'Card', reason: 'FieldValueNotSupported', field: 'spec.workflow' },
      );
      assert.ok(cardText(ROOT, path.basename(card, '.md')) !== null, 'the card is left in the inbox');
      attachWorkflowAt(ROOT, { factory: 'duo', workflow: 'build', repo: path.basename(second) });
      const wired = await runPlaced(startFromInbox({ name: 'in-duo', workflow: 'build', callerRepo: first, isolate: false }));
      assert.deepEqual([runRecord(ROOT, wired.run.id).repo, wired.run.factory], [second, 'duo']);
    },
  );
  s.test("REFUSED: a card's factory: the store does not have, and one not offering its workflow, the cards kept", async () => {
    const nosuch = aCard('nosuch', '---\nfactory: nosuch\n---\nBuild it.\n');
    await startRefused(
      () => runPlaced(startFromInbox({ name: 'nosuch', workflow: 'build', callerRepo: repo, isolate: false })),
      'NotFound',
      { kind: 'Factory' },
      'nosuch',
      'pipao',
    );
    addFactoryAt(ROOT, { name: 'devs', volumes: [repo].map((r) => `${r}:rw`) });
    attachWorkflowAt(ROOT, { factory: 'devs', workflow: 'dev' });
    const unattached = aCard('unattached', '---\nfactory: devs\n---\nBuild it.\n');
    await startRefused(
      () => runPlaced(startFromInbox({ name: 'unattached', workflow: 'build', callerRepo: repo, isolate: false })),
      'Invalid',
      { kind: 'Card', reason: 'FieldValueNotSupported', field: 'spec.workflow' },
    );
    assert.ok(
      [nosuch, unattached].every((card) => cardText(ROOT, path.basename(card, '.md')) !== null),
      'both cards are left in the inbox',
    );
  });
  s.test('with WF_DEFAULT_FACTORY_STARTS=1, a card naming no factory records none, on the repository it is started in', async () => {
    const other = teamIn(aRepo());
    aCard('no-key', 'Build it.\n');
    const { run } = await runPlaced(startFromInbox({ name: 'no-key', workflow: 'build', callerRepo: other, isolate: false }));
    assert.deepEqual(['factory' in runRecord(ROOT, run.id), runRecord(ROOT, run.id).repo], [false, other]);
  });
  s.test(
    'REFUSED: a card that says factory: default, or started with --factory default, even with WF_DEFAULT_FACTORY_STARTS=1',
    async () => {
      const other = aRepo();
      const card = aCard('by-name', '---\nfactory: default\n---\nBuild it.\n');
      await startRefused(
        () => runPlaced(startFromInbox({ name: 'by-name', workflow: 'build', callerRepo: other, isolate: false })),
        'Invalid',
        { kind: 'Card', reason: 'FieldValueNotSupported', field: 'metadata.namespace' },
      );
      aCard('plain', 'Build it.\n');
      await startRefused(
        () =>
          runPlaced(
            startFromInbox({
              name: 'plain',
              workflow: 'build',
              callerRepo: other,
              isolate: false,
              factory: 'default',
              fix: '--factory <name>',
            }),
          ),
        'Invalid',
        { kind: 'Card', reason: 'FieldValueNotSupported', field: 'metadata.namespace' },
      );
      assert.ok(cardText(ROOT, path.basename(card, '.md')) !== null, 'the card is left in the inbox');
    },
  );
  s.test(
    'REFUSED as shipped: a card naming no factory, though one alone holds where it is typed; --factory or its factory: starts it',
    async (sub) => {
      asShipped(sub);
      const card = aCard('loose', `---\nrepo: ${repo}\n---\nBuild it.\n`);
      await startRefused(() => startTypedFrom(repo, ['start', card, '--workflows', 'build', '--no-worktree']), 'Invalid', {
        kind: 'Card',
        reason: 'FieldValueRequired',
        field: 'metadata.namespace',
      });
      assert.ok(cardText(ROOT, path.basename(card, '.md')) !== null, 'the card stays in the inbox');
      const flagged = runRecord(
        ROOT,
        startedId(await startTypedFrom(repo, ['start', card, '--workflows', 'build', '--factory', 'pipao', '--no-worktree'])),
      );
      assert.equal(flagged.factory, 'pipao');
      const own = aCard('own', '---\nfactory: pipao\n---\nBuild it.\n');
      assert.equal(
        runRecord(ROOT, startedId(await startTypedFrom(ROOT, ['start', own, '--workflows', 'build', '--no-worktree']))).factory,
        'pipao',
      );
    },
  );
});

describe("a card and a brief work on the repository the factory's wiring names, never one a card or --repo names", () => {
  let dev!: string;
  let a!: string;
  let b!: string;
  beforeAll(() => {
    const t = teardowns();
    ({ dev } = aTeam());
    [a, b] = [withTeam(aRepo()), withTeam(aRepo())];
    addFactoryAt(ROOT, { name: 'f', volumes: [a, b].map((r) => `${r}:rw`) });
    attachWorkflowAt(ROOT, { factory: 'f', workflow: 'dev' });
    return t.end;
  });
  const s = story(test);
  const withTeam = (repo: string) => {
    fs.cpSync(path.dirname(dev), path.join(repo, 'workflows'), { recursive: true });
    return repo;
  };
  s.test('REFUSED: a card of a factory of two repositories that names none for its workflow, naming the attach', async () => {
    const card = aCard('pick', '---\nworkflow: dev\nfactory: f\n---\nPick a repository.\n');
    await startRefused(() => startTypedFrom(ROOT, ['start', 'pick']), 'Invalid', {
      kind: 'Card',
      reason: 'FieldValueNotSupported',
      field: 'spec.workflow',
    });
    assert.ok(cardText(ROOT, path.basename(card, '.md')) !== null, 'the card is kept');
  });
  s.test("after `nemia edit factories/f <b>`, a card's run works on b; an old card's repo: is said and not read", async () => {
    await typedFrom(ROOT, ['factory', 'attach', 'f', 'dev', '--repo', path.basename(b)]);
    const run = runRecord(ROOT, startedId(await startTypedFrom(ROOT, ['start', 'pick'])));
    assert.deepEqual([run.factory, run.repo, run.workflowDir], ['f', b, path.join(b, 'workflows', 'dev')]);
    aCard('old', `---\nworkflow: dev\nrepo: ${a}\nfactory: f\n---\nAn old card.\n`);
    const out = await startTypedFrom(ROOT, ['start', 'old']);
    assert.equal(runRecord(ROOT, startedId(out)).repo, b);
    assert.equal(out.ignoredRepo, a, "the card's retired repo: is said not read");
  });
  s.test('`nemia start "x" --workflows dev --repo <a>` starts on b, saying --repo only found the factory', async () => {
    const out = await startTypedFrom(ROOT, ['start', 'x', '--workflows', 'dev', '--repo', a]);
    assert.deepEqual([runRecord(ROOT, startedId(out)).factory, runRecord(ROOT, startedId(out)).repo], ['f', b]);
    assert.deepEqual(
      [out.repoFoundFactory, out.facts.factory, out.facts.workflow, out.facts.repo],
      [a, 'f', 'dev', b],
      '--repo only found the factory f, whose wiring places dev on b',
    );
  });
  s.test('REFUSED: `nemia start <card> --repo`, naming the attach, nothing started', async () => {
    aCard('with-repo', '---\nworkflow: dev\nfactory: f\n---\nStarted with a repo.\n');
    await startRefused(() => startTypedFrom(ROOT, ['start', 'with-repo', '--repo', a]), 'Invalid', {
      kind: 'Card',
      reason: 'FieldValueNotSupported',
      field: 'query.repo',
    });
  });
  s.test('a factory of one repository: a card naming none starts on it, with no --repo on the attach', async () => {
    const c = withTeam(aRepo());
    addFactoryAt(ROOT, { name: 'g', volumes: [c].map((r) => `${r}:rw`) });
    attachWorkflowAt(ROOT, { factory: 'g', workflow: 'dev' });
    aCard('in-g', '---\nworkflow: dev\nfactory: g\n---\nOne repository.\n');
    const run = runRecord(ROOT, startedId(await startTypedFrom(ROOT, ['start', 'in-g'])));
    assert.deepEqual([run.factory, run.repo], ['g', c]);
  });
  s.test("a card's workflow by name that only yours holds starts from yours, on the factory's repository", async () => {
    const d = aRepo();
    addFactoryAt(ROOT, { name: 'h', volumes: [d].map((r) => `${r}:rw`) });
    attachWorkflowAt(ROOT, { factory: 'h', workflow: 'dev' });
    const yours = path.join(ROOT, 'workflows');
    fs.cpSync(path.dirname(dev), yours, { recursive: true });
    try {
      aCard('in-h', '---\nworkflow: dev\nfactory: h\n---\nFrom yours.\n');
      const run = runRecord(ROOT, startedId(await startTypedFrom(ROOT, ['start', 'in-h'])));
      assert.deepEqual([run.repo, run.workflowDir], [d, path.join(yours, 'dev')]);
    } finally {
      fs.rmSync(yours, { recursive: true, force: true });
    }
  });
});

describe('a factory whose workflow folder has a README and no WORKFLOW.md: a start refused naming the page to write, and nothing written', () => {
  let build!: string;
  beforeAll(() => {
    const t = teardowns();
    ({ build } = aTeam());
    fs.renameSync(path.join(build, 'WORKFLOW.md'), path.join(build, 'README.md'));
    filed('unpaged', aRepo());
    return t.end;
  });
  test('REFUSED: the start is Invalid, names WORKFLOW.md and its description, and writes no run', async () => {
    await startRefused(
      () => startTypedFrom(ROOT, ['start', 'build it', '--workflows', build, '--factory', 'unpaged', '--no-worktree']),
      'Invalid',
      { kind: 'Workflow', reason: 'FieldValueInvalid' },
    );
  });
});

describe("a start with no factory of a folder with a README and no WORKFLOW.md is refused as a factory's is", () => {
  let build!: string;
  beforeAll(() => {
    const t = teardowns();
    ({ build } = aTeam());
    fs.renameSync(path.join(build, 'WORKFLOW.md'), path.join(build, 'README.md'));
    return t.end;
  });
  test('REFUSED: the start is Invalid, names WORKFLOW.md and its description, and writes no run', async () => {
    await startRefused(() => startTypedFrom(ROOT, ['start', 'build it', '--workflows', build, '--no-worktree']), 'Invalid', {
      kind: 'Workflow',
      reason: 'FieldValueInvalid',
    });
  });
});

describe('a factory with no writable volume: a start refused naming the volume add, then one given a repository starts on it', () => {
  let build!: string;
  let notes!: string;
  let repo!: string;
  beforeAll(async () => {
    const t = teardowns();
    [notes, repo] = [scratch('wf-volume-notes-'), aRepo()];
    ({ build } = aTeam());
    await typedFrom(ROOT, ['factory', 'add', 'empty']);
    attachWorkflowAt(ROOT, { factory: 'empty', workflow: 'build' });
    hired('empty');
    return t.end;
  });
  const s = story(test);
  const startIn = () => startTypedFrom(ROOT, ['start', 'build it', '--workflows', build, '--factory', 'empty', '--no-worktree']);
  s.test('REFUSED: no volume at all, naming the volume add with :rw', async () => {
    await startRefused(startIn, 'Invalid', { reason: 'FieldValueInvalid', field: 'query.repo' });
  });
  s.test('REFUSED: a read-only volume alone works on nothing, naming the same add', async () => {
    await typedFrom(ROOT, ['factory', 'volume', 'add', 'empty', `${notes}:ro`]);
    await startRefused(startIn, 'Invalid', { reason: 'FieldValueInvalid', field: 'query.repo' });
  });
  s.test('given one writable volume, a start works on it, and mounts the read-only one', async () => {
    await typedFrom(ROOT, ['factory', 'volume', 'add', 'empty', `${repo}:rw`]);
    const record = runRecord(ROOT, startedId(await startIn()));
    assert.equal(record.repo, repo);
    assert.deepEqual(record.volumes, [{ path: notes, readOnly: true }]);
  });
});
