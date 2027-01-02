/**
 * Which of the approvals `admin` does not give a rule for auto hands the agent it is confirmed for (`contracts/rule-asks.contract.ts`):
 * what `nemia policy confirm` asks of who confirms it. Pure.
 */
import type { RuleAsks } from '../../contracts/rule-asks.contract.ts';

/**
 * The roles whoever confirms `rule` must hold in its factory.
 * @param rule The rule that approves proposals: what it covers, whether it takes a widening, and whose proposals.
 * @param user The user who confirms it; null for an agent.
 */
export const ruleAsks: RuleAsks = (rule, user) => [
  ...(rule.proposedBy.length === 0 || (user !== null && rule.proposedBy.includes(user)) ? (['own-proposals'] as const) : []),
  ...(rule.widens ? (['wider-access'] as const) : []),
  ...(rule.resources.includes('factories') && rule.verbs.includes('update') ? (['factory-instruction'] as const) : []),
];
