/**
 * A step's tries, on disk and at the terminal: the check the run files on a signed step and what it hands the step after it, the tries
 * `retries:` files when it refuses, and a person's — `nemia retry` nudged, fresh, on another model, rechecked, with an answer, over an
 * ask `nemia pause --now` wrote, on a session its harness blocked, past a budget with `--budget`, and with the answers to the questions
 * a step asks (`--answer`, as `nemia approve --answer` at a gate). And `nemia say` to a running step, a step denied a call, and what the
 * run files held open. Each story is one test on the stage (`story.ts`); each verb's refusals are a table. What `retryRefusal` and
 * `assess` decide is pure, in `src/retry/retry.test.ts` and `assess-*.test.ts`; a pass that died and a race with the engine are
 * `store.test.ts`'s, a task held open answered or closed `held.test.ts`'s.
 *
 * The store is the file's own, at `ROOT`, given as `ENV`, with `WF_DEFAULT_FACTORY_STARTS` on it: its runs start
 * in repositories no factory holds.
 */
import {
  askNames,
  askText,
  askWhere,
  keepSteps,
  listRuns,
  markCancelled,
  plantAsk,
  plantRun,
  readAnswers,
  retryAsk,
  runFolderNames,
  runIds,
  runRecord,
  runsNow,
  runText,
  stepsOfRecord,
} from '../testing.ts';
import { beforeAll, describe, test, vi, type TestContext } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import { MOMENTUM } from '../src/status/status.ts';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import type { TaskView } from 'agent-runtime';
import type { TestEnd } from 'agent-runtime/testing';
import type { Engine } from '../src/runtime-client.ts';
import type { RepositoryRun, Run, StepRecord } from '../src/run.ts';
import type { EnginePhase } from '../src/views/views-words.ts';
import { scratch } from 'test-kit/scratch';
import { teamCopy } from './team.ts';
import { placeOver, unreadBy } from './place-over.ts';
import { staged, story } from './story.ts';
import { decidedOn, decisionOn, offeredOn } from './screens.ts';
import { askedQuestions, closeoutRefusals, questionLines } from '../src/question/index.ts';
import { argvOf, linesOf, names, refusedFor } from './assessed.ts';
import { answerText, approvedAnswerText, type Question } from '../src/question/question.ts';
import {
  advanceRun,
  closeoutAsked,
  decideRun,
  exitVerdicts,
  list,
  phaseOfView,
  retryRun,
  sayRun,
  OWNER,
  startRun,
  runWith,
} from '../src/runner.ts';
import { stepsNow as stepsOf } from './steps-now.ts';
import { PlaceService } from '../src/place/place.store.ts';
import { artifactsDir } from '../src/store-files/paths.store.ts';
import { frozenDir } from '../src/record/places.store.ts';
import { checkOutputFile } from '../src/check/check.store.ts';
import { readToken, sessionSecrets } from '../src/token/token.store.ts';
import { SESSION_SECRET } from '../src/filed/filed.ts';
import { passStanding } from '../src/standing/standing.verb.ts';
import { isRepositoryRun, LINE_NAME, shownNote, shownStatus } from '../src/run.ts';
import type { Listing, RunsListed } from '../src/list/list.ts';
import { verdictWord } from '../src/check/check.ts';
import { configRefusal, engineOf } from '../src/runtime-client.ts';
import { listedRow, stepRow, told } from './typed.ts';
import { SAY } from '../src/say/commands.verb.ts';

const ROOT = scratch('wf-retry-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Record<string, string | undefined> = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_MAX_CONCURRENT: undefined,
  WF_MAX_RUNS: undefined,
  WF_DEFAULT_FACTORY_STARTS: '1',
  WF_VERIFY_REST: '1',
  WF_CHECK_MEMORY_REQUEST: '3Gi',
};
/** A command line as a person types it: a verb the client holds on its entry's handler, its lines said (`told`); else `main`. */
const stage = staged({ runWith, main: told, engineOf, env: ENV });
const filesStore = runsNow(ROOT);

/** A repository with one commit, so `nemia start` has a base to record. */
const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, {});
  return repo;
};

/** The commit a run's branch is at in the test place: what a check filed on it records (`CheckTask.tip`). */
const filedOn = (r: RepositoryRun) => stage.place().world.tip(r.repo, r.branch) satisfies string | null;

/** A workflow folder of one step `implement`, with the frontmatter lines it is given. */
const implementOnly = (lines: string[] = []) => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'implement.md'), `---\nkind: step\n${['place: git', ...lines].join('\n')}\n---\nimplement it\n`);
  return dir;
};

/** A run of `workflowDir` started and ticked once on the stage's engine: its first step filed. */
const startedOn = async (workflowDir: string, brief: string) => {
  const run = await stage.runPlaced(startRun({ brief, repo: aRepo(), workflowDir }));
  await stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, run.id)));
  return run.id;
};

describe('a person tries a failed step again, fresh, on another model', () => {
  const s = story(test);
  let id = '';
  s.test('implement, on Claude Code at the model opus, is filed and fails', async () => {
    id = await startedOn(implementOnly(['model: opus']), 'the flag');
    stage.board().settle(`${id}-implement`, 'failed');
  });
  s.test('REFUSED: a fresh try on a model its harness refuses, named by the flag as typed, and no ask written', async () => {
    const harnessSaid = configRefusal('claude', { model: '' });
    assert.equal(typeof harnessSaid, 'string', 'the fixture: the harness refuses an empty model');
    await assert.rejects(
      stage.runWith(stage.board().e, retryRun(id, 'implement', { mode: 'fresh', model: '' })),
      refusedFor('Invalid', 'FieldValueInvalid', { field: 'steps[implement]' }),
    );
    assert.deepEqual(filesStore.asks.read(id).asks, [], 'nothing written');
  });
  s.test('a fresh try on a model its harness takes is asked for', async () => {
    const { ask } = await stage.runWith(stage.board().e, retryRun(id, 'implement', { mode: 'fresh', model: 'sonnet' }));
    assert.deepEqual([ask.try, ask.mode, ask.model], [2, 'fresh', 'sonnet']);
  });
  s.test('the next tick files try 2, fresh on that model, the first behind it', async () => {
    await stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));
    const record = runRecord(ROOT, id).steps.implement;
    assert.equal(record.taskId, `${id}-implement-try2`);
    assert.deepEqual(
      record.tries?.map((x) => [x.taskId, x.cause, x.model]),
      [[`${id}-implement`, 'fresh', 'sonnet']],
    );
  });
});

/** The ask `nemia pause --now` wrote for try 2 of a run's implement, which it stopped, written on disk where a pause writes it. */
const pauseAskOf = (id: string) => {
  const ask = { step: 'implement', try: 2, mode: 'continue', interrupted: `${id}-implement`, at: '2026-10-04T12:00:00.000Z' };
  plantAsk(ROOT, id, retryAsk('implement', 2), JSON.stringify(ask));
  return ask;
};
const onDisk = (id: string, name: string) => JSON.parse(askText(ROOT, id, name) ?? '') as unknown;

describe("a retry over a void pause ask waits for the pass that sets it aside, then is written at the ask's name", () => {
  let pauseAsk!: unknown;
  const s = story(test);
  let id = '';
  s.test('implement is filed and fails on its own, with the ask a pause at once wrote for its next try on disk', async () => {
    id = await startedOn(implementOnly(), 'the pause');
    stage.board().settle(`${id}-implement`, 'failed');
    pauseAsk = pauseAskOf(id);
  });
  s.test('REFUSED: the retry, held by the void ask, which the verb leaves for the tick', async () => {
    await assert.rejects(
      stage.runWith(stage.board().e, retryRun(id, 'implement', { mode: 'fresh', message: 'start over' })),
      refusedFor('Conflict', 'NotWaiting', { field: 'steps[implement]' }),
    );
    assert.deepEqual(onDisk(id, retryAsk('implement', 2)), pauseAsk);
    assert.equal(
      askNames(ROOT, id).some((name) => name.startsWith('done/')),
      false,
      'the verb moves no file the tick reads',
    );
  });
  s.test('a pass sets the void ask aside into done/', async () => {
    await stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));
    assert.deepEqual(onDisk(id, 'done/retry-implement-2'), pauseAsk);
  });
  s.test("the retry is then written at the ask's name", async () => {
    const { ask } = await stage.runWith(stage.board().e, retryRun(id, 'implement', { mode: 'fresh', message: 'start over' }));
    assert.deepEqual(onDisk(id, retryAsk('implement', 2)), ask);
  });
});

describe('a pause ask still due holds a retry of its try, and is left as it is', () => {
  let pauseAsk!: unknown;
  const s = story(test);
  let id = '';
  s.test('implement is filed and stopped by the pause, which wrote the ask of its next try', async () => {
    id = await startedOn(implementOnly(), 'the pause');
    stage.board().settle(`${id}-implement`, 'stopped');
    pauseAsk = pauseAskOf(id);
  });
  s.test('REFUSED: the retry, the try asked by nemia pause --now; the ask left, nothing set aside', async () => {
    await assert.rejects(
      stage.runWith(stage.board().e, retryRun(id, 'implement', { mode: 'fresh' })),
      refusedFor('Conflict', 'NotWaiting', { field: 'steps[implement]' }),
    );
    assert.deepEqual(onDisk(id, retryAsk('implement', 2)), pauseAsk);
    assert.equal(
      askNames(ROOT, id).some((name) => name.startsWith('done/')),
      false,
    );
  });
});

const cut: Question = {
  title: 'How is the card cut?',
  body: 'It is big.',
  options: [
    { label: 'one card', meaning: 'All at once.' },
    { label: 'two cards', meaning: 'The shape first.' },
    { label: 'three', meaning: 'Thin.' },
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
  recommended: null,
  multiple: true,
};

/** A workflow folder of `plan → implement`, plan declaring `open`, a field of questions, gated where `gate` says so. */
const planned = (gate: boolean) => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  const plan = ['place: git', 'output: plan.schema.json', ...(gate ? ['gate: true'] : [])];
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'plan.md'), `---\nkind: step\n${plan.join('\n')}\n---\nplan it\n`);
  fs.writeFileSync(
    path.join(dir, 'plan.schema.json'),
    JSON.stringify({
      type: 'object',
      properties: { open: { 'x-shape': 'questions', description: 'What is undecided.' } },
      required: ['open'],
      additionalProperties: false,
    }),
  );
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'implement.md'), '---\nkind: step\nafter: plan\nplace: git\n---\nimplement it\n');
  return dir;
};

/** A run whose plan signed off — blocked, or done at its gate — asking `open`, on the stage's engine. */
const asking = async ({ gate = false, open = [cut, where] as unknown[] } = {}) => {
  const id = await startedOn(planned(gate), 'plan the flag');
  const outcome = gate ? 'done' : 'blocked';
  stage
    .board()
    .settle(`${id}-plan`, 'succeeded', { outcome, summary: 'Half.', artifacts: [], needs: gate ? null : 'Two questions.', open });
  await stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));
  return id;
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
  return printed.join('\n').split('\n');
};

const asksOf = (id: string) => askNames(ROOT, id).filter((n) => !n.startsWith('done/'));
const askRead = (id: string, name: string) => JSON.parse(askText(ROOT, id, name) ?? '');
/** The row of the step `plan` of the run `id` in what `nemia get runs` answers (`RunsListed`). */
const planOf = async (id: string) => stepRow(listedRow((await stage.main(['ls'])) as RunsListed, id), 'plan');

/** A step's row as `nemia get runs` words it: its word, its cost, its branch and its note. */
const wordsOf = (row: Listing['steps'][number]) => [shownStatus(row), row.cost, row.branch, shownNote(row)];

describe('a planner blocked on two questions is answered at the terminal', () => {
  const s = story(test);
  let id = '';
  s.test('plan signs off blocked, asking two questions', async () => {
    id = await asking();
  });
  s.test(
    "the decision's closeout numbers them, each option lettered, the recommended marked, and its reading says the `--answer` to give",
    async () => {
      const screen = await questionsSaid(id);
      const at = screen.indexOf('    open:');
      assert.ok(at === 0, screen.join('\n'));
      assert.deepEqual(screen.slice(at, at + 12), [
        '    open:',
        '      1. How is the card cut?',
        '         It is big.',
        '         a  one card — All at once.',
        '         b  two cards — The shape first.  (recommended)',
        '         c  three — Thin.',
        '         choose one, answer in your own words, or none (1=none)',
        '      2. Where do the answers go?',
        '         Either or both.',
        '         a  retry — Into the next try.',
        '         b  gate — With the approval.',
        '         choose one or more, answer in your own words, or none (2=none)',
      ]);
      assert.ok(!screen.some((l) => l.includes('title: How is the card cut?')), 'the field is not dumped as well');
      assert.ok(
        screen.includes(`    nemia retry ${id} plan --answer 1=<letter> --answer 2=<letter> [--message "<note>"]`),
        screen.join('\n'),
      );
    },
  );
  s.test('`nemia get runs` counts the questions in the note of the step waiting on you', async () => {
    const plan = await planOf(id);
    assert.equal(plan.asks, 2, JSON.stringify(plan));
    assert.deepEqual(wordsOf(plan), ['succeeded · BLOCKED', undefined, `wf/${id}/run`, 'asks 2 questions']);
  });
  s.test("`nemia retry --answer` files a try whose message is the board's words for the answers, given at the terminal", async () => {
    const asked = (await stage.main(['retry', id, 'plan', '--answer', '1=b', '--answer', '2=A,b: both'])) as { try?: number };
    const [ask] = asksOf(id);
    const expected = answerText(
      [cut, where],
      [
        { question: cut.title, chose: ['two cards'] },
        { question: where.title, chose: ['retry', 'gate'], own: 'both' },
      ],
      undefined,
      'owner, at the terminal',
    );
    assert.equal(askRead(id, ask).message, expected);
    assert.equal(asked.try, 2, 'the answers ask for try 2 of plan');
  });
  s.test('another run answered in its own words, `--message` the note', async () => {
    const noted = await asking();
    await stage.main(['retry', noted, 'plan', '--answer', '1: neither', '--answer', '2=a', '--message', 'thanks']);
    const message = askRead(noted, asksOf(noted)[0]).message as string;
    assert.ok(message.endsWith('\n\nNote: thanks\n\nAnswered by: owner, at the terminal'), message);
    assert.ok(message.includes('1. How is the card cut?\n   In my own words: neither'), message);
  });
});

describe("a gated planner's questions are answered with its approval", () => {
  const s = story(test);
  let id = '';
  s.test('plan signs off done at its gate, asking two questions', async () => {
    id = await asking({ gate: true });
  });
  s.test("the decision says its gate's approval with an `--answer` for each", async () => {
    const gate = (await decidedOn(stage, id)).gates.plan;
    const form = '--answer 1=<letter> --answer 2=<letter> [--message "<note>"]';
    assert.ok(gate?.startsWith(`awaiting approval:  nemia approve ${id} plan ${form}  — or send it back:`), gate);
  });
  s.test('`nemia get runs` counts the questions asked at the gate', async () => {
    const plan = await planOf(id);
    assert.equal(plan.asks, 2, JSON.stringify(plan));
  });
  s.test("`nemia approve --answer` approves with the board's words for the answers, given at the terminal", async () => {
    const approved = (await stage.main(['approve', id, 'plan', '--answer', '1=a', '--answer', '2=b', '--message', 'go'])) as {
      step: string;
      try: number;
    };
    const answers = [
      { question: cut.title, chose: ['one card'] },
      { question: where.title, chose: ['gate'] },
    ];
    const expected = approvedAnswerText('plan', [cut, where], answers, 'go', 'owner, at the terminal');
    const written = askRead(id, 'approve-plan-1');
    assert.equal(written.message, expected);
    assert.deepEqual([written.answers, written.note], [answers, 'go'], 'and as data, the note apart');
    assert.deepEqual([approved.step, approved.try], ['plan', 1]);
  });
  s.test('approved, it waits on no one: `nemia get runs` says nothing of its questions', async () => {
    const plan = await planOf(id);
    assert.equal(plan.asks, undefined, JSON.stringify(plan));
    assert.doesNotMatch(wordsOf(plan).join(' '), /asks/);
  });
});

describe('what the decision and `nemia get runs` say of a step asking no question, or one that does not decode', () => {
  test('`nemia get runs` says nothing of questions for a blocked step that asks none', async () => {
    const bare = await asking({ open: [] });
    const plan = await planOf(bare);
    assert.equal(plan.asks, undefined, JSON.stringify(plan));
    assert.deepEqual(wordsOf(plan), ['succeeded · BLOCKED', undefined, `wf/${bare}/run`, undefined]);
  });
  test('a gate whose step asks none is approved with `--message`', async () => {
    const bare = await asking({ gate: true, open: [] });
    const gate = (await decidedOn(stage, bare)).gates.plan;
    assert.ok(gate?.startsWith(`awaiting approval:  nemia approve ${bare} plan [--message "<words>"]  — or send it back:`), gate);
  });
  test('a question field that does not decode is refused back once, then read as a field, saying why', async () => {
    const open = [{ title: 'Half a question' }];
    const half = await asking({ open });
    assert.equal(runRecord(ROOT, half).steps.plan.tries?.at(-1)?.cause, 'signoff', 'the run asks the session to mend it');
    stage
      .board()
      .settle(`${half}-plan-try2`, 'succeeded', { outcome: 'blocked', summary: 'Half.', artifacts: [], needs: 'Two questions.', open });
    await stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, half)));
    const decided = await decidedOn(stage, half);
    const c = decided.closeouts.plan;
    assert.ok(c && !('error' in c), JSON.stringify(c));
    const step = decided.steps.find((x) => x.name === 'plan');
    assert.deepEqual(c.output?.open, open, 'the field is kept as given');
    assert.deepEqual(askedQuestions(step, c), [], 'and not read as questions');
    const refused = closeoutRefusals(step, c, decided.steps);
    assert.equal(refused.length, 1, refused.join('\n'));
    names(refused[0], '`open`', 'question 1');
    assert.ok((await offeredOn(stage, half)).includes(`nemia retry ${half} plan`));
  });
});

describe('REFUSED: `nemia retry --answer` that does not fit the questions the step asks now — exit 2, by name, nothing written', () => {
  let id!: string;
  let none!: string;
  beforeAll(async () => {
    id = await asking();
    none = await asking({ open: [] });
  });
  const retry = (run: string, ...answers: string[]) => stage.main(['retry', run, 'plan', ...answers.flatMap((a) => ['--answer', a])]);
  const rows: Array<[string, () => [() => Promise<unknown>, reason?: string, field?: string]]> = [
    ['a number past them', () => [() => retry(id, '1=a', '3=a'), 'FieldValueInvalid', 'payload.answers']],
    ['a letter not offered', () => [() => retry(id, '1=d', '2=a'), 'FieldValueInvalid', 'payload.answers']],
    ['a question answered twice', () => [() => retry(id, '1=a', '1=b', '2=a'), 'FieldValueInvalid', 'payload.answers']],
    ['a question left out', () => [() => retry(id, '1=a'), 'FieldValueInvalid', 'payload.answers']],
    ['two options where one is taken', () => [() => retry(id, '1=a,b', '2=a'), 'FieldValueInvalid', 'payload.answers']],
    ['no answer at all', () => [() => retry(id, 'one=a'), 'FieldValueInvalid', 'payload.answers']],
    ['a step that asks no questions, naming --message instead', () => [() => retry(none, '1=a'), 'FieldValueInvalid', 'payload.answers']],
    [
      '--answer with --recheck, before a run is read',
      () => [() => stage.main(['retry', 'no-such-run-zz9z', 'plan', '--recheck', '--answer', '1=a']), undefined],
    ],
  ];
  for (const [name, later] of rows)
    test(name, () => {
      const [typed, reason, field] = later();
      return assert.rejects(typed(), refusedFor('Invalid', reason, { field }));
    });
  test('nothing written', () => {
    assert.deepEqual(asksOf(id), []);
    assert.deepEqual(asksOf(none), []);
  });
});

const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };

/** A workflow folder: `implement`, with the frontmatter lines it is given, and `review` after it. */
const implementThenReview = (lines: string[] = []) => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'implement.md'), `---\nkind: step\n${['place: git', ...lines].join('\n')}\n---\nimplement it\n`);
  fs.writeFileSync(path.join(dir, 'review.md'), '---\nkind: step\nafter: implement\nplace: git\n---\nreview it\n');
  return dir;
};

/** `nemia start` of `workflowDir` over a fresh repository, the steps in its checkout: a repository run, unticked. */
const startedRun = async (workflowDir: string, labels?: readonly string[]) => {
  const run = await stage.runPlaced(
    startRun({ brief: 'add a flag', repo: aRepo(), workflowDir, ...(labels ? { labels: { edits: labels } } : {}) }),
  );
  assert.ok(isRepositoryRun(run), `${run.id} works on a repository`);
  return run;
};

/** One pass of the tick over the run `id`, on the stage's engine, the run read through the store as the daemon reads it: labels and all. */
/** The daemon's sweep of where the store's repositories stand, written to `standing.json`, which `nemia decide` reads (`passStanding`). */
const standingPass = () => stage.runWith(stage.board().e, passStanding(listRuns(ROOT)));
const tick = (id: string) => stage.runWith(stage.board().e, advanceRun(filesStore.runs.read(id)));

/** The attempt of `id` ended in `phase` with what `end` says — its closeout, exit code, reason, cost, denials, what it printed. */
const ended = (id: string, phase: EnginePhase, end: TestEnd = {}) => {
  stage.board().end(id, phase, end);
};

/** `nemia start` over `implement` (with `lines`) → `review`, run until implement, signed as `signed` says, has its check settled. */
const throughCheck = async (lines: string[], phase: EnginePhase, end: TestEnd = {}, signed: TestEnd = { closeout: SIGNED }) => {
  const run = await startedRun(implementThenReview(lines));
  await tick(run.id);
  ended(`${run.id}-implement`, 'succeeded', signed);
  await tick(run.id);
  ended(`${run.id}-implement-check`, phase, end);
  return run;
};

/** The retry asks waiting in a run's directory, by name. */
const retryAsks = (id: string) => asksOf(id).filter((f) => f.startsWith('retry-'));
/** The record of `id` as the tick wrote it, unread by `runRecord`. */
const storedText = (id: string) => runText(ROOT, id) ?? '';

/** When the last recheck of implement was filed, as the try behind it keeps it: an instant of this test's run. */
const recheckedAt = (id: string) => {
  const kept = runRecord(ROOT, id).steps.implement?.tries?.at(-1)?.recheckedAt;
  assert.ok(kept && Math.abs(Date.now() - Date.parse(kept)) < 120_000, 'the recheck is dated by its filing');
  return kept;
};

/**
 * A step's record without what every filing writes of the revisions it took — the agent and skill pins and the digest of its closeout
 * schema and the fields it declared, whose subject is `revisions.test.ts`.
 */
const filedAs = (record: StepRecord | undefined) => {
  const { pinned: _, closeoutHash: __, declared: ___, ...rest } = record ?? { taskId: null };
  return rest satisfies Partial<StepRecord>;
};

/** The JSON under a brief's `heading`. */
const dataUnder = (brief: string, heading: string) =>
  JSON.parse(new RegExp(`${heading}\\n[\\s\\S]*?\\n\`\`\`json\\n([\\s\\S]*?)\\n\`\`\``).exec(brief)![1]);

/** What `nemia` printed, joined, over the stage's engine. */
/** Run `id`'s plan questions as its decision's closeout numbers them (`questionLines`), then the `--answer` its reading offers. */
const questionsSaid = async (id: string) => {
  const decided = await decidedOn(stage, id);
  const c = decided.closeouts.plan;
  assert.ok(c && !('error' in c), JSON.stringify(c));
  const asked = questionLines(
    askedQuestions(
      decided.steps.find((x) => x.name === 'plan'),
      c,
    ),
  );
  const answer = decided.commands.find((x) => x.label === 'answer')?.command ?? '';
  return [...asked, answer].map((l) => `    ${l}`);
};

/** A declared closeout field set beside the four, as a step's `output:` schema says. */
const DECLARED = {
  type: 'object',
  properties: { notes: { type: 'array', items: { type: 'string' } }, noNotes: { type: ['string', 'null'] } },
  required: ['notes', 'noNotes'],
  additionalProperties: false,
};

describe("a checked step, from its check's filing to `retries:` spent and the run waiting on you", () => {
  let b!: import('./story.ts').Board;
  let dir!: string;
  let run!: RepositoryRun;
  beforeAll(() => {
    const t = teardowns();
    b = stage.board();
    dir = implementThenReview([
      'output: implement.schema.json',
      'check: npm test && npm run typecheck',
      'retries: 1',
      'memory: 4Gi',
      'memoryRequest: 1Gi',
      'checkMemory: 64Mi',
    ]);
    fs.writeFileSync(path.join(dir, 'implement.schema.json'), JSON.stringify(DECLARED));
    return t.end;
  });
  const s = story(test);
  const id = () => run.id;
  const check1 = () => `${id()}-implement-check`;
  const try2 = () => `${id()}-implement-try2`;
  const check2 = () => `${id()}-implement-try2-check`;
  s.test('implement is filed, and a `check:` planted in the folder afterwards is planted after the run froze it', async () => {
    run = await startedRun(dir, ['work=fix']);
    await tick(id());
    fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    fs.writeFileSync(path.join(dir, 'implement.md'), '---\nkind: step\nplace: git\ncheck: true\n---\nimplement it\n');
  });
  s.test("implement's session is told the run's labels as its check will be, by the pass that filed it", () => {
    assert.equal(b.tasks.get(`${id()}-implement`)?.spec.config?.env?.WF_LABELS, '{"work":"fix"}');
  });
  s.test("implement's session is filed under the step's `memory:`, a container's limit, asking its `memoryRequest:`", () => {
    assert.deepEqual(b.tasks.get(`${id()}-implement`)?.spec.resources, { limits: { memory: '4Gi' }, requests: { memory: '1Gi' } });
  });
  s.test(
    'implement signs off, and the run files its check itself: the frozen command, in its workspace, on the check harness, the follower unfiled',
    async () => {
      ended(`${id()}-implement`, 'succeeded', { closeout: { ...SIGNED, notes: [], noNotes: 'a doc only' } });
      const pass = await tick(id());
      assert.deepEqual([pass.checked, pass.filed], [['implement'], []], 'the follower waits for the check, not for the agent');
      assert.deepEqual(
        filedAs(runRecord(ROOT, id()).steps.implement),
        {
          taskId: `${id()}-implement`,
          workspace: path.join(ROOT, 'worktrees', run.id, 'run'),
          branch: `wf/${run.id}/run`,
          check: { taskId: check1(), tip: filedOn(run) },
          handedOff: `${id()}-implement`,
        },
        "`taskId` is still the step's own task, which apps/api reads; it is handed off in the pass that filed its check",
      );
      const spec = b.tasks.get(check1())!.spec;
      assert.deepEqual(
        { harness: spec.harness, cwd: spec.cwd, deadlineSeconds: spec.deadlineSeconds, closeoutSchema: spec.closeoutSchema },
        { harness: 'check', cwd: path.join(ROOT, 'worktrees', run.id, 'run'), deadlineSeconds: 3300, closeoutSchema: undefined },
        "a step's check that does not land the run keeps a round's bound on a hang (`CHECK_DEADLINE_SECONDS`), not a landing's",
      );
      assert.equal(
        'maxAttempts' in spec || 'resume' in spec,
        false,
        'one attempt, as every task is: the runtime refuses a count or a policy',
      );
      assert.equal(spec.brief, 'npm test && npm run typecheck', 'the brief is the frozen check line, not the one planted since');
      assert.deepEqual(
        [spec.resources, spec.priority],
        [{ requests: { memory: '64Mi' } }, 2],
        "the check asks its step's `checkMemory:` alone, the step's `memory:` and `memoryRequest:` its session's alone, at the checks' priority",
      );
      const token = sessionSecrets(ROOT)(SESSION_SECRET, check1()) ?? '';
      assert.deepEqual(spec.config, {
        command: ['sh', '-c', 'npm test && npm run typecheck'],
        env: {
          WF_RUN: id(),
          WF_STEP: 'implement',
          WF_CHECK: 'check',
          WF_BASE_REF: run.baseRef,
          WF_WORKSPACE: path.join(ROOT, 'worktrees', run.id, 'run'),
          WF_ARTIFACTS: path.join(ROOT, 'runs', id(), 'artifacts', 'implement'),
          WF_CLOSEOUT: path.join(ROOT, 'checks', `${check1()}.closeout.json`),
          WF_WORKFLOW_FILES: frozenDir(ROOT, String(runRecord(ROOT, id()).workflowFiles)),
          WF_LABELS: '{"work":"fix"}',
        },
        secretEnv: { WF_SESSION_TOKEN: SESSION_SECRET },
        niceness: 10,
        mounts: [
          { path: path.join(ROOT, 'runs', id(), 'artifacts', 'implement'), readOnly: false, backendOnly: true },
          { path: path.join(ROOT, 'checks', `${check1()}.closeout.json`), readOnly: true, backendOnly: true },
          { path: frozenDir(ROOT, String(runRecord(ROOT, id()).workflowFiles)), readOnly: true, backendOnly: true },
          { path: run.repo, readOnly: false, backendOnly: true },
        ],
      });
      assert.equal(readToken(ROOT, token)?.task, check1(), "the check acts as its step's agent, under a token minted for its own task");
      assert.ok(fs.statSync(path.join(ROOT, 'runs', id(), 'artifacts', 'implement')).isDirectory(), 'its files have somewhere to go');
    },
  );
  s.test("the check is handed the step's closeout as a file, flat, a declared field at the top level beside the four", () => {
    const file = b.tasks.get(check1())!.spec.config?.env?.WF_CLOSEOUT ?? '';
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), {
      outcome: 'done',
      summary: 'did it',
      artifacts: [],
      notes: [],
      noNotes: 'a doc only',
    });
  });
  s.test('the check is filed once, however many passes', async () => {
    await tick(id());
    assert.equal(b.filings.filter((f) => f === check1()).length, 1);
  });
  s.test(
    '`retries: 1` re-files implement its check refused, continuing its session, told the command, the exit and both tails',
    async () => {
      ended(check1(), 'failed', {
        exitCode: 1,
        printed: { stdout: 'ok 1 - builds\nnot ok 2 - parses a trailing comma\n# fail 1\n', stderr: 'npm error Test failed.\n' },
      });
      const pass = await tick(id());
      assert.deepEqual([pass.tried, pass.filed, pass.unreachable, pass.status], [['implement'], [], [], 'running']);
      const spec = b.tasks.get(try2())!.spec;
      assert.deepEqual(
        spec.resources,
        { limits: { memory: '4Gi' }, requests: { memory: '1Gi' } },
        "a try is filed under the step's `memory:` and `memoryRequest:` as its first was",
      );
      assert.equal(spec.priority, MOMENTUM, "the run's own try goes at its momentum, below a person's turn");
      assert.deepEqual(
        { cwd: spec.cwd, resumeFrom: spec.resumeFrom, harness: spec.harness },
        { cwd: path.join(ROOT, 'worktrees', run.id, 'run'), resumeFrom: `native-${id()}-implement`, harness: undefined },
      );
      assert.deepEqual(filedAs(runRecord(ROOT, id()).steps.implement), {
        taskId: try2(),
        workspace: path.join(ROOT, 'worktrees', run.id, 'run'),
        branch: `wf/${run.id}/run`,
        tries: [{ taskId: `${id()}-implement`, check: { taskId: check1(), tip: filedOn(run) }, cause: 'retries' }],
      });
      assert.match(spec.brief, /^## Try 2\n/);
      assert.deepEqual(JSON.parse(/\n```json\n([\s\S]*?)\n```/.exec(spec.brief)![1]), {
        command: 'npm test && npm run typecheck',
        exit: 1,
        stdout: 'ok 1 - builds\nnot ok 2 - parses a trailing comma\n# fail 1',
        stderr: 'npm error Test failed.',
      });
      assert.match(spec.brief, /Do not weaken the check to pass it/, 'and not to weaken the check');
    },
  );
  s.test('try 2 is filed once, however many passes', async () => {
    await tick(id());
    assert.equal(b.filings.filter((f) => f === try2()).length, 1);
  });
  s.test(
    'try 2 signs off and is checked under an id of its own; refused too, past `retries: 1` nothing is filed, pass after pass, and the run failed',
    async () => {
      ended(try2(), 'succeeded', { closeout: { ...SIGNED, notes: [], noNotes: null } });
      assert.deepEqual((await tick(id())).checked, ['implement']);
      ended(check2(), 'failed', {
        exitCode: 1,
        printed: { stdout: 'not ok 3 - parses a trailing comma\n# fail 1\n', stderr: 'npm error Test failed.\n' },
      });
      for (let pass = 1; pass <= 3; pass++) {
        const after = await tick(id());
        assert.deepEqual(
          [after.tried, after.filed, after.checked, after.unreachable, after.status],
          [[], [], [], ['review'], 'failed'],
          `pass ${pass}`,
        );
      }
      assert.deepEqual(b.filings, [`${id()}-implement`, check1(), try2(), check2()], 'past `retries: 1`, nothing more');
    },
  );
  s.test('`nemia get runs` and `nemia decide` read the refused check from the streams the runtime kept, and it waits on you', async () => {
    const l = await stage.runWith(b.e, list(b.e, runRecord(ROOT, id())));
    assert.deepEqual(
      l.steps.map((x) => x.message),
      ['failed ✗ check (exit 1)', 'pending'],
    );
    assert.deepEqual([l.waitingOnYou, l.steps[0].note], [['implement'], 'try 2, by retries: 1']);
    const { decision: d, checks } = await stage.runWith(b.e, decideRun(id()));
    assert.deepEqual(d.kind === 'awaiting' && [d.outcome, d.failedCheck], ['failed', ['implement']]);
    assert.deepEqual(checks.implement, {
      command: 'npm test && npm run typecheck',
      passed: false,
      verdict: 1,
      stdout: 'not ok 3 - parses a trailing comma\n# fail 1',
      stderr: 'npm error Test failed.',
    });
  });
});

test('a step blocked on the commit its check refused: the decision runs that check again as it is served, on no new session', async () => {
  const { id } = await throughCheck(['check: npm test', 'retries: 1'], 'failed', { exitCode: 1 });
  await tick(id);
  ended(`${id}-implement-try2`, 'succeeded', { closeout: { ...SIGNED, outcome: 'blocked', needs: 'Which database?' } });
  await tick(id);
  await standingPass();
  const { decision } = await decisionOn(stage, id);
  const [stop] = ('commands' in decision && decision.blockers) || [];
  assert.deepEqual([stop?.step, linesOf(stop.blocker)], ['implement', [`nemia retry ${id} implement --recheck`]]);
  const answers = ('commands' in decision ? decision.commands : []).filter((c) => c.label === 'answer');
  assert.deepEqual(answers.length, 1, 'and its question is still to answer');
  const sessions = () => stage.board().filings.filter((task) => task.startsWith(`${id}-implement`) && !task.includes('-check')).length;
  const before = sessions();
  await stage.main(argvOf(stop?.blocker, `nemia retry ${id} implement --recheck`));
  await tick(id);
  assert.ok(stage.board().filings.includes(`${id}-implement-try3-check`), stage.board().filings.join(', '));
  assert.equal(sessions(), before, 'no session filed');
});

describe('a check that refuses once, at length, is tried with no ask, its brief carrying all of it, and a pass hands on', () => {
  let b!: import('./story.ts').Board;
  let run!: RepositoryRun;
  let stderr!: string;
  let stdout!: string;
  beforeAll(() => {
    const t = teardowns();
    b = stage.board();
    stderr = Array.from({ length: 150 }, (_, i) => `err ${i + 1}`).join('\n');
    stdout = Array.from({ length: 40 }, (_, i) => `out ${i + 1}`).join('\n');
    return t.end;
  });
  const s = story(test);
  const id = () => run.id;
  const try2 = () => `${id()}-implement-try2`;
  s.test('implement signs off, and its check refuses at length', async () => {
    run = await throughCheck(['check: npm test', 'retries: 2'], 'failed', {
      exitCode: 1,
      printed: { stdout: `${stdout}\n`, stderr: `${stderr}\n` },
    });
  });
  s.test('one pass tries implement again, continuing its session, with no ask written', async () => {
    const pass = await tick(id());
    assert.deepEqual([pass.tried, pass.status], [['implement'], 'running']);
    assert.equal(b.tasks.get(try2())?.spec.resumeFrom, `native-${id()}-implement`);
    assert.deepEqual(retryAsks(id()), [], 'nobody asked for the try');
  });
  s.test("the try's brief carries every line the check printed, not only the last 20", () => {
    const brief = b.tasks.get(try2())!.spec.brief;
    assert.deepEqual(JSON.parse(/\n```json\n([\s\S]*?)\n```/.exec(brief)![1]), { command: 'npm test', exit: 1, stdout, stderr });
  });
  s.test('try 2 signs off, its check passes, review is filed, and nothing waits on you', async () => {
    ended(try2(), 'succeeded', { closeout: SIGNED });
    assert.deepEqual((await tick(id())).checked, ['implement']);
    ended(`${try2()}-check`, 'succeeded', { exitCode: 0 });
    assert.deepEqual((await tick(id())).filed, ['review']);
    const l = await stage.runWith(b.e, list(b.e, runRecord(ROOT, id())));
    assert.deepEqual(l.waitingOnYou, []);
  });
});

const CHECK_SAID = "## What implement's check said";
/** The line a check that touched no page prints last. */
const NO_PAGES = 'wf check: nothing under apps/web/ or apps/api/ was touched: no build, no e2e';
const NAMED_1 = '#1 run-dark.png, for apps/web/src/routes/run.tsx (0.4 s)';
const NAMED_2 = '#2 factory-light.png, for apps/web/src/routes/factory.tsx (0.3 s)';
/** A check's stdout as the nemia factory's build check prints it: turbo's prefixed lines, the pictures' lines, then a long tail. */
const PICTURES = [
  'agent-orchestrator:test: ✔ files a step (12 ms)',
  'agent-orchestrator:test: wf pictures: a line a test printed, prefixed by turbo',
  'wf pictures: the pages this change touched: run, factory',
  `wf pictures: named ${NAMED_1}`,
  `wf pictures: named ${NAMED_2}`,
  'wf pictures: 2 picture(s) named, 0 missing, in 3.1 s',
  ...Array.from({ length: 24 }, (_, i) => `web:build: chunk ${i} built`),
  NO_PAGES,
  '',
].join('\n');

describe('the step after a checked step is handed what the check said, and one after a step with no `check:` none', () => {
  let b!: import('./story.ts').Board;
  beforeAll(() => {
    const t = teardowns();
    b = stage.board();
    return t.end;
  });
  const s = story(test);
  let id = '';
  s.test("review is handed its exit, the tails, and every `wf <name>:` line of the check's whole stdout, in its brief", async () => {
    id = (
      await throughCheck(['check: npm test'], 'succeeded', {
        exitCode: 0,
        printed: { stdout: PICTURES, stderr: 'npm warn deprecated glob@7\n' },
      })
    ).id;
    assert.doesNotMatch(await Effect.runPromise(b.e.logs(`${id}-implement-check`)), /wf pictures:/, "the engine's log holds none of them");
    assert.deepEqual((await tick(id)).filed, ['review']);
    const brief = b.tasks.get(`${id}-review`)!.spec.brief;
    assert.match(brief, /\n## What implement's check said\n\nIt passed: exited 0\./);
    const said = dataUnder(brief, CHECK_SAID) as { stdout: string; reported: string[] };
    assert.deepEqual(said.reported, [
      'wf pictures: the pages this change touched: run, factory',
      `wf pictures: named ${NAMED_1}`,
      `wf pictures: named ${NAMED_2}`,
      'wf pictures: 2 picture(s) named, 0 missing, in 3.1 s',
      NO_PAGES,
    ]);
    assert.doesNotMatch(said.stdout, /named #/, 'the marked lines are above the tail, so only the whole stdout hands them');
    assert.match(brief, /from all of it and not only the tail\./);
    assert.deepEqual(dataUnder(brief, CHECK_SAID), {
      command: 'npm test',
      exit: 0,
      stdout: [...Array.from({ length: 19 }, (_, i) => `web:build: chunk ${i + 5} built`), NO_PAGES].join('\n'),
      stderr: 'npm warn deprecated glob@7',
      reported: said.reported,
    });
  });
  s.test("review, failed and tried afresh, is handed that check in its try's brief too", async () => {
    ended(`${id}-review`, 'failed', { exitCode: 1 });
    await stage.runWith(b.e, retryRun(id, 'review', { mode: 'fresh' }));
    assert.deepEqual((await tick(id)).tried, ['review']);
    const said = dataUnder(b.tasks.get(`${id}-review-try2`)!.spec.brief, CHECK_SAID) as { reported: string[] };
    assert.ok(said.reported.includes(`wf pictures: named ${NAMED_1}`), said.reported.join('\n'));
  });
  s.test("another run's implement, with no `check:`, signs off: review is filed, and no check, and is handed no check's word", async () => {
    const plain = await startedRun(implementThenReview());
    await tick(plain.id);
    ended(`${plain.id}-implement`, 'succeeded', { closeout: SIGNED });
    assert.deepEqual((await tick(plain.id)).filed, ['review']);
    assert.ok(!b.tasks.get(`${plain.id}-review`)!.spec.brief.includes(CHECK_SAID));
    ended(`${plain.id}-review`, 'succeeded', { closeout: SIGNED });
    const last = await tick(plain.id);
    assert.deepEqual(
      b.filings.filter((f) => f.startsWith(plain.id)),
      [`${plain.id}-implement`, `${plain.id}-review`],
      'never a check task, from the first pass to the last',
    );
    assert.equal(last.status, 'succeeded');
    assert.equal(runRecord(ROOT, plain.id).steps.implement?.check, undefined);
  });
});

describe('a check that ended stopped spends no retry, and `nemia retry --recheck` runs it again, and nothing else', () => {
  let b!: import('./story.ts').Board;
  let run!: RepositoryRun;
  beforeAll(() => {
    const t = teardowns();
    b = stage.board();
    return t.end;
  });
  const s = story(test);
  const check1 = () => `${run.id}-implement-check`;
  const check2 = () => `${run.id}-implement-try2-check`;
  s.test('implement, with `retries: 2`, signs off and its check is stopped: pass after pass, no try is spent', async () => {
    run = await throughCheck(['check: npm test', 'retries: 2'], 'stopped');
    for (let pass = 1; pass <= 2; pass++) {
      const after = await tick(run.id);
      assert.deepEqual([after.tried, after.filed, after.unreachable, after.status], [[], [], ['review'], 'failed'], `pass ${pass}`);
    }
    assert.equal(runRecord(ROOT, run.id).steps.implement?.tries, undefined, 'no try spent');
  });
  s.test('it waits on you, and `nemia decide` says its check did not finish and offers --recheck', async () => {
    assert.deepEqual((await stage.runWith(b.e, list(b.e, runRecord(ROOT, run.id)))).waitingOnYou, ['implement']);
    const { decision: d } = await stage.runWith(b.e, decideRun(run.id));
    assert.deepEqual(d.kind === 'awaiting' && [d.failedCheck, d.unfinishedCheck], [[], ['implement']]);
    assert.equal((await offeredOn(stage, run.id))[0], `nemia retry ${run.id} implement --recheck`);
  });
  s.test('`--recheck` files a check, and no step', async () => {
    await stage.runWith(b.e, retryRun(run.id, 'implement', { mode: 'recheck' }));
    const pass = await tick(run.id);
    assert.deepEqual([pass.tried, pass.checked, pass.filed], [['implement'], ['implement'], []]);
    assert.deepEqual(b.filings, [`${run.id}-implement`, check1(), check2()], 'a check, and no step');
    assert.equal(b.tasks.get(check2())!.spec.harness, 'check');
    assert.deepEqual(
      b.tasks.get(check2())!.spec.resources,
      { requests: { memory: '3Gi' } },
      'a step with no `checkMemory:` files its check asking the daemon’s default for a check, WF_CHECK_MEMORY_REQUEST',
    );
    const rechecked = [
      { taskId: `${run.id}-implement`, check: { taskId: check1(), tip: filedOn(run) }, cause: 'recheck', recheckedAt: recheckedAt(run.id) },
    ];
    assert.deepEqual(filedAs(runRecord(ROOT, run.id).steps.implement), {
      taskId: `${run.id}-implement`,
      workspace: path.join(ROOT, 'worktrees', run.id, 'run'),
      branch: `wf/${run.id}/run`,
      check: { taskId: check2(), tip: filedOn(run) },
      tries: rechecked,
    });
  });
  s.test('the check exits 0: the work passed as it stood, and the follower is filed', async () => {
    ended(check2(), 'succeeded', { exitCode: 0 });
    assert.deepEqual((await tick(run.id)).filed, ['review']);
  });
});

test('a check that names no amount, in a step that names none, asks the small default, never what a session asks', async () => {
  ENV.WF_CHECK_MEMORY_REQUEST = undefined;
  ENV.WF_MEMORY_REQUEST = '2Gi';
  try {
    const run = await throughCheck(['check: npm test'], 'succeeded');
    assert.deepEqual(stage.board().tasks.get(`${run.id}-implement-check`)?.spec.resources, { requests: { memory: '256Mi' } });
  } finally {
    ENV.WF_CHECK_MEMORY_REQUEST = '3Gi';
    ENV.WF_MEMORY_REQUEST = undefined;
  }
});

describe('a session cut off at its budget before its check ran: `nemia retry --recheck` runs the check alone, no session', () => {
  let b!: import('./story.ts').Board;
  let run!: RepositoryRun;
  beforeAll(() => {
    const t = teardowns();
    b = stage.board();
    return t.end;
  });
  const s = story(test);
  const session = () => `${run.id}-implement`;
  const check2 = () => `${run.id}-implement-try2-check`;
  const cutOff = async (checked = true) => {
    const started = await startedRun(implementThenReview(['harness: claude', ...(checked ? ['check: npm test'] : []), 'budget: 3']));
    await tick(started.id);
    ended(`${started.id}-implement`, 'failed', { exitCode: 1, reason: 'harness', limit: 'budget', usage: { costUsd: 3.02 } });
    await tick(started.id);
    return started;
  };
  s.test('implement is budget exhausted, its check never run; `nemia decide` offers the recheck beside the raise', async () => {
    run = await cutOff();
    assert.deepEqual(b.filings, [session()], 'no check was filed for a session cut off');
    const { decision: d } = await stage.runWith(b.e, decideRun(run.id));
    assert.deepEqual(d.kind === 'awaiting' && [d.budgetExhausted, d.failedCheck], [['implement'], []]);
    assert.deepEqual((await offeredOn(stage, run.id)).slice(0, 2), [
      `nemia retry ${run.id} implement --recheck`,
      `nemia retry ${run.id} implement --budget '<amount>'`,
    ]);
  });
  s.test('`--recheck` files its check alone, on the same task, and no session', async () => {
    await stage.runWith(b.e, retryRun(run.id, 'implement', { mode: 'recheck' }));
    const pass = await tick(run.id);
    assert.deepEqual([pass.tried, pass.checked, pass.filed], [['implement'], ['implement'], []]);
    assert.deepEqual(b.filings, [session(), check2()], 'a check, and no session');
    assert.equal(b.tasks.get(check2())!.spec.harness, 'check');
    assert.deepEqual(filedAs(runRecord(ROOT, run.id).steps.implement), {
      taskId: session(),
      workspace: path.join(ROOT, 'worktrees', run.id, 'run'),
      branch: `wf/${run.id}/run`,
      check: { taskId: check2(), tip: filedOn(run) },
      tries: [{ taskId: session(), cause: 'recheck', recheckedAt: recheckedAt(run.id) }],
    });
  });
  s.test('the check exits 0: implement is verified as if its session had signed off, and review is filed', async () => {
    ended(check2(), 'succeeded', { exitCode: 0 });
    assert.deepEqual((await tick(run.id)).filed, ['review']);
    assert.deepEqual((await stage.runWith(b.e, list(b.e, runRecord(ROOT, run.id)))).waitingOnYou, []);
  });
  s.test('a recheck that refuses waits on you as a failed check does, the budget stop still said', async () => {
    const refused = await cutOff();
    await stage.runWith(b.e, retryRun(refused.id, 'implement', { mode: 'recheck' }));
    await tick(refused.id);
    ended(`${refused.id}-implement-try2-check`, 'failed', { exitCode: 1 });
    const after = await tick(refused.id);
    assert.deepEqual([after.tried, after.filed, after.unreachable], [[], [], ['review']]);
    assert.deepEqual((await stage.runWith(b.e, list(b.e, runRecord(ROOT, refused.id)))).waitingOnYou, ['implement']);
    const { decision: d } = await stage.runWith(b.e, decideRun(refused.id));
    assert.deepEqual(d.kind === 'awaiting' && [d.outcome, d.failedCheck, d.budgetExhausted], ['failed', ['implement'], ['implement']]);
  });
  s.test('a step with no check is refused the recheck, and told the session retry with --budget', async () => {
    const unchecked = await cutOff(false);
    await assert.rejects(
      stage.runWith(b.e, retryRun(unchecked.id, 'implement', { mode: 'recheck' })),
      refusedFor('Conflict', 'NotWaiting', { field: 'steps[implement]' }),
    );
    assert.deepEqual(retryAsks(unchecked.id), []);
  });
});

describe("`nemia retry` writes a person's ask, and the tick honours it once, consuming it whole", () => {
  let b!: import('./story.ts').Board;
  let run!: RepositoryRun;
  beforeAll(() => {
    const t = teardowns();
    b = stage.board();
    return t.end;
  });
  const s = story(test);
  let file = '';
  let written = '';
  const try2 = () => `${run.id}-implement-try2`;
  s.test('implement is refused by its check; `nemia retry --model opus` writes the ask beside the record, and no record', async () => {
    run = await throughCheck(['check: npm test'], 'failed', { exitCode: 1 });
    const asked = await stage.runWith(b.e, retryRun(run.id, 'implement', { mode: 'fresh', model: 'opus' }));
    file = asked.file;
    assert.equal(file, askWhere(ROOT, run.id, { of: 'try', step: 'implement', n: 2 }));
    written = askText(ROOT, run.id, retryAsk('implement', 2)) ?? '';
    assert.deepEqual(JSON.parse(written), asked.ask);
    assert.equal(runRecord(ROOT, run.id).steps.implement?.tries, undefined, 'the verb writes no record');
    assert.match((await stage.runWith(b.e, list(b.e, runRecord(ROOT, run.id)))).steps[0].note ?? '', /^try 2 asked \(--model opus\)/);
  });
  s.test('the next pass files try 2, a new session on the model asked, told everything a step starting cold is', async () => {
    assert.deepEqual((await tick(run.id)).tried, ['implement']);
    const spec = b.tasks.get(try2())!.spec;
    assert.deepEqual({ model: spec.config?.model, resumeFrom: spec.resumeFrom }, { model: 'opus', resumeFrom: undefined });
    assert.match(spec.brief, /## What was asked for\n\nadd a flag/);
  });
  s.test('the ask is consumed, moved whole into done/, and a second pass files nothing', async () => {
    assert.deepEqual(retryAsks(run.id), []);
    assert.equal(askText(ROOT, run.id, 'done/retry-implement-2') ?? '', written);
    const second = await tick(run.id);
    assert.deepEqual([second.tried, second.filed, second.checked], [[], [], []]);
  });
  s.test('the ask put back, as a pass that filed the try and died before consuming it leaves it: spent, it files nothing', async () => {
    plantAsk(ROOT, run.id, retryAsk('implement', 2), askText(ROOT, run.id, 'done/retry-implement-2') ?? '');
    const third = await tick(run.id);
    assert.deepEqual([third.tried, retryAsks(run.id)], [[], []]);
    assert.equal(b.filings.filter((f) => f === try2()).length, 1);
    assert.deepEqual(
      runRecord(ROOT, run.id).steps.implement?.tries?.map((x) => [x.cause, x.model]),
      [['fresh', 'opus']],
    );
  });
});

describe('a step judged by named checks: the pass files them in their order, each under its own task, none after a refusal, and `retries:` tries the step again', () => {
  let b!: import('./story.ts').Board;
  let run!: Run;
  beforeAll(() => {
    const t = teardowns();
    b = stage.board();
    return t.end;
  });
  const checkTask = (name: string) => `${run.id}-implement-check-${name}`;
  const s = story(test);
  s.test('implement signs off: the pass files its first check alone, told its name', async () => {
    run = await startedRun(
      implementThenReview([
        'retries: 1',
        'checkMemory: 4Gi',
        'checks:',
        '  - { name: probe, run: npm run probe, memoryRequest: 256Mi }',
        '  - { name: own, run: npm test, after: [probe] }',
        '  - { name: ci, run: npm run ci, after: [own] }',
      ]),
    );
    await tick(run.id);
    ended(`${run.id}-implement`, 'succeeded', { closeout: SIGNED });
    await tick(run.id);
    assert.equal(b.tasks.get(checkTask('probe'))?.spec.config?.env?.WF_CHECK, 'probe');
    assert.deepEqual(b.tasks.get(checkTask('probe'))?.spec.resources, { requests: { memory: '256Mi' } }, 'its own ask');
    assert.deepEqual([b.tasks.has(checkTask('own')), b.tasks.has(checkTask('ci'))], [false, false]);
  });
  s.test('the first passes: the next pass files the second, and the record names both', async () => {
    ended(checkTask('probe'), 'succeeded', { exitCode: 0 });
    await tick(run.id);
    assert.equal(b.tasks.get(checkTask('own'))?.spec.config?.env?.WF_CHECK, 'own');
    assert.deepEqual(b.tasks.get(checkTask('own'))?.spec.resources, { requests: { memory: '4Gi' } }, "its step's `checkMemory:`");
    assert.equal(b.tasks.has(checkTask('ci')), false);
    const tasks = runRecord(ROOT, run.id).steps.implement?.check?.tasks ?? {};
    assert.deepEqual([tasks.probe, tasks.own], [checkTask('probe'), checkTask('own')]);
  });
  s.test('the second refuses: the third is never filed, and `retries:` files try 2 of the step', async () => {
    ended(checkTask('own'), 'failed', { exitCode: 1 });
    assert.deepEqual((await tick(run.id)).tried, ['implement']);
    assert.equal(b.tasks.has(checkTask('ci')), false);
  });
});

describe("`nemia retry --recheck --check <name>` runs that refused check alone, on the same tree, every other check's task kept", () => {
  let b!: import('./story.ts').Board;
  let run!: Run;
  beforeAll(() => {
    const t = teardowns();
    b = stage.board();
    return t.end;
  });
  const checkTask = (name: string, at = '') => `${run.id}-implement${at}-check-${name}`;
  const s = story(test);
  s.test('a and b, side by side, both refuse: the step waits on a person', async () => {
    run = await startedRun(
      implementThenReview(['checks:', '  - { name: a, run: npm run a, after: [] }', '  - { name: b, run: npm run b, after: [] }']),
    );
    await tick(run.id);
    ended(`${run.id}-implement`, 'succeeded', { closeout: SIGNED });
    await tick(run.id);
    ended(checkTask('a'), 'failed', { exitCode: 1 });
    ended(checkTask('b'), 'failed', { exitCode: 1 });
    await tick(run.id);
    assert.deepEqual(retryAsks(run.id), []);
  });
  s.test('REFUSED: a name that is no refused check of the step, writing no ask', async () => {
    await assert.rejects(
      stage.runWith(b.e, retryRun(run.id, 'implement', { mode: 'recheck', check: 'c' })),
      refusedFor('Conflict', 'NotWaiting', { field: 'steps[implement]' }),
    );
    assert.deepEqual(retryAsks(run.id), []);
  });
  s.test('--check b, on a pass whose place does not say what the workspace needs: nothing filed, and the ask stands', async () => {
    await stage.runWith(b.e, retryRun(run.id, 'implement', { mode: 'recheck', check: 'b' }));
    const unheard = placeOver(stage.place().place, { beside: () => unreadBy('beside', 'fatal: broke') });
    const before = runRecord(ROOT, run.id).steps.implement;
    const { tried } = await stage.runWith(b.e, advanceRun(runRecord(ROOT, run.id)).pipe(Effect.provide(PlaceService.layer(unheard))));
    assert.deepEqual(tried, []);
    assert.equal(b.tasks.has(checkTask('b', '-try2')), false);
    assert.deepEqual(runRecord(ROOT, run.id).steps.implement, before);
    assert.equal(retryAsks(run.id).length, 1);
  });
  s.test("the next pass files b's task alone, a's kept on the record", async () => {
    await tick(run.id);
    const tasks = runRecord(ROOT, run.id).steps.implement?.check?.tasks ?? {};
    assert.deepEqual([tasks.a, tasks.b], [checkTask('a'), checkTask('b', '-try2')]);
    assert.equal(b.tasks.has(checkTask('b', '-try2')), true);
    assert.equal(b.tasks.has(checkTask('a', '-try2')), false);
  });
});

describe('a command node takes `retries:`, a failure policy by exit code and `gate:` as a step does', () => {
  const nodeRun = async (lines: string[]) => {
    const dir = path.join(teamCopy(), 'notes');
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    fs.writeFileSync(path.join(dir, 'implement.md'), '---\nkind: step\nplace: git\nagent: implementer\n---\nimplement it\n');
    const front = ['after: implement', 'place: git', 'agent: implementer', 'run: node notes.ts', ...lines].join('\n');
    fs.writeFileSync(path.join(dir, 'file-notes.md'), `---\nkind: command\n${front}\n---\n`);
    fs.writeFileSync(path.join(dir, 'review.md'), '---\nkind: step\nafter: file-notes\nplace: git\n---\nreview it\n');
    const run = await startedRun(dir);
    await tick(run.id);
    ended(`${run.id}-implement`, 'succeeded', { closeout: SIGNED });
    await tick(run.id);
    return run;
  };
  const POLICY = 'checkFailurePolicy: { rules: [ { action: FailStep, onExitCodes: { operator: In, values: [1] } } ] }';

  test('with `retries: 1`, an exit 1 is tried again by the run, fresh', async () => {
    const run = await nodeRun(['retries: 1']);
    ended(`${run.id}-file-notes`, 'failed', { exitCode: 1 });
    assert.deepEqual((await tick(run.id)).tried, ['file-notes']);
  });

  test("with a policy that names exit 1 a person's, the same exit is tried by nobody but a person", async () => {
    const run = await nodeRun(['retries: 1', POLICY]);
    ended(`${run.id}-file-notes`, 'failed', { exitCode: 1 });
    assert.deepEqual((await tick(run.id)).tried, []);
    assert.equal(stage.board().tasks.has(`${run.id}-file-notes-try2`), false);
  });

  test('with `gate: true`, the node runs, and once it exits 0 what comes after it waits on a person', async () => {
    const run = await nodeRun(['gate: true']);
    ended(`${run.id}-file-notes`, 'succeeded', { exitCode: 0 });
    await tick(run.id);
    assert.equal(stage.board().tasks.has(`${run.id}-review`), false);
  });
});

describe('REFUSED: `nemia retry` on what the run is in — exit 2, by kind and name, and no ask written', () => {
  let b!: import('./story.ts').Board;
  beforeAll(async () => {
    b = stage.board();
  });
  const settledAs = async (lines: string[], phase: EnginePhase, end: TestEnd = {}) => {
    const run = await startedRun(implementThenReview(lines));
    await tick(run.id);
    ended(`${run.id}-implement`, phase, end);
    return run.id;
  };
  const rows: Array<
    [string, () => [() => Promise<{ id: string; refused: () => Promise<unknown>; cause: [reason?: string, field?: string] }>]]
  > = [
    [
      'a running step, asked through the API',
      () => [
        async () => {
          const id = await settledAs(['check: npm test'], 'working');
          return {
            id,
            refused: () => stage.runWith(b.e, retryRun(id, 'implement', { mode: 'continue' })),
            cause: ['NotWaiting', 'steps[implement]'],
          };
        },
      ],
    ],
    [
      'a running step, as typed, naming how to read it and how to call it off',
      () => [
        async () => {
          const id = await settledAs([], 'working');
          return {
            id,
            refused: () => stage.main(['retry', id, 'implement']),
            cause: ['NotWaiting', 'steps[implement]'],
          };
        },
      ],
    ],
    [
      'a running step, typed with --fresh',
      () => [
        async () => {
          const id = await settledAs([], 'working');
          return { id, refused: () => stage.main(['retry', id, 'implement', '--fresh']), cause: ['NotWaiting', 'steps[implement]'] };
        },
      ],
    ],
    [
      'a session its harness blocked, asked through the API without stopping it first',
      () => [
        async () => {
          const id = await settledAs([], 'needs-human');
          return {
            id,
            refused: () => stage.runWith(b.e, retryRun(id, 'implement', { mode: 'continue' })),
            cause: ['NotWaiting', 'steps[implement]'],
          };
        },
      ],
    ],
    [
      '--recheck of a session its harness blocked: no check of it failed',
      () => [
        async () => {
          const id = await settledAs([], 'needs-human');
          return {
            id,
            refused: () => stage.main(['retry', id, 'implement', '--recheck']),
            cause: ['NotWaiting', 'steps[implement]'],
          };
        },
      ],
    ],
    [
      'a step that signed off and runs on',
      () => [
        async () => {
          const id = await settledAs([], 'needs-human', { closeout: SIGNED });
          return { id, refused: () => stage.main(['retry', id, 'implement']), cause: ['NotWaiting', 'steps[implement]'] };
        },
      ],
    ],
    [
      'a cancelled run',
      () => [
        async () => {
          const { id } = await throughCheck(['check: npm test'], 'failed', { exitCode: 1 });
          markCancelled(ROOT, id);
          return {
            id,
            refused: () => stage.runWith(b.e, retryRun(id, 'implement', { mode: 'continue' })),
            cause: ['RunCancelled'],
          };
        },
      ],
    ],
    [
      'a step the run tries again itself',
      () => [
        async () => {
          const { id } = await throughCheck(['check: npm test', 'retries: 1'], 'failed', { exitCode: 1 });
          return {
            id,
            refused: () => stage.runWith(b.e, retryRun(id, 'implement', { mode: 'continue' })),
            cause: ['NotWaiting', 'steps[implement]'],
          };
        },
      ],
    ],
    [
      'an empty --message',
      () => [
        async () => {
          const { id } = await throughCheck(['check: npm test'], 'stopped');
          return {
            id,
            refused: () => stage.runWith(b.e, retryRun(id, 'implement', { mode: 'continue', message: ' \n' })),
            cause: ['FieldValueInvalid', 'payload.message'],
          };
        },
      ],
    ],
    [
      '--message on --recheck, naming the recheck and the answer to give instead',
      () => [
        async () => {
          const { id } = await throughCheck(['check: npm test'], 'stopped');
          return {
            id,
            refused: () => stage.runWith(b.e, retryRun(id, 'implement', { mode: 'recheck', message: 'the suite is fixed' })),
            cause: ['FieldValueInvalid', 'payload.message'],
          };
        },
      ],
    ],
  ];
  for (const [name, later] of rows)
    test(name, async () => {
      const [made] = later();
      const { id, refused, cause } = await made();
      await assert.rejects(refused(), refusedFor('Conflict', cause[0], { field: cause[1] }));
      assert.deepEqual([retryAsks(id), b.stopped], [[], []], 'no ask written, nothing stopped');
    });
  test('a second ask for the same try, the first standing', async () => {
    const { id } = await throughCheck(['check: npm test'], 'failed', { exitCode: 1 });
    await stage.runWith(b.e, retryRun(id, 'implement', { mode: 'continue' }));
    await assert.rejects(
      stage.runWith(b.e, retryRun(id, 'implement', { mode: 'recheck' })),
      refusedFor('Conflict', 'NotWaiting', { field: 'steps[implement]' }),
    );
    assert.deepEqual(retryAsks(id), ['retry-implement-2']);
    assert.equal(JSON.parse(askText(ROOT, id, 'retry-implement-2') ?? '').mode, 'continue');
  });
  test('a message to a step whose check did not finish is no refusal: a person may have something to say', async () => {
    const { id } = await throughCheck(['check: npm test'], 'stopped');
    await stage.runWith(b.e, retryRun(id, 'implement', { mode: 'fresh', message: 'main has the fix for the flake' }));
    assert.deepEqual(retryAsks(id), ['retry-implement-2']);
  });
});

describe('REFUSED: `nemia retry` as typed, before a run is read — exit 2, by name', () => {
  const typed = (...flags: string[]) => stage.main(['retry', 'no-such-run', 'implement', ...flags]);
  const rows: Array<[string, string[], reason?: string, field?: string]> = [
    ['two ways to try', ['--fresh', '--recheck'], 'FieldValueInvalid'],
    ['--model with no name', ['--model'], 'FieldValueInvalid'],
    ['--model followed by a flag', ['--model', '--fresh'], 'FieldValueInvalid'],
    ['a flag it does not take', ['--harder'], 'FieldValueNotSupported'],
    ['--message empty', ['--message', ''], 'FieldValueInvalid'],
    ['--message= empty', ['--message=', '--fresh'], 'FieldValueInvalid'],
    ['--message on --recheck', ['--recheck', '--message', 'the second reading'], 'FieldValueInvalid'],
    ['--message with no words', ['--message'], 'FieldValueInvalid'],
    ['--message followed by its own flag, naming the = form', ['--message', '--fresh'], 'FieldValueInvalid'],
    ['--message followed by --model', ['--continue', '--message', '--model', 'opus'], 'FieldValueInvalid'],
    ['--message twice', ['--message=a', '--message', 'b'], 'FieldValueInvalid'],
    ['--budget with no amount', ['--budget'], 'FieldValueInvalid'],
    ['--budget a word', ['--budget', 'five'], 'FieldValueInvalid'],
    ['--budget 0', ['--budget', '0'], 'FieldValueInvalid'],
    ['--budget with a unit', ['--budget', '$5'], 'FieldValueInvalid'],
    ['--budget twice', ['--budget', '5', '--budget', '6'], 'FieldValueInvalid'],
    ['--budget on --recheck', ['--recheck', '--budget', '5'], 'FieldValueInvalid'],
  ];
  for (const [name, flags, reason, field] of rows)
    test(name, () => assert.rejects(typed(...flags), refusedFor('Invalid', reason, { field })));
  test('`--budget=<amount>` is read, and the run looked for: NotFound', () =>
    assert.rejects(typed('--budget=5'), refusedFor('NotFound', undefined, { kind: 'Run', name: 'no-such-run' })));
});

describe('`nemia retry --message` takes the next argument as the answer whatever it starts with, and `--message=<answer>` too', () => {
  const asked = async (sub: TestContext, ...flags: string[]) => {
    const { id } = await throughCheck(['check: npm test'], 'stopped');
    await printedBy(sub, ['retry', id, 'implement', ...flags]);
    const { step: _, try: __, at: ___, ...how } = JSON.parse(askText(ROOT, id, 'retry-implement-2') ?? '');
    return how;
  };
  const rows: Array<[string, string[], object]> = [
    [
      'an answer about a flag names it',
      ['--message', '--flag stays; say so in the README'],
      { mode: 'continue', message: '--flag stays; say so in the README' },
    ],
    ['after --fresh', ['--fresh', '--message', '-n is short for --dry-run'], { mode: 'fresh', message: '-n is short for --dry-run' }],
    ["a flag's name, as the whole answer", ['--message=--fresh'], { mode: 'continue', message: '--fresh' }],
    ['beside --model', ['--message=keep --flag=on', '--model', 'opus'], { mode: 'fresh', model: 'opus', message: 'keep --flag=on' }],
  ];
  for (const [name, flags, how] of rows) test(name, async (sub) => assert.deepEqual(await asked(sub, ...flags), how));
});

describe('a step blocked after its check failed, nothing committed since: `nemia decide` offers --recheck, and says a needs-named one refused once its branch moved', () => {
  let b!: import('./story.ts').Board;
  let run!: RepositoryRun;
  beforeAll(() => {
    const t = teardowns();
    b = stage.board();
    return t.end;
  });
  const s = story(test);
  const try2 = () => `${run.id}-implement-try2`;
  s.test('its check refuses, retries: continues it, and the session signs off blocked asking for the check again', async () => {
    run = await throughCheck(['check: npm test', 'retries: 1'], 'failed', { exitCode: 1 });
    assert.deepEqual((await tick(run.id)).tried, ['implement']);
    ended(try2(), 'succeeded', {
      closeout: {
        outcome: 'blocked',
        summary: 'sound',
        artifacts: [],
        needs: `Re-run the check: nemia retry ${run.id} implement --recheck`,
      },
    });
    await tick(run.id);
    assert.equal(runRecord(ROOT, run.id).steps.implement?.handedOff, try2(), 'handed off');
  });
  s.test('nemia decide says no refusal beside the answer: the recheck its needs names is taken', async () => {
    await standingPass();
    const decided = await stage.runWith(b.e, decideRun(run.id));
    const answer = decided.commands.find((c) => c.label === 'answer');
    names(answer?.command, `nemia retry ${run.id} implement --message`);
    assert.equal(answer?.said, null);
  });
  s.test('its branch moves: the answer carries the refusal of the recheck its needs names, and nemia retry refuses it', async () => {
    const moved = stage.place().world.branch(run.repo, `wf/${run.id}/run`, { 'moved.txt': 'by hand' });
    await standingPass();
    const decided = await stage.runWith(b.e, decideRun(run.id));
    names(decided.commands.find((c) => c.label === 'answer')?.said, 'refused', moved);
    await assert.rejects(
      stage.runWith(b.e, retryRun(run.id, 'implement', { mode: 'recheck' })),
      refusedFor('Conflict', 'NotWaiting', { field: 'steps[implement]' }),
    );
  });
});

describe('a blocked step answered with `nemia retry --message`', () => {
  let b!: import('./story.ts').Board;
  let run!: RepositoryRun;
  let ask!: { at: string };
  beforeAll(() => {
    const t = teardowns();
    b = stage.board();
    return t.end;
  });
  const s = story(test);
  const answer = 'Keep it.\nThe flag is public: say so in the README.';
  const try2 = () => `${run.id}-implement-try2`;
  s.test('implement signs off blocked, asking', async () => {
    run = await startedRun(implementThenReview());
    await tick(run.id);
    ended(`${run.id}-implement`, 'succeeded', {
      closeout: { outcome: 'blocked', summary: 'two readings', artifacts: [], needs: 'Rename --flag, or keep it?' },
    });
    await tick(run.id);
  });
  s.test("the answer is written on the person's ask and nothing else; `nemia get runs` says the try is asked with it", async () => {
    const record = storedText(run.id);
    const asked = await stage.runWith(b.e, retryRun(run.id, 'implement', { mode: 'continue', message: answer }));
    ask = asked.ask;
    assert.deepEqual(JSON.parse(askText(ROOT, run.id, retryAsk('implement', 2)) ?? ''), {
      step: 'implement',
      try: 2,
      mode: 'continue',
      message: answer,
      at: ask.at,
    });
    assert.equal(storedText(run.id), record, 'the verb writes no record');
    assert.equal(
      (await stage.runWith(b.e, list(b.e, runRecord(ROOT, run.id)))).steps[0].note,
      'try 2 asked (--continue, with your answer) — the next tick files it',
    );
  });
  s.test("the tick carries it into the try's brief as `## Your answer`, and the record keeps no message", async () => {
    const pass = await tick(run.id);
    assert.deepEqual(pass.tried, ['implement']);
    assert.ok(pass.notes.includes('implement: try 2 — nemia retry --continue, with your answer'), pass.notes.join('\n'));
    const brief = b.tasks.get(try2())!.spec.brief;
    assert.match(brief, /^## Try 2\n\nThe last try signed off `blocked`\./, 'its session continued, told why it is back');
    assert.ok(brief.includes(`\n\n## Your answer\n\n\`\`\`text\n${answer}\n\`\`\``), brief);
    assert.equal(runRecord(ROOT, run.id).steps.implement?.tries?.[0]?.cause, 'continue');
    assert.ok(!storedText(run.id).includes('say so in the README'), 'the record keeps no message');
    assert.deepEqual(retryAsks(run.id), [], 'consumed');
  });
  s.test('`nemia get runs` says the try running was answered, read off the consumed ask; it is honoured once', async () => {
    ended(try2(), 'working');
    assert.equal((await stage.runWith(b.e, list(b.e, runRecord(ROOT, run.id)))).steps[0].note, 'try 2, continued on your word, answered');
    assert.deepEqual(readAnswers(ROOT, run.id), [{ ...ask }]);
    await tick(run.id);
    assert.equal(b.filings.filter((f) => f === try2()).length, 1);
  });
});

describe('`nemia retry` on a step whose session its harness blocked: the tick stops the session, files nothing while it stops, and once it has, a nudge that continues it', () => {
  let b!: import('./story.ts').Board;
  let run!: RepositoryRun;
  beforeAll(() => {
    const t = teardowns();
    b = stage.board();
    return t.end;
  });
  const s = story(test);
  const taskId = () => `${run.id}-implement`;
  const try2 = () => `${run.id}-implement-try2`;
  s.test('`nemia retry`, as a person types it, asks for try 2, and says the tick stops the session first', async () => {
    run = await startedRun(implementThenReview());
    await tick(run.id);
    ended(taskId(), 'needs-human');
    const asked = (await stage.main(['retry', run.id, 'implement'])) as { try?: number; stopFirst?: boolean };
    assert.deepEqual(retryAsks(run.id), ['retry-implement-2']);
    assert.deepEqual([asked.try, asked.stopFirst], [2, true], 'try 2, its blocked session stopped first');
  });
  s.test('`nemia get runs` says the phase alone, and the try asked', async () => {
    const { note, ...row } = (await stage.runWith(b.e, list(b.e, runRecord(ROOT, run.id)))).steps[0];
    assert.deepEqual(row, {
      name: 'implement',
      message: 'needs-human',
      reason: 'AwaitingAnswer',
      via: 'session',
      phase: 'waiting',
      branch: `wf/${run.id}/run`,
    });
    assert.equal(note, 'try 2 asked (--continue) — stopping its blocked session, then the tick files it');
  });
  s.test('the next pass asks the engine to stop the session, files nothing, and writes no record', async () => {
    const record = storedText(run.id);
    const first = await tick(run.id);
    assert.deepEqual([b.stopped, first.tried, first.filed, first.status], [[taskId()], [], [], 'running']);
    assert.ok(
      first.notes.some((n) =>
        n.startsWith('implement: try 2 — nemia retry --continue; its harness blocked its session, so the engine is asked to stop it'),
      ),
      first.notes.join('\n'),
    );
    assert.equal(storedText(run.id), record, 'the record untouched');
    assert.deepEqual(retryAsks(run.id), ['retry-implement-2'], 'the ask waits for its try');
  });
  s.test('passes while the engine stops it carry nothing: no second stop, nothing filed', async () => {
    for (let pass = 1; pass <= 2; pass++) {
      const again = await tick(run.id);
      assert.deepEqual([b.stopped, again.tried, again.filed, again.notes], [[taskId()], [], [], []], `pass ${pass}`);
    }
  });
  s.test('settled stopped, the next pass files try 2 as a nudge that continues the blocked session, once', async () => {
    ended(taskId(), 'stopped');
    const filed = await tick(run.id);
    assert.deepEqual([filed.tried, b.filings], [['implement'], [taskId(), try2()]]);
    const spec = b.tasks.get(try2())!.spec;
    assert.equal(spec.resumeFrom, `native-${taskId()}`);
    assert.match(
      spec.brief,
      /^## Try 2\n\nThe last try's session was stopped before it signed off\.\nA person asked for this try: `nemia retry --continue`\./,
    );
    assert.deepEqual(runRecord(ROOT, run.id).steps.implement?.tries, [{ taskId: taskId(), cause: 'continue' }]);
    assert.deepEqual(retryAsks(run.id), [], 'consumed');
    const after = await tick(run.id);
    assert.deepEqual([after.tried, b.stopped, b.filings.filter((f) => f === try2()).length], [[], [taskId()], 1]);
  });
});

describe('`nemia retry` on a blocked session that works again before any tick: stopped once, then its try filed', () => {
  let b!: import('./story.ts').Board;
  let run!: RepositoryRun;
  beforeAll(() => {
    const t = teardowns();
    b = stage.board();
    return t.end;
  });
  const s = story(test);
  const taskId = () => `${run.id}-implement`;
  s.test('asked while its harness blocked it, the session works again: `nemia get runs` says it is stopping it', async (sub) => {
    run = await startedRun(implementThenReview());
    await tick(run.id);
    ended(taskId(), 'needs-human');
    await printedBy(sub, ['retry', run.id, 'implement']);
    assert.deepEqual(retryAsks(run.id), ['retry-implement-2']);
    ended(taskId(), 'working');
    const { note, ...row } = (await stage.runWith(b.e, list(b.e, runRecord(ROOT, run.id)))).steps[0];
    assert.deepEqual(row, { name: 'implement', message: 'working', reason: 'Running', phase: 'running', branch: `wf/${run.id}/run` });
    assert.equal(note, 'try 2 asked (--continue) — stopping its session, then the tick files it');
  });
  s.test('the next pass asks the engine to stop it and files nothing; passes after it stop nothing more', async () => {
    const record = storedText(run.id);
    const first = await tick(run.id);
    assert.deepEqual([b.stopped, first.tried, first.filed, first.status], [[taskId()], [], [], 'running']);
    assert.ok(
      first.notes.includes(
        'implement: try 2 — nemia retry --continue; its session runs on, asked for while its harness had blocked it, so the engine is asked to stop it, and the try is filed once it has',
      ),
      first.notes.join('\n'),
    );
    assert.equal(storedText(run.id), record);
    for (let pass = 1; pass <= 2; pass++) {
      const again = await tick(run.id);
      assert.deepEqual([b.stopped, again.tried, again.filed, again.notes], [[taskId()], [], [], []], `pass ${pass}`);
    }
  });
  s.test('settled stopped, try 2 is filed once, continuing the session', async () => {
    ended(taskId(), 'stopped');
    assert.deepEqual((await tick(run.id)).tried, ['implement']);
    assert.equal(b.tasks.get(`${taskId()}-try2`)!.spec.resumeFrom, `native-${taskId()}`);
    assert.deepEqual(retryAsks(run.id), []);
    await tick(run.id);
    assert.deepEqual([b.stopped, b.filings.filter((f) => f === `${taskId()}-try2`).length], [[taskId()], 1]);
  });
});

describe('a step that says `denials: fail`, denied a call, is stopped until a fresh try is told what was denied', () => {
  let b!: import('./story.ts').Board;
  let run!: RepositoryRun;
  beforeAll(() => {
    const t = teardowns();
    b = stage.board();
    return t.end;
  });
  const s = story(test);
  const taskId = () => `${run.id}-implement`;
  s.test('implement signs off denied a call: nothing after it is filed, however many passes', async () => {
    run = await startedRun(implementThenReview(['denials: fail']));
    await tick(run.id);
    ended(taskId(), 'succeeded', { closeout: SIGNED, denials: [{ tool: 'Write', what: '/tmp/w/notes.md' }] });
    await tick(run.id);
    await tick(run.id);
    assert.deepEqual(b.filings, [taskId()]);
  });
  s.test('`nemia get runs` reads it denied, with the call, and waiting on you', async () => {
    const listed = await stage.runWith(b.e, list(b.e, runRecord(ROOT, run.id)));
    assert.deepEqual(
      [listed.steps[0].message, shownNote(listed.steps[0]), listed.waitingOnYou],
      ['denied', 'denied: Write(/tmp/w/notes.md)', ['implement']],
    );
  });
  s.test('the decision names the rule for `allowedTools:` and offers `--fresh`', async () => {
    const { decided, decision } = await decisionOn(stage, run.id);
    assert.deepEqual(decided?.decision.kind === 'awaiting' && decided.decision.denied, ['implement']);
    const fixes = 'blockers' in decision ? (decision.blockers ?? []).flatMap((x) => x.blocker.remedies) : [];
    names(fixes.map((x) => ('hint' in x ? x.hint : '')).join('\n'), 'Edit(//tmp/w/notes.md)');
    assert.ok((await offeredOn(stage, run.id)).includes(`nemia retry ${run.id} implement --fresh`));
  });
  s.test('the fresh try is a new task, told what was denied', async (sub) => {
    await printedBy(sub, ['retry', run.id, 'implement', '--fresh']);
    await tick(run.id);
    const again = b.filings.at(-1)!;
    assert.notEqual(again, taskId(), 'a new task for try 2');
    const brief = b.tasks.get(again)!.spec.brief;
    assert.match(brief, /## What your session was denied\n\n```text\nWrite\(\/tmp\/w\/notes\.md\)\n```/);
    assert.match(brief, /the same call will be denied again/);
  });
  s.test('denied nothing, it hands on', async () => {
    ended(b.filings.at(-1)!, 'succeeded', { closeout: SIGNED });
    await tick(run.id);
    assert.equal(b.filings.at(-1), `${run.id}-review`);
  });
});

describe('telling a running step something with `nemia say`, and the try that continues its session handed it', () => {
  let b!: import('./story.ts').Board;
  let run!: RepositoryRun;
  beforeAll(() => {
    const t = teardowns();
    b = stage.board();
    return t.end;
  });
  const s = story(test);
  const taskId = () => `${run.id}-implement`;
  const saidTo = () => b.tasks.get(taskId())!.said;
  let record = '';
  let beside: string[] = [];
  s.test("`nemia say` hands the words to the step's task through the engine's `say`, and answers what it journalled", async () => {
    run = await startedRun(implementThenReview());
    await tick(run.id);
    ended(taskId(), 'working');
    record = storedText(run.id);
    beside = [...runFolderNames(ROOT), ...runIds(ROOT)].sort();
    const told = await stage.runWith(
      b.e,
      SAY.handler({ runId: run.id, step: 'implement', text: 'Widen the scope to apps/api too.', caller: OWNER }),
    );
    const [first] = saidTo();
    assert.deepEqual([first.attempt, first.text], [1, 'Widen the scope to apps/api too.']);
    assert.deepEqual([told.try, told.taskId, told.at, told.text], [1, taskId(), first.at, first.text], 'what nemia say prints of it');
  });
  s.test('it writes nothing of its own: the record untouched, no file beside it', () => {
    assert.equal(storedText(run.id), record);
    assert.deepEqual([...runFolderNames(ROOT), ...runIds(ROOT)].sort(), beside, 'the engine journal is the record');
  });
  s.test('`nemia get runs` notes the step said to, once and then twice', async () => {
    assert.deepEqual((await stage.runWith(b.e, list(b.e, runRecord(ROOT, run.id)))).steps[0], {
      name: 'implement',
      message: 'working',
      reason: 'Running',
      phase: 'running',
      branch: `wf/${run.id}/run`,
      note: 'said to 1×',
    });
    const told = await stage.runWith(b.e, sayRun(run.id, 'implement', 'Keep:\n```\n--flag\n```', { caller: OWNER }));
    assert.ok('said' in told, 'said to the running session, not kept');
    assert.deepEqual([told.taskId, told.try, told.said], [taskId(), 1, saidTo()[1]]);
    assert.equal((await stage.runWith(b.e, list(b.e, runRecord(ROOT, run.id)))).steps[0].note, 'said to 2×');
  });
  s.test("signed off blocked, the decision's reading holds each thing said to the step, by its try and time", async () => {
    ended(taskId(), 'succeeded', {
      closeout: { outcome: 'blocked', summary: 'IMPLEMENTER-SUMMARY', artifacts: [], needs: 'Rename --flag?' },
    });
    const decided = await decidedOn(stage, run.id);
    const [first, second] = saidTo();
    assert.deepEqual(
      decided.said.implement?.map((x) => [x.try, x.at, x.text]),
      [
        [1, first.at, 'Widen the scope to apps/api too.'],
        [1, second.at, 'Keep:\n```\n--flag\n```'],
      ],
    );
    const c = decided.closeouts.implement;
    assert.ok(c && !('error' in c) && c.summary === 'IMPLEMENTER-SUMMARY', "beside the closeout, the step's own account of it");
    assert.equal(storedText(run.id), record, 'and still nothing written');
  });
  s.test(
    'a nudge with an answer is handed what was said, as `## Said to your session` inside `## Try 2`, each message with its time, fenced',
    async () => {
      await tick(run.id);
      await stage.runWith(b.e, retryRun(run.id, 'implement', { mode: 'continue', message: 'Keep it.' }));
      assert.deepEqual((await tick(run.id)).tried, ['implement']);
      const brief = b.tasks.get(`${run.id}-implement-try2`)!.spec.brief;
      const [one, two] = saidTo();
      assert.match(brief, /^## Try 2\n\nThe last try signed off `blocked`\./);
      assert.ok(
        brief.includes(`\n\n## Said to your session\n\nA person said these to your session while the last try ran (\`nemia say\`).`),
        brief,
      );
      assert.ok(
        brief.includes(
          `\n\nAt ${one.at}:\n\n\`\`\`text\n${one.text}\n\`\`\`\n\nAt ${two.at}:\n\n\`\`\`\`text\n${two.text}\n\`\`\`\`\n\n## Your answer\n\n\`\`\`text\nKeep it.\n\`\`\``,
        ),
        brief,
      );
    },
  );
  s.test('a fresh try of another run told the same is handed none of it', async () => {
    const other = await startedRun(implementThenReview());
    await tick(other.id);
    ended(`${other.id}-implement`, 'working');
    await stage.runWith(b.e, sayRun(other.id, 'implement', 'Widen the scope to apps/api too.', { caller: OWNER }));
    ended(`${other.id}-implement`, 'succeeded', { closeout: { outcome: 'blocked', summary: 's', artifacts: [], needs: 'which?' } });
    await tick(other.id);
    await stage.runWith(b.e, retryRun(other.id, 'implement', { mode: 'fresh' }));
    assert.deepEqual((await tick(other.id)).tried, ['implement']);
    assert.doesNotMatch(b.tasks.get(`${other.id}-implement-try2`)!.spec.brief, /Said to your session|Widen the scope/);
  });
  s.test("`retries:`, the run's own nudge, hands it on too, before what the check said", async () => {
    const checked = await startedRun(implementThenReview(['check: npm test', 'retries: 1']));
    await tick(checked.id);
    assert.ok('kept' in (await stage.runWith(b.e, sayRun(checked.id, 'implement', 'Mind the flag.', { caller: OWNER }))));
    ended(`${checked.id}-implement`, 'working');
    await stage.runWith(b.e, sayRun(checked.id, 'implement', 'Run the parser tests too.', { caller: OWNER }));
    ended(`${checked.id}-implement`, 'succeeded', { closeout: SIGNED });
    await tick(checked.id);
    ended(`${checked.id}-implement-check`, 'failed', { exitCode: 1 });
    assert.deepEqual((await tick(checked.id)).tried, ['implement']);
    const retried = b.tasks.get(`${checked.id}-implement-try2`)!.spec.brief;
    const [, said] = b.tasks.get(`${checked.id}-implement`)!.said;
    assert.ok(retried.includes('## Said to your session\n\nA person said this to your session'), retried);
    assert.ok(retried.includes(`At ${said.at}:\n\n\`\`\`text\nRun the parser tests too.\n\`\`\``), retried);
    assert.ok(retried.indexOf('## Said to your session') < retried.indexOf('## What the check said'), 'before the evidence');
    assert.ok(!retried.includes('Mind the flag.'), 'words the session was given in its brief are not given again');
  });
  s.test('a session its harness blocked, told something, stopped by `nemia retry` and continued, is handed it', async () => {
    const blocked = await startedRun(implementThenReview());
    const id = `${blocked.id}-implement`;
    await tick(blocked.id);
    ended(id, 'needs-human');
    await stage.runWith(b.e, sayRun(blocked.id, 'implement', 'Approve nothing; widen the scope instead.', { caller: OWNER }));
    await stage.runWith(b.e, retryRun(blocked.id, 'implement', { mode: 'continue' }, { stopBlocked: true }));
    await tick(blocked.id);
    assert.ok(b.stopped.includes(id));
    ended(id, 'stopped');
    assert.deepEqual((await tick(blocked.id)).tried, ['implement']);
    const continued = b.tasks.get(`${id}-try2`)!.spec;
    assert.equal(continued.resumeFrom, `native-${id}`);
    assert.match(
      continued.brief,
      /^## Try 2\n\nThe last try's session was stopped before it signed off\.[\s\S]*\n\n## Said to your session\n\n[\s\S]*```text\nApprove nothing; widen the scope instead\.\n```/,
    );
  });
});

describe('words kept for a try whose session never began go to the next try, until a session of the step begins', () => {
  let b!: import('./story.ts').Board;
  let run!: RepositoryRun;
  beforeAll(() => {
    const t = teardowns();
    b = stage.board();
    return t.end;
  });
  const s = story(test);
  const taskOf = (n: number) => `${run.id}-implement${n === 1 ? '' : `-try${n}`}`;
  const briefOf = (n: number) => b.tasks.get(taskOf(n))!.spec.brief;
  const saying = (text: string) => stage.runWith(b.e, SAY.handler({ runId: run.id, step: 'implement', text, caller: OWNER }));
  const triedAfresh = async () => {
    await stage.runWith(b.e, retryRun(run.id, 'implement', { mode: 'fresh' }));
    assert.deepEqual((await tick(run.id)).tried, ['implement']);
  };
  const timesIn = (brief: string, words: readonly string[]) => words.map((w) => brief.split(`\n${w}\n`).length - 1);
  s.test(
    'two tries whose harness refused to start them, and one stopped before its spawn, hand their words, and those said before the step was filed, to the fourth',
    async () => {
      run = await startedRun(implementThenReview());
      const before = await saying('Before it is filed.');
      assert.deepEqual([before.kept, before.try, before.taskId], [true, 1, null]);
      await tick(run.id);
      for (const [n, words] of [
        [1, 'To try one.'],
        [2, 'To try two.'],
        [3, 'To try three.'],
      ] as const) {
        const kept = await saying(words);
        assert.deepEqual([kept.kept, kept.try, kept.taskId, kept.text], [true, n, taskOf(n), words]);
        if (n === 3) ended(taskOf(n), 'stopped', { reason: 'operator', spawnedAt: null, nativeId: null });
        else ended(taskOf(n), 'failed', { reason: 'unstartable', nativeId: null });
        await triedAfresh();
      }
      const words = ['Before it is filed.', 'To try one.', 'To try two.', 'To try three.'];
      assert.deepEqual(timesIn(briefOf(4), words), [1, 1, 1, 1], briefOf(4));
      assert.ok(briefOf(4).indexOf('To try one.') < briefOf(4).indexOf('To try two.'), 'in the order said');
      assert.equal(briefOf(4).split('\nFrom owner, at ').length - 1, 4, 'each under who said it');
    },
  );
  s.test('a new session after a try that began is handed none of them, nor what that try heard', async () => {
    ended(taskOf(4), 'working');
    assert.equal((await saying('To the session.')).kept, undefined);
    ended(taskOf(4), 'failed');
    await triedAfresh();
    assert.deepEqual(timesIn(briefOf(5), ['Before it is filed.', 'To try one.', 'To try two.', 'To the session.']), [0, 0, 0, 0]);
  });
});

describe('REFUSED: `nemia say` — exit 2, by kind and cause; nothing said and nothing written', () => {
  let b!: import('./story.ts').Board;
  let run!: Awaited<ReturnType<typeof startedRun>>;
  let taskId!: string;
  let record!: string;
  let e!: import('./story.ts').Board['e'];
  beforeAll(async () => {
    b = stage.board();
    run = await startedRun(implementThenReview());
    taskId = `${run.id}-implement`;
    await tick(run.id);
    record = storedText(run.id);
    e = {
      ...b.e,
      say: (id: string, text: string) => {
        asked.push(id);
        return b.e.say(id, text);
      },
    };
  });
  const asked: string[] = [];
  const detailed =
    (tag: string, reason: string, field: string, kind?: 'Run') =>
    (err: Error & { exitCode?: number; _tag?: string; details?: unknown }) => {
      assert.equal(err._tag, tag, err.message);
      assert.equal(err.exitCode, 2, err.message);
      assert.deepEqual(err.details, { ...(kind ? { kind, name: run.id } : {}), causes: [{ reason, field }] });
      return true as const satisfies true;
    };
  const saying = (step: string, words = 'Widen the scope.') => stage.runWith(e, sayRun(run.id, step, words, { caller: OWNER }));
  for (const words of [[''], [' \n '], []])
    test(`by the engine, in its words: empty words, typed ${JSON.stringify(words)}`, async () => {
      ended(taskId, 'working');
      await assert.rejects(saying('implement', words.join(' ')), refusedFor('Invalid', 'BadArgument'));
    });
  test("empty words were the engine's to answer: it was asked once for each", () => {
    assert.deepEqual(asked, [taskId, taskId, taskId]);
    asked.length = 0;
  });
  test('by the package, before the engine is asked: a step the run does not have', () =>
    assert.rejects(saying('deploy'), (err: Error & { _tag?: string; details?: unknown }) => {
      assert.equal(err._tag, 'NotFound');
      assert.deepEqual(err.details, { kind: 'Run', name: run.id, causes: [{ reason: 'FieldValueNotFound', field: 'steps[deploy]' }] });
      return true;
    }));
  test('by the package: empty words for a step not filed yet, refused as the engine refuses them, and nothing kept', () =>
    assert.rejects(saying('review', ' \n '), detailed('Invalid', 'FieldValueRequired', 'text', 'Run')));
  for (const phase of ['succeeded', 'failed', 'stopped'] as const)
    test(`by the package: a task settled \`${phase}\`, offering the retry with words`, async () => {
      ended(taskId, phase);
      await assert.rejects(saying('implement'), detailed('Conflict', 'SessionEnded', 'steps[implement]', 'Run'));
    });
  test('by the package: a cancelled run, its task still running', async () => {
    ended(taskId, 'working');
    markCancelled(ROOT, run.id);
    await assert.rejects(saying('implement'), detailed('Conflict', 'RunCancelled', 'steps[implement]', 'Run'));
  });
  test('the engine was never asked by any of the package refusals; nothing said, nothing written', () => {
    assert.deepEqual(asked, [], 'the engine was never asked');
    assert.deepEqual(b.said, []);
    assert.equal(storedText(run.id), record);
    assert.equal(fs.existsSync(path.join(ROOT, 'runs', `${run.id}.said`)), false, 'no word kept for the step not filed');
  });
});

describe("a claude step over its `budget:`, its cap raised by a person's `--budget`", () => {
  let b!: import('./story.ts').Board;
  let run!: RepositoryRun;
  beforeAll(() => {
    const t = teardowns();
    b = stage.board();
    return t.end;
  });
  const s = story(test);
  const implement = () => `${run.id}-implement`;
  const try2 = () => `${implement()}-try2`;
  s.test("the step's `budget:` is frozen on the run: the folder edited afterwards never raises it, nor takes it off", async () => {
    const dir = implementThenReview(['budget: 2.50']);
    const frozen = await startedRun(dir);
    fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    fs.writeFileSync(path.join(dir, 'implement.md'), '---\nkind: step\nplace: git\nbudget: 500\n---\nimplement it\n');
    assert.deepEqual(
      stepsOf(runRecord(ROOT, frozen.id), ROOT).map((x) => [x.name, x.budget]),
      [
        ['implement', 2.5],
        ['review', undefined],
      ],
    );
  });
  s.test(
    'implement, filed with its cap whole, costs $4.25 of $3 and its check refuses: `retries: 2` files nothing past the cap',
    async () => {
      run = await throughCheck(
        ['check: npm test', 'retries: 2', 'budget: 3'],
        'failed',
        { exitCode: 1 },
        { closeout: SIGNED, usage: { costUsd: 4.25 } },
      );
      for (let pass = 1; pass <= 2; pass++) {
        const after = await tick(run.id);
        assert.deepEqual(
          [after.tried, after.filed, after.checked, after.unreachable, after.status],
          [[], [], [], ['review'], 'failed'],
          `pass ${pass}`,
        );
      }
      assert.deepEqual(b.filings, [implement(), `${implement()}-check`]);
      assert.equal(
        b.tasks.get(implement())!.spec.config?.budgetUsd,
        3,
        'a claude step runs as a job, which keeps the cap: filed with it whole',
      );
    },
  );
  s.test('`nemia get runs` says over budget with the amounts, waiting on you; `nemia decide` offers `--budget`', async () => {
    const l = await stage.runWith(b.e, list(b.e, runRecord(ROOT, run.id)));
    assert.deepEqual([l.steps[0].message, l.waitingOnYou], ['over budget $4.25 of $3', ['implement']]);
    const { decision: d } = await stage.runWith(b.e, decideRun(run.id));
    assert.deepEqual(d.kind === 'awaiting' && [d.outcome, d.overBudget, d.failedCheck], ['failed', ['implement'], ['implement']]);
    assert.ok((await offeredOn(stage, run.id)).includes(`nemia retry ${run.id} implement --budget '<amount>'`));
  });
  s.test('REFUSED: `nemia retry` without `--budget`, or with one not above what it spent; no ask written', async () => {
    await assert.rejects(
      stage.runWith(b.e, retryRun(run.id, 'implement', { mode: 'continue' })),
      refusedFor('Conflict', 'NotWaiting', { field: 'steps[implement]' }),
    );
    await assert.rejects(
      stage.runWith(b.e, retryRun(run.id, 'implement', { mode: 'continue', budget: 4 })),
      refusedFor('Conflict', 'NotWaiting', { field: 'steps[implement]' }),
    );
    assert.deepEqual(retryAsks(run.id), []);
  });
  s.test('`--budget 10` is asked, and files the try continuing the job with what is left of $10, the cap on the record', async () => {
    const { ask } = await stage.runWith(b.e, retryRun(run.id, 'implement', { mode: 'continue', budget: 10 }));
    assert.equal(ask.budget, 10);
    assert.match(
      (await stage.runWith(b.e, list(b.e, runRecord(ROOT, run.id)))).steps[0].note ?? '',
      /^try 2 asked \(--continue, --budget 10\) — the next tick files it/,
    );
    const pass = await tick(run.id);
    assert.deepEqual(pass.tried, ['implement']);
    assert.ok(pass.notes.includes('implement: try 2 — nemia retry --continue --budget 10'), pass.notes.join('\n'));
    assert.deepEqual(runRecord(ROOT, run.id).steps.implement?.tries, [
      { taskId: implement(), check: { taskId: `${implement()}-check`, tip: filedOn(run) }, cause: 'continue', budget: 10 },
    ]);
    const spec = b.tasks.get(try2())!.spec;
    assert.deepEqual([spec.resumeFrom, spec.config?.budgetUsd], [`native-${implement()}`, 5.75], 'a resume is charged its own spend');
    assert.match(spec.brief, /A person asked for this try: `nemia retry --continue --budget 10`, raising this step's budget to \$10\./);
    assert.match(
      spec.brief,
      /^## Try 2\n\nAfter the last try signed off, the run executed this step's check, and it did not pass\.\nAnd this step's tries had together cost its budget or more, so the run filed nothing more for it until a person raised the cap\.\n/,
    );
  });
  s.test('try 2 costs $6 more and its check refuses: over again, and `retries:` files nothing on its own', async () => {
    ended(try2(), 'succeeded', { closeout: SIGNED, usage: { costUsd: 6 } });
    assert.deepEqual((await tick(run.id)).checked, ['implement']);
    ended(`${try2()}-check`, 'failed', { exitCode: 1 });
    assert.deepEqual((await tick(run.id)).tried, []);
    const again = await stage.runWith(b.e, list(b.e, runRecord(ROOT, run.id)));
    assert.deepEqual(
      [again.steps[0].message, again.steps[0].note],
      ['over budget $10.25 of $10', 'try 2, continued on your word, budget $10'],
    );
  });
  s.test(
    'a nudge past a budget of a step that ended without its closeout is told why, beside the budget raised, not in its place',
    async () => {
      const unsigned = await startedRun(implementThenReview(['budget: 3']));
      const id = `${unsigned.id}-implement`;
      await tick(unsigned.id);
      ended(id, 'succeeded', { usage: { costUsd: 4.25 } });
      assert.equal((await stage.runWith(b.e, list(b.e, runRecord(ROOT, unsigned.id)))).steps[0].message, 'over budget $4.25 of $3');
      await stage.runWith(b.e, retryRun(unsigned.id, 'implement', { mode: 'continue', budget: 10 }));
      assert.deepEqual((await tick(unsigned.id)).tried, ['implement']);
      const brief = b.tasks.get(`${id}-try2`)!.spec.brief;
      assert.match(
        brief,
        /^## Try 2\n\nThe last try ended without the closeout the run asked for, or without a field its `output:` declares, so nothing that waits on this step started\.\nAnd this step's tries had together cost its budget or more, so the run filed nothing more for it until a person raised the cap\.\nA person asked for this try: `nemia retry --continue --budget 10`/,
      );
      assert.doesNotMatch(brief, /The last try ended `over budget`/);
    },
  );
});

describe("a claude job's cap, shared by its tries and raised by a person", () => {
  let b!: import('./story.ts').Board;
  beforeAll(() => {
    const t = teardowns();
    b = stage.board();
    return t.end;
  });
  const s = story(test);
  s.test(
    'its `budget:` goes to the engine as `budgetUsd`; `retries:` files the next try with what is left of it — at the cap, none',
    async () => {
      const run = await throughCheck(
        ['harness: claude', 'check: npm test', 'retries: 2', 'budget: 3'],
        'failed',
        { exitCode: 1 },
        { closeout: SIGNED, usage: { costUsd: 2.9 } },
      );
      const implement = `${run.id}-implement`;
      assert.deepEqual([b.tasks.get(implement)!.spec.harness, b.tasks.get(implement)!.spec.config?.budgetUsd], ['claude', 3]);
      assert.deepEqual((await tick(run.id)).tried, ['implement'], '$2.90 of $3: `retries:` tries it');
      const try2 = `${implement}-try2`;
      assert.equal(b.tasks.get(try2)!.spec.config?.budgetUsd, 0.1, 'what is left of $3 after $2.90');
      ended(try2, 'succeeded', { closeout: SIGNED, usage: { costUsd: 0.1 } });
      assert.deepEqual((await tick(run.id)).checked, ['implement']);
      ended(`${try2}-check`, 'failed', { exitCode: 1 });
      const pass = await tick(run.id);
      assert.deepEqual(
        [pass.tried, pass.unreachable],
        [[], ['review']],
        '$3.00 of $3: nothing left, and `retries: 2` does not spend the try it has',
      );
      assert.equal((await stage.runWith(b.e, list(b.e, runRecord(ROOT, run.id)))).steps[0].message, 'over budget $3.00 of $3');
    },
  );
  let id = '';
  const implement = () => `${id}-implement`;
  s.test('a session its harness ended at the cap reads budget exhausted, and is not tried by `retries:`', async () => {
    const run = await startedRun(implementThenReview(['harness: claude', 'check: npm test', 'retries: 2', 'budget: 3']));
    id = run.id;
    await tick(id);
    ended(implement(), 'failed', { exitCode: 1, reason: 'harness', limit: 'budget', usage: { costUsd: 3.02 } });
    for (let pass = 1; pass <= 2; pass++) {
      const after = await tick(id);
      assert.deepEqual(
        [after.tried, after.filed, after.checked, after.unreachable, after.status],
        [[], [], [], ['review'], 'waiting'],
        `pass ${pass}`,
      );
    }
    assert.deepEqual(
      b.filings.filter((f) => f.startsWith(id)),
      [implement()],
    );
    const l = await stage.runWith(b.e, list(b.e, runRecord(ROOT, id)));
    assert.deepEqual([l.steps[0].message, l.waitingOnYou], ['budget exhausted $3.02 of $3', ['implement']]);
  });
  s.test('`nemia decide` offers `--budget`, and the retry is refused without one above what it spent', async () => {
    const { decision: d } = await stage.runWith(b.e, decideRun(id));
    assert.deepEqual(d.kind === 'awaiting' && [d.outcome, d.budgetExhausted, d.failed], ['waiting', ['implement'], []]);
    const offered = await offeredOn(stage, id);
    assert.equal(offered[1], `nemia retry ${id} implement --budget '<amount>'`, 'beside the check, never run, on the work as it stands');
    await assert.rejects(
      stage.runWith(b.e, retryRun(id, 'implement', { mode: 'fresh' })),
      refusedFor('Conflict', 'NotWaiting', { field: 'steps[implement]' }),
    );
    await assert.rejects(
      stage.runWith(b.e, retryRun(id, 'implement', { mode: 'fresh', budget: 2 })),
      refusedFor('Conflict', 'NotWaiting', { field: 'steps[implement]' }),
    );
  });
  s.test('a try with a larger one carries what is left of it, told why the last ended', async () => {
    await stage.runWith(b.e, retryRun(id, 'implement', { mode: 'fresh', budget: 8 }));
    assert.deepEqual((await tick(id)).tried, ['implement']);
    const spec = b.tasks.get(`${implement()}-try2`)!.spec;
    assert.deepEqual([spec.harness, spec.config?.budgetUsd, spec.resumeFrom], ['claude', 4.98, undefined]);
    assert.match(spec.brief, /The last try's session was ended by its harness at this step's budget, before it signed off\./);
  });
  s.test('a step blocked under its cap, asking for more, takes a `--budget` above the cap and not one at or under it', async () => {
    const run = await startedRun(implementThenReview(['harness: claude', 'budget: 20']));
    const blocked = `${run.id}-implement`;
    await tick(run.id);
    const asked = { outcome: 'blocked', summary: 'ran out of room', artifacts: [], needs: 'a try with a larger budget, about $15–25' };
    ended(blocked, 'succeeded', { closeout: asked, usage: { costUsd: 19.27 } });
    assert.deepEqual((await tick(run.id)).tried, []);
    const l = await stage.runWith(b.e, list(b.e, runRecord(ROOT, run.id)));
    assert.deepEqual([l.steps[0].message, l.waitingOnYou], ['succeeded · BLOCKED', ['implement']]);
    await assert.rejects(
      stage.runWith(b.e, retryRun(run.id, 'implement', { mode: 'continue', budget: 15 })),
      refusedFor('Conflict', 'NotWaiting', { field: 'steps[implement]' }),
    );
    await assert.rejects(
      stage.runWith(b.e, retryRun(run.id, 'implement', { mode: 'continue', budget: 20 })),
      refusedFor('Conflict', 'NotWaiting', { field: 'steps[implement]' }),
    );
    assert.deepEqual(retryAsks(run.id), []);
    await stage.runWith(b.e, retryRun(run.id, 'implement', { mode: 'continue', budget: 40 }));
    assert.deepEqual((await tick(run.id)).tried, ['implement']);
    assert.deepEqual(runRecord(ROOT, run.id).steps.implement?.tries, [{ taskId: blocked, cause: 'continue', budget: 40 }]);
    const spec = b.tasks.get(`${blocked}-try2`)!.spec;
    assert.deepEqual([spec.harness, spec.config?.budgetUsd], ['claude', 20.73], 'what is left of $40 after $19.27');
    assert.match(spec.brief, /A person asked for this try: `nemia retry --continue --budget 40`, raising this step's budget to \$40\./);
    assert.doesNotMatch(spec.brief, /had together cost its budget or more/);
  });
});

/** Every task a run's record names, viewed once, as the tick views them. */
const viewsOf = async (e: Engine, run: Run) => {
  const views = new Map<string, TaskView>();
  for (const { taskId, check } of Object.values(run.steps)) {
    if (taskId) views.set(taskId, await Effect.runPromise(e.view(taskId)));
    if (check) views.set(check.taskId, await Effect.runPromise(e.view(check.taskId)));
  }
  return views;
};

describe("exitVerdicts: a check's verdict is its attempt's exit code, `unfinished` with none or cut at its deadline — the word `nemia get runs` says — and no retry is spent on one unfinished", () => {
  let b!: import('./story.ts').Board;
  beforeAll(() => {
    b = stage.board();
  });
  const rows: Array<[string, TestEnd, ReturnType<ReturnType<typeof exitVerdicts>>, string[]]> = [
    ['refused, exit 1: `retries:` tries it', { exitCode: 1 }, 1, ['implement']],
    ['killed at its deadline, settled `failed` with no exit code: unfinished', {}, 'unfinished', []],
    [
      'cut at its deadline, trapping the signal and exiting 143: the engine ends it `deadline`, unfinished',
      { exitCode: 143, reason: 'deadline' },
      'unfinished',
      [],
    ],
  ];
  for (const [name, end, verdict, tried] of rows)
    test(name, async () => {
      const { id } = await throughCheck(['check: npm test', 'retries: 1'], 'failed', end);
      const run = runRecord(ROOT, id);
      const verdictOf = exitVerdicts(await viewsOf(b.e, run), run, []);
      assert.equal(verdictOf('implement'), verdict);
      assert.equal(verdictOf('review'), undefined, 'a step with no check filed has no verdict at all');
      assert.equal((await stage.runWith(b.e, list(b.e, run))).steps[0].message, `failed ✗ check (${verdictWord(verdict!)})`);
      assert.deepEqual((await tick(id)).tried, tried);
    });
});

describe('a check killed at its memory limit is told to the step tried again, outside the data, naming WF_MEMORY_LIMIT', () => {
  let b!: import('./story.ts').Board;
  let GI!: number;
  beforeAll(() => {
    b = stage.board();
    GI = 1024 ** 3;
  });
  const toldAfter = async (end: TestEnd) => {
    const { id } = await throughCheck(['check: npm test', 'retries: 1'], 'failed', end);
    assert.deepEqual((await tick(id)).tried, ['implement']);
    const brief = b.tasks.get(`${id}-implement-try2`)!.spec.brief;
    return brief.slice(brief.indexOf('## What the check said'));
  };
  test('killed: the kill and the knob, before the fenced output', async () => {
    const said = await toldAfter({ exitCode: 137, memory: { limitBytes: 6 * GI, peakBytes: 6 * GI, oomKills: 1 } });
    for (const fact of ['check out of memory', '6Gi', 'WF_MEMORY_LIMIT']) assert.ok(said.includes(fact), fact);
    assert.ok(said.indexOf('out of memory') < said.search(/`{3,}json/));
  });
  test('killed with its own limit reached (oom): the same kill and knob', async () => {
    const said = await toldAfter({ exitCode: 137, memory: { limitBytes: 6 * GI, peakBytes: 6 * GI, oomKills: 1, oom: 1 } });
    for (const fact of ['check out of memory', '6Gi', 'WF_MEMORY_LIMIT']) assert.ok(said.includes(fact), fact);
  });
  test('a record with no kill, or none: nothing of memory', async () => {
    assert.doesNotMatch(await toldAfter({ exitCode: 1, memory: { limitBytes: 6 * GI, peakBytes: GI, oomKills: 0 } }), /out of memory/);
    assert.doesNotMatch(await toldAfter({ exitCode: 1 }), /out of memory/);
  });
});

describe("a refused check's whole output reaches the try as files, past the tail it is told", () => {
  let b!: import('./story.ts').Board;
  let stdout!: string;
  let stderr!: string;
  beforeAll(() => {
    b = stage.board();
    stdout = ['FIRST-FAILURE: expected 1 to be 2', ...Array.from({ length: 4000 }, (_, i) => `line ${i + 1}`)].join('\n');
    stderr = ['first-stderr', ...Array.from({ length: 400 }, (_, i) => `err ${i + 1}`)].join('\n');
  });
  const refused = () => throughCheck(['check: npm test', 'retries: 1'], 'failed', { exitCode: 1, printed: { stdout, stderr } });
  test('the try is told both files, each holds its stream exactly, and the early failure is in the file, not the tail', async () => {
    const { id } = await refused();
    assert.deepEqual((await tick(id)).tried, ['implement']);
    const brief = b.tasks.get(`${id}-implement-try2`)!.spec.brief;
    const files = artifactsDir(ROOT, { id }, 'implement');
    const out = checkOutputFile(files, `${id}-implement-check`, 'stdout');
    const err = checkOutputFile(files, `${id}-implement-check`, 'stderr');
    assert.ok(brief.includes(out), out);
    assert.ok(brief.includes(err), err);
    assert.equal(fs.readFileSync(out, 'utf8'), stdout);
    assert.equal(fs.readFileSync(err, 'utf8'), stderr);
    const json = /```+json\n([\s\S]*?)\n```+/.exec(brief.slice(brief.indexOf('## What the check said')))![1];
    assert.ok(!json.includes('FIRST-FAILURE'), 'the tail does not reach the first failure');
  });
  test('files that cannot be written still file the try, told why and the check', async () => {
    const run = await refused();
    const files = artifactsDir(ROOT, run, 'implement');
    fs.mkdirSync(files, { recursive: true });
    fs.writeFileSync(path.join(files, 'checks'), 'in the way');
    assert.deepEqual((await tick(run.id)).tried, ['implement']);
    const brief = b.tasks.get(`${run.id}-implement-try2`)!.spec.brief;
    assert.ok(!brief.includes('.stdout.log'));
    assert.match(brief, /EEXIST|ENOTDIR/);
    assert.ok(brief.includes(`${run.id}-implement-check`));
  });
});

describe('a check the machine killed under its own limit is run again by `retries:`, as its check, and then waits on you offered --recheck', () => {
  let b!: import('./story.ts').Board;
  let GI!: number;
  let squeezed!: { exitCode: number; memory: { limitBytes: number; peakBytes: number; oomKills: number; oom: number } };
  let run!: RepositoryRun;
  beforeAll(() => {
    const t = teardowns();
    b = stage.board();
    GI = 1024 ** 3;
    squeezed = { exitCode: 137, memory: { limitBytes: 6 * GI, peakBytes: 3 * GI, oomKills: 1, oom: 0 } };
    return t.end;
  });
  const s = story(test);
  const check1 = () => `${run.id}-implement-check`;
  const check2 = () => `${run.id}-implement-try2-check`;
  s.test('implement, with `retries: 1`, signs off and the machine kills a process of its check', async () => {
    run = await throughCheck(['check: npm test', 'retries: 1'], 'failed', squeezed);
  });
  s.test('one pass runs its check again, and files no session', async () => {
    const before = runText(ROOT, run.id) ?? '';
    const pass = await tick(run.id);
    assert.deepEqual([pass.tried, pass.checked], [['implement'], ['implement']]);
    assert.deepEqual(b.filings, [`${run.id}-implement`, check1(), check2()], 'a check, and no session');
    assert.equal(b.tasks.has(`${run.id}-implement-try2`), false);
    assert.deepEqual(filedAs(runRecord(ROOT, run.id).steps.implement).tries, [
      {
        taskId: `${run.id}-implement`,
        check: { taskId: check1(), tip: filedOn(run) },
        cause: 'recheck',
        retried: true,
        recheckedAt: recheckedAt(run.id),
      },
    ]);
    assert.deepEqual(retryAsks(run.id), [], 'nobody asked for it');
    plantRun(ROOT, run.id, before);
  });
  s.test('the pass that filed it died before writing the run down: the recheck is adopted, never filed twice', async () => {
    const again = await tick(run.id);
    assert.deepEqual(again.tried, [], 'adopted before the pass assessed anything, nothing left to file');
    assert.equal(b.filings.filter((f) => f === check2()).length, 1);
    assert.equal(b.tasks.has(`${run.id}-implement-try2`), false, 'and no session looked for, or filed');
    assert.deepEqual(filedAs(runRecord(ROOT, run.id).steps.implement).tries, [
      {
        taskId: `${run.id}-implement`,
        check: { taskId: check1(), tip: filedOn(run) },
        cause: 'recheck',
        retried: true,
        recheckedAt: recheckedAt(run.id),
      },
    ]);
    assert.deepEqual(
      runRecord(ROOT, run.id).steps.implement?.check,
      { taskId: check2() },
      'an adopted check keeps no commit: the pass that filed it read it, and died before writing it down',
    );
  });
  s.test('the machine kills it again: its retries spent, it waits on you, and `nemia decide` offers --recheck first', async () => {
    ended(check2(), 'failed', squeezed);
    const pass = await tick(run.id);
    assert.deepEqual(pass.tried, []);
    assert.deepEqual((await stage.runWith(b.e, list(b.e, runRecord(ROOT, run.id)))).waitingOnYou, ['implement']);
    assert.equal((await offeredOn(stage, run.id))[0], `nemia retry ${run.id} implement --recheck`);
  });
});

describe("UNSIGNED is read off the LAST attempt of a try's task, on `nemia get runs`, `nemia decide` and the next try's brief", () => {
  let b!: import('./story.ts').Board;
  beforeAll(() => {
    b = stage.board();
  });
  const endOf = (word: string) =>
    (word === 'unsigned' ? { reason: 'harness', closedOut: false, former: 'unsigned' } : { reason: word }) as TestEnd;
  const wordOf = (a: { reason: string | null; former?: string }) => a.former ?? a.reason;
  const rows = [
    {
      reasons: ['unsigned', 'lost'],
      asked: true,
      word: 'failed',
      outcome: 'failed',
      onYou: [] as string[],
      told: "The last try's session ended `failed` before it signed off.",
    },
    {
      reasons: ['lost', 'unsigned'],
      asked: 'unsigned',
      word: 'unsigned',
      outcome: 'waiting',
      onYou: ['implement'],
      told: 'The last try ended without the closeout the run asked for',
    },
  ] as const;
  for (const { reasons, asked, word, outcome, onYou, told } of rows)
    test(`attempt 1 ${reasons[0]}, attempt 2 ${reasons[1]}: reads ${word}`, async () => {
      const run = await startedRun(implementThenReview());
      const taskId = `${run.id}-implement`;
      await tick(run.id);
      ended(taskId, 'failed', endOf(reasons[0]));
      b.restart(taskId);
      ended(taskId, 'failed', endOf(reasons[1]));
      if (reasons[1] === 'unsigned') {
        assert.deepEqual((await tick(run.id)).tried, ['implement'], 'the run nudges it to sign off, itself');
        assert.equal(runRecord(ROOT, run.id).steps.implement?.tries?.at(-1)?.cause, 'signoff');
        ended(`${taskId}-try2`, 'failed', endOf('unsigned'));
      }
      const views = new Map([[taskId, await Effect.runPromise(b.e.view(taskId))]]);
      assert.deepEqual(views.get(taskId)!.state.attempts.map(wordOf), reasons);
      assert.deepEqual([phaseOfView(views.get(taskId)), closeoutAsked(views)(taskId)], ['failed', asked]);
      const l = await stage.runWith(b.e, list(b.e, runRecord(ROOT, run.id)));
      assert.deepEqual([l.steps[0].message, l.waitingOnYou], [word, onYou]);
      const { decision: d } = await stage.runWith(b.e, decideRun(run.id));
      assert.deepEqual(d.kind === 'awaiting' && { outcome: d.outcome, unsigned: d.unsigned, failed: d.failed }, {
        outcome,
        unsigned: word === 'unsigned' ? ['implement'] : [],
        failed: word === 'failed' ? ['implement'] : [],
      });
      await stage.runWith(b.e, retryRun(run.id, 'implement', { mode: 'continue' }));
      assert.deepEqual((await tick(run.id)).tried, ['implement']);
      const now = runRecord(ROOT, run.id).steps.implement.taskId!;
      assert.ok(b.tasks.get(now)!.spec.brief.includes(told), `the try is told ${told}`);
    });
});

describe('a run frozen with a step of `maxAttempts: 2`, a key no step has now, still loads, lists and files — with no count, which the runtime would refuse', () => {
  let b!: import('./story.ts').Board;
  let run!: RepositoryRun;
  beforeAll(() => {
    const t = teardowns();
    b = stage.board();
    return t.end;
  });
  const s = story(test);
  s.test('the key is on the frozen step, read as a key the type does not know', async () => {
    run = await startedRun(implementThenReview());
    const record = JSON.parse(runText(ROOT, run.id) ?? '');
    record.stepsFiles = keepSteps(
      ROOT,
      stepsOfRecord(ROOT, run.id).map((x) => (x.name === 'implement' ? { ...x, maxAttempts: 2 } : x)),
    );
    plantRun(ROOT, run.id, JSON.stringify(record));
    const frozen: Record<string, unknown> = stepsOfRecord(ROOT, run.id).find((x) => x.name === 'implement')!;
    assert.equal(frozen.maxAttempts, 2);
  });
  s.test('implement is filed without it, and lists pending, then failed', async () => {
    assert.deepEqual((await tick(run.id)).filed, ['implement']);
    assert.equal('maxAttempts' in b.tasks.get(`${run.id}-implement`)!.spec, false);
    assert.equal((await stage.runWith(b.e, list(b.e, runRecord(ROOT, run.id)))).steps[0].message, 'pending');
    ended(`${run.id}-implement`, 'failed');
    assert.equal((await stage.runWith(b.e, list(b.e, runRecord(ROOT, run.id)))).steps[0].message, 'failed');
  });
  s.test('a try of it is filed as any is, without it', async () => {
    await stage.runWith(b.e, retryRun(run.id, 'implement', { mode: 'fresh' }));
    assert.deepEqual((await tick(run.id)).tried, ['implement']);
    assert.equal('maxAttempts' in b.tasks.get(`${run.id}-implement-try2`)!.spec, false);
  });
});

describe("a `--continue` of a try whose session could not start continues the session that try was filed to continue (open issue 5, the orchestrator's now)", () => {
  let b!: import('./story.ts').Board;
  let run!: RepositoryRun;
  beforeAll(() => {
    const t = teardowns();
    b = stage.board();
    return t.end;
  });
  const s = story(test);
  const first = () => `native-${run.id}-implement`;
  s.test('implement fails; a nudge files try 2 continuing its session', async () => {
    run = await startedRun(implementThenReview());
    await tick(run.id);
    ended(`${run.id}-implement`, 'failed');
    await stage.runWith(b.e, retryRun(run.id, 'implement', { mode: 'continue' }));
    assert.deepEqual((await tick(run.id)).tried, ['implement']);
    assert.equal(b.tasks.get(`${run.id}-implement-try2`)!.spec.resumeFrom, first());
  });
  s.test(
    "try 2's resume is refused before a session ran: a nudge files try 3 continuing the chain try 2 was filed to, not a new session",
    async () => {
      ended(`${run.id}-implement-try2`, 'failed', { reason: 'unstartable', nativeId: null, resumeFrom: first() });
      await stage.runWith(b.e, retryRun(run.id, 'implement', { mode: 'continue' }));
      assert.deepEqual((await tick(run.id)).tried, ['implement']);
      assert.equal(b.tasks.get(`${run.id}-implement-try3`)!.spec.resumeFrom, first());
    },
  );
});

describe("REFUSED at `nemia start`: a step named for what a run cuts under a step's name — its check, its try, the run's own line — exit 2, by name, no run written", () => {
  const runsWritten = () => runIds(ROOT).length;
  const rows: Array<[string, () => string, reason?: string, field?: string]> = [
    [
      "a step named for another step's check",
      () => {
        const dir = implementThenReview(['check: npm test']);
        fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
        fs.writeFileSync(path.join(dir, 'implement-check.md'), '---\nkind: step\nplace: git\n---\na step of its own\n');
        return dir;
      },
      'FieldValueInvalid',
    ],
    [
      "a step named for another step's try",
      () => {
        const dir = implementThenReview();
        fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
        fs.writeFileSync(path.join(dir, 'implement-try2.md'), '---\nkind: step\nafter: implement\nplace: git\n---\na step of its own\n');
        return dir;
      },
      'FieldValueInvalid',
    ],
    [
      "a step named `run`, whose cut would claim the run's own branch",
      () => {
        const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
        fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
        fs.writeFileSync(path.join(dir, `${LINE_NAME}.md`), '---\nkind: step\nplace: git\n---\nrun it\n');
        fs.writeFileSync(path.join(dir, 'review.md'), `---\nkind: step\nafter: ${LINE_NAME}\nplace: git\n---\nreview it\n`);
        return dir;
      },
      'FieldValueInvalid',
    ],
  ];
  for (const [name, folder, reason, field] of rows)
    test(name, async () => {
      const before = runsWritten();
      await assert.rejects(
        stage.runPlaced(startRun({ brief: 'add a flag', repo: aRepo(), workflowDir: folder() })),
        refusedFor('Invalid', reason, { field }),
      );
      assert.equal(runsWritten(), before);
    });
});

describe('what the run files held open: a Claude Code job, and never a codex step or a check', () => {
  let b!: import('./story.ts').Board;
  beforeAll(() => {
    b = stage.board();
  });
  const filedOf = (id: string) => b.specs.find((x) => x.id === id)!;
  test('a Claude Code job is filed held open, and its check is not', async () => {
    const run = await throughCheck(['check: true'], 'working');
    assert.equal(filedOf(`${run.id}-implement`).holdOpen, true);
    assert.equal(Object.hasOwn(filedOf(`${run.id}-implement-check`), 'holdOpen'), false, "a check is the run's own, never held open");
  });
  test('harness: codex: not held open', async () => {
    const run = await startedRun(implementThenReview(['harness: codex']));
    assert.deepEqual((await tick(run.id)).filed, ['implement']);
    assert.equal(Object.hasOwn(filedOf(`${run.id}-implement`), 'holdOpen'), false);
  });
});
