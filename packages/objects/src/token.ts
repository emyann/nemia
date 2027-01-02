/**
 * Standing tokens and who acts: a token the owner mints through the api (`TokensGroup`, `GET` and `POST /api/tokens`, `DELETE
 * /api/tokens/:name`), which signs in a named user (`user`), as a Kubernetes cluster's credentials do; and the actor a write records
 * (`Actor`), the caller it was made by, which the board shows beside it (`actorWords`). Plain Schemas of JSON. Pure.
 */
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from 'effect/http-api';
import { BadRequest, Conflict, InternalError, Forbidden, Invalid, NotFound } from './api-errors.ts';
import { CALLER_KINDS } from './words.ts';

/**
 * A name a standing token or a user takes: a letter or a digit, then letters, digits, `.`, `_` or `-`, 63 at most; no `:`, so no user
 * is read as a system's.
 */
export const USER_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,62}$/;

/**
 * Who a record says acted: a caller of the api, or a factory, which calls nothing and tells its own sessions that its rules changed.
 */
export const ACTOR_KINDS = [...CALLER_KINDS, 'factory'] as const;

/**
 * Who made a write, as the record keeps it: a user (`user`, the name its credential proves, with the token it presented as `token`;
 * absent for a program run in-process, which is the user `owner`), or an agent, under its own name, by its session (`run` and `step`,
 * absent for a session no run filed); or a factory, by its name (`factory`), which says words to its sessions alone. Every key but `kind`
 * optional, so a record written before actors were said reads with none.
 */
export const Actor = Schema.Struct({
  kind: Schema.Literals(ACTOR_KINDS).annotate({
    description: 'Who made it: a user, an agent, or, for the words that tell a session its new rules, its factory.',
  }),
  user: Schema.optionalKey(Schema.String.annotate({ description: "The user's name, for a write a user made; absent for an agent." })),
  agent: Schema.optionalKey(Schema.String.annotate({ description: "The agent's name, for a write an agent made; absent for a user." })),
  factory: Schema.optionalKey(
    Schema.String.annotate({ description: "The factory's name, for words a factory told a session; absent for a user and an agent." }),
  ),
  token: Schema.optionalKey(
    Schema.String.annotate({
      description: 'The name of the standing token a user presented. Absent where none was.',
    }),
  ),
  run: Schema.optionalKey(
    Schema.String.annotate({ description: 'The run whose session made it; absent for a write no session of a run made.' }),
  ),
  step: Schema.optionalKey(
    Schema.String.annotate({ description: 'The step of that run whose session made it; absent where no session of a step did.' }),
  ),
}).annotate({
  identifier: 'Actor',
  description:
    'Who made a write: a user, under the name of the token they presented, or an agent, by the session of the run and step it works in; or a factory, by its name, for the words that tell its sessions its new rules.',
});
export type Actor = typeof Actor.Type;

/**
 * An actor in the words a person reads: `owner`; `operator, on ops` (a user, on the token it presented); `reviewer, of <run>/<step>`; the
 * agent's name alone; or `the factory acme`.
 * @param actor Who did it, a user, an agent or a factory, with the token or the run and step it acted by.
 */
export function actorWords(actor: Actor) {
  if (actor.kind === 'user') {
    const user = actor.user ?? 'owner';
    return actor.token === undefined ? user : `${user}, on ${actor.token}`;
  }
  if (actor.kind === 'factory') return actor.factory === undefined ? 'the factory' : `the factory ${actor.factory}`;
  const agent = actor.agent ?? 'an agent';
  if (actor.run !== undefined) return `${agent}, of ${actor.run}${actor.step === undefined ? '' : `/${actor.step}`}`;
  return agent;
}

/** A role bound to a user, as the Tokens list shows it: a ClusterRole, or a Role of one factory. */
export const UserRole = Schema.Struct({
  kind: Schema.Literals(['ClusterRole', 'Role'] as const).annotate({
    description: 'What it names: a ClusterRole, or a Role of a factory.',
  }),
  name: Schema.String.annotate({ description: "The role's name." }),
  namespace: Schema.optionalKey(
    Schema.String.annotate({ description: 'The factory a Role belongs to, and the user holds it in; absent for a ClusterRole.' }),
  ),
}).annotate({ identifier: 'UserRole', description: 'A role bound to a user: a ClusterRole, or a Role of a factory.' });
export type UserRole = typeof UserRole.Type;

/**
 * A standing token as `GET /api/tokens` lists it: its name, the user it signs in (`user`), who minted it, the roles bound to that user,
 * and when it was minted and expires. Never the token, nor its digest.
 */
export const Token = Schema.Struct({
  name: Schema.String.annotate({ description: "The token's name: the device or the use it is for (laptop, board)." }),
  user: Schema.String.annotate({ description: 'The user a request presenting it signs in, by name.' }),
  mintedBy: Schema.String.annotate({ description: 'The user who minted it.' }),
  userRoles: Schema.Array(UserRole).annotate({
    description: 'The roles bound to the user, by ClusterRoleBindings and RoleBindings that name it; the built-in admin for owner.',
  }),
  createdAt: Schema.String.annotate({ description: 'When it was minted (nemia token add), as an ISO 8601 time.' }),
  expiresAt: Schema.optionalKey(
    Schema.String.annotate({ description: 'When it expires, as an ISO 8601 time; absent for a token that never does.' }),
  ),
  expired: Schema.Boolean.annotate({
    description: 'Whether it has expired: a request presenting it is refused (TokenExpired). False for a token that never expires.',
  }),
}).annotate({ identifier: 'Token', description: 'A standing token as the store lists it, never the token itself nor its digest.' });
export type Token = typeof Token.Type;

/** `GET /api/tokens`: the standing tokens the store keeps, by name. */
export const TokenList = Schema.Struct({
  tokens: Schema.Array(Token).annotate({ description: 'The standing tokens the store keeps, by name.' }),
}).annotate({ identifier: 'TokenList' });
export type TokenList = typeof TokenList.Type;

/** `POST /api/tokens`' body: the token's name, the user it signs in, and when it expires. */
export const TokenMint = Schema.Struct({
  name: Schema.String.annotate({ description: "The new token's name: the device or the use it is for." }),
  user: Schema.String.annotate({ description: 'The user a request presenting it signs in, by name (owner for your own device).' }),
  expiresAt: Schema.optionalKey(
    Schema.String.annotate({
      description: 'When the token expires, an ISO 8601 time after now; left out, it never expires.',
    }),
  ),
}).annotate({ identifier: 'TokenMint' });
export type TokenMint = typeof TokenMint.Type;

/** The midnight that opens the day `y`-`m`-`d` in the caller's own time zone; undefined for a day no month has. */
const dayOf = (y: number, m: number, d: number) => {
  const day = new Date(y, m - 1, d);
  return day.getFullYear() === y && day.getMonth() === m - 1 && day.getDate() === d ? day : undefined;
};

/** The lengths a person types, by their letter: the most of each, and its milliseconds. */
const LENGTHS = { h: { most: 8760, ms: 3_600_000 }, d: { most: 3650, ms: 86_400_000 } } as const;

/** What `expiresAtOf` reads, as each `--expires` says it takes. */
export const EXPIRES_TAKES = '8h, 30d, <n>h (1 to 8760), <n>d (1 to 3650), YYYY-MM-DD, YYYY-MM-DDTHH:MM (your own time) or never';

/**
 * A person's choice of an end, a token's or a hold's of a role, as the ISO 8601 time an `expiresAt` carries: `<n>h` (1 to 8760) or
 * `<n>d` (1 to 3650), that long from `now`; `YYYY-MM-DD`, the end of that day; `YYYY-MM-DDTHH:MM`, that time, each in the caller's own
 * time zone but where the time names one (`Z`, `+02:00`); `never`, null. Anything else, undefined.
 * @param word What the person chose: `8h`, `30d`, a date, a date with a time, or `never`.
 * @param now The moment a length counts from.
 */
export function expiresAtOf(word: string, now: Date) {
  if (word === 'never') return null;
  const length = /^(\d{1,4})([hd])$/.exec(word);
  if (length !== null) {
    const { most, ms } = LENGTHS[length[2] === 'h' ? 'h' : 'd'];
    const n = Number(length[1]);
    return n >= 1 && n <= most ? new Date(now.getTime() + n * ms).toISOString() : undefined;
  }
  const date = /^(\d{4})-(\d{2})-(\d{2})(T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?(Z|[+-]\d{2}:\d{2})?)?$/.exec(word);
  if (date === null) return undefined;
  const [y, m, d] = [Number(date[1]), Number(date[2]), Number(date[3])];
  if (dayOf(y, m, d) === undefined) return undefined;
  if (date[4] === undefined) return new Date(y, m - 1, d + 1).toISOString();
  const at = new Date(word);
  return Number.isNaN(at.getTime()) ? undefined : at.toISOString();
}

/** What `POST /api/tokens` answers, once: the token as listed, and the token itself, which the store keeps only the digest of. */
export const TokenMinted = Schema.Struct({
  ...Token.fields,
  token: Schema.String.annotate({ description: 'The token itself, answered this once: the store keeps only its digest.' }),
}).annotate({ identifier: 'TokenMinted' });
export type TokenMinted = typeof TokenMinted.Type;

/** The standing tokens, minted, listed and retired by the owner alone: any other caller is refused (403). */
export class TokensGroup extends HttpApiGroup.make('tokens').add(
  HttpApiEndpoint.get('list', '/api/tokens', { success: TokenList, error: [Forbidden, InternalError] }).annotate(
    OpenApi.Description,
    'Lists the standing tokens the store keeps by name, each with the user it signs in, who minted it, the roles bound to that user, when it expires and whether it has; never the token. Answers TokenList.',
  ),
  HttpApiEndpoint.post('mint', '/api/tokens', {
    payload: TokenMint,
    success: TokenMinted.pipe(Schema.annotate({ httpApiStatus: 201 })),
    error: [BadRequest, Invalid, Conflict, Forbidden, InternalError],
  }).annotate(
    OpenApi.Description,
    'Mints a standing token that signs in a named user, expiring when asked. Answers TokenMinted with a 201, the token itself once, which the store keeps only the digest of.',
  ),
  HttpApiEndpoint.delete('retire', '/api/tokens/:name', {
    params: { name: Schema.String.annotate({ description: 'The name of the token to retire.' }) },
    success: Token,
    error: [NotFound, Forbidden, InternalError],
  }).annotate(OpenApi.Description, 'Retires a standing token by its name, so it is refused from then on. Answers the Token retired.'),
) {}
