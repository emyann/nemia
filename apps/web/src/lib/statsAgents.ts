/**
 * The Agents tab of a factory's Stats page decides two things: which agent its panel shows, and the day an agent was last edited in the
 * range. Both are proved by `contracts/stats-agents.contract.ts`.
 */
import type { AgentShownOf, EditedOnOf } from '../../contracts/stats-agents.contract.ts';

/**
 * The agent the panel shows: the one the address names where it ran, else the first card, else none.
 * @param agents The agents that ran, in the order of the cards.
 * @param row The agent the address names, if any.
 */
export const agentShownOf: AgentShownOf = (agents, row) => {
  if (row !== undefined && agents.some((agent) => agent === row)) return row;
  return agents.at(0) ?? null;
};

/**
 * The latest day a mark says the agent was edited, or null where none does.
 * @param marks The changes to what runs froze in the range.
 * @param agent The agent.
 */
export const editedOnOf: EditedOnOf = (marks, agent) => {
  const days = marks.filter((mark) => mark.kind === 'agent' && mark.name === agent).map((mark) => mark.day);
  return [...days].sort().at(-1) ?? null;
};
