/**
 * The tools of the MCP port, generated, never listed by hand: one for each endpoint a verb of the command table links, and one for each
 * general verb, their words read once in `objects` for both of Nemia's seats (`toolWordsOf`: the name, the input, the endpoint's method
 * and path, which keys fill the path and the query, whether it answers a `Table`, the defaults its link sends, what the endpoint and each
 * key say) and described as `toolDescriptionOf` joins them, which Nemia's verbs skill says to her shell seat too. What is the port's own
 * is added here: the hints of its verb's class and its endpoint's method (`toolHints`; a POST that only reads is a read,
 * `READS_BY_POST`), the `answerPart` key of a read of text or a dry run (`withParts`), and a card's files and a start's inputs given
 * inline (`inlineInput`, files.ts). What `toolWordsOf` throws is thrown as the tools are built.
 */
import { type CommandSpec, type GrantReach } from 'agent-orchestrator';
import {
  type DescribedApi,
  type GeneralWords,
  type LinkWords,
  READS,
  READS_BY_POST,
  REQUEST_ATTRIBUTES,
  toolDescriptionOf,
  toolWordsOf,
} from 'objects';
import type { ToolHints } from '../../contracts/tool-hints.contract.ts';
import { fileKeysOf, inlineInput } from './files.ts';
import { ANSWER_PART_KEY } from './bound.ts';
import { classWordOf, toolHints } from './hints.ts';

/** A verb of a table as the port reads it: its name, usage and help, class, and the endpoints it links or the general verb it is. */
export type PortVerb = Pick<CommandSpec, 'name' | 'usage' | 'help' | 'class' | 'served' | 'general'>;

/**
 * A tool of the port that calls one endpoint, as a call of it asks the api: its words, and `fileKeys`, the keys of its input that name a
 * card's files or a start's inputs, each of which may be given inline (files.ts).
 */
export type CalledTool = Omit<LinkWords, 'said' | 'keys'> & { readonly fileKeys: readonly string[] };

/** A tool of the port that calls one endpoint, as `tools/list` says it: what a call asks of the api, its description and its hints. */
type PortLinkTool = CalledTool & { readonly description: string; readonly annotations: ToolHints };

/** A general tool of the port (`get`, `apply`, `delete`, `label`, `copy`): its words, description and hints; the endpoint is found at call
 * time. */
export type PortGeneralTool = Omit<GeneralWords, 'said' | 'keys'> & { readonly description: string; readonly annotations: ToolHints };

/** A tool of the port: what `tools/list` says of it, and what a call of it asks of the api. */
export type PortTool = PortLinkTool | PortGeneralTool;

/**
 * A tool's input with the `answerPart` key added.
 * @param name The tool's name, which a clash is thrown for.
 * @param input The tool's input, which must not take that key already.
 */
function withParts<I extends { readonly properties: Readonly<Record<string, unknown>> }>(name: string, input: I) {
  if (ANSWER_PART_KEY in input.properties)
    throw new Error(`${name} takes a key ${ANSWER_PART_KEY} of its own, which the port keeps for a long answer's parts: rename it`);
  const properties = {
    ...input.properties,
    [ANSWER_PART_KEY]: {
      type: 'string',
      description:
        'Which part of an answer too long to send at once to read: the token its first part names. Give it with the same other arguments.',
    },
  };
  return { inputSchema: { ...input, properties } };
}

/**
 * Whether `tool` answers JSON or lines that can be too long and that a second call can ask again: a GET that is not a file's bytes, a
 * write that takes a dry run, in its query or its body, or the general `get` and `apply`.
 * @param tool The tool, as `toolWordsOf` words it.
 */
const readsText = (
  tool:
    | {
        readonly kind: 'link';
        readonly method: string;
        readonly endpoint: string;
        readonly inputSchema: { readonly properties: Readonly<Record<string, unknown>> };
      }
    | { readonly kind: 'general'; readonly verb: string },
) =>
  tool.kind === 'general'
    ? tool.verb === 'get' || tool.verb === 'apply'
    : tool.method === 'GET'
      ? (READS as Readonly<Record<string, { readonly shape: string } | undefined>>)[tool.endpoint]?.shape !== 'bytes'
      : 'dryRun' in tool.inputSchema.properties;

/**
 * The port's tools: one per link of `table`'s verbs then of `verbs`' (the verbs the CLI runs by hand, `CLI_VERBS`), in their order, each
 * its endpoint of `api` read by reflection (`toolWordsOf`), and one for each verb that is a general verb, whose endpoint is found at call
 * time. Thrown where a link names no endpoint of `api`, one that streams, or one that says nothing of what it does.
 * @param table The command table's verbs, each with its links.
 * @param verbs The verbs the CLI runs by hand, listed after the table's.
 * @param api The Api whose endpoints the links name.
 */
export function portTools(table: readonly PortVerb[], verbs: readonly PortVerb[], api: DescribedApi) {
  return toolWordsOf(table, verbs, api).map(({ verb, words }) => {
    const { said: _said, keys: _keys, ...tool } = words;
    const reads = words.kind === 'link' && READS_BY_POST.includes(words.endpoint);
    const annotations = toolHints(classWordOf(verb.class), reads ? 'GET' : words.method);
    const described = { description: toolDescriptionOf(verb, words), annotations };
    const parted = readsText(tool) ? withParts(tool.name, tool.inputSchema) : undefined;
    const input = parted?.inputSchema ?? tool.inputSchema;
    if (tool.kind === 'general') return { ...tool, inputSchema: inlineInput(input), ...described } satisfies PortGeneralTool;
    return {
      ...tool,
      inputSchema: inlineInput(input),
      fileKeys: fileKeysOf(tool.inputSchema),
      ...described,
    } satisfies PortLinkTool;
  });
}

/**
 * What a tool reaches, as a role rule names it: the verb, resource and sub-resource of the endpoint a link tool calls, and of every
 * endpoint a general tool's command word names (`get` reaches each list and read, `delete` each removal). The port lists a tool to a caller
 * whose roles grant some of these, somewhere (`grantedSomewhere`).
 * @param tool The tool, as `portTools` makes it.
 */
export function reachOf(tool: PortTool) {
  const rows: readonly { readonly verb: GrantReach['verb']; readonly resource: string; readonly subresource: string | null }[] =
    tool.kind === 'link'
      ? [REQUEST_ATTRIBUTES[tool.endpoint]]
      : Object.values(REQUEST_ATTRIBUTES).filter((row) => row.command === tool.entry);
  return rows.map(({ verb, resource, subresource }) => ({ verb, resource, subresource }) satisfies GrantReach);
}
