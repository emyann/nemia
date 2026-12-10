/**
 * Where the daemon's sign-in token variable came from (agent-orchestrator, src/sign-in/sign-in.store.ts, `keptTokenOriginOf`): what a
 * Claude account sign-in from the board asks before it starts and after it ends.
 *
 * Claude Code reads `CLAUDE_CODE_OAUTH_TOKEN` before a stored account sign-in (code.claude.com/docs/en/authentication, *Authentication
 * precedence*), so a sign-in takes effect only once the daemon stops handing its sessions that variable. The daemon sets it at its start
 * from the store's token file where it was unset (`loadClaudeToken`), the file's token trimmed. So the variable equal to the file's
 * token is the store's (`kept`), which a sign-in may take away, variable and file together; set to anything else, it was given by the
 * daemon's own environment (`given`), a service unit's or a shell's, which no sign-in may change and which keeps any sign-in from
 * taking effect; unset or empty, there is nothing in its way (`none`). Never the token in any answer.
 *
 * The type (`KeptTokenOrigin`) is this contract's, which the code takes and hands on.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Where the variable came from: unset (`none`), the store's token file (`kept`), or the daemon's own environment (`given`). */
export type KeptTokenOrigin = 'none' | 'kept' | 'given';

/** Whether the variable is set to something. */
const isSet = (given: string | undefined) => given !== undefined && given !== '';

const keptTokenOriginSpec = spec<(given: string | undefined, kept: string | undefined) => KeptTokenOrigin>({
  ensures: {
    unsetIsNone: {
      description: 'An unset or empty variable is in no sign-in’s way, whatever the file holds',
      condition: ({ input: [given], output }) => isSet(given) || output === 'none',
    },
    theFilesTokenIsKept: {
      description: 'A variable equal to the token the store keeps was loaded from it, and is the store’s',
      condition: ({ input: [given, kept], output }) => !isSet(given) || kept === undefined || given !== kept || output === 'kept',
    },
    anyOtherIsGiven: {
      description: 'A variable set with no file, or to another token than the file’s, came from the daemon’s own environment',
      condition: ({ input: [given, kept], output }) => !isSet(given) || (kept !== undefined && given === kept) || output === 'given',
    },
  },
});
export type KeptTokenOriginOf = Implementation<typeof keptTokenOriginSpec>;
