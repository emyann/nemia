/**
 * A call of a general tool of the MCP port (`get`, `apply`, `delete`, `label`, `copy`) as a client makes it, with each request the app's
 * own fetch received for it, through a watching spy that hands each on to the app.
 */
import assert from 'node:assert/strict';
import { CLI_VERBS, TABLE } from 'agent-orchestrator';
import { Api } from 'objects';
import { called } from '../src/mcp/port.ts';
import { portTools } from '../src/mcp/tools.ts';

/** The tool of a general verb, as the port lists it. */
const general = (name: string) => {
  const found = portTools(TABLE, CLI_VERBS, Api).find((t) => t.kind === 'general' && t.name === name);
  assert.ok(found, `the port lists ${name}`);
  return found;
};

/**
 * What calls a general tool by its name and arguments over an app: its result, and each request the app's fetch received, by method, path
 * and body.
 * @param app The app of the test that asks.
 * @param token The token every call is made with.
 */
export const askedOver =
  (app: () => { fetch: (request: Request) => Response | Promise<Response> }, token: string) =>
  async (name: string, args: Record<string, unknown>) => {
    const seen: { method: string; path: string; body: string }[] = [];
    const watching = {
      fetch: async (request: Request) => {
        const url = new URL(request.url);
        seen.push({
          method: request.method,
          path: url.pathname + url.search,
          body: request.method === 'GET' ? '' : await request.clone().text(),
        });
        return app().fetch(request);
      },
    };
    const from = new Request('http://127.0.0.1/mcp', { headers: { authorization: `Bearer ${token}` } });
    const result = await called(general(name), args, from, watching);
    return { result, seen };
  };

/**
 * The text a result carries, each item on lines of its own.
 * @param result The result of a call.
 */
export const textOf = (result: Awaited<ReturnType<ReturnType<typeof askedOver>>>['result']) =>
  result.content.map((c) => (c.type === 'text' ? c.text : '')).join('\n');
