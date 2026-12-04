/**
 * The grants a caller presenting an agent's standing token is judged by (agent-orchestrator, src/role/grant.ts, `tokenGrantsOf`), handed
 * to the judgement of the roles (`grantOf`, `role-grant.contract.ts`) in place of the bindings that hold its agent. The token holds the
 * roles the person named when minting it, each bound to the agent it was minted for in the factory it is bound to (store-wide where it is
 * bound to none), and nothing else of what the store binds: a RoleBinding or a ClusterRoleBinding that names its agent holds the agent's
 * sessions, never the token, so a token reaches no further than its roles whatever is bound to its agent. The bindings of the group of
 * every caller (`system:authenticated`, the built-in `system:discovery` among them) hold it as they hold every caller. Pure: the verb
 * reads each role's rules (a role gone gives none) and the bindings.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { RoleRule } from 'objects';
import type { BoundGrant, GrantRole } from './role-grant.contract.ts';

/** An agent's standing token as its grants are made of it: its name, the agent it was minted for and its factory (null: store-wide). */
export type TokenGrantee = { readonly name: string; readonly agent: string; readonly factory: string | null };

/** One role the token holds, with that role's rules as the store keeps them now (none where the role is gone). */
export type TokenRoleRules = { readonly role: GrantRole; readonly rules: BoundGrant['rules'] };

/** Whether `grant` holds the group of every caller. */
const holdsEveryCaller = (grant: BoundGrant) =>
  grant.subjects.some((subject) => subject.kind === 'Group' && subject.name === 'system:authenticated');

/** Whether `grant` is the token's own binding of a role: kind `Token`, the token's name, its factory. */
const isTokens = (grant: BoundGrant, token: TokenGrantee) =>
  grant.binding.kind === 'Token' && grant.binding.name === token.name && grant.binding.namespace === token.factory;

/** Whether `grant` binds its role to the token's agent alone, in the binding's namespace. */
const toTheAgentAlone = (grant: BoundGrant, token: TokenGrantee) =>
  grant.subjects.length === 1 &&
  grant.subjects.every((subject) => subject.kind === 'Agent' && subject.name === token.agent && subject.namespace === undefined);

/** Whether two lists hold the same words in the same order. */
const sameWords = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((word, i) => word === b[i]);

/** Whether two rules say the same. */
const sameRule = (a: RoleRule, b: RoleRule) =>
  sameWords(a.resources, b.resources) &&
  sameWords(a.resourceNames, b.resourceNames) &&
  sameWords(a.verbs, b.verbs) &&
  a.ownRun === b.ownRun;

/** Whether two lists of rules say the same, in the same order. */
const sameRules = (a: BoundGrant['rules'], b: BoundGrant['rules']) =>
  a.length === b.length &&
  a.every((rule, i) => {
    const other = b.at(i);
    return other !== undefined && sameRule(rule, other);
  });

/** Whether two grants are one binding of one role with the same rules. */
const sameGrant = (a: BoundGrant, b: BoundGrant) =>
  a.binding.kind === b.binding.kind &&
  a.binding.name === b.binding.name &&
  a.binding.namespace === b.binding.namespace &&
  a.role.kind === b.role.kind &&
  a.role.name === b.role.name &&
  sameRules(a.rules, b.rules);

const tokenGrantsSpec = spec<(token: TokenGrantee, roles: readonly TokenRoleRules[], bound: readonly BoundGrant[]) => BoundGrant[]>({
  ensures: {
    eachRoleIsBoundToTheTokensAgent: {
      description: 'Each role the token holds is granted, with its rules, by the token, to the agent it was minted for alone',
      condition: ({ input: [token, roles], output }) =>
        roles.every((held) =>
          output.some(
            (grant) =>
              isTokens(grant, token) &&
              toTheAgentAlone(grant, token) &&
              grant.role.kind === held.role.kind &&
              grant.role.name === held.role.name &&
              sameRules(grant.rules, held.rules),
          ),
        ),
    },
    theTokenGrantsNoRoleItDoesNotHold: {
      description: 'Every grant by a token is the token’s own, to its agent alone, of a role it holds',
      condition: ({ input: [token, roles], output }) =>
        output.every(
          (grant) =>
            grant.binding.kind !== 'Token' ||
            (isTokens(grant, token) &&
              toTheAgentAlone(grant, token) &&
              roles.some(
                (held) => held.role.kind === grant.role.kind && held.role.name === grant.role.name && sameRules(held.rules, grant.rules),
              )),
        ),
    },
    noBindingOfTheAgentHoldsTheToken: {
      description: 'Of what the store binds, only a binding that holds every caller is kept: none that names the agent holds its token',
      condition: ({ input: [, , bound], output }) =>
        output.every((grant) => grant.binding.kind === 'Token' || (holdsEveryCaller(grant) && bound.some((one) => sameGrant(one, grant)))),
    },
    whatHoldsEveryCallerHoldsTheToken: {
      description: 'Every binding of the group of every caller holds the token too, as it holds every caller',
      condition: ({ input: [, , bound], output }) =>
        bound.every(
          (grant) =>
            grant.binding.kind === 'Token' ||
            !holdsEveryCaller(grant) ||
            output.some(
              (one) =>
                one.binding.kind === grant.binding.kind &&
                one.binding.name === grant.binding.name &&
                one.binding.namespace === grant.binding.namespace &&
                one.role.name === grant.role.name,
            ),
        ),
    },
  },
});

/** `tokenGrantsOf`'s type, which `src/role/grant.ts` takes: the grants a caller presenting an agent's standing token is judged by. */
export type TokenGrantsOf = Implementation<typeof tokenGrantsSpec>;
