/**
 * The folders a step is filed beyond its workspace, on every filing — a person's stories on the stage (`story.ts`). A run started in a
 * factory freezes every repository of it but its own on its record, read-only (`factoryMounts`); a step's `writable:` folder is filed
 * writable for that step alone (`stepMounts`); a step whose `reads:` names the inbox is filed the store's inbox (`readsMounts`); a run
 * given an input files its inputs folder (`inputsMounts`); a step whose mode writes outside its directory only by rule its own files
 * directory (`ownMounts`), and any other step that directory for the system that runs it alone (`backendOnly`), with the repository its
 * worktree is cut from; and a step after another the folder each step before it handed over (`handedMounts`). Each is read-only but the
 * writable one, on the first filing, a try and a round, and named on the brief as it is mounted (`mountsLine`, `unnamed`); a later step
 * reads what was handed and writes none of it, as Claude Code holds a mount (`readsAt`, `writesAt`, in `mounted.ts`). Then where a run
 * mounts less: the default factory, a factory of one repository, a folder gone at start, a folder team, a remote agent, a run given no
 * input.
 *
 * Beside the stories, three tables: the start refused over a factory's folders, each by kind, exit 2 and its facts with no run written;
 * the pure readers of the folders; and `writable:` as a step's file is read.
 *
 * The store is the file's own, at `ROOT`, given as `ENV`.
 */
import { clearFactories, plantRun, runFolderNames, runIds, runText } from '../testing.ts';
import { frozenDir } from '../src/record/places.store.ts';
import { runRecord } from '../testing.ts';
import { beforeAll, describe, test, vi } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { TEAM_DEV, teamCopy } from './team.ts';
import { names, refusedFor } from './assessed.ts';
import { staged, story } from './story.ts';
import { CARD, filedOf, handedBy, INBOX, INPUT_FILE, INPUTS, readsAt, RUN_ARTIFACTS, writesAt, type Filed } from './mounted.ts';
import { factoryMounts, stepMounts } from '../src/factory/factory.ts';
import { mountsLine } from '../src/start/index.ts';
import { inputsMounts, readsMounts } from '../src/filed/filed.ts';
import { volumeMounts } from '../src/factory/volume/volume.ts';
import { handedMounts } from '../src/artifacts/artifacts.ts';
import { writesOutsideByRule } from '../src/workflow/index.ts';
import { parseWorkflow, agentsDir } from '../src/workflow.ts';
import { loadAgents } from '../src/agents/read.store.ts';
import { loadWorkflows } from '../src/workflows/workflows.store.ts';
import { advanceRun, retryRun, startRun, runWith } from '../src/runner.ts';
import { addFactoryAt, attachWorkflowAt, hireAgentAt, plantFactory } from '../testing.ts';
import { engineOf } from '../src/runtime-client.ts';
import { inputsDir } from '../src/record/record.store.ts';
import { artifactsDir } from '../src/store-files/paths.store.ts';
import { inboxViewOf } from '../src/tick/told.verb.ts';
import { main } from '../src/cli/main.ts';
import type { Env } from '../src/config/config.store.ts';
import { factsOf, typed as onHandler } from './typed.ts';
import type { Started } from '../src/start/commands.verb.ts';
import { COMMAND_WORDS } from 'objects';
import type { Place } from '../src/runner.ts';
import type { Engine } from '../src/cli/flags.ts';

const ROOT = scratch('wf-mounts-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_RUNS: '100' };
/**
 * A command line as a person types it: a verb the client holds (`objects`' `COMMAND_WORDS`) run on its entry's handler (`typed`), as the
 * api runs it; any other through this CLI's `main`.
 */
const typedOrMain = (argv: string[], e?: Engine, _demand?: unknown, place?: Place, env?: Env) =>
  (COMMAND_WORDS.some((w) => w.name === argv[0] || w.name.startsWith(`${argv[0]} `))
    ? onHandler(argv, e, undefined, place, env)
    : main(argv, e, undefined, place, env)) satisfies Promise<unknown>;
const stage = staged({ runWith, main: typedOrMain, engineOf, env: ENV });

type Mount = { path: string; readOnly: boolean; backendOnly?: true; ruled?: true };
type Refusal = Error & { _tag?: string; exitCode?: number; details?: { causes?: readonly { reason: string; field?: string }[] } };

/** Read-only mounts of `paths`, as a record and a filing hold them. */
const readOnly = (...paths: string[]) => paths.map((p) => ({ path: p, readOnly: true })) satisfies Mount[];

/** Writable mounts of `paths` the system that runs the session is given, and its harness told nothing of. */
const walledOnly = (...paths: string[]) => paths.map((p) => ({ path: p, readOnly: false, backendOnly: true as const })) satisfies Mount[];
/** A step's own files directory as a mode that writes outside its directory only by rule is filed it. */
const ruledOwn = (own: string) => ({ path: own, readOnly: false, ruled: true as const }) satisfies Mount;

/** A repository with one commit on `main`, in a folder named from `prefix`. */
function aRepo(prefix = 'repo-') {
  const repo = fs.mkdtempSync(path.join(ROOT, prefix));
  stage.place().world.repository(repo, { 'README.md': 'x\n' });
  return repo;
}

/** A workflow folder `name` in `team`, of `files`, each a step's file by its name. */
function workflow(team: string, name: string, files: Record<string, string>) {
  const dir = path.join(team, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  for (const [step, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, `${step}.md`), text);
  return dir;
}

/**
 * The tests' team with two more workflows: `plain`, implement then review, and `notes`, a folder team; the factory `trio` filed afresh
 * on three repositories, both attached, `plain` working on the first. Its repositories, sorted, the team and the two folders.
 */
function fresh() {
  clearFactories(ROOT);
  const team = teamCopy();
  const plain = workflow(team, 'plain', {
    implement: '---\nkind: step\nplace: git\nagent: implementer\n---\nBuild what was asked.\n',
    review: '---\nkind: step\nafter: implement\nplace: git\nagent: reviewer\n---\nReview it.\n',
  });
  const notes = workflow(team, 'notes', { write: '---\nkind: step\nworkspace: folder\nagent: implementer\n---\nWrite it.\n' });
  const repos = [aRepo(), aRepo(), aRepo()].sort();
  addFactoryAt(ROOT, { name: 'trio', volumes: repos.map((r) => `${r}:rw`) });
  attachWorkflowAt(ROOT, { factory: 'trio', workflow: 'plain', repo: path.basename(repos[0]) });
  attachWorkflowAt(ROOT, { factory: 'trio', workflow: 'notes' });
  return { repos, team, plain, notes } satisfies { repos: string[]; team: string; plain: string; notes: string };
}

/** `plain`'s implement step, rewritten to say `writable: <names>`. */
const writing = (plain: string, names: string) =>
  fs.writeFileSync(
    path.join(plain, 'implement.md'),
    `---\nkind: step\nplace: git\nagent: implementer\nwritable: ${names}\n---\nBuild it.\n`,
  );

const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };
/** A review's closeout, as its agent's schema asks: findings, and whether implement goes round again. */
const reviewed = (again: boolean) => ({ ...SIGNED, findings: [], again });

/** Each task the stage's engine was filed, by id, as the run handed it. */
const filings = () => new Map(stage.board().specs.map((spec) => [spec.id, spec]));
/** The task filed for `step` of the run `id` now. */
const filedFor = (id: string, step: string) => filings().get(runRecord(ROOT, id).steps[step].taskId!)!;
/** One pass of the run `id`, on the stage's engine. */
const pass = (id: string) => stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));

/** What `nemia start` answers: what its handler answered, and the facts the client words (`StartedAnswer`). */
const started = async (argv: string[]) => factsOf((await stage.main(['start', ...argv])) as Started);

/** What `nemia <argv>` prints, a line each. */
async function typed(argv: string[]) {
  const lines: string[] = [];
  const log = vi.spyOn(console, 'log');
  try {
    await stage.main(argv);
  } finally {
    lines.push(...log.mock.calls.map((args) => args.join(' ')));
    log.mockRestore();
  }
  return lines;
}

/** The runs in the store, by file. */
const runFiles = () => [...runFolderNames(ROOT), ...runIds(ROOT)].sort();

/**
 * The folders a filing mounts that its brief does not name as it mounts them: a writable one on the line that says it may be written, a
 * read-only one on a line that says it must not be. Each by its path. One only the system that runs the session is given is no news to it.
 */
const unnamed = (filing: { brief: string; config?: { mounts?: unknown } }) => {
  const lines = filing.brief.split('\n');
  const mounts = (filing.config?.mounts ?? []) as Mount[];
  return mounts
    .filter(
      (m) => !m.backendOnly && !lines.some((l) => l.includes(`\`${m.path}\``) && (m.readOnly ? /must not write/ : /you may write/).test(l)),
    )
    .map((m) => m.path) satisfies string[];
};

describe('mounts on every filing: a factory run whose implement writes one folder of it, reads the inbox and the inputs, then a review and an ending read what was handed', () => {
  let repos!: string[];
  let team!: string;
  let own!: string;
  let web!: string;
  let docs!: string;
  let wide!: string;
  let given!: string;
  let inbox!: string;
  beforeAll(() => {
    const t = teardowns();
    ({ repos, team } = fresh());
    [own, web, docs] = repos;
    wide = workflow(team, 'wide', {
      implement: `---\nkind: step\nplace: git\nagent: implementer\nwritable: ${path.basename(web)}\nreads: inbox\n---\nBuild what was asked.\n`,
      review: '---\nkind: step\nafter: implement\nplace: git\nagent: reviewer\nloop: implement\nrounds: 2\n---\nReview it.\n',
      ship: '---\nkind: step\nafter: review\nplace: git\nagent: shipper\ngate: true\n---\nShip it.\n',
    });
    attachWorkflowAt(ROOT, { factory: 'trio', workflow: 'wide', repo: path.basename(own) });
    given = path.join(ROOT, 'template-draft.md');
    fs.writeFileSync(given, 'the draft\n');
    return t.end;
  });
  const s = story(test);
  let id = '';
  let inputs = '';
  let frozen = '';
  let writes: Mount[] = [];
  let tried = '';
  s.test(
    'nemia start freezes the other repositories on the record read-only, and says them and the one implement alone writes',
    async () => {
      const out = await started(['build it', '--workflows', wide, '--factory', 'trio', '--repo', own, '--input', given]);
      id = out.id;
      const run = runRecord(ROOT, id);
      inputs = inputsDir(ROOT, run);
      inbox = inboxViewOf(ROOT, run);
      assert.deepEqual(run.mounts, readOnly(web, docs), 'read back');
      assert.deepEqual(JSON.parse(runText(ROOT, id) ?? '').mounts, readOnly(web, docs), 'as written');
      assert.deepEqual(out.facts.mounts, [web, docs], 'the start says the folders it mounts, in order');
      assert.deepEqual(out.facts.writable, [{ path: web, steps: ['implement'] }], 'and the one implement alone writes');
      assert.equal(out.notMounted, undefined, 'and none left out');
      frozen = frozenDir(ROOT, String(run.workflowFiles));
      assert.equal(out.facts.workflowFiles, frozen, "the start says where it copied its workflow's files");
      writes = [
        { path: web, readOnly: false },
        ...readOnly(docs, inbox, inputs, frozen),
        ...walledOnly(artifactsDir(ROOT, { id }, 'implement'), own),
      ];
    },
  );
  s.test(
    "implement's first filing writes its folder alone, reads the rest, and names each on its brief; the factory changed since changes none",
    async () => {
      plantFactory(ROOT, 'trio', JSON.stringify({ volumes: [...repos, aRepo()].map((at) => ({ path: at, readOnly: false })) }));
      await pass(id);
      const first = filedFor(id, 'implement');
      assert.deepEqual(first.config?.mounts, writes);
      const config = first.config as Filed;
      assert.ok(writesAt(config, path.join(web, 'a.ts')), 'the writable folder');
      for (const file of [path.join(docs, 'a.ts'), path.join(inbox, 'card.md'), path.join(inputs, 'template-draft.md')]) {
        assert.ok(readsAt(config, file), file);
        assert.equal(writesAt(config, file), false, file);
      }
      assert.deepEqual(unnamed(first), [], first.brief);
      names(first.brief, '`template-draft.md`', 'nemia start --input');
    },
  );
  s.test('a try of implement is filed the same folders, and told them again', async () => {
    const b = stage.board();
    b.settle(`${id}-implement`, 'failed');
    await pass(id);
    await stage.runWith(b.e, retryRun(id, 'implement', { mode: 'fresh' }));
    await pass(id);
    tried = runRecord(ROOT, id).steps.implement.taskId!;
    assert.notEqual(tried, `${id}-implement`);
    const filing = filedFor(id, 'implement');
    assert.deepEqual(filing.config?.mounts, writes);
    assert.deepEqual(unnamed(filing), [], filing.brief);
    names(filing.brief, '`template-draft.md`');
  });
  s.test(
    'review reads every folder of the factory, its own folder, what implement handed over and the inputs, and writes none; no inbox',
    async () => {
      stage.board().end(tried, 'succeeded', { closeout: SIGNED, nativeId: null });
      await pass(id);
      const review = filedFor(id, 'review');
      const handed = artifactsDir(ROOT, { id }, 'implement');
      const ownDir = artifactsDir(ROOT, { id }, 'review');
      assert.deepEqual(
        review.config?.mounts,
        [...readOnly(web, docs), ruledOwn(ownDir), ...readOnly(handed, inputs, frozen), { path: own, readOnly: true, backendOnly: true }],
        "review runs in dontAsk: its own folder, by its rules, and the run's copy of its workflow folder",
      );
      assert.ok(fs.statSync(handed).isDirectory(), "implement's folder is there when the step after it is filed");
      const config = review.config as Filed;
      const page = path.join(ownDir, 'page.yml');
      for (const file of [
        path.join(web, 'a.ts'),
        path.join(docs, 'a.ts'),
        page,
        path.join(handed, 'shot.png'),
        path.join(inputs, 'x.md'),
      ]) {
        assert.ok(readsAt(config, file), file);
        assert.equal(writesAt(config, file), false, file);
      }
      assert.deepEqual(unnamed(review), [], review.brief);
      names(review.brief, `\`${handed}\` (implement's)`, '`template-draft.md`');
      assert.doesNotMatch(review.brief, /Folders of this factory[^\n]*artifacts/, 'no handed folder said as a factory folder');
      assert.doesNotMatch(review.brief, /you may write(?! there)/);
      assert.equal(review.brief.includes(inbox), false, 'told no inbox');
    },
  );
  s.test(
    'a round of implement, on a new session since its try kept no session id, is filed and told every folder as its first filing was',
    async () => {
      stage.board().settle(runRecord(ROOT, id).steps.review.taskId!, 'succeeded', reviewed(true));
      await pass(id);
      const round = filedFor(id, 'implement');
      assert.notEqual(round.id, tried, 'a round is filed');
      assert.ok(round.brief.includes('## What was asked for'), 'on a new session');
      assert.deepEqual(round.config?.mounts, writes);
      assert.deepEqual(unnamed(round), [], round.brief);
      names(round.brief, '`template-draft.md`');
    },
  );
  s.test('the ending reads what implement and review handed over and writes none of it', async () => {
    const b = stage.board();
    const wt = runRecord(ROOT, id).steps.implement.workspace!;
    fs.writeFileSync(path.join(wt, 'flag.txt'), 'the flag\n');
    stage.place().world.commit(wt, 'add the flag');
    b.settle(runRecord(ROOT, id).steps.implement.taskId!, 'succeeded', {
      ...SIGNED,
      replies: [{ finding: 'none', answer: 'fixed', why: 'none' }],
    });
    await pass(id);
    await pass(id);
    b.settle(runRecord(ROOT, id).steps.review.taskId!, 'succeeded', reviewed(false));
    await pass(id);
    const config = filedFor(id, 'ship').config as Filed;
    for (const by of ['implement', 'review']) {
      const file = path.join(artifactsDir(ROOT, { id }, by), 'shot.png');
      assert.ok(readsAt(config, file), by);
      assert.equal(writesAt(config, file), false, by);
    }
  });
});

describe('where a run mounts less: the default factory and a factory of one repository, a run given no input, a folder team, a folder gone at start, a remote agent', () => {
  let repos!: string[];
  let team!: string;
  let plain!: string;
  let notes!: string;
  beforeAll(() => {
    const t = teardowns();
    ({ repos, team, plain, notes } = fresh());
    return t.end;
  });
  const s = story(test);
  s.test(
    "a run in the default factory, or in a factory of one repository, given no input, mounts nothing but its workflow's files, review's own folder and what implement handed over",
    async () => {
      addFactoryAt(ROOT, { name: 'solo', volumes: [`${repos[0]}:rw`] });
      attachWorkflowAt(ROOT, { factory: 'solo', workflow: 'plain' });
      for (const factory of [undefined, 'default', 'solo']) {
        const run = await stage.runPlaced(
          startRun({ brief: 'build it', repo: repos[0], workflowDir: plain, ...(factory ? { factory } : {}) }),
        );
        assert.equal('mounts' in runRecord(ROOT, run.id), false, `${String(factory)}: no key`);
        await pass(run.id);
        const first = filedFor(run.id, 'implement');
        const frozen = frozenDir(ROOT, String(runRecord(ROOT, run.id).workflowFiles));
        assert.deepEqual(
          first.config?.mounts,
          [...readOnly(frozen), ...walledOnly(artifactsDir(ROOT, run, 'implement'), repos[0])],
          `${String(factory)}: the run's copy of its workflow folder alone, and its own and its repository for the system that runs it`,
        );
        assert.doesNotMatch(first.brief, /Folders of this factory|nemia start --input/, String(factory));
        stage.board().settle(first.id, 'succeeded', SIGNED);
        await pass(run.id);
        const review = filedFor(run.id, 'review');
        assert.deepEqual(
          review.config?.mounts,
          [
            ruledOwn(artifactsDir(ROOT, run, 'review')),
            ...readOnly(artifactsDir(ROOT, run, 'implement'), frozen),
            { path: repos[0], readOnly: true, backendOnly: true },
          ],
          `${String(factory)}: review's own folder, implement's and the workflow's files alone, and its repository for the system that runs it`,
        );
        assert.doesNotMatch(review.brief, /Folders of this factory/, String(factory));
      }
    },
  );
  s.test('a folder team in a factory mounts every repository of it, having none of its own', async () => {
    const run = await stage.runPlaced(startRun({ brief: 'a note', repo: repos[0], workflowDir: notes, factory: 'trio' }));
    assert.equal(run.place?.kind, 'folder');
    assert.deepEqual(runRecord(ROOT, run.id).mounts, readOnly(...repos));
  });
  s.test(
    'a factory folder that is no directory at start is left out of the mounts, and nemia start says so; none left, the record has no key',
    async () => {
      fs.rmSync(repos[2], { recursive: true });
      const out = await started(['build it', '--workflows', plain, '--factory', 'trio', '--repo', repos[0]]);
      assert.deepEqual(runRecord(ROOT, out.id).mounts, readOnly(repos[1]));
      assert.deepEqual(out.notMounted, [repos[2]], 'the start says the folder it left out');
      assert.deepEqual(out.facts.mounts, [repos[1]]);
      fs.rmSync(repos[1], { recursive: true });
      const none = await stage.runPlaced(startRun({ brief: 'build it', repo: repos[0], workflowDir: plain, factory: 'trio' }));
      assert.equal('mounts' in runRecord(ROOT, none.id), false);
    },
  );
  s.test('a step on a remote agent is filed no mounts, and its brief names none, a round of it included', async () => {
    fs.writeFileSync(path.join(ROOT, 'a2a-agents.json'), JSON.stringify({ peer: { url: 'https://peer.example' } }));
    const asked = workflow(team, 'asked', { ask: '---\nkind: step\nplace: git\nharness: a2a:peer\n---\nAsk it.\n' });
    const [own, other] = [aRepo(), aRepo()];
    addFactoryAt(ROOT, { name: 'peers', volumes: [own, other].map((r) => `${r}:rw`) });
    attachWorkflowAt(ROOT, { factory: 'peers', workflow: 'asked' });
    const run = await stage.runPlaced(startRun({ brief: 'ask it', repo: own, workflowDir: asked, factory: 'peers' }));
    assert.deepEqual(run.mounts, readOnly(other), 'the run mounts it');
    await pass(run.id);
    const filing = filedFor(run.id, 'ask');
    assert.equal(Object.hasOwn(filing, 'config'), false, 'a remote step files no local fields');
    assert.doesNotMatch(filing.brief, /mounted read-only/);
    assert.deepEqual(mountsLine({ harness: 'a2a:peer' }, { mounts: run.mounts }), [], 'nor a round of it, briefed as a local step is');
  });
});

/** The refusal of a mount the harness cannot hold, or no rule can name: its one cause, `FieldValueNotSupported`, on no field. */
const UNSUPPORTED = { reason: 'FieldValueNotSupported', field: undefined };

/** The refusals of a step's `writable:`, each one cause on that field: no folder has the name, two do, none is a directory, no factory. */
const WRITABLE_NOT_FOUND = { reason: 'FieldValueNotFound', field: 'writable' };
const WRITABLE_TWICE = { reason: 'FieldValueDuplicate', field: 'writable' };
const WRITABLE_NO_DIRECTORY = { reason: 'FieldValueInvalid', field: 'writable' };
const WRITABLE_NO_FACTORY = { reason: 'FieldValueNotSupported', field: 'writable' };

/** That `opts` is refused as `Invalid`, exit 2, with no run written: the first cause's reason, and its field. */
const refused = async (opts: Parameters<typeof startRun>[0]) => {
  const before = runFiles();
  let failed: Refusal | undefined;
  try {
    await stage.runPlaced(startRun(opts));
  } catch (err) {
    failed = err as Refusal;
  }
  assert.ok(failed, 'refused');
  assert.deepEqual([failed._tag, failed.exitCode], ['Invalid', 2]);
  assert.deepEqual(runFiles(), before, 'nothing written');
  const [cause] = failed.details?.causes ?? [];
  return { reason: cause?.reason, field: cause?.field };
};
/** `plain` started in `factory` on `repo`. */
const at = (plain: string, repo: string, factory?: string) => ({
  brief: 'build it',
  repo,
  workflowDir: plain,
  ...(factory ? { factory } : {}),
});
/** `name` filed on `repos`, `plain` attached. */
const factoryOf = (name: string, repos: string[]) => {
  addFactoryAt(ROOT, { name, volumes: repos.map((r) => `${r}:rw`) });
  attachWorkflowAt(ROOT, { factory: name, workflow: 'plain' });
};
/** The workflow `coded`, one step whose hired agent `coder` runs on codex with `agent`'s keys, and `code`'s own lines. */
const coded = (team: string, factory: string, agent: string, own = '') => {
  fs.writeFileSync(path.join(team, 'agents', 'coder.md'), `---\nharness: codex\n${agent}---\nWrite the code.\n`);
  const dir = workflow(team, 'coded', { code: `---\nkind: step\nplace: git\n${own}---\nCode it.\n` });
  attachWorkflowAt(ROOT, { factory, workflow: 'coded' });
  hireAgentAt(ROOT, { factory, agent: 'coder', step: 'coded/code' });
  return dir;
};

describe("REFUSED at nemia start: a factory's folder a step cannot be filed, each Invalid with exit 2 naming its facts, and no run written", () => {
  test("a harness that cannot hold the factory's read-only mounts, in the runtime's words; with nothing to mount, the same step starts", async () => {
    const { repos, team } = fresh();
    const dir = coded(team, 'trio', 'permissionMode: bypassPermissions\n');
    assert.deepEqual(await refused({ ...at(dir, repos[0], 'trio') }), UNSUPPORTED);
    addFactoryAt(ROOT, { name: 'solo', volumes: [`${repos[0]}:rw`] });
    attachWorkflowAt(ROOT, { factory: 'solo', workflow: 'coded' });
    hireAgentAt(ROOT, { factory: 'solo', agent: 'coder', step: 'coded/code' });
    const run = await stage.runPlaced(startRun(at(dir, repos[0], 'solo')));
    assert.equal('mounts' in run, false);
  });
  test('a writable volume is a repository the factory works on, mounted read-only beside a run on another; a read-only one is mounted as marked', async () => {
    const { repos, team } = fresh();
    const dir = coded(team, 'trio', 'sandbox: workspace-write\n');
    const extra = aRepo();
    const volume = scratch('wf-mounts-volume-');
    await typed(['factory', 'volume', 'add', 'trio', `${extra}:rw`]);
    await typed(['factory', 'volume', 'add', 'trio', `${volume}:ro`]);
    const run = await stage.runPlaced(startRun(at(dir, repos[0], 'trio')));
    const record = runRecord(ROOT, run.id);
    assert.deepEqual(record.volumes, readOnly(volume));
    assert.equal(
      record.mounts?.some((m) => m.path === extra && m.readOnly),
      true,
    );
  });
  test('a factory folder whose path a permission rule cannot name, naming the step first, the factory and its fixes', async () => {
    const { plain } = fresh();
    const [own, spaced] = [aRepo(), aRepo('First (Last)-')];
    factoryOf('spaced', [own, spaced]);
    assert.deepEqual(await refused(at(plain, own, 'spaced')), UNSUPPORTED);
  });
  test('REFUSED: a `writable:` name no folder of the factory has, naming the step, its line, the folders and the fix', async () => {
    const { repos, plain } = fresh();
    writing(plain, 'nope');
    assert.deepEqual(await refused(at(plain, repos[0], 'trio')), WRITABLE_NOT_FOUND);
  });
  test('REFUSED: a `writable:` name two folders of the factory share, naming both', async () => {
    const { plain } = fresh();
    const own = aRepo();
    const [one, two] = ['p1-', 'p2-'].map((p) => {
      const parent = fs.mkdtempSync(path.join(ROOT, p));
      const repo = aRepo();
      fs.renameSync(repo, path.join(parent, 'web'));
      return path.join(parent, 'web');
    });
    factoryOf('twins', [own, one, two]);
    writing(plain, 'web');
    assert.deepEqual(await refused(at(plain, own, 'twins')), WRITABLE_TWICE);
  });
  test('REFUSED: a `writable:` folder that is no directory at start', async () => {
    const { repos, plain } = fresh();
    writing(plain, path.basename(repos[2]));
    fs.rmSync(repos[2], { recursive: true });
    assert.deepEqual(await refused(at(plain, repos[0], 'trio')), WRITABLE_NO_DIRECTORY);
  });
  test('REFUSED: a `writable:` in a run started in no factory', async () => {
    const { repos, plain } = fresh();
    writing(plain, path.basename(repos[1]));
    assert.deepEqual(await refused(at(plain, repos[0])), WRITABLE_NO_FACTORY);
  });
  test("REFUSED: a read-only folder no rule can name, beside a step's `writable:` one, is said as the read-only mount it is", async () => {
    const { plain } = fresh();
    const [own, spaced, web] = [aRepo(), aRepo('First (Last)-'), aRepo()];
    factoryOf('spaced-web', [own, spaced, web]);
    writing(plain, path.basename(web));
    assert.deepEqual(await refused(at(plain, own, 'spaced-web')), UNSUPPORTED);
  });
  test("REFUSED: a `writable:` folder on a harness that cannot hold a writable mount, quoted by its line, with the factory's fix", async () => {
    const { repos, team } = fresh();
    const dir = coded(team, 'trio', '', `writable: ${path.basename(repos[1])}\n`);
    assert.deepEqual(await refused(at(dir, repos[0], 'trio')), UNSUPPORTED);
  });
  test("a `writable:` that names the run's own repository mounts nothing more: that folder is its workspace", async () => {
    const { repos, plain } = fresh();
    writing(plain, path.basename(repos[0]));
    const run = await stage.runPlaced(startRun(at(plain, repos[0], 'trio')));
    assert.deepEqual(runRecord(ROOT, run.id).mounts, readOnly(repos[1], repos[2]));
  });
  test('REFUSED: a record whose mounts are not mounts is unreadable, naming the field', async () => {
    const { repos, plain } = fresh();
    const run = await stage.runPlaced(startRun(at(plain, repos[0], 'trio')));
    plantRun(ROOT, run.id, JSON.stringify({ ...JSON.parse(runText(ROOT, run.id) ?? ''), mounts: [{ path: 1 }] }));
    assert.throws(() => runRecord(ROOT, run.id), refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Run', name: run.id }));
  });
});

/** The steps of `fronts`, each by its name and frontmatter, parsed as a folder hands them to the parser. */
const stepsOf = (fronts: Record<string, string>) =>
  Object.entries(fronts).map(([name, front]) => parseWorkflow(name, `---\nkind: step\nplace: git\n${front}\n---\n${name} it\n`));

describe('the folders a step is filed, read by their pure functions and by the model a fence test holds a filing to', () => {
  let team!: import('../src/workflow.ts').StepSpec[];
  let filed!: ReturnType<typeof filedOf>;
  beforeAll(() => {
    team = loadWorkflows(TEAM_DEV);
    filed = filedOf(team);
  });
  test("factoryMounts: a factory's repositories as path.resolve spells them, sorted and once each, but the run's own", () => {
    const [a, b, c] = ['/srv/a', '/srv/b', '/srv/c'];
    assert.deepEqual(
      factoryMounts(
        {
          volumes: [
            { path: a, readOnly: false },
            { path: b, readOnly: false },
          ],
        },
        a,
      ),
      readOnly(b),
    );
    assert.deepEqual(
      factoryMounts(
        {
          volumes: [
            { path: a, readOnly: false },
            { path: b, readOnly: false },
          ],
        },
        `${a}/`,
      ),
      readOnly(b),
      'the run on a/, through path.resolve',
    );
    assert.deepEqual(
      factoryMounts(
        {
          volumes: [
            { path: `${b}/`, readOnly: false },
            { path: a, readOnly: false },
          ],
        },
        undefined,
      ),
      readOnly(a, b),
      'a folder run mounts them all, sorted',
    );
    assert.deepEqual(
      factoryMounts(
        {
          volumes: [
            { path: c, readOnly: false },
            { path: a, readOnly: false },
            { path: b, readOnly: false },
          ],
        },
        b,
      ),
      readOnly(a, c),
      'listed out of order, given sorted',
    );
    assert.deepEqual(
      factoryMounts(
        {
          volumes: [
            { path: a, readOnly: false },
            { path: `${a}/.`, readOnly: false },
          ],
        },
        undefined,
      ),
      readOnly(a),
      'one folder named twice is mounted once',
    );
    assert.deepEqual(factoryMounts({ volumes: [{ path: a, readOnly: false }] }, a), [], 'a factory of one repository mounts none');
  });
  test("the tests' team: a later step reads, and never writes, what each step it comes after handed over; its own folder only where its mode writes outside by rule", () => {
    const review = filed.get('review')!;
    const ship = filed.get('ship')!;
    assert.ok(readsAt(review, handedBy('implement')));
    assert.equal(writesAt(review, handedBy('implement')), false);
    for (const by of ['implement', 'review']) {
      assert.ok(readsAt(ship, handedBy(by)), `ship reads ${by}'s`);
      assert.equal(writesAt(ship, handedBy(by)), false, `ship writes none of ${by}'s`);
    }
    assert.equal(readsAt(filed.get('implement')!, handedBy('review')), false, 'implement comes after nothing');
    const ruled = [...filed.keys()].filter((name) => writesOutsideByRule(team.find((s) => s.name === name)!.permissionMode));
    assert.ok(ruled.includes('review') && !ruled.includes('implement'), ruled.join(', '));
    for (const [name, config] of filed) {
      assert.equal(readsAt(config, handedBy(name)), ruled.includes(name), `${name}'s own folder, told to its harness`);
      assert.equal(writesAt(config, handedBy(name)), false, `${name}'s own folder, no write its harness allows unasked`);
      const own = config.mounts?.find((m) => m.path === path.join(RUN_ARTIFACTS, name));
      assert.equal(own?.readOnly, false, `${name}'s own folder, writable to its session on a machine that walls`);
    }
  });
  test('REFUSED: a step does not read the folder of a step it does not come after; it reads those it does, in the order of the workflow', () => {
    const steps = stepsOf({ a: 'permissionMode: dontAsk', b: 'permissionMode: dontAsk', c: 'after: a', d: 'after: b, c' });
    const diamond = filedOf(steps);
    const reads = (name: string) => ['a', 'b', 'c', 'd'].filter((by) => by !== name && readsAt(diamond.get(name)!, handedBy(by)));
    assert.deepEqual(reads('c'), ['a'], "never its sibling b's nor d's after it");
    assert.deepEqual(reads('d'), ['a', 'b', 'c'], 'b and c, and a through c');
    assert.deepEqual([reads('a'), reads('b')], [[], []]);
    assert.ok(readsAt(diamond.get('a')!, handedBy('a')), 'a, in dontAsk, reads its own folder, and no other');
    assert.deepEqual(handedMounts(steps[3], steps, RUN_ARTIFACTS), readOnly(...['a', 'b', 'c'].map((by) => path.join(RUN_ARTIFACTS, by))));
  });
  test('a step on a sandboxed or a remote harness is filed no handed mount, nor the inbox, nor the inputs', () => {
    const review = team.find((s) => s.name === 'review')!;
    const codex = { ...review, harness: 'codex', permissionMode: 'read-only' };
    assert.deepEqual(handedMounts(codex, team, RUN_ARTIFACTS), [], 'codex reads the disk in its sandbox already');
    assert.deepEqual(
      filedOf(team.map((s) => (s.name === 'review' ? codex : s))).get('review')!.mounts,
      walledOnly(path.join(RUN_ARTIFACTS, 'review')),
      'its own folder alone, for the system that runs it',
    );
    assert.deepEqual(handedMounts({ ...review, harness: 'a2a:peer' }, team, RUN_ARTIFACTS), [], 'a remote agent');
    assert.deepEqual(handedMounts({ ...review, harness: 'claude' }, team, RUN_ARTIFACTS), readOnly(path.join(RUN_ARTIFACTS, 'implement')));
    const reading = { harness: 'claude', reads: ['inbox'] };
    assert.deepEqual(readsMounts(reading, INBOX), readOnly(INBOX));
    assert.deepEqual(readsMounts({ ...reading, harness: 'codex' }, INBOX), []);
    assert.deepEqual(readsMounts({ ...reading, harness: 'a2a:peer' }, INBOX), []);
    const repo = [{ place: 'git' as const }];
    assert.deepEqual(inputsMounts({ harness: 'claude' }, repo, INPUTS), readOnly(INPUTS));
    assert.deepEqual(inputsMounts({ harness: undefined }, repo, INPUTS), readOnly(INPUTS), 'the default harness');
    assert.deepEqual(inputsMounts({ harness: 'codex' }, repo, INPUTS), []);
    assert.deepEqual(inputsMounts({ harness: 'a2a:peer' }, repo, INPUTS), []);
  });
  test("REFUSED: a step whose `reads:` names no inbox reads none of it; a folder team's steps and a run given no input read no inputs", () => {
    for (const [name, config] of filed) {
      assert.equal(readsAt(config, CARD), false, `${name} reads no card`);
      assert.equal(readsAt(config, INPUT_FILE), false, `${name} is given no input`);
    }
    assert.deepEqual(inputsMounts({ harness: 'claude' }, [{ place: 'folder' as const }], INPUTS), [], 'a folder team');
    assert.deepEqual(inputsMounts({ harness: 'claude' }, [{ place: 'git' as const }], undefined), [], 'a run given none');
  });
  test('REFUSED: each folder mounted writable is open to a write, and an Edit allow on it is no write while it is mounted read-only', () => {
    const reading = filedOf([...stepsOf({ reader: 'reads: inbox' })]).get('reader')!;
    const given = filedOf(team, INPUTS).get('implement')!;
    const cases: [string, Filed, string, string][] = [
      ['a handed folder', filed.get('review')!, handedBy('implement'), path.join(RUN_ARTIFACTS, 'implement')],
      ['the inbox', reading, CARD, INBOX],
      ['the inputs', given, INPUT_FILE, INPUTS],
    ];
    for (const [what, config, file, folder] of cases) {
      assert.ok(readsAt(config, file), `${what} is read`);
      const opened = { ...config, mounts: config.mounts!.map((m) => ({ ...m, readOnly: false })) };
      assert.ok(writesAt(opened, file), `${what}: the model sees a writable mount as a write`);
      const allowed = { ...config, allowedTools: [...(config.allowedTools ?? []), `Edit(/${folder}/**)`] };
      assert.ok(writesAt({ ...allowed, mounts: [] }, file), `${what}: the model sees an Edit allow as a write`);
      assert.equal(writesAt(allowed, file), false, `${what}: the read-only mount's deny beats the allow`);
    }
  });
  test('mountsLine names the inbox for a local step whose `reads:` names it, and nothing for one without it or not local', () => {
    const told = (step: { harness: string; reads?: string[] }) =>
      mountsLine(step, {}, { handed: [], store: readsMounts(step, '/s/inbox'), inputs: [] });
    names(told({ harness: 'claude', reads: ['inbox'] }).join('\n'), '`reads:` names them: `/s/inbox`');
    assert.deepEqual(told({ harness: 'claude' }), []);
    assert.deepEqual(told({ harness: 'a2a:peer', reads: ['inbox'] }), []);
    assert.deepEqual(told({ harness: 'codex', reads: ['inbox'] }), [], 'codex reads the disk in its sandbox already');
    assert.match(mountsLine({ harness: 'claude' }, { mounts: readOnly('/srv/a') }).join('\n'), /mounted read-only/, "a factory's folder");
  });
  test('mountsLine names each folder the steps before it handed over, by its path and step, and how to list one; nothing for none', () => {
    const handed = readOnly('/s/runs/r-1/artifacts/design', '/s/runs/r-1/artifacts/implement');
    const [blank, line, ...more] = mountsLine({ harness: 'claude' }, {}, { handed, store: [], inputs: [] });
    assert.deepEqual([blank, more], ['', []]);
    names(
      line,
      "`/s/runs/r-1/artifacts/design` (design's)",
      "`/s/runs/r-1/artifacts/implement` (implement's)",
      'must not write',
      '`/s/runs/r-1/artifacts/design/**`',
    );
    assert.deepEqual(mountsLine({ harness: 'claude' }, {}, { handed: [], store: [], inputs: [] }), [], 'a step handed none');
    assert.deepEqual(mountsLine({ harness: 'a2a:peer' }, {}, { handed, store: [], inputs: [] }), [], 'a remote agent is filed none');
  });
  test('REFUSED: a brief that leaves out a folder its filing mounts names that folder', () => {
    const handed = artifactsDir(ROOT, { id: 'r-1' }, 'implement');
    const brief = ['## What was asked for', '', 'build it'].join('\n');
    assert.deepEqual(unnamed({ brief, config: { mounts: readOnly(handed) } }), [handed]);
    const told = [brief, ...mountsLine({ harness: 'claude' }, {}, { handed: readOnly(handed), store: [], inputs: [] })].join('\n');
    assert.deepEqual(unnamed({ brief: told, config: { mounts: readOnly(handed) } }), []);
    assert.deepEqual(unnamed({ brief: told.replace('must not write', 'may write'), config: { mounts: readOnly(handed) } }), [handed]);
  });
});

/** A step `review` with this frontmatter and a body, as a folder hands it to the parser. */
const fm = (lines: string) => parseWorkflow('review', `---\nkind: step\nplace: git\n${lines}\n---\nDo the work.\n`);

/** A row: what it reads, and whether it is refused (`Invalid`, `FieldValueInvalid`). */
type Row = { row: string; run: () => unknown; refuses?: string };

/** A row reading `lines` as the folders `writable` lists. */
const reads = (row: string, lines: string, writable?: string[]) =>
  ({
    row,
    run: () => assert.deepEqual(fm(lines).writable, writable),
  }) satisfies Row;
/** A row refusing `lines`, as `Invalid` with the cause `reason`. */
const refuses = (row: string, lines: string, reason = 'FieldValueInvalid') =>
  ({
    row: `REFUSED: ${row}`,
    run: () => fm(lines),
    refuses: reason,
  }) satisfies Row;

const MOUNTS = readOnly('/srv/a', '/srv/web');

describe('`writable:`: the folders a step may write, read, refused, and mounted', () => {
  const rows: Row[] = [
    reads('the folder names it lists', 'writable: web, docs', ['web', 'docs']),
    reads('none without the line', 'permissionMode: dontAsk'),
    refuses('a path', 'writable: web/src'),
    refuses('a hidden one', 'writable: ..'),
    refuses('one given twice', 'writable: web, web', 'FieldValueDuplicate'),
    refuses('none', 'writable: ", ,"', 'FieldValueRequired'),
    refuses('on a remote A2A agent', 'harness: a2a:peer\nwritable: web'),
    refuses('over plan', 'permissionMode: plan\nwritable: web'),
    refuses('over codex read-only', 'harness: codex\nsandbox: read-only\nwritable: web'),
    refuses('over tools that write no file', 'tools: Read, Grep\nwritable: web'),
    refuses('over dontAsk with no Edit rule', 'permissionMode: dontAsk\nallowedTools: Bash(npm test)\nwritable: web'),
    refuses('over default, which asks', 'permissionMode: default\nwritable: web'),
    reads('over a fence that allows Edit', 'permissionMode: dontAsk\nallowedTools: Edit(**)\nwritable: web', ['web']),
    reads('over tools with Edit', 'tools: Read, Edit\nwritable: web', ['web']),
    reads('over tools with Bash, which writes by a redirection', 'tools: Read, Bash\nwritable: web', ['web']),
    reads("over the runtime's default mode", 'writable: web', ['web']),
    reads('over dontAsk with an edit rule', 'permissionMode: dontAsk\nallowedTools: Bash(npm test), Edit(src/**)\nwritable: web', ['web']),
    reads('over acceptEdits', 'permissionMode: acceptEdits\nwritable: web', ['web']),
    reads('over codex workspace-write', 'harness: codex\nsandbox: workspace-write\nwritable: web', ['web']),
    {
      row: "REFUSED: over an agent's fence that writes nothing, naming the agent's file",
      run: () => {
        const copy = teamCopy();
        fs.writeFileSync(path.join(copy, 'agents', 'planner.md'), '---\npermissionMode: plan\n---\nPlan it.\n');
        const agents = loadAgents(agentsDir(path.join(copy, 'dev')));
        return parseWorkflow('plan', '---\nkind: step\nplace: git\nagent: planner\nwritable: web\n---\n', undefined, agents);
      },
      refuses: 'FieldValueInvalid',
    },
    {
      row: 'stepMounts: the folders named writable, every other read-only',
      run: () =>
        assert.deepEqual(stepMounts({ writable: ['web'] }, MOUNTS), [...readOnly('/srv/a'), { path: '/srv/web', readOnly: false }]),
    },
    { row: 'stepMounts: none named, all read-only', run: () => assert.deepEqual(stepMounts({}, MOUNTS), MOUNTS) },
    {
      row: 'stepMounts: a parent folder is no folder of the factory',
      run: () => assert.deepEqual(stepMounts({ writable: ['srv'] }, MOUNTS), MOUNTS),
    },
    { row: 'stepMounts: a run that mounts none', run: () => assert.equal(stepMounts({ writable: ['web'] }, undefined), undefined) },
  ];
  for (const { row, run, refuses } of rows)
    test(row, () => {
      if (!refuses) return void run();
      assert.throws(run, refusedFor('Invalid', refuses));
    });
});

describe("volumeMounts: a factory's volumes as a step is filed them, a writable one writable only where the step's fence writes", () => {
  const [ro, rw] = ['/vol/ro', '/vol/rw'];
  const volumes = [
    { path: ro, readOnly: true },
    { path: rw, readOnly: false },
  ];
  const rows: { row: string; step: Parameters<typeof volumeMounts>[0]; want: Mount[] }[] = [
    { row: 'a step that writes: :ro read-only, :rw writable', step: { permissionMode: 'acceptEdits' }, want: volumes },
    {
      row: 'a step that asks before an edit and allows none writes nothing: :rw held read-only',
      step: { permissionMode: 'dontAsk' },
      want: readOnly(ro, rw),
    },
    { row: 'a step that writes nothing by its mode: :rw held read-only', step: { permissionMode: 'plan' }, want: readOnly(ro, rw) },
    {
      row: 'the same mode allowed an edit writes: :rw writable',
      step: { permissionMode: 'dontAsk', allowedTools: ['Edit(**)'] },
      want: volumes,
    },
    { row: 'a remote agent is filed none', step: { harness: 'a2a:far' }, want: [] },
  ];
  for (const { row, step, want } of rows) test(row, () => assert.deepEqual(volumeMounts(step, volumes), want));
  test('a run that mounts none files none', () => assert.deepEqual(volumeMounts({}, undefined), []));
  test('the brief names each volume as it is filed, a writable one as no workspace of the step', () => {
    const line = (step: Parameters<typeof mountsLine>[0], at: string) =>
      mountsLine(step, { volumes }).find((l) => l.includes(`\`${at}\``)) ?? '';
    assert.match(line({ permissionMode: 'acceptEdits' }, rw), /you may write.*not your workspace/);
    assert.match(line({ permissionMode: 'acceptEdits' }, ro), /must not write/);
    assert.match(line({ permissionMode: 'plan' }, rw), /must not write/);
    assert.deepEqual(mountsLine({ harness: 'a2a:far' }, { volumes }), []);
  });
  test("`writable:` widens no volume: it names the factory's repositories, and a volume is not among the run's mounts", () =>
    assert.deepEqual(stepMounts({ writable: ['rw'] }, readOnly('/srv/a')), readOnly('/srv/a')));
});
