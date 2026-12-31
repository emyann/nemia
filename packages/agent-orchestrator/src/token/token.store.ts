/**
 * The store of session tokens: a token minted for each session the store files (`tokens.mint`), derived from the store's session key
 * (`<home>/session-key`, mode 0600) and the session's task id, so the same task always has the same token. It is named to the engine as
 * a secret (`SESSION_SECRET`) and given at every spawn (`sessionSecrets`), so it is in the session's environment and in no journal.
 * It is kept here only as the row its sha-256 digest names, in `session_tokens` (`TokenFiled`), so the store never holds a token a reader
 * could present. Read again by the digest of the token a request presents (`tokens.read`): one row by its primary key. Whether its
 * session is still the live one is judged afresh on each request against the run (`caller.verb.ts`), so a token is refused
 * `SessionEnded` from its task's end and no list of revoked ones is kept; its row is deleted by the token sweep
 * (`src/token/sweep.verb.ts`: `tokens.page`, `tokens.remove`, by task over the task's index) once `tokenLife` says it has ended.
 *
 * And the standing tokens, the owner's to mint: named, minted through the api (`standing.mint`, `POST /api/tokens`), answered once and
 * kept as the row its digest names, in `standing_tokens` (`StandingTokenFiled`: its name, when it was minted, the user it signs in and who
 * minted it); listed by name (`standing.list`, one user's by the user's index) and removed by name (`standing.revoke`), after which it is
 * refused as unknown. A name is checked free and taken in one transaction, so two mints of one name at once make one token and one
 * `Conflict`. Both are plain rows, as the audit's are: no revision and no change log, since nothing watches them.
 *
 * The keyspace's folder and file are its owner's alone (`src/keyspace/keyspace.store.ts`), as the token files were. A store's token files
 * of before the keyspace (`<home>/tokens/<digest>.json`, `<home>/person-tokens/<digest>.json`) are imported once by the kind's import
 * (`TOKEN_FILES`) and moved aside under `<home>/imported/`.
 *
 * Rooted: the door (`TokenDoor`) reads the root the program is given (`StoreRoot`). The minting of a step's token as its try is filed
 * (`stepToken`), which the tick's filings spread into the config they file; and the store's credential, the owner's own token for this
 * machine, kept in the file `<home>/credential` (`credentialKept`). The synchronous spellings (`mintToken`, `readToken`,
 * `mintStandingToken`, …) are the door at the root `home` they are handed, run at once, a test's; no file of `src` calls them
 * (`src/token/token.store.test.ts`).
 */
import { runNamespace } from '../run-list/index.ts';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Context, Effect, Layer, Option, Result, Schema } from 'effect';
import { fromThrow, rootedDoor } from '../door/door.store.ts';
import { isRemoteHarness } from '../harness/harness.ts';
import { SESSION_SECRET } from '../filed/filed.ts';
import { asideOf, kindKeyspace, kindKeyspaceHeld, namesIn, type ImportKind } from '../keyspace/import.store.ts';
import { OWNER_USER, type StatusDetails } from 'objects';
import { SESSION_PAGE_SQL, SESSION_TASK_SQL, SESSION_TOKEN_SQL, STANDING_TOKEN_SQL } from '../keyspace/access-tables.store.ts';
import type { KeyRefused, KeyTxn, Keyspace } from '../keyspace/keyspace.store.ts';
import type { Run } from '../record/record.ts';
import type { StepSpec } from '../workflow.ts';
import { AlreadyExists, Conflict, Invalid, NotFound, type Refusal } from '../refusal/refusal.ts';
import { isFactorySecret, secretAbsent, secretValueAt } from '../secret/secret.store.ts';
import type { TokenRecord } from './token.ts';

/**
 * What the store keeps of a token it minted: the contract's record (`TokenRecord`), and the engine's task the session runs in (`task`),
 * by which its liveness is judged: a try's task while it is its step's current one, Nemia's while it is hers and unsettled.
 */
export type TokenFiled = TokenRecord & { readonly task: string };

/** A session token as it is minted: `asks` is left out where its harness asks the person nothing (a record that names none reads false). */
export type TokenMinted = Omit<TokenFiled, 'asks'> & { readonly asks?: boolean };

/**
 * A record filed before tokens said what they were minted for (no `holds`, no `workflow`) reads as an agent's, in no workflow: the
 * records of live sessions' tokens survive the daemon's restart on this code, and a session whose token read as unknown would be refused
 * 401 until its try ended. This is the one reading of an older record, not a path kept for later: every record minted now says both.
 */

const TokenFiledSchema = Schema.Struct({
  agent: Schema.String,
  holds: Schema.optionalKey(Schema.Literals(['agent', 'step', 'program'])),
  asks: Schema.optionalKey(Schema.Boolean),
  factory: Schema.NullOr(Schema.String),
  run: Schema.NullOr(Schema.String),
  workflow: Schema.optionalKey(Schema.NullOr(Schema.String)),
  step: Schema.NullOr(Schema.String),
  attempt: Schema.Number,
  task: Schema.String,
});

/**
 * The digest a token is kept and found by: its sha-256, in hex.
 * @param token The token itself, as a session or a request presents it.
 */
export const tokenDigest = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

/**
 * What the store keeps of a standing token, found by its digest: the name it was minted under, when it was minted (an ISO date), when it
 * expires (`expiresAt`, an ISO time; absent: never), the user it signs in (`user`) and the user who minted it (`mintedBy`).
 */
const StandingTokenFiledSchema = Schema.Struct({
  name: Schema.String,
  createdAt: Schema.String,
  expiresAt: Schema.optionalKey(Schema.String),
  user: Schema.String,
  mintedBy: Schema.String,
});
export type StandingTokenFiled = typeof StandingTokenFiledSchema.Type;

/**
 * The standing record `record` is, as `callerOf` reads it: its name, its user and its expiry in milliseconds (null: never; NaN where
 * the time does not read, which is expired).
 * @param record The standing token's record.
 */
export const standingOf = (record: StandingTokenFiled) => ({
  name: record.name,
  user: record.user,
  expiresAt: record.expiresAt === undefined ? null : Date.parse(record.expiresAt),
});

/** A name a standing token or a user takes: a letter or a digit, then letters, digits, `.`, `_` or `-`, 63 at most; no `:`, so no user
 * takes `system:`. */
const PERSON_TOKEN_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,62}$/;

/** The record a file of a standing token holds, or null where it does not read as one, which vouches for no one. */
function personRecordOf(text: string) {
  const read = Schema.decodeUnknownResult(Schema.fromJsonString(StandingTokenFiledSchema))(text);
  return Result.isSuccess(read) ? read.success : null;
}

/** A new token, 32 random bytes in base64url: written nowhere but where the caller hands it. */
const freshToken = () => crypto.randomBytes(32).toString('base64url');

/** The file under the store that holds the key session tokens are derived from. Deleting it ends every live token at its next spawn. */
const SESSION_KEY_FILE = 'session-key';

/**
 * The key session tokens are derived from, kept in `<home>/session-key` (mode 0600): made on first need, with 32 random bytes, linked
 * into place so two makers at once keep one key, and read otherwise.
 * @param home The store's root folder.
 */
const sessionKeyOf = (home: string) => {
  const file = path.join(home, SESSION_KEY_FILE);
  try {
    return fs.readFileSync(file);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
  fs.mkdirSync(home, { recursive: true });
  const hidden = path.join(home, `.${SESSION_KEY_FILE}.${process.pid}.${crypto.randomUUID()}.tmp`);
  fs.writeFileSync(hidden, crypto.randomBytes(32), { mode: 0o600 });
  try {
    fs.linkSync(hidden, file);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
  } finally {
    fs.rmSync(hidden, { force: true });
  }
  return fs.readFileSync(file);
};

/**
 * The session token of the task `task` at the store `home`: HMAC-SHA256 of the task's id under the store's session key, in base64url.
 * @param home The store's root folder, whose session key it is derived under.
 * @param task The id of the engine's task the session runs in.
 */
const derivedToken = (home: string, task: string) => crypto.createHmac('sha256', sessionKeyOf(home)).update(task).digest('base64url');

/**
 * What the engine's `secrets` is given for the store `home`: the session token of a task for `SESSION_SECRET`, and the value of a key of a
 * factory's Secret for its own. Asked at every spawn, so the token is never at rest. `absent` says how a key of a factory's Secret with no
 * value is set, and `undetailed` keeps the tools' inputs of a session given one out of its telemetry, which its harness exports unmasked:
 * not of a session given its token alone, as every one is.
 * @param home The store's root folder.
 */
export const sessionSecrets = (home: string) =>
  Object.assign((name: string, task: string) => (name === SESSION_SECRET ? derivedToken(home, task) : secretValueAt(home, name)), {
    absent: secretAbsent,
    undetailed: isFactorySecret,
  });

/** The refusals of a standing token's name or its user's, or none. */
function personRefusal(name: string, user: string) {
  if (!PERSON_TOKEN_NAME.test(name))
    return new Invalid({
      details: {
        kind: 'User',
        ...(PERSON_TOKEN_NAME.test(user) ? { name: user } : {}),
        causes: [{ reason: 'FieldValueInvalid', field: 'name' }],
      },
      message: `nemia token add takes a name of letters, digits, \`.\`, \`_\` or \`-\`, starting with a letter or a digit, 63 at most, and \`${name}\` is not one: name it for where it is used, as nemia token add laptop --user owner.`,
    });
  if (!PERSON_TOKEN_NAME.test(user))
    return new Invalid({
      details: { kind: 'User', causes: [{ reason: 'FieldValueInvalid', field: 'user' }] },
      message: `nemia token add --user takes the user's name, of letters, digits, \`.\`, \`_\` or \`-\` (a user takes no \`:\`), and \`${user}\` is not one: nemia token add <name> --user <user>, as nemia token add ops --user operator.`,
    });
  return undefined;
}

/** The refusal of a standing token minted under a name taken, by the user it was to sign in. */
const nameTaken = (name: string, user: string) =>
  new AlreadyExists({
    details: { kind: 'User', name: user, causes: [{ reason: 'FieldValueDuplicate', field: `tokens[${name}]` }] },
    message: `a token named ${name} is already kept: name this one otherwise, or nemia token rm ${name} first, which refuses the old one from then on.`,
  });

/** A write raced by another, as a refusal: `details` name the User a standing token's write is about, and are empty for a session token. */
const raced = (details: StatusDetails) => (err: KeyRefused) =>
  new Conflict({
    message: `${err.key} was written by another while it was written here: run again.`,
    details,
  }) satisfies Refusal as Refusal;

/** A session token's row as a read selects it. */
type SessionRow = {
  readonly task: string;
  readonly run: string | null;
  readonly factory: string | null;
  readonly workflow: string | null;
  readonly step: string | null;
  readonly attempt: number;
  readonly agent: string;
  readonly holds: TokenFiled['holds'];
  readonly asks: number;
};

/** A standing token's row as a read selects it. */
type StandingRow = {
  readonly name: string;
  readonly user: string;
  readonly minted_by: string;
  readonly created_at: string;
  readonly expires_at: string | null;
};

/** The token a session row is. */
const sessionOf = (row: SessionRow) =>
  ({
    agent: row.agent,
    holds: row.holds,
    asks: row.asks !== 0,
    factory: row.factory,
    run: row.run,
    workflow: row.workflow,
    step: row.step,
    attempt: row.attempt,
    task: row.task,
  }) satisfies TokenFiled;

/** The standing token a row is. */
const standingFrom = (row: StandingRow) =>
  ({
    name: row.name,
    createdAt: row.created_at,
    ...(row.expires_at === null ? {} : { expiresAt: row.expires_at }),
    user: row.user,
    mintedBy: row.minted_by,
  }) satisfies StandingTokenFiled;

/**
 * The token door's shape: session tokens minted, read by the token or by its task, paged by task and removed by task; standing tokens
 * minted by name, read by digest, listed and removed by name.
 */
export type TokenDoorShape = {
  readonly tokens: {
    readonly mint: (record: TokenMinted) => Effect.Effect<string, Refusal>;
    readonly read: (token: string) => Effect.Effect<TokenFiled | null, Refusal>;
    /** The token of the session that runs in `task`, null where the store keeps none. */
    readonly of: (task: string) => Effect.Effect<TokenFiled | null, Refusal>;
    readonly page: (after: string | null, limit: number) => Effect.Effect<readonly TokenFiled[], Refusal>;
    readonly remove: (tasks: readonly string[]) => Effect.Effect<number, Refusal>;
  };
  readonly standing: {
    readonly mint: (name: string, user: string, mintedBy: string, now?: Date, expiresAt?: string) => Effect.Effect<string, Refusal>;
    readonly mintFree: (
      name: string,
      user: string,
      mintedBy: string,
      now?: Date,
    ) => Effect.Effect<{ readonly token: string; readonly name: string }, Refusal>;
    readonly read: (digest: string) => Effect.Effect<StandingTokenFiled | null, Refusal>;
    readonly list: (user?: string) => Effect.Effect<StandingTokenFiled[], Refusal>;
    readonly revoke: (name: string) => Effect.Effect<StandingTokenFiled, Refusal>;
  };
};

/**
 * A session token's row made, unless the digest has one: in the transaction `tx` is.
 * @param tx The transaction.
 * @param digest The token's digest.
 * @param record What the token vouches for.
 */
const sessionInserted = (tx: KeyTxn, digest: string, record: TokenMinted) =>
  tx.rows.run(
    'INSERT OR IGNORE INTO session_tokens (digest, task, run, factory, workflow, step, attempt, agent, holds, asks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      digest,
      record.task,
      record.run,
      record.factory,
      record.workflow,
      record.step,
      record.attempt,
      record.agent,
      record.holds,
      record.asks === true ? 1 : 0,
    ],
  );

/**
 * A standing token's row made, unless the digest or the name has one: in the transaction `tx` is.
 * @param tx The transaction.
 * @param digest The token's digest.
 * @param record What the store keeps of the token.
 */
const standingInserted = (tx: KeyTxn, digest: string, record: StandingTokenFiled) =>
  tx.rows.run('INSERT OR IGNORE INTO standing_tokens (digest, name, user, minted_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)', [
    digest,
    record.name,
    record.user,
    record.mintedBy,
    record.createdAt,
    record.expiresAt ?? null,
  ]);

/** In the keyspace `open` opens, a standing token minted under the first name `names` gives that none is kept under, in one transaction. */
const mintedUnder = (
  open: Effect.Effect<Keyspace, Refusal>,
  names: (taken: ReadonlySet<string>) => string | undefined,
  user: string,
  mintedBy: string,
  now: Date,
  expiresAt?: string,
) =>
  Effect.gen(function* () {
    const keyspace = yield* open;
    return yield* keyspace
      .within((tx) =>
        Effect.gen(function* () {
          const taken = new Set((yield* tx.rows.all<{ readonly name: string }>('SELECT name FROM standing_tokens')).map((row) => row.name));
          const name = names(taken);
          if (name === undefined) return { taken: true as const };
          const record: StandingTokenFiled = {
            name,
            createdAt: now.toISOString(),
            ...(expiresAt === undefined ? {} : { expiresAt }),
            user,
            mintedBy,
          };
          const token = freshToken();
          yield* standingInserted(tx, tokenDigest(token), record);
          return { token, name };
        }),
      )
      .pipe(Effect.mapError(raced({ kind: 'User', name: user })));
  });

/** The session tokens of the keyspace `open` opens, as the door's `tokens`, a read asking `held`. */
const sessionTokens = (open: Effect.Effect<Keyspace, Refusal>, held: Effect.Effect<Keyspace | undefined, Refusal>, home: string) =>
  ({
    mint: (record) =>
      Effect.gen(function* () {
        const keyspace = yield* open;
        const token = yield* fromThrow(() => derivedToken(home, record.task));
        yield* keyspace.within((tx) => sessionInserted(tx, tokenDigest(token), record)).pipe(Effect.mapError(raced({})));
        return token;
      }),
    read: (token) =>
      Effect.gen(function* () {
        const keyspace = yield* held;
        const [row] = keyspace === undefined ? [] : yield* keyspace.rows.all<SessionRow>(SESSION_TOKEN_SQL, [tokenDigest(token)]);
        return row === undefined ? null : sessionOf(row);
      }),
    of: (task) =>
      Effect.gen(function* () {
        const keyspace = yield* held;
        const [row] = keyspace === undefined ? [] : yield* keyspace.rows.all<SessionRow>(SESSION_TASK_SQL, [task]);
        return row === undefined ? null : sessionOf(row);
      }),
    page: (after, limit) =>
      Effect.gen(function* () {
        const keyspace = yield* held;
        if (keyspace === undefined) return [];
        return (yield* keyspace.rows.all<SessionRow>(SESSION_PAGE_SQL, [after ?? '', limit])).map(sessionOf);
      }),
    remove: (tasks) =>
      Effect.gen(function* () {
        const keyspace = yield* held;
        if (keyspace === undefined || tasks.length === 0) return 0;
        return yield* keyspace
          .within((tx) =>
            Effect.gen(function* () {
              let removed = 0;
              for (const task of tasks) {
                const [counted] = yield* tx.rows.all<{ readonly n: number }>('SELECT COUNT(*) AS n FROM session_tokens WHERE task = ?', [
                  task,
                ]);
                yield* tx.rows.run('DELETE FROM session_tokens WHERE task = ?', [task]);
                removed += counted?.n ?? 0;
              }
              return removed;
            }),
          )
          .pipe(Effect.mapError(raced({})));
      }),
  }) satisfies TokenDoorShape['tokens'];

/**
 * The tokens of the keyspace `open` opens when a method runs, as the door's shape. A read asks `held`, and answers none where it answers
 * no keyspace, so a store read is not a store made.
 * @param open Opens the keyspace the tokens are held in, refused as opening it is.
 * @param held The keyspace a read reads, or undefined where the store holds none yet; `open` where every read may make it.
 * @param home The store's root folder, whose session key the session tokens are derived under.
 */
function tokenRecords(open: Effect.Effect<Keyspace, Refusal>, held: Effect.Effect<Keyspace | undefined, Refusal>, home: string) {
  return {
    tokens: sessionTokens(open, held, home),
    standing: {
      mint: (name, user, mintedBy, now = new Date(), expiresAt) =>
        Effect.gen(function* () {
          const bad = personRefusal(name, user);
          if (bad !== undefined) return yield* bad;
          const minted = yield* mintedUnder(open, (taken) => (taken.has(name) ? undefined : name), user, mintedBy, now, expiresAt);
          if ('taken' in minted) return yield* nameTaken(name, user);
          return minted.token;
        }),
      mintFree: (name, user, mintedBy, now = new Date()) =>
        Effect.gen(function* () {
          const bad = personRefusal(name, user);
          if (bad !== undefined) return yield* bad;
          const minted = yield* mintedUnder(
            open,
            (taken) => {
              for (let n = 1; ; n++) {
                const free = n === 1 ? name : `${name}-${n}`;
                if (!taken.has(free)) return free;
              }
            },
            user,
            mintedBy,
            now,
          );
          if ('taken' in minted) return yield* nameTaken(name, user);
          return minted;
        }),
      read: (digest) =>
        Effect.gen(function* () {
          const keyspace = yield* held;
          const [row] = keyspace === undefined ? [] : yield* keyspace.rows.all<StandingRow>(STANDING_TOKEN_SQL, [digest]);
          return row === undefined ? null : standingFrom(row);
        }),
      list: (user) =>
        Effect.gen(function* () {
          const keyspace = yield* held;
          if (keyspace === undefined) return [];
          const rows = yield* keyspace.rows.all<StandingRow>(
            `SELECT name, user, minted_by, created_at, expires_at FROM standing_tokens${user === undefined ? '' : ' WHERE user = ?'}`,
            user === undefined ? [] : [user],
          );
          return rows.map(standingFrom).sort((a, b) => a.name.localeCompare(b.name));
        }),
      revoke: (name) =>
        Effect.gen(function* () {
          const missing = new NotFound({
            message: `no token named ${name} is kept: nemia token ls lists the names of those that are.`,
            details: { kind: 'User', causes: [{ reason: 'FieldValueNotFound', field: `tokens[${name}]` }] },
          });
          const keyspace = yield* held;
          if (keyspace === undefined) return yield* missing;
          const found = yield* keyspace
            .within((tx) =>
              Effect.gen(function* () {
                const [one] = yield* tx.rows.all<StandingRow>(
                  'SELECT name, user, minted_by, created_at, expires_at FROM standing_tokens WHERE name = ?',
                  [name],
                );
                if (one !== undefined) yield* tx.rows.run('DELETE FROM standing_tokens WHERE name = ?', [name]);
                return one;
              }),
            )
            .pipe(Effect.mapError(raced({ kind: 'User' })));
          if (found === undefined) return yield* missing;
          return standingFrom(found);
        }),
    },
  } satisfies TokenDoorShape;
}

/**
 * The token files of a store from before the keyspace, `tokens/<digest>.json` and `person-tokens/<digest>.json`: what the kind's import
 * takes up, as rows of `session_tokens` and `standing_tokens`. A file that does not read as its record, a person's without a `user`
 * among them, stays where it is.
 */
export const TOKEN_FILES: ImportKind = {
  name: 'tokens',
  folders: (home) => [path.join(home, 'tokens'), path.join(home, 'person-tokens')],
  files: (home) =>
    namesIn(path.join(home, 'tokens'), '.json')
      .filter((digest) => /^[0-9a-f]{64}$/.test(digest))
      .map((digest) => {
        const file = path.join(home, 'tokens', `${digest}.json`);
        return {
          file,
          held: { text: 'SELECT 1 AS one FROM session_tokens WHERE digest = ?', params: [digest] },
          aside: asideOf(home, file),
          read: (text: string) => {
            const read = Schema.decodeUnknownOption(Schema.fromJsonString(TokenFiledSchema))(text);
            return Option.isSome(read)
              ? {
                  insert: (tx: KeyTxn) =>
                    sessionInserted(tx, digest, {
                      ...read.value,
                      holds: read.value.holds ?? 'agent',
                      workflow: read.value.workflow ?? null,
                    }),
                }
              : { unreadable: 'it is no token’s record' };
          },
        };
      })
      .concat(
        namesIn(path.join(home, 'person-tokens'), '.json')
          .filter((digest) => /^[0-9a-f]{64}$/.test(digest))
          .map((digest) => {
            const file = path.join(home, 'person-tokens', `${digest}.json`);
            return {
              file,
              held: { text: 'SELECT 1 AS one FROM standing_tokens WHERE digest = ?', params: [digest] },
              aside: asideOf(home, file),
              read: (text: string) => {
                const record = personRecordOf(text);
                return record === null
                  ? { unreadable: 'it is no token’s record' }
                  : { insert: (tx: KeyTxn) => standingInserted(tx, digest, record) };
              },
            };
          }),
      ),
};

/** The token door over the keyspace at the store `root`. */
const tokensAt = (root: string) => tokenRecords(kindKeyspace(root, TOKEN_FILES), kindKeyspaceHeld(root, TOKEN_FILES), root);

/**
 * The token door, as the service a program yields: a reference whose default is rooted (`rootedDoor`), the records at the store's root
 * the program is given, refused `Invalid` where it was given none.
 */
export const TokenDoor = Context.Reference<TokenDoorShape>('agent-orchestrator/TokenDoor', {
  defaultValue: () => rootedDoor(tokensAt, 'token door'),
});

/**
 * The token door over the records of the store `root`, as a layer: for a program that names its root by the door.
 * @param root The store's root folder, whose token records the door reads and writes.
 */
export const tokenDoorAt = (root: string) => Layer.succeed(TokenDoor)(tokensAt(root));

/** An act of the door at the root `home`, run at once: a refusal is thrown as it is. A test's, never a program's. */
const atRoot = <A>(home: string, act: (door: TokenDoorShape) => Effect.Effect<A, Refusal>) => Effect.runSync(act(tokensAt(home)));

/**
 * Mints a session's token at the root `home` (`tokens.mint`), at once. Answers the token itself.
 * @param home The store's root folder.
 * @param record What the token vouches for: the session's agent, factory, run, step, attempt and task.
 */
export const mintToken = (home: string, record: TokenMinted) => atRoot(home, (door) => door.tokens.mint(record));

/**
 * The record the store keeps of `token` at the root `home` (`tokens.read`), at once, or null where it minted none.
 * @param home The store's root folder.
 * @param token The token presented.
 */
export const readToken = (home: string, token: string) => atRoot(home, (door) => door.tokens.read(token));

/**
 * Mints a standing token under `name` at the root `home` (`standing.mint`), at once; refused as the door refuses.
 * @param home The store's root folder.
 * @param name The name the token is kept and removed under.
 * @param now When it is minted, written as its `createdAt`.
 * @param user The user it signs in.
 * @param expiresAt When it expires, an ISO 8601 time; left out, never.
 */
export const mintStandingToken = (home: string, name: string, now: Date = new Date(), user: string = OWNER_USER, expiresAt?: string) =>
  atRoot(home, (door) => door.standing.mint(name, user, OWNER_USER, now, expiresAt));

/**
 * The record of the standing token whose digest is `digest` at the root `home` (`standing.read`), at once, or null.
 * @param home The store's root folder.
 * @param digest The token's digest (`tokenDigest`).
 */
export const standingTokenOf = (home: string, digest: string) => atRoot(home, (door) => door.standing.read(digest));

/**
 * The standing tokens the store keeps at the root `home`, by name (`standing.list`), at once.
 * @param home The store's root folder.
 */
export const standingTokens = (home: string) => atRoot(home, (door) => door.standing.list());

/**
 * Removes the standing token named `name` at the root `home` (`standing.revoke`), at once; `NotFound` where none is kept under it.
 * @param home The store's root folder.
 * @param name The name the token is kept under.
 */
export const revokeStandingToken = (home: string, name: string) => atRoot(home, (door) => door.standing.revoke(name));

/**
 * A step's session token, minted as its try `attempt` is filed as the engine's task `task`, through the token door: its agent (the step's
 * name where it has none), the run's factory (the default one where it names none: null is Nemia's alone) and the run and step.
 * Answered as the field `filedConfig` takes (the token itself is never handed on: the engine asks `sessionSecrets` for it at each spawn);
 * none for a step on a remote harness, which reads no config of this machine's.
 * @param run The run the try is of: its id, its factory and its workflow's folder.
 * @param step The step the try is of: its name, its agent and its harness.
 * @param task The id of the engine's task the try is filed as.
 * @param attempt The try's number, written on the record.
 */
export const stepToken = Effect.fnUntraced(function* (
  run: Pick<Run, 'id' | 'factory' | 'workflowDir'>,
  step: Pick<StepSpec, 'name' | 'agent' | 'harness'>,
  task: string,
  attempt: number,
) {
  if (isRemoteHarness(step.harness)) return {};
  yield* sessionTokenFor(run, step, task, attempt);
  return { sessionToken: true } as const;
});

/**
 * A session token minted through the token door for the try `attempt` of `step` of `run`, filed as the task `task`, whatever its harness:
 * the record of the token a check or a command is given at its spawn (`SESSION_SECRET`); answers the token, which none should write down.
 * @param run The run the try is of: its id, its factory and its workflow's folder.
 * @param step The step the try is of: its name and its agent.
 * @param task The id of the engine's task the try is filed as.
 * @param attempt The try's number, written on the record.
 */
export const sessionTokenFor = (
  run: Pick<Run, 'id' | 'factory' | 'workflowDir'>,
  step: Pick<StepSpec, 'name' | 'agent'>,
  task: string,
  attempt: number,
) =>
  Effect.flatMap(TokenDoor, (door) =>
    door.tokens.mint({
      agent: step.agent?.name ?? step.name,
      holds: step.agent ? 'agent' : 'step',
      factory: runNamespace(run.factory),
      run: run.id,
      workflow: path.basename(run.workflowDir),
      step: step.name,
      attempt,
      task,
    }),
  );

/**
 * The store's credential: the owner's own standing token for this machine, kept in `<home>/credential` (mode 0600) so the person's
 * `nemia` on the store's machine presents it with nothing to type. The daemon puts it in place at its start (`credentialKept`, called by
 * `up`): level-triggered, it leaves a file whose token the store still keeps as the person's, and otherwise mints a token for the user
 * `owner`
 * named `local` (or the first free `local-2`, `local-3`…) and writes it there, so a token retired with `nemia token rm local`, or a file
 * that holds no kept token, is replaced at the next start. The client reads the file; nothing else of the store holds the token in the
 * clear.
 */
/** The file under the store that holds the person's credential, as the client reads it. */
const CREDENTIAL_FILE = 'credential';

/** The name the store's credential is minted under, or the first free one after it. */
const CREDENTIAL_NAME = 'local';

/**
 * The credential's file under the store `home`.
 * @param home The store's root folder.
 */
export const credentialFile = (home: string) => path.join(home, CREDENTIAL_FILE);

/** The token `<home>/credential` holds, trimmed, or none: no file, or an empty one. */
function heldCredential(home: string) {
  let text: string;
  try {
    text = fs.readFileSync(credentialFile(home), 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
  const token = text.trim();
  return token === '' ? undefined : token;
}

/**
 * Puts the owner's credential in place under the store `home`: where `<home>/credential` holds a token the store keeps as a standing
 * token of the user `owner`, leaves it and answers `kept`; else mints one for `owner` named `local`, or the first free name after it,
 * and writes it to the file with mode 0600 through a hidden file renamed over it, answering `minted` and the name.
 * @param home The store's root folder.
 * @param now When a token it mints is minted.
 */
export const credentialKept = Effect.fnUntraced(function* (home: string, now: Date = new Date()) {
  const door = yield* TokenDoor;
  const held = yield* fromThrow(() => heldCredential(home));
  const record = held === undefined ? null : yield* door.standing.read(tokenDigest(held));
  if (record !== null && record.user === OWNER_USER)
    return { kind: 'kept' } satisfies { readonly kind: 'kept' } | { readonly kind: 'minted'; readonly name: string };
  const { token, name } = yield* door.standing.mintFree(CREDENTIAL_NAME, OWNER_USER, OWNER_USER, now);
  yield* fromThrow(() => {
    fs.mkdirSync(home, { recursive: true });
    const hidden = path.join(home, `.${CREDENTIAL_FILE}.${process.pid}.tmp`);
    fs.writeFileSync(hidden, `${token}\n`, { mode: 0o600 });
    fs.chmodSync(hidden, 0o600);
    fs.renameSync(hidden, credentialFile(home));
  });
  return { kind: 'minted', name } satisfies { readonly kind: 'kept' } | { readonly kind: 'minted'; readonly name: string };
});

/**
 * Puts the owner's credential in place under the store `home` (`credentialKept`), at once: a test's, as a daemon's start puts it.
 * @param home The store's root folder.
 * @param now When a token it mints is minted.
 */
export const credentialKeptNow = (home: string, now: Date = new Date()) =>
  Effect.runSync(Effect.provide(credentialKept(home, now), tokenDoorAt(home)));
