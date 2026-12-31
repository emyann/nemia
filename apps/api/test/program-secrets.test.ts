/**
 * A program and the Secrets of its factory, at the api, over the programs' controller itself (`programsBeatAt`): a program given a role on
 * the keys of Secrets alone sets a value with its own session token, and a second program that names the key, which waited for it, is filed
 * and holds it. A step's session is refused the same call though its role grants it; so is the program every other write, and a Secret of
 * another factory. A command it asks is given the keys its own definition names and no other. What it reads back is which keys are set,
 * when and by whom. And the value planted is in none of what Nemia writes or says of it: the message of the program that waits, the audit
 * entry, the feed, the programs' status, who set the key, a refusal and a line logged.
 */
import { causeOf, PERSON_TOKEN, root, userToken } from './harness.ts';
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Schema } from 'effect';
import { scratch } from 'test-kit/scratch';
import { testEngine } from 'agent-runtime/testing';
import { keepSteps, plantFactory, plantRun, programsBeatAt, sessionSecrets, testPlace } from 'agent-orchestrator/testing';
import { RoleDoor, StoreRoot, TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import { Program, Secret, type AuditEventList } from 'objects';
import { appOver, eachTest, engineFor } from './placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

const MARK = 'marker-51e0dd';
const TOKEN = { valueFrom: { secretKeyRef: { name: 'github', key: 'token' } } };
const SINCE = '2026-12-31T06:00:00.000Z';

const send = (method: string, url: string, token: string, body?: unknown) =>
  app().request(url, {
    method,
    headers: {
      'content-type': 'application/json',
      'sec-fetch-site': 'same-origin',
      origin: 'http://localhost:5173',
      host: '127.0.0.1:8787',
      authorization: `Bearer ${token}`,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

/** The factory `name` with the programs `programs` in its tree, at refuse, so that what no role grants is refused. */
const factory = async (name: string, programs: Readonly<Record<string, unknown>>) => {
  const tree = path.join(root, 'factories', name, 'tree');
  fs.mkdirSync(tree, { recursive: true });
  fs.writeFileSync(path.join(tree, 'factory.json'), JSON.stringify({ workflows: [], hires: {}, programs }));
  plantFactory(root, name, JSON.stringify({ volumes: [], template: { source: root, version: '1.0.0', params: {} } }));
  assert.equal((await send('PUT', `/api/factories/${name}/access`, PERSON_TOKEN, { mode: 'refuse' })).status, 200);
};

/**
 * The Role of `namespace` that sets the keys of its Secrets and reads which are set, bound to the program and the agent `name`, with
 * the rules `more`.
 */
const setsSecrets = (
  namespace: string,
  name: string,
  more: readonly { resources: string[]; resourceNames: string[]; verbs: ['create'] }[] = [],
) =>
  Effect.runSync(
    Effect.gen(function* () {
      const door = yield* RoleDoor;
      const at = { namespace, name: 'secret-setter', since: SINCE };
      yield* door.roles.write({
        ...at,
        spec: {
          rules: [
            { resources: ['secrets/keys'], resourceNames: [], verbs: ['update'] },
            { resources: ['secrets'], resourceNames: [], verbs: ['get', 'list'] },
            ...more,
          ],
        },
      });
      yield* door.bindings.write({
        ...at,
        spec: {
          roleRef: { kind: 'Role', name: 'secret-setter' },
          subjects: [
            { kind: 'Program', name },
            { kind: 'Agent', name },
          ],
        },
      });
    }).pipe(Effect.provideService(StoreRoot, root)),
  );

const beat = () => programsBeatAt(root, engineFor(standIn()));

/** The task the controller filed for the program `name`, the last where it filed several. */
const taskOf = (name: string) =>
  standIn()
    .specs.filter((spec) => (spec.id ?? '').includes(`-${name}-`))
    .at(-1);

/** The session token of the program `name`, minted by the controller as it filed its task. */
const tokenOf = (name: string) => {
  const task = taskOf(name)?.id ?? assert.fail(`${name} is filed`);
  standIn().settle(task, 'working');
  return Effect.runSync(
    Effect.gen(function* () {
      const { tokens } = yield* TokenDoor;
      return yield* tokens.mint((yield* tokens.of(task)) ?? assert.fail('its token is kept'));
    }).pipe(Effect.provide(tokenDoorAt(root))),
  );
};

/** The value the program `name` is given as `variable`, asked as the engine asks it. */
const heldBy = (name: string, variable: string) => {
  const task = taskOf(name);
  const { secretEnv = {} } = (task?.config ?? {}) as { secretEnv?: Record<string, string> };
  return sessionSecrets(root)(secretEnv[variable] ?? '', task?.id ?? '');
};

const programRead = async (namespace: string, name: string) =>
  Schema.decodeUnknownSync(Program)(await (await send('GET', `/api/namespaces/${namespace}/programs/${name}`, PERSON_TOKEN)).json());

test('a program with a role on the keys of Secrets sets a value a second program waited for, which then holds it', async () => {
  const OWN = { valueFrom: { secretKeyRef: { name: 'vault', key: 'login' } } };
  await factory('mill', {
    vault: { run: 'node vault.mjs', writes: [], env: { VAULT_LOGIN: OWN } },
    reader: { run: 'node reader.mjs', writes: [], env: { GITHUB_TOKEN: TOKEN, LEVEL: 'info' } },
  });
  setsSecrets('mill', 'vault');
  await beat();
  assert.equal(taskOf('reader'), undefined, 'it is not filed while its key has no value');
  const waiting = await programRead('mill', 'reader');
  assert.equal(waiting.status?.phase, 'Waiting');
  assert.match(waiting.status?.message ?? '', /token.*github.*nemia factory secret set mill github token/);
  const own = (await programRead('mill', 'vault')).status;
  assert.equal(own?.phase, 'Waiting');
  const alike = (waiting.status?.message ?? '').replaceAll('GITHUB_TOKEN', 'VAULT_LOGIN').replaceAll('github', 'vault');
  const shared = alike.replaceAll('token', 'login');
  assert.ok(own?.message?.startsWith(shared), own?.message);
  assert.ok((own?.message ?? '').length > shared.length, 'it is told besides that its role sets no first value');
  const first = { value: 'first' };
  assert.equal((await send('PUT', '/api/namespaces/mill/secrets/vault/keys/login', PERSON_TOKEN, first)).status, 200);
  await beat();

  const vault = tokenOf('vault');
  const set = await send('PUT', '/api/namespaces/mill/secrets/github/keys/token', vault, { value: MARK });
  assert.equal(set.status, 200, await set.clone().text());
  await beat();
  assert.equal(heldBy('reader', 'GITHUB_TOKEN'), MARK);
  assert.deepEqual((await programRead('mill', 'reader')).spec.env, { GITHUB_TOKEN: TOKEN, LEVEL: 'info' });

  const read = await send('GET', '/api/namespaces/mill/secrets/github', vault);
  const [key] = Schema.decodeUnknownSync(Secret)(await read.json()).status.keys;
  assert.deepEqual([key?.key, key?.setBy, typeof key?.setAt], ['token', 'system:program:mill:vault', 'string']);
  assert.deepEqual(key?.usedBy, [{ kind: 'Program', name: 'reader', as: 'GITHUB_TOKEN' }]);
});

test('REFUSED: the same call of a step whose role grants it, and of the program every other write and another factory', async () => {
  await factory('press', { vault: { run: 'node vault.mjs', writes: [] } });
  await factory('yard', {});
  setsSecrets('press', 'vault');
  await beat();
  const vault = tokenOf('vault');
  const task = 't-press-step';
  plantRun(
    root,
    'r-1',
    JSON.stringify({
      id: 'r-1',
      factory: 'press',
      repo: '/code/app',
      workspace: '/code/app',
      baseRef: 'abc123',
      branch: 'main',
      isolate: true,
      brief: '# Set it',
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt: SINCE,
      stepsFiles: keepSteps(root, [{ name: 'build', after: [], body: 'build it.' }]),
      steps: { build: { taskId: task } },
    }),
  );
  Effect.runSync(engineFor(standIn()).file({ id: task, brief: 'Do it.', cwd: '/code/app', harness: 'claude' }));
  standIn().settle(task, 'working');
  const step = Effect.runSync(
    Effect.flatMap(TokenDoor, (door) =>
      door.tokens.mint({ agent: 'vault', holds: 'agent', factory: 'press', run: 'r-1', workflow: null, step: 'build', attempt: 1, task }),
    ).pipe(Effect.provide(tokenDoorAt(root))),
  );
  const KEY = '/api/namespaces/press/secrets/github/keys/token';
  const barred = await send('PUT', KEY, step, { value: MARK });
  assert.deepEqual([barred.status, causeOf(await barred.json())?.reason], [403, 'PersonOnly']);
  for (const [method, url, body] of [
    ['DELETE', KEY, undefined],
    ['DELETE', '/api/namespaces/press/secrets/github', undefined],
    ['PUT', '/api/namespaces/yard/secrets/github/keys/token', { value: MARK }],
    ['GET', '/api/namespaces/yard/secrets', undefined],
    ['POST', '/api/namespaces/press/cards', { body: 'a card' }],
    ['POST', '/api/namespaces/press/programs/vault/restart', {}],
  ] as const) {
    const res = await send(method, url, vault, body);
    assert.deepEqual([url, res.status, causeOf(await res.json())?.reason], [url, 403, 'Ungranted']);
  }
});

test('a value a program sets is in nothing Nemia writes or says of it', async () => {
  const logged = (['log', 'info', 'warn', 'error'] as const).map((level) => vi.spyOn(console, level));
  const written = [vi.spyOn(process.stdout, 'write'), vi.spyOn(process.stderr, 'write')];
  await factory('forge', {
    vault: { run: 'node vault.mjs', writes: [] },
    reader: {
      run: 'node reader.mjs',
      writes: [],
      env: { GITHUB_TOKEN: TOKEN, NPM_TOKEN: { valueFrom: { secretKeyRef: { name: 'npm', key: 'token' } } } },
    },
  });
  setsSecrets('forge', 'vault');
  await beat();
  const vault = tokenOf('vault');
  const KEY = '/api/namespaces/forge/secrets/github/keys/token';
  const answers: string[] = [];
  for (const [method, url, token, body, status] of [
    ['PUT', KEY, vault, { value: `${MARK}\${HOME}` }, 422],
    ['PUT', '/api/namespaces/mill/secrets/github/keys/token', vault, { value: MARK }, 403],
    ['PUT', KEY, vault, { value: MARK }, 200],
    ['GET', '/api/namespaces/forge/secrets', vault, undefined, 200],
    ['GET', '/api/namespaces/forge/programs', PERSON_TOKEN, undefined, 200],
    ['GET', '/api/auditevents', PERSON_TOKEN, undefined, 200],
    ['GET', '/api/events', PERSON_TOKEN, undefined, 200],
  ] as const) {
    const res = await send(method, url, token, body);
    const text = await res.text();
    assert.equal(res.status, status, `${method} ${url}: ${text}`);
    answers.push(text);
  }
  await beat();
  assert.equal((await programRead('forge', 'reader')).status?.phase, 'Waiting', 'its other key has no value yet');
  answers.push(JSON.stringify(await programRead('forge', 'reader')));
  const audited = (JSON.parse(answers[5] ?? '{}') as AuditEventList).items.map((one) => JSON.stringify(one));
  assert.ok(audited.some((one) => one.includes('system:program:forge:vault') && one.includes('github') && one.includes('token')));
  const said = JSON.stringify([answers, [...logged, ...written].map((spy) => spy.mock.calls.map((call) => String(call[0])))]);
  assert.equal(said.includes(MARK), false);
});

test('a command a program asks is given a key its own definition names, and refused another key of the same Secret', async () => {
  const repo = fs.realpathSync(scratch('nemia-api-program-exec-'));
  stand().world.repository(repo, { 'README.md': 'x' });
  await factory('dock', { runner: { run: 'node runner.mjs', writes: [], env: { GITHUB_TOKEN: TOKEN } } });
  setsSecrets('dock', 'runner', [{ resources: ['runs/exec'], resourceNames: [], verbs: ['create'] }]);
  plantRun(
    root,
    'r-dock',
    JSON.stringify({
      id: 'r-dock',
      factory: 'dock',
      repo,
      workspace: repo,
      baseRef: 'abc123',
      branch: 'main',
      isolate: true,
      brief: '# Ship it',
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt: SINCE,
      stepsFiles: keepSteps(root, [{ name: 'build', after: [], body: 'build it.' }]),
      steps: { build: { taskId: null } },
    }),
  );
  for (const key of ['token', 'other'])
    assert.equal((await send('PUT', `/api/namespaces/dock/secrets/github/keys/${key}`, PERSON_TOKEN, { value: MARK })).status, 200);
  await beat();
  const runner = tokenOf('runner');
  const asked = (key: string) =>
    send('POST', '/api/namespaces/dock/runs/r-dock/exec', runner, {
      command: 'true',
      env: { ANY_NAME: { valueFrom: { secretKeyRef: { name: 'github', key } } } },
    });
  const lines = () => standIn().specs.filter((spec) => spec.harness === 'check');
  const refused = await asked('other');
  assert.deepEqual([refused.status, causeOf(await refused.json())?.reason, lines().length], [403, 'NotAllowed', 0]);
  const given = await asked('token');
  assert.equal(given.status, 200);
  const line = lines()[0] ?? assert.fail('no command was filed');
  assert.deepEqual((line.config as { secretEnv?: unknown }).secretEnv, { ANY_NAME: 'secret/dock/github/token' });
  standIn().settle(line.id, 'succeeded');
  await given.text();
});

test('one press starts a program again, and one it could not start again is refused and goes on', async () => {
  await factory('loom', { reader: { run: 'node reader.mjs', writes: [], env: { GITHUB_TOKEN: TOKEN } } });
  const KEY = '/api/namespaces/loom/secrets/github/keys/token';
  const RESTART = '/api/namespaces/loom/programs/reader/restart';
  const filed = () => standIn().specs.filter((spec) => spec.id === taskOf('loom-reader')?.id).length;
  assert.equal((await send('PUT', KEY, PERSON_TOKEN, { value: 'first' })).status, 200);
  await beat();
  const id = taskOf('loom-reader')?.id ?? assert.fail('it is filed');
  standIn().settle(id, 'working');
  assert.equal((await send('DELETE', KEY, PERSON_TOKEN)).status, 200);
  const refused = await send('POST', RESTART, PERSON_TOKEN, {});
  assert.deepEqual([refused.status, causeOf(await refused.json())?.reason], [409, 'SecretAwaited']);
  assert.deepEqual(standIn().stopped, []);
  assert.equal((await send('PUT', KEY, PERSON_TOKEN, { value: 'second' })).status, 200);
  const asked = await send('POST', RESTART, PERSON_TOKEN, {});
  assert.equal(asked.status, 200, await asked.clone().text());
  assert.equal(Schema.decodeUnknownSync(Program)(await asked.json()).status?.phase, 'Waiting');
  assert.deepEqual(standIn().stopped, [id]);
  await beat();
  assert.equal(filed(), 1, 'nothing is filed beside a process that still ends');
  standIn().settle(id, 'stopped');
  await beat();
  assert.deepEqual([filed(), heldBy('loom-reader', 'GITHUB_TOKEN')], [2, 'second']);
});

test('REFUSED: a program factories share, to whoever holds a role in one of them alone; the owner starts it again', async () => {
  const lander = { run: 'node lander.mjs', writes: [], shared: true };
  await factory('acorn', { lander });
  await factory('birch', { lander });
  Effect.runSync(
    Effect.gen(function* () {
      yield* (yield* RoleDoor).bindings.write({
        namespace: 'acorn',
        name: 'ann',
        since: SINCE,
        spec: { roleRef: { kind: 'ClusterRole', name: 'admin' }, subjects: [{ kind: 'User', name: 'ann' }] },
      });
    }).pipe(Effect.provideService(StoreRoot, root)),
  );
  await beat();
  const id = taskOf('lander')?.id ?? assert.fail('it is filed');
  standIn().settle(id, 'working');
  const RESTART = '/api/namespaces/acorn/programs/lander/restart';
  const refused = await send('POST', RESTART, userToken('token-ann', 'ann'), {});
  assert.deepEqual([refused.status, causeOf(await refused.json())?.reason], [403, 'Ungranted']);
  assert.deepEqual(standIn().stopped, []);
  assert.equal((await send('POST', RESTART, PERSON_TOKEN, {})).status, 200);
  assert.deepEqual(standIn().stopped, [id]);
});
