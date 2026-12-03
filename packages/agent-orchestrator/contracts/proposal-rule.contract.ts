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
 * The proof is of the two judgements the answer is made of, each by `grantOf`: whether the rule reaches past the roles at one verb on
 * one resource at one
 * name (`reachesPast`), and whether the approval of proposals is ungranted (`approvalUngranted`). The answer lists the rule's pairs for
 * which the
 * first holds, and the approval where the second does: that listing is a map over the rule's resources, verbs and names, which the
 * verifier does
 * not answer in the work it is given with a `grantOf` call in every pair (tsverify card p25m, as it was for the rule's grants before), so
 * `src/approval/rule.test.ts` holds its laws in full: each pair named is one the rule covers or the approval, each pair that reaches
 * past at some name is named, and the approval is named exactly where it is ungranted.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import { grantOf } from '../src/role/grant.ts';
import type { ChangeVerb, ProposalRule } from './proposal-approval.contract.ts';
import type { BoundGrant, GrantCaller } from './role-grant.contract.ts';

/** A pair of resource and verb a rule reaches past the agent's roles by: one of the rule's, or `proposals/approve` with `create`. */
export type Past = { readonly resource: string; readonly verb: ChangeVerb };

/** Whose rule it is and where it applies: the agent it is confirmed for, and the factory whose proposals it takes. */
export type RuleSite = { readonly agent: string; readonly factory: string };

/** The agent of `site` as the roles judge it: its Agent subject, in the rule's factory, with no run or step. */
const subjectOf = (site: RuleSite) =>
  ({
    kind: 'subject',
    holds: 'agent',
    name: site.agent,
    factory: site.factory,
    run: null,
    step: null,
    workflow: null,
  }) satisfies GrantCaller;

/** Whether the roles bound in `bound` grant the agent of `site` `verb` on `resource` at `name` (null: none named), in the factory. */
const grantedAt = (bound: readonly BoundGrant[], site: RuleSite, resource: string, verb: ChangeVerb, name: string | null) =>
  grantOf({ verb, resource, subresource: null, name, factory: site.factory, run: null }, subjectOf(site), bound).decision === 'granted';

/** Whether the roles grant the agent of `site` the approval of proposals in the factory, of any proposal. */
const approvalGranted = (bound: readonly BoundGrant[], site: RuleSite) =>
  grantOf(
    { verb: 'create', resource: 'proposals', subresource: 'approve', name: null, factory: site.factory, run: null },
    subjectOf(site),
    bound,
  ).decision === 'granted';

const reachesPastSpec = spec<
  (resource: string, verb: ChangeVerb, name: string | null, site: RuleSite, bound: readonly BoundGrant[]) => boolean
>({
  ensures: {
    pastWhereUngranted: {
      description:
        'A rule reaches past the roles at a verb on a resource, at one name (null: a request naming none), exactly where they do not grant the agent it',
      condition: ({ input: [resource, verb, name, site, bound], output }) => output === !grantedAt(bound, site, resource, verb, name),
    },
  },
});

/** `reachesPast`'s type, which `src/approval/rule.ts` takes: whether the roles leave one verb on one resource at one name ungranted. */
export type ReachesPast = Implementation<typeof reachesPastSpec>;

const approvalUngrantedSpec = spec<(site: RuleSite, bound: readonly BoundGrant[]) => boolean>({
  ensures: {
    ungrantedWhereTheRolesDoNotGrantIt: {
      description:
        "The approval of proposals is named past the roles exactly where they do not grant the agent create on proposals/approve in the rule's factory",
      condition: ({ input: [site, bound], output }) => output === !approvalGranted(bound, site),
    },
  },
});

/** `approvalUngranted`'s type, which `src/approval/rule.ts` takes: whether the agent's roles leave the approval of proposals ungranted. */
export type ApprovalUngranted = Implementation<typeof approvalUngrantedSpec>;

/** `proposalRuleReach`'s type, which `src/approval/rule.ts` takes: the pairs a rule reaches past its agent's roles, and the approval. */
export type ProposalRuleReach = (rule: ProposalRule, site: RuleSite, bound: readonly BoundGrant[]) => readonly Past[];
