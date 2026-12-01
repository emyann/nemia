/**
 * Whether a Claude Code session started in Code Mode as its task asked (agent-runtime, src/harness/claude/vocabulary.ts,
 * `codeModeStartOf`): read off the session's `system`/`init` message, which lists the session's tools and the Claude Code it runs.
 *
 * A task asks for Code Mode with `config.claude.codeMode: true`, which puts `CLAUDE_CODE_EXPERIMENTAL_CODE_MODE` in the `env` of the
 * session's settings (`attachedOptions`). Claude Code that cannot give it (a version before 2.1.332 outside the terminal, a model,
 * an account, a gateway, tracing before 2.1.333) does not fail: it says so on a line of its own and starts with the ordinary tools.
 * A session in Code Mode has the `REPL` tool. So a session asked for Code Mode whose `init` lists no `REPL` started without it, and
 * the runner ends it rather than let it run silently as it was not asked. A session not asked starts as it always did.
 *
 * The two types (`CodeModeInit`, `CodeModeStart`) are this contract's, which `src/harness/claude/vocabulary.ts` hands on. The words
 * of the refusal, and how the job and the attached session end the session on it, are the caller's.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The tool a session in Code Mode runs its programs with. */
const REPL = 'REPL';

/** What the `init` message says of the session: its tools, and the Claude Code it runs (absent from an older capture). */
export type CodeModeInit = { readonly tools: readonly string[]; readonly version: string | undefined };

/** How the session started against what it asked: not asked, on as asked, or asked and started without it. */
export type CodeModeStart =
  | { readonly kind: 'unasked' }
  | { readonly kind: 'on' }
  | { readonly kind: 'refused'; readonly version: string | undefined };

/** Whether the session has the tool Code Mode runs its programs with. */
const hasRepl = (init: CodeModeInit) => init.tools.includes(REPL);

const codeModeStartSpec = spec<(asked: boolean, init: CodeModeInit) => CodeModeStart>({
  ensures: {
    unaskedStartsAsToday: {
      description: 'A session not asked for Code Mode is never refused for it, whatever its tools: it starts as it always did',
      condition: ({ input: [asked], output }) => asked || output.kind === 'unasked',
    },
    askedAndGivenIsOn: {
      description: 'A session asked for Code Mode whose init lists REPL is in Code Mode',
      condition: ({ input: [asked, init], output }) => !(asked && hasRepl(init)) || output.kind === 'on',
    },
    askedAndNotGivenIsRefused: {
      description: 'A session asked for Code Mode whose init lists no REPL is refused: it never runs on without it',
      condition: ({ input: [asked, init], output }) => !(asked && !hasRepl(init)) || output.kind === 'refused',
    },
    theRefusalNamesTheVersion: {
      description: 'A refusal carries the Claude Code version the init named, so its words can say which version to move past',
      condition: ({ input: [, init], output }) => output.kind !== 'refused' || output.version === init.version,
    },
  },
});

/** `codeModeStartOf`'s type, which src/harness/claude/vocabulary.ts takes. */
export type CodeModeStartOf = Implementation<typeof codeModeStartSpec>;
