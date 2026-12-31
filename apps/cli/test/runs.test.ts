/**
 * The run's verbs the client holds, told as a person types them, against a store served by the api (`served.ts`) with no tick: `nemia
 * start` of a brief, a file, a plan card's file and an inbox card, each by its workflow's name, with its models, gates and inputs sent;
 * and an idea file naming its factory and a picture beside it, filed and started; then `hold` and its lift, `say` kept for a step not
 * filed, `cancel`, `rm` and `prune`, and the store's `pause`, `pause --now`, `resume` and `pause-timeout`, and `wait`; and `start` and
 * `hold` under a remote context pointed at an exposed store. Each asserts its exit code and what the store holds after it; a refusal, its
 * exit code and the command or flag it names, never its sentence.
 */
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { scratch } from 'test-kit/scratch';
import { ambient } from './ambient.ts';
import { configWritten } from '../src/context.ts';
import { type Said, servedStore, write } from './served.ts';
import { markerText, runIds, runText } from 'agent-orchestrator/testing';

const CLI = path.join(import.meta.dirname, '..', 'bin', 'nemia.ts');
const TEAM = path.join(import.meta.dirname, '..', '..', '..', 'packages', 'agent-orchestrator', 'test', 'fixtures', 'team');

/** A scratch git repository with one commit on `main`. */
function repoMade(prefix: string) {
  const repo = scratch(prefix);
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo });
  execFileSync('git', ['-c', 'user.email=t@local', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init'], { cwd: repo });
  return repo;
}

/** The factory `name` on `repo`, its tree holding the test team's `dev`, written into the store `root`. */
const factoryIn = (name: string, repo: string) => (root: string) => {
  const tree = path.join(root, 'factories', name, 'tree');
  fs.cpSync(TEAM, path.join(tree, 'workflows'), { recursive: true });
  write(
    path.join(root, 'factories', `${name}.json`),
    JSON.stringify({ volumes: [{ path: repo, readOnly: false }], template: { source: '/t/team', version: '0.1.0', params: {} } }),
  );
  write(path.join(tree, 'factory.json'), JSON.stringify({ workflows: ['dev'], hires: {} }));
};

/** The factory `acme` on `repo`. */
const acmeIn = (repo: string) => factoryIn('acme', repo);

const REPO = repoMade('nemia-runs-repo-');
/** A second repository, the factory `beta`'s: not the api's own. */
const SECOND = repoMade('nemia-runs-second-');
const store = await servedStore(
  'nemia-runs-',
  (root) => {
    acmeIn(REPO)(root);
    factoryIn('beta', SECOND)(root);
  },
  { HKB_REPO: REPO },
);
afterAll(store.stop);
const DRAFTS = scratch('nemia-runs-drafts-');

/** The run a start printed first on its first line. */
const idIn = (said: Said) => /^(\S+)\s/.exec(said.out)?.[1] ?? assert.fail(`no run id in: ${said.out}${said.err}`);

/** The run's record as the store keeps it. */
const recordOf = (root: string, id: string) =>
  JSON.parse(runText(root, id) ?? '') as {
    factory?: string;
    repo?: string;
    brief: string;
    models?: Record<string, string>;
    inputs?: string[];
    gates?: string[];
  };

/** `dev` started in `acme` with `argv` after the brief, its id. */
async function started(brief: string, ...argv: string[]) {
  const said = await store.nemia(['start', brief, '--workflows', 'dev', '--factory', 'acme', ...argv]);
  assert.equal(said.code, 0, said.err);
  return idIn(said);
}

test('nemia start of a brief in words, with --model, --gate and --input, starts the run with each, the file uploaded first', async () => {
  const notes = path.join(DRAFTS, 'notes.md');
  write(notes, 'Read me first.\n');
  const said = await store.nemia([
    'start',
    'Add a cache.',
    '--workflows',
    'dev',
    '--factory',
    'acme',
    '--model',
    'implement=sonnet',
    '--gate',
    'implement',
    '--input',
    notes,
  ]);
  assert.equal(said.code, 0, said.err);
  const id = idIn(said);
  const run = recordOf(store.root, id);
  assert.equal(run.brief, 'Add a cache.');
  assert.deepEqual(run.models, { implement: 'sonnet' });
  assert.deepEqual(run.inputs, ['notes.md']);
  assert.equal(fs.readFileSync(path.join(store.root, 'runs', id, 'inputs', 'notes.md'), 'utf8'), 'Read me first.\n');
  assert.match(said.out, /^gated at: implement/m);
});

test('an idea file naming its factory and a picture beside it, filed with no --factory, is filed in that factory with its File, and starts', async () => {
  const dir = scratch('nemia-runs-pictured-');
  const shot = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 4, 5, 6]);
  fs.writeFileSync(path.join(dir, 'shot.png'), shot);
  fs.writeFileSync(path.join(dir, 'quoted.png'), shot);
  write(path.join(dir, 'card.md'), '---\nfactory: acme\nworkflow: dev\n---\nMatch the page\n\n![it](shot.png), not `![q](quoted.png)`.\n');
  const added = await store.nemia(['inbox', 'add', path.join(dir, 'card.md')]);
  assert.equal(added.code, 0, added.err);
  const name = /^(\S+) {2}/.exec(added.out)?.[1] ?? assert.fail(`no card in: ${added.out}`);
  assert.match(added.out, /^\S+ {2}shot\.png {2}file_[0-9a-f]{32} {2}11 bytes {2}image\/png {2}in its text$/m, 'the file it carries, kept');
  assert.doesNotMatch(added.out, /quoted\.png/, 'a link quoted in code is not carried');
  const listed = await store.nemia(['inbox', 'files', name]);
  assert.equal(listed.code, 0, listed.err);
  assert.doesNotMatch(listed.out, /let go of/);
  const said = await store.nemia(['start', name]);
  assert.equal(said.code, 0, said.err);
  const id = idIn(said);
  assert.equal(recordOf(store.root, id).factory, 'acme');
  assert.deepEqual(recordOf(store.root, id).inputs, ['shot.png']);
  assert.ok(fs.readFileSync(path.join(store.root, 'runs', id, 'inputs', 'shot.png')).equals(shot), 'the picture, byte for byte');

  const elsewhere = await store.nemia(['inbox', 'add', path.join(dir, 'card.md'), '--factory', 'beta']);
  assert.equal(elsewhere.code, 2, elsewhere.err);
  assert.ok(elsewhere.err.includes('/api/namespaces/acme/cards'), elsewhere.err);
});

test('nemia start of an inbox card with three pictures of 3 MB in all uploads each, and its run holds each byte for byte', async () => {
  const pictures = ['screenshot.png', 'export-light.png', 'export-dark.png'].map((name, i) => {
    const file = path.join(DRAFTS, name);
    const bytes = Buffer.alloc(1_000_000 + i * 100_000);
    for (let at = 0; at < bytes.length; at++) bytes[at] = (at * 31 + i) % 251;
    fs.writeFileSync(file, bytes);
    return { file, name, bytes };
  });
  write(path.join(store.root, 'inbox', 'pictured-card.md'), '---\nworkflow: dev\nfactory: acme\n---\nMatch the pictures.\n');
  const said = await store.nemia(['start', 'pictured-card', ...pictures.flatMap((p) => ['--input', p.file])]);
  assert.equal(said.code, 0, said.err);
  const id = idIn(said);
  assert.deepEqual(
    recordOf(store.root, id).inputs,
    pictures.map((p) => p.name),
  );
  for (const { name, bytes } of pictures)
    assert.ok(fs.readFileSync(path.join(store.root, 'runs', id, 'inputs', name)).equals(bytes), `${name} byte for byte`);
});

test('REFUSED, exit 2, nothing sent: an --input past the cap, naming it, before any file is uploaded', async () => {
  const huge = path.join(DRAFTS, 'huge.png');
  fs.writeFileSync(huge, '');
  fs.truncateSync(huge, 64 * 1024 * 1024 + 1);
  const small = path.join(DRAFTS, 'small.png');
  fs.writeFileSync(small, 'x');
  const files = path.join(store.root, 'files');
  const keptBefore = fs.existsSync(files) ? fs.readdirSync(files, { recursive: true }).length : 0;
  const before = runIds(store.root).length;
  const said = await store.nemia(['start', 'Add a cache.', '--workflows', 'dev', '--factory', 'acme', '--input', small, '--input', huge]);
  assert.equal(said.code, 2, said.err);
  assert.match(said.err, /huge\.png/);
  assert.equal(runIds(store.root).length, before);
  assert.equal(fs.existsSync(files) ? fs.readdirSync(files, { recursive: true }).length : 0, keptBefore, 'no file was uploaded');
});

test("nemia start of a file starts its text; of a plan card's file, its body on its own workflow:", async () => {
  const brief = path.join(DRAFTS, 'brief.md');
  write(brief, 'Add a cache, from a file.\n');
  assert.equal(recordOf(store.root, await started(brief)).brief, 'Add a cache, from a file.');
  const card = path.join(DRAFTS, 'card.md');
  write(card, '---\nworkflow: dev\n---\nAdd a cache, from a card.\n');
  const said = await store.nemia(['start', card, '--factory', 'acme']);
  assert.equal(said.code, 0, said.err);
  assert.equal(recordOf(store.root, idIn(said)).brief, 'Add a cache, from a card.');
});

test('nemia start of an inbox card by its name starts its body (cards.start), and --brief in its place', async () => {
  write(path.join(store.root, 'inbox', 'cache-card.md'), '---\nworkflow: dev\nfactory: acme\n---\nAdd a cache, from the inbox\n');
  const said = await store.nemia(['start', 'cache-card', '--brief', 'Add a cache, said instead']);
  assert.equal(said.code, 0, said.err);
  assert.match(recordOf(store.root, idIn(said)).brief, /Add a cache, said instead/);
});

test('REFUSED, exit 2, nothing started: a folder, a workflow as a path, no workflow named, --brief for no card, a stray card key', async () => {
  const before = runIds(store.root).length;
  const stray = path.join(DRAFTS, 'stray.md');
  write(stray, '---\nworkflow: dev\nrepo: /elsewhere\n---\nA card of the inbox.\n');
  for (const [argv, named] of [
    [['start', DRAFTS, '--factory', 'acme'], /nemia inbox add/],
    [['start', 'Add a cache.', '--workflows', './workflows/dev', '--factory', 'acme'], /--workflows <name>/],
    [['start', 'Add a cache.', '--factory', 'acme'], /--workflows <name>/],
    [['start', 'Add a cache.', '--workflows', 'dev', '--brief', 'other words'], /--brief/],
    [['start', stray, '--factory', 'acme'], /nemia inbox add/],
    [['start', 'Add a cache.', '--workflows', 'dev', '--factory', 'acme', '--model', 'sonnet'], /--model <step>=<model>/],
  ] as const) {
    const said = await store.nemia(argv);
    assert.equal(said.code, 2, `nemia ${argv.join(' ')}: ${said.out}${said.err}`);
    assert.match(said.err, named, argv.join(' '));
  }
  assert.equal(runIds(store.root).length, before);
});

test('nemia start typed in a repository with no --repo nor --factory starts there: in the factory on it, on it', async () => {
  const sub = path.join(SECOND, 'src', 'deep');
  fs.mkdirSync(sub, { recursive: true });
  for (const here of [SECOND, sub]) {
    const said = await nemia(['start', 'Add a cache, here.', '--workflows', 'dev'], store.env, here);
    assert.equal(said.code, 0, `typed in ${here}: ${said.out}${said.err}`);
    const run = recordOf(store.root, idIn(said));
    assert.deepEqual([run.factory, run.repo], ['beta', SECOND], `typed in ${here}`);
    assert.match(said.out, new RegExp(`^factory: beta, on ${SECOND.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'));
  }
});

test('REFUSED, exit 2, nothing started: nemia start typed in a folder of no repository, naming the factory that would serve it', async () => {
  const before = runIds(store.root).length;
  const said = await nemia(['start', 'Add a cache, nowhere.', '--workflows', 'dev'], store.env, DRAFTS);
  assert.equal(said.code, 2, `${said.out}${said.err}`);
  assert.match(said.err, /nemia factory add/);
  assert.equal(runIds(store.root).length, before);
});

test('nemia hold puts a hold and --off lifts it; nemia say keeps words for a step not filed yet', async () => {
  const id = await started('Hold me.');
  const held = await store.nemia(['hold', id, '--why', 'waiting on legal']);
  assert.equal(held.code, 0, held.err);
  assert.ok(markerText(store.root, id, 'hold') !== undefined);
  assert.match(held.out, new RegExp(`nemia hold ${id} --off`));
  const lifted = await store.nemia(['hold', id, '--off']);
  assert.equal(lifted.code, 0, lifted.err);
  assert.equal(markerText(store.root, id, 'hold') !== undefined, false);
  const kept = await store.nemia(['say', id, 'implement', 'mind', 'the', 'cache']);
  assert.equal(kept.code, 0, kept.err);
  assert.ok(kept.out.includes('mind the cache'), kept.out);
});

test('nemia release lets go the runs that wait on a run, and a second release is refused', async () => {
  const id = await started('Release my waiters.');
  const released = await store.nemia(['release', id]);
  assert.equal(released.code, 0, released.err);
  assert.ok(markerText(store.root, id, 'released') !== undefined);
  assert.match(released.out, new RegExp(`^${id}  waiters released`));
  const again = await store.nemia(['release', id]);
  assert.equal(again.code, 1, `a Conflict exits 1: ${again.out}${again.err}`);
});

test('nemia assign puts a run in hand, a second refused while it stands, and --off gives it back', async () => {
  const id = await started('Assign me.');
  const held = () => JSON.parse(markerText(store.root, id, 'assignee') ?? 'null') as { name: string; forMs: number } | null;
  const put = await store.nemia(['assign', id, '--to', 'ann', '--why', 'reading it', '--for', '2h']);
  assert.equal(put.code, 0, put.err);
  assert.deepEqual([held()?.name, held()?.forMs], ['ann', 7_200_000]);
  assert.match(put.out, new RegExp(`nemia assign ${id} --off`));
  const again = await store.nemia(['assign', id]);
  assert.equal(again.code, 1, `a Conflict exits 1: ${again.out}${again.err}`);
  const back = await store.nemia(['assign', id, '--off']);
  assert.equal(back.code, 0, back.err);
  assert.equal(held(), null);
});

test('nemia cancel stops the run; nemia delete forgets it, its branches deleted, and of a run with no record, what was left under its id', async () => {
  const id = await started('Cancel me.');
  const cancelled = await store.nemia(['cancel', id]);
  assert.equal(cancelled.code, 0, cancelled.err);
  assert.ok(markerText(store.root, id, 'cancelled') !== undefined);
  const asks = path.join(store.root, 'runs', 'nobody-1');
  write(path.join(asks, 'artifacts', 'note.txt'), 'left');
  const gone = await store.nemia(['delete', 'runs', id, 'nobody-1', '--delete-branches']);
  assert.equal(gone.code, 0, `${gone.out}${gone.err}`);
  assert.match(gone.out, new RegExp(`^${id} {2}forgotten: no worktrees; removed runs/${id}, `, 'm'));
  assert.match(gone.out, /^nobody-1 {2}no such run — nothing to forget but what was left under its id: removed runs\/nobody-1\/$/m);
  assert.equal(runText(store.root, id) !== undefined, false);
  assert.equal(fs.existsSync(asks), false, 'the leftovers of a run with no record are gone');
});

test('nemia prune of a run with nothing to prune says so, and of none lists nothing to prune, exit 0; of a run not there, exit 2', async () => {
  const id = await started('Prune me.');
  assert.equal((await store.nemia(['cancel', id])).code, 0);
  const named = await store.nemia(['prune', id]);
  assert.equal(named.code, 0, `${named.out}${named.err}`);
  assert.match(named.out, new RegExp(`^${id} `, 'm'));
  const missing = await store.nemia(['prune', 'nobody-1']);
  assert.equal(missing.code, 2, `${missing.out}${missing.err}`);
  assert.match(missing.out, /^nobody-1 {2}not pruned/m);
  const every = await store.nemia(['prune']);
  assert.equal(every.code, 0, every.err);
  assert.match(every.out, /nothing to prune/);
});

test('nemia prune --strays lists the files no run names that wait on a person, and removes them on --yes, a git checkout left', async () => {
  const none = await store.nemia(['prune', '--strays']);
  assert.equal(none.code, 0, `${none.out}${none.err}`);
  assert.match(none.out, /nothing to prune/);
  const [folder, checkout] = [path.join(store.root, 'runs', 'r-newer'), path.join(store.root, 'worktrees', 'r-newer')];
  write(path.join(folder, 'artifacts', 'make', 'a.md'), 'left');
  write(path.join(checkout, 'run', '.git'), 'gitdir: elsewhere');
  const db = new DatabaseSync(path.join(store.root, 'db', 'state.db'));
  const found = db.prepare('INSERT INTO strays (kind, name, found_ms, size, waits) VALUES (?, ?, ?, 4, ?)');
  for (const kind of ['run-folder', 'run-worktrees']) found.run(kind, 'r-newer', 0, 1);
  const closeout = path.join(store.root, 'checks', 'ae_dated.closeout.json');
  write(closeout, '{}');
  found.run('check-closeout', 'ae_dated', Date.parse('2099-01-01T00:00:00.000Z'), 0);
  db.close();

  const listed = await store.nemia(['prune', '--strays']);
  assert.equal(listed.code, 0, `${listed.out}${listed.err}`);
  assert.match(listed.out, /^runs\/r-newer {2}4 B$/m);
  assert.match(listed.out, /^worktrees\/r-newer .*git repository/m);
  assert.match(listed.out, /^checks\/ae_dated\.closeout\.json .*2099-01-08 00:00 UTC$/m);
  assert.ok(fs.existsSync(folder), 'nothing goes unasked');
  const removed = await store.nemia(['prune', '--strays', '--yes']);
  assert.equal(removed.code, 0, `${removed.out}${removed.err}`);
  assert.deepEqual([fs.existsSync(folder), fs.existsSync(checkout), fs.existsSync(closeout)], [false, true, true]);

  for (const beside of [['r-1'], ['--unmerged'], ['--artifacts']])
    assert.equal((await store.nemia(['prune', '--strays', ...beside])).code, 2);
});

test('nemia pause --now without --yes shows what it would cut and writes nothing; pause, pause-timeout and resume', async () => {
  const preview = await store.nemia(['pause', '--now']);
  assert.equal(preview.code, 0, preview.err);
  assert.match(preview.out, /nemia pause --now --yes/);
  assert.equal(fs.existsSync(path.join(store.root, 'paused.json')), false, 'nothing paused');
  const paused = await store.nemia(['pause', '--why', 'upgrade']);
  assert.equal(paused.code, 0, paused.err);
  assert.match(paused.out, /nemia resume/);
  const timeout = await store.nemia(['pause-timeout', '15m']);
  assert.equal(timeout.code, 0, timeout.err);
  assert.match(timeout.out, /15m/);
  assert.match((await store.nemia(['pause-timeout'])).out, /15m, set /);
  const resumed = await store.nemia(['resume']);
  assert.equal(resumed.code, 0, resumed.err);
});

test('nemia wait --for 1s prints the cursor to wait again from', async () => {
  const said = await store.nemia(['wait', '--for', '1s']);
  assert.equal(said.code, 0, said.err);
  assert.match(said.out, /^cursor: f\d+$/m);
});

/** A laptop with no store of its own, its scratch home and config, the start off. */
function laptop(prefix: string) {
  const folder = scratch(prefix);
  return {
    ...ambient('NEMIA_ON_INSTALLED'),
    WF_ROOT: path.join(folder, 'store'),
    AE_ROOT: path.join(folder, 'engine'),
    HOME: path.join(folder, 'home'),
    XDG_CONFIG_HOME: path.join(folder, 'config'),
    NEMIA_DAEMON_START: 'off',
  } satisfies NodeJS.ProcessEnv;
}

/** `nemia <argv>` on `env`, typed in the folder `cwd` (this test's own where none is named), waited on for its end. */
function nemia(argv: readonly string[], env: NodeJS.ProcessEnv, cwd?: string) {
  const child = spawn(process.execPath, [CLI, ...argv], { env, cwd, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  let err = '';
  child.stdout.on('data', (chunk) => (out += chunk));
  child.stderr.on('data', (chunk) => (err += chunk));
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, out, err }));
  }) satisfies Promise<Said>;
}

test('under a remote context, nemia start and nemia hold land on the remote store, nothing made on this machine', async () => {
  const repo = repoMade('nemia-runs-remote-repo-');
  const exposed = await servedStore('nemia-runs-remote-', acmeIn(repo), { WF_EXPOSED: '1', HKB_REPO: repo });
  afterAll(exposed.stop);
  const minted = await nemia(['token', 'add', 'laptop', '--user', 'owner'], exposed.env);
  assert.equal(minted.code, 0, minted.err);
  const token = /Authorization: Bearer (\S+)/.exec(minted.out)?.[1] ?? assert.fail(minted.out);
  const env = laptop('nemia-runs-laptop-');
  configWritten({ contexts: [{ name: 'vps', server: exposed.url, token }], current: 'vps' }, env);
  const said = await nemia(['start', 'Add a cache, away.', '--workflows', 'dev', '--factory', 'acme'], env);
  assert.equal(said.code, 0, said.err);
  const id = idIn(said);
  assert.equal(recordOf(exposed.root, id).brief, 'Add a cache, away.');
  assert.equal((await nemia(['hold', id], env)).code, 0);
  assert.ok(markerText(exposed.root, id, 'hold') !== undefined, 'held on the remote store');
  assert.equal(fs.existsSync(env.WF_ROOT ?? ''), false, "nothing read or made on this machine's store");
});
