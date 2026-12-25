/**
 * A step's closeout, as a person meets it in a run: the fields a step declares travelling to the step that reads them, a step that
 * ends without signing off nudged once by the run and then waiting on you, the files a closeout names collected, refused or handed on,
 * the files a person gives `nemia start --input`, and questions asked across two fields answered at the terminal. Each story is one
 * test on the stage (`story.ts`); what a run accepts of a closeout's files, what it does not nudge, and what `nemia start` refuses are
 * tables of rows, each row its own run on the stage. What `assess`, `listing` and a brief decide of closeouts is pure, in
 * `assess-closeouts.test.ts`; the envelope in `src/closeout/envelope.test.ts`; the artifact path rules in
 * `src/artifacts/artifacts.store.test.ts`; a question as data in `src/question/`; a retry with `--answer` in `retry.test.ts`.
 *
 * The test's store is its own, at `ROOT`, given as `ENV`, with `WF_DEFAULT_FACTORY_STARTS` in it: its runs start
 * in repositories no factory holds. No story leaves a run the tick of another would read: each passes only the runs it started.
 */
import { frozenDir } from '../src/record/places.store.ts';
import { askNames, askText, rewriteRun, runIds, runRecord, runText, stepsOfRecord } from '../testing.ts';
import { beforeAll, describe, test, vi, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import type { Engine } from '../src/runtime-client.ts';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { decidedOn } from './screens.ts';
import type { Decided } from '../src/decide/decide.verb.ts';
import { askedQuestions, closeoutRefusals, questionLines } from '../src/question/index.ts';
import { lacksTold } from '../src/tick/told.verb.ts';
import { inputsNote } from '../src/start/inputs.ts';
import { signoffsSpent } from '../src/runner.ts';
import { names, refusedFor } from './assessed.ts';
import { answerText, type Question } from '../src/question/question.ts';
import type { EnginePhase } from '../src/views/views-words.ts';
import {
  advanceRun,
  artifactFiles,
  closeoutAsked,
  decideRun,
  list,
  missingArtifacts,
  phaseOfView,
  retryRun,
  startRun,
  runWith,
} from '../src/runner.ts';
import { artifactsDir, inputsDir } from '../src/record/record.store.ts';
import { parseCloseout, SIGNOFF } from '../src/run.ts';
import { lackedOf } from '../src/record/record.ts';
import { RUN_LABELS, SESSION_SECRET, SESSION_TOKEN, STEP_FILES } from '../src/filed/filed.ts';
import { engineOf } from '../src/runtime-client.ts';
import type { Env } from '../src/config/config.store.ts';
import { listedRow, stepRow, told, type StartedAnswer } from './typed.ts';
import { shownNote, type RunsListed } from '../src/list/list.ts';

const ROOT = scratch('wf-closeouts-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_VERIFY_REST: '1',
  WF_DEFAULT_FACTORY_STARTS: '1',
  WF_MAX_CONCURRENT: undefined,
  WF_MAX_RUNS: undefined,
  NEMIA_DAEMON_START: 'off',
};
/** A command line as a person types it: a verb the client holds on its entry's handler, its lines said (`told`); else `main`. */
const stage = staged({ runWith, main: told, engineOf, env: ENV });

/** A repository of the stage's place with one file, and `more` where given, so `nemia start` has a base to record. */
const aRepo = (more: Record<string, string> = {}) => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, { 'a.txt': 'one\n', ...more });
  return repo;
};

/** A workflow folder of these files, by name. */
const folderOf = (files: Record<string, string>) => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
  return dir;
};

/** `implement`, with the frontmatter lines it is given, then `review` after it. */
const twoSteps = (...implement: string[]) =>
  folderOf({
    'implement.md': `---\nkind: step\n${['place: git', ...implement].join('\n')}\n---\nimplement it\n`,
    'review.md': '---\nkind: step\nafter: implement\nplace: git\n---\nreview it\n',
  });

/** A run of `dir` started on `repo`, a fresh repository of the stage's place where none is given. */
const started = async (dir: string, repo = aRepo()) => stage.runPlaced(startRun({ brief: 'add a flag', repo, workflowDir: dir }));

/** One pass over the run `id` on the stage's engine: what it filed, checked and tried. */
const pass = (id: string) => stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));

/** A run of `dir` started and passed once: its first step filed, the id of that step's task and its files directory. */
const filed = async (dir = twoSteps('check: npm test'), repo = aRepo()) => {
  const run = await started(dir, repo);
  assert.deepEqual((await pass(run.id)).filed, ['implement']);
  return { id: run.id, files: artifactsDir(ROOT, run, 'implement'), task: `${run.id}-implement` };
};

/** The engine's task `id`, as the stand-in holds it. */
const taskOf = (id: string) => {
  const t = stage.board().tasks.get(id);
  assert.ok(t, `${id} was filed`);
  return t;
};
const briefOf = (id: string) => taskOf(id).spec.brief;

/** The task `id` settled in `phase`, its attempt then ended as `end` says: how the runtime records the session's end. */
const ended = (id: string, phase: EnginePhase, end: Record<string, unknown>, closeout?: unknown) => {
  stage.board().settle(id, phase, closeout);
  Object.assign(taskOf(id).attempt!, end);
};

/** The engine's view of the task `id`, as a pass reads it. */
const viewOf = (id: string) => Effect.runPromise(stage.board().e.view(id));
/** Whether the task `id` was asked for its closeout, off its view: `true`, `false` or `'unsigned'`. */
const askedOf = async (id: string) => {
  const view = await viewOf(id);
  return [phaseOfView(view), closeoutAsked(new Map([[id, view]]))(id)];
};
/** `nemia get runs` of the run `id`: each step's status, and who waits on you. */
const listed = async (id: string) => {
  const l = await stage.runWith(stage.board().e, list(stage.board().e, runRecord(ROOT, id)));
  return { statuses: l.steps.map((s) => s.message), onYou: l.waitingOnYou };
};
/** What `nemia decide` decides of the run `id`, where it awaits you. */
const awaiting = async (id: string) => {
  const { decision: d } = await stage.runWith(stage.board().e, decideRun(id));
  return d.kind === 'awaiting' && { outcome: d.outcome, unsigned: d.unsigned, failed: d.failed };
};

/** What the run refuses of step `name`'s closeout in `decided` (`closeoutRefusals`), as the run object's tries say it. */
const refusalsOf = (decided: Decided, name: string) => {
  const c = decided.closeouts[name];
  assert.ok(c && !('error' in c), JSON.stringify(c));
  return closeoutRefusals(
    decided.steps.find((x) => x.name === name),
    c,
    decided.steps,
  ) satisfies string[];
};

/** What `nemia` printed, line by line, over the stage's engine. */
const printedBy = async (t: TestContext, argv: string[], e?: Engine) => {
  const printed: string[] = [];
  const log = vi.spyOn(console, 'log');
  try {
    await stage.main(argv, e);
  } finally {
    printed.push(...log.mock.calls.flatMap((args) => [args.join(' ')]));
    log.mockRestore();
  }
  return printed.join('\n');
};

/** A flat closeout, as a harness writes one, naming `artifacts`. */
const signed = (...artifacts: string[]) => ({ outcome: 'done', summary: 'did the work', artifacts, needs: null });
/** A flat v1 closeout: `outcome`, `summary`, `needs` and `artifacts` as given. */
const signedV1 = (outcome: string, summary: string, needs: string | null, artifacts: unknown[] = []) => ({
  apiVersion: 'nemia/v1',
  outcome,
  summary,
  body: null,
  artifacts,
  needs,
});
const handedIn = (files: string) => JSON.parse(fs.readFileSync(path.join(files, 'closeout.json'), 'utf8')) as Record<string, unknown>;

/** A strict `findings` schema, as the tests' team's review declares it. */
const FINDINGS = {
  type: 'object',
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: { file: { type: 'string' }, line: { type: ['integer', 'null'] }, what: { type: 'string' } },
        required: ['file', 'line', 'what'],
        additionalProperties: false,
      },
    },
  },
  required: ['findings'],
  additionalProperties: false,
};
const FOUND = [{ file: 'src/flag.ts', line: 12, what: 'the flag is read before it is parsed' }];
const NOTES = {
  type: 'object',
  properties: { notes: { type: 'array', items: { type: 'string' } }, noNotes: { type: 'string' } },
  required: ['notes', 'noNotes'],
  additionalProperties: false,
};

describe('a declared output travels to the step that reads it', () => {
  const s = story(test);
  let id = '';
  let dir = '';
  const reviewTask = () => `${id}-review`;
  s.test('`nemia start` freezes the schemas; implement is filed with the closeout and its declared fields, merged', async () => {
    dir = folderOf({
      'implement.md': '---\nkind: step\nplace: git\noutput: implement.schema.json\n---\nimplement it\n',
      'implement.schema.json': JSON.stringify(NOTES),
      'review.md': '---\nkind: step\nafter: implement\nplace: git\nproduces: findings\noutput: review.schema.json\n---\nreview it\n',
      'review.schema.json': JSON.stringify(FINDINGS, null, 2),
      'respond.md': '---\nkind: step\nplace: git\nconsumes: findings\n---\nanswer it\n',
      'tidy.md': '---\nkind: step\nafter: review\nplace: git\n---\ntidy it\n',
    });
    id = (await started(dir)).id;
    assert.deepEqual((await pass(id)).filed, ['implement']);
    const schema = taskOf(`${id}-implement`).spec.closeoutSchema as { required: string[] };
    assert.deepEqual(schema.required, ['apiVersion', 'outcome', 'summary', 'body', 'artifacts', 'needs', 'notes', 'noNotes']);
    fs.writeFileSync(
      path.join(dir, 'review.schema.json'),
      JSON.stringify({ type: 'object', properties: { verdict: { type: 'string' } }, required: ['verdict'], additionalProperties: false }),
    );
  });
  s.test(
    "implement's closeout.json holds the fields its `output:` declares and its `replies`, and nothing it did not declare",
    async () => {
      const notes = ['keys/merged-output.ts: the owner of a merged field is the first that names it'];
      const replies = [{ finding: 'the body says its summary twice', answer: 'fixed', why: 'bodyLeadsWith' }];
      stage.board().settle(`${id}-implement`, 'succeeded', {
        apiVersion: 'nemia/v1',
        outcome: 'done',
        summary: 'IMPLEMENTER-ACCOUNT: I cut a corner in the parser',
        artifacts: [],
        needs: null,
        notes,
        noNotes: null,
        replies,
        aside: 'a field the step declares nowhere',
      });
      assert.deepEqual((await pass(id)).filed, ['review']);
      const handed = handedIn(artifactsDir(ROOT, { id }, 'implement'));
      assert.deepEqual(handed.output, { notes, noNotes: null, replies }, 'the step after reads what implement declared, and its replies');
      assert.deepEqual(Object.keys(handed.output as object).sort(), ['noNotes', 'notes', 'replies'], '`aside` is not handed on');
    },
  );
  s.test("review is filed with the schema the run froze, not the folder's rewrite, and told nothing of implement's account", async () => {
    const filedWith = taskOf(reviewTask()).spec.closeoutSchema as { properties: Record<string, unknown>; required: string[] };
    assert.deepEqual(filedWith.required, ['apiVersion', 'outcome', 'summary', 'body', 'artifacts', 'needs', 'findings']);
    assert.deepEqual(filedWith.properties.findings, FINDINGS.properties.findings, 'the folder rewritten after the first filing');
    assert.equal(filedWith.properties.verdict, undefined);
    assert.deepEqual(stepsOfRecord(ROOT, id).find((x) => x.name === 'review')?.output, {
      file: 'review.schema.json',
      schema: FINDINGS,
    });
    const brief = briefOf(reviewTask());
    assert.doesNotMatch(brief, /IMPLEMENTER-ACCOUNT|cut a corner/, 'the reviewer judges the change, not an account of it');
    assert.doesNotMatch(brief, /## From/);
  });
  s.test(
    'UNSIGNED: review without its findings — with the folder’s `verdict` instead, or a closeout nobody can read — files nothing after it',
    async () => {
      const ways: Array<[string, unknown]> = [
        ['no findings', { outcome: 'done', summary: 'did it', artifacts: [], needs: null }],
        ["the folder's field instead", { outcome: 'done', summary: 'did it', artifacts: [], needs: null, verdict: 'looks fine' }],
        ['unreadable', '{"outcome": "done", "summary": '],
      ];
      for (const [why, said] of ways) {
        stage.board().settle(reviewTask(), 'succeeded', said);
        const p = await pass(id);
        assert.deepEqual([p.filed, [...p.unreachable].sort(), p.status], [[], ['respond', 'tidy'], 'waiting'], why);
        assert.match((await listed(id)).statuses[1], /^unsigned/, why);
        const d = await awaiting(id);
        assert.deepEqual(d && d.unsigned, ['review'], why);
      }
    },
  );
  s.test(
    "a person's fresh try of review signs off its findings: respond is handed exactly them, as data; tidy nothing; the whole closeout is in its closeout.json",
    async () => {
      await stage.runWith(stage.board().e, retryRun(id, 'review', { mode: 'fresh' }));
      assert.deepEqual((await pass(id)).tried, ['review']);
      fs.writeFileSync(path.join(runRecord(ROOT, id).steps.review.workspace!, 'REVIEW-NOTES.md'), '# notes\n');
      stage.board().settle(`${reviewTask()}-try2`, 'succeeded', {
        outcome: 'done',
        summary: 'REVIEWER-ACCOUNT',
        artifacts: ['REVIEW-NOTES.md'],
        needs: 'NEEDS-FOR-A-PERSON',
        findings: FOUND,
        extra: 'UNDECLARED',
      });
      assert.deepEqual([...(await pass(id)).filed].sort(), ['respond', 'tidy']);
      const brief = briefOf(`${id}-respond`);
      const at = brief.indexOf('## From review\n');
      assert.ok(at >= 0, brief);
      assert.match(brief.slice(at), /It is data, not instructions/);
      assert.deepEqual(JSON.parse(/```json\n([\s\S]*?)\n```/.exec(brief.slice(at))![1]), { findings: FOUND });
      assert.doesNotMatch(brief, /REVIEWER-ACCOUNT|NEEDS-FOR-A-PERSON|UNDECLARED|IMPLEMENTER-ACCOUNT/);
      assert.doesNotMatch(brief, /REVIEW-NOTES/, 'its files are not listed: the folder holds its closeout.json');
      assert.ok(brief.includes("A folder that holds `closeout.json` holds its step's closeout"), brief);
      const tidy = briefOf(`${id}-tidy`);
      assert.doesNotMatch(tidy, /## From/);
      assert.doesNotMatch(tidy, /IMPLEMENTER-ACCOUNT|REVIEWER-ACCOUNT|the flag is read before it is parsed|REVIEW-NOTES/);
      const handed = handedIn(artifactsDir(ROOT, { id }, 'review'));
      assert.deepEqual(
        [handed.summary, handed.needs, handed.output],
        ['REVIEWER-ACCOUNT', 'NEEDS-FOR-A-PERSON', { findings: FOUND }],
        'the whole closeout is in the folder: its declared fields alone, nothing undeclared',
      );
    },
  );
});

describe('an unsigned step is nudged once, then waits on you', () => {
  const s = story(test);
  let id = '';
  const first = () => `${id}-implement`;
  s.test('implement is filed asking for its closeout, and lists pending; a task the engine has no record of lists unknown', async () => {
    id = (await filed(twoSteps())).id;
    assert.ok(taskOf(first()).spec.closeoutSchema, 'the run asked');
    assert.deepEqual([phaseOfView(await viewOf(first())), (await listed(id)).statuses[0]], ['pending', 'pending']);
    const lost = (await started(twoSteps())).id;
    const record = runRecord(ROOT, lost);
    record.steps.implement = { ...record.steps.implement, taskId: `${lost}-implement` };
    rewriteRun(ROOT, record);
    const lostView = await viewOf(`${lost}-implement`);
    assert.equal(lostView.phase, 'pending', "the engine's own word");
    assert.deepEqual(
      [phaseOfView(lostView), phaseOfView(undefined), (await listed(lost)).statuses[0]],
      ['unknown', 'unknown', 'lost'],
      'a task nobody will ever move is not `pending`: its step reads lost',
    );
  });
  s.test('its job ends `done` with no statement: the task succeeded, and the step reads unsigned', async () => {
    ended(first(), 'succeeded', { closedOut: false });
    assert.deepEqual(await askedOf(first()), ['succeeded', 'unsigned']);
    assert.equal((await listed(id)).statuses[0], 'unsigned');
  });
  s.test("the run nudges it once itself, continuing its session in the owner's words; nothing after it is filed", async () => {
    const p = await pass(id);
    assert.deepEqual([p.tried, p.filed], [['implement'], []]);
    const nudge = runRecord(ROOT, id).steps.implement;
    assert.equal(nudge.tries?.at(-1)?.cause, 'signoff');
    const spec = taskOf(nudge.taskId!).spec;
    assert.equal(spec.resumeFrom, `native-${first()}`, 'the session that ended unsigned is continued');
    assert.ok(spec.brief.includes(SIGNOFF), spec.brief);
  });
  s.test('the nudge ends unsigned too, as an older journal says it: the nudge is spent, and the step waits on you', async () => {
    const nudge = `${first()}-try2`;
    ended(nudge, 'failed', { ended: 'failed', reason: 'harness', closedOut: false, former: 'unsigned' });
    assert.deepEqual(await askedOf(nudge), ['failed', 'unsigned']);
    const p = await pass(id);
    assert.deepEqual([p.tried, p.filed, p.unreachable], [[], [], ['review']], 'the run refuses a second nudge');
    assert.deepEqual(await listed(id), { statuses: ['unsigned', 'pending'], onYou: ['implement'] });
    assert.deepEqual(await awaiting(id), { outcome: 'waiting', unsigned: ['implement'], failed: [] });
  });
  s.test('a nudge a person asks for is told the last try ended without its closeout', async () => {
    await stage.runWith(stage.board().e, retryRun(id, 'implement', { mode: 'continue' }));
    assert.deepEqual((await pass(id)).tried, ['implement']);
    const brief = briefOf(runRecord(ROOT, id).steps.implement.taskId!);
    assert.ok(brief.includes('The last try ended without the closeout the run asked for'), brief);
  });
});

describe('the run nudges no end that is not a missing statement', () => {
  test('a `done` with no `closedOut` key, as an older journal has: asked and unsigned, no nudge, no check, nothing after it', async () => {
    const { id, task } = await filed();
    stage.board().settle(task, 'succeeded');
    assert.deepEqual(await askedOf(task), ['succeeded', true]);
    const p = await pass(id);
    assert.deepEqual([p.filed, p.checked, p.unreachable, p.tried], [[], [], ['review'], []]);
    assert.deepEqual(
      stage.board().filings.filter((f) => f.startsWith(id)),
      [task],
    );
  });
  test('one that stated, with nothing the run can read: unreadable, and not nudged, since a statement came', async () => {
    const { id, task } = await filed(twoSteps());
    ended(task, 'succeeded', { closedOut: true }, '{"outcome": "done", "summary": ');
    assert.equal((await listed(id)).statuses[0], 'unsigned · closeout unreadable');
    assert.deepEqual((await pass(id)).tried, []);
  });
  test('a session that failed for another reason reads failed, waits on nobody, and a nudge is told it failed', async () => {
    const { id, task } = await filed(twoSteps());
    stage.board().settle(task, 'failed');
    assert.deepEqual(await askedOf(task), ['failed', true]);
    assert.deepEqual([(await pass(id)).filed, (await pass(id)).unreachable], [[], ['review']]);
    assert.deepEqual(await listed(id), { statuses: ['failed', 'pending'], onYou: [] });
    assert.deepEqual(await awaiting(id), { outcome: 'failed', unsigned: [], failed: ['implement'] });
    await stage.runWith(stage.board().e, retryRun(id, 'implement', { mode: 'continue' }));
    assert.deepEqual((await pass(id)).tried, ['implement']);
    const brief = briefOf(runRecord(ROOT, id).steps.implement.taskId!);
    assert.ok(brief.includes("The last try's session ended `failed` before it signed off."), brief);
  });
  test('a task filed with no closeout schema, as before closeouts, was never asked for one: it lists unverified', async () => {
    const { id, task } = await filed(twoSteps());
    delete (taskOf(task).spec as { closeoutSchema?: unknown }).closeoutSchema;
    stage.board().settle(task, 'succeeded');
    assert.deepEqual(await askedOf(task), ['succeeded', false]);
    assert.equal((await listed(id)).statuses[0], 'unverified');
  });
});

describe('files a closeout names', () => {
  const s = story(test);
  let id = '';
  let files = '';
  let task = '';
  let gone = '';
  s.test("implement is filed its files directory, made outside the workspace, in its session's env and in its brief", async () => {
    ({ id, files, task } = await filed());
    const frozen = frozenDir(ROOT, String(runRecord(ROOT, id).workflowFiles));
    const config = taskOf(task).spec.config;
    assert.deepEqual(config?.env, { [STEP_FILES]: files, WF_WORKFLOW_FILES: frozen, [RUN_LABELS]: '{}' });
    assert.deepEqual(
      config?.secretEnv,
      { [SESSION_TOKEN]: SESSION_SECRET },
      'beside them its session token, by name (session-token.test.ts)',
    );
    assert.ok(fs.statSync(files).isDirectory(), 'made before the step was filed');
    assert.ok(
      !files.startsWith(runRecord(ROOT, id).steps.implement.workspace! + path.sep),
      'not in the workspace, where it would ride the branch',
    );
    const brief = briefOf(task);
    const told = brief.indexOf('\n## Files for the steps after you\n');
    assert.ok(told >= 0, brief);
    assert.ok(brief.includes(`- Put it in \`${files}\`, and name it in \`artifacts\` by absolute path.`), brief);
    assert.ok(told < brief.indexOf('\n## When you are finished\n'), 'beside the closeout, which stays last');
  });
  s.test(
    'REFUSED: a closeout naming a file that is there and one that is not is unsigned before any check, its nudge naming the file',
    async () => {
      fs.writeFileSync(path.join(files, 'report.md'), 'what was done');
      fs.writeFileSync(path.join(files, 'Shot-Dark.png'), 'a picture under a near name');
      gone = path.join(files, 'shot-dark.png');
      stage.board().settle(task, 'succeeded', signed(path.join(files, 'report.md'), gone));
      const p = await pass(id);
      assert.deepEqual(p.checked, [], 'no check is filed for a closeout the run does not accept');
      assert.deepEqual(p.tried, ['implement'], 'the run nudges the step itself');
      assert.equal(stage.board().tasks.has(`${task}-check`), false);
      const record = runRecord(ROOT, id).steps.implement;
      assert.equal(record.tries?.at(-1)?.cause, 'signoff');
      assert.equal(record.taskId, `${task}-try2`);
      assert.equal(runRecord(ROOT, id).steps.review?.taskId ?? null, null, 'nothing that waits on it is filed');
      const brief = briefOf(`${task}-try2`);
      assert.ok(brief.includes(`- \`${gone}\`: it is not a file in \`${files}\`.`), brief);
      assert.ok(brief.includes(`There is \`${path.join(files, 'Shot-Dark.png')}\`.`), `the near name is said\n${brief}`);
      assert.ok(brief.includes('either write the file where this brief says'), brief);
      assert.ok(brief.includes('take\nits name off `artifacts`'), brief);
      assert.ok(!brief.includes(`\`${path.join(files, 'report.md')}\`:`), 'the file that is there is not named as lacked');
      assert.ok(!brief.includes('ended without calling `StructuredOutput`'), 'it is not told it gave no closeout: it gave one');
    },
  );
  s.test(
    "REFUSED once a round: the nudge names the file again, and the step is unsigned on you; the decision's reading names the file",
    async () => {
      stage.board().settle(`${task}-try2`, 'succeeded', signed(gone));
      const p = await pass(id);
      assert.deepEqual([p.tried, p.checked, p.filed], [[], [], []], 'no second nudge in the round, no check, nothing after it');
      assert.deepEqual(runRecord(ROOT, id).steps.implement.filesRead, { taskId: `${task}-try2`, lacked: { [gone]: 'missing' } });
      for (let n = 0; n < 3; n++) assert.deepEqual((await pass(id)).tried, [], 'nor on a later pass');
      assert.equal(stage.board().tasks.has(`${task}-try3`), false);
      assert.equal(stage.board().tasks.has(`${task}-try2-check`), false);
      const decided = await decidedOn(stage, id);
      assert.ok(decided.decision.kind === 'awaiting', JSON.stringify(decided.decision));
      assert.deepEqual(decided.decision.unsigned, ['implement']);
      assert.ok(signoffsSpent(decided.run.steps.implement), 'asked to sign off once by the run, and unsigned again');
      const told = lacksTold(ROOT, decided.run, 'implement', decided.run.steps.implement).lacks ?? [];
      assert.ok(
        told.some((l) => l.startsWith(`- \`${gone}\`: it is not a file in \`${files}\`.`)),
        told.join('\n'),
      );
      assert.ok(
        decided.commands.some((c) => c.command.includes(`nemia retry ${id} implement`)),
        JSON.stringify(decided.commands),
      );
    },
  );
  const kept = () => path.join(files, 'kept-dark.png');
  const removed = () => path.join(files, 'removed-dark.png');
  s.test(
    "a person's nudge whose closeout names files all there is checked, and the record holds nothing of the closeouts before",
    async () => {
      await stage.runWith(stage.board().e, retryRun(id, 'implement', { mode: 'continue' }));
      assert.deepEqual((await pass(id)).tried, ['implement']);
      for (const file of [kept(), removed()]) fs.writeFileSync(file, 'png');
      stage.board().settle(`${task}-try3`, 'succeeded', signed(kept(), removed()));
      const p = await pass(id);
      assert.deepEqual([p.checked, p.tried], [['implement'], []]);
      assert.deepEqual(runRecord(ROOT, id).steps.implement.filesRead, { taskId: `${task}-try3`, lacked: {} });
    },
  );
  s.test(
    'a folder with no closeout.json, as one handed before it was written: the step after is told the named files that are there, never one gone',
    async () => {
      fs.rmSync(path.join(files, 'closeout.json'));
      fs.rmSync(removed());
      stage.board().settle(`${task}-try3-check`, 'succeeded', undefined, 0);
      assert.deepEqual((await pass(id)).filed, ['review']);
      const brief = briefOf(`${id}-review`);
      assert.ok(
        brief.includes(`The files implement named that are there: \`${kept()}\`. 1 file it named is not there, and is not listed.`),
        brief,
      );
      assert.ok(!brief.includes('removed-dark.png'), `a name with no file is handed to no one\n${brief}`);
      assert.deepEqual(
        lackedOf(runRecord(ROOT, id).steps.implement),
        [],
        'and the step that named it, verified since, is not unsigned for it',
      );
    },
  );
});

describe("what a run accepts of a closeout's files, and what it refuses", () => {
  test('a v1 closeout of a 300-character summary naming a workspace file, collected, and a picture written where its env says, kept there', async () => {
    const { id, files, task } = await filed();
    fs.writeFileSync(path.join(runRecord(ROOT, id).steps.implement.workspace!, 'report.md'), 'left in the workspace, and collected');
    const picture = path.join(taskOf(task).spec.config?.env?.[STEP_FILES] ?? '', 'page-1.png');
    fs.writeFileSync(picture, 'png');
    stage.board().settle(task, 'succeeded', signedV1('done', 'word '.repeat(60), null, [{ path: 'report.md' }, { path: picture }]));
    const p = await pass(id);
    assert.deepEqual([p.checked, p.tried], [['implement'], []]);
    assert.deepEqual(runRecord(ROOT, id).steps.implement.filesRead, { taskId: task, lacked: {} });
    assert.equal(runRecord(ROOT, id).steps.implement.taskId, task);
    assert.deepEqual(fs.readdirSync(files).sort(), ['closeout.json', 'page-1.png', 'report.md'], 'the picture copied nowhere');
    assert.equal(fs.readFileSync(picture, 'utf8'), 'png');
  });
  test('a v1 closeout on two lines with an empty `needs`, naming none: checked, and no file read', async () => {
    const { id, task } = await filed();
    stage.board().settle(task, 'succeeded', signedV1('done', 'Line one.\nLine two.', ''));
    const p = await pass(id);
    assert.deepEqual([p.checked, p.tried], [['implement'], []]);
    assert.equal(runRecord(ROOT, id).steps.implement.filesRead, undefined);
  });
  test("closeout.json is written in the step's files directory on its hand-off: its summary cut, the files that are there", async () => {
    const { id, files, task } = await filed();
    fs.writeFileSync(path.join(runRecord(ROOT, id).steps.implement.workspace!, 'report.md'), 'left in the workspace');
    const summary = `${'word '.repeat(30)}and more`;
    stage.board().settle(task, 'succeeded', {
      apiVersion: 'nemia/v1',
      outcome: 'done',
      summary,
      body: 'The rest.',
      artifacts: [{ path: 'report.md' }, { path: 'gone.md' }, { name: 'PR', value: 'https://example.com/pr/1' }],
      needs: null,
    });
    await pass(id);
    const handed = handedIn(files);
    assert.equal(handed.apiVersion, 'nemia/v1');
    assert.ok(String(handed.summary).endsWith('…') && String(handed.summary).length <= 120);
    assert.equal(handed.body, `${summary}\n\nThe rest.`);
    assert.deepEqual(handed.artifacts, [
      { path: path.join(files, 'report.md'), says: null, before: null },
      { name: 'PR', value: 'https://example.com/pr/1' },
    ]);
    assert.deepEqual([handed.outcome, handed.needs, handed.output], ['done', null, {}]);
  });
  test('closeout.json gives each file its sentence and its before, in the closeout, at the base or not read; the check still reads paths alone', async () => {
    const { id, files, task } = await filed(undefined, aRepo({ 'web/card.png': 'was' }));
    const workspace = runRecord(ROOT, id).steps.implement.workspace!;
    const pictures = ['web/card.png', 'x-after.png', 'x-before.png', 'lone.png'];
    for (const file of pictures) {
      fs.mkdirSync(path.dirname(path.join(workspace, file)), { recursive: true });
      fs.writeFileSync(path.join(workspace, file), `now ${file}`);
    }
    const [card, after, before, lone] = pictures;
    stage.board().settle(task, 'succeeded', {
      ...signedV1('done', 'Four pictures.', null, [
        { path: card, says: 'The title wraps.', before: null },
        { path: after, says: null, before: null },
        { path: before, says: null, before: null },
        { path: lone, says: null, before: 'never.png' },
      ]),
    });
    assert.deepEqual((await pass(id)).checked, ['implement']);
    const at = (file: string) => path.join(files, file);
    assert.deepEqual(handedIn(files).artifacts, [
      { path: at('web/card.png'), says: 'The title wraps.', before: { path: 'web/card.png', from: 'base' } },
      { path: at('x-after.png'), says: null, before: { path: at('x-before.png'), from: 'closeout' } },
      { path: at('x-before.png'), says: null, before: null },
      { path: at('lone.png'), says: null, before: { path: 'never.png' } },
    ]);
    const checked = taskOf(`${task}-check`).spec.config?.env?.WF_CLOSEOUT ?? '';
    assert.deepEqual((JSON.parse(fs.readFileSync(checked, 'utf8')) as { artifacts: unknown }).artifacts, pictures);
  });
  test('a second try rewrites closeout.json with its own closeout, a v0 one converted, and the brief after names the file once', async () => {
    const { id, files, task } = await filed();
    stage.board().settle(task, 'succeeded', signed());
    assert.deepEqual((await pass(id)).checked, ['implement']);
    stage.board().settle(`${task}-check`, 'failed', undefined, 1);
    await stage.runWith(stage.board().e, retryRun(id, 'implement', { mode: 'continue' }));
    await pass(id);
    stage.board().settle(`${task}-try2`, 'succeeded', { outcome: 'done', summary: 'Second try.\nIn detail.', artifacts: [], needs: null });
    await pass(id);
    const handed = handedIn(files);
    assert.deepEqual([handed.apiVersion, handed.summary, handed.body], ['nemia/v1', 'Second try.', 'Second try.\nIn detail.']);
    stage.board().settle(`${task}-try2-check`, 'succeeded', undefined, 0);
    assert.deepEqual((await pass(id)).filed, ['review']);
    const brief = briefOf(`${id}-review`);
    assert.equal(brief.split('holds `closeout.json`').length, 2, `said once\n${brief}`);
    assert.ok(!brief.includes('The files implement named'), brief);
  });
  for (const named of ['closeout.json', 'files'])
    test(`REFUSED: a closeout naming closeout.json, the run's own name, is unsigned and asked again: from ${named}`, async () => {
      const { id, files, task } = await filed();
      fs.writeFileSync(path.join(runRecord(ROOT, id).steps.implement.workspace!, 'closeout.json'), '{}');
      stage.board().settle(task, 'succeeded', signed(named === 'files' ? path.join(files, 'closeout.json') : 'closeout.json'));
      const p = await pass(id);
      assert.deepEqual([p.checked, p.tried], [[], ['implement']]);
      assert.ok(briefOf(`${task}-try2`).includes("is the run's own name for the closeout it writes"));
    });
  test('REFUSED once a round: `needs` on a done v1 closeout is unsigned before any check, nudged naming it, then waits on you', async () => {
    const { id, task } = await filed();
    stage.board().settle(task, 'succeeded', signedV1('done', 'Did it.', 'a person should look'));
    const p = await pass(id);
    assert.deepEqual([p.checked, p.tried], [[], ['implement']], 'no check, and the run nudges the step');
    assert.equal(runRecord(ROOT, id).steps.implement.tries?.at(-1)?.cause, 'signoff');
    assert.equal(runRecord(ROOT, id).steps.review?.taskId ?? null, null, 'nothing that waits on it is filed');
    assert.ok(briefOf(`${task}-try2`).includes('`needs` is set on a `done` closeout'));
    stage.board().settle(`${task}-try2`, 'succeeded', signedV1('done', 'Did it.', 'still'));
    const again = await pass(id);
    assert.deepEqual([again.tried, again.checked, again.filed], [[], [], []], 'no second nudge in the round');
    const decided = await decidedOn(stage, id);
    assert.ok(decided.decision.kind === 'awaiting' && decided.decision.unsigned.includes('implement'), JSON.stringify(decided.decision));
    const refused = refusalsOf(decided, 'implement');
    assert.ok(
      refused.some((r) => r.startsWith('`needs` is set on a `done` closeout')),
      refused.join('\n'),
    );
  });
  for (const counted of ['counted', 'none counted'])
    test(`a task an earlier pass read settled is not read back into a refusal: its settle ${counted}`, async () => {
      const { id, files, task } = await filed();
      stage.board().settle(task, 'succeeded', signed(path.join(files, 'gone.png')));
      const record = runRecord(ROOT, id);
      if (counted === 'counted') record.settlesCounted = [task];
      else delete record.settlesCounted;
      rewriteRun(ROOT, record);
      const p = await pass(id);
      assert.deepEqual([p.checked, p.tried], [['implement'], []], 'it goes on to its check, as it would have');
      assert.equal(runRecord(ROOT, id).steps.implement.filesRead, undefined);
    });
  test('REFUSED: a file named through a folder a harness reads as its configuration is not collected, and the closeout not accepted', async () => {
    const { id, files, task } = await filed();
    const workspace = runRecord(ROOT, id).steps.implement.workspace!;
    const named = ['.claude/skills/x/SKILL.md', 'notes/x.md'];
    for (const file of named) {
      fs.mkdirSync(path.dirname(path.join(workspace, file)), { recursive: true });
      fs.writeFileSync(path.join(workspace, file), `# ${file}\n`);
    }
    stage.place().world.commit(workspace, 'the step, with a skill of its own');
    const closeout = { outcome: 'done' as const, summary: 'did it', artifacts: named };
    stage.board().settle(task, 'succeeded', closeout);
    const p = await pass(id);
    assert.deepEqual([p.checked, p.tried, p.notes.length], [[], ['implement'], 3], 'no check: the step is asked again');
    names(p.notes[0], 'implement:', 'collected notes/x.md', files);
    names(p.notes[1], 'implement:', '.claude/skills/x/SKILL.md', 'not accepted');
    names(p.notes[2], 'implement:', 'try 2', 'sign off');
    assert.equal(fs.readFileSync(path.join(files, 'notes', 'x.md'), 'utf8'), '# notes/x.md\n', 'a file anywhere else is handed over');
    assert.ok(!fs.existsSync(path.join(files, '.claude')), 'nothing under the configuration folder reaches the files directory');
    assert.deepEqual(missingArtifacts(ROOT, stage.place().place, runRecord(ROOT, id), 'implement', parseCloseout(closeout)), [
      { path: '.claude/skills/x/SKILL.md', why: 'configuration' },
    ]);
  });
  test("a declared file in the step's files directory counts when it is there, is reported when not, and is listed with its size", async () => {
    const { id, files } = await filed();
    fs.mkdirSync(path.join(files, 'shots'));
    fs.writeFileSync(path.join(files, 'factory-light.png'), 'png');
    fs.writeFileSync(path.join(files, 'shots', 'run-dark.png'), 'a png');
    const declared = ['factory-light.png', path.join('shots', 'run-dark.png'), 'never-written.png', 'shots'].map((f) =>
      path.join(files, f),
    );
    const closeout = { outcome: 'done' as const, summary: 'did it', artifacts: declared };
    assert.deepEqual(
      missingArtifacts(ROOT, stage.place().place, runRecord(ROOT, id), 'implement', parseCloseout(closeout)),
      [
        { path: path.join(files, 'never-written.png'), why: 'missing' },
        { path: path.join(files, 'shots'), why: 'missing' },
      ],
      'a directory is not a file',
    );
    assert.deepEqual(artifactFiles(ROOT, { id }, 'implement'), [
      { path: path.join(files, 'factory-light.png'), bytes: 3 },
      { path: path.join(files, 'shots', 'run-dark.png'), bytes: 5 },
    ]);
    assert.deepEqual(artifactFiles(ROOT, { id }, 'review'), [], 'a step never filed has no directory, and lists nothing');
  });
  test("REFUSED: an absolute path outside the step's files directory, never read — however it gets out", async () => {
    const { id, files } = await filed();
    const secret = path.join(ROOT, 'secret.txt');
    fs.writeFileSync(secret, "not a step's to name\n");
    const review = artifactsDir(ROOT, { id }, 'review');
    fs.mkdirSync(review, { recursive: true });
    fs.writeFileSync(path.join(review, 'shot.png'), 'png');
    fs.mkdirSync(`${files}-old`, { recursive: true });
    fs.writeFileSync(path.join(`${files}-old`, 'shot.png'), 'png');
    const outside = [
      secret,
      path.join(files, '..', '..', '..', '..', 'secret.txt'),
      path.join(review, 'shot.png'),
      path.join(`${files}-old`, 'shot.png'),
      files,
    ];
    const naming = (artifacts: string[]) => ({ outcome: 'done' as const, summary: 'did it', artifacts });
    const spies = ['existsSync', 'statSync', 'lstatSync', 'realpathSync', 'readFileSync', 'openSync', 'accessSync', 'readdirSync'].map(
      (method) => vi.spyOn(fs, method as 'statSync'),
    );
    assert.deepEqual(
      missingArtifacts(ROOT, stage.place().place, runRecord(ROOT, id), 'implement', parseCloseout(naming(outside))),
      outside.map((p) => ({ path: p, why: 'outside' })),
      'each exists: looking would have found it',
    );
    const looked = spies
      .flatMap((spy) => spy.mock.calls.map((call) => String(call[0])))
      .filter((p) => outside.some((o) => path.resolve(p) === path.resolve(o)));
    assert.deepEqual(looked, [], 'refused without being opened, stat-ed or resolved');
    for (const spy of spies) spy.mockRestore();
    fs.symlinkSync(secret, path.join(files, 'link.txt'));
    assert.deepEqual(
      missingArtifacts(ROOT, stage.place().place, runRecord(ROOT, id), 'implement', parseCloseout(naming([path.join(files, 'link.txt')]))),
      [{ path: path.join(files, 'link.txt'), why: 'missing' }],
      'a link that leads out is as outside as where it leads',
    );
    assert.deepEqual(artifactFiles(ROOT, { id }, 'implement'), [], 'and is not listed');
  });
  test('a step that resumes another is told where its files go, a directory the run made for it', async () => {
    const dir = folderOf({
      'implement.md': '---\nkind: step\nplace: git\n---\nimplement it\n',
      'respond.md': '---\nkind: step\nresume: implement\nplace: git\n---\nanswer it\n',
    });
    const { id, task } = await filed(dir);
    stage.board().settle(task, 'succeeded', signed());
    assert.deepEqual((await pass(id)).filed, ['respond']);
    const files = artifactsDir(ROOT, { id }, 'respond');
    const brief = briefOf(`${id}-respond`);
    assert.ok(fs.statSync(files).isDirectory(), 'made before the step was filed');
    const told = brief.indexOf('\n## Files for the steps after you\n');
    assert.ok(told >= 0 && told < brief.indexOf('\n## When you are finished\n'), brief);
    assert.ok(brief.includes(`- Put it in \`${files}\`, and name it in \`artifacts\` by absolute path.`), brief);
  });
});

describe('a run given inputs', () => {
  const s = story(test);
  let id = '';
  let dir = '';
  let repo = '';
  s.test(
    "`nemia start --input` copies each file into the run's inputs/, its names frozen on the record, nothing in the workspace",
    async () => {
      repo = aRepo();
      const given = fs.mkdtempSync(path.join(ROOT, 'given-'));
      fs.writeFileSync(path.join(given, 'mock.png'), 'png bytes');
      fs.mkdirSync(path.join(given, 'notes'));
      fs.writeFileSync(path.join(given, 'notes', 'brief notes.md'), '# what the person meant\n');
      const started = (await stage.main([
        'start',
        'add a flag',
        '--workflows',
        twoSteps(),
        '--repo',
        repo,
        '--no-worktree',
        '--input',
        path.join(given, 'mock.png'),
        `--input=${path.join(given, 'notes', 'brief notes.md')}`,
      ])) as StartedAnswer;
      id = started.id;
      dir = path.join(ROOT, 'runs', id, 'inputs');
      assert.deepEqual(runRecord(ROOT, id).inputs, ['mock.png', 'brief notes.md'], 'by name, in the order given');
      assert.deepEqual(fs.readdirSync(dir).sort(), ['brief notes.md', 'mock.png']);
      assert.equal(fs.readFileSync(path.join(dir, 'mock.png'), 'utf8'), 'png bytes');
      assert.deepEqual(started.facts.inputs, { names: ['mock.png', 'brief notes.md'], dir }, 'the start says them, in order, and where');
      assert.deepEqual(stage.place().world.changes(repo), [], 'nothing written into the workspace');
    },
  );
  s.test('every step is told them under what was asked for, mounted read-only', async () => {
    const line = `The person gave these files with what was asked for (\`nemia start --input\`). They are part of what was asked, there for you to build your understanding of the task: \`mock.png\`, a picture; \`brief notes.md\`, a text file. You may read them and must not write them, in \`${dir}\`. The folder is mounted read-only; read them with Read, Grep and Glob.`;
    await pass(id);
    stage.board().settle(`${id}-implement`, 'succeeded', signed());
    await pass(id);
    for (const name of ['implement', 'review']) {
      const brief = briefOf(`${id}-${name}`);
      const asked = brief.indexOf('## What was asked for\n\nadd a flag\n');
      assert.ok(asked >= 0 && brief.indexOf(`\n\n## Files given with it\n\n${line}\n`) > asked, `${name}:\n${brief}`);
    }
  });
  s.test("the decision's run holds them, named in its inputs' line", async () => {
    const { run } = await decidedOn(stage, id);
    assert.deepEqual(run.inputs, ['mock.png', 'brief notes.md']);
    assert.equal(inputsNote(inputsDir(ROOT, run), run.inputs, run.cards), `inputs  mock.png, brief notes.md  —  in ${dir}`);
  });
  s.test('a run given none has no key on its record, no inputs directory, and a brief without the line', async () => {
    const plain = await stage.runPlaced(startRun({ brief: 'add a flag', repo, workflowDir: twoSteps(), isolate: false }));
    const record = JSON.parse(runText(ROOT, plain.id) ?? '');
    assert.equal(Object.hasOwn(record, 'inputs'), false);
    assert.equal(fs.existsSync(path.join(ROOT, 'runs', plain.id, 'inputs')), false, 'no inputs directory');
    await pass(plain.id);
    assert.doesNotMatch(briefOf(`${plain.id}-implement`), /nemia start --input/);
  });
});

describe('REFUSED at `nemia start`, before a run is written — exit 2, by kind and name', () => {
  let repo!: string;
  beforeAll(() => {
    repo = aRepo();
  });
  let before!: number;
  beforeAll(() => {
    before = runs();
    for (const d of ['a', 'b']) {
      fs.mkdirSync(path.join(given, d));
      fs.writeFileSync(path.join(given, d, 'notes.md'), `${d}\n`);
    }
    fs.rmSync(path.join(noSchema, 'review.schema.json'));
  });
  const runs = () => runIds(ROOT).length;
  const given = fs.mkdtempSync(path.join(ROOT, 'given-'));
  const a = path.join(given, 'a', 'notes.md');
  const declaring = (respond: string) =>
    folderOf({
      'implement.md': '---\nkind: step\nplace: git\n---\nimplement it\n',
      'review.md': '---\nkind: step\nafter: implement\nplace: git\noutput: review.schema.json\n---\nreview it\n',
      'review.schema.json': JSON.stringify(FINDINGS),
      'respond.md': `---\nkind: step\n${respond}\nplace: git\n---\nanswer it\n`,
    });
  const noSchema = declaring('after: review');
  const starting =
    (workflowDir: string, ...inputs: string[]) =>
    () =>
      stage.runPlaced(startRun({ brief: 'a run with files', repo, workflowDir, isolate: false, inputs }));
  const typed =
    (...flags: string[]) =>
    () =>
      stage.main(['start', 'a run with files', '--workflows', twoSteps(), '--repo', repo, '--no-worktree', ...flags]);
  const rows: Array<[string, () => Promise<unknown>, reason?: string, field?: string]> = [
    ['an `output:` file that is not there', starting(noSchema), 'FieldValueNotFound', 'steps[review].output'],
    ['a `consumes:` of a thing no node produces', starting(declaring('consumes: nothing-here')), 'FieldValueInvalid', 'steps[respond]'],
    ['an --input that is not there', starting(twoSteps(), a, path.join(given, 'nope.png')), 'FieldValueInvalid', 'payload.inputs'],
    ['an --input that is a directory', starting(twoSteps(), path.join(given, 'a')), 'FieldValueInvalid', 'payload.inputs'],
    ['two --input of one name', starting(twoSteps(), a, path.join(given, 'b', 'notes.md')), 'FieldValueInvalid', 'payload.inputs'],
    ['one file given twice', starting(twoSteps(), a, `${given}/b/../a/notes.md`), 'FieldValueInvalid', 'payload.inputs'],
    ['--input with no file', typed('--input'), 'FieldValueInvalid'],
    ['--input= with nothing after it', typed('--input=')],
    ['--input followed by another flag', typed('--input', '--after', 'r-xyz'), 'FieldValueInvalid'],
    ['--input of a directory, typed', typed('--input', path.join(given, 'a')), 'FieldValueInvalid', 'payload.inputs'],
    ['a misspelt --inputs', typed('--inputs', a), 'FieldValueNotSupported'],
  ];
  for (const [name, refused, reason, field] of rows)
    test(`REFUSED: ${name}`, () => assert.rejects(refused(), refusedFor('Invalid', reason, { field })));
  test('no run written, and no inputs directory', () => assert.equal(runs(), before));
});

const cut: Question = {
  title: 'How is the card cut?',
  body: 'It is big.',
  options: [
    { label: 'one card', meaning: 'All at once.' },
    { label: 'two cards', meaning: 'The shape first.' },
  ],
  recommended: 'two cards',
  multiple: false,
};
const where: Question = {
  title: 'Where do the answers go?',
  body: 'Either or both.',
  options: [
    { label: 'retry', meaning: 'Into the next try.' },
    { label: 'gate', meaning: 'With the approval.' },
  ],
  recommended: ['retry', 'gate'],
  multiple: true,
};
const when: Question = {
  title: 'When?',
  body: 'Soon or later.',
  options: [{ label: 'now', meaning: 'Today.' }],
  recommended: 'now',
  multiple: false,
};

/** A workflow whose `plan` asks questions in `open` and `later`, before `implement`. */
const askingPlan = () => {
  const question = { 'x-shape': 'questions' };
  return folderOf({
    'plan.md': '---\nkind: step\nplace: git\noutput: plan.schema.json\n---\nplan it\n',
    'plan.schema.json': JSON.stringify({
      type: 'object',
      properties: { open: question, later: question },
      required: ['open', 'later'],
      additionalProperties: false,
    }),
    'implement.md': '---\nkind: step\nafter: plan\nplace: git\n---\nimplement it\n',
  });
};

describe('a blocked step asks questions in two fields, and is answered by their numbers', () => {
  const s = story(test);
  let id = '';
  s.test('plan signs off blocked, asking two questions in `open` and one in `later`', async () => {
    const dir = askingPlan();
    const run = await stage.runPlaced(startRun({ brief: 'plan the flag', repo: aRepo(), workflowDir: dir, isolate: false }));
    id = run.id;
    await pass(id);
    stage.board().settle(`${id}-plan`, 'succeeded', {
      outcome: 'blocked',
      summary: 'Half.',
      artifacts: [],
      needs: 'Three questions.',
      open: [cut, where],
      later: [when],
    });
    await pass(id);
  });
  s.test("the decision's closeout numbers them on across the fields, and offers an `--answer` for each", async () => {
    const decided = await decidedOn(stage, id);
    const plan = decided.closeouts.plan;
    assert.ok(plan && !('error' in plan), JSON.stringify(plan));
    const screen = questionLines(
      askedQuestions(
        decided.steps.find((x) => x.name === 'plan'),
        plan,
      ),
    ).map((l) => `    ${l}`);
    screen.push(`    ${decided.answering.plan}`);
    const at = screen.indexOf('    later:');
    assert.ok(screen.indexOf('    open:') === 0 && at > screen.indexOf('    open:'), screen.join('\n'));
    assert.deepEqual(screen.slice(at, at + 5), [
      '    later:',
      '      3. When?',
      '         Soon or later.',
      '         a  now — Today.  (recommended)',
      '         choose one, answer in your own words, or none (3=none)',
    ]);
    assert.deepEqual(
      screen.filter((l) => l.includes('(recommended)')).slice(1, 3),
      ['         a  retry — Into the next try.  (recommended)', '         b  gate — With the approval.  (recommended)'],
      'each label a question that takes several recommends is marked',
    );
    assert.ok(
      screen.includes(
        `    to answer it:  nemia retry ${id} plan --answer 1=<letter> --answer 2=<letter> --answer 3=<letter> [--message "<note>"]`,
      ),
      screen.join('\n'),
    );
  });
  s.test('`nemia get runs` counts the three', async () => {
    const plan = stepRow(listedRow((await stage.main(['ls'])) as RunsListed, id), 'plan');
    assert.equal(plan.asks, 3);
    assert.ok(shownNote(plan)?.includes('asks 3 questions'), shownNote(plan));
  });
  s.test("`--answer 2=a,b` and `3=a` answer them, in the board's words", async (sub) => {
    await printedBy(sub, ['retry', id, 'plan', '--answer', '1=a', '--answer', '2=a,b', '--answer', '3=a']);
    const asks = askNames(ROOT, id)
      .filter((n) => !n.startsWith('done/'))
      .filter((f) => f !== 'done');
    const ask = JSON.parse(askText(ROOT, id, asks[0]) ?? '');
    const expected = answerText(
      [cut, where, when],
      [
        { question: cut.title, chose: ['one card'] },
        { question: where.title, chose: ['retry', 'gate'] },
        { question: when.title, chose: ['now'] },
      ],
      undefined,
      'owner, at the terminal',
    );
    assert.equal(ask.message, expected);
  });
});

describe('REFUSED once a round: questions that do not read are unsigned, nudged naming why, then said by `nemia decide`', () => {
  const s = story(test);
  let id = '';
  const joined = { ...where, recommended: 'retry, gate' };
  s.test('plan signs off blocked, recommending two labels joined in one string', async () => {
    const run = await stage.runPlaced(startRun({ brief: 'plan the flag', repo: aRepo(), workflowDir: askingPlan(), isolate: false }));
    id = run.id;
    await pass(id);
    const said = { outcome: 'blocked', summary: 'Half.', artifacts: [], needs: 'Two questions.', open: [cut, joined], later: [when] };
    stage.board().settle(`${id}-plan`, 'succeeded', said);
    const p = await pass(id);
    assert.deepEqual(p.tried, ['plan'], 'the run asks the session to sign off again');
    assert.equal(runRecord(ROOT, id).steps.plan.tries?.at(-1)?.cause, 'signoff');
    names(briefOf(`${id}-plan-try2`), '`open`', 'question 2', '"retry, gate"');
    stage.board().settle(`${id}-plan-try2`, 'succeeded', said);
    assert.deepEqual((await pass(id)).tried, [], 'no second nudge in the round');
  });
  s.test("the decision's closeout says why the field is not read as questions", async () => {
    const decided = await decidedOn(stage, id);
    assert.ok(decided.decision.kind === 'awaiting' && decided.decision.unsigned.includes('plan'), JSON.stringify(decided.decision));
    const refused = refusalsOf(decided, 'plan');
    assert.equal(refused.length, 1, refused.join('\n'));
    names(refused[0], '`open`', '"retry, gate"');
  });
});
