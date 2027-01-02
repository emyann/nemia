/**
 * `nemia propose`, `nemia proposals approve|decline` and the session's token, against a stand-in api that answers the proposals' and the
 * roles' endpoints as `objects`' `Api` says and records every request: the token sent as `Authorization: Bearer` where
 * `WF_SESSION_TOKEN` holds one and no header otherwise; each object stamped with the version served now, absent where none is served;
 * an undo asked of the api, with the title and body the person gives; approve and decline on their endpoints; a 403 and a 401
 * refused with the exit code of every refusal; and `nemia apply` of a Role (created, then configured) and of a Proposal (refused,
 * naming `nemia propose`). The codes and the requests are asserted, never a sentence.
 */
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { ambient } from './ambient.ts';
import { scratch } from 'test-kit/scratch';
import { sessionHeaders } from '../src/client.ts';
import { configWritten } from '../src/context.ts';
import type { Said } from './served.ts';

/** The Status the api answers a refusal with. */
const status = (code: number, reason: string, message: string, cause?: string) => ({
  kind: 'Status',
  apiVersion: 'nemia/v1',
  status: 'Failure',
  code,
  reason,
  message,
  ...(cause === undefined ? {} : { details: { causes: [{ reason: cause }] } }),
});

const CLI = path.join(import.meta.dirname, '..', 'bin', 'nemia.ts');

/** A request the stand-in took: its method, its path, its query, its Authorization header and its body. */
type Took = { method: string; path: string; query: string; authorization: string | undefined; body: unknown };

const took: Took[] = [];

const meta = (name: string, namespace: string, resourceVersion: string) => ({
  name,
  namespace,
  creationTimestamp: '2026-11-01T00:00:00.000Z',
  resourceVersion,
});

const setting = { from: 'default' };

/** A Hire as the api serves it, at `version`. */
const hire = (name: string, version: string, agent: string) => ({
  apiVersion: 'nemia/v1',
  kind: 'Hire',
  metadata: meta(name, 'f1', version),
  spec: { workflow: 'tidy', step: name.split('.')[1] ?? 'build', agent },
  status: {
    filled: 'factory',
    settings: Object.fromEntries(
      ['model', 'effort', 'context', 'harness', 'permissionMode', 'allowedTools', 'disallowedTools', 'skills', 'mcp'].map((k) => [
        k,
        setting,
      ]),
    ),
  },
});

/** The hires served now, by name. */
const HIRES: Record<string, ReturnType<typeof hire>> = {
  'tidy.build': hire('tidy.build', '7', 'implementer'),
};

/** A proposal as the api serves it, of `spec`, at `phase`. */
const proposal = (name: string, phase: string, spec: unknown) => ({
  apiVersion: 'nemia/v1',
  kind: 'Proposal',
  metadata: meta(name, 'f1', '1'),
  spec,
  status: { phase, proposedBy: { agent: 'implementer' }, changes: [], widens: true },
});

/** The roles written, by name. */
const roles = new Map<string, unknown>();

const resource = (name: string, singularName: string, kind: string, namespaced = true) => ({
  name,
  singularName,
  namespaced,
  kind,
  verbs: ['get', 'list'],
});

const DISCOVERY = {
  apiVersion: 'nemia/v1',
  kind: 'APIResourceList',
  groupVersion: 'nemia/v1',
  resources: [
    resource('hires', 'hire', 'Hire'),
    resource('workflows', 'workflow', 'Workflow'),
    resource('cards', 'card', 'Card'),
    resource('proposals', 'proposal', 'Proposal'),
    resource('roles', 'role', 'Role'),
  ],
};

/** What the stand-in answers `method` `url` with `body`, by `authorization`: a status and a JSON body. */
function answer(method: string, url: string, body: unknown, authorization: string | undefined) {
  if (authorization === 'Bearer stale')
    return [401, status(401, 'Unauthorized', 'the session ended', 'SessionEnded')] satisfies [number, unknown];
  if (method === 'GET' && url === '/api') return [200, DISCOVERY] satisfies [number, unknown];
  const hired = /^\/api\/namespaces\/f1\/hires\/([^/]+)$/.exec(url);
  if (method === 'GET' && hired) {
    const one = HIRES[hired[1] ?? ''];
    return (one ? [200, one] : [404, status(404, 'NotFound', 'none')]) satisfies [number, unknown];
  }
  if (method === 'POST' && url === '/api/namespaces/f1/proposals')
    return [201, proposal('implementer-ab12c', 'waiting', body)] satisfies [number, unknown];
  if (method === 'POST' && url === '/api/namespaces/f1/proposals/implementer-old01/undo')
    return [201, proposal('implementer-undo1', 'waiting', { objects: [], title: 'Undo implementer-old01' })] satisfies [number, unknown];
  if (method === 'GET' && url.startsWith('/api/namespaces/f1/proposals/'))
    return [404, status(404, 'NotFound', 'none')] satisfies [number, unknown];
  const judged = /^\/api\/namespaces\/f1\/proposals\/([^/]+)\/(approve|decline)$/.exec(url);
  if (method === 'POST' && judged) {
    if (judged[1] === 'implementer-nope1')
      return [403, status(403, 'Forbidden', 'the proposal escalates', 'Escalates')] satisfies [number, unknown];
    return [200, proposal(judged[1] ?? '', judged[2] === 'approve' ? 'applied' : 'declined', { objects: [], title: 'Tidy up' })] satisfies [
      number,
      unknown,
    ];
  }
  const roled = /^\/api\/namespaces\/f1\/roles\/([^/]+)$/.exec(url);
  if (roled) {
    const name = roled[1] ?? '';
    if (method === 'PUT') roles.set(name, body);
    const spec = roles.get(name);
    if (spec === undefined) return [404, status(404, 'NotFound', 'none')] satisfies [number, unknown];
    return [
      200,
      { apiVersion: 'nemia/v1', kind: 'Role', metadata: meta(name, 'f1', String(took.length)), spec, status: { origin: 'user' } },
    ] satisfies [number, unknown];
  }
  return [404, {}] satisfies [number, unknown];
}

const stub = http.createServer((req, res) => {
  let text = '';
  req.on('data', (chunk) => (text += chunk));
  req.on('end', () => {
    const body: unknown = text === '' ? undefined : JSON.parse(text);
    const { pathname: url, search: query } = new URL(req.url ?? '/', 'http://stub');
    took.push({ method: req.method ?? '', path: url, query, authorization: req.headers.authorization, body });
    const [status, said] = answer(req.method ?? '', url, body, req.headers.authorization);
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(said));
  });
});
await new Promise<void>((resolve) => stub.listen(0, '127.0.0.1', resolve));
afterAll(() => {
  stub.closeAllConnections();
  stub.close();
});

const root = path.join(scratch('nemia-propose-'), 'store');
fs.mkdirSync(root, { recursive: true });
fs.writeFileSync(path.join(root, 'daemon.json'), JSON.stringify({ url: `http://127.0.0.1:${(stub.address() as AddressInfo).port}` }));

/** A config folder of no context: `ambient()` drops `XDG_CONFIG_HOME`, which leaves the person's own, whose `local-token` would be sent. */
const NO_CONFIG = scratch('nemia-propose-config-');

/** `nemia argv` on the stand-in, with `token` as `WF_SESSION_TOKEN` where given, else none in its environment; `stdin` its input. */
function nemia(argv: readonly string[], { token, stdin }: { token?: string; stdin?: string } = {}) {
  const env = {
    ...ambient(),
    WF_ROOT: root,
    XDG_CONFIG_HOME: NO_CONFIG,
    NEMIA_DAEMON_START: 'off',
    ...(token !== undefined ? { WF_SESSION_TOKEN: token } : {}),
  };
  const run = spawn(process.execPath, [CLI, ...argv], { env, stdio: ['pipe', 'pipe', 'pipe'] });
  let out = '';
  let err = '';
  run.stdout.on('data', (chunk) => (out += chunk));
  run.stderr.on('data', (chunk) => (err += chunk));
  run.stdin.end(stdin ?? '');
  return new Promise((resolve, reject) => {
    run.on('error', reject);
    run.on('close', (code) => resolve({ code, out, err }));
  }) satisfies Promise<Said>;
}

/** The requests `run` sent, of those the stand-in took. */
async function sent(run: () => Promise<Said>) {
  const from = took.length;
  const said = await run();
  return { said, requests: took.slice(from) } satisfies { said: Said; requests: Took[] };
}

const HIRES_FILE = [
  'apiVersion: nemia/v1\nkind: Hire\nmetadata:\n  name: tidy.build\nspec:\n  workflow: tidy\n  step: build\n  agent: shipper\n',
  'apiVersion: nemia/v1\nkind: Hire\nmetadata:\n  name: tidy.fresh\nspec:\n  workflow: tidy\n  step: fresh\n  agent: shipper\n',
].join('---\n');

test('`sessionHeaders`: Bearer WF_SESSION_TOKEN where it holds one, else the remote context’s token, else the store’s credential here, else none', () => {
  const here = { XDG_CONFIG_HOME: scratch('nemia-headers-config-'), WF_ROOT: scratch('nemia-headers-store-') };
  assert.deepEqual(sessionHeaders({ ...here, WF_SESSION_TOKEN: 'tok' }), { authorization: 'Bearer tok' });
  assert.deepEqual(sessionHeaders({ ...here, WF_SESSION_TOKEN: '' }), {});
  assert.deepEqual(sessionHeaders(here), {});
  fs.writeFileSync(path.join(here.WF_ROOT, 'credential'), 'kept-here\n', { mode: 0o600 });
  assert.deepEqual(sessionHeaders(here), { authorization: 'Bearer kept-here' });
  assert.deepEqual(sessionHeaders({ ...here, WF_SESSION_TOKEN: 'tok' }), { authorization: 'Bearer tok' });
  configWritten({ contexts: [{ name: 'vps', server: 'http://vps:7777', token: 'person' }], current: 'vps' }, here);
  assert.deepEqual(sessionHeaders(here), { authorization: 'Bearer person' });
  assert.deepEqual(sessionHeaders({ ...here, WF_SESSION_TOKEN: 'tok' }), { authorization: 'Bearer tok' });
});

test('propose sends every request with the session token, each object at the version served now, absent where none is', async () => {
  const { said, requests } = await sent(() =>
    nemia(['propose', '-f', '-', '-n', 'f1', '--at', 'run-end', '--title', 'Tidy up', '--body', 'It tidies the hires.'], {
      token: 'tok',
      stdin: HIRES_FILE,
    }),
  );
  assert.equal(said.code, 0, said.err);
  assert.ok(requests.length > 0);
  for (const r of requests) assert.equal(r.authorization, 'Bearer tok', `${r.method} ${r.path}`);
  const post = requests.find((r) => r.method === 'POST' && r.path === '/api/namespaces/f1/proposals');
  assert.deepEqual(post?.body, {
    objects: [
      {
        apiVersion: 'nemia/v1',
        kind: 'Hire',
        metadata: { name: 'tidy.build', namespace: 'f1', resourceVersion: '7' },
        spec: { workflow: 'tidy', step: 'build', agent: 'shipper' },
      },
      {
        apiVersion: 'nemia/v1',
        kind: 'Hire',
        metadata: { name: 'tidy.fresh', namespace: 'f1' },
        spec: { workflow: 'tidy', step: 'fresh', agent: 'shipper' },
      },
    ],
    applyAt: 'run-end',
    title: 'Tidy up',
    body: 'It tidies the hires.',
  });
  assert.match(said.out, /^proposals\/implementer-ab12c waiting\b/m);
  assert.match(said.out, /nemia proposals approve implementer-ab12c -n f1$/m, 'a waiting proposal names the line that approves it');
  assert.match(said.out, /^ {2}board: \/factories\/f1\/proposals\/implementer-ab12c$/m, 'the proposal names its page on the board');
});

test('propose --objects: the objects given on the line, as JSON, are proposed as a file of them would be', async () => {
  const inline = JSON.stringify({
    apiVersion: 'nemia/v1',
    kind: 'Hire',
    metadata: { name: 'tidy.fresh' },
    spec: { workflow: 'tidy', step: 'fresh', agent: 'shipper' },
  });
  const { said, requests } = await sent(() =>
    nemia(['propose', '--objects', inline, '--title', 'Hire fresh', '-n', 'f1', '--at', 'run-end'], { token: 'tok' }),
  );
  assert.equal(said.code, 0, said.err);
  const post = requests.find((r) => r.method === 'POST' && r.path === '/api/namespaces/f1/proposals');
  assert.deepEqual(post?.body, {
    objects: [
      {
        apiVersion: 'nemia/v1',
        kind: 'Hire',
        metadata: { name: 'tidy.fresh', namespace: 'f1' },
        spec: { workflow: 'tidy', step: 'fresh', agent: 'shipper' },
      },
    ],
    applyAt: 'run-end',
    title: 'Hire fresh',
  });
});

test('propose sends the edits a file gives in place of a spec, at the version it says; edits that do not read are refused, none sent', async () => {
  const text = (edits: string) =>
    `apiVersion: nemia/v1\nkind: Workflow\nmetadata:\n  name: build\n  resourceVersion: '4'\nedits:\n${edits}`;
  const asked = ['propose', '-f', '-', '-n', 'f1', '--title', 'Plan twice'];
  const { said, requests } = await sent(() =>
    nemia(asked, { stdin: text('  - step: plan\n    old: Plan it.\n    new: Plan it twice.\n') }),
  );
  assert.equal(said.code, 0, said.err);
  const post = requests.find((r) => r.method === 'POST');
  assert.deepEqual((post?.body as { objects?: unknown } | undefined)?.objects, [
    {
      apiVersion: 'nemia/v1',
      kind: 'Workflow',
      metadata: { name: 'build', namespace: 'f1', resourceVersion: '4' },
      edits: [{ step: 'plan', old: 'Plan it.', new: 'Plan it twice.' }],
    },
  ]);
  const wrong = await sent(() => nemia(asked, { stdin: text('  - path: plan.md\n    old: Plan it.\n') }));
  assert.equal(wrong.said.code, 2, wrong.said.err);
  assert.equal(wrong.requests.filter((r) => r.method === 'POST').length, 0);
});

test('propose with no title is refused before any request; --why is no option', async () => {
  const none = await sent(() => nemia(['propose', '-f', '-', '-n', 'f1'], { token: 'tok', stdin: HIRES_FILE }));
  assert.equal(none.said.code, 2);
  assert.equal(none.requests.length, 0);
  const why = await sent(() =>
    nemia(['propose', '-f', '-', '-n', 'f1', '--title', 'x', '--why', 'old'], { token: 'tok', stdin: HIRES_FILE }),
  );
  assert.equal(why.said.code, 2);
  assert.equal(why.requests.length, 0);
});

test('propose --dry-run asks the api for every check and no write, and says so; beside --undo it is refused before any request', async () => {
  const dry = await sent(() => nemia(['propose', '-f', '-', '-n', 'f1', '--title', 'Tidy up', '--dry-run'], { stdin: HIRES_FILE }));
  assert.equal(dry.said.code, 0, dry.said.err);
  assert.deepEqual(
    dry.requests.filter((r) => r.method !== 'GET').map((r) => [r.path, r.query]),
    [['/api/namespaces/f1/proposals', '?dryRun=All']],
  );
  assert.match(dry.said.out, /\(dry run\)$/m);
  const undo = await sent(() => nemia(['propose', '--undo', 'implementer-old01', '-n', 'f1', '--dry-run']));
  assert.equal(undo.said.code, 2, undo.said.err);
  assert.equal(undo.requests.length, 0);
});

test('propose --body takes a text that opens with a dash, a list as Markdown writes one', async () => {
  const { said, requests } = await sent(() => nemia(['propose', '--undo', 'implementer-old01', '-n', 'f1', '--body', '- a list']));
  assert.equal(said.code, 0, said.err);
  assert.deepEqual(requests[1]?.body, { body: '- a list' });
});

test('with WF_SESSION_TOKEN unset or empty and no credential in the store, no request carries an Authorization header', async () => {
  for (const token of [undefined, '']) {
    const { said, requests } = await sent(() =>
      nemia(['propose', '-f', '-', '-n', 'f1', '--title', 'Tidy up'], { ...(token !== undefined ? { token } : {}), stdin: HIRES_FILE }),
    );
    assert.equal(said.code, 0, said.err);
    assert.ok(requests.length > 0);
    for (const r of requests) assert.equal(r.authorization, undefined, `${r.method} ${r.path} token=${String(token)}`);
  }
});

test('propose --undo: one request to the undo endpoint, with the title and body the person gives and none where they give none', async () => {
  const bare = await sent(() => nemia(['propose', '--undo', 'implementer-old01', '-n', 'f1']));
  assert.equal(bare.said.code, 0, bare.said.err);
  assert.deepEqual(
    bare.requests.map((r) => `${r.method} ${r.path}`),
    ['GET /api/health', 'POST /api/namespaces/f1/proposals/implementer-old01/undo'],
  );
  assert.deepEqual(bare.requests[1]?.body, {});
  assert.match(bare.said.out, /^proposals\/implementer-undo1 waiting\b/m);
  const titled = await sent(() =>
    nemia(['propose', '--undo', 'implementer-old01', '-n', 'f1', '--title', 'Put it back', '--body', 'Why.']),
  );
  assert.equal(titled.said.code, 0, titled.said.err);
  assert.deepEqual(titled.requests[1]?.body, { title: 'Put it back', body: 'Why.' });
});

test('proposals approve and decline call their endpoints, each printing the phase it answered', async () => {
  for (const [action, phase] of [
    ['approve', 'applied'],
    ['decline', 'declined'],
  ] as const) {
    const { said, requests } = await sent(() => nemia(['proposals', action, 'implementer-ab12c', '-n', 'f1']));
    assert.equal(said.code, 0, said.err);
    assert.deepEqual(
      requests.map((r) => `${r.method} ${r.path}`),
      ['GET /api/health', `POST /api/namespaces/f1/proposals/implementer-ab12c/${action}`],
      'its readiness asked first, then the one request',
    );
    assert.match(said.out, new RegExp(`^proposals/implementer-ab12c ${phase}\\b`, 'm'));
  }
});

test('proposals approve and decline send whose decision it was as the flags say it, and an approval with neither sends nothing of it', async () => {
  const body = async (...argv: string[]) => (await sent(() => nemia(['proposals', ...argv, '-n', 'f1']))).requests.at(-1)?.body;
  assert.deepEqual(await body('approve', 'implementer-ab12c', '--own'), { decided: { how: 'own' } });
  assert.deepEqual(await body('decline', 'implementer-ab12c', '--word-of', 'ann'), { decided: { how: 'relayed', of: 'ann' } });
  assert.equal(JSON.stringify((await body('approve', 'implementer-ab12c')) ?? null).includes('decided'), false);
});

test('proposals decline --message sends the words, none sends an empty body, and blank ones exit 2 with no decline sent', async () => {
  const decline = ['proposals', 'decline', 'implementer-ab12c', '-n', 'f1'];
  const worded = await sent(() => nemia([...decline, '--message', 'Twice is enough.']));
  assert.equal(worded.said.code, 0, worded.said.err);
  assert.deepEqual(worded.requests.at(-1)?.body, { message: 'Twice is enough.' });
  const bare = await sent(() => nemia(decline));
  assert.deepEqual(bare.requests.at(-1)?.body, {});
  const blank = await sent(() => nemia([...decline, '--message', ' ']));
  assert.equal(blank.said.code, 2, blank.said.err);
  assert.ok(blank.requests.every((r) => r.method === 'GET'));
});

test('REFUSED: a 403 Forbidden and a 401 Unauthorized each exit 2, as every refusal of the api', async () => {
  const forbidden = await nemia(['proposals', 'approve', 'implementer-nope1', '-n', 'f1'], { token: 'tok' });
  assert.equal(forbidden.code, 2, forbidden.err);
  assert.equal(forbidden.out, '');
  const unknown = await nemia(['proposals', 'decline', 'implementer-ab12c', '-n', 'f1'], { token: 'stale' });
  assert.equal(unknown.code, 2, unknown.err);
  assert.equal(unknown.out, '');
});

test('REFUSED: propose of a kind no proposal changes (a Card) exits 2 naming `nemia apply`; no file and no undo exits 2', async () => {
  const card = await nemia(['propose', '-f', '-', '-n', 'f1', '--title', 'A card'], {
    stdin: 'apiVersion: nemia/v1\nkind: Card\nmetadata:\n  name: c\nspec:\n  body: x\n',
  });
  assert.equal(card.code, 2, card.err);
  assert.match(card.err, /nemia apply -f/);
  const none = await nemia(['propose', '-n', 'f1']);
  assert.equal(none.code, 2, none.err);
  assert.match(none.err, /nemia propose -f/);
});

test('apply of a Role: created by its PUT where none is, then configured, and unchanged when it says the same', async () => {
  const role = (verbs: string) =>
    `apiVersion: nemia/v1\nkind: Role\nmetadata:\n  name: reader\n  namespace: f1\nspec:\n  rules:\n    - resources: [runs]\n      resourceNames: []\n      verbs: [${verbs}]\n`;
  const made = await sent(() => nemia(['apply', '-f', '-'], { stdin: role('get') }));
  assert.equal(made.said.code, 0, made.said.err);
  assert.equal(made.said.out, 'roles/reader created\n');
  assert.ok(made.requests.some((r) => r.method === 'PUT' && r.path === '/api/namespaces/f1/roles/reader'));
  const changed = await nemia(['apply', '-f', '-'], { stdin: role('get, list') });
  assert.equal(changed.out, 'roles/reader configured\n');
  const again = await nemia(['apply', '-f', '-'], { stdin: role('get, list') });
  assert.equal(again.out, 'roles/reader unchanged\n');
});

test('REFUSED: apply of a Proposal exits 2 naming `nemia propose`, and writes nothing', async () => {
  const { said, requests } = await sent(() =>
    nemia(['apply', '-f', '-'], {
      stdin: 'apiVersion: nemia/v1\nkind: Proposal\nmetadata:\n  name: mine\n  namespace: f1\nspec:\n  title: mine\n  objects: []\n',
    }),
  );
  assert.equal(said.code, 2, said.err);
  assert.match(said.err, /nemia propose/);
  assert.ok(requests.every((r) => r.method === 'GET'));
});

test('`nemia propose --help` and `nemia proposals approve|decline --help` are their own; `--local` is refused exit 2 by the route, naming the command without it', async () => {
  for (const verb of ['propose', 'proposals approve', 'proposals decline']) {
    const help = await nemia([...verb.split(' '), '--help']);
    assert.equal(help.code, 0, help.err);
    assert.match(help.out, new RegExp(`^\\s*nemia ${verb} `));
    const local = await nemia([...verb.split(' '), '--local']);
    assert.equal(local.code, 2, local.err);
    assert.match(local.err, new RegExp(`\`nemia ${verb}\``));
  }
});
