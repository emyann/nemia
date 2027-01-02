/**
 * Which of the approvals `admin` does not give a rule for auto hands an agent (agent-orchestrator, src/auto/rule-asks.ts, `ruleAsks`):
 * under a confirmed rule an agent approves with none of their roles asked of it, so who confirms the rule is asked for them instead. Else a
 * user bound to `admin` confirms a rule and has an agent give the approval it is refused. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { KeptApproval } from './proposal-approval.contract.ts';

/** A rule that approves proposals, as far as it hands an approval on: what it covers, whether it takes a widening, and whose proposals. */
export type RuleHanding = {
  readonly resources: readonly string[];
  readonly verbs: readonly string[];
  readonly widens: boolean;
  readonly proposedBy: readonly string[];
};

const ruleAsksSpec = spec<(rule: RuleHanding, user: string | null) => readonly KeptApproval[]>({
  ensures: {
    itsOwn: {
      description: "Confirming asks own-proposals exactly where the rule takes anyone's proposals, or names the user who confirms it",
      condition: ({ input: [rule, user], output }) =>
        output.includes('own-proposals') === (rule.proposedBy.length === 0 || (user !== null && rule.proposedBy.includes(user))),
    },
    wider: {
      description: 'Confirming asks wider-access exactly where the rule takes a proposal that widens access',
      condition: ({ input: [rule], output }) => output.includes('wider-access') === rule.widens,
    },
    instruction: {
      description:
        'Confirming asks factory-instruction exactly where the rule covers an update of the Factory, which carries its instruction',
      condition: ({ input: [rule], output }) =>
        output.includes('factory-instruction') === (rule.resources.includes('factories') && rule.verbs.includes('update')),
    },
  },
  open: true,
});

/**
 * `ruleAsks`'s type, which `src/auto/rule-asks.ts` takes: the roles whoever confirms a rule must hold in its factory. The order and any
 * repeat are the code's (`open`): the first lacked is refused, and each is asked.
 */
export type RuleAsks = Implementation<typeof ruleAsksSpec>;
