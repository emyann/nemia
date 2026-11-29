/**
 * The inbox's writes and the labels the client holds — `nemia inbox add`, `inbox queue`, `inbox resend`, `inbox from`, `inbox edit`, `inbox
 * rm`, `label inbox` and `label run` — told as a person types them, against a store served by the api (`served.ts`), under this machine's
 * context and under a remote one pointed at another: each exit code, the card's file on the store as the verb leaves it, and the lines it
 * prints. An idea or a card's text given as a file is read on the machine it is typed on and its text sent; a folder, one word that reads
 * as a path to no file, and a workflow given as a path are refused, exit 2, before anything is asked. A card's files: an idea file's
 * picture beside it and a `--file` uploaded and carried and said, a link quoted in code not carried, another attached, listed, one
 * written out byte for byte, and one taken off.
 *
 * Each refusal asserts its exit code and the command or name it names, never its sentence.
 */
import { cardNames, cardText, plantRecord, runKey, markerText, plantMarker } from 'agent-orchestrator/testing';
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { ambient } from './ambient.ts';
import { configWritten } from '../src/context.ts';
import { type Said, servedStore, write } from './served.ts';

const CLI = path.join(import.meta.dirname, '..', 'bin', 'nemia.ts');
const IDEAS = scratch('nemia-inbox-ideas-');

/** A run's record of one step, `r-ctx`, a card's `from:` names and `label run` labels. */
const RUN = JSON.stringify({
  id: 'r-ctx',
  repo: '/code/app',
  workspace: '/code/app',
  baseRef: 'abc123',
  branch: 'main',
  isolate: true,
  brief: 'A brief',
  workflowDir: '/code/app/workflows',
  createdAt: '2026-11-05T00:00:00.000Z',
  workflow: [{ name: 'implement', after: [], body: 'Implement it.' }],
  steps: { implement: { taskId: null } },
});

/** A store with the run `r-ctx` on it, where a card that names no factory may start in the default one. */
const seeded = (root: string) => plantRecord(root, runKey('r-ctx'), RUN);
const STARTS = { WF_DEFAULT_FACTORY_STARTS: '1' };

const store = await servedStore('nemia-inbox-', seeded, STARTS);
afterAll(store.stop);

/** `nemia <argv>` on `env`, waited on for its end. */
function nemia(argv: readonly string[], env: NodeJS.ProcessEnv) {
  const child = spawn(process.execPath, [CLI, ...argv], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  let err = '';
  child.stdout.on('data', (chunk) => (out += chunk));
  child.stderr.on('data', (chunk) => (err += chunk));
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, out, err }));
  }) satisfies Promise<Said>;
}

/** The card's name, the first word of what `nemia inbox add` printed. */
const nameIn = (out: string) => /^(\S+) {2}/.exec(out)?.[1] ?? assert.fail(`no card in: ${out}`);

/** The text of the card `name` on the store at `root`, or null where it has none. */
const cardOn = (root: string, name: string) => cardText(root, name);

/** `said` exited 0, with nothing on stderr to say why not. */
const ok = (said: Said, what: string) => assert.equal(said.code, 0, `${what}: ${said.err}`);

/** The card's life through every write, typed by `run` on the store at `root`: what each prints and leaves on the store. */
async function lifeOfACard(run: (argv: readonly string[]) => Promise<Said>, root: string, idea: string) {
  const added = await run(['inbox', 'add', idea, '--label', 'team=core']);
  ok(added, 'inbox add');
  const name = nameIn(added.out);
  assert.deepEqual(added.out.split('\n'), [
    `${name}  Cache the engine views  labels: team=core`,
    `filed: ${name}.md — start it with nemia start ${name} --workflows <w>`,
    '',
  ]);
  assert.match(cardOn(root, name) ?? '', /Cache the engine views\n\nBetween passes\.\n$/, "the file's text, sent");

  const queued = await run(['inbox', 'queue', name, '--workflow', 'dev']);
  ok(queued, 'inbox queue');
  assert.match(queued.out, new RegExp(`^${name} {2}queued at \\S+, 1 of 1 {2}workflow: dev$`, 'm'));
  assert.match(queued.out, /on the repository nemia up runs in — take it back with nemia inbox queue \S+ --off$/m);
  assert.match(cardOn(root, name) ?? '', /\nworkflow: dev\n/);
  assert.match(cardOn(root, name) ?? '', /\nqueued: /);

  const back = await run(['inbox', 'queue', name, '--off']);
  ok(back, 'inbox queue --off');
  assert.equal(back.out, `${name}  taken back: it no longer starts on its own — start it with nemia start ${name}\n`);
  assert.doesNotMatch(cardOn(root, name) ?? '', /queued:/);
  const again = await run(['inbox', 'queue', name, '--off']);
  ok(again, 'inbox queue --off, again');
  assert.equal(again.out, `${name}  not queued — nothing to take back\n`);

  const from = await run(['inbox', 'from', name, 'r-ctx']);
  ok(from, 'inbox from');
  assert.equal(from.out, `${name}  from: r-ctx — its run is handed what each concluded, as context, and waits on none (${name}.md)\n`);
  assert.match(cardOn(root, name) ?? '', /\nfrom: r-ctx\n/);
  const off = await run(['inbox', 'from', name, '--off']);
  ok(off, 'inbox from --off');
  assert.equal(off.out, `${name}  from: taken off (was r-ctx)\n`);
  assert.doesNotMatch(cardOn(root, name) ?? '', /from:/);

  const text = path.join(path.dirname(idea), `${name}-edited.md`);
  write(text, '---\nworkflow: dev\n---\n# Cache the engine views, retitled\n\nOnly between passes.\n');
  const edited = await run(['inbox', 'edit', name, text]);
  ok(edited, 'inbox edit');
  assert.deepEqual(edited.out.split('\n'), [
    `${name}  Cache the engine views, retitled  workflow: dev`,
    `edited: ${name}.md — its name kept, ${name}`,
    '',
  ]);
  assert.match(
    cardOn(root, name) ?? '',
    /\nworkflow: dev\n[^]*team: core\n---\n# Cache the engine views, retitled\n\nOnly between passes\.\n$/,
  );
  const same = await run(['inbox', 'edit', name, text]);
  ok(same, 'inbox edit, again');
  assert.equal(same.out.split('\n')[1], `unchanged: ${name}.md already reads as that text`);
  const typed = await run(['inbox', 'edit', name, 'Cache the engine views\n\nAs typed.']);
  ok(typed, 'inbox edit, typed');
  assert.doesNotMatch(cardOn(root, name) ?? '', /workflow:/, 'a key the text leaves out is taken off');
  assert.match(cardOn(root, name) ?? '', /team: core\n---\nCache the engine views\n\nAs typed\.\n$/);

  const labelled = await run(['label', 'inbox', name, 'tier=one', 'team-']);
  ok(labelled, 'label inbox');
  assert.deepEqual(labelled.out.split('\n'), [
    `card ${name}  tier=one set`,
    `card ${name}  team removed (was core)`,
    `card ${name}  labels: tier=one`,
    '',
  ]);
  assert.match(cardOn(root, name) ?? '', /\n {2}tier: one\n/);

  const dropped = await run(['inbox', 'rm', name]);
  ok(dropped, 'delete cards/<name>');
  assert.equal(dropped.out, `${name}  dropped, and nothing started — ${name}.md removed\n`);
  assert.equal(cardOn(root, name), null, 'the card is gone');
  const none = await run(['inbox', 'rm', name]);
  assert.equal(none.code, 2, `a card not there is the api's Missing: ${none.err}`);
  assert.ok(none.err.includes(name), none.err);
}

/** An idea in a file of its own, on the machine the command is typed on. */
const ideaFile = (name: string) => {
  const file = path.join(IDEAS, name);
  write(file, 'Cache the engine views\n\nBetween passes.\n');
  return file;
};

test("under this machine's context: a card filed from a file, queued, taken back, handed a run, edited, labelled and dropped", async () => {
  await lifeOfACard((argv) => store.nemia(argv), store.root, ideaFile('here.md'));
});

test('a card filed with --after names each card it waits on, written as its after: and said under it', async () => {
  const added = await store.nemia(['inbox', 'add', 'Land the second slice', '--after', 'first-a1b2', '--after', 'zero-c3d4']);
  ok(added, 'inbox add --after');
  const name = nameIn(added.out);
  assert.match(added.out, /^ {2}after: first-a1b2, zero-c3d4 — /m);
  assert.match(cardOn(store.root, name) ?? '', /^after: first-a1b2, zero-c3d4$/m);
});

test('a card edited keeps the after: its text names, said with the wait it had, and a text with none takes the wait off, said', async () => {
  const added = await store.nemia(['inbox', 'add', 'Land the third slice', '--after', 'first-a1b2']);
  ok(added, 'inbox add --after');
  const name = nameIn(added.out);
  const text = path.join(IDEAS, `${name}-after.md`);
  write(text, '---\nafter: other-c3d4\n---\nLand the third slice\n');
  const moved = await store.nemia(['inbox', 'edit', name, text]);
  ok(moved, 'inbox edit, after: changed');
  assert.match(moved.out, /^ {2}after: other-c3d4 — queued and started once each has succeeded \(was first-a1b2\)$/m);
  assert.match(cardOn(store.root, name) ?? '', /^after: other-c3d4$/m);
  const off = await store.nemia(['inbox', 'edit', name, 'Land the third slice\n']);
  ok(off, 'inbox edit, no after:');
  assert.match(off.out, /^ {2}after: taken off — it waited on other-c3d4/m);
  assert.doesNotMatch(off.out, /next pass/, 'a card not queued may not start');
  assert.doesNotMatch(cardOn(store.root, name) ?? '', /^after:/m);
});

test('a card carries the picture its idea file names beside it and a --file, and names the one in a folder it does not; attach, files, --get and detach', async () => {
  const dir = scratch('nemia-inbox-files-');
  const shot = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
  fs.writeFileSync(path.join(dir, 'shot.png'), shot);
  fs.writeFileSync(
    path.join(dir, 'idea.md'),
    'Fix the header\n\nSee ![it](./shot.png) and ![before](img/before.png), not `![q](quoted.png)`.\n\n```md\n![f](fenced.png)\n```\n',
  );
  fs.writeFileSync(path.join(dir, 'quoted.png'), shot);
  fs.writeFileSync(path.join(dir, 'fenced.png'), shot);
  fs.mkdirSync(path.join(dir, 'img'));
  fs.writeFileSync(path.join(dir, 'img', 'before.png'), shot);
  fs.writeFileSync(path.join(dir, 'notes.txt'), 'notes\n');
  fs.writeFileSync(path.join(dir, 'run.log'), 'a log\n');
  const added = await store.nemia(['inbox', 'add', path.join(dir, 'idea.md'), '--file', path.join(dir, 'notes.txt')]);
  ok(added, 'inbox add --file');
  assert.match(
    added.out,
    /img\/before\.png.*--file \S*img\/before\.png/,
    'a picture in a folder is named, with the --file that carries it',
  );
  assert.match(
    added.out,
    /^\S+ {2}shot\.png {2}file_[0-9a-f]{32} {2}11 bytes {2}image\/png {2}in its text$/m,
    'a line per file it carries',
  );
  assert.match(added.out, /^\S+ {2}notes\.txt {2}file_[0-9a-f]{32} /m);
  const name = nameIn(added.out);
  const listed = await store.nemia(['inbox', 'files', name]);
  ok(listed, 'inbox files');
  assert.deepEqual(
    listed.out
      .trim()
      .split('\n')
      .map((l) => l.split('  ')[1]),
    ['notes.txt', 'shot.png'],
  );
  assert.match(listed.out, /shot\.png {2}file_[0-9a-f]{32} {2}11 bytes {2}image\/png {2}in its text$/m);
  const attached = await store.nemia(['inbox', 'attach', name, path.join(dir, 'run.log')]);
  ok(attached, 'inbox attach');
  assert.match(attached.out, /run\.log/);
  const out = path.join(dir, 'got.png');
  const got = await store.nemia(['inbox', 'files', name, '--get', 'shot.png', '--out', out]);
  ok(got, 'inbox files --get');
  assert.deepEqual(fs.readFileSync(out), shot);
  const detached = await store.nemia(['inbox', 'detach', name, 'run.log', 'notes.txt']);
  ok(detached, 'inbox detach');
  assert.deepEqual(
    detached.out
      .trim()
      .split('\n')
      .map((l) => l.split('  ')[1]),
    ['shot.png'],
  );
  assert.match(cardOn(store.root, name) ?? '', /\nfiles:\n {2}['"]?shot\.png['"]?: ['"]?file_[0-9a-f]{32}/);
  const none = await store.nemia(['inbox', 'files', name, '--get', 'nope.png']);
  assert.equal(none.code, 2, none.err);
});

test('`nemia label runs/<run>` edits a run of the store, a line per key, then its labels; a change without --overwrite is refused', async () => {
  const set = await store.nemia(['label', 'run', 'r-ctx', 'team=core']);
  ok(set, 'label run');
  assert.deepEqual(set.out.split('\n'), ['run r-ctx  team=core set', 'run r-ctx  labels: team=core', '']);
  assert.deepEqual(JSON.parse(markerText(store.root, 'r-ctx', 'labels') ?? ''), { team: 'core' });
  const refused = await store.nemia(['label', 'run', 'r-ctx', 'team=infra']);
  assert.equal(refused.code, 2, refused.err);
  assert.ok(refused.err.includes('--overwrite'), refused.err);
  const changed = await store.nemia(['label', 'run', 'r-ctx', 'team=infra', '--overwrite']);
  ok(changed, 'label run --overwrite');
  assert.equal(changed.out.split('\n')[0], 'run r-ctx  team=infra changed (was core)');
});

test('`nemia inbox resend` files a started card again as <run>-resent, queued on the workflow named and handed its run', async () => {
  write(path.join(store.root, 'inbox', 'sent-card.md'), 'Cache the engine views\n');
  plantRecord(store.root, runKey('r-sent'), JSON.stringify({ ...JSON.parse(RUN), id: 'r-sent', from: { inbox: 'sent-card' } }));
  plantMarker(store.root, 'r-sent', 'cancelled', '2026-11-05T01:00:00.000Z');
  const sent = await store.nemia(['inbox', 'resend', 'sent-card', '--workflow', 'dev']);
  ok(sent, 'inbox resend');
  assert.match(sent.out, /^r-sent-resent {2}filed from sent-card, handed run r-sent$/m);
  assert.match(sent.out, /^r-sent-resent {2}queued at \S+ on dev/m);
  assert.doesNotMatch(sent.out, /cancelled/, 'a run that has ended is not cancelled');
  assert.match(cardOn(store.root, 'r-sent-resent') ?? '', /\nworkflow: dev\n/);
  assert.match(cardOn(store.root, 'r-sent-resent') ?? '', /\nfrom: r-sent\n/);
  const again = await store.nemia(['inbox', 'resend', 'sent-card']);
  assert.equal(again.code, 1, `sent on once, a Conflict, which the client exits 1 as every Conflict: ${again.err}`);
  assert.ok(again.err.includes('r-sent-resent'), again.err);
});

test('`nemia resend` files a run no card started as <run>-resent, queued on the workflow named and handed the run', async () => {
  plantRecord(store.root, runKey('r-loose'), JSON.stringify({ ...JSON.parse(RUN), id: 'r-loose' }));
  plantMarker(store.root, 'r-loose', 'cancelled', '2026-11-05T01:00:00.000Z');
  const sent = await store.nemia(['resend', 'r-loose', '--workflow', 'dev']);
  ok(sent, 'resend');
  assert.match(sent.out, /^r-loose-resent {2}filed from run r-loose$/m);
  assert.match(sent.out, /^r-loose-resent {2}queued at \S+ on dev/m);
  assert.match(cardOn(store.root, 'r-loose-resent') ?? '', /\nworkflow: dev\n/);
  const again = await store.nemia(['resend', 'r-loose']);
  assert.equal(again.code, 1, `sent on once, a Conflict, which the client exits 1 as every Conflict: ${again.err}`);
  assert.ok(again.err.includes('r-loose-resent'), again.err);
});

test("REFUSED, exit 2, before anything is asked: a folder or a path to no file as the idea or a card's text, a workflow given as a path, a label edit missing", async () => {
  const before = cardNames(store.root);
  for (const [argv, named] of [
    [['inbox', 'add', IDEAS], /nemia inbox add/],
    [['inbox', 'add', path.join(IDEAS, 'no-such.md')], /no-such\.md/],
    [['inbox', 'add', 'no-such.md'], /no-such\.md/],
    [['inbox', 'edit', 'some-card', path.join(IDEAS, 'gone', 'card')], /nemia inbox edit/],
    [['inbox', 'add', 'An idea', '--workflow', './workflows/dev'], /--workflow <name>/],
    [['inbox', 'queue', 'some-card', '--workflow', '/abs/dev'], /--workflow <name>/],
    [['inbox', 'queue', 'some-card', '--workflow', 'dev', '--off'], /--off/],
    [['inbox', 'resend', 'some-card', '--workflow', '/abs/dev'], /--workflow <name>/],
    [['resend', 'some-run', '--workflow', '/abs/dev'], /--workflow <name>/],
    [['resend'], /nemia resend/],
    [['inbox', 'from', 'some-card'], /nemia inbox from/],
    [['inbox', 'edit', 'some-card', IDEAS], /nemia inbox edit/],
    [['label', 'inbox', 'some-card'], /key=value/],
  ] as const) {
    const said = await store.nemia(argv);
    assert.equal(said.code, 2, `nemia ${argv.join(' ')}: ${said.err}`);
    assert.match(said.err, named, argv.join(' '));
    assert.equal(said.out, '');
  }
  const after_ = cardNames(store.root);
  assert.deepEqual(after_, before, 'nothing filed');
});

test('under a remote context pointed at another store, the same writes land there, the idea read on this machine', async () => {
  const exposed = await servedStore('nemia-inbox-remote-', seeded, { WF_EXPOSED: '1', ...STARTS });
  afterAll(exposed.stop);
  const minted = await nemia(['token', 'add', 'laptop'], exposed.env);
  ok(minted, 'token add');
  const token = /Authorization: Bearer (\S+)/.exec(minted.out)?.[1] ?? assert.fail(minted.out);
  const folder = scratch('nemia-inbox-laptop-');
  const env: NodeJS.ProcessEnv = {
    ...ambient('NEMIA_ON_INSTALLED'),
    WF_ROOT: path.join(folder, 'store'),
    AE_ROOT: path.join(folder, 'engine'),
    HOME: path.join(folder, 'home'),
    XDG_CONFIG_HOME: path.join(folder, 'config'),
    NEMIA_DAEMON_START: 'off',
  };
  configWritten({ contexts: [{ name: 'vps', server: exposed.url, token }], current: 'vps' }, env);
  await lifeOfACard((argv) => nemia(argv, env), exposed.root, ideaFile('away.md'));
  assert.equal(fs.existsSync(env.WF_ROOT ?? ''), false, "nothing read or made on this machine's store");
});
