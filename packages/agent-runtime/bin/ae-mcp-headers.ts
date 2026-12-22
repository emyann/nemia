#!/usr/bin/env node
/**
 * The header of a remote MCP server signed in to by a code, as Claude Code asks for it: its `headersHelper`, run at each connection
 * and reconnection of a session and again when a call is refused with 401 or 403, which then retries the call once (`docs/harness.md`,
 * *A sign-in by a code*). The one argument is the file a session reads the token from (`handedFileOf`); the one line printed is a JSON
 * object, `{"Authorization": "Bearer <token>"}` for the token there now, and `{}` where there is none or it has lapsed, so the server reads
 * `needs-auth`. It only reads: the host refreshes the token, and while it does this waits for the new one (`tokenHanded`). It always exits
 * 0 and prints nothing else: Claude Code reads stdout alone, and gives up on the helper after 10 seconds, which `HANDED_BOUNDS` keeps
 * inside.
 */
import { tokenHanded } from '../src/harness/mcp-handed.ts';

const file = process.argv[2];
const token = file === undefined ? undefined : await tokenHanded(file).catch(() => undefined);
process.stdout.write(`${JSON.stringify(token === undefined ? {} : { Authorization: `Bearer ${token}` })}\n`);
