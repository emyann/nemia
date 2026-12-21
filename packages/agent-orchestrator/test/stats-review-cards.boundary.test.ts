/**
 * the stats review's check on the reviewer's cards (`workflows/stats review/cards.ts`), driven as his check drives it: `node cards.ts
 * check <closeout>`,
 * with a scratch store as `WF_ROOT`, a bounded subprocess, a stats review run in the factory acme (`WF_RUN`), and `nemia` on the PATH as a
 * factory has it: the client (`apps/cli`), asking the api served on the scratch store, whose inbox the check reads titles in. The check
 * files nothing and writes nothing; each refusal has a fixture that breaks its rule, and leaves the inbox as it was. A refusal is held
 * by its exit and by what it left, never by its words.
 */
import { runFolderNames } from 'agent-orchestrator/testing';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { BARE, inbox, reviewRun, SCRIPTS } from './stats-review-world.ts';

const SCRIPT = path.join(SCRIPTS, 'cards.ts');

/** A card the reviewer proposes, as a card node's item: the title on the first line of its body, then the correction and the evidence. */
const card = (title: string, over: Record<string, unknown> = {}) => ({
  name: title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 30),
  resourceVersion: null,
  body: `${title}\n\nCorrection (fence): allow Bash(git log:*) in reviewer.\n\nEvidence: 12 refused calls of Bash(git log) against 3.\n`,
  labels: [] as string[],
  ...over,
});

/** The correction the reviewer gives of `item`: its kind, and no skill. */
const correction = (item: { name: string }, over: Record<string, unknown> = {}) => ({
  card: item.name,
  kind: 'fence',
  skill: null,
  ...over,
});

const PERIOD = {
  period: { from: '2026-09-15', to: '2026-09-28' },
  against: { from: '2026-09-01', to: '2026-09-14' },
  skillWindow: { from: '2026-08-30', to: '2026-09-28' },
};

/** A closeout whose `changes` are `items`, each a `create`, each with a correction unless `corrections` says otherwise, in a scratch file: its path. */
function closeoutFile(items: Array<{ name: string }>, fields: Record<string, unknown> = {}) {
  const file = path.join(scratch('nemia-stats review-closeout-'), 'closeout.json');
  const corrections = items.map((item) => correction(item));
  fs.writeFileSync(
    file,
    JSON.stringify({
      outcome: 'done',
      summary: 's',
      artifacts: [],
      report: '# r',
      ...PERIOD,
      changes: items.map((item) => ({ kind: 'Card', action: 'create', ...item })),
      corrections,
      ...fields,
    }),
  );
  return file;
}

/**
 * Run `cards.ts check` over the closeout `args` names in the world `env`, bounded, with the options the check line hands it (none at all
 * where `options` is null), in the run `wf`; its exit and streams.
 */
function run(env: NodeJS.ProcessEnv, args: string[], wf = 'read-the-stats-ab12', kept = '', options: string[] | null = null) {
  const cwd = path.dirname(env.HOME!);
  const given = options ?? ['--sign-runs', '3', '--skill-window-days', '30', '--kept', kept];
  const ran = spawnSync(process.execPath, [SCRIPT, 'check', ...args, ...given], {
    cwd,
    env: { ...env, WF_WORKSPACE: cwd, WF_RUN: wf },
    encoding: 'utf8',
    timeout: 120_000,
  });
  return { code: ran.status, out: ran.stdout, err: ran.stderr };
}

/** Plants a card file in the inbox of `root`, as a person drops one there, in the factory acme. */
function plant(root: string, name: string, body: string) {
  fs.mkdirSync(path.join(root, 'inbox'), { recursive: true });
  fs.writeFileSync(path.join(root, 'inbox', `${name}.md`), body);
}

/** Runs the check on `closeout` and holds it refused, naming `names` where given, with the inbox as it was. */
function refused(root: string, ran: ReturnType<typeof run>, before: Record<string, string>, names?: string) {
  assert.equal(ran.code, 1, `${ran.out}${ran.err}`);
  assert.doesNotMatch(ran.err, /^\s+at /m, 'a refusal, not a crash');
  if (names) assert.ok(ran.err.includes(names), `it names ${names}: ${ran.err}`);
  assert.deepEqual(inbox(root), before, 'the inbox is as it was');
}

test('a closeout fit to file passes the check, which files nothing and starts nothing', async (t) => {
  const { env, root, wf } = await reviewRun(t);
  const first = card('Allow reviewer the log it reads');
  const second = card('Send implementer’s reads to Grep', { name: 'implementer-grep' });
  const runsBefore = runFolderNames(root);
  const ran = run(env, [closeoutFile([first, second])], wf);
  assert.equal(ran.code, 0, ran.err);
  assert.deepEqual(inbox(root), {}, 'the check files no card');
  assert.deepEqual(runFolderNames(root), runsBefore, 'the check starts no run');
});

test('a closeout with no card passes', async (t) => {
  const { env, wf } = await reviewRun(t);
  const ran = run(env, [closeoutFile([])], wf);
  assert.equal(ran.code, 0, ran.err);
});

test('REFUSED: a title the factory’s inbox already has, in other case and spacing, is sent back to the reviewer', async (t) => {
  const { env, root, wf } = await reviewRun(t);
  plant(root, 'allow-reviewer-the-log-k2q9', `---\nfactory: acme\n---\n#  ALLOW reviewer   the Log it reads\n\nfiled by hand\n`);
  const before = inbox(root);
  refused(root, run(env, [closeoutFile([card('Allow reviewer the log it reads'), card('Keep git push refused')])], wf), before);
});

test('REFUSED: an inbox card whose file starts with a byte order mark still reads its title', async (t) => {
  const { env, root, wf } = await reviewRun(t);
  const bom = String.fromCharCode(0xfeff);
  plant(root, 'keep-git-push-refu-b0m1', `${bom}---\nfactory: acme\n---\nKeep git push refused\n`);
  const before = inbox(root);
  refused(root, run(env, [closeoutFile([card('Keep git push refused')])], wf), before);
});

test('a title another factory’s inbox has is no refusal', async (t) => {
  const { env, root, wf } = await reviewRun(t);
  plant(root, 'keep-git-push-refu-p1p0', `---\nfactory: mill\n---\nKeep git push refused\n`);
  assert.equal(run(env, [closeoutFile([card('Keep git push refused')])], wf).code, 0);
  assert.equal(Object.keys(inbox(root)).length, 1);
});

test('REFUSED: a card with no correction, and a correction with no card', async (t) => {
  const { env, root, wf } = await reviewRun(t);
  const before = inbox(root);
  const a = card('A ready card');
  const b = card('Another ready card');
  refused(root, run(env, [closeoutFile([a, b], { corrections: [correction(a)] })], wf), before, b.name);
  refused(
    root,
    run(env, [closeoutFile([a], { corrections: [correction(a), correction({ name: 'no-such-card' })] })], wf),
    before,
    'no-such-card',
  );
  refused(root, run(env, [closeoutFile([a], { corrections: [correction(a), correction(a)] })], wf), before, a.name);
});

test('REFUSED: a card whose body has no title, or whose name is no short lowercase word', async (t) => {
  const { env, root, wf } = await reviewRun(t);
  const before = inbox(root);
  refused(root, run(env, [closeoutFile([card('A ready card'), card('x', { name: 'empty', body: '  \n' })])], wf), before, 'empty');
  refused(root, run(env, [closeoutFile([card('A ready card', { name: 'Not A Word' })])], wf), before);
  refused(root, run(env, [closeoutFile([card('A ready card', { name: 'a'.repeat(41) })])], wf), before);
});

test('REFUSED: two cards with the same name, or the same title in other case and spacing', async (t) => {
  const { env, root, wf } = await reviewRun(t);
  const before = inbox(root);
  refused(root, run(env, [closeoutFile([card('Keep git push refused'), card('keep  GIT push refused', { name: 'other' })])], wf), before);
  refused(
    root,
    run(env, [closeoutFile([card('Keep git push refused'), card('Another card')].map((c) => ({ ...c, name: 'same' })))], wf),
    before,
  );
});

test('REFUSED: a card of a kind that is none the stats review files', async (t) => {
  const { env, root, wf } = await reviewRun(t);
  const before = inbox(root);
  const bad = card('Deny reviewer the push');
  const ran = run(
    env,
    [closeoutFile([card('A ready card'), bad], { corrections: [correction(card('A ready card')), correction(bad, { kind: 'deny' })] })],
    '',
    wf,
  );
  refused(root, ran, before);
  for (const kind of ['fence', 'body', 'skill', 'on-purpose', 'new-skill', 'retire-skill'])
    assert.ok(ran.err.includes(kind), `it names the kind ${kind}`);
});

test('REFUSED: a period compared with that is not as long as the period read, or does not end the day before it', async (t) => {
  const { env, root, wf } = await reviewRun(t);
  const before = inbox(root);
  const items = [card('Keep git push refused')];
  refused(root, run(env, [closeoutFile(items, { against: { from: '2026-09-02', to: '2026-09-14' } })], wf), before);
  refused(root, run(env, [closeoutFile(items, { against: { from: '2026-08-31', to: '2026-09-13' } })], wf), before, '2026-09-14');
  refused(root, run(env, [closeoutFile(items, { period: { from: '2026-09-28', to: '2026-09-15' } })], wf), before);
});

test('REFUSED: no closeout, or one that is not there', async (t) => {
  const { env, root, wf } = await reviewRun(t);
  const before = inbox(root);
  refused(root, run(env, [''], wf), before, 'WF_CLOSEOUT');
  refused(root, run(env, [path.join(root, 'gone.json')], wf), before, path.join(root, 'gone.json'));
});

test('REFUSED: a first word that is not check', async (t) => {
  const { env, wf } = await reviewRun(t);
  const cwd = path.dirname(env.HOME!);
  const ran = spawnSync(process.execPath, [SCRIPT, closeoutFile([card('A ready card')]), '--sign-runs', '3'], {
    cwd,
    env: { ...env, WF_WORKSPACE: cwd, WF_RUN: wf },
    encoding: 'utf8',
    timeout: 120_000,
  });
  assert.equal(ran.status, 1);
});

const LABELS = { requiredLabels: ['area', 'work'], labelValues: { work: ['fix', 'docs'] } };

test('in a factory that sets no label settings, with no repository, a card with no labels passes and a labelled one is refused', async (t) => {
  const { env, root, wf } = await reviewRun(t, { factory: BARE });
  const before = inbox(root);
  assert.equal(run(env, [closeoutFile([card('A ready card')])], wf).code, 0);
  refused(root, run(env, [closeoutFile([card('A card', { labels: ['work=fix'] })])], wf), before, 'bare');
});

test('under the factory’s own label settings, a card that gives every required key and a value it names passes', async (t) => {
  const { env, wf } = await reviewRun(t, { labels: LABELS });
  const ours = card('Allow reviewer the log it reads', { labels: ['work=fix', 'area=agents'] });
  assert.equal(run(env, [closeoutFile([ours])], wf).code, 0);
});

test('REFUSED: under the settings, a value the factory does not name, a key it does not, or a key it requires left out, not even beside a good card', async (t) => {
  const { env, root, wf } = await reviewRun(t, { labels: LABELS });
  const before = inbox(root);
  const ready = card('A ready card', { labels: ['work=fix', 'area=agents'] });
  for (const labels of [['work=feature', 'area=agents'], ['work=fix'], ['work=fix', 'area=agents', 'size=big']]) {
    const bad = card('A card the factory does not take', { labels });
    refused(root, run(env, [closeoutFile([ready, bad])], wf), before, '#2');
  }
});

test('REFUSED: a label not spelled key=value, or a key twice, with settings or without', async (t) => {
  const withSettings = await reviewRun(t, { labels: LABELS });
  const before = inbox(withSettings.root);
  for (const labels of [
    ['work=fix', 'area=agents', 'loose'],
    ['work=fix', 'work=docs', 'area=agents'],
  ]) {
    refused(withSettings.root, run(withSettings.env, [closeoutFile([card('A card', { labels })])], withSettings.wf), before);
  }
});

test('REFUSED: a check line that hands no options, or a flag with a word that is no number', async (t) => {
  const { env, root, wf } = await reviewRun(t);
  const before = inbox(root);
  const closeout = closeoutFile([card('A ready card')]);
  refused(root, run(env, [closeout], wf, '', []), before);
  refused(root, run(env, [closeout], wf, '', ['--sign-runs', 'many', '--skill-window-days', '30', '--kept', '']), before, '--sign-runs');
});

/** A step's row of the stats, as `nemia stats --json` serves it, with `over` written over it. */
const stepStats = (step: string, over: Record<string, unknown> = {}) => ({
  step,
  denials: [],
  skills: [],
  listing: { tokens: 0, unread: 0, budget: null },
  ...over,
});

/** The stats `nemia stats` answers, written to a scratch file: `env` with the file named. */
function withStats(env: NodeJS.ProcessEnv, all: Record<string, unknown>) {
  const file = path.join(scratch('nemia-stats review-stats-'), 'stats.json');
  fs.writeFileSync(file, JSON.stringify({ all }));
  return { ...env, NEMIA_STATS_FIXTURE: file };
}

/** A skill card the reviewer proposes: the item and its correction, which carries `skill`. */
const skillCard = (title: string, kind: 'new-skill' | 'retire-skill', skill: Record<string, unknown>) => {
  const item = card(title);
  return {
    item,
    correction: correction(item, {
      kind,
      skill: { name: 'react-aria', where: '', load: '', covers: [], steps: [], retires: '', written: 'vendored', signs: [], ...skill },
    }),
  };
};

const NEW = {
  name: 'write-the-spec',
  where: 'home',
  load: 'Load it before you write a spec.',
  covers: ['the spec layout'],
  steps: ['design'],
  written: '',
  signs: [{ kind: 'worked-out', step: 'design', key: 'spec-layout' }],
};

/** A closeout holding `skills` beside `items`, each with its correction. */
const withSkills = (items: Array<{ name: string }>, skills: Array<ReturnType<typeof skillCard>>) =>
  closeoutFile([...items, ...skills.map((s) => s.item)], {
    corrections: [...items.map((item) => correction(item)), ...skills.map((s) => s.correction)],
  });

test('a retire card for a skill offered and loaded by no step passes', async (t) => {
  const { env, wf } = await reviewRun(t);
  const stats = withStats(env, { steps: [stepStats('implement', { skills: [{ skill: 'react-aria', count: 0, offered: 4 }] })] });
  const ran = run(stats, [withSkills([], [skillCard('Retire react-aria', 'retire-skill', {})])], wf);
  assert.equal(ran.code, 0, ran.err);
});

test('REFUSED: a retire card for a kept skill, a loaded one or one offered to none, not even beside a good card', async (t) => {
  const { env, root, wf } = await reviewRun(t);
  const before = inbox(root);
  const offered = withStats(env, { steps: [stepStats('implement', { skills: [{ skill: 'react-aria', count: 0, offered: 4 }] })] });
  const ready = skillCard('Retire react-aria', 'retire-skill', {});
  refused(root, run(offered, [withSkills([], [ready])], wf, 'react-aria'), before);
  const loaded = withStats(env, { steps: [stepStats('implement', { skills: [{ skill: 'react-aria', count: 2, offered: 4 }] })] });
  refused(root, run(loaded, [withSkills([], [ready])], wf), before);
  const unoffered = withStats(env, { steps: [stepStats('implement')] });
  refused(root, run(unoffered, [withSkills([card('A ready card')], [ready])], wf), before);
});

test('a new-skill card on a sign that came back in three runs passes', async (t) => {
  const { env, wf } = await reviewRun(t);
  const stats = withStats(env, {
    steps: [stepStats('design')],
    tallies: [{ step: 'design', tally: 'workedOut.topic=spec-layout', total: { sum: 4, tries: 4, runs: 3 } }],
  });
  const ran = run(stats, [withSkills([], [skillCard('Write the spec skill', 'new-skill', NEW)])], wf);
  assert.equal(ran.code, 0, ran.err);
});

test('REFUSED: a new-skill card on a sign seen in too few runs, or none the stats hold', async (t) => {
  const { env, root, wf } = await reviewRun(t);
  const before = inbox(root);
  const thin = withStats(env, {
    steps: [stepStats('design')],
    tallies: [{ step: 'design', tally: 'workedOut.topic=spec-layout', total: { sum: 2, tries: 2, runs: 2 } }],
  });
  const closeout = withSkills([], [skillCard('Write the spec skill', 'new-skill', NEW)]);
  refused(root, run(thin, [closeout], wf), before);
  refused(root, run(withStats(env, { steps: [stepStats('design')] }), [closeout], wf), before);
});

test('REFUSED: a skill window of the wrong length, or not ending on the period', async (t) => {
  const { env, root, wf } = await reviewRun(t);
  const before = inbox(root);
  const items = [card('Keep git push refused')];
  refused(root, run(env, [closeoutFile(items, { skillWindow: { from: '2026-09-01', to: '2026-09-28' } })], wf), before);
  refused(root, run(env, [closeoutFile(items, { skillWindow: { from: '2026-08-29', to: '2026-09-27' } })], wf), before);
});
