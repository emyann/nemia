/**
 * The pairs of resource and verb a proposal rule reaches past its agent's roles (`contracts/proposal-rule.contract.ts`): each pair the
 * rule covers that the roles bound to the agent do not grant at every name the rule names, and the approval of proposals where they do
 * not grant that. Empty: the rule may be confirmed. Each pair is judged by the roles' one judgement (`grantOf`). Pure.
 */
import { grantOf } from '../role/grant.ts';
import type { ChangeVerb } from '../../contracts/proposal-approval.contract.ts';
import type { ApprovalUngranted, Past, ProposalRuleReach, ReachesPast, RuleSite } from '../../contracts/proposal-rule.contract.ts';
import type { BoundGrant, GrantCaller } from '../../contracts/role-grant.contract.ts';

/** The resource the approval of a proposal is, as a role's rule names it. */
const APPROVAL = 'proposals/approve';

/**
 * Whether the roles in `bound` grant the agent of `site` `verb` on `resource`'s `subresource` at `name` (null: none named), in the factory.
 * @param bound Every binding that could hold the agent, with its role's rules.
 * @param site The agent and the factory its rule applies in.
 * @param resource The resource asked.
 * @param subresource The sub-resource asked, null for none.
 * @param verb The verb asked.
 * @param name The object's name, null where none is named.
 */
const grantedAt = (
  bound: readonly BoundGrant[],
  site: RuleSite,
  resource: string,
  subresource: string | null,
  verb: ChangeVerb,
  name: string | null,
) => {
  const subject: GrantCaller = {
    kind: 'subject',
    holds: 'agent',
    name: site.agent,
    factory: site.factory,
    run: null,
    step: null,
    workflow: null,
  };
  return grantOf({ verb, resource, subresource, name, factory: site.factory, run: null }, subject, bound).decision === 'granted';
};

/**
 * Whether the roles leave `verb` on `resource` at `name` ungranted to the agent of `site`.
 * @param resource The resource of the pair.
 * @param verb The verb of the pair.
 * @param name The name asked, null where the request names none.
 * @param site The agent it is confirmed for and the factory whose proposals it takes.
 * @param bound Every binding that could hold the agent in that factory, with its role's rules.
 */
export const reachesPast: ReachesPast = (resource, verb, name, site, bound) => !grantedAt(bound, site, resource, null, verb, name);

/**
 * Whether the roles leave the approval of proposals ungranted to the agent of `site`: no grant of `create` on `proposals/approve` in
 * its factory.
 * @param site The agent and the factory its rule applies in.
 * @param bound Every binding that could hold the agent in that factory, with its role's rules.
 */
export const approvalUngranted: ApprovalUngranted = (site, bound) => !grantedAt(bound, site, 'proposals', 'approve', 'create', null);

/**
 * The pairs of resource and verb `rule` reaches past the roles of the agent of `site`, and `proposals/approve` with `create` where they
 * do not grant the approval. Empty: the rule may be confirmed.
 * @param rule The proposal rule asked to be confirmed: its resources, names and verbs.
 * @param site The agent it is confirmed for and the factory whose proposals it takes.
 * @param bound Every binding that could hold the agent in that factory, with its role's rules.
 */
export const proposalRuleReach: ProposalRuleReach = (rule, site, bound) => {
  const pairs: Past[] = rule.resources
    .flatMap((resource) => rule.verbs.map((verb) => ({ resource, verb })))
    .filter((pair) =>
      rule.resourceNames.length === 0
        ? reachesPast(pair.resource, pair.verb, null, site, bound)
        : rule.resourceNames.some((name) => reachesPast(pair.resource, pair.verb, name, site, bound)),
    );
  return approvalUngranted(site, bound) ? [...pairs, { resource: APPROVAL, verb: 'create' }] : pairs;
};
