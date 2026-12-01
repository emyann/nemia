/**
 * Code Mode's start check as a session's messages bring it: a session asked for Code Mode (`config.claude.codeMode`) says on a
 * `notification` of its own, before its `init`, why Claude Code starts it with the ordinary tools, and its `init` lists the tools it has.
 * The job (`bin/ae-claude-job.ts`) and a held session (`attached-session.ts`) each hand every message to one watch.
 */
import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import { codeModeRefusal, codeModeStartOf } from './vocabulary.ts';

/**
 * A watch over one session's messages for Code Mode's start: it hands `refuse` the words of the refusal on the `init` of a session that
 * asked and has no `REPL` (what Claude Code said of why, where it said, in them), and does nothing for any other message.
 * @param asked Whether the task asked for Code Mode (`codeModeAsked`).
 * @param refuse What is done with the words: the job ends the session, a held session records them.
 */
export const codeModeWatch = (asked: boolean, refuse: (why: string) => void) => {
  let said: string | undefined;
  return (m: SDKMessage) => {
    if (m.type !== 'system') return;
    if (m.subtype === 'notification' && m.key === 'code-mode-opt-in') said = m.text;
    if (m.subtype !== 'init') return;
    const start = codeModeStartOf(asked, { tools: m.tools, version: m.claude_code_version });
    if (start.kind === 'refused') refuse(codeModeRefusal(start.version, said));
  };
};
