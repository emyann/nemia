/**
 * `nemia stats` as a person reads it, told as three stories on the stage (`story.ts`), over a store of seeded records and the engine's
 * stand-in, each task's facts planted on the attempt it ended (`settle(id, phase, end)`): the numbers its handler answers over a store,
 * read through its words (`typed.ts`), a check that refused told from one that did not finish, the deadline a check was filed
 * with read off the engine; every try nothing measured — on codex, in the background, a recheck, filed before steps ran as jobs, a
 * session whose ends do not say — read as null, never 0, and left out of every mean; and a change to what a workflow's runs froze
 * marked once, on the later run of its workflow folder and factory.
 *
 * Every story plants its runs in the one store and takes them out once it ends, so the next reads none of them. What `factsOf` and
 * `statsOf` decide off hand-built timelines is the tables of `src/stats/stats.test.ts`; the rows of a run's facts,
 * `src/runs/tries.store.test.ts`; the words the client prints of them, `apps/cli`'s `rest-lines.test.ts`.
 * Its store is its own at `ROOT`, given as `ENV`.
 */
import { beforeAll, describe, test } from 'vitest';
import type { Finishes } from 'test-kit/checkpoints';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import type { TestEnd } from 'agent-runtime/testing';
import { statsRecorded, type Stats } from '../src/runner.ts';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { typed } from './typed.ts';
import { engineOf, runWith } from '../src/runtime-client.ts';
import { Invalid } from '../src/refusal/refusal.ts';
import type { Env } from '../src/config/config.store.ts';
import { dropRun, keepSteps, plantRun } from '../testing.ts';
import { createHash } from 'node:crypto';
import { frozenDir } from '../src/store-files/paths.store.ts';

const ROOT = scratch('wf-stats-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1' };
const stage = staged({ runWith, main: typed, engineOf, env: ENV });

const DAY = '2026-09-28';
const at = (hour: number, day = DAY) => `${day}T${String(hour).padStart(2, '0')}:00:00.000Z`;
const SIGNED = { outcome: 'done', summary: 'Did it.', needs: null, artifacts: [] };

/**
 * How a task ran: from and to an hour of `day` or `DAY`, or to `endedAt`; a session's cost, closeout and what each attempt said; a check's
 * exit code and deadline.
 */
type How = {
  from: number;
  to: number;
  day?: string;
  costUsd?: number;
  closeout?: object;
  exitCode?: number | null;
  deadline?: number;
  endedAt?: string;
  attempts?: TestEnd[];
  offered?: string[];
};

/**
 * Files the task `taskId` on the stage's engine, filed at `from`, and settles it as it ran to `to`: a session signing `closeout` and
 * measured at `costUsd`, an attempt per entry of `attempts` (each saying what its end said, the last one succeeding); or a check exiting
 * `exitCode`, or ended without one where it is null. A check is filed with its `deadline` in seconds, where given.
 */
function ran(taskId: string, how: How) {
  const b = stage.board();
  const check = how.exitCode !== undefined;
  const from = at(how.from, how.day);
  const to = how.endedAt ?? at(how.to, how.day);
  Effect.runSync(
    b.e.file({
      id: taskId,
      brief: 'Do it.',
      cwd: ROOT,
      harness: check ? 'check' : 'claude',
      ...(how.deadline === undefined ? {} : { deadlineSeconds: how.deadline }),
      ...(how.offered === undefined ? {} : { config: { enabledSkills: how.offered } }),
    }),
  );
  const task = b.tasks.get(taskId);
  assert.ok(task, `${taskId} was filed`);
  task.filedAt = from;
  const times = { startedAt: from, spawnedAt: from, endedAt: to };
  if (check) {
    const passed = how.exitCode === 0;
    b.end(taskId, passed ? 'succeeded' : 'failed', { ...times, ...(how.exitCode === null ? {} : { exitCode: how.exitCode }) });
    return;
  }
  const attempts = how.attempts ?? [{}];
  attempts.forEach((said, i) => {
    if (i > 0) b.restart(taskId);
    const last = i === attempts.length - 1;
    b.end(taskId, last ? 'succeeded' : 'failed', {
      ...times,
      closeout: how.closeout ?? SIGNED,
      ...(last && how.costUsd !== undefined ? { usage: { costUsd: how.costUsd } } : {}),
      ...said,
    });
  });
}

const agent = (name: string) => ({ name, keys: [], body: '', given: {} });

/** Each folder a story planted in the store, taken out once it ends (`plantedFor`). */
const planted: string[] = [];

/** Each run a story planted in the store, taken out once it ends (`plantedFor`). */
const plantedRuns: string[] = [];

/** Takes out, once the story `t` ends, every run it planted: the next story reads a store with none of them. */
const plantedFor = (t: Finishes) =>
  t.onTestFinished(() => {
    for (const id of plantedRuns.splice(0)) dropRun(ROOT, id);
    for (const file of planted.splice(0)) fs.rmSync(file, { recursive: true, force: true });
  });

/** The digest a step's rendered folder of the run `id` is kept under in the frozen folder: any, the same each time. */
const renderedHex = (id: string, step: string) => createHash('sha256').update(`${id}/${step}`).digest('hex');

function writeRun(id: string, workflow: object[], steps: Record<string, object>, more: object = {}) {
  plantedRuns.push(id);
  planted.push(path.join(ROOT, 'runs', id));
  plantRun(
    ROOT,
    id,
    JSON.stringify({
      id,
      repo: '/repos/one',
      baseRef: 'abc',
      workspace: '/repos/one',
      branch: 'main',
      isolate: true,
      brief: `The brief of ${id}`,
      createdAt: at(0),
      workflowDir: '/repos/one/workflows/dev',
      stepsFiles: keepSteps(ROOT, workflow),
      steps,
      agentFiles: Object.fromEntries(
        (workflow as { name: string; agent?: object }[]).filter((s) => s.agent).map((s) => [s.name, renderedHex(id, s.name)]),
      ),
      ...more,
    }),
  );
}

/** The skill `name` as `nemia start` rendered it for `agentName` on the step `step` of the run `id`, with `rules.json` and `applies:`. */
function rendered(
  id: string,
  step: string,
  agentName: string,
  name: string,
  more: { text?: string; rules?: string; applies?: string } = {},
) {
  const dir = path.join(frozenDir(ROOT, renderedHex(id, step)), `nemia-${agentName}`, 'skills', name);
  planted.push(frozenDir(ROOT, renderedHex(id, step)));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'SKILL.md'),
    `---\nname: ${name}\ndescription: A skill.\n${more.applies ?? ''}---\n${more.text ?? 'Do it.'}\n`,
  );
  if (more.rules !== undefined) fs.writeFileSync(path.join(dir, 'rules.json'), more.rules);
}

/** What `nemia stats argv` answered, over the stage's engine, once the daemon's recording has written the records of the runs planted. */
const answered = async (argv: string[]) => {
  await stage.runWith(stage.board().e, statsRecorded());
  return JSON.parse(JSON.stringify(await stage.main(['stats', ...argv]))) as Stats;
};

/** A run of two steps, its implement checked, its review accepting the first round. */
function aLanding() {
  ran('landed-implement', { from: 1, to: 2, costUsd: 2 });
  ran('landed-implement-check', { from: 2, to: 3, exitCode: 0 });
  ran('landed-review', { from: 3, to: 4, costUsd: 1, closeout: { ...SIGNED, again: false } });
  writeRun(
    'landed',
    [
      { name: 'implement', kind: 'step' as const, after: [], body: 'Do it.', check: 'true', agent: agent('implementer') },
      {
        name: 'review',
        kind: 'step' as const,
        after: ['implement'],
        body: 'Review it.',
        loop: 'implement',
        rounds: 3,
        agent: agent('reviewer'),
      },
    ],
    {
      implement: { taskId: 'landed-implement', check: { taskId: 'landed-implement-check' } },
      review: { taskId: 'landed-review' },
    },
  );
}

/** A run of another factory and repository whose one step's check refused, then did not finish. */
function aCheckedRun() {
  ran('checked-build', { from: 1, to: 2 });
  ran('checked-build-check', { from: 2, to: 3, exitCode: 1 });
  ran('checked-build-2', { from: 3, to: 4 });
  ran('checked-build-2-check', { from: 4, to: 5, exitCode: null });
  writeRun(
    'checked',
    [{ name: 'build', kind: 'step' as const, after: [], body: 'Build it.', check: 'false' }],
    {
      build: {
        taskId: 'checked-build-2',
        check: { taskId: 'checked-build-2-check' },
        tries: [{ taskId: 'checked-build', cause: 'retries', check: { taskId: 'checked-build-check' } }],
      },
    },
    { factory: 'other', repo: '/repos/two', workspace: '/repos/two' },
  );
}

const TOUCHED_DAY = '2026-09-16';

/** A run whose design's two sessions touched apps/web, one loading the skills whose paths say so. */
function aTouchedRun() {
  ran('touched-design', { from: 1, to: 1, day: TOUCHED_DAY, attempts: [{ skills: [], files: ['apps/web/src/a.tsx'] }] });
  ran('touched-design-2', {
    from: 2,
    to: 2,
    day: TOUCHED_DAY,
    attempts: [{ skills: ['change-the-board', 'shadcn', 'y'], files: ['apps/web/src/b.tsx'] }],
  });
  writeRun(
    'touched',
    [
      {
        name: 'design',
        kind: 'step' as const,
        after: [],
        body: 'Design it.',
        agent: { ...agent('planner'), skills: ['change-the-board', 'shadcn', 'app:y'] },
      },
    ],
    { design: { taskId: 'touched-design-2', tries: [{ taskId: 'touched-design', cause: 'retries' }] } },
    { factory: 'touched', createdAt: `${TOUCHED_DAY}T00:00:00.000Z` },
  );
  for (const [name, applies] of [
    ['change-the-board', 'applies: ["apps/web/**"]\n'],
    ['shadcn', ''],
    ['y', 'applies: ["apps/web/**"]\n'],
  ])
    rendered('touched', 'design', 'planner', name, { applies });
}

describe('`nemia stats` over a store: the numbers it answers and the words it prints, each read off the runs and the engine', () => {
  beforeAll(() => {
    const t = teardowns();
    plantedFor(t);
    aLanding();
    aCheckedRun();
    aTouchedRun();
    return t.end;
  });
  const s = story(test);
  s.test(
    '--json answers a run whose branches no tick has read as not merged, its rounds, and each check by its verdict; a run whose check did not finish has not finished',
    async () => {
      const all = await answered(['--from', DAY, '--to', DAY]);
      assert.deepEqual(
        [all.all.total.runs, all.all.total.merged, all.all.total.rounds, all.all.total.costPerMerged, all.all.total.timePerMerged],
        [1, null, 1, null, null],
      );
      assert.equal(all.all.total.tries, 4);
      const build = all.all.steps.find((row) => row.step === 'build');
      assert.deepEqual(build?.checks, { passed: 0, refused: 1, unfinished: 1 }, 'no exit code is unfinished; exit 1 refused');
      assert.equal(build?.costUsd, null, 'no session of build was measured');
      assert.equal(all.all.steps.find((row) => row.step === 'implement')?.agent, 'implementer');
      assert.deepEqual(all.unreadable, []);
    },
  );
  s.test('--by factory answers a group per factory, and --factory keeps one', async () => {
    assert.deepEqual(
      (await answered(['--by', 'factory'])).groups.map((g) => [g.key, g.total.tries]),
      [
        ['default', 2],
        ['other', 2],
        ['touched', 2],
      ],
    );
    assert.equal((await answered(['--factory', 'other'])).all.total.tries, 2);
  });
  s.test("the tiles span the range and the days just before it; the day's row is what it merged, and no change is marked", async () => {
    const { all } = await answered(['--from', DAY, '--to', DAY]);
    assert.ok(all.tiles.before === null || all.tiles.before.to < all.tiles.last.from, 'the days before end before the range begins');
    const day = all.days.find((d) => d.day === DAY);
    assert.deepEqual([day?.runs, day?.merged, day?.rounds, day?.costPerMerged, day?.timePerMerged], [1, null, 1, null, null]);
    assert.deepEqual(all.marks, [], 'no run changed what it froze');
  });
  s.test('REFUSED: a key to go by it does not know, and a day that is not one, as Invalid with exit 2', async () => {
    for (const argv of [
      ['--by', 'colour'],
      ['--from', '2026-13-40'],
    ])
      await assert.rejects(stage.main(['stats', ...argv]), (err: unknown) => err instanceof Invalid && err.exitCode === 2, argv.join(' '));
  });
  s.test("the tries that touched a frozen skill's paths, and how many of them loaded it, are read off the sessions' ends", async () => {
    const range = ['--factory', 'touched', '--from', TOUCHED_DAY, '--to', TOUCHED_DAY];
    assert.deepEqual(
      (await answered(range)).all.steps.find((r) => r.step === 'design')?.skills,
      [
        { skill: 'app:y', count: 1, tries: 1, offered: null, listed: null, perTurn: null, touched: 2, loadedWhenTouched: 1 },
        { skill: 'change-the-board', count: 1, tries: 1, offered: null, listed: null, perTurn: null, touched: 2, loadedWhenTouched: 1 },
        { skill: 'shadcn', count: 1, tries: 1, offered: null, listed: null, perTurn: null, touched: null, loadedWhenTouched: null },
      ],
      'both tries touched apps/web and one loaded change-the-board; shadcn declares no path; a skill named with its folder, frozen and loaded as `y`, is counted as its line writes it',
    );
  });
});

test('a skill offered is weighed off its frozen copy, else off the copy the repository holds, and has no weight where neither does', async (t) => {
  plantedFor(t);
  const day = '2026-09-15';
  const repo = fs.mkdtempSync(path.join(ROOT, 'offered-'));
  planted.push(repo);
  const beside = path.join(repo, '.claude', 'skills', 'beside');
  fs.mkdirSync(beside, { recursive: true });
  fs.writeFileSync(path.join(beside, 'SKILL.md'), '---\nname: beside\ndescription: A skill the repository holds.\n---\nDo it.\n');
  ran('offered-build', {
    from: 1,
    to: 1,
    day,
    offered: ['kept', 'beside', 'nowhere'],
    attempts: [{ skills: ['kept', 'beside', 'nowhere'] }],
  });
  writeRun(
    'offered',
    [{ name: 'build', kind: 'step' as const, after: [], body: 'Build it.', agent: { ...agent('planner'), skills: ['kept'] } }],
    { build: { taskId: 'offered-build' } },
    { factory: 'offered', repo, workspace: repo, createdAt: `${day}T00:00:00.000Z` },
  );
  rendered('offered', 'build', 'planner', 'kept');
  const step = (await answered(['--factory', 'offered', '--from', day, '--to', day])).all.steps.find((r) => r.step === 'build');
  assert.deepEqual(step?.skills.map((s) => [s.skill, s.listed !== null]).sort(), [
    ['beside', true],
    ['kept', true],
    ['nowhere', false],
  ]);
});

const DENIED_DAY = '2026-09-26';
const UNMEASURED_DAY = '2026-09-25';
const QUIET_DAY = '2026-09-24';
const BG_DAY = '2026-09-23';
const writeX = { tool: 'Write', what: '/x' };
const rm = { tool: 'Bash', what: 'rm' };
const RULED = 'write-a-spec';
const RULES = [
  { id: 'no-write', says: 'Write nothing at the root', breaks: ['Edit(//x)'] },
  { id: 'no-curl', says: 'Never fetch', breaks: ['Bash(curl:*)'] },
  { id: 'no-rm', says: 'Never remove', breaks: ['Bash(rm:*)'] },
];

/**
 * A run of five steps whose sessions were denied calls: write, on claude, twice, its second try rechecked; codex, background and a
 * session filed before steps ran as jobs, whose ends say no denials, as the runtime writes them where its harness could not say; and
 * quiet, whose end says it was denied nothing.
 */
function aDeniedRun() {
  ran('denied-write', {
    from: 1,
    to: 1,
    day: DENIED_DAY,
    attempts: [{ denials: [writeX] }, { denials: [writeX, { tool: 'Bash', what: 'git push' }] }],
  });
  ran('denied-write-2', { from: 2, to: 2, day: DENIED_DAY, attempts: [{ denials: [rm] }] });
  ran('denied-write-2-check', { from: 2, to: 3, exitCode: null, day: DENIED_DAY });
  ran('denied-write-2-check-2', { from: 3, to: 4, exitCode: 0, day: DENIED_DAY });
  ran('denied-codex', { from: 1, to: 1, day: UNMEASURED_DAY });
  ran('denied-bg', { from: 2, to: 2, day: UNMEASURED_DAY });
  ran('denied-quiet', { from: 1, to: 1, day: QUIET_DAY, attempts: [{ denials: [] }] });
  ran('denied-before-jobs', { from: 18, to: 18, day: BG_DAY });
  rendered('denied', 'write', 'implementer', RULED, { rules: JSON.stringify({ rules: RULES }) });
  rendered('denied', 'write', 'implementer', 'look');
  rendered('denied', 'write', 'implementer', 'unread', { rules: '{ "rules": [{ "id": "x" }] }' });
  rendered('denied', 'write', 'implementer', 'y', {
    rules: JSON.stringify({ rules: [{ id: 'no-wget', says: 'Never download', breaks: ['Bash(wget:*)'] }] }),
  });
  writeRun(
    'denied',
    [
      {
        name: 'write',
        kind: 'step' as const,
        after: [],
        body: 'Write it.',
        agent: { ...agent('implementer'), skills: [RULED, 'look', 'unread', 'app:y'] },
      },
      { name: 'codex', kind: 'step' as const, after: [], body: 'Do it.', harness: 'codex' },
      { name: 'bg', kind: 'step' as const, after: [], body: 'Do it.', background: true },
      { name: 'quiet', kind: 'step' as const, after: [], body: 'Do it.' },
      { name: 'before-jobs', kind: 'step' as const, after: [], body: 'Do it.' },
    ],
    {
      write: {
        taskId: 'denied-write-2',
        check: { taskId: 'denied-write-2-check-2' },
        tries: [
          { taskId: 'denied-write', cause: 'retries' },
          { taskId: 'denied-write-2', cause: 'retries', check: { taskId: 'denied-write-2-check' } },
        ],
      },
      codex: { taskId: 'denied-codex' },
      bg: { taskId: 'denied-bg' },
      quiet: { taskId: 'denied-quiet' },
      'before-jobs': { taskId: 'denied-before-jobs' },
    },
    { factory: 'denials', createdAt: `${BG_DAY}T00:00:00.000Z` },
  );
}

const SKILLS_DAY = '2026-09-20';
const NO_SKILL_DAY = '2026-09-21';
const UNSAID_DAY = '2026-09-22';

/**
 * A run whose spec loaded skills on its first try, had an end that does not say on its second, and a recheck; quiet loaded none; old's
 * end does not say.
 */
function aSkillsRun() {
  ran('skills-spec', { from: 1, to: 1, day: SKILLS_DAY, attempts: [{ skills: ['write-a-spec'] }, { skills: ['write-a-spec', 'look'] }] });
  ran('skills-spec-2', { from: 2, to: 2, day: SKILLS_DAY, attempts: [{ skills: ['look'] }, {}] });
  ran('skills-spec-2-check', { from: 2, to: 3, exitCode: null, day: SKILLS_DAY });
  ran('skills-spec-2-check-2', { from: 3, to: 4, exitCode: 0, day: SKILLS_DAY });
  ran('skills-quiet', { from: 1, to: 1, day: NO_SKILL_DAY, attempts: [{ skills: [] }] });
  ran('skills-old', { from: 1, to: 1, day: UNSAID_DAY });
  writeRun(
    'skills',
    [
      { name: 'spec', kind: 'step' as const, after: [], body: 'Write it.', check: 'true', agent: agent('planner') },
      { name: 'quiet', kind: 'step' as const, after: [], body: 'Do it.' },
      { name: 'old', kind: 'step' as const, after: [], body: 'Do it.' },
    ],
    {
      spec: {
        taskId: 'skills-spec-2',
        check: { taskId: 'skills-spec-2-check-2' },
        tries: [
          { taskId: 'skills-spec', cause: 'retries' },
          { taskId: 'skills-spec-2', cause: 'retries', check: { taskId: 'skills-spec-2-check' } },
        ],
      },
      quiet: { taskId: 'skills-quiet' },
      old: { taskId: 'skills-old' },
    },
    { factory: 'skills', createdAt: `${SKILLS_DAY}T00:00:00.000Z` },
  );
}

const TALLY_DAY = '2026-09-18';
const UNTALLIED_DAY = '2026-09-19';

/** Two runs of a step that tallies its issues: the first signed two, the second signed none. */
function tallyRuns() {
  ran('tallied-triage', { from: 1, to: 2, day: TALLY_DAY, closeout: { ...SIGNED, issues: [{ open: true }, { open: false }] } });
  ran('untallied-triage', { from: 1, to: 2, day: UNTALLIED_DAY });
  for (const [id, day] of [
    ['tallied', TALLY_DAY],
    ['untallied', UNTALLIED_DAY],
  ])
    writeRun(
      id,
      [{ name: 'triage', kind: 'step' as const, after: [], body: 'Sort them.', tally: ['issues', 'issues.open'], agent: agent('sorter') }],
      { triage: { taskId: `${id}-triage` } },
      { factory: 'tallies', createdAt: `${day}T00:00:00.000Z` },
    );
}

describe('Unmeasured is null, never 0: a codex, background, recheck or pre-jobs try reads — and is left out of every mean', () => {
  beforeAll(() => {
    const t = teardowns();
    plantedFor(t);
    aDeniedRun();
    aSkillsRun();
    tallyRuns();
    return t.end;
  });
  const s = story(test);
  const denials = ['--factory', 'denials', '--from', BG_DAY, '--to', DENIED_DAY];
  s.test(
    'each call a session was refused counts per measured try; a codex, background, recheck or pre-jobs try is unmeasured',
    async () => {
      const all = (await answered(denials)).all;
      assert.deepEqual(
        Object.fromEntries(all.days.map((d) => [d.day, d.deniedPerTry])),
        { [BG_DAY]: null, [QUIET_DAY]: 0, [UNMEASURED_DAY]: null, [DENIED_DAY]: 2 },
        'four calls over the two sessions of write, its recheck not counted again; codex, background and a pre-job session are unmeasured',
      );
      const write = all.steps.find((row) => row.step === 'write');
      assert.deepEqual([write?.tries, write?.deniedCalls, write?.deniedTries], [3, 4, 2]);
      assert.deepEqual(write?.denials, [
        { call: 'Write(/x)', count: 2, runs: 1, commands: [] },
        { call: 'Bash(git push)', count: 1, runs: 1, commands: [] },
        { call: 'Bash(rm)', count: 1, runs: 1, commands: [] },
      ]);
      for (const name of ['codex', 'bg', 'before-jobs']) {
        const row = all.steps.find((r) => r.step === name);
        assert.deepEqual([row?.deniedCalls, row?.deniedTries, row?.denials], [null, 0, []], `${name} records no denial`);
      }
    },
  );
  s.test('null where nothing was measured, 0 a try where nothing was refused', async () => {
    const { all } = await answered(denials);
    const day = (d: string) => all.days.find((x) => x.day === d);
    assert.deepEqual(
      [BG_DAY, DENIED_DAY, UNMEASURED_DAY, QUIET_DAY].map((d) => [day(d)?.deniedPerTry, day(d)?.skillsPerTry]),
      [
        [null, null],
        [2, null],
        [null, null],
        [0, null],
      ],
      'the skills loaded unmeasured here',
    );
    const write = all.steps.find((row) => row.step === 'write');
    assert.deepEqual([write?.skillLoads, write?.skillTries], [null, 0]);
  });
  s.test("each rule a step's frozen skills declare is kept or broken per measured try; rules that do not read count none", async () => {
    const all = (await answered(denials)).all;
    assert.deepEqual(
      all.steps.find((row) => row.step === 'write')?.rules,
      [
        { skill: RULED, rule: 'no-rm', says: 'Never remove', kept: 1, broken: 1 },
        { skill: RULED, rule: 'no-write', says: 'Write nothing at the root', kept: 1, broken: 1 },
        { skill: 'app:y', rule: 'no-wget', says: 'Never download', kept: 2, broken: 0 },
        { skill: RULED, rule: 'no-curl', says: 'Never fetch', kept: 2, broken: 0 },
      ],
      "write's two sessions, its recheck not counted again; look declares none, and unread's rules.json does not read; a skill named with its folder, frozen as `y`, has its rules said as its line writes it",
    );
    assert.deepEqual(all.steps.find((row) => row.step === 'quiet')?.rules, [], 'a step given no skill');
  });
  s.test('each skill a session loaded counts per try whose ends all say; a recheck, or one end unsaid, is unmeasured', async () => {
    const range = ['--factory', 'skills', '--from', SKILLS_DAY, '--to', UNSAID_DAY];
    const all = (await answered(range)).all;
    assert.deepEqual(
      Object.fromEntries(all.days.map((d) => [d.day, d.skillsPerTry])),
      { [SKILLS_DAY]: 3, [NO_SKILL_DAY]: 0, [UNSAID_DAY]: null },
      "three loads over spec's first try: its second has an end that does not say, and its recheck has no session of its own",
    );
    const row = (name: string) => all.steps.find((r) => r.step === name);
    const spec = row('spec');
    assert.deepEqual([spec?.tries, spec?.skillLoads, spec?.skillTries], [3, 3, 1]);
    assert.deepEqual(spec?.skills, [
      { skill: 'write-a-spec', count: 2, tries: 1, offered: null, listed: null, perTurn: null, touched: null, loadedWhenTouched: null },
      { skill: 'look', count: 1, tries: 1, offered: null, listed: null, perTurn: null, touched: null, loadedWhenTouched: null },
    ]);
    assert.deepEqual([row('quiet')?.skillLoads, row('quiet')?.skillTries, row('quiet')?.skills], [0, 1, []], 'a measured empty list');
    assert.deepEqual([row('old')?.skillLoads, row('old')?.skillTries, row('old')?.skills], [null, 0, []], 'an end that does not say');
  });
  s.test("each tally a step froze totals over its closeouts, per day and over the range; a day with no closeout's value is —", async () => {
    const range = ['--factory', 'tallies', '--from', TALLY_DAY, '--to', UNTALLIED_DAY];
    assert.deepEqual(
      (await answered(range)).all.tallies.map((row) => [row.step, row.tally, row.total, row.days]),
      [
        [
          'triage',
          'issues',
          { sum: 2, tries: 1, runs: 1 },
          [
            { day: TALLY_DAY, sum: 2, tries: 1, runs: 1 },
            { day: UNTALLIED_DAY, sum: null, tries: 0, runs: 0 },
          ],
        ],
        [
          'triage',
          'issues.open',
          { sum: 1, tries: 1, runs: 1 },
          [
            { day: TALLY_DAY, sum: 1, tries: 1, runs: 1 },
            { day: UNTALLIED_DAY, sum: null, tries: 0, runs: 0 },
          ],
        ],
      ],
      'the session that signed no issues measured none',
    );
  });
});

const REVIEWED = '/repos/one/workflows/review';
const SKILL = 'review-a-change';

/** The review step, filled by `hire` with its `instructions`. */
const reviewBy = (hire = 'reviewer', instructions = 'You are Reviewer.') => ({
  name: 'review',
  kind: 'step' as const,
  after: [],
  body: `${instructions}\n\nReview it.`,
  agent: { ...agent(hire), body: 'Review it.', instructions, skills: [SKILL] },
});

/**
 * A run of the review workflow created on `day`, its step `step`, its skill rendered as `text` where given, its review's task `taskId`
 * if given, in `factory` where given.
 */
function reviewRun(id: string, day: string, step: object, text?: string, more: { taskId?: string; factory?: string } = {}) {
  writeRun(id, [step], more.taskId ? { review: { taskId: more.taskId } } : {}, {
    createdAt: `${day}T08:00:00.000Z`,
    workflowDir: REVIEWED,
    ...(more.factory ? { factory: more.factory } : {}),
  });
  if (text !== undefined) rendered(id, 'review', (step as { agent: { name: string } }).agent.name, SKILL, { text });
}

describe("A change is marked once: a skill copy, a hire and an agent's instructions, each on the later run of its workflow and factory", () => {
  beforeAll(() => {
    const t = teardowns();
    plantedFor(t);
    return t.end;
  });
  const s = story(test);
  const before = 'Read the diff.';
  const after = 'Read the diff, then run the suite.';
  s.test(
    'a skill whose rendered copy changed is marked once, on the later run, since the run before; the same copy again is not',
    async () => {
      ran('marks-2-review', { from: 9, to: 10, day: '2026-09-21' });
      reviewRun('marks-1', '2026-09-20', reviewBy(), before);
      reviewRun('marks-2', '2026-09-21', reviewBy(), after, { taskId: 'marks-2-review' });
      reviewRun('marks-3', '2026-09-22', reviewBy(), after);
      reviewRun('marks-4', '2026-09-22', reviewBy());
      assert.deepEqual((await answered(['--workflow', 'review'])).all.marks, [
        {
          run: 'marks-2',
          factory: 'default',
          workflow: 'review',
          repo: '/repos/one',
          day: '2026-09-21',
          kind: 'skill',
          name: SKILL,
          steps: ['review'],
          agents: ['reviewer'],
          since: 'marks-1',
        },
      ]);
    },
  );
  s.test("an agent's instructions changed are marked once, on the agent; a hire changed once, on the step", async () => {
    reviewRun('marks-5', '2026-09-23', reviewBy('reviewer', 'You are Reviewer, who reads twice.'), after);
    reviewRun('marks-6', '2026-09-24', reviewBy('reviewer', 'You are Reviewer, who reads twice.'), after);
    reviewRun('marks-7', '2026-09-25', reviewBy('intaker', 'You are Intaker.'), after);
    reviewRun('marks-8', '2026-09-26', reviewBy('intaker', 'You are Intaker.'), after);
    assert.deepEqual(
      (await answered(['--workflow', 'review'])).all.marks.map((m) => [m.day, m.run, m.kind, m.name, m.since]),
      [
        ['2026-09-21', 'marks-2', 'skill', SKILL, 'marks-1'],
        ['2026-09-23', 'marks-5', 'agent', 'reviewer', 'marks-4'],
        ['2026-09-25', 'marks-7', 'step', 'review', 'marks-6'],
      ],
      'intaker appears in marks-7: her first instructions have nothing to compare with',
    );
  });
  s.test('a run of another factory, between them in the same folder, is compared within its own factory alone', async () => {
    reviewRun('pipao-1', '2026-09-22', reviewBy('implementer', 'You are Implementer.'), 'Something else.', { factory: 'pipao' });
    reviewRun('pipao-2', '2026-09-24', reviewBy('implementer', 'You are Implementer.'), 'Something else.', { factory: 'pipao' });
    const marks = (await answered(['--workflow', 'review'])).all.marks;
    assert.deepEqual(
      marks.map((m) => m.run),
      ['marks-2', 'marks-5', 'marks-7'],
    );
    assert.deepEqual((await answered(['--workflow', 'review', '--factory', 'pipao'])).all.marks, []);
  });
  s.test('each mark says its day, what changed, its run and the run it is compared with', async () => {
    assert.deepEqual(
      (await answered(['--workflow', 'review'])).all.marks.map((m) => [m.day, `${m.kind} ${m.name}`, m.run, m.since]),
      [
        ['2026-09-21', `skill ${SKILL}`, 'marks-2', 'marks-1'],
        ['2026-09-23', 'agent reviewer', 'marks-5', 'marks-4'],
        ['2026-09-25', 'step review', 'marks-7', 'marks-6'],
      ],
    );
  });
});
