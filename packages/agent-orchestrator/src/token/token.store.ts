/**
 * The store of session tokens: a token minted for each session the store files (`tokens.mint`), derived from the store's session key
 * (`<home>/session-key`, mode 0600) and the session's task id, so the same task always has the same token. It is named to the engine as
 * a secret (`SESSION_SECRET`) and given at every spawn (`sessionSecrets`), so it is in the session's environment and in no journal.
 * It is kept here only as the record its sha-256 digest names, `/registry/tokens/<digest>` in the keyspace (`TokenFiled`), so
 * the store never holds a token a reader could present. Read again by the digest of the token a request presents (`tokens.read`). Whether
 * its session is still the live one is judged afresh on each request against the run (`caller.verb.ts`), so a token is refused
 * `session-ended` from its task's end and no list of revoked ones is kept; its record is deleted by the token sweep
 * (`src/token/sweep.verb.ts`: `tokens.page`, `tokens.remove`) once `tokenLife` says it has ended.
 *
 * And the standing tokens, the owner's to mint: named, minted through the api (`standing.mint`, `POST /api/tokens`), answered once and
 * kept as the record its digest names, `/registry/persontokens/<digest>` (`StandingTokenFiled`: its name, when it was minted, the user
 * it signs in and who minted it); listed by name (`standing.list`) and removed by name (`standing.revoke`), after which it is refused as
 * unknown. A name is checked free and taken in one transaction, so two mints of one name at once make one token and one `Conflict`. The
 * keyspace's prefix keeps the name it had when the person held every token: a new one would orphan the records.
 *
 * A record of before users (a holder, roles, no `user`) reads as none here: `unmoved` hands it raw to the move at the daemon's start
 * (`usersMoved`), which settles it through `moved` once, and nothing reads the old shape afterwards.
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
import { OWNER_USER } from 'objects';
import type { KeyRefused, Keyspace } from '../keyspace/keyspace.store.ts';
import type { Run } from '../record/record.ts';
import type { StepSpec } from '../workflow.ts';
import { Conflict, Invalid, Missing, type Refusal } from '../refusal/refusal.ts';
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

/** The keyspace's prefix of every session token's record, and of every standing token's. */
const TOKENS = '/registry/tokens/';
const PERSONS = '/registry/persontokens/';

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
 * What the engine's `secrets` is given for the store `home`: the session token of a task for `SESSION_SECRET`, and none for any other
 * name. Asked at every spawn, so the token is never at rest.
 * @param home The store's root folder.
 */
export const sessionSecrets = (home: string) => (name: string, task: string) =>
  name === SESSION_SECRET ? derivedToken(home, task) : undefined;

/** The refusals of a standing token's name or its user's, or none. */
function personRefusal(name: string, user: string) {
  if (!PERSON_TOKEN_NAME.test(name))
    return new Invalid({
      message: `nemia token add takes a name of letters, digits, \`.\`, \`_\` or \`-\`, starting with a letter or a digit, 63 at most, and \`${name}\` is not one: name it for where it is used, as nemia token add laptop --user owner.`,
    });
  if (!PERSON_TOKEN_NAME.test(user))
    return new Invalid({
      message: `nemia token add --user takes the user's name, of letters, digits, \`.\`, \`_\` or \`-\` (a user takes no \`:\`), and \`${user}\` is not one: nemia token add <name> --user <user>, as nemia token add ops --user operator.`,
    });
  return undefined;
}

/** The refusal of a standing token minted under a name taken. */
const nameTaken = (name: string) =>
  new Conflict({
    message: `a token named ${name} is already kept: name this one otherwise, or nemia token rm ${name} first, which refuses the old one from then on.`,
  });

/** A write raced by another, as a refusal. */
const raced = (err: KeyRefused) =>
  new Conflict({ message: `${err.key} was written by another while it was written here: run again.` }) satisfies Refusal as Refusal;

/** What a record of before users says of itself, read raw: the move reads its holder and roles from `holder`. */
const UnmovedSchema = Schema.Struct({
  name: Schema.String,
  createdAt: Schema.String,
  expiresAt: Schema.optionalKey(Schema.String),
  holder: Schema.optionalKey(Schema.Unknown),
});

/** The standing tokens' records `records` holds, each with its key, those that do not read left out. */
const personsIn = (records: readonly { readonly key: string; readonly value: string }[]) =>
  records.flatMap((r) => {
    const record = personRecordOf(r.value);
    return record === null ? [] : [{ key: r.key, record }];
  });

/** A standing token's record of before users, as its file holds it: its name, its times and whatever else it says (a holder, roles). */
export type UnmovedRecord = { readonly name: string; readonly createdAt: string; readonly expiresAt?: string; readonly holder?: unknown };

/** A session token's record as held at a revision, found by its digest. */
export type TokenHeld = { readonly digest: string; readonly revision: number };

/** One session token listed by `tokens.page`: its digest, the revision it was listed at and its record, null where it does not decode. */
export type TokenPaged = TokenHeld & { readonly record: TokenFiled | null };

/** The token door's shape: session tokens minted and read; standing tokens minted by name, read by digest, listed and removed by name. */
export type TokenDoorShape = {
  readonly tokens: {
    readonly mint: (record: TokenMinted) => Effect.Effect<string, Refusal>;
    readonly read: (token: string) => Effect.Effect<TokenFiled | null, Refusal>;
    readonly page: (after: string | null, limit: number) => Effect.Effect<readonly TokenPaged[], Refusal>;
    readonly remove: (held: readonly TokenHeld[]) => Effect.Effect<number, Refusal>;
  };
  readonly standing: {
    readonly mint: (name: string, user: string, mintedBy: string, now?: Date, expiresAt?: string) => Effect.Effect<string, Refusal>;
    readonly mintFree: (
      name: string,
      user: string,
      mintedBy: string,
      now?: Date,
    ) => Effect.Effect<{ readonly token: string; readonly name: string }, Refusal>;
    readonly unmoved: () => Effect.Effect<UnmovedRecord[], Refusal>;
    readonly moved: (name: string, user: string, mintedBy: string) => Effect.Effect<void, Refusal>;
    readonly read: (digest: string) => Effect.Effect<StandingTokenFiled | null, Refusal>;
    readonly list: () => Effect.Effect<StandingTokenFiled[], Refusal>;
    readonly revoke: (name: string) => Effect.Effect<StandingTokenFiled, Refusal>;
  };
};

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
          const taken = new Set(personsIn(yield* tx.list(PERSONS)).map((p) => p.record.name));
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
          yield* tx.write(`${PERSONS}${tokenDigest(token)}`, { verb: 'create', expected: null, value: JSON.stringify(record) });
          return { token, name };
        }),
      )
      .pipe(Effect.mapError(raced));
  });

/** The session token record a keyspace value is, or null where it does not decode. */
const sessionRecordOf = (value: string) =>
  Option.match(Schema.decodeUnknownOption(Schema.fromJsonString(TokenFiledSchema))(value), {
    onNone: () => null,
    onSome: (filed) =>
      ({ ...filed, holds: filed.holds ?? 'agent', asks: filed.asks ?? false, workflow: filed.workflow ?? null }) satisfies TokenFiled,
  });

/** The session tokens of the keyspace `open` opens, as the door's `tokens`, a read asking `held`. */
const sessionTokens = (open: Effect.Effect<Keyspace, Refusal>, held: Effect.Effect<Keyspace | undefined, Refusal>, home: string) =>
  ({
    mint: (record) =>
      Effect.gen(function* () {
        const keyspace = yield* open;
        const token = yield* fromThrow(() => derivedToken(home, record.task));
        const key = `${TOKENS}${tokenDigest(token)}`;
        if ((yield* keyspace.get(key)) !== undefined) return token;
        yield* keyspace
          .write(key, { verb: 'create', expected: null, value: JSON.stringify(record) })
          .pipe(
            Effect.catchTag('KeyRefused', (err) =>
              Effect.flatMap(keyspace.get(key), (now) => (now === undefined ? Effect.fail(raced(err)) : Effect.void)),
            ),
          );
        return token;
      }),
    read: (token) =>
      Effect.gen(function* () {
        const keyspace = yield* held;
        const record = keyspace === undefined ? undefined : yield* keyspace.get(`${TOKENS}${tokenDigest(token)}`);
        return record === undefined
          ? null
          : Option.match(Schema.decodeUnknownOption(Schema.fromJsonString(TokenFiledSchema))(record.value), {
              onNone: () => null,
              onSome: (filed) =>
                ({
                  ...filed,
                  holds: filed.holds ?? 'agent',
                  asks: filed.asks ?? false,
                  workflow: filed.workflow ?? null,
                }) satisfies TokenFiled,
            });
      }),
    page: (after, limit) =>
      Effect.gen(function* () {
        const keyspace = yield* held;
        if (keyspace === undefined) return [];
        const digests = (yield* keyspace.keys(TOKENS)).map((key) => key.slice(TOKENS.length)).sort();
        const next = digests.filter((digest) => after === null || digest > after).slice(0, limit);
        const found = yield* Effect.forEach(next, (digest) => keyspace.get(`${TOKENS}${digest}`));
        return found.flatMap((at, i) =>
          at === undefined || next[i] === undefined
            ? []
            : [{ digest: next[i], revision: at.revision, record: sessionRecordOf(at.value) } satisfies TokenPaged],
        );
      }),
    remove: (gone) =>
      Effect.gen(function* () {
        const keyspace = yield* held;
        if (keyspace === undefined || gone.length === 0) return 0;
        return yield* keyspace
          .within((tx) =>
            Effect.gen(function* () {
              let removed = 0;
              for (const { digest, revision } of gone) {
                const key = `${TOKENS}${digest}`;
                const at = yield* tx.get(key);
                if (at === undefined || at.revision !== revision) continue;
                yield* tx.write(key, { verb: 'delete', expected: revision, value: '' });
                removed += 1;
              }
              return removed;
            }),
          )
          .pipe(Effect.mapError(raced));
      }),
  }) satisfies TokenDoorShape['tokens'];

/**
 * Rewrites the record of the old standing token `name` in the keyspace `open` opens, in one transaction, as the record of `user` minted by
 * `mintedBy`: its name and times kept, its holder dropped.
 * @param open Opens the keyspace the tokens are held in.
 * @param name The old token's name.
 * @param user The user it signs in from now on.
 * @param mintedBy The user the token is recorded as minted by.
 */
const recordMoved = (open: Effect.Effect<Keyspace, Refusal>, name: string, user: string, mintedBy: string) =>
  Effect.gen(function* () {
    const keyspace = yield* open;
    yield* keyspace
      .within((tx) =>
        Effect.gen(function* () {
          for (const r of yield* tx.list(PERSONS)) {
            const old = Schema.decodeUnknownOption(Schema.fromJsonString(UnmovedSchema))(r.value);
            if (Option.isNone(old) || old.value.name !== name) continue;
            const { createdAt, expiresAt } = old.value;
            const value = JSON.stringify({ name, createdAt, ...(expiresAt === undefined ? {} : { expiresAt }), user, mintedBy });
            yield* tx.write(r.key, { verb: 'update', expected: r.revision, value });
          }
        }),
      )
      .pipe(Effect.mapError(raced));
  });

/**
 * The tokens of the keyspace `open` opens when a method runs, as the door's shape. A read asks `held`, and answers none where it answers
 * no keyspace, so a store read is not a store made.
 * @param open Opens the keyspace the tokens are held in, refused as opening it is.
 * @param held The keyspace a read reads, or undefined where the store holds none yet; `open` where every read may make it.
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
          if ('taken' in minted) return yield* nameTaken(name);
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
          if ('taken' in minted) return yield* nameTaken(name);
          return minted;
        }),
      read: (digest) =>
        Effect.gen(function* () {
          const keyspace = yield* held;
          const record = keyspace === undefined ? undefined : yield* keyspace.get(`${PERSONS}${digest}`);
          return record === undefined ? null : personRecordOf(record.value);
        }),
      unmoved: () =>
        Effect.gen(function* () {
          const keyspace = yield* held;
          if (keyspace === undefined) return [];
          return (yield* keyspace.list(PERSONS)).records.flatMap((r) => {
            const old = Schema.decodeUnknownOption(Schema.fromJsonString(UnmovedSchema))(r.value);
            return Option.isSome(old) && personRecordOf(r.value) === null ? [old.value] : [];
          });
        }),
      moved: (name, user, mintedBy) => recordMoved(open, name, user, mintedBy),
      list: () =>
        Effect.gen(function* () {
          const keyspace = yield* held;
          if (keyspace === undefined) return [];
          return personsIn((yield* keyspace.list(PERSONS)).records)
            .map((p) => p.record)
            .sort((a, b) => a.name.localeCompare(b.name));
        }),
      revoke: (name) =>
        Effect.gen(function* () {
          const missing = new Missing({ message: `no token named ${name} is kept: nemia token ls lists the names of those that are.` });
          const keyspace = yield* held;
          if (keyspace === undefined) return yield* missing;
          const found = yield* keyspace
            .within((tx) =>
              Effect.gen(function* () {
                const one = personsIn(yield* tx.list(PERSONS)).find((p) => p.record.name === name);
                if (one !== undefined) yield* tx.write(one.key, { verb: 'delete', expected: null, value: '' });
                return one;
              }),
            )
            .pipe(Effect.mapError(raced));
          if (found === undefined) return yield* missing;
          return found.record;
        }),
    },
  } satisfies TokenDoorShape;
}

/**
 * The token files of a store from before the keyspace, `tokens/<digest>.json` and `person-tokens/<digest>.json`: what the kind's import
 * takes up, as they were, at `/registry/tokens/<digest>` and `/registry/persontokens/<digest>`. A file that does not read as its record
 * stays where it is.
 */
export const TOKEN_FILES: ImportKind = {
  name: 'tokens',
  folders: (home) => [path.join(home, 'tokens'), path.join(home, 'person-tokens')],
  files: (home) =>
    (
      [
        ['tokens', TOKENS, (text: string) => Option.isSome(Schema.decodeUnknownOption(Schema.fromJsonString(TokenFiledSchema))(text))],
        ['person-tokens', PERSONS, (text: string) => Option.isSome(Schema.decodeUnknownOption(Schema.fromJsonString(UnmovedSchema))(text))],
      ] as const
    ).flatMap(([folder, prefix, reads]) =>
      namesIn(path.join(home, folder), '.json')
        .filter((digest) => /^[0-9a-f]{64}$/.test(digest))
        .map((digest) => {
          const file = path.join(home, folder, `${digest}.json`);
          return {
            file,
            key: `${prefix}${digest}`,
            aside: asideOf(home, file),
            read: (text: string) => (reads(text) ? { value: text.trim() } : { unreadable: 'it is no token’s record' }),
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
 * Removes the standing token named `name` at the root `home` (`standing.revoke`), at once; `Missing` where none is kept under it.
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
