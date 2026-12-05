/**
 * A small stdio MCP server, for `npm run e2e`: it lists two tools and does nothing else, served by the SDK's `serveStdio`.
 */
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';

serveStdio(() => {
  const server = new McpServer({ name: 'fixture', version: '1.0.0' });
  server.registerTool('echo', { description: 'Say it back.\nA second line, which a one-line description leaves out.' }, async () => ({ content: [] }));
  server.registerTool('wipe', { description: 'Remove everything in the workspace.' }, async () => ({ content: [] }));
  return server;
});
