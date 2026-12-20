/** The MCP servers a repository declares for the sessions that work in it, read off its `.mcp.json`. */
import fs from 'node:fs';
import path from 'node:path';
import { Schema } from 'effect';

/** A `.mcp.json`, as far as its servers' names. */
const McpJson = Schema.fromJsonString(Schema.Struct({ mcpServers: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)) }));

/**
 * The names of the servers the repository `repo` declares in its `.mcp.json`, none where it has none that reads.
 * @param repo The repository's folder.
 */
export function serversDeclaredIn(repo: string) {
  try {
    return Object.keys(Schema.decodeUnknownSync(McpJson)(fs.readFileSync(path.join(repo, '.mcp.json'), 'utf8')).mcpServers ?? {});
  } catch {
    return [];
  }
}
