/**
 * sdlc's janitor's filing script (`workflows/janitor/cards.ts`), driven as Argus's check and the janitor's `file-cards` node drive it:
 * `node cards.ts check|file <closeout>` (a bare `node cards.ts <closeout>` read as `file`), with a scratch store as `WF_ROOT`, a bounded
 * subprocess, and `nemia` on the PATH as a factory has it: the client (`apps/cli`), asking the api served on the scratch store, in whose
 * factories each card is filed, since the subject is the card really filed in the inbox. It files each card through `nemia inbox add`,
 * ready to start, never a card whose title the inbox already has, and starts nothing; `check` files none. Each refusal has a fixture that
 * breaks its rule, and files nothing at all. A refusal is held by its exit and by what it filed, never by its words.
 */
import { keysUnder, runFolderNames } from 'agent-orchestrator/testing';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { SDLC } from './template.ts';
import { inbox, janitorRun, world } from './janitor-world.ts';

const SCRIPT = path.join(SDLC, 'workflows', 'janitor', 'cards.ts');

/** A card as Argus's closeout declares it, ready to start, with `over` written over its fields. */
const card = (title: string, over: Record<string, unknown> = {}) => ({
  title,
  kind: 'fence',
  correction: 'Allow Bash(git log:*) in agora',
  evidence: 'review: 12 refused calls of Bash(git log) against 3',
  agent: 'agora',
  factory: 'acme',
  workflow: 'build',
  labels: [] as string[],
  ...over,
});

const PERIOD = {
  period: { from: '2026-09-15', to: '2026-09-28' },
  against: { from: '2026-09-01', to: '2026-09-14' },
  skillWindow: { from: '2026-08-30', to: '2026-09-28' },
};

/** A closeout as the check is handed it (`WF_CLOSEOUT`), written to a scratch file: its path. */
function closeoutFile(fields: Record<string, unknown>) {
  const file = path.join(scratch('nemia-janitor-closeout-'), 'closeout.json');
  fs.writeFileSync(file, JSON.stringify({ outcome: 'done', summary: 's', artifacts: [], report: '# r', ...PERIOD, ...fields }));
  return file;
}

/**
 * Run the script over the closeout `args` names in the world `env`, bounded, with the label rules `rules` as the check line hands them
 * (no `--labels` at all where null), in the run `wf`; its exit and streams.
 */
function run(env: NodeJS.ProcessEnv, args: string[], rules: string | null = '', wf = 'read-the-stats-ab12', kept = '') {
  const tmp = scratch('nemia-janitor-tmp-');
  const cwd = path.dirname(env.HOME!);
  const options = ['--sign-runs', '3', '--skill-window-days', '30', '--kept', kept];
  const ran = spawnSync(process.execPath, [SCRIPT, ...args, ...(rules === null ? [] : ['--labels', rules, ...options])], {
    cwd,
    env: { ...env, WF_WORKSPACE: cwd, WF_RUN: wf, TMPDIR: tmp },
    encoding: 'utf8',
    timeout: 120_000,
  });
  assert.deepEqual(
    fs.readdirSync(tmp).filter((f) => f.startsWith('nemia-janitor-')),
    [],
    'the cards written for nemia inbox add are gone',
  );
  return { code: ran.status, out: ran.stdout, err: ran.stderr };
}

test('each card is filed through nemia inbox add, ready to start, with its numbers, and nothing is started or queued', async (t) => {
  const { env, root } = await world(t);
  const first = card('Allow agora the log it reads');
  const second = card('Send seldon’s reads to Grep', { kind: 'skill', agent: 'seldon', factory: 'pipao', workflow: 'intake' });
  const ran = run(env, [closeoutFile({ cards: [first, second] })]);
  assert.equal(ran.code, 0, ran.err);
  const cards = Object.values(inbox(root));
  assert.equal(cards.length, 2);
  for (const [given, text] of [first, second].map((c) => [c, cards.find((t) => t.includes(c.title))] as const)) {
    assert.ok(text, `${given.title} is filed`);
    assert.doesNotMatch(text, /^repo:/m, 'a card names no repository');
    assert.match(text, new RegExp(`^workflow: ${given.workflow}$`, 'm'));
    assert.match(text, new RegExp(`^factory: ${given.factory}$`, 'm'));
    assert.match(text, /^---\n[\s\S]*?\n---\n/);
    assert.equal(
      text
        .replace(/^---\n[\s\S]*?\n---\n/, '')
        .trim()
        .split('\n')[0],
      given.title,
      'its first line is its title',
    );
    assert.ok(text.includes(given.correction) && text.includes(`(${given.kind})`), 'the correction and its kind');
    assert.ok(text.includes(given.evidence) && text.includes('2026-09-15 to 2026-09-28') && text.includes('2026-09-01 to 2026-09-14'));
    assert.ok(text.includes('read-the-stats-ab12'), 'the run that filed it');
    assert.doesNotMatch(text, /^queued:/m);
  }
  assert.ok(ran.out.includes('Allow agora the log it reads'), ran.out);
  assert.deepEqual([...runFolderNames(root), ...keysUnder(root, '/registry/runs/')], [], 'no run started');
});

test("Argus's check, cards.ts check, files nothing; the command node after it, cards.ts file, files what it passed", async (t) => {
  const { env, root } = await world(t);
  const closeout = closeoutFile({ cards: [card('Allow agora the log it reads')] });
  const checked = run(env, ['check', closeout]);
  assert.equal(checked.code, 0, checked.err);
  assert.deepEqual(inbox(root), {}, 'the check files no card');
  const filed = run(env, ['file', closeout]);
  assert.equal(filed.code, 0, filed.err);
  assert.equal(Object.keys(inbox(root)).length, 1, 'the filing files it');
});

test('REFUSED: cards.ts check refuses a closeout the filing would refuse, by the same exit', async (t) => {
  const { env, root } = await world(t);
  const ran = run(env, ['check', closeoutFile({ cards: [card('A card half said', { factory: ' ' })] })]);
  assert.equal(ran.code, 1);
  assert.deepEqual(inbox(root), {});
});

test('REFUSED: a card whose title the inbox has, in other case and spacing, is not filed again, and a second check files nothing', async (t) => {
  const { env, root } = await world(t);
  fs.mkdirSync(path.join(root, 'inbox'), { recursive: true });
  fs.writeFileSync(
    path.join(root, 'inbox', 'allow-agora-the-log-k2q9.md'),
    `---\nfactory: acme\n---\n#  ALLOW agora   the Log it reads\n\nfiled by hand\n`,
  );
  const closeout = closeoutFile({ cards: [card('Allow agora the log it reads'), card('Keep git push refused')] });
  const ran = run(env, [closeout]);
  assert.equal(ran.code, 0, ran.err);
  assert.equal(Object.keys(inbox(root)).length, 2, 'only the new card is filed');
  const before = inbox(root);
  const again = run(env, [closeout]);
  assert.equal(again.code, 0, again.err);
  assert.deepEqual(inbox(root), before, 'the check run again files nothing');
});

for (const key of ['factory', 'workflow'])
  test(`REFUSED: a card with no ${key} is not ready to start, and nothing is filed, not even the card beside it`, async (t) => {
    const { env, root } = await world(t);
    const ran = run(env, [closeoutFile({ cards: [card('A ready card'), card('A card half said', { [key]: ' ' })] })]);
    assert.equal(ran.code, 1);
    assert.ok(ran.err.includes(key), 'it names the field');
    assert.deepEqual(inbox(root), {});
  });

test('REFUSED: a card whose title is more than one line, or empty, files nothing, not even the card beside it', async (t) => {
  const { env, root } = await world(t);
  const twoLines = run(env, [closeoutFile({ cards: [card('A ready card'), card('Allow agora\nthe log it reads')] })]);
  assert.equal(twoLines.code, 1);
  assert.ok(twoLines.err.includes('#2'), 'it names the card');
  const empty = run(env, [closeoutFile({ cards: [card('A ready card'), card('  ')] })]);
  assert.equal(empty.code, 1);
  assert.deepEqual(inbox(root), {});
});

test('REFUSED: a card of a kind that is none the janitor files files nothing, not even the card beside it', async (t) => {
  const { env, root } = await world(t);
  const ran = run(env, [closeoutFile({ cards: [card('A ready card'), card('Deny agora the push', { kind: 'deny' })] })]);
  assert.equal(ran.code, 1);
  for (const kind of ['fence', 'body', 'skill', 'on-purpose', 'new-skill', 'retire-skill'])
    assert.ok(ran.err.includes(kind), `it names the kind ${kind}`);
  assert.deepEqual(inbox(root), {});
});

test('REFUSED: an inbox card whose file starts with a byte order mark still reads its title, so it is not filed again', async (t) => {
  const { env, root } = await world(t);
  fs.mkdirSync(path.join(root, 'inbox'), { recursive: true });
  const bom = String.fromCharCode(0xfeff);
  fs.writeFileSync(path.join(root, 'inbox', 'keep-git-push-refu-b0m1.md'), `${bom}---\nfactory: acme\n---\nKeep git push refused\n`);
  const ran = run(env, [closeoutFile({ cards: [card('Keep git push refused')] })]);
  assert.equal(ran.code, 0, ran.err);
  assert.deepEqual(Object.keys(inbox(root)), ['keep-git-push-refu-b0m1.md']);
});

test('REFUSED: a card nemia inbox add refuses fails the check, and the cards before it stay filed for the next check', async (t) => {
  const { env, root } = await world(t);
  const ran = run(env, [closeoutFile({ cards: [card('A ready card'), card('A card on a workflow path', { workflow: 'flows/build' })] })]);
  assert.equal(ran.code, 1);
  assert.ok(ran.err.includes('#2'), 'it names the card');
  assert.deepEqual(
    Object.values(inbox(root)).map((text) => text.includes('A ready card')),
    [true],
  );
});

test('REFUSED: two cards with the same title, in other case and spacing, file nothing', async (t) => {
  const { env, root } = await world(t);
  const ran = run(env, [closeoutFile({ cards: [card('Keep git push refused'), card('keep  GIT push refused')] })]);
  assert.equal(ran.code, 1);
  assert.deepEqual(inbox(root), {});
});

test('REFUSED: a period compared with that is not as long as the period read, or does not end the day before it, files nothing', async (t) => {
  const { env, root } = await world(t);
  const cards = [card('Keep git push refused')];
  const shorter = run(env, [closeoutFile({ cards, against: { from: '2026-09-02', to: '2026-09-14' } })]);
  assert.equal(shorter.code, 1);
  const apart = run(env, [closeoutFile({ cards, against: { from: '2026-08-31', to: '2026-09-13' } })]);
  assert.equal(apart.code, 1);
  assert.ok(apart.err.includes('2026-09-14'), 'it names the day it should end');
  const backwards = run(env, [closeoutFile({ cards, period: { from: '2026-09-28', to: '2026-09-15' } })]);
  assert.equal(backwards.code, 1);
  assert.deepEqual(inbox(root), {});
});

test('REFUSED: no closeout, or one that is not there, files nothing and names it', async (t) => {
  const { env, root } = await world(t);
  const none = run(env, ['']);
  assert.equal(none.code, 1);
  assert.ok(none.err.includes('WF_CLOSEOUT'), 'it names where the closeout comes from');
  const gone = run(env, [path.join(root, 'gone.json')]);
  assert.equal(gone.code, 1);
  assert.ok(gone.err.includes(path.join(root, 'gone.json')), gone.err);
  assert.deepEqual(inbox(root), {});
});

const RULES = 'work=fix:fix work=docs:docs';

/** A filed card's frontmatter, between its two `---` lines. */
const frontmatter = (text: string) => /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? '';

test('under the factory’s label rules, a card of its factory is filed with its labels, and one of another factory with none', async (t) => {
  const { env, root, wf } = await janitorRun(t);
  const ours = card('Allow agora the log it reads', { labels: ['work=fix', 'area=agents'] });
  const theirs = card('Send seldon’s reads to Grep', { factory: 'pipao', workflow: 'intake', labels: ['work=fix'] });
  const ran = run(env, [closeoutFile({ cards: [ours, theirs] })], RULES, wf);
  assert.equal(ran.code, 0, ran.err);
  const cards = Object.values(inbox(root));
  const filed = cards.find((text) => text.includes(ours.title));
  assert.ok(filed, 'the card of the run’s factory is filed');
  const front = frontmatter(filed);
  assert.match(front, /^labels:/m, filed);
  assert.match(front, /work: fix/, filed);
  assert.match(front, /area: agents/, filed);
  const other = cards.find((text) => text.includes(theirs.title));
  assert.ok(other, 'the card of another factory is filed');
  assert.doesNotMatch(frontmatter(other), /^labels:/m, 'with no labels');
  assert.ok(ran.out.includes('pipao'), 'its line says why it carries none');
});

test('where the factory names no label rules, a card is filed with no labels', async (t) => {
  const { env, root } = await world(t);
  const ran = run(env, [closeoutFile({ cards: [card('Allow agora the log it reads', { labels: ['work=fix'] })] })]);
  assert.equal(ran.code, 0, ran.err);
  const [filed] = Object.values(inbox(root));
  assert.ok(filed);
  assert.doesNotMatch(frontmatter(filed), /^labels:/m, filed);
});

test('REFUSED: under rules, a card whose labels no rule reads files nothing, not even the card beside it', async (t) => {
  const { env, root, wf } = await janitorRun(t);
  const ready = card('A ready card', { labels: ['work=fix'] });
  const unread = card('A card no rule reads', { labels: ['area=agents'] });
  const ran = run(env, [closeoutFile({ cards: [ready, unread] })], RULES, wf);
  assert.equal(ran.code, 1);
  assert.ok(ran.err.includes('#2'), 'it names the card');
  assert.deepEqual(inbox(root), {});
});

test('REFUSED: a check line that hands no label rules, or a rule that is not one, files nothing', async (t) => {
  const { env, root } = await world(t);
  const closeout = closeoutFile({ cards: [card('A ready card')] });
  assert.equal(run(env, [closeout], null).code, 1);
  const bad = run(env, [closeout], 'work=fix');
  assert.equal(bad.code, 1);
  assert.ok(bad.err.includes('work=fix'), 'it names the rule');
  assert.deepEqual(inbox(root), {});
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
  const file = path.join(scratch('nemia-janitor-stats-'), 'stats.json');
  fs.writeFileSync(file, JSON.stringify({ all }));
  return { ...env, NEMIA_STATS_FIXTURE: file };
}

/** A card that suggests a skill, as Argus's closeout declares it. */
const skillCard = (title: string, kind: 'new-skill' | 'retire-skill', skill: Record<string, unknown>) =>
  card(title, {
    kind,
    skill: { name: 'react-aria', where: '', load: '', covers: [], steps: [], retires: '', written: 'vendored', signs: [], ...skill },
  });

const NEW = {
  name: 'write-the-spec',
  where: 'home',
  load: 'Load it before you write a spec.',
  covers: ['the spec layout'],
  steps: ['design'],
  written: '',
  signs: [{ kind: 'worked-out', step: 'design', key: 'spec-layout' }],
};

test('a retire card for a skill offered and loaded by no step is filed with the skill block, and a vendored one is only taken off offer', async (t) => {
  const { env, root } = await world(t);
  const stats = withStats(env, { steps: [stepStats('implement', { skills: [{ skill: 'react-aria', count: 0, offered: 4 }] })] });
  const ran = run(stats, [closeoutFile({ cards: [skillCard('Retire react-aria', 'retire-skill', {})] })]);
  assert.equal(ran.code, 0, ran.err);
  const [filed] = Object.values(inbox(root));
  assert.ok(filed?.includes('Take it off offer; do not change its text.'), filed);
  assert.ok(filed?.includes('keptSkills'), 'it says how to keep the skill');
});

test('REFUSED: a retire card for a kept skill, a loaded one or one offered to none files nothing, not even the card beside it', async (t) => {
  const { env, root } = await world(t);
  const offered = withStats(env, { steps: [stepStats('implement', { skills: [{ skill: 'react-aria', count: 0, offered: 4 }] })] });
  const ready = skillCard('Retire react-aria', 'retire-skill', {});
  assert.equal(run(offered, [closeoutFile({ cards: [ready] })], '', 'read-the-stats-ab12', 'react-aria').code, 1, 'kept');
  const loaded = withStats(env, { steps: [stepStats('implement', { skills: [{ skill: 'react-aria', count: 2, offered: 4 }] })] });
  assert.equal(run(loaded, [closeoutFile({ cards: [ready] })]).code, 1, 'loaded');
  const unoffered = withStats(env, { steps: [stepStats('implement')] });
  assert.equal(run(unoffered, [closeoutFile({ cards: [card('A ready card'), ready] })]).code, 1, 'offered to none');
  assert.deepEqual(inbox(root), {});
});

test('a new-skill card on a sign that came back in three runs is filed with the skill, when to load it and its signs', async (t) => {
  const { env, root } = await world(t);
  const stats = withStats(env, {
    steps: [stepStats('design')],
    tallies: [{ step: 'design', tally: 'workedOut.topic=spec-layout', total: { sum: 4, tries: 4, runs: 3 } }],
  });
  const ran = run(stats, [closeoutFile({ cards: [skillCard('Write the spec skill', 'new-skill', NEW)] })]);
  assert.equal(ran.code, 0, ran.err);
  const [filed] = Object.values(inbox(root));
  assert.ok(filed?.includes('Load it when: Load it before you write a spec.') && filed.includes('spec-layout'), filed);
});

test('REFUSED: a new-skill card on a sign seen in too few runs, or none the stats hold, files nothing', async (t) => {
  const { env, root } = await world(t);
  const thin = withStats(env, {
    steps: [stepStats('design')],
    tallies: [{ step: 'design', tally: 'workedOut.topic=spec-layout', total: { sum: 2, tries: 2, runs: 2 } }],
  });
  const closeout = closeoutFile({ cards: [skillCard('Write the spec skill', 'new-skill', NEW)] });
  assert.equal(run(thin, [closeout]).code, 1, 'thin');
  assert.equal(run(withStats(env, { steps: [stepStats('design')] }), [closeout]).code, 1, 'unseen');
  assert.deepEqual(inbox(root), {});
});

test('REFUSED: a skill window of the wrong length, or not ending on the period, files nothing', async (t) => {
  const { env, root } = await world(t);
  const cards = [card('Keep git push refused')];
  assert.equal(run(env, [closeoutFile({ cards, skillWindow: { from: '2026-09-01', to: '2026-09-28' } })]).code, 1, 'length');
  assert.equal(run(env, [closeoutFile({ cards, skillWindow: { from: '2026-08-29', to: '2026-09-27' } })]).code, 1, 'end');
  assert.deepEqual(inbox(root), {});
});
