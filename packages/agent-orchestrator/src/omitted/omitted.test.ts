/**
 * A step that runs on what finished before it (`triggerRule: all_done_min_one_success`), as a run lives it on the stage (`test/story.ts`):
 * two of four steps side by side stop, the run writes what the fifth goes without, files it on the next pass, tells it which are missing
 * and why, and succeeds; and the same workflow without the key stops as it always did. Which word is omitted, and when, is proved
 * (`contracts/omitted.contract.ts`, `contracts/join.contract.ts`); what is held here is that the pass, the brief, the listing, the
 * decision and the refusals read it.
 */
import { plantRun, runRecord } from '../../testing.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { staged, story } from '../../test/story.ts';
import { advanceRun, retryRun, runWith, startRun } from '../runner.ts';
import { engineOf } from '../runtime-client.ts';
import { typed } from '../../test/typed.ts';
import { aRead, phases, refusedFor, run as aRun, step } from '../../test/assessed.ts';
import type { Env } from '../config/config.store.ts';
import { assess } from '../tick/assess.ts';
import { composeBrief, remoteBrief } from '../brief/index.ts';
import { decision } from '../run.ts';
import type { StepSpec } from '../step/step.ts';

const ROOT = scratch('wf-omitted-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
const stage = staged({ runWith, main: typed, engineOf, env: ENV });

const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };
const BLOCKED = { outcome: 'blocked', summary: 'stuck', artifacts: [], needs: 'the key of the archive' };

/** A workflow of `north`, `east` (checked), `south` and `west` side by side, then `gather` after the four, with `rule` among its keys. */
const workflowOf = (name: string, rule: string) => {
  const dir = path.join(ROOT, name);
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  for (const side of ['north', 'south', 'west'])
    fs.writeFileSync(path.join(dir, `${side}.md`), '---\nkind: step\nplace: git\n---\nLook.\n');
  fs.writeFileSync(path.join(dir, 'east.md'), '---\nkind: step\nplace: git\ncheck: npm test\n---\nLook.\n');
  fs.writeFileSync(path.join(dir, 'gather.md'), `---\nkind: step\nplace: git\nafter: north, east, south, west\n${rule}---\nGather.\n`);
  return dir;
};
const RULED = workflowOf('ruled', 'triggerRule: all_done_min_one_success\n');
const PLAIN = workflowOf('plain', '');

const tick = (id: string) => stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));
const settle = (task: string, phase: 'succeeded' | 'failed', closeout?: unknown, exit?: number) =>
  stage.board().settle(task, phase, closeout, exit);
const wordsOf = async (id: string) => {
  const { status, feed } = await tick(id);
  return { status, words: Object.fromEntries(feed.steps.map((s) => [s.name, s])) };
};

/** A run of `dir` whose `north` and `west` are done, whose `east` its check refused and whose `south` signed off blocked. */
const twoStopped = async (dir: string) => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, {});
  const { id } = await stage.runPlaced(startRun({ brief: 'look around', repo, workflowDir: dir }));
  assert.deepEqual((await tick(id)).filed.sort(), ['east', 'north', 'south', 'west']);
  for (const side of ['north', 'east', 'west']) settle(`${id}-${side}`, 'succeeded', SIGNED);
  settle(`${id}-south`, 'succeeded', BLOCKED);
  assert.deepEqual((await tick(id)).checked, ['east']);
  settle(`${id}-east-check`, 'failed', undefined, 1);
  return id;
};
const ran = (id: string) => runRecord(ROOT, id).steps.gather;

describe('a step that runs on what finished is filed once every step before it is over, told what is missing, and the run succeeds', () => {
  const s = story(test);
  let id = '';
  s.test('the pass writes what it goes without, and files nothing yet', async () => {
    id = await twoStopped(RULED);
    assert.deepEqual((await tick(id)).filed, []);
    assert.deepEqual(ran(id)?.without, ['east', 'south']);
    assert.equal(ran(id)?.taskId ?? null, null);
  });
  s.test('the next pass files it, told which are missing and why, on the work of the others alone', async () => {
    const before = structuredClone(runRecord(ROOT, id));
    assert.deepEqual((await tick(id)).filed, ['gather']);
    const brief = stage.board().tasks.get(`${id}-gather`)?.spec.brief ?? '';
    const omitted = brief.slice(brief.indexOf('## Omitted'), brief.indexOf("## What east's check said"));
    for (const fact of ['east', 'failed (check)', 'south', 'blocked', BLOCKED.needs])
      assert.ok(omitted.includes(fact), `${fact}: ${omitted}`);
    assert.ok(brief.includes('The work of north and west'), brief);
    plantRun(ROOT, id, JSON.stringify(before));
  });
  s.test('a pass that died before it wrote the filing down adopts the task, and still knows what it was filed without', async () => {
    await tick(id);
    assert.equal(ran(id)?.taskId, `${id}-gather`);
    assert.deepEqual(ran(id)?.without, ['east', 'south']);
  });
  s.test('nothing of an omitted step is tried once a step after it runs without it', async () => {
    for (const name of ['east', 'south'])
      await assert.rejects(
        stage.runWith(stage.board().e, retryRun(id, name, { mode: 'fresh' })),
        refusedFor('Conflict', 'HandedOn', { kind: 'Run', name: id, field: 'steps[gather]' }),
      );
  });
  s.test('the run succeeds, and says of each omitted step how it ended', async () => {
    settle(`${id}-gather`, 'succeeded', SIGNED);
    const { status, words } = await wordsOf(id);
    assert.equal(status, 'succeeded');
    assert.equal(words.east?.word, 'omitted · failed ✗ check (exit 1)');
    assert.equal(words.south?.word, 'omitted · blocked');
    assert.ok(words.gather?.note?.includes('without east, south'), words.gather?.note);
  });
});

test('a try asked for before the step after it is filed is taken, and the run waits for it', async () => {
  const id = await twoStopped(RULED);
  await tick(id);
  await stage.runWith(stage.board().e, retryRun(id, 'south', { mode: 'fresh', message: 'the key is under the mat' }));
  assert.deepEqual((await tick(id)).filed, []);
  settle(`${id}-south-try2`, 'succeeded', SIGNED);
  await tick(id);
  assert.deepEqual(ran(id)?.without, ['east']);
  assert.deepEqual((await tick(id)).filed, ['gather']);
});

test('the same workflow without the key stops: the step after them is never filed', async () => {
  const id = await twoStopped(PLAIN);
  assert.deepEqual((await tick(id)).filed, []);
  assert.deepEqual((await tick(id)).filed, []);
  assert.equal(ran(id)?.without, undefined);
  assert.equal(ran(id)?.taskId ?? null, null);
});

const ENDS = { a: 'succeeded', b: 'failed', c: 'succeeded' } as const;
/** `a`, `b` and `c` as `ENDS` says they ended, then `d` after `b` and `c` with the key, `more` the steps beside them. */
const fanOf = (more: StepSpec[] = [], ruled = true) => [
  step('a'),
  step('b'),
  step('c'),
  { ...step('d', ['b', 'c']), ...(ruled ? { triggerRule: 'all_done_min_one_success' as const } : {}) },
  ...more,
];
const passOf = (steps: StepSpec[], filed: Readonly<Record<string, 'succeeded' | 'failed' | 'running'>>, without?: string[]) => {
  const record = aRun(Object.fromEntries(steps.map((s) => [s.name, filed[s.name] ? `t-${s.name}` : null])));
  if (without !== undefined) record.steps.d = { ...record.steps.d, taskId: record.steps.d?.taskId ?? null, without };
  const read = aRead(steps, record, {
    phaseOf: phases(Object.fromEntries(Object.entries(filed).map(([name, phase]) => [`t-${name}`, phase]))),
    signedOff: (name) => (filed[name] === 'succeeded' ? { outcome: 'done' as const, summary: 'did it', artifacts: [] } : undefined),
  });
  const a = assess(read);
  return { a, word: (name: string) => a.stepWords.get(name)?.status, decided: decision(read, () => false, a) };
};

test('a pass omits a stopped step exactly where every step after it runs on what finished', () => {
  const omits = passOf(fanOf(), ENDS);
  assert.equal(omits.word('b'), 'omitted');
  assert.deepEqual([omits.a.omit, omits.a.ready], [['d'], []]);
  assert.deepEqual(passOf(fanOf(), ENDS, ['b']).a.ready, ['d'], 'once written, it is filed');

  const plain = passOf(fanOf([], false), ENDS);
  assert.deepEqual([plain.word('b'), plain.a.unreachable, plain.a.status], ['failed', ['d'], 'failed']);

  const another = passOf(fanOf([step('e', ['b'])]), ENDS);
  assert.deepEqual(
    [another.word('b'), another.a.ready, another.a.omit],
    ['failed', [], []],
    'a step after it without the key stops the run',
  );

  assert.deepEqual(passOf(fanOf(), { ...ENDS, c: 'running' }).a.omit, [], 'one before it is still at work');
  assert.equal(passOf(fanOf(), { ...ENDS, c: 'failed' }).a.status, 'failed', 'none before it is done');
});

test('a run that went on without a step succeeds, and names it among nothing a person is asked', () => {
  const { a, decided } = passOf(fanOf(), { ...ENDS, d: 'succeeded' }, ['b']);
  assert.equal(a.status, 'succeeded');
  assert.equal(decided.kind, 'awaiting');
  assert.ok(decided.kind === 'awaiting');
  assert.deepEqual([decided.outcome, decided.failed], ['succeeded', []]);
});

test('a step that reads what an omitted step makes is told it was not made, and handed what the others made', () => {
  const steps = [
    { ...step('b'), produces: 'letters' },
    { ...step('c'), produces: 'maps' },
    { ...step('d', ['b', 'c']), consumes: ['letters', 'maps'], triggerRule: 'all_done_min_one_success' as const },
  ];
  const record = aRun({ b: 't-b', c: 't-c', d: null });
  record.steps.d = { taskId: null, without: ['b'] };
  const brief = composeBrief(steps[2], record, steps, (name) =>
    name === 'c' ? { outcome: 'done', summary: 'drew them', artifacts: [] } : undefined,
  );
  assert.match(brief, /## From b\n\n[^#]*`letters` was not made/);
  assert.doesNotMatch(brief, /`maps` was not made/);
  assert.match(brief, /## From c\n/);
});

test('a remote step is told how an omitted one ended, and sent to no section its brief lacks', () => {
  const steps = [step('b'), step('c'), { ...step('d', ['b', 'c']), harness: 'a2a:scout' as const }];
  const record = aRun({ b: 't-b', c: 't-c', d: null });
  record.steps.d = { taskId: null, without: ['b'] };
  const brief = remoteBrief(steps[2], record, steps, undefined, undefined, undefined, [], () => 'failed (check)');
  assert.match(brief, /## Omitted\n[^]*- b: failed \(check\)/);
  assert.doesNotMatch(brief, /What b's check said/);
});

describe('a loop over its budget, its looping step asking for a round', () => {
  const again = {
    type: 'object' as const,
    properties: { again: { type: 'boolean' as const } },
    required: ['again'],
    additionalProperties: false as const,
  };
  const loopWith = (after: string[]) => [
    { ...step('implement'), budget: 3 },
    { ...step('review', ['implement']), loop: 'implement', rounds: 3, output: { file: 'review.schema.json', schema: again } },
    step('other'),
    { ...step('gather', after), triggerRule: 'all_done_min_one_success' as const },
  ];
  const read = (after: string[], ids: Record<string, string | null>, without?: string[]) => {
    const steps = loopWith(after);
    const record = aRun({ implement: 't-i', review: 't-r', other: 't-o', gather: null, ...ids });
    if (without) record.steps.gather = { taskId: ids.gather ?? null, without };
    return assess(
      aRead(steps, record, {
        phaseOf: phases({ 't-i': 'succeeded', 't-r': 'succeeded', 't-o': 'succeeded', 't-g': 'succeeded' }),
        signedOff: (name) => ({
          outcome: 'done',
          summary: 'did it',
          artifacts: [],
          ...(name === 'review' ? { output: { again: true } } : {}),
        }),
        spendOf: (id) => (id === 't-i' ? { usd: 4, measured: 1, unmeasured: 0, budgetEnded: false } : undefined),
      }),
    );
  };
  const wordsIn = (a: ReturnType<typeof read>) => ['implement', 'review'].map((name) => a.stepWords.get(name)?.status);

  test('it is omitted, the step it loops to reads as done, and the run succeeds', () => {
    const omits = read(['review', 'other'], {});
    assert.deepEqual([wordsIn(omits), omits.omit], [['unverified', 'omitted'], ['gather']]);
    assert.equal(read(['review', 'other'], { gather: 't-g' }, ['review']).status, 'succeeded');
  });
  test('the work of the step it loops to is enough for the next step to run on', () =>
    assert.deepEqual(read(['implement', 'review'], {}).omit, ['gather']));
  test('where the next step has nothing else to run on, both still wait on the budget', () => {
    const waits = read(['review'], {});
    assert.deepEqual([wordsIn(waits), waits.omit, waits.status], [['over budget', 'over budget'], [], 'waiting']);
  });
});
