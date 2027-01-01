/**
 * The definitions' verbs the client holds — `nemia policy …`, `nemia agents card`, sources, custom instructions and run, and the
 * general `copy`, `delete` and `apply` of the library's items — told as a person types them against a store served by the api
 * (`served.ts`): parsed from `objects`'
 * words here, a file of words read here and sent as words, each asked of the api, and printed from what it answers; under this machine's
 * context, and under a remote one pointed at the same api. Each asserts its exit code, the store changed as the verb says (read back from
 * its files or through the api), and the lines it prints. A refusal asserts its exit code and the command or file it names, never its
 * sentence.
 */
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { stringify } from 'yaml';
import { scratch } from 'test-kit/scratch';
import type { ViewPreview } from 'objects';
import { ambient } from './ambient.ts';
import { configWritten } from '../src/context.ts';
import { type Said, servedStore, write } from './served.ts';
import { runText } from 'agent-orchestrator/testing';

const CLI = path.join(import.meta.dirname, '..', 'bin', 'nemia.ts');

/** A factory's repository, holding the agent `outrider`, which the store knows by the factory `elsewhere`. */
const THEIRS = scratch('nemia-definitions-theirs-');
execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: THEIRS });
write(path.join(THEIRS, 'workflows', 'agents', 'outrider.md'), '---\ndescription: Rides out.\n---\nRide out.\n');

/** An agent file anywhere, to copy into the library. */
const LOOSE = scratch('nemia-definitions-loose-');
write(path.join(LOOSE, 'critic.md'), '---\ndescription: Critiques it.\n---\nCritique it.\n');

/** The store: an agent of yours, a factory on `THEIRS`, and a workflow of yours to remove. */
const seed = (root: string) => {
  write(path.join(root, 'workflows', 'agents', 'archivist.md'), '---\ndescription: Files it away.\n---\nFile it away.\n');
  write(path.join(root, 'workflows', 'errand', 'go.md'), '---\nkind: step\nplace: git\n---\nGo.\n');
  write(path.join(root, 'workflows', 'skills', 'tidy', 'SKILL.md'), '---\nname: tidy\ndescription: Tidies a folder.\n---\nTidy it.\n');
  write(path.join(root, 'factories', 'elsewhere.json'), JSON.stringify({ volumes: [{ path: THEIRS, readOnly: false }] }));
};

const store = await servedStore('nemia-definitions-', seed);
afterAll(store.stop);

/** `nemia <argv>` on `env`, `stdin` its input, typed in the folder `cwd` (this test's own where none is named), waited on for its end. */
function nemia(argv: readonly string[], env: NodeJS.ProcessEnv, stdin = '', cwd?: string) {
  const child = spawn(process.execPath, [CLI, ...argv], { env, cwd, stdio: ['pipe', 'pipe', 'pipe'] });
  let out = '';
  let err = '';
  child.stdout.on('data', (chunk) => (out += chunk));
  child.stderr.on('data', (chunk) => (err += chunk));
  child.stdin.end(stdin);
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, out, err }));
  }) satisfies Promise<Said>;
}

/** `said` ended 0, and its stdout. */
const ok = (said: Said, what: string) => {
  assert.equal(said.code, 0, `${what}: ${said.err}`);
  return said.out;
};

const PROPOSAL = JSON.stringify({
  rules: [{ id: 'tries', answer: 'retry', steps: ['implement'], when: ['checked'] }],
  guidance: ['Ask before a third try.'],
});

test("`nemia policy`: an agent's rules read, a proposal sent from stdin, a rule confirmed as read and taken out of force", async () => {
  const read = ok(await store.nemia(['policy', 'nemia']), 'policy');
  assert.match(read, /^nemia, rules in force at auto, the default for want of any you confirmed:$/m);
  assert.match(read, /^nemia proposed none: nemia policy propose nemia --file <path>\.$/m);

  const proposed = ok(await store.nemia(['policy', 'propose', 'nemia', '--file', '-'], PROPOSAL), 'propose');
  assert.match(proposed, /^nemia proposed 1 rule\(s\), none in force until confirmed\.$/m);
  assert.match(proposed, /^kept as guidance, which the machinery cannot hold:$/m);
  assert.match(proposed, /^ {2}Ask before a third try\.$/m);
  const words = /^ {2}tries: (.+)$/m.exec(proposed)?.[1] ?? assert.fail(proposed);
  assert.match(ok(await store.nemia(['policy', 'nemia']), 'read back'), /^proposed at \S+:$/m, 'the proposal is in the store');

  const confirmed = ok(await store.nemia(['policy', 'confirm', 'nemia', 'tries', '--words', words]), 'confirm');
  assert.match(confirmed, /^nemia: the rule tries is in force at auto\.$/m);
  assert.match(confirmed, /^ {2}tries \(in force\): /m);

  const dropped = ok(await store.nemia(['policy', 'rm', 'nemia', 'tries']), 'rm');
  assert.match(dropped, /^nemia: the rule tries is out of force; what it allowed is asked again\.$/m);
  assert.doesNotMatch(dropped, /^ {2}tries \(in force\)/m);
});

test("`nemia policy reach` reads a factory's gates; REFUSED, exit 2, given neither --factory nor --run, or a proposal of no file", async () => {
  const reach = ok(await store.nemia(['policy', 'reach', 'nemia', '--factory', 'elsewhere']), 'reach');
  assert.match(reach, /^nemia, in the factory elsewhere: the rules in force can approve 0 of the 0 step\(s\) at their gate/m);
  const neither = await store.nemia(['policy', 'reach', 'nemia']);
  assert.equal(neither.code, 2, neither.err);
  assert.match(neither.err, /--factory <name> or --run <runId>/);
  const nowhere = await store.nemia(['policy', 'propose', 'nemia', '--file', path.join(LOOSE, 'nowhere.json')]);
  assert.equal(nowhere.code, 2, nowhere.err);
  assert.match(nowhere.err, /nowhere\.json/);
});

test('`nemia agents card`, typed in a repository with no --repo, reads that repository', async () => {
  const sub = path.join(THEIRS, 'workflows');
  for (const here of [THEIRS, sub]) {
    const card = ok(await nemia(['agents', 'card', 'outrider'], store.env, '', here), `card typed in ${here}`);
    assert.equal((JSON.parse(card) as { name: string }).name, 'outrider');
  }
});

test('`nemia get agents` lists yours; the card of an agent is on stdout, what it is not on stderr', async () => {
  const listed = ok(await store.nemia(['get', 'agents']), 'get agents');
  assert.match(listed, /^archivist +user +Files it away\./m);
  assert.doesNotMatch(listed, /outrider/, "the api's own repository");

  const card = await store.nemia(['agents', 'card', 'outrider', '--repo', THEIRS]);
  assert.equal(card.code, 0, card.err);
  assert.equal((JSON.parse(card.out) as { name: string }).name, 'outrider', 'the card alone on stdout');
  assert.match(card.err, /^outrider \(repo\) — a card, not an address/m);

  const sources = ok(await store.nemia(['agents', 'sources', '--path', LOOSE]), 'sources');
  assert.match(sources, /^ {2}critic {2}Critiques it\. {2}/m);
  assert.match(sources, /^copy one into your library: nemia copy agents\/<name> --file <file>$/m);

  const ghost = await store.nemia(['agents', 'card', 'ghost']);
  assert.equal(ghost.code, 2, ghost.err);
  assert.match(ghost.err, /ghost/);
});

test("`nemia agents custom`: an agent's words written from stdin, read bare, listed, cleared; Nemia's own; a file not there refused", async () => {
  const file = path.join(store.root, 'custom-instructions', 'archivist.md');
  assert.match(ok(await store.nemia(['agents', 'custom', 'archivist']), 'bare'), /^archivist has no custom instructions\. Set them/);
  const written = ok(await store.nemia(['agents', 'custom', 'archivist', '--file', '-'], 'File it twice.\n'), 'write');
  assert.match(
    written,
    /^archivist: custom instructions written to .*archivist\.md, told after its instructions in every run started from now/,
  );
  assert.equal(fs.readFileSync(file, 'utf8'), 'File it twice.\n');
  assert.equal(ok(await store.nemia(['agents', 'custom', 'archivist']), 'read'), `${file}\n\nFile it twice.\n`);
  assert.ok(
    ok(await store.nemia(['get', 'agents', '-o', 'yaml']), 'listed').includes(file),
    'the object says where its custom instructions are',
  );
  assert.match(ok(await store.nemia(['agents', 'custom', 'archivist', '--clear']), 'clear'), /^archivist: custom instructions removed/);
  assert.equal(fs.existsSync(file), false);
  assert.match(
    ok(await store.nemia(['agents', 'custom', 'archivist', '--clear']), 'again'),
    /^archivist has no custom instructions to remove$/m,
  );

  const hers = ok(await store.nemia(['agents', 'custom', 'nemia', '--file', '-'], 'Answer in French.\n'), 'hers');
  assert.match(hers, /her open session is told at the keeper's next beat/);
  const hersCleared = ok(await store.nemia(['agents', 'custom', 'nemia', '--clear']), 'hers cleared');
  assert.match(hersCleared, /^nemia: custom instructions removed/);
  assert.match(hersCleared, /her open session is told at the keeper's next beat/);

  const nowhere = await store.nemia(['agents', 'custom', 'archivist', '--file', path.join(LOOSE, 'nowhere.md')]);
  assert.equal(nowhere.code, 2, nowhere.err);
  assert.match(nowhere.err, /nowhere\.md/);
});

test('`nemia copy agents/<name> --file` copies a file into yours under the name typed; `delete agents/<name>` removes it; `agents run` starts a try', async () => {
  const copied = ok(await store.nemia(['copy', 'agents/critic', '--file', path.join(LOOSE, 'critic.md')]), 'copy');
  assert.equal(copied, 'agents/critic copied into your library\n');
  assert.ok(fs.existsSync(path.join(store.root, 'workflows', 'agents', 'critic.md')));
  assert.match(
    ok(await store.nemia(['get', 'agents', '-o', 'wide']), 'listed'),
    new RegExp(`from ${path.join(LOOSE, 'critic.md')} at \\S+`),
  );
  const nowhere = await store.nemia(['copy', 'agents/critic', '--file', path.join(LOOSE, 'nowhere.md')]);
  assert.notEqual(nowhere.code, 0, nowhere.out);

  assert.equal(ok(await store.nemia(['delete', 'agents/critic']), 'delete'), 'agents/critic deleted\n');
  assert.equal(fs.existsSync(path.join(store.root, 'workflows', 'agents', 'critic.md')), false);

  const started = ok(await store.nemia(['agents', 'run', 'user', 'archivist', '--brief', 'File the notes.']), 'run');
  const id = /^(\S+) {2}a try of archivist started: nemia get runs shows how it goes, and its page on the board$/m.exec(started)?.[1];
  assert.ok(id !== undefined, started);
  assert.ok(runText(store.root, id) !== undefined, 'its run is in the store');
});

test('`nemia delete workflows/<name>` removes a folder of yours; `apply` of an Agent, a Skill or a Workflow makes it where none is, and rewrites it', async () => {
  assert.equal(ok(await store.nemia(['delete', 'workflows/errand']), 'delete'), 'workflows/errand deleted\n');
  assert.equal(fs.existsSync(path.join(store.root, 'workflows', 'errand')), false);
  const file = path.join(scratch('nemia-definitions-apply-'), 'agent.yaml');
  const agent = (description: string) =>
    stringify({
      apiVersion: 'nemia/v1',
      kind: 'Agent',
      metadata: { name: 'scribe' },
      spec: { description, instructions: 'Write it down.' },
    });
  write(file, agent('Takes notes.'));
  assert.equal(ok(await store.nemia(['apply', '-f', file]), 'apply'), 'agents/scribe created\n');
  assert.ok(fs.existsSync(path.join(store.root, 'workflows', 'agents', 'scribe.md')));
  write(file, agent('Takes notes, twice.'));
  assert.equal(ok(await store.nemia(['apply', '-f', file]), 'apply again'), 'agents/scribe configured\n');
});

test('under a remote context pointed at the served store: the same verbs land there, a path typed as the daemon reads it', async () => {
  const exposed = await servedStore('nemia-definitions-remote-', seed, { WF_EXPOSED: '1' });
  afterAll(exposed.stop);
  const minted = await nemia(['token', 'add', 'laptop', '--user', 'owner'], exposed.env);
  assert.equal(minted.code, 0, minted.err);
  const token = /Authorization: Bearer (\S+)/.exec(minted.out)?.[1] ?? assert.fail(minted.out);
  const folder = scratch('nemia-definitions-laptop-');
  const env: NodeJS.ProcessEnv = {
    ...ambient('NEMIA_ON_INSTALLED'),
    WF_ROOT: path.join(folder, 'store'),
    AE_ROOT: path.join(folder, 'engine'),
    HOME: path.join(folder, 'home'),
    XDG_CONFIG_HOME: path.join(folder, 'config'),
    NEMIA_DAEMON_START: 'off',
  };
  configWritten({ contexts: [{ name: 'vps', server: exposed.url, token }], current: 'vps' }, env);

  assert.match(ok(await nemia(['policy', 'nemia'], env), 'policy'), /^nemia, rules in force at auto/m);
  assert.match(ok(await nemia(['get', 'agents'], env), 'get agents'), /^archivist +user +Files it away\./m);
  ok(await nemia(['agents', 'custom', 'archivist', '--file', '-'], env, 'Far away.\n'), 'custom');
  assert.equal(fs.readFileSync(path.join(exposed.root, 'custom-instructions', 'archivist.md'), 'utf8'), 'Far away.\n');
  ok(await nemia(['delete', 'workflows/errand'], env), 'delete workflows');
  assert.equal(fs.existsSync(path.join(exposed.root, 'workflows', 'errand')), false, 'removed on the remote store');
  assert.equal(fs.existsSync(env.WF_ROOT ?? ''), false, "nothing read or made on this machine's store");
});

test("`nemia get -A` lists the library with who adds each item, prints one item as YAML or JSON, and a factory's adds with `get libraryadds`; `library add` adds one to a factory, `library rm` takes it off, a kind the library holds not refused exit 2", async () => {
  const listed = ok(await store.nemia(['get', 'agents', '-A']), 'get agents -A');
  assert.match(listed, /^archivist +user /m);
  assert.doesNotMatch(listed.split('\n')[0] ?? '', /Namespace/i, 'the library has no namespace column');
  const item = ok(await store.nemia(['get', 'agents', 'archivist', '-A', '-o', 'yaml']), 'get agents archivist -A -o yaml');
  assert.match(item, /archivist/);
  assert.ok(!item.trimStart().startsWith('{'), `printed as YAML, not JSON: ${item}`);
  const itemJson = ok(await store.nemia(['get', 'agents', 'archivist', '-A', '-o', 'json']), 'get agents archivist -A -o json');
  assert.match(JSON.stringify(JSON.parse(itemJson)), /archivist/);
  const added = ok(await store.nemia(['library', 'add', 'Agent', 'archivist', '--factory', 'elsewhere']), 'library add');
  assert.match(added, /^Agent\.archivist added in elsewhere: resolved/);
  assert.match(ok(await store.nemia(['get', 'agents', '-A']), 'get agents -A'), /^archivist +user .*elsewhere/m);
  assert.match(ok(await store.nemia(['get', 'libraryadds', '-n', 'elsewhere']), 'get libraryadds'), /Agent\.archivist/);
  assert.match(
    ok(await store.nemia(['library', 'rm', 'Agent', 'archivist', '--factory', 'elsewhere']), 'library rm'),
    /taken off in elsewhere/,
  );
  const wrong = await store.nemia(['library', 'add', 'Gadget', 'x', '--factory', 'elsewhere']);
  assert.equal(wrong.code, 2, 'a kind the library does not hold is refused before anything is asked');
  assert.match(wrong.err, /nemia library add/);
});

test('`nemia skills use` says who gets a library skill in a factory and `skills drop` forgets the row, read back with `get skilluses`; a word for who that is none of the three exits 2', async () => {
  const used = ok(await store.nemia(['skills', 'use', 'tidy', '--gets', 'named', '--factory', 'elsewhere']), 'skills use');
  assert.match(used, /^tidy in elsewhere: named, stored in library, listed/);
  assert.match(ok(await store.nemia(['get', 'skilluses', '-n', 'elsewhere']), 'get skilluses'), /^tidy +named +library/m);
  assert.match(ok(await store.nemia(['skills', 'drop', 'tidy', '--factory', 'elsewhere']), 'skills drop'), /^tidy dropped/);
  assert.doesNotMatch(ok(await store.nemia(['get', 'skilluses', '-n', 'elsewhere']), 'get skilluses again'), /^tidy /m);
  const wrong = await store.nemia(['skills', 'use', 'tidy', '--gets', 'sometimes', '--factory', 'elsewhere']);
  assert.equal(wrong.code, 2, 'a word for who gets it that is none of the three is refused before anything is asked');
});

test('`nemia views preview` sends what its files hold: a view filled, exit 0; each refusal with its place, exit 1; a file that is none, exit 2', async () => {
  const folder = scratch('nemia-definitions-preview-');
  const schema = path.join(folder, 'out.json');
  const fields = { found: { type: 'string' } };
  write(schema, JSON.stringify({ type: 'object', properties: fields, required: ['found'], additionalProperties: false }));
  write(path.join(folder, 'bad.json'), '{');
  const view = (text: unknown) =>
    JSON.stringify({
      root: 'all',
      elements: { all: { type: 'Stack', props: {}, children: ['said'] }, said: { type: 'Prose', props: { text }, children: [] } },
    });
  const typed = ['views', 'preview', '--schema', schema];

  const drawn = await store.nemia([...typed, '--view', '-', '--gate', '--json'], view({ $state: '/output/found' }));
  const answer = JSON.parse(ok(drawn, 'preview')) as ViewPreview;
  assert.deepEqual([answer.drawn?.plain.state, answer.drawn?.view.source, answer.refusals], ['open', 'authored', []]);
  assert.match(ok(await store.nemia(typed), 'the default'), /^ +source: default$/m);

  const refused = await store.nemia([...typed, '--view', '-'], view({ $state: '/output/lost' }));
  assert.equal(refused.code, 1, refused.err);
  assert.match(refused.out, /^view said: /m);

  for (const [file, named] of [
    [path.join(folder, 'nowhere.json'), /nowhere\.json/],
    [path.join(folder, 'bad.json'), /bad\.json/],
  ] as const) {
    const none = await store.nemia([...typed, '--output', file]);
    assert.equal(none.code, 2, none.err);
    assert.match(none.err, named);
  }
  assert.equal((await store.nemia(['views', 'preview'])).code, 2);
});
