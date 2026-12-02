/**
 * Whether a session started in Code Mode as its task asked (agent-runtime, src/harness/claude/vocabulary.ts, `codeModeStartOf`): read off
 * the refusal Claude Code says before the session's `system`/`init`, if it says one.
 *
 * A task asks for Code Mode with `config.claude.codeMode: true`, which puts `CLAUDE_CODE_EXPERIMENTAL_CODE_MODE` in the `env` of the
 * session's settings (`attachedOptions`). Claude Code that cannot give it (a version before 2.1.332 outside the terminal, a model, an
 * account, a gateway, an organization policy it cannot read) does not fail: it writes a `system`/`notification` line with the key
 * `code-mode-opt-in`, carrying a `code_mode_refusal` reason and a text, and starts with the ordinary tools. A session that does start in
 * Code Mode writes none: its `init` does not list the `REPL` tool (measured on 2.1.333), so the tools are no sign of it. A session asked
 * for Code Mode that said a refusal is ended by the runner rather than let run as it was not asked. A session not asked starts as it
 * always did.
 *
 * A continued session (`resume`) that was started without Code Mode stays without it: Claude Code says so on the same key with a text
 * and no `code_mode_refusal` ("Code Mode is on, but this session isn't using it, so it continues with the ordinary tools. New sessions
 * use Code Mode.", read in 2.1.333's bundle), and the session goes on with the ordinary tools, its words kept for a person to read.
 *
 * The two types (`CodeModeSaid`, `CodeModeStart`) are this contract's, which `src/harness/claude/vocabulary.ts` hands on. The words of
 * the refusal, and how the job and the attached session end the session on it, are the caller's.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What Claude Code said of why it started without Code Mode: its reason's word, absent where it gave none, and its text. */
export type CodeModeSaid = { readonly reason: string | undefined; readonly text: string };

/**
 * How the session started against what it asked: not asked, on as asked, asked and refused with what Claude Code said, or asked and
 * going on without it, as Claude Code said of a continued session.
 */
export type CodeModeStart =
  | { readonly kind: 'unasked' }
  | { readonly kind: 'on' }
  | { readonly kind: 'refused'; readonly reason: string; readonly text: string }
  | { readonly kind: 'without'; readonly text: string };

const codeModeStartSpec = spec<(asked: boolean, said: CodeModeSaid | undefined) => CodeModeStart>({
  ensures: {
    unaskedStartsAsToday: {
      description: 'A session not asked for Code Mode is never refused for it, whatever Claude Code said: it starts as it always did',
      condition: ({ input: [asked], output }) => asked || output.kind === 'unasked',
    },
    askedAndSilentIsOn: {
      description: 'A session asked for Code Mode that Claude Code said nothing of is in Code Mode',
      condition: ({ input: [asked, said], output }) => !(asked && said === undefined) || output.kind === 'on',
    },
    askedAndRefusedIsRefused: {
      description: 'A session asked for Code Mode that Claude Code refused with a reason is refused: it never runs on without it',
      condition: ({ input: [asked, said], output }) => !(asked && said?.reason !== undefined) || output.kind === 'refused',
    },
    askedAndContinuedWithoutGoesOn: {
      description: 'A session asked for Code Mode that Claude Code says goes on without it, giving no reason, goes on: it is not refused',
      condition: ({ input: [asked, said], output }) =>
        !(asked && said !== undefined && said.reason === undefined) || output.kind === 'without',
    },
    theRefusalCarriesWhatWasSaid: {
      description: "A refusal carries Claude Code's own reason and text, so its words can say why",
      condition: ({ input: [, said], output }) =>
        output.kind !== 'refused' || (output.reason === said?.reason && output.text === said.text),
    },
    goingOnWithoutCarriesWhatWasSaid: {
      description: "A session going on without Code Mode carries Claude Code's own text, so a person reads why",
      condition: ({ input: [, said], output }) => output.kind !== 'without' || output.text === said?.text,
    },
  },
});

/** `codeModeStartOf`'s type, which src/harness/claude/vocabulary.ts takes. */
export type CodeModeStartOf = Implementation<typeof codeModeStartSpec>;
