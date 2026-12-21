/**
 * the stats review's groom (`workflows/stats review/groom.ts`), driven as the reviewer's check drives it: `node groom.ts <closeout>`, in
 * the served
 * world `stats-review-cards.boundary.test.ts` checks in (`stats-review-world.ts`), with a scratch git repository as `WF_WORKSPACE` whose
 * `main` is the base
 * (`WF_BASE_REF`) and a scratch `WF_ARTIFACTS`. The subject is the card really served, at the version it stands at: the check holds
 * the reviewer's `delete` and `patch` changes to his verdicts, writes the report alone, changes no card, and each refusal writes nothing.
 * A refusal is held by its exit and by
 * what it wrote, never by its words.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { BARE, inbox, reviewRun as groomWorld, SCRIPTS, typed } from './stats-review-world.ts';

type Card = { metadata: { resourceVersion: string } };

const SCRIPT = path.join(SCRIPTS, 'groom.ts');

const PERIOD = { period: { from: '2026-09-15', to: '2026-09-28' }, against: { from: '2026-09-01', to: '2026-09-14' } };

/** A day well before the period, when the planted cards were filed. */
const LONG_AGO = new Date('2026-01-05T10:00:00Z');

/**
 * Plants the card `name` in the inbox of `root` as a card file a person drops there, filed `at`, in the factory acme unless `factory` is
 * null.
 */
function plant(root: string, name: string, body: string, at = LONG_AGO, factory: string | null = 'acme') {
  const dir = path.join(root, 'inbox');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${name}.md`);
  fs.writeFileSync(file, `---\n${factory ? `factory: ${factory}\n` : ''}workflow: build\n---\n${body}`);
  fs.utimesSync(file, at, at);
  return file;
}

/** A scratch repository whose `main` holds one commit and a side branch another: the two commits. */
function repository() {
  const dir = scratch('nemia-groom-repo-');
  const git = (...args: string[]) => {
    const ran = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: dir, encoding: 'utf8', timeout: 30_000 });
    assert.equal(ran.status, 0, ran.stderr);
    return ran.stdout.trim();
  };
  git('init', '-q', '-b', 'main');
  git('commit', '-q', '--allow-empty', '-m', 'landed');
  const onBase = git('rev-parse', 'HEAD');
  git('checkout', '-q', '-b', 'side');
  git('commit', '-q', '--allow-empty', '-m', 'aside');
  const aside = git('rev-parse', 'HEAD');
  git('checkout', '-q', 'main');
  return { dir, onBase, aside };
}

/** A verdict on `card`, with `over` written over its fields. */
const verdict = (card: string, word: string, over: Record<string, unknown> = {}) => ({
  card,
  verdict: word,
  why: `why ${card}`,
  commit: '',
  by: '',
  facts: [],
  ...over,
});

/** The closeout as the reviewer signs it: the cards to file, remove and amend written as one `changes` list, each item its own action. */
function changesIn(closeout: Record<string, unknown>) {
  if ('changes' in closeout) return closeout;
  const { cards, remove, amend, ...rest } = closeout;
  const as = (action: string, items: unknown) => (Array.isArray(items) ? items.map((i) => ({ kind: 'Card', action, ...i })) : []);
  return { ...rest, changes: [...as('create', cards), ...as('delete', remove), ...as('patch', amend)] };
}

/** A closeout with `fields` over the period, written to a scratch file: its path. */
function closeoutFile(fields: Record<string, unknown>) {
  const file = path.join(scratch('nemia-groom-closeout-'), 'closeout.json');
  fs.writeFileSync(
    file,
    JSON.stringify(changesIn({ outcome: 'done', summary: 's', report: '# r', cards: [], remove: [], amend: [], ...PERIOD, ...fields })),
  );
  return file;
}

/** The script run over `args` in the world `env`, in `repo`, writing under `artifacts`, bounded. */
function run(env: NodeJS.ProcessEnv, wf: string, repo: string, artifacts: string, args: string[], over: NodeJS.ProcessEnv = {}) {
  const ran = spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd: repo,
    env: { ...env, WF_WORKSPACE: repo, WF_BASE_REF: 'main', WF_ARTIFACTS: artifacts, WF_RUN: wf, ...over },
    encoding: 'utf8',
    timeout: 120_000,
  });
  return { code: ran.status, out: ran.stdout, err: ran.stderr };
}

/** What the check wrote under `artifacts`, each file by its path from there, with its text. */
const written = (artifacts: string) =>
  Object.fromEntries(
    (fs.readdirSync(artifacts, { recursive: true }) as string[])
      .filter((f) => fs.statSync(path.join(artifacts, f)).isFile())
      .sort()
      .map((f) => [f, fs.readFileSync(path.join(artifacts, f), 'utf8')]),
  );

const STALE_BODY = 'Move the reads to src/old.ts\n\nThe verb is `wf get runs`, at line 12.\n';
const AMENDED_BODY = 'Move the reads to src/new.ts\n\nThe verb is `nemia get runs`, at line 12.';

/** The version `nemia get cards/<name>` serves the card at in the world `env`. */
const versionOf = (env: NodeJS.ProcessEnv, name: string) =>
  (JSON.parse(typed(env, ['get', `cards/${name}`, '-n', 'acme', '-o', 'json']).out) as Card).metadata.resourceVersion;

/** An item of the reviewer's `remove` list at `version`, or of his `amend` list where a `body` is given. */
const item = (name: string, version: string, body: string | null = null, labels: string[] = [], files: string[] = []) => ({
  name,
  resourceVersion: version,
  body,
  labels,
  files,
});

const FACTS = [
  { was: 'src/old.ts', now: 'src/new.ts', why: 'moved' },
  { was: '`wf get runs`', now: '`nemia get runs`', why: 'renamed' },
];

test("the groom holds the reviewer's lists to his verdicts, writes only the report, and changes no card", async (t) => {
  const { env, root, wf } = await groomWorld(t);
  const { dir: repo, onBase } = repository();
  const artifacts = scratch('nemia-groom-artifacts-');
  plant(root, 'move-the-reads-st4l', STALE_BODY);
  plant(root, 'land-the-thing-d0n3', 'Land the thing\n');
  plant(root, 'an-old-idea-r3pl', 'An old idea\n');
  plant(root, 'still-good-st4n', 'Still good\n');
  const before = inbox(root);
  const closeout = closeoutFile({
    verdicts: [
      verdict('move-the-reads-st4l', 'stale', { facts: FACTS }),
      verdict('land-the-thing-d0n3', 'done', { commit: onBase }),
      verdict('an-old-idea-r3pl', 'replaced', { by: 'the card new-idea-x1y2' }),
      verdict('still-good-st4n', 'standing'),
    ],
    remove: [
      item('land-the-thing-d0n3', versionOf(env, 'land-the-thing-d0n3')),
      item('an-old-idea-r3pl', versionOf(env, 'an-old-idea-r3pl')),
    ],
    amend: [item('move-the-reads-st4l', versionOf(env, 'move-the-reads-st4l'), `${AMENDED_BODY}\n`)],
  });

  const ran = run(env, wf, repo, artifacts, [closeout]);
  assert.equal(ran.code, 0, ran.err);
  assert.deepEqual(inbox(root), before, 'no card is changed or removed');
  const files = written(artifacts);
  assert.deepEqual(Object.keys(files), ['groom.md'], 'only the report is written');
  assert.ok(files['groom.md'].includes('still-good-st4n'), 'a standing card is reported');

  const again = run(env, wf, repo, artifacts, [closeout]);
  assert.equal(again.code, 0, again.err);
  assert.deepEqual(written(artifacts), files, 'the check run again writes the same file');
});

test('the groom reads a factory’s listing past 1 MiB, the most Node reads from a child by default', async (t) => {
  const { env, root, wf } = await groomWorld(t);
  const { dir: repo } = repository();
  const artifacts = scratch('nemia-groom-artifacts-');
  const names = ['a-long-card-l0n1', 'a-long-card-l0n2', 'a-long-card-l0n3'];
  for (const name of names) plant(root, name, `${name}\n\n${'a long body line\n'.repeat(25_000)}`);
  const ran = run(env, wf, repo, artifacts, [closeoutFile({ verdicts: names.map((name) => verdict(name, 'standing')) })]);
  assert.equal(ran.code, 0, ran.err);
  const report = fs.readFileSync(path.join(artifacts, 'groom.md'), 'utf8');
  for (const name of names) assert.ok(report.includes(name), `the report names ${name}`);
});

test('a verdict on a card no longer in play, or of another factory, is skipped; another factory’s cards and a card filed on the period’s last day may have none', async (t) => {
  const { env, root, wf } = await groomWorld(t);
  const { dir: repo } = repository();
  const artifacts = scratch('nemia-groom-artifacts-');
  plant(root, 'filed-today-n3w1', 'Filed on the last day\n', new Date('2026-09-28T12:00:00Z'));
  plant(root, 'still-good-st4n', 'Still good\n');
  plant(root, 'mill-idea-p1p0', 'Another factory’s idea\n', LONG_AGO, 'mill');
  plant(root, 'no-factory-d3f0', 'A card of no factory\n', LONG_AGO, null);
  const closeout = closeoutFile({
    verdicts: [
      verdict('gone-away-g0n3', 'replaced', { by: 'nothing' }),
      verdict('mill-idea-p1p0', 'replaced', { by: 'nothing' }),
      verdict('still-good-st4n', 'standing'),
    ],
  });
  const ran = run(env, wf, repo, artifacts, [closeout]);
  assert.equal(ran.code, 0, ran.err);
  assert.ok(ran.out.includes('gone-away-g0n3') && ran.out.includes('mill-idea-p1p0'), 'each skipped verdict is said');
  assert.deepEqual(Object.keys(written(artifacts)), ['groom.md']);
  const listed = run(env, wf, repo, scratch('nemia-groom-artifacts-'), [
    closeoutFile({ verdicts: [verdict('mill-idea-p1p0', 'replaced', { by: 'nothing' })], remove: [item('mill-idea-p1p0', '1')] }),
  ]);
  assert.equal(listed.code, 1, 'listing a card of another factory is refused');
});

test('REFUSED: a list that does not say what the verdicts say writes nothing, and changes no card', async (t) => {
  const { env, root, wf } = await groomWorld(t);
  const { dir: repo, onBase } = repository();
  plant(root, 'move-the-reads-st4l', STALE_BODY);
  plant(root, 'land-the-thing-d0n3', 'Land the thing\n');
  plant(root, 'still-good-st4n', 'Still good\n');
  const before = inbox(root);
  const v = (name: string) => versionOf(env, name);
  const verdicts = [
    verdict('move-the-reads-st4l', 'stale', { facts: FACTS }),
    verdict('land-the-thing-d0n3', 'done', { commit: onBase }),
    verdict('still-good-st4n', 'standing'),
  ];
  const removed = () => item('land-the-thing-d0n3', v('land-the-thing-d0n3'));
  const amended = (body: string | null = AMENDED_BODY) => item('move-the-reads-st4l', v('move-the-reads-st4l'), body);
  const rows: Array<{ name: string; remove: unknown; amend: unknown; names: string }> = [
    { name: 'a done card in neither list', remove: [], amend: [amended()], names: 'land-the-thing-d0n3' },
    { name: 'a stale card in neither list', remove: [removed()], amend: [], names: 'move-the-reads-st4l' },
    {
      name: 'a standing card in remove',
      remove: [removed(), item('still-good-st4n', v('still-good-st4n'))],
      amend: [amended()],
      names: 'still-good-st4n',
    },
    {
      name: 'a stale card in remove',
      remove: [removed(), item('move-the-reads-st4l', v('move-the-reads-st4l'))],
      amend: [],
      names: 'move-the-reads-st4l',
    },
    {
      name: 'a done card in amend',
      remove: [],
      amend: [item('land-the-thing-d0n3', v('land-the-thing-d0n3'), 'Land the thing'), amended()],
      names: 'land-the-thing-d0n3',
    },
    {
      name: 'a card in both lists',
      remove: [removed(), item('move-the-reads-st4l', v('move-the-reads-st4l'))],
      amend: [amended()],
      names: 'move-the-reads-st4l',
    },
    { name: 'a card twice in one list', remove: [removed(), removed()], amend: [amended()], names: 'land-the-thing-d0n3' },
    {
      name: 'an amendment that is not the facts applied',
      remove: [removed()],
      amend: [amended('Move the reads to src/new.ts\n\nThe verb is something else.')],
      names: 'move-the-reads-st4l',
    },
    {
      name: 'a card to remove that carries a body',
      remove: [item('land-the-thing-d0n3', v('land-the-thing-d0n3'), 'Land the thing')],
      amend: [amended()],
      names: 'land-the-thing-d0n3',
    },
    {
      name: 'a card to amend that carries labels',
      remove: [removed()],
      amend: [item('move-the-reads-st4l', v('move-the-reads-st4l'), AMENDED_BODY, ['work=fix'])],
      names: 'move-the-reads-st4l',
    },
    {
      name: 'a card to amend that carries files',
      remove: [removed()],
      amend: [item('move-the-reads-st4l', v('move-the-reads-st4l'), AMENDED_BODY, [], ['shot.png'])],
      names: 'move-the-reads-st4l',
    },
    {
      name: 'a card to remove that carries files',
      remove: [item('land-the-thing-d0n3', v('land-the-thing-d0n3'), null, [], ['shot.png'])],
      amend: [amended()],
      names: 'land-the-thing-d0n3',
    },
  ];
  for (const row of rows) {
    const artifacts = scratch('nemia-groom-artifacts-');
    const ran = run(env, wf, repo, artifacts, [closeoutFile({ verdicts, remove: row.remove, amend: row.amend })]);
    assert.equal(ran.code, 1, `${row.name}: ${ran.out}${ran.err}`);
    assert.doesNotMatch(ran.err, /^\s+at /m, `${row.name}: a refusal, not a crash`);
    assert.ok(ran.err.includes(row.names), `${row.name}: it names ${row.names}`);
    assert.deepEqual(written(artifacts), {}, `${row.name}: nothing is written`);
  }
  assert.deepEqual(inbox(root), before);
});

test('REFUSED: a card written after the reviewer read its version is refused, whichever act is listed', async (t) => {
  const { env, root, wf } = await groomWorld(t);
  const { dir: repo, onBase } = repository();
  plant(root, 'move-the-reads-st4l', STALE_BODY);
  plant(root, 'land-the-thing-d0n3', 'Land the thing\n');
  const read = { stale: versionOf(env, 'move-the-reads-st4l'), done: versionOf(env, 'land-the-thing-d0n3') };
  plant(root, 'move-the-reads-st4l', `${STALE_BODY}Edited by hand.\n`);
  plant(root, 'land-the-thing-d0n3', 'Land the thing, edited\n');
  const edited = inbox(root);
  const verdicts = [verdict('move-the-reads-st4l', 'stale', { facts: FACTS }), verdict('land-the-thing-d0n3', 'done', { commit: onBase })];
  const stale = item('move-the-reads-st4l', read.stale, `${AMENDED_BODY}\nEdited by hand.`);
  const gone = item('land-the-thing-d0n3', read.done);
  for (const [name, remove, amend] of [
    ['a done card', [gone], [item('move-the-reads-st4l', versionOf(env, 'move-the-reads-st4l'), `${AMENDED_BODY}\nEdited by hand.`)]],
    ['a stale card', [item('land-the-thing-d0n3', versionOf(env, 'land-the-thing-d0n3'))], [stale]],
  ] as const) {
    const artifacts = scratch('nemia-groom-artifacts-');
    const ran = run(env, wf, repo, artifacts, [closeoutFile({ verdicts, remove, amend })]);
    assert.equal(ran.code, 1, `${name}: ${ran.out}${ran.err}`);
    assert.deepEqual(written(artifacts), {}, `${name}: nothing is written`);
  }
  assert.deepEqual(inbox(root), edited);
});

test('REFUSED: each closeout that breaks a rule writes nothing, and changes no card', async (t) => {
  const { env, root, wf } = await groomWorld(t);
  const { dir: repo, onBase, aside } = repository();
  plant(root, 'move-the-reads-st4l', STALE_BODY);
  plant(root, 'land-the-thing-d0n3', 'Land the thing\n');
  const before = inbox(root);
  const stale = (facts: unknown[]) => verdict('move-the-reads-st4l', 'stale', { facts });
  const standing = verdict('move-the-reads-st4l', 'standing');
  const done = (commit: string) => verdict('land-the-thing-d0n3', 'done', { commit });
  const rows: Array<{ name: string; args?: string[]; verdicts?: unknown; over?: NodeJS.ProcessEnv; names?: string }> = [
    { name: 'a done card whose commit is on a side branch only', verdicts: [standing, done(aside)] },
    { name: 'a replaced card with nothing replacing it', verdicts: [standing, verdict('land-the-thing-d0n3', 'replaced')] },
    { name: 'a stale card with no facts', verdicts: [stale([]), done(onBase)] },
    {
      name: 'a stale card whose fact the card lacks',
      verdicts: [stale([{ was: 'src/elsewhere.ts', now: 'src/new.ts', why: 'moved' }]), done(onBase)],
      names: 'move-the-reads-st4l',
    },
    { name: 'two verdicts on one card', verdicts: [standing, done(onBase), verdict('land-the-thing-d0n3', 'standing')] },
    { name: 'a verdict word not of the four', verdicts: [standing, verdict('land-the-thing-d0n3', 'obsolete')] },
    { name: 'a card in play before the last day with no verdict', verdicts: [standing], names: 'land-the-thing-d0n3' },
    { name: 'no closeout', args: [''], names: 'WF_CLOSEOUT' },
    { name: 'no run named, so no factory', verdicts: [standing, done(onBase)], over: { WF_RUN: '' }, names: 'WF_RUN' },
    { name: 'a closeout with no verdicts list', verdicts: undefined },
  ];
  for (const row of rows) {
    const artifacts = scratch('nemia-groom-artifacts-');
    const ran = run(env, wf, repo, artifacts, row.args ?? [closeoutFile({ verdicts: row.verdicts })], row.over);
    assert.equal(ran.code, 1, `${row.name}: ${ran.out}${ran.err}`);
    assert.doesNotMatch(ran.err, /^\s+at /m, `${row.name}: a refusal, not a crash`);
    if (row.names) assert.ok(ran.err.includes(row.names), `${row.name}: it names ${row.names}`);
    assert.deepEqual(written(artifacts), {}, `${row.name}: nothing is written`);
  }
  assert.deepEqual(inbox(root), before);
});

test('a run of folders has no repository and no base, and grooms nothing: empty lists pass, and a card in a list is refused', async (t) => {
  const { env, root, wf } = await groomWorld(t, { factory: BARE });
  const { dir: repo } = repository();
  const before = inbox(root);
  const bare = { WF_BASE_REF: '' };
  const none = scratch('nemia-groom-artifacts-');
  const passed = run(env, wf, repo, none, [closeoutFile({ verdicts: [], remove: [], amend: [] })], bare);
  assert.equal(passed.code, 0, `${passed.out}${passed.err}`);
  for (const lists of [{ remove: [item('some-card', '1')] }, { amend: [item('some-card', '1', 'a body')] }]) {
    const artifacts = scratch('nemia-groom-artifacts-');
    const ran = run(env, wf, repo, artifacts, [closeoutFile({ verdicts: [], ...lists })], bare);
    assert.equal(ran.code, 1, `${ran.out}${ran.err}`);
    assert.doesNotMatch(ran.err, /^\s+at /m, 'a refusal, not a crash');
    assert.deepEqual(written(artifacts), {}, 'nothing is written');
  }
  assert.deepEqual(inbox(root), before);
});
