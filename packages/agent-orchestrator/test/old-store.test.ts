/**
 * The oldest store still read, as one story on the stage (`story.ts`): `test/fixtures/old-store/` is a store as earlier ticks left it, its
 * runs in the oldest shapes `runRecord` still reads. The story copies it into a scratch store, `@ROOT@` and `@BASE@` in its records made
 * that store's root and its repository's first commit, and never writes the fixture; then it walks the copy through a pass, `nemia get
 * runs`, `nemia decide` and `nemia delete runs`, and reads each record back under the names its keys have now.
 *
 * What each run holds:
 * - `tides`, a repository run frozen while the lists were `disallow:` and `allow:` (`FORMER_KEYS`), its agent's harness prompt under
 *   `systemPrompt: own` and frozen before an agent's denies were kept apart (`agentDenies`), a codex step whose sandbox is the former
 *   `permissionMode`, and a last step frozen as `workspace: main` with `background:`, two keys no step has now, its agent on `systemPrompt:
 *   no-coding`. It has filed nothing, and its folder is gone, so a pass files it from what it froze.
 * - `notes`, a repository run that froze no workflow, though it has filed: a pass leaves it out, and its record still reads, with an
 *   earlier try under the former `then`, one whose cause is the former `nudge`, a check, a hand-off and a
 *   held slot. Its tasks are the engine's as they stood, filed and settled before the walk.
 * - `drafts`, a folder run whose one step says the former `workspace: folder`, a list under its former name beside the new one on the
 *   step and in its agent's `given`, its agent's harness prompt as `systemPrompt: default`, and a key on the record and one on the step
 *   that a newer nemia wrote and this one does not name. It has filed nothing, and its folder is gone too.
 * - `landed` and `shelved`, repository runs frozen under the old ending: a `land` step gated and `workspace: base`, approved on its first
 *   try before it was filed, then tried again by a person, its second try signed off, on the base branch. `shelved` is pruned besides.
 * - `workflows/renamed`, and the agent it names in `workflows/agents`, a folder whose files still write `disallow:` and `allow:`.
 *
 * The store is the file's own, at `ROOT`, given as `ENV`.
 */
import {
  keepSteps,
  listRuns,
  plantAsk,
  plantMarker,
  plantRun,
  rewriteRun,
  runRecord,
  runText,
  stepsOfRecord,
  stepsRecorded,
} from '../testing.ts';
import { approvedFirstIn } from '../src/former/former.ts';
import { beforeAll, describe, test, vi } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { decidedOn } from './screens.ts';
import { runWith, tickRun } from '../src/runner.ts';

import { ownDenies } from '../src/workflow/index.ts';
import { stepPlace } from '../src/workflow.ts';
import { renderedFlags } from '../src/agents/agents.ts';
import { engineOf } from '../src/runtime-client.ts';
import { told, type StartedAnswer } from './typed.ts';
import type { RunsListed } from '../src/list/list.ts';
import { RM } from '../src/forget/commands.verb.ts';
import type { Env } from '../src/config/config.store.ts';
import { readFeed } from './feed-sync.ts';

const ROOT = scratch('wf-old-store-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
const stage = staged({ runWith, main: told, engineOf, env: ENV });

const FIXTURE = path.join(import.meta.dirname, 'fixtures', 'old-store');
const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };
/** What the engine's own pass answers here: nothing admitted, nothing started, no view — every task is read off the stand-in. */
const QUIET = { tasks: 0, actions: [], running: {}, views: [] };

/**
 * The fixture put into the scratch store, its placeholders made this store's: its workflow folders copied, and each run planted as a
 * record of the Run door with the steps it names kept in the frozen store; the fixture itself is never written.
 */
const copied = (base: string) => {
  const text = (from: string) => fs.readFileSync(from, 'utf8').replaceAll('@ROOT@', ROOT).replaceAll('@BASE@', base);
  for (const entry of fs.readdirSync(path.join(FIXTURE, 'workflows'), { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const from = path.join(entry.parentPath, entry.name);
    const to = path.join(ROOT, path.relative(FIXTURE, from));
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, text(from));
  }
  const runs = path.join(FIXTURE, 'runs');
  for (const entry of fs
    .readdirSync(runs, { recursive: true, withFileTypes: true })
    .sort(
      (a, b) => Number(b.name.endsWith('.json') && b.parentPath === runs) - Number(a.name.endsWith('.json') && a.parentPath === runs),
    )) {
    if (!entry.isFile()) continue;
    const from = path.join(entry.parentPath, entry.name);
    const [first = '', ...rest] = path.relative(runs, from).split(path.sep);
    if (first.endsWith('.json')) {
      const { workflow, ...record } = JSON.parse(text(from)) as Record<string, unknown> & { workflow?: unknown[] };
      plantRun(
        ROOT,
        first.slice(0, -'.json'.length),
        JSON.stringify(
          workflow === undefined
            ? record
            : {
                ...record,
                stepsFiles: keepSteps(ROOT, workflow),
                approvedFirst: approvedFirstIn({ ...record, workflow: workflow as never }),
              },
        ),
      );
    } else if (first.endsWith('.asks')) plantAsk(ROOT, first.slice(0, -'.asks'.length), rest.join('/').replace(/\.json$/, ''), text(from));
    else if (first.endsWith('.pruned')) plantMarker(ROOT, first.slice(0, -'.pruned'.length), 'pruned', text(from));
  }
};

/** A record as it stands on disk. */
const written = (id: string) =>
  JSON.parse(runText(ROOT, id) ?? '') as Record<string, unknown> & { workflow: Array<Record<string, unknown>> };

/** Whether `object` holds any of `keys` as its own. */
const holdsAny = (object: unknown, ...keys: string[]) => keys.some((key) => Object.hasOwn(object as object, key));

/** What `nemia get runs` answers (`RunsListed`), with what it says on stderr kept off the test's output. */
const listed = async () => {
  const error = vi.spyOn(console, 'error');
  try {
    return (await stage.main(['ls'])) as RunsListed;
  } finally {
    error.mockRestore();
  }
};

describe('the oldest store still works: a pass, `nemia get runs`, `nemia decide` and `nemia delete runs` over it, and each record written back under the names it has now', () => {
  let b!: import('./story.ts').Board;
  let fixtureBytes!: string;
  beforeAll(() => {
    const t = teardowns();
    b = stage.board();
    Object.assign(b.e, { tick: () => Effect.succeed(QUIET), tallied: undefined });
    fixtureBytes = fs.readFileSync(path.join(FIXTURE, 'runs', 'tides.json'), 'utf8');
    return t.end;
  });
  const s = story(test);
  const pass = () => stage.runWith(b.e, tickRun({ repo: ROOT }));
  s.test('the old store, copied, reads every run under the names its keys have now', async () => {
    const repo = path.join(ROOT, 'repo');
    fs.mkdirSync(repo, { recursive: true });
    fs.mkdirSync(path.join(ROOT, 'desk'), { recursive: true });
    copied(stage.place().world.repository(repo, {}));

    const [implement, review, ship] = stepsOfRecord(ROOT, 'tides');
    assert.deepEqual(
      [implement.disallowedTools, implement.allowedTools, implement.agent?.keys],
      [
        ['SendMessage', 'Bash(git push)'],
        ['Edit(**)', 'Bash(npm test)'],
        ['disallowedTools', 'allowedTools'],
      ],
      'a list frozen under its former name reads under the name it has now, on the step and among its agent’s keys',
    );
    assert.deepEqual(implement.agent?.given, { disallowedTools: 'SendMessage, Bash(git push)', allowedTools: 'Edit(**), Bash(npm test)' });
    assert.equal(holdsAny(implement, 'disallow', 'allow'), false, 'and holds no former name');
    assert.deepEqual(
      [implement.agent?.harnessPrompt, holdsAny(implement.agent, 'systemPrompt')],
      ['replace', false],
      '`systemPrompt: own` reads as `harnessPrompt: replace`, and no reader sees the former field',
    );
    assert.deepEqual(
      ownDenies(implement),
      ['SendMessage', 'Bash(git push)'],
      'an agent frozen before its denies were kept apart: the line whole',
    );
    assert.equal(stepPlace(implement), 'git', 'a step frozen before `place:` works on a repository, as it did');
    assert.deepEqual(
      [review.permissionMode, review.sandbox],
      ['bypassPermissions', undefined],
      'a codex sandbox frozen as `permissionMode` reads as frozen',
    );
    assert.deepEqual(
      [Reflect.get(ship, 'workspace'), Reflect.get(ship, 'background')],
      [undefined, true],
      '`workspace: main` and `background:` still decode; the retired `workspace` is dropped, and nothing reads `background`',
    );

    const notes = runRecord(ROOT, 'notes');
    assert.equal(notes.stepsFiles, undefined, 'a record with no frozen workflow reads');
    const tries = notes.steps.implement.tries!;
    assert.deepEqual(
      [tries[0].cause, holdsAny(tries[0], 'then'), tries[1].cause],
      ['retries', false, 'continue'],
      'the former `then` and `nudge` read as today',
    );
    assert.deepEqual([notes.steps.implement.check?.taskId, notes.steps.ship.taskId], ['notes-implement-try2-check', 'notes-ship']);

    const [write] = stepsOfRecord(ROOT, 'drafts');
    assert.deepEqual(
      [write.place, write.agent?.keys, write.disallowedTools, write.agent?.given],
      ['folder', ['place', 'disallowedTools'], ['SendMessage'], { disallowedTools: 'SendMessage' }],
      '`workspace: folder` reads as `place: folder`, its agent’s keys too; the former name beside the new one reads under the new alone',
    );
    assert.equal(write.agent?.harnessPrompt, 'keep', '`systemPrompt: default` reads as `harnessPrompt: keep`');
    assert.deepEqual(
      [
        renderedFlags(implement, '/a')?.systemPromptFile,
        renderedFlags(write, '/a')?.appendSystemPromptFile,
        ship.agent?.harnessPrompt,
        renderedFlags(ship, '/a')?.appendSystemPromptFile,
      ],
      ['/a/prompt.md', '/a/prompt.md', 'no-coding', '/a/prompt.md'],
      'each is filed with the flag it was filed with before the rename',
    );

    const listed = listRuns(ROOT, () => assert.fail('the old store lists every run'));
    for (const id of ['tides', 'notes', 'drafts'])
      assert.deepEqual(
        stepsRecorded(ROOT, listed.find((r) => r.id === id) ?? {}),
        stepsOfRecord(ROOT, id),
        `${id} is listed as the tick reads it`,
      );
  });
  s.test('a pass judges every run and files what is due, each step with its rules under the names they have now', async () => {
    for (const taskId of [
      'notes-implement',
      'notes-implement-check',
      'notes-implement-try1b',
      'notes-implement-try2',
      'notes-implement-try2-check',
      'notes-ship',
      ...['landed', 'shelved'].flatMap((id) => [`${id}-review`, `${id}-land`, `${id}-land-try2`]),
    ]) {
      await Effect.runPromise(b.e.file({ id: taskId, brief: 'as it stood', cwd: ROOT, harness: 'claude' }));
      b.settle(taskId, 'succeeded', SIGNED);
    }
    const report = await pass();
    assert.deepEqual(
      report.unreadable?.map((said) => said.split(' ')[0]),
      ['notes'],
      'the run that has filed and froze no steps is the one run left out, said once',
    );
    assert.deepEqual(
      ['tides', 'drafts'].map((id) => report.runs.find((a) => a.run.id === id)?.filed ?? []),
      [['implement'], ['write']],
      'the unfiled runs file their first step',
    );
    assert.equal(
      report.runs.find((a) => a.run.id === 'notes'),
      undefined,
      'and is not judged: no folder is read for a run that has filed',
    );
    const implement = b.tasks.get('tides-implement')!.spec.config;
    assert.deepEqual(
      [implement?.disallowedTools, implement?.allowedTools],
      [
        ['SendMessage', 'Bash(git push)'],
        ['Edit(**)', 'Bash(npm test)'],
      ],
      'the frozen rules reach the engine: none is dropped',
    );
    const write = b.tasks.get('drafts-write')!.spec;
    assert.deepEqual(write.config?.disallowedTools, ['SendMessage']);
    assert.equal(
      write.cwd,
      path.join(ROOT, 'runs', 'drafts', 'work', 'write'),
      'the step read as `place: folder` works in a folder of its own',
    );
  });
  s.test(
    'a run frozen under the old ending, its gated land approved before it was filed and signed off since, reads as landed, pruned or not',
    async () => {
      const report = await pass();
      assert.deepEqual(
        ['landed', 'shelved'].map((id) => report.runs.find((a) => a.run.id === id)?.status),
        ['succeeded', 'succeeded'],
        'not awaiting approval',
      );
      const { runs } = await listed();
      for (const id of ['landed', 'shelved']) {
        const listing = runs.find((r) => r.run.id === id)?.listed;
        assert.ok(listing && 'waitingOnYou' in listing, `${id} is judged`);
        assert.deepEqual(listing.waitingOnYou, [], `${id} waits on nobody`);
        assert.notEqual(listing.steps.find((step) => step.name === 'land')?.reason, 'AwaitingApproval', `${id}'s land is not at its gate`);
      }
      const awaiting = readFeed(ROOT, 0).lines.filter(
        (line) => line.reason === 'AwaitingApproval' && ['landed', 'shelved'].includes(String(line.labels?.run)),
      );
      assert.deepEqual(awaiting, [], 'the feed says no approval awaited of either');
      assert.deepEqual(
        [written('landed').approvedFirst, holdsAny(stepsOfRecord(ROOT, 'landed')[1] ?? {}, 'workspace')],
        [['land'], false],
        'the record written back keeps the fact under `approvedFirst`, and the retired word goes',
      );
      const next = await pass();
      assert.notEqual(
        next.runs.find((a) => a.run.id === 'landed')?.status,
        'awaiting approval',
        'and the next pass, which a finished run at rest no longer needs, does not hold it at its gate',
      );
      const again = (await listed()).runs.find((r) => r.run.id === 'landed')?.listed;
      assert.ok(again && 'waitingOnYou' in again);
      assert.deepEqual(again.waitingOnYou, [], 'and the list, reading the record back, agrees');
    },
  );
  s.test('each record the pass wrote holds the names its keys have now alone, and what a newer nemia wrote', () => {
    const [implement, review, ship] = stepsOfRecord(ROOT, 'tides');
    assert.deepEqual(
      [implement.disallowedTools, implement.allowedTools],
      [
        ['SendMessage', 'Bash(git push)'],
        ['Edit(**)', 'Bash(npm test)'],
      ],
    );
    assert.equal(holdsAny(implement, 'disallow', 'allow') || holdsAny(implement.agent, 'systemPrompt'), false, 'no former name written');
    assert.deepEqual([review.permissionMode, holdsAny(ship, 'workspace')], ['bypassPermissions', false]);
    const drafts = written('drafts');
    const [write] = stepsOfRecord(ROOT, 'drafts');
    assert.deepEqual([write.place, holdsAny(write, 'workspace', 'disallow')], ['folder', false]);
    assert.deepEqual(
      [drafts.fromANewerNemia, Reflect.get(write ?? {}, 'aNewStepKey')],
      [{ kept: true }, 3],
      'a key the tick does not name survives its write',
    );

    assert.ok(rewriteRun(ROOT, runRecord(ROOT, 'notes')), 'the run that froze no workflow, read and written back');
    const [first, second] = (written('notes').steps as { implement: { tries: object[] } }).implement.tries;
    assert.deepEqual([Reflect.get(first, 'cause'), holdsAny(first, 'then'), Reflect.get(second, 'cause')], ['retries', false, 'continue']);
    assert.equal(fs.readFileSync(path.join(FIXTURE, 'runs', 'tides.json'), 'utf8'), fixtureBytes, 'the fixture is not written');
  });
  s.test('the next pass files the codex step with the sandbox it was frozen with, as the engine calls it', async () => {
    b.settle('tides-implement', 'succeeded', SIGNED);
    await pass();
    assert.equal(b.tasks.get('tides-review')?.spec.config?.permissionMode, 'bypassPermissions', 'not Codex’s default');
  });
  s.test('`nemia get runs` lists every run of the old store, and none unreadable', async () => {
    const { runs } = await listed();
    const ids = runs.map((r) => r.run.id);
    for (const id of ['tides', 'notes', 'drafts']) assert.ok(ids.includes(id), ids.join(', '));
    assert.deepEqual(
      runs.filter((r) => 'said' in r.listed).map((r) => r.run.id),
      ['notes'],
      'none left unjudged',
    );
  });
  s.test('the decision of a run of the old store is read, and of the run that froze no steps refused with its fix', async () => {
    const { run } = await decidedOn(stage, 'tides');
    assert.equal(run.id, 'tides');
    await assert.rejects(
      () => decidedOn(stage, 'notes'),
      (err: Error) => err.message.includes('nemia delete runs/notes'),
    );
  });
  s.test(
    '`nemia start` on a folder still on the former names starts under the new, naming each line to rename; renamed, it says nothing',
    async () => {
      const dir = path.join(ROOT, 'workflows', 'renamed');
      const said = (await stage.main([
        'start',
        'write it',
        '--workflows',
        dir,
        '--repo',
        path.join(ROOT, 'repo'),
        '--no-worktree',
      ])) as StartedAnswer;
      const write = stepsOfRecord(ROOT, said.id).find((step) => step.name === 'write')!;
      assert.deepEqual([write.disallowedTools, write.allowedTools], [['SendMessage'], ['Edit(**)']], 'the run started, its lists read');
      const text = (said.hints ?? []).join('\n');
      assert.ok(text.includes(`${path.join(dir, 'write.md')}: \`disallow:\` is read as \`disallowedTools:\``), text);
      assert.ok(text.includes(`${path.join(ROOT, 'workflows', 'agents', 'writer.md')}: \`allow:\` is read as \`allowedTools:\``), text);
      const run = runRecord(ROOT, said.id);
      assert.equal(holdsAny(stepsOfRecord(ROOT, run.id)[0] ?? {}, 'disallow', 'allow'), false, '`nemia start` writes no former name');
      await stage.runWith(b.e, tickRun({ repo: ROOT }));
      assert.equal(holdsAny(stepsOfRecord(ROOT, run.id)[0] ?? {}, 'disallow', 'allow'), false, 'nor does the pass after it');

      const sandboxed = path.join(ROOT, 'workflows', 'sandboxed');
      fs.mkdirSync(sandboxed);
      fs.writeFileSync(path.join(sandboxed, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
      fs.writeFileSync(path.join(sandboxed, 'work.md'), '---\nkind: step\nplace: git\nharness: codex\nsandbox: read-only\n---\nWork it.\n');
      const codex = (await stage.main([
        'start',
        'work it',
        '--workflows',
        sandboxed,
        '--repo',
        path.join(ROOT, 'repo'),
        '--no-worktree',
      ])) as StartedAnswer;
      const codexId = codex.id;
      const sandbox = () => [stepsOfRecord(ROOT, codexId)[0]?.sandbox, holdsAny(stepsOfRecord(ROOT, codexId)[0] ?? {}, 'permissionMode')];
      assert.deepEqual(sandbox(), ['read-only', false], "a codex step's sandbox is written under `sandbox` alone");
      await stage.runWith(b.e, tickRun({ repo: ROOT }));
      assert.deepEqual(sandbox(), ['read-only', false], 'at `nemia start` and after a pass');

      fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
      fs.writeFileSync(path.join(dir, 'write.md'), '---\nkind: step\nplace: git\nagent: writer\ndisallowedTools: SendMessage\n---\n');
      fs.writeFileSync(path.join(ROOT, 'workflows', 'agents', 'writer.md'), '---\nkind: step\nallowedTools: Edit(**)\n---\nWrite it.\n');
      const again = (await stage.main([
        'start',
        'write it',
        '--workflows',
        dir,
        '--repo',
        path.join(ROOT, 'repo'),
        '--no-worktree',
      ])) as StartedAnswer;
      assert.doesNotMatch((again.hints ?? []).join('\n'), /former name|is read as `/, 'renamed, the start answers no line to rename');
    },
  );
  s.test('`nemia delete runs` forgets a run of the old store, and the others stay', async () => {
    const forgot = await stage.runWith(b.e, RM.handler({ runId: 'notes' }));
    assert.deepEqual([forgot.id, forgot.removed], ['notes', true]);
    assert.equal(runText(ROOT, 'notes') !== undefined, false, 'its record is gone');
    assert.deepEqual(
      listRuns(ROOT, () => {})
        .map((r) => r.id)
        .filter((id) => ['tides', 'notes', 'drafts'].includes(id))
        .sort(),
      ['drafts', 'tides'],
    );
  });
});
