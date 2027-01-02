/**
 * The rest of the store's verbs the client holds, typed as a person types them under this machine's context, against one seeded store
 * served by the api (`served.ts`): `nemia record --include concluded`, `logs`, `daemon --include passes`, `series`, `memory`, the retired
 * `chat speakers|allow|disallow`
 * and `say --as`, `bind`, `token add --user`, `auth whoami` and `auth can-i`, `status`, `subscribe`, `unsubscribe`, `pairings ls|approve`,
 * `open --no-browser` and `stats`, each its exit code, what it
 * changed in the store, and the lines it prints. The same verbs under a remote context are `rest-remote.test.ts`'s.
 *
 * Each refusal asserts its exit code and the command or the name it names, never its sentence.
 */
import { bindNemia, keepSteps, plantRun, rowDoc, taskJournalWritten } from 'agent-orchestrator/testing';
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { stringify } from 'yaml';
import type { SelfSubjectAccessReview } from 'objects';
import { scratch } from 'test-kit/scratch';
import { servedStore, write } from './served.ts';

const T0 = Date.parse('2026-09-12T00:10:00.000Z');
const at = (s: number) => new Date(T0 + s * 1000).toISOString();

/** A task's journal under the store's engine, as the engine writes it. */
const journal = (root: string, taskId: string, events: object[]) =>
  taskJournalWritten(root, taskId, events.map((e) => `${JSON.stringify(e)}\n`).join(''));

/** The store: a run whose `build` ran and settled and whose `review` is not filed, a long-lived task at work, and a fact Nemia keeps. */
const store = await servedStore('nemia-rest-', (root) => {
  plantRun(
    root,
    'r-done',
    JSON.stringify({
      id: 'r-done',
      place: { kind: 'folder' },
      workspace: root,
      brief: 'Say what was concluded.',
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt: at(0),
      stepsFiles: keepSteps(root, [
        { name: 'build', after: [], body: 'Build it.', workspace: 'folder', harness: 'codex' },
        { name: 'review', after: ['build'], body: 'Review it.', workspace: 'folder', harness: 'codex' },
      ]),
      steps: { build: { taskId: 't-build' }, review: { taskId: null } },
    }),
  );
  journal(root, 't-build', [
    { kind: 'filed', at: at(1), brief: 'The brief of t-build.', cwd: root, maxAttempts: 1, harness: 'codex' },
    { kind: 'starting', at: at(2), attempt: 1 },
    { kind: 'spawned', at: at(2), attempt: 1 },
    {
      kind: 'ended',
      at: at(9),
      attempt: 1,
      sessionId: 'ae/t-build/1',
      observed: 'done',
      reason: 'harness',
      closeout: { outcome: 'done', summary: 'Built the thing.', needs: null, artifacts: [] },
    },
    { kind: 'settled', at: at(9), outcome: 'succeeded' },
  ]);
  journal(root, 't-long', [
    { kind: 'filed', at: at(1), brief: 'Watch the feed.', cwd: root, harness: 'codex', queued: false, restartPolicy: 'Always' },
    { kind: 'starting', at: at(2), attempt: 1 },
    { kind: 'spawned', at: at(2), attempt: 1 },
  ]);
  write(path.join(root, 'nemia', 'memory', 'feed-cursor'), '42\n');
});
afterAll(store.stop);

/** `nemia <argv>` on the served store, its exit asserted `code`. */
const typed = async (argv: readonly string[], code = 0) => {
  const said = await store.nemia(argv);
  assert.equal(said.code, code, `nemia ${argv.join(' ')}: ${said.err}${said.out}`);
  return said;
};

test('`nemia record <run> --include concluded` prints the section a run started --from it would be handed; a run the store has not is refused', async () => {
  const said = await typed(['record', 'r-done', '--include', 'concluded']);
  assert.match(said.out, /## From run r-done/m);
  assert.match(said.out, /Say what was concluded\./);
  const none = await typed(['record', 'r-nobody', '--include', 'concluded'], 2);
  assert.match(none.err, /r-nobody/);
});

test('`nemia logs <run> <step>` says a step not filed has not run yet; a step the run has not is refused, naming it', async () => {
  assert.equal((await typed(['logs', 'r-done', 'review'])).out, 'review has not run yet\n');
  const none = await typed(['logs', 'r-done', 'ghost'], 2);
  assert.match(none.err, /ghost/);
});

test('`nemia daemon --include passes` and `nemia series` say nothing is kept yet, print the whole answer with --json, and refuse a bound that is none', async () => {
  assert.match((await typed(['daemon', '--include', 'passes'])).out, /^no pass is kept yet: nemia up/);
  const { passes } = JSON.parse((await typed(['daemon', '--include', 'passes', '--json'])).out) as {
    passes: { recent: unknown[]; summary: unknown };
  };
  assert.deepEqual([passes.recent, passes.summary], [[], null]);
  assert.match((await typed(['daemon', '--include', 'passes', '--last', '0'], 2)).err, /--last/);
  assert.match((await typed(['series'])).out, /^nothing is kept for 24h yet/);
  assert.equal((JSON.parse((await typed(['series', '--range', '7d', '--json'])).out) as { range: string }).range, '7d');
  assert.match((await typed(['series', '--range', '2w'], 2)).err, /--range/);
});

test('`nemia memory` lists the facts Nemia keeps, one fact prints its words, and a fact she does not keep is refused, naming it', async () => {
  const facts = await typed(['memory']);
  assert.deepEqual(facts.out.split('\n'), [`Nemia keeps 1 fact in ${path.join(store.root, 'nemia', 'memory')}:`, '  feed-cursor', '']);
  assert.equal((await typed(['memory', 'feed-cursor'])).out, '42\n');
  assert.match((await typed(['memory', 'pending'], 2)).err, /pending/);
});

test('REFUSED: the retired `nemia chat speakers|allow|disallow` and `nemia say --as`, exit 2, each naming the token an agent speaks with', async () => {
  for (const argv of [
    ['chat', 'speakers'],
    ['chat', 'allow', 'operator'],
    ['chat', 'disallow', 'operator'],
    ['say', 'r-done', 'build', '--as', 'operator', 'Cut', 'it.'],
  ]) {
    const { err } = await typed(argv, 2);
    for (const named of ['nemia token add', '--user']) assert.ok(err.includes(named), `nemia ${argv.join(' ')} names ${named}: ${err}`);
  }
});

test('`nemia status` reads where she is and each binding that names her, and refuses a word after it, exit 2', async () => {
  const bare = await typed(['status']);
  assert.match(bare.out, /^Nemia is bound nowhere/m);
  assert.match(bare.out, /^she is resting: /m);
  await typed(['factory', 'add', 'mill']);
  bindNemia(store.root, 'mill', 'edit');
  const bound = await typed(['status']);
  assert.match(bound.out, /^Nemia is bound:$/m);
  assert.match(bound.out, /^ {2}mill: edit \(RoleBinding nemia\)$/m);
  await typed(['status', 'extra'], 2);
});

test('`nemia apply` gives a long-lived task a subscription and `delete` takes it away; a task the engine does not hold is refused, exit 2', async () => {
  const file = path.join(scratch('nemia-subscription-'), 'watcher.yaml');
  const spec = (task: string) => ({ task, selectors: ['reason=NeedsHuman'], digestEvery: 15 });
  const filed = (name: string, task: string) => {
    fs.writeFileSync(file, stringify({ apiVersion: 'nemia/v1', kind: 'Subscription', metadata: { name }, spec: spec(task) }));
    return store.nemia(['apply', '-f', file]);
  };
  assert.match((await filed('watcher', 't-long')).out, /^subscriptions\/watcher created$/m);
  const held = () => rowDoc(store.root, 'subscriptions', 'watcher');
  assert.deepEqual((JSON.parse(held() ?? 'null') as { selectors: string[] }).selectors, ['reason=NeedsHuman']);
  assert.match((await filed('watcher', 't-long')).out, /^subscriptions\/watcher unchanged$/m);
  assert.match((await filed('ghostly', 't-nobody')).err, /t-nobody/);
  assert.equal((await typed(['delete', 'subscriptions/watcher'])).out, 'subscriptions/watcher deleted\n');
  assert.equal(held(), undefined);
});

test('`nemia pairings approve <code>` approves the pairing a client asked for, which `pairings ls` lists; `open --no-browser` prints a link once', async () => {
  assert.equal((await typed(['pairings', 'ls'])).out, 'no pairing is kept: a client asks for one with nemia pair <url>\n');
  const asked = (await (
    await fetch(`${store.url}/api/pairings`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ client: 'laptop' }),
    })
  ).json()) as { code: string };
  const approved = await typed(['pairings', 'approve', asked.code]);
  assert.match(approved.out, /^approved laptop's pairing: it claims its token on its next ask, until \S+$/m);
  assert.match((await typed(['pairings', 'ls'])).out, /^\S+ {2}laptop {2}claimable {2}expires \S+$/m, 'approved, it waits for its claim');
  assert.match((await typed(['pairings', 'approve', 'ZZZZ-ZZZZ'], 2)).err, /ZZZZ/);
  const link = await typed(['open', '--no-browser', '--base', 'http://box:8787']);
  const [url, note] = link.out.split('\n');
  assert.match(url ?? '', /^http:\/\/box:8787\//);
  assert.match(note ?? '', /^open it once, until \S+: it signs that browser in, and no other$/);
  assert.equal(link.err, '');
});

test('`nemia stats` prints its tiles and rows, one line with --line, the whole answer with --json, and keeps the runs -l takes', async () => {
  const words = await typed(['stats']);
  assert.match(words.out, /^ {2}runs/m);
  const line = (await typed(['stats', '--line'])).out.split('\n');
  assert.equal(line.length, 2, 'one line');
  assert.match(line[0] ?? '', / runs finished, .* checks refused, /);
  const json = JSON.parse((await typed(['stats', '--json', '--by', 'factory'])).out) as { by: string; groups: unknown[] };
  assert.equal(json.by, 'factory');
  assert.match((await typed(['stats', '-l', 'team=core', '-l', 'team=infra'])).out, /^ {2}runs/m);
  const skills = JSON.parse((await typed(['stats', '--view', 'skills'])).out) as { view: string; tallies?: unknown };
  assert.equal(skills.view, 'skills');
  assert.equal('tallies' in skills, false);
  assert.match((await typed(['stats', '--line', '--view', 'steps'], 2)).err, /--line/);
  assert.match((await typed(['stats', '-l', 'No/pe=x'], 2)).err, /No\/pe/);
  for (const [argv, named] of [
    [['stats', '--by', 'colour'], /--by/],
    [['stats', '--from', '2026-13-40'], /--from/],
    [['stats', '--from', '2026-09-30', '--to', '2026-09-01'], /--from 2026-09-30/],
  ] as const)
    assert.match((await typed(argv, 2)).err, named, argv.join(' '));
});

test('`nemia stats --help` prints its manual: each flag and what it takes, what the rows go by, and that unmeasured is never 0', async () => {
  const help = (await typed(['stats', '--help'])).out;
  assert.match(help, /^nemia stats \[--view <view>\] \[--from <day>\]/);
  for (const flag of ['view', 'from', 'to', 'by', 'agent', 'step', 'factory', 'workflow', 'repo', 'line', 'json'])
    assert.match(help, new RegExp(`^\\s+--${flag}\\s+\\S`, 'm'), `--${flag} is said with what it takes`);
  assert.match(help, /what the rows go by: agent, step, factory, workflow, repo/);
  assert.match(help, /never 0/);
});

test('`nemia auth whoami` prints the user the context token signs in and its group; `nemia token add` takes a user, and `--agent` is refused', async () => {
  assert.match((await typed(['auth', 'whoami'])).out, /^Username {2}owner\nGroups {4}\[system:authenticated\]\n$/);
  const made = await typed(['token', 'add', 'whoami-ops', '--user', 'operator']);
  assert.match(made.out, /token whoami-ops minted, for operator, holding no role, minted by owner, never expires/);
  assert.match((await typed(['token', 'add', 'whoami-bad', '--agent', 'operator'], 2)).err, /--user/);
  assert.match((await typed(['token', 'add', 'whoami-bad'], 2)).err, /--user/);
  await typed(['token', 'rm', 'whoami-ops']);
});

test('`nemia auth can-i` exits 0 for a call the caller may do and 1 for one it may not, naming a role that would allow it', async () => {
  assert.match((await typed(['auth', 'can-i', 'create', 'runs/approve', '-n', 'default'])).out, /^yes$/m);
  const minted = await typed(['token', 'add', 'can-i-kim', '--user', 'kim']);
  const token = /Authorization: Bearer (\S+)/.exec(minted.out)?.[1];
  assert.ok(token, minted.out);
  const kim = (argv: string[]) => store.nemia(argv, undefined, { WF_SESSION_TOKEN: token });
  const no = await kim(['auth', 'can-i', 'create', 'runs/approve']);
  assert.equal(no.code, 1, no.err);
  assert.match(no.out, /^no$/m);
  assert.match(no.out, /ClusterRole\/admin/);
  const json = await kim(['auth', 'can-i', 'get', 'cards', 'one', '-A', '--json']);
  assert.equal(json.code, 1, json.err);
  assert.deepEqual((JSON.parse(json.out) as SelfSubjectAccessReview).spec.resourceAttributes, [
    { verb: 'get', resource: 'cards', name: 'one' },
  ]);
  assert.equal((await store.nemia(['auth', 'can-i', 'frob', 'cards'])).code, 2, 'REFUSED: no verb of a role rule');
  assert.equal((await store.nemia(['auth', 'can-i', 'get', 'crads'])).code, 2, 'REFUSED: no resource of a role rule');
});

test('`nemia bind` hands a role to a user and takes it back by the binding named as the role, and whoever else it names stays', async () => {
  await typed(['factory', 'add', 'forge']);
  const file = path.join(scratch('nemia-bind-'), 'signer.yaml');
  const rules = [{ resources: ['gates/answer'], resourceNames: ['signer'], verbs: ['create'] }];
  const early = await store.nemia(['bind', 'signer', 'sam', '--factory', 'forge']);
  assert.equal(early.code, 2, 'REFUSED: no Role answers to the name');
  assert.match(early.err, /FieldValueNotFound spec\.roleRef/);
  fs.writeFileSync(
    file,
    stringify({ apiVersion: 'nemia/v1', kind: 'Role', metadata: { name: 'signer', namespace: 'forge' }, spec: { rules } }),
  );
  await typed(['apply', '-f', file]);

  const bound = async () => {
    const { out } = await typed(['get', 'rolebindings', 'signer', '-n', 'forge', '-o', 'json']);
    return (JSON.parse(out) as { spec: unknown }).spec;
  };
  const naming = (...users: string[]) => ({
    roleRef: { kind: 'Role', name: 'signer' },
    subjects: users.map((name) => ({ kind: 'User', name })),
  });
  assert.match((await typed(['bind', 'signer', 'sam', '--factory', 'forge'])).out, /names sam$/m);
  await typed(['bind', 'signer', 'kim', '--factory', 'forge']);
  assert.deepEqual(await bound(), naming('sam', 'kim'));
  const version = async () => (await typed(['get', 'rolebindings', 'signer', '-n', 'forge', '-o', 'yaml'])).out;
  const before = await version();
  await typed(['bind', 'signer', 'kim', '--factory', 'forge']);
  assert.equal(await version(), before, 'typed again, it writes nothing');
  const off = await typed(['bind', 'signer', 'sam', '--factory', 'forge', '--off']);
  assert.match(off.out, /nemia get rolebindings -n forge/, 'taken off this binding alone, it says how to read the others');
  assert.deepEqual(await bound(), naming('kim'));
  assert.match((await typed(['bind', 'signer', 'sam', '--factory', 'forge', '--off'], 2)).err, /nemia get rolebindings/);
  assert.match((await typed(['bind', 'signer', 'sam'], 2)).err, /--factory/);
  for (const words of [['8h', '--off'], ['2020-01-01'], ['soon']])
    assert.match((await typed(['bind', 'signer', 'lee', '--factory', 'forge', '--expires', ...words], 2)).err, /--expires/);
  assert.deepEqual(await bound(), naming('kim'), 'an end that is refused writes nothing');
  const from = Date.now();
  await typed(['bind', 'signer', 'kim', '--factory', 'forge', '--expires', '8h']);
  const [held] = ((await bound()) as { subjects: { expiresAt?: string }[] }).subjects;
  const end = Date.parse(held?.expiresAt ?? '') - 8 * 3_600_000;
  assert.ok(end >= from && end <= Date.now(), 'the end is eight hours from the write');
  assert.match((await typed(['get', 'rolebindings', '-n', 'forge'])).out, /User\/kim until 2/, 'the list says until when');
  await typed(['bind', 'signer', 'kim', '--factory', 'forge']);
  assert.deepEqual(await bound(), naming('kim'), 'typed again with none, it lasts until taken back');
});

test('`nemia bind --all-factories` hands a role over by the store-wide binding named as the role, and takes it back; both reaches, or neither, write nothing', async () => {
  await typed(['factory', 'add', 'kiln']);
  const listed = async (...of: string[]) =>
    (JSON.parse((await typed(['get', ...of, '-o', 'json'])).out) as { items: { metadata: { name: string } }[] }).items
      .map(({ metadata }) => metadata.name)
      .filter((name) => name === 'view');
  for (const reach of [[], ['--factory', 'kiln', '--all-factories']])
    assert.match((await typed(['bind', 'view', 'sam', ...reach], 2)).err, /--factory[^]*--all-factories/);
  assert.deepEqual([await listed('clusterrolebindings'), await listed('rolebindings', '-n', 'kiln')], [[], []], 'nothing was written');

  const bound = async () => (JSON.parse((await typed(['get', 'clusterrolebindings', 'view', '-o', 'json'])).out) as { spec: unknown }).spec;
  const naming = (...users: string[]) => ({
    roleRef: { kind: 'ClusterRole', name: 'view' },
    subjects: users.map((name) => ({ kind: 'User', name })),
  });
  await typed(['bind', 'view', 'sam', '--all-factories']);
  await typed(['bind', 'view', 'kim', '--all-factories']);
  assert.deepEqual(await bound(), naming('sam', 'kim'));
  assert.deepEqual(await listed('rolebindings', '-n', 'kiln'), [], 'no binding of a factory is written');
  const off = await typed(['bind', 'view', 'sam', '--all-factories', '--off']);
  assert.match(off.out, /nemia get clusterrolebindings/, 'it says how to read the others');
  assert.deepEqual(await bound(), naming('kim'));
  await typed(['bind', 'view', 'sam', '--all-factories', '--off'], 2);
  await typed(['bind', 'no-such-role', 'sam', '--all-factories'], 2);
});

test('`nemia bind` names the ClusterRole where the factory has no Role of the name, and leaves a binding of the name that grants another role', async () => {
  await typed(['factory', 'add', 'quarry']);
  await typed(['bind', 'view', 'sam', '--factory', 'quarry']);
  const read = async () =>
    (JSON.parse((await typed(['get', 'rolebindings', 'view', '-n', 'quarry', '-o', 'json'])).out) as { spec: { roleRef: unknown } }).spec;
  assert.deepEqual((await read()).roleRef, { kind: 'ClusterRole', name: 'view' });
  const file = path.join(scratch('nemia-bind-'), 'view.yaml');
  const spec = { roleRef: { kind: 'ClusterRole', name: 'edit' }, subjects: [] };
  fs.writeFileSync(file, stringify({ apiVersion: 'nemia/v1', kind: 'RoleBinding', metadata: { name: 'view', namespace: 'quarry' }, spec }));
  await typed(['apply', '-f', file]);
  await typed(['bind', 'view', 'sam', '--factory', 'quarry'], 2);
  assert.deepEqual(await read(), spec, 'left as it was');
});

test('`nemia server scan` starts a scan and answers it, `nemia server --include scan` reads it, and `--stop` where none runs exits 2', async () => {
  await typed(['server', 'scan', '--stop'], 2);
  const started = JSON.parse((await typed(['server', 'scan', '--json'])).out) as { phase: string; startedAt: string };
  assert.equal(started.phase, 'Running');
  const read = JSON.parse((await typed(['server', '--include', 'scan', '--json'])).out) as { scan: { startedAt: string } };
  assert.equal(read.scan.startedAt, started.startedAt);
});
