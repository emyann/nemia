/**
 * Whether a rule an agent proposed for approving proposals at auto may be confirmed (agent-orchestrator, src/approval/rule.ts,
 * `proposalRuleReach`): two layers, as Kubernetes keeps a Role apart from what a controller does under it — the roles bound to the agent
 * say what it may ever approve, the rule when it approves unasked — so a rule that reaches past what the agent's roles grant in the rule's
 * factory is refused when the person confirms it, naming each pair of resource and verb it reaches past, and the approval of proposals
 * itself (`proposals/approve`, `create`) where its roles do not grant that. Each pair is judged by the roles' one judgement (`grantOf`),
 * for the agent's Agent subject in the rule's factory, at every name the rule names (none: a request that names none, which only a role
 * rule of every name grants). A rule within them goes on. A role taken back later leaves the rule confirmed but reaching nothing:
 * `proposalApproval` judges the roles at every approval. Pure.
 *
 * Two laws are narrowed (tsverify card p25m): in full, "a rule every pair of which the roles grant reaches past nothing" and "a rule
 * any pair of which the roles do not grant reaches past it" were answered `bounded` together at the default budget when they read a
 * delegation's grants. `noneWhereGranted` is said of a rule of one verb, `someWhereUngranted` of the rule's first pair;
 * `src/approval/rule.test.ts` holds both full laws.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import { grantOf } from '../src/role/grant.ts';
import type { ChangeVerb, ProposalRule } from './proposal-approval.contract.ts';
import type { BoundGrant, GrantCaller } from './role-grant.contract.ts';

/** A pair of resource and verb a rule reaches past the agent's roles by: one of the rule's, or `proposals/approve` with `create`. */
export type Past = { readonly resource: string; readonly verb: ChangeVerb };

/** Whose rule it is and where it applies: the agent it is confirmed for, and the factory whose proposals it takes. */
export type RuleSite = { readonly agent: string; readonly factory: string };

/** The resource the approval of a proposal is, as a role's rule names it. */
const APPROVAL = 'proposals/approve';

/** The agent of `site` as the roles judge it: its Agent subject, in the rule's factory, with no run or step. */
const subjectOf = (site: RuleSite): GrantCaller => ({
  kind: 'subject',
  holds: 'agent',
  name: site.agent,
  factory: site.factory,
  run: null,
  step: null,
  workflow: null,
});

/** Whether the roles bound in `bound` grant the agent of `site` `verb` on `resource` at `name` (null: none named), in the factory. */
const grantedAt = (bound: readonly BoundGrant[], site: RuleSite, resource: string, verb: ChangeVerb, name: string | null) =>
  grantOf({ verb, resource, subresource: null, name, factory: site.factory, run: null }, subjectOf(site), bound).decision === 'granted';

/** Whether the roles grant the agent of `site` `verb` on `resource` at every name `rule` names, or at none where it names none. */
const grantedFor = (bound: readonly BoundGrant[], site: RuleSite, rule: ProposalRule, resource: string, verb: ChangeVerb) =>
  rule.resourceNames.length === 0
    ? grantedAt(bound, site, resource, verb, null)
    : rule.resourceNames.every((name) => grantedAt(bound, site, resource, verb, name));

/** Whether the roles grant the agent of `site` the approval of proposals in the factory, of any proposal. */
const approvalGranted = (bound: readonly BoundGrant[], site: RuleSite) =>
  grantOf(
    { verb: 'create', resource: 'proposals', subresource: 'approve', name: null, factory: site.factory, run: null },
    subjectOf(site),
    bound,
  ).decision === 'granted';

/** Whether `past` is the approval of proposals. */
const isApproval = (past: Past) => past.resource === APPROVAL && past.verb === 'create';

/** Whether `rule` covers `resource` with `verb`. */
const ruleNames = (rule: ProposalRule, resource: string, verb: ChangeVerb) =>
  rule.resources.includes(resource) && rule.verbs.includes(verb);

const proposalRuleReachSpec = spec<(rule: ProposalRule, site: RuleSite, bound: readonly BoundGrant[]) => readonly Past[]>({
  ensures: {
    eachPastIsTheRulesOrTheApproval: {
      description: 'Each pair named past the roles is one the rule covers, or the approval of proposals',
      condition: ({ input: [rule], output }) => output.every((p) => isApproval(p) || ruleNames(rule, p.resource, p.verb)),
    },
    eachPastIsUngranted: {
      description:
        "Each of the rule's pairs named past the roles is one they do not grant the agent at every name the rule covers, and the approval is named only where they do not grant it",
      condition: ({ input: [rule, site, bound], output }) =>
        output.every((p) =>
          isApproval(p) ? !approvalGranted(bound, site) : !grantedFor(bound, site, rule, p.resource, p.verb),
        ),
    },
    theApprovalWhereUngranted: {
      description: "A rule of an agent whose roles do not grant it the approval of proposals in the rule's factory reaches past it",
      condition: ({ input: [, site, bound], output }) => approvalGranted(bound, site) || output.some((p) => isApproval(p)),
    },
    noneWhereGranted: {
      description:
        'A rule of one verb every pair of which the roles grant, of an agent they grant the approval of proposals, reaches past nothing',
      condition: ({ input: [rule, site, bound], output }) =>
        rule.verbs.length !== 1 ||
        !approvalGranted(bound, site) ||
        !rule.resources.every((r) => rule.verbs.every((v) => grantedFor(bound, site, rule, r, v))) ||
        output.length === 0,
    },
    someWhereUngranted: {
      description: 'A rule whose first pair of resource and verb the roles do not grant reaches past it',
      condition: ({ input: [rule, site, bound], output }) => {
        const resource = rule.resources.at(0);
        const verb = rule.verbs.at(0);
        return (
          resource === undefined ||
          verb === undefined ||
          grantedFor(bound, site, rule, resource, verb) ||
          output.some((p) => p.resource === resource && p.verb === verb)
        );
      },
    },
  },
});

/** `proposalRuleReach`'s type, which `src/approval/rule.ts` takes. */
export type ProposalRuleReach = Implementation<typeof proposalRuleReachSpec>;
