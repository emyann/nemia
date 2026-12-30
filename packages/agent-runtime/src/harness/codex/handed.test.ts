/**
 * What a walled Codex session is handed of Codex's sign-in (`codexSignInCopy`), and by the runner (`ownHomeOps`), on real files and a
 * stand-in `codex`: the bytes of the copy, the one renewal the host's Codex is asked for, and which requests are handed a home. What a copy
 * carries is `codexCopyOf`'s, proved by `contracts/codex-copied.contract.ts`, when it is renewed, written or removed `handedStepOf`'s, by
 * `contracts/handed.contract.ts`; that a wall keeps the rest is `test/wall.boundary.test.ts`'s.
 */
import { afterEach, describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Exit } from 'effect';
import { scratch } from 'test-kit/scratch';
import type { HarnessArgs } from '../args.ts';
import type { Backend } from '../backend.ts';
import { ownHomeOps, hasHome } from '../detached/own-home.ts';
import { hostBackend } from '../host.ts';
import type { SpawnRequest } from '../seam.ts';
import { codexHarness } from './codex.ts';
import { codexSignInCopy } from './handed.ts';

afterEach(() => void vi.unstubAllEnvs());

/** When a planted access token lapses, in seconds: in 2100, or already, and so due a renewal. */
const [FRESH, LAPSED] = [4_102_444_800, 1];
const REFRESH = 'planted-refresh';
const REFRESH_KEY = '"refresh_token":"planted-refresh"';

/** An access token as ChatGPT gives one, saying when it lapses. */
const tokenOf = (exp: number) => ['h', Buffer.from(JSON.stringify({ exp })).toString('base64url'), 's'].join('.');
const chatgpt = (exp: number) => ({
  auth_mode: 'chatgpt',
  OPENAI_API_KEY: null,
  tokens: { id_token: 'id', access_token: tokenOf(exp), refresh_token: REFRESH, account_id: 'acct' },
  last_refresh: '2026-12-01T00:00:00Z',
  odd: 'unknown-field',
});

/**
 * An engine's root, the host's Codex home, its sign-in as `plant` leaves it, and a `codex` that is signed in, notes each ask of its
 * app-server under `asks` and answers it by `renews`, a line of shell run once it is asked to renew.
 */
const machine = (renews = 'exit 1') => {
  const [root, host, bin] = [scratch('ae-codex-root-'), scratch('ae-codex-host-'), scratch('ae-codex-bin-')];
  vi.stubEnv('CODEX_HOME', host);
  const asks = path.join(bin, 'asks');
  const program = path.join(bin, 'codex');
  fs.writeFileSync(
    program,
    `#!/bin/sh
[ "$1" = app-server ] || exit 0
echo "$CODEX_HOME $*" >> '${asks}'
read -r _; echo '{"id":1,"result":{}}'
read -r _; read -r _
${renews}
echo '{"id":2,"result":{}}'
cat > /dev/null
`,
    { mode: 0o755 },
  );
  const plant = (signIn: unknown) =>
    fs.writeFileSync(path.join(host, 'auth.json'), typeof signIn === 'string' ? signIn : JSON.stringify(signIn));
  const file = path.join(root, 'codex-login', 'auth.json');
  return {
    root,
    host,
    bin,
    plant,
    file,
    copy: (withinMs?: number) => {
      fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
      return codexSignInCopy(() => program, withinMs)(root);
    },
    copied: () => JSON.parse(fs.readFileSync(file, 'utf8')) as { tokens?: { access_token: string }; OPENAI_API_KEY?: string },
    asked: () => (fs.existsSync(asks) ? fs.readFileSync(asks, 'utf8').trim().split('\n') : []),
  };
};

describe('codexSignInCopy: the copy carries what signs a session in, and no refresh token', () => {
  test('a ChatGPT sign-in is copied as its access token, in the mode Codex never renews', async () => {
    const { plant, copy, file, copied, asked } = machine();
    plant(chatgpt(FRESH));
    await copy().settled();
    assert.deepEqual(copied(), {
      auth_mode: 'chatgptAuthTokens',
      tokens: { id_token: 'id', access_token: tokenOf(FRESH), refresh_token: '', account_id: 'acct' },
      last_refresh: '2026-12-01T00:00:00Z',
    });
    assert.equal(fs.readFileSync(file, 'utf8').includes(REFRESH), false);
    assert.deepEqual([fs.statSync(file).mode & 0o777, fs.statSync(path.dirname(file)).mode & 0o777], [0o600, 0o700]);
    assert.deepEqual(asked(), [], 'a token with time left is not renewed');
  });

  test('a key is copied without the ChatGPT tokens a former sign-in left beside it', async () => {
    const { plant, copy, file, copied } = machine();
    plant({ ...chatgpt(LAPSED), auth_mode: 'apikey', OPENAI_API_KEY: 'sk-mine' });
    await copy().settled();
    assert.equal(copied().OPENAI_API_KEY, 'sk-mine');
    for (const word of [REFRESH, 'tokens', 'unknown-field']) assert.equal(fs.readFileSync(file, 'utf8').includes(word), false, word);
  });

  for (const [name, held] of Object.entries({
    'a file that does not decode': '{"auth_mode":"chatgpt","tokens":{"access_token":7}}',
    'a file cut short': '{"auth_mode":',
    'a mode this runtime does not know': { ...chatgpt(FRESH), auth_mode: 'later' },
  }))
    test(`REFUSED: ${name} hands nothing`, async () => {
      const { plant, copy, file } = machine();
      plant(held);
      await copy().settled();
      assert.equal(fs.existsSync(file), false);
    });

  test('a sign-out removes the copy, and a sign-in caught half written does not', async () => {
    const { host, plant, copy, file } = machine();
    plant(chatgpt(FRESH));
    const { settled, watched } = copy();
    await settled();
    plant('{"auth_mode":');
    watched.sync();
    assert.equal(fs.existsSync(file), true);
    fs.rmSync(path.join(host, 'auth.json'));
    watched.sync();
    assert.equal(fs.existsSync(file), false);
  });
});

describe('codexSignInCopy: a sign-in Codex is writing in place is waited for', () => {
  test('caught half written at a start, it leaves the copy running sessions read, which then says what was written', async () => {
    const { plant, copy, file, copied } = machine();
    plant(chatgpt(FRESH));
    await copy().settled();
    plant('');
    const settling = copy().settled();
    assert.equal(copied().tokens?.access_token, tokenOf(FRESH), 'not taken for a sign-out');
    plant(chatgpt(FRESH + 1));
    await settling;
    assert.equal(copied().tokens?.access_token, tokenOf(FRESH + 1));
    plant('{"auth_mode":');
    await copy().settled();
    assert.equal(fs.existsSync(file), false, 'one that stays so hands nothing');
  });
});

describe('codexSignInCopy: the host’s own Codex renews, and no session', () => {
  test('a token within the margin is renewed once though two sessions start together, on the host’s home', async () => {
    const at = machine('cp "$CODEX_HOME/next.json" "$CODEX_HOME/auth.json"');
    at.plant(chatgpt(LAPSED));
    fs.writeFileSync(path.join(at.host, 'next.json'), JSON.stringify(chatgpt(FRESH)));
    const copy = at.copy();
    assert.equal(copy.leftMs(Date.now()), 0);
    await Promise.all([copy.settled(), at.copy().settled()]);
    assert.deepEqual(at.asked(), [`${at.host} app-server -c cli_auth_credentials_store="file"`]);
    assert.equal(at.copied().tokens?.access_token, tokenOf(FRESH));
    assert.equal(fs.readFileSync(at.file, 'utf8').includes(REFRESH_KEY), false);
  });

  test('one that never answers is given up at its bound, and the copy says what the file holds', async () => {
    const at = machine('exec sleep 60');
    at.plant(chatgpt(LAPSED));
    await at.copy(300).settled();
    assert.equal(at.asked().length, 1);
    assert.equal(at.copied().tokens?.access_token, tokenOf(LAPSED));
  });

  test('a token handed to Codex by another program is copied, and never renewed', async () => {
    const at = machine();
    at.plant({ ...chatgpt(LAPSED), auth_mode: 'chatgptAuthTokens' });
    await at.copy().settled();
    assert.deepEqual(at.asked(), []);
    assert.equal(at.copied().tokens?.access_token, tokenOf(LAPSED));
  });
});

/** The request a session filed with `config` is started on, where the backend walls (`walls`), what `kept` adds to it asked with it. */
const startedOn = async (config: HarnessArgs, walls = true, kept: Partial<SpawnRequest> = {}) => {
  const at = machine();
  at.plant(chatgpt(FRESH));
  const requests: SpawnRequest[] = [];
  const backend = {
    declared: { ...hostBackend().declared, walls },
    place: (r) => {
      requests.push(r);
      return { argv: [] };
    },
  } satisfies Backend;
  const spec = codexHarness({ harnessBin: at.bin });
  assert.ok(hasHome(spec));
  const ops = ownHomeOps(spec, at.root, { backend });
  const exit = await Effect.runPromise(
    Effect.exit(ops.spawn({ name: 'ae/t/1', brief: 'x', cwd: at.root, harness: 'codex', config, ...kept })),
  );
  return { ...at, exit, given: requests.at(-1) };
};
const placesOf = (root: string) => ({
  sessionFolder: path.join(root, 'runs', 'codex', 'ae_t_1.own', 'codex'),
  credentialsFolder: path.join(root, 'codex-login'),
});

describe('ownHomeOps: which session is handed a home, and what its request then says', () => {
  test('a walled one is, in its run’s own folder; a kept request has its two folders worked out again', async () => {
    for (const kept of [{}, { sessionFolder: '/gone/codex', credentialsFolder: '/gone/login' }]) {
      const { root, host, given } = await startedOn({}, true, kept);
      assert.deepEqual({ sessionFolder: given?.sessionFolder, credentialsFolder: given?.credentialsFolder }, placesOf(root));
      assert.equal(given?.config?.harnessFolder, host);
    }
  });

  for (const [name, config, walls] of [
    ['an unwalled one', {}, false],
    ['a task that names its home', { env: { CODEX_HOME: '/mine' } }, true],
  ] as const)
    test(`${name} is handed nothing, and no copy is made`, async () => {
      const { root, given } = await startedOn(config, walls);
      assert.deepEqual([given?.sessionFolder, given?.credentialsFolder, given?.config], [undefined, undefined, config]);
      assert.equal(fs.existsSync(path.join(root, 'codex-login')), false);
    });

  test('REFUSED: a `worktree`, which Codex would make inside a home that is removed', async () => {
    const { exit, root } = await startedOn({ worktree: true });
    assert.ok(Exit.isFailure(exit));
    assert.equal(fs.existsSync(path.join(root, 'runs', 'codex', 'ae_t_1.json')), false, 'nothing was started');
  });
});
