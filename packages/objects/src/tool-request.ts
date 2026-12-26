/**
 * The parts of the api request a call of a tool makes: its method, its path with the names filled in and encoded, its query and its JSON
 * body, all worked out from the tool's words (`LinkWords`, tool-words.ts) and the call's arguments. The MCP port sends them with its
 * caller's own headers, and an act (`act.ts`) says them for a client that calls the api itself. Pure.
 */
import type { LinkWords } from './tool-words.ts';

/** A value of a call's arguments as a path segment or a query value says it: a string as it is, anything else as its JSON. */
const asText = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value));

/**
 * The parts of the request a call of `tool` with `args` makes: each name of the path filled in and encoded, the query's keys each beside
 * its value (each value of a list once), and every other key the JSON body on any method but a GET, which has none.
 * @param tool The tool called: its endpoint's path, method and keys.
 * @param args The call's arguments, by key.
 */
export function toolRequestOf(
  tool: Pick<LinkWords, 'method' | 'path' | 'pathKeys' | 'queryKeys'>,
  args: Readonly<Record<string, unknown>>,
) {
  const query = tool.queryKeys.flatMap((key) => {
    const value = args[key];
    if (value === undefined || value === null) return [];
    return (Array.isArray(value) ? value : [value]).map((one) => [key, asText(one)] as const);
  });
  const sent = Object.entries(args).filter(([key]) => !tool.pathKeys.includes(key) && !tool.queryKeys.includes(key));
  return {
    method: tool.method,
    path: tool.path.replace(/:([A-Za-z]+)/g, (_, key: string) => encodeURIComponent(asText(args[key]))),
    query,
    body: tool.method === 'GET' ? null : (Object.fromEntries(sent) as Readonly<Record<string, unknown>>),
  };
}
