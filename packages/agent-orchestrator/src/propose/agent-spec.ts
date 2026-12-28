/**
 * An agent read as the spec an Agent object carries (`AgentSpec` of objects): its role, description, keys, the skills and MCP servers it
 * names and what a step may override of it, each joined as its line writes them (`overridable` null for no line), its harness prompt,
 * its instructions, and the files its `output:`, `view:` and `gateView:` name (`besideOf`, each its file and text). One reading for the
 * agent on disk (`agentNow`, `current.verb.ts`) and for an agent composed from an upgrade's merge. Pure.
 */
import type { Agent } from '../agents/agents.ts';
import { besideOf } from '../agents/beside/beside.ts';

/**
 * The spec `agent` says, as it parses (`parseAgent`).
 * @param agent The agent as it parses, its `read` finding the files beside it.
 */
export function agentSpecOf(agent: Agent) {
  return {
    ...(agent.role !== undefined && { role: agent.role }),
    ...(agent.description !== undefined && { description: agent.description }),
    keys: agent.keys,
    ...(agent.skills !== undefined && { skills: agent.skills.join(', ') }),
    ...(agent.harnessPrompt !== undefined && { harnessPrompt: agent.harnessPrompt }),
    ...(agent.mcp !== undefined && { mcp: agent.mcp.join(', ') }),
    overridable: agent.overridable === undefined ? null : agent.overridable.join(', '),
    ...besideOf(agent),
    instructions: agent.body,
  };
}
