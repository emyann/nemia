/**
 * The MCP servers a factory's steps name, judged against those it holds (`unheldServers`), and the words that refuse one it does not:
 * asked where a name is written, where a server is taken off, where an upgrade brings one, at a start and at a try. Pure.
 */
import type { UnheldServers } from '../../../contracts/unheld-servers.contract.ts';

/** A server a step names: the step, as its reader knows it, and the server. */
export type NamedServer = { readonly step: string; readonly server: string };

/**
 * The names an `mcp:` line gives, as a list or as words between commas.
 * @param line The line's value, as its frontmatter reads it.
 */
export const namesIn = (line: unknown) =>
  (Array.isArray(line) ? line.map(String) : typeof line === 'string' ? line.split(',') : []).map((name) => name.trim()).filter(Boolean);

/**
 * The servers of `named` the factory does not hold, in the order met, each as often as it is named.
 * @param named The names on the steps' `mcp:` lines, in the order met.
 * @param held Every name a session of the factory can be handed: its record's, and those of the library servers it added.
 */
export const unheldServers: UnheldServers = (named, held) => named.filter((name) => !held.includes(name));

/** What a person does about a server a factory does not hold, as a refusal and a held step say it. */
const HOLD_IT = 'record it in the factory, add it from your library, or take the name off the mcp line';

/**
 * Each of `steps` that names a server `held` has not, in the order met.
 * @param steps The steps and the server each names.
 * @param held Every name a session of the factory can be handed.
 */
export const unheldNamed = (steps: readonly NamedServer[], held: readonly string[]) => {
  const missing = new Set(
    unheldServers(
      steps.map(({ server }) => server),
      held,
    ),
  );
  return steps.filter(({ server }) => missing.has(server));
};

/**
 * What is said of the servers `missing` of `factory`: each with who names it, then what to do.
 * @param factory The factory's name.
 * @param missing Each server not held, with the step, or the agent, that names it.
 */
export const unheldWords = (factory: string, missing: readonly NamedServer[]) =>
  `${missing.map(({ step, server }) => `${step} names the MCP server ${server}`).join(', ')}, which ${factory} does not hold: ${HOLD_IT}.`;

/**
 * What is said of the servers `named` of `factory` that take a key of a Secret, each named by a step whose harness gives no server one.
 * @param factory The factory's name.
 * @param named Each such server, with the step that names it and its harness.
 */
export const secretHarnessWords = (factory: string, named: readonly (NamedServer & { readonly harness?: string | undefined })[]) =>
  `${named.map(({ step, server, harness }) => `${step} names the MCP server ${server} on the harness ${harness ?? 'of the agent'}`).join(', ')}, and ${factory} gives that server a Secret, which this harness cannot keep to the server alone: run the step on a harness that can, take the server off its mcp line, or give the server no Secret.`;

/**
 * What is said of a server steps still name as it is taken off `factory`: each step, then what to do.
 * @param factory The factory's name.
 * @param server The server's name.
 * @param steps Each step that names it, as `<workflow>/<step>`.
 */
export const stillNamedWords = (factory: string, server: string, steps: readonly string[]) =>
  `${steps.join(', ')} of ${factory} ${steps.length === 1 ? 'names' : 'name'} the MCP server ${server}: take the name off ${steps.length === 1 ? 'its mcp line' : 'their mcp lines'} first, or record another server under it. Nothing was removed.`;
