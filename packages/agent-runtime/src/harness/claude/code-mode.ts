/**
 * Code Mode's start check as a session's messages bring it: a session asked for Code Mode (`config.claude.codeMode`) that Claude Code
 * cannot give says why on a `notification` of its own with the key `code-mode-opt-in`, before its `init`, and starts with the ordinary
 * tools. A session in Code Mode says nothing and lists no `REPL` either, so the notification is the only sign (`codeModeStartOf`).
 * The job (`bin/ae-claude-job.ts`) and a held session (`attached-session.ts`) each hand every message to one watch.
 */
import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import { codeModeRefusal, codeModeStartOf } from './vocabulary.ts';

/** The reason word Claude Code gives a refusal, on the notification's `code_mode_refusal`, which the SDK's types do not declare. */
const reasonOf = (m: SDKMessage) => {
  const said = (m as { code_mode_refusal?: unknown }).code_mode_refusal;
  return typeof said === 'string' ? said : 'unspecified';
};

/**
 * A watch over one session's messages for Code Mode's start: it hands `refuse` the words of the refusal on the `init` of a session that
 * asked and was refused (Claude Code's reason and text in them), and does nothing for any other message.
 * @param asked Whether the task asked for Code Mode (`codeModeAsked`).
 * @param refuse What is done with the words: the job ends the session, a held session records them.
 */
export const codeModeWatch = (asked: boolean, refuse: (why: string) => void) => {
  let said: { reason: string; text: string } | undefined;
  return (m: SDKMessage) => {
    if (m.type !== 'system') return;
    if (m.subtype === 'notification' && m.key === 'code-mode-opt-in') said = { reason: reasonOf(m), text: m.text };
    if (m.subtype !== 'init') return;
    const start = codeModeStartOf(asked, said);
    if (start.kind === 'refused') refuse(codeModeRefusal(start.reason, start.text));
  };
};
