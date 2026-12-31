/**
 * A user's standing tokens in the store's keyspace: minted once under a name and a user and answered once, kept as the row its
 * digest names and never in
 * the clear, in a keyspace readable by its owner alone in a folder only its owner opens; listed by name and date, never by digest; two
 * mints of one name at once making one token and one `AlreadyExists`; removed by name; and a token file of before the keyspace imported.
 * Refusals are asserted by their kind and exit code, never by their sentence. Who a request presenting one is, before and after its
 * removal, is `test/session-token.test.ts`'s. And the store's credential, as the daemon puts it in place at its start: the file
 * written 0600 holding a token the store keeps as the owner's under `local`; a live one left as it is; and a new one minted where the
 * file's token was retired, is another user's, or the file holds no token at all. Session tokens are plain rows read by digest and paged
 * and removed by task, and minting one moves no revision.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { seamUses, sourcesUnder } from 'test-kit/debt';
import { Effect } from 'effect';
import { AlreadyExists, Invalid, NotFound } from '../refusal/refusal.ts';
import { SESSION_SECRET } from '../filed/filed.ts';
import { engineSecretOf } from '../secret/secret.store.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { acted } from '../../test/door-walks.ts';
import { sessionTokenTasks, standingTokenNames } from '../../testing.ts';
import {
  credentialFile,
  credentialKeptNow,
  mintStandingToken,
  revokeStandingToken,
  standingOf,
  standingTokenOf,
  standingTokens,
  tokenDigest,
  TokenDoor,
  mintToken,
  readToken,
  sessionSecrets,
  tokenDoorAt,
} from './token.store.ts';

const ROOT = scratch('wf-person-tokens-');

/** A store of its own under the scratch root, so each test reads only the tokens it minted. */
const aStore = () => fs.mkdtempSync(path.join(ROOT, 'store-'));

/** Whether `act` throws the refusal `kind`, exit 2. */
const refusedAs = (act: () => unknown, kind: typeof AlreadyExists | typeof NotFound | typeof Invalid) => {
  try {
    act();
  } catch (err) {
    assert.ok(err instanceof kind && err.exitCode === 2, String(err));
    return err.details;
  }
  return assert.fail('no refusal');
};

test("a person's token is answered once, and its record holds no byte of it, in a keyspace readable by its owner alone", () => {
  const home = aStore();
  const token = mintStandingToken(home, 'laptop');
  assert.match(token, /^[A-Za-z0-9_-]{43}$/, '32 random bytes in base64url');
  assert.deepEqual(standingTokenNames(home), ['laptop'], 'one row');
  const record = standingTokenOf(home, tokenDigest(token));
  assert.ok(record !== null, 'found by its digest');
  assert.ok(!JSON.stringify(record).includes(token), 'the record holds no byte of the token');
  assert.deepEqual(Object.keys(record).sort(), ['createdAt', 'mintedBy', 'name', 'user']);
  assert.equal(record.user, 'owner');
  assert.equal(record.name, 'laptop');
  assert.ok(!Number.isNaN(Date.parse(record.createdAt)), 'createdAt is a date');
  assert.equal(fs.statSync(keyspaceFile(home)).mode & 0o777, 0o600, 'the keyspace is its owner alone');
  assert.equal(fs.statSync(path.dirname(keyspaceFile(home))).mode & 0o777, 0o700, 'the folder is opened by its owner alone');
  assert.equal(standingTokenOf(home, tokenDigest('never-minted')), null, 'a digest the store holds no record of is none');
});

test('REFUSED: a name already used is AlreadyExists, and a name that is no name is Invalid; neither writes', () => {
  const home = aStore();
  mintStandingToken(home, 'laptop');
  assert.deepEqual(
    refusedAs(() => mintStandingToken(home, 'laptop'), AlreadyExists),
    {
      kind: 'User',
      name: 'owner',
      causes: [{ reason: 'FieldValueDuplicate', field: 'tokens[laptop]' }],
    },
  );
  for (const name of ['', ' ', '-x', 'a b', 'a/b', 'x'.repeat(64)])
    assert.deepEqual(
      refusedAs(() => mintStandingToken(home, name), Invalid),
      {
        kind: 'User',
        name: 'owner',
        causes: [{ reason: 'FieldValueInvalid', field: 'name' }],
      },
    );
  assert.deepEqual(
    refusedAs(() => mintStandingToken(home, 'laptop-2', new Date(), 'a:b'), Invalid),
    {
      kind: 'User',
      causes: [{ reason: 'FieldValueInvalid', field: 'user' }],
    },
  );
  assert.equal(standingTokenNames(home).length, 1, 'only the first token was written');
});

test('two mints of one name at once make one token, and the other is AlreadyExists', async () => {
  const home = aStore();
  const door = Effect.runSync(Effect.provide(TokenDoor, tokenDoorAt(home)));
  const both = await Promise.all([
    acted(door.standing.mint('laptop', 'owner', 'owner')),
    acted(door.standing.mint('laptop', 'owner', 'owner')),
  ]);
  assert.deepEqual(
    both.filter((one) => typeof one !== 'string'),
    [{ refused: 'AlreadyExists' }],
  );
  assert.deepEqual(
    standingTokens(home).map((t) => t.name),
    ['laptop'],
  );
});

test('a token file of before the keyspace is imported as a row and moved aside; one that says no user stays where it is', () => {
  const home = aStore();
  const digest = tokenDigest('a-filed-token');
  const silent = tokenDigest('a-token-of-before-users');
  fs.mkdirSync(path.join(home, 'person-tokens'), { recursive: true });
  fs.writeFileSync(
    path.join(home, 'person-tokens', `${digest}.json`),
    JSON.stringify({ name: 'filed', createdAt: '2026-01-01T00:00:00.000Z', user: 'ops', mintedBy: 'owner' }),
  );
  fs.writeFileSync(
    path.join(home, 'person-tokens', `${silent}.json`),
    JSON.stringify({ name: 'old', createdAt: '2026-01-01T00:00:00.000Z' }),
  );
  assert.equal(standingTokenOf(home, digest)?.user, 'ops', 'read as a row once imported');
  assert.equal(standingTokenOf(home, silent), null, 'a record that says no user is not a standing token');
  assert.deepEqual(fs.readdirSync(path.join(home, 'person-tokens')), [`${silent}.json`]);
  assert.ok(fs.existsSync(path.join(home, 'imported', 'person-tokens', `${digest}.json`)));
});

test("a user's tokens are listed by the user, and no other's", () => {
  const home = aStore();
  mintStandingToken(home, 'laptop');
  mintStandingToken(home, 'ops-laptop', new Date(), 'ops');
  const listed = Effect.runSync(Effect.flatMap(TokenDoor, (door) => door.standing.list('ops')).pipe(Effect.provide(tokenDoorAt(home))));
  assert.deepEqual(
    listed.map((t) => t.name),
    ['ops-laptop'],
  );
});

test('a token minted with an expiry keeps it and reads it in milliseconds; one minted without reads as never', () => {
  const home = aStore();
  const expiring = mintStandingToken(home, 'expiring', new Date(), undefined, '2030-01-01T00:00:00.000Z');
  const forever = mintStandingToken(home, 'forever');
  const kept = standingTokenOf(home, tokenDigest(expiring));
  assert.equal(kept?.expiresAt, '2030-01-01T00:00:00.000Z');
  assert.equal(standingOf(kept ?? assert.fail('kept')).expiresAt, Date.parse('2030-01-01T00:00:00.000Z'));
  const never = standingTokenOf(home, tokenDigest(forever));
  assert.equal(never?.expiresAt, undefined, 'no field is written');
  assert.equal(standingOf(never ?? assert.fail('kept')).expiresAt, null);
});

test('the tokens are listed by name and date, never by digest', () => {
  const home = aStore();
  assert.deepEqual(standingTokens(home), [], 'a store that minted none lists none');
  const first = mintStandingToken(home, 'phone');
  const second = mintStandingToken(home, 'laptop');
  const listed = standingTokens(home);
  assert.deepEqual(
    listed.map((t) => t.name),
    ['laptop', 'phone'],
    'by name',
  );
  for (const entry of listed) assert.deepEqual(Object.keys(entry).sort(), ['createdAt', 'mintedBy', 'name', 'user']);
  const text = JSON.stringify(listed);
  for (const token of [first, second]) {
    assert.ok(!text.includes(token), 'no token');
    assert.ok(!text.includes(tokenDigest(token)), 'no digest');
  }
});

test('a token removed by its name is gone; REFUSED: a name the store holds no token under is NotFound', () => {
  const home = aStore();
  const token = mintStandingToken(home, 'laptop');
  const kept = mintStandingToken(home, 'phone');
  assert.equal(revokeStandingToken(home, 'laptop').name, 'laptop');
  assert.equal(standingTokenOf(home, tokenDigest(token)), null);
  assert.equal(standingTokenOf(home, tokenDigest(kept))?.name, 'phone', 'the other token stands');
  assert.deepEqual(refusedAs(() => revokeStandingToken(home, 'laptop'), NotFound)?.causes, [
    { reason: 'FieldValueNotFound', field: 'tokens[laptop]' },
  ]);
  refusedAs(() => revokeStandingToken(aStore(), 'laptop'), NotFound);
  assert.equal(mintStandingToken(home, 'laptop').length, 43, 'a name removed may be used again');
});

const CREDENTIAL_ROOT = scratch('wf-credential-');

/** A store of its own under the scratch root. */
const aCredentialStore = () => fs.mkdtempSync(path.join(CREDENTIAL_ROOT, 'store-'));

/** The token the credential file holds. */
const held = (home: string) => fs.readFileSync(credentialFile(home), 'utf8').trim();

/** The name and user of the kept token whose value is `token`, or null where the store keeps none. */
const keptAs = (home: string, token: string) => {
  const record = standingTokenOf(home, tokenDigest(token));
  return record === null ? null : { name: record.name, user: record.user };
};

test("the credential is written 0600, holding a token the store keeps as the owner's under local, and no hidden file is left", () => {
  const home = aCredentialStore();
  assert.deepEqual(credentialKeptNow(home), { kind: 'minted', name: 'local' });
  assert.equal(fs.statSync(credentialFile(home)).mode & 0o777, 0o600, 'the file is its owner alone');
  assert.deepEqual(keptAs(home, held(home)), { name: 'local', user: 'owner' });
  assert.deepEqual(
    fs.readdirSync(home).filter((f) => f.startsWith('.')),
    [],
    'the hidden file was renamed over the credential',
  );
});

test('a credential whose token is kept is left alone, and no token is minted', () => {
  const home = aCredentialStore();
  credentialKeptNow(home);
  const first = held(home);
  assert.deepEqual(credentialKeptNow(home), { kind: 'kept' });
  assert.equal(held(home), first);
  assert.deepEqual(
    standingTokens(home).map((t) => t.name),
    ['local'],
  );
});

test('a credential whose token was retired with nemia token rm local is minted again at the next start, under local', () => {
  const home = aCredentialStore();
  credentialKeptNow(home);
  const retired = held(home);
  revokeStandingToken(home, 'local');
  assert.deepEqual(credentialKeptNow(home), { kind: 'minted', name: 'local' });
  assert.notEqual(held(home), retired);
  assert.deepEqual(keptAs(home, held(home)), { name: 'local', user: 'owner' });
});

test("a file of garbage, an empty one, or one holding another user's token is replaced by the owner's token", () => {
  for (const written of ['not a token at all\n', '', 'agent']) {
    const home = aCredentialStore();
    const value = written === 'agent' ? mintStandingToken(home, 'ops', new Date(), 'operator') : written;
    fs.writeFileSync(credentialFile(home), value, { mode: 0o644 });
    assert.equal(credentialKeptNow(home).kind, 'minted', `replaced: ${JSON.stringify(written)}`);
    assert.deepEqual(keptAs(home, held(home)), { name: 'local', user: 'owner' });
    assert.equal(fs.statSync(credentialFile(home)).mode & 0o777, 0o600, 'the file replaced is its owner alone');
  }
});

test('where a token of the owner is already named local, the credential is minted under the first free name after it', () => {
  const home = aCredentialStore();
  mintStandingToken(home, 'local');
  assert.deepEqual(credentialKeptNow(home), { kind: 'minted', name: 'local-2' });
  assert.deepEqual(keptAs(home, held(home)), { name: 'local-2', user: 'owner' });
});

/** The package's root, whose `src` the seam's refusal reads. */
const PKG = path.join(import.meta.dirname, '..', '..');

/** The door's synchronous spellings, each the door run at once over the keyspace: a test's. */
const SEAM = [
  'mintToken',
  'readToken',
  'mintStandingToken',
  'standingTokenOf',
  'standingTokens',
  'revokeStandingToken',
  'credentialKeptNow',
];

/** The door's own files: where the seam is defined, not a use. */
const OWN = ['src/token/token.store.ts'];

/** The seam's uses in each file — a call, or the function handed on — comment lines and bindings left out. */
const SEAM_USE = new RegExp(`(?<![\\w$.])(?:${SEAM.join('|')})(?![\\w$])`, 'g');

/** Each file of `sources` that uses a synchronous spelling of the Token door rather than yielding it, as a refusal. */
const seamRefusals = (sources: Record<string, string>) =>
  [...seamUses(sources, SEAM_USE, { bindings: true })].map(
    ([file, n]) => `${file} uses the Token door's synchronous spellings ${n} time(s): yield TokenDoor (src/token/token.store.ts) instead`,
  );

test("no file of src uses the Token door's synchronous spellings: every caller yields TokenDoor", () => {
  assert.deepEqual(seamRefusals(sourcesUnder(PKG, 'src', OWN)), []);
});

test('REFUSED: a file of src that uses one again', () => {
  const sources = sourcesUnder(PKG, 'src', OWN);
  const again = {
    ...sources,
    'src/token/caller.verb.ts': `${sources['src/token/caller.verb.ts']}\nconst x = standingTokens('/s');\n`,
  };
  assert.equal(seamRefusals(again).length, 1);
});

test('a token file filed before tokens said what they were minted for is imported as an agent’s, in no workflow, so a live session survives a restart', async () => {
  const home = aStore();
  const token = 'a-session-token-filed-before-holds';
  fs.mkdirSync(path.join(home, 'tokens'), { recursive: true });
  fs.writeFileSync(
    path.join(home, 'tokens', `${tokenDigest(token)}.json`),
    JSON.stringify({ agent: 'implement', factory: 'acme', run: 'r-1', step: 'implement', attempt: 1, task: 't-1' }),
  );
  const read = await Effect.runPromise(
    Effect.flatMap(TokenDoor, (door) => door.tokens.read(token)).pipe(Effect.provide(tokenDoorAt(home))),
  );
  assert.deepEqual(read, {
    agent: 'implement',
    holds: 'agent',
    asks: false,
    factory: 'acme',
    run: 'r-1',
    workflow: null,
    step: 'implement',
    attempt: 1,
    task: 't-1',
  });
});

test('a store with no standing token reads none and keeps none', () => {
  const home = aStore();
  assert.deepEqual(standingTokens(home), []);
  assert.deepEqual(standingTokenNames(home), []);
});

/** The store's head at the root `home`. */
const headOf = (home: string) => Effect.runSync(Effect.flatMap(keyspaceAt(keyspaceFile(home)), (keyspace) => keyspace.head));

const filedFor = (task: string) => ({
  agent: 'implement',
  holds: 'step' as const,
  factory: null,
  run: null,
  workflow: null,
  step: null,
  attempt: 1,
  task,
});

test("a session's token is derived from the store's key and its task: minted twice it is one token and one record, and the key is 0600 and kept", () => {
  const home = aStore();
  const first = mintToken(home, filedFor('t-1'));
  const head = headOf(home);
  const again = mintToken(home, filedFor('t-1'));
  assert.equal(again, first);
  assert.equal(headOf(home), head, 'a token is a plain row: the store has no revision to move');
  assert.equal(sessionTokenTasks(home).length, 1, 'minted twice, one row');
  assert.equal(sessionSecrets(home)(SESSION_SECRET, 't-1'), first, 'the engine is given the token the store minted, at every spawn');
  assert.notEqual(mintToken(home, filedFor('t-2')), first);
  assert.equal(readToken(home, first)?.task, 't-1');
  assert.equal(sessionTokenTasks(home).length, 2);
  const key = path.join(home, 'session-key');
  assert.equal(fs.statSync(key).mode & 0o777, 0o600);
  const kept = fs.readFileSync(key);
  mintToken(home, filedFor('t-3'));
  assert.deepEqual(fs.readFileSync(key), kept, 'the key made once is the one read after');
  assert.deepEqual(
    fs.readdirSync(home).filter((name) => name.startsWith('.session-key')),
    [],
    'no hidden file is left',
  );
});

test('the secrets of a store answer for the session token alone, and two stores derive different tokens for one task', () => {
  const home = aStore();
  assert.equal(sessionSecrets(home)('another-secret', 't-1'), undefined);
  assert.notEqual(sessionSecrets(home)(SESSION_SECRET, 't-1'), sessionSecrets(aStore())(SESSION_SECRET, 't-1'));
});

test("a session given a key of a factory's Secret exports no input of its tools, and one given its token alone does", () => {
  const { undetailed } = sessionSecrets(aStore());
  assert.equal(undetailed(engineSecretOf('acme', { name: 'github', key: 'token' })), true);
  assert.equal(undetailed(SESSION_SECRET), false);
});

/** A session token's record minted for `task`. */
const sessionOf = (task: string) => ({
  agent: 'implementer',
  holds: 'agent' as const,
  factory: null,
  run: 'r-1',
  workflow: null,
  step: 'implement',
  attempt: 1,
  task,
});

/** What `tokens.page` answers at the root `home`, as the door gives it. */
const pagedOf = (home: string, after: string | null, limit: number) =>
  Effect.runSync(
    Effect.provide(
      Effect.flatMap(TokenDoor, (door) => door.tokens.page(after, limit)),
      tokenDoorAt(home),
    ),
  );

/** What `tokens.remove` answers at the root `home` for `tasks`. */
const removedOf = (home: string, tasks: readonly string[]) =>
  Effect.runSync(
    Effect.provide(
      Effect.flatMap(TokenDoor, (door) => door.tokens.remove(tasks)),
      tokenDoorAt(home),
    ),
  );

test('tokens.page answers session tokens in task order from a cursor', () => {
  const home = aStore();
  for (const task of ['t-3', 't-1', 't-2']) mintToken(home, sessionOf(task));
  const first = pagedOf(home, null, 2);
  assert.deepEqual(
    first.map((p) => p.task),
    ['t-1', 't-2'],
  );
  const rest = pagedOf(home, first[1]?.task ?? null, 5);
  assert.deepEqual(
    rest.map((p) => p.task),
    ['t-3'],
  );
  assert.deepEqual(pagedOf(home, 't-3', 5), [], 'past the last, none');
});

test('tokens.remove deletes the tokens of the tasks it is given, and nothing twice', () => {
  const home = aStore();
  const token = mintToken(home, sessionOf('t-1'));
  const other = mintToken(home, sessionOf('t-2'));
  assert.equal(removedOf(home, ['t-1', 't-9']), 1, 'a task with no token counts none');
  assert.equal(readToken(home, token), null);
  assert.notEqual(readToken(home, other), null, 'the token of another task is kept');
  assert.equal(removedOf(home, ['t-1']), 0, 'the second remove deletes nothing and does not fail');
});
