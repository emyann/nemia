/**
 * Who calls the api (agent-orchestrator, src/token/token.ts, `callerOf`), from the token a request presents and what the route it asks
 * needs of one. Two kinds of token: a session's, minted as the session is filed and handed to it in its environment, bound to its run,
 * step and try as a Kubernetes bound ServiceAccount token is bound to its Pod; and a standing one, named, minted by the person through
 * the api (`POST /api/tokens`), printed once, kept as its digest alone and retired by its name, which says its holder: the person, under
 * the name of the device it is for (`laptop`, `board`), or an agent, under the agent's own name (`operator`, or the token's own name where
 * the person named no agent), bound to one factory or store-wide, holding the roles the person named when minting it (`roles`: built-in
 * or written ClusterRoles, or Roles of its factory), which hold it whatever its factory's access mode. A standing token may expire
 * (`expiresAt`): from that moment on it is refused `token-expired`, judged against the clock on each request (`now`), as a Kubernetes
 * bound token is refused past its `exp`; one with no expiry, every token minted before expiries were said among them, never expires
 * (`tokenExpired`). A record minted before holders were said reads as the person's. What a route needs (`TokenNeed`): nothing, which the
 * api's routes no longer answer (an in-process program alone asks with none, and is the person); a token, any live one (every route the
 * api answers); or a standing one (the MCP port, always: never a session's). Read afresh on each request and remembered nowhere. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { CallerKind, RoleRef, TokenRefusal } from 'objects';

/**
 * What a request's route needs of a token: `none`, a request with none being the person (an in-process program; no route the api answers);
 * `token`, any live one (every route the api answers); `standing`, one the person minted, held by the person or an agent (the MCP port).
 */
export type TokenNeed = 'none' | 'token' | 'standing';

/**
 * What a session token was minted for, the subject its roles are bound to: `agent`, a session or a command that runs as an agent (a
 * step's, or Nemia's); `step`, a command node or a check whose step names no agent, which runs under its step's name; `program`, a
 * factory's program, under its own name. Kubernetes' subject kinds have none of these: a binding names them (objects' `RoleSubject`).
 */
export type TokenSubject = 'agent' | 'step' | 'program';

/**
 * What the store keeps of a session token it minted, found by the token's digest: the session's agent (a step's name where it runs as
 * its step, a program's name for a program), what it was minted for (`holds`), its factory (null for a session of the store's own,
 * Nemia's, which works in every factory), the run, its workflow, the step and try it was filed for (null for a session that is no
 * run's), and whether the session's harness asks the person before each of its calls (`asks`: it was filed with a call admission, which
 * holds the gate rule with a prompt; false where the record names none).
 */
export type TokenRecord = {
  readonly agent: string;
  readonly holds: TokenSubject;
  readonly asks: boolean;
  readonly factory: string | null;
  readonly run: string | null;
  readonly workflow: string | null;
  readonly step: string | null;
  readonly attempt: number;
};

/**
 * Who holds a standing token: the person, or an agent by its name, bound to a factory (null: store-wide), with the roles the token holds
 * (`roles`: each a ClusterRole, built-in or written, or a Role of the token's factory), bound to that agent and to no other subject.
 */
export type TokenHolder =
  | { readonly kind: Extract<CallerKind, 'person'> }
  | {
      readonly kind: Extract<CallerKind, 'agent'>;
      readonly agent: string;
      readonly factory: string | null;
      readonly roles: readonly RoleRef[];
    };

/**
 * What the store keeps of a standing token, found by its digest: its name, its holder, and when it expires (`expiresAt`, in milliseconds
 * since 1970, as `Date.parse` reads the record's ISO 8601 time; null where it never does; NaN, a time that does not read, is expired).
 */
export type StandingRecord = { readonly name: string; readonly holder: TokenHolder; readonly expiresAt: number | null };

/**
 * The caller a request is: the person, under the name of the token it presented (null: an in-process program, which presents none); an
 * agent, by a live session (what it was minted for, its run, workflow and step, `token` null) or by a standing token (an agent's, its
 * name, run, workflow and step null, and the roles it holds; `roles` null for a session's, whose roles are those bound to it); or refused
 * with its reason.
 */
export type CallerOf =
  | { readonly kind: Extract<CallerKind, 'person'>; readonly token: string | null }
  | {
      readonly kind: Extract<CallerKind, 'agent'>;
      readonly agent: string;
      readonly holds: TokenSubject;
      readonly factory: string | null;
      readonly run: string | null;
      readonly workflow: string | null;
      readonly step: string | null;
      readonly token: string | null;
      readonly roles: readonly RoleRef[] | null;
      readonly asks: boolean;
    }
  | { readonly kind: 'refused'; readonly reason: TokenRefusal };

/**
 * Whether a standing token whose expiry is `expiresAt` has expired at `now`: it has an expiry, and that moment is not after now. Written
 * as "not honoured" so a time that does not read (NaN), compared false with every number, is expired, never honoured for ever.
 */
const lapsed = (expiresAt: number | null, now: number) => !(expiresAt === null || expiresAt > now);

const tokenExpiredSpec = spec<(expiresAt: number | null, now: number) => boolean>({
  ensures: {
    noExpiryNeverExpires: {
      description: 'A standing token with no expiry has not expired, whatever the time',
      condition: ({ input: [expiresAt], output }) => expiresAt !== null || !output,
    },
    expiredExactlyFromItsExpiry: {
      description: 'A standing token with an expiry has expired exactly when that moment is not after now; one that does not read has',
      condition: ({ input: [expiresAt, now], output }) => expiresAt === null || output === lapsed(expiresAt, now),
    },
  },
});

/**
 * `tokenExpired`'s type, which `src/token/token.ts` takes: whether a standing token has expired, the one judge both of `callerOf`'s
 * refusal and of the list's `expired` (`nemia token ls`, `GET /api/tokens`).
 */
export type TokenExpired = Implementation<typeof tokenExpiredSpec>;

/** Whether `output` is a refusal for `reason`. */
const refusedFor = (output: CallerOf, reason: TokenRefusal) => output.kind === 'refused' && output.reason === reason;

/** A token presented that is no standing one: a session's, or one the store never minted. */
const sessionSide = (presented: boolean, standing: StandingRecord | null) => presented && standing === null;

/** A standing token presented that has not expired at `now`. */
const honoured = (presented: boolean, standing: StandingRecord | null, now: number): standing is StandingRecord =>
  presented && standing !== null && !lapsed(standing.expiresAt, now);

/** Whether the caller's roles are the holder's, by kind and name, in order. */
const sameRoles = (a: readonly RoleRef[] | null, b: readonly RoleRef[]) =>
  a !== null &&
  a.length === b.length &&
  a.every((role, i) => {
    const other = b.at(i);
    return other !== undefined && role.kind === other.kind && role.name === other.name;
  });

const callerOfSpec = spec<
  (presented: boolean, need: TokenNeed, standing: StandingRecord | null, record: TokenRecord | null, live: boolean, now: number) => CallerOf
>({
  requires: ({ input: [presented, , standing] }) => presented || standing === null,
  ensures: {
    noTokenIsThePersonWhereNoneIsNeeded: {
      description: 'A program that presents no token, to what needs none, is the person, under no token’s name',
      condition: ({ input: [presented, need], output }) =>
        presented || need !== 'none' || (output.kind === 'person' && output.token === null),
    },
    noTokenIsRefusedWhereOneIsNeeded: {
      description: 'A request that presents no token, to a route that needs one, is refused for it',
      condition: ({ input: [presented, need], output }) => presented || need === 'none' || refusedFor(output, 'token-required'),
    },
    anExpiredStandingTokenIsRefused: {
      description: 'A standing token that has expired is refused as expired, whoever holds it and whatever the route needs',
      condition: ({ input: [presented, , standing, , , now], output }) =>
        !(presented && standing !== null && lapsed(standing.expiresAt, now)) || refusedFor(output, 'token-expired'),
    },
    onlyAnExpiredStandingTokenIsRefusedAsExpired: {
      description: 'No request is refused as expired but one that presents a standing token that has expired',
      condition: ({ input: [presented, , standing, , , now], output }) =>
        !refusedFor(output, 'token-expired') || (presented && standing !== null && lapsed(standing.expiresAt, now)),
    },
    aPersonHeldTokenIsThePersonUnderItsName: {
      description:
        'A standing token the person holds and that has not expired is the person, under the token’s name, whatever the route needs',
      condition: ({ input: [presented, , standing, , , now], output }) =>
        !(honoured(presented, standing, now) && standing.holder.kind === 'person') ||
        (output.kind === 'person' && output.token === standing.name),
    },
    anAgentHeldTokenIsItsAgent: {
      description:
        'A standing token an agent holds and that has not expired is that agent, as an agent, in the factory it is bound to, under the token’s name and holding its roles, in no run, workflow or step',
      condition: ({ input: [presented, , standing, , , now], output }) =>
        !(honoured(presented, standing, now) && standing.holder.kind === 'agent') ||
        (output.kind === 'agent' &&
          output.agent === standing.holder.agent &&
          output.holds === 'agent' &&
          output.factory === standing.holder.factory &&
          sameRoles(output.roles, standing.holder.roles) &&
          output.token === standing.name &&
          !output.asks &&
          output.run === null &&
          output.workflow === null &&
          output.step === null),
    },
    aSessionTokenIsNeverThePerson: {
      description: 'A request that presents a token that is no standing one is never the person',
      condition: ({ input: [presented, , standing], output }) => !sessionSide(presented, standing) || output.kind !== 'person',
    },
    unknownRefused: {
      description: 'A token the store never minted is refused as unknown, whatever the route needs',
      condition: ({ input: [presented, , standing, record], output }) =>
        !(sessionSide(presented, standing) && record === null) || refusedFor(output, 'unknown-token'),
    },
    aSessionTokenIsRefusedWhereAStandingOneIsNeeded: {
      description: "A session's token, to a route that needs a standing one, is refused for it",
      condition: ({ input: [presented, need, standing, record], output }) =>
        !(sessionSide(presented, standing) && record !== null && need === 'standing') || refusedFor(output, 'person-token-required'),
    },
    endedRefused: {
      description: "A session's token whose try is no longer live is refused, where the route takes a session's",
      condition: ({ input: [presented, need, standing, record, live], output }) =>
        !(sessionSide(presented, standing) && record !== null && need !== 'standing' && !live) || refusedFor(output, 'session-ended'),
    },
    liveIsItsAgent: {
      description:
        "A live session's token, where the route takes a session's, is its agent, as what it was minted for, in its factory, run, workflow and step",
      condition: ({ input: [presented, need, standing, record, live], output }) =>
        !(sessionSide(presented, standing) && record !== null && need !== 'standing' && live) ||
        (output.kind === 'agent' &&
          output.agent === record.agent &&
          output.holds === record.holds &&
          output.factory === record.factory &&
          output.run === record.run &&
          output.workflow === record.workflow &&
          output.step === record.step &&
          output.token === null &&
          output.roles === null &&
          output.asks === record.asks),
    },
  },
});

/** `callerOf`'s type, which `src/token/token.ts` takes. */
export type CallerOfToken = Implementation<typeof callerOfSpec>;
