/**
 * `nemia token add`, `nemia token ls` and `nemia token rm`, entries of the command table: the standing tokens, minted by the person under a
 * name for a holder — the person, or an agent bound to one factory or store-wide and holding roles — printed once, listed by name and
 * retired by name, a request presenting one refused as unknown from then on. Served by the api's `tokens` group, whose handlers take the
 * person's token alone (`personOnly`) before they call these; out of an agent's reach (class `none`) but for the list, a read of names.
 * The in-process CLI serves none of them: a token is minted through the api, where the caller is judged.
 */
import { Clock, Effect } from 'effect';
import { TOKEN_ADD_WORDS, TOKEN_LS_WORDS, TOKEN_RM_WORDS, type RoleRef, type Token, type TokenList, type TokenMinted } from 'objects';
import type { Args } from '../command/command.ts';
import type { Served } from '../command/entry.verb.ts';
import { Invalid } from '../refusal/refusal.ts';
import { builtinClusterRoles } from '../role/index.ts';
import { RoleDoor } from '../role/role.store.ts';
import { tokenExpired, type TokenHolder } from './token.ts';
import { TokenDoor, holderOf, standingOf, type PersonTokenFiled } from './token.store.ts';

/** A text argument, or undefined where it was not given. */
const textOf = (args: Args, key: string) => (typeof args[key] === 'string' ? args[key] : undefined);

/**
 * The token `record` is, as the api lists it: its name, its holder, when it was minted, when it expires and whether it has by `now`;
 * never the token, nor its digest.
 * @param record The person's token as the store files it.
 * @param now The time the list is read at, in milliseconds.
 */
function tokenOf(record: PersonTokenFiled, now: number) {
  const holder = holderOf(record);
  const expiry = {
    ...(record.expiresAt === undefined ? {} : { expiresAt: record.expiresAt }),
    expired: tokenExpired(standingOf(record).expiresAt, now),
  };
  if (holder.kind === 'person') return { name: record.name, holder: 'person', createdAt: record.createdAt, ...expiry } satisfies Token;
  return {
    name: record.name,
    holder: 'agent',
    agent: holder.agent,
    ...(holder.factory === null ? {} : { factory: holder.factory }),
    roles: holder.roles,
    createdAt: record.createdAt,
    ...expiry,
  } satisfies Token;
}

/** The names a comma list says, none where it was not given. */
const namesOf = (text: string | undefined) =>
  text === undefined
    ? []
    : text
        .split(',')
        .map((name) => name.trim())
        .filter((name) => name !== '');

/**
 * The holder `args` say: an agent's where `--agent` names one, or roles do (the agent named after the token), bound to `--factory`
 * (store-wide where left out) and holding the ClusterRoles of `--clusterrole` and the Roles of `--role`; else the person's. Refused
 * `Invalid`: a factory with no roles and no agent, an agent with no role, a `--role` with no factory, and a role that is not kept (a
 * built-in or written ClusterRole, or a Role of the factory).
 * @param args The command's parsed arguments.
 * @param name The token's name, the agent's where roles are named and no agent.
 */
const holderAsked = (args: Args, name: string) =>
  Effect.gen(function* () {
    const named = textOf(args, 'agent');
    const agent = named ?? (namesOf(textOf(args, 'clusterroles')).length + namesOf(textOf(args, 'roles')).length > 0 ? name : undefined);
    const factory = textOf(args, 'factory');
    const clusterroles = namesOf(textOf(args, 'clusterroles'));
    const roles = namesOf(textOf(args, 'roles'));
    const shape = 'nemia token add <name> [--agent <agent>] [--factory <factory>] --clusterrole <names> [--role <names>]';
    if (agent === undefined) {
      if (factory !== undefined)
        return yield* new Invalid({
          message: `a factory says an agent's token, and this one names no roles: add --clusterrole view: ${shape}.`,
        });
      return { kind: 'person' } satisfies TokenHolder;
    }
    if (clusterroles.length === 0 && roles.length === 0)
      return yield* new Invalid({
        message: `an agent's token holds at least one role, and this one names none: add --clusterrole view, or another role: ${shape}.`,
      });
    if (roles.length > 0 && factory === undefined)
      return yield* new Invalid({ message: `--role names Roles of one factory, and this one names no --factory: ${shape}.` });
    const door = yield* RoleDoor;
    const builtin = builtinClusterRoles(new Date(0).toISOString());
    const held: RoleRef[] = [];
    for (const name of clusterroles) {
      const kept = builtin.some((role) => role.metadata.name === name) || (yield* door.clusterRoles.read(null, name)) !== undefined;
      if (!kept)
        return yield* new Invalid({
          message: `no ClusterRole named ${name} is kept: nemia get clusterroles lists the names of those that are.`,
        });
      held.push({ kind: 'ClusterRole', name });
    }
    for (const name of roles) {
      if (factory === undefined || (yield* door.roles.read(factory, name)) === undefined)
        return yield* new Invalid({
          message: `no Role named ${name} is kept in ${factory ?? 'no factory'}: nemia get roles -n ${factory ?? '<factory>'} lists the names of those that are.`,
        });
      held.push({ kind: 'Role', name });
    }
    return { kind: 'agent', agent, factory: factory ?? null, roles: held } satisfies TokenHolder;
  });

/**
 * `nemia token add <name> [--agent <agent>] [--factory <factory>] [--clusterrole <names>] [--role <names>] [--expires <when>]`:
 * a standing token minted, answered once; `expiresAt` (an ISO time after now) is what `--expires` came to.
 */
export const TOKEN_ADD: Served<TokenMinted> = {
  ...TOKEN_ADD_WORDS,
  handler: (args: Args) =>
    Effect.gen(function* () {
      const name = String(args.name ?? '');
      const now = yield* Clock.currentTimeMillis;
      const expiresAt = textOf(args, 'expiresAt');
      if (expiresAt !== undefined && !(Date.parse(expiresAt) > now))
        return yield* new Invalid({
          message: `expiresAt is not a time after now: send an ISO 8601 time in the future, or leave it out for a token that never expires.`,
        });
      const holder = yield* holderAsked(args, name);
      const door = yield* TokenDoor;
      const token = yield* door.persons.mint(name, holder, new Date(now), expiresAt);
      const kept = (yield* door.persons.list()).find((t) => t.name === name);
      return {
        ...tokenOf(
          kept ?? { name, createdAt: new Date(now).toISOString(), holder, ...(expiresAt === undefined ? {} : { expiresAt }) },
          now,
        ),
        token,
      };
    }),
};

/** `nemia token ls`: the standing tokens the store keeps, each its name, holder and when it was minted, never a token or its digest. */
export const TOKEN_LS: Served<TokenList> = {
  ...TOKEN_LS_WORDS,
  handler: () =>
    Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      const kept = yield* (yield* TokenDoor).persons.list();
      return { tokens: kept.map((record) => tokenOf(record, now)) };
    }),
};

/** `nemia token rm <name>`: the token named retired, a request presenting it refused as unknown from then on. */
export const TOKEN_RM: Served<Token> = {
  ...TOKEN_RM_WORDS,
  handler: (args: Args) =>
    Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      return tokenOf(yield* (yield* TokenDoor).persons.revoke(String(args.name ?? '')), now);
    }),
};

/** The token commands, in the order `nemia`'s help lists them. */
export const TOKEN_COMMANDS: readonly Served[] = [TOKEN_ADD, TOKEN_LS, TOKEN_RM] as readonly Served[];
