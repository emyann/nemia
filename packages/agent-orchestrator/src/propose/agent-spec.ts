/**
 * An agent read as the spec an Agent object carries (`AgentSpec` of objects): its role, description, keys, the skills and MCP servers it
 * names and what a step may override of it, each joined as its line writes them (`overridable` null for no line), its harness prompt,
 * its instructions, and the result schema its `output:` names (`output`, its file and text) where one is given. One reading for the
 * agent on disk (`agentNow`, `current.verb.ts`) and for an agent composed from an upgrade's merge. Pure.
 */
import type { Agent } from '../agents/agents.ts';

/**
 * The spec `agent` says, as it parses (`parseAgent`), with the result schema `schema` its `output:` names, where one is given.
 * @param agent The agent as it parses.
 * @param schema The file and text of the result schema its `output:` names; absent or null where none is given.
 */
export function agentSpecOf(agent: Agent, schema?: { readonly file: string; readonly text: string } | null) {
  return {
    ...(agent.role !== undefined && { role: agent.role }),
    ...(agent.description !== undefined && { description: agent.description }),
    keys: agent.keys,
    ...(agent.skills !== undefined && { skills: agent.skills.join(', ') }),
    ...(agent.harnessPrompt !== undefined && { harnessPrompt: agent.harnessPrompt }),
    ...(agent.mcp !== undefined && { mcp: agent.mcp.join(', ') }),
    overridable: agent.overridable === undefined ? null : agent.overridable.join(', '),
    ...(schema != null && { output: { file: schema.file, text: schema.text } }),
    instructions: agent.body,
  };
}
