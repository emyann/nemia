/**
 * Code Mode's start check as a session's messages bring it: a session asked for Code Mode (`config.claude.codeMode`) that Claude Code
 * cannot give says why on a `notification` of its own with the key `code-mode-opt-in`, before its `init`, and starts with the ordinary
 * tools. A continued session started without Code Mode says on the same key, with no reason, that it goes on with the ordinary tools.
 * A session in Code Mode says nothing and lists no `REPL` either, so the notification is the only sign (`codeModeStartOf`).
 * The job (`bin/ae-claude-job.ts`) and a held session (`attached-session.ts`) each hand every message to one watch.
 */
import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import { codeModeRefusal, codeModeStartOf, codeModeWithout } from './vocabulary.ts';

/**
 * The reason word Claude Code gives a refusal, on the notification's `code_mode_refusal`, which the SDK's types do not declare; absent on
 * the notice of a continued session that goes on without Code Mode (2.1.333).
 */
const reasonOf = (m: SDKMessage) => {
  const said = (m as { code_mode_refusal?: unknown }).code_mode_refusal;
  return typeof said === 'string' ? said : undefined;
};

/**
 * A watch over one session's messages for Code Mode's start: on the `init` of a session that asked, it hands `refuse` the words of a
 * refusal (Claude Code's reason and text in them), or `goOn` the words of a continued session that goes on without Code Mode, and does
 * nothing for any other message.
 * @param asked Whether the task asked for Code Mode (`codeModeAsked`).
 * @param refuse What is done with the words of a refusal: the job ends the session, a held session records them.
 * @param goOn What is done with the words of a session that goes on without Code Mode: the session is never ended for them.
 */
export const codeModeWatch = (asked: boolean, refuse: (why: string) => void, goOn: (words: string) => void) => {
  let said: { reason: string | undefined; text: string } | undefined;
  return (m: SDKMessage) => {
    if (m.type !== 'system') return;
    if (m.subtype === 'notification' && m.key === 'code-mode-opt-in') said = { reason: reasonOf(m), text: m.text };
    if (m.subtype !== 'init') return;
    const start = codeModeStartOf(asked, said);
    if (start.kind === 'refused') refuse(codeModeRefusal(start.reason, start.text));
    if (start.kind === 'without') goOn(codeModeWithout(start.text));
  };
};
