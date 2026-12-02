/**
 * Code Mode's start check over a session's messages: a refusal is judged on the `init` that follows Claude Code's `code-mode-opt-in`
 * notification, only for a task that asked, and the `init`'s tools are no sign of it (a session in Code Mode lists no `REPL`). The same
 * notification with no reason word is a continued session that goes on without Code Mode, never refused.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import { codeModeWatch } from './code-mode.ts';

const NOTE = {
  type: 'system',
  subtype: 'notification',
  key: 'code-mode-opt-in',
  code_mode_refusal: 'admin_unread',
  text: 'not available.',
};
const WITHOUT = {
  type: 'system',
  subtype: 'notification',
  key: 'code-mode-opt-in',
  text: "Code Mode is on, but this session isn't using it, so it continues with the ordinary tools.",
  priority: 'medium',
};
const INIT = { type: 'system', subtype: 'init', tools: ['Bash', 'Read'], claude_code_version: '2.1.333' };

/** What a watch handed, for the messages it was given in order: the refusals, and the words of a session going on without. */
const handedBy = (asked: boolean, messages: readonly object[]) => {
  const refused: string[] = [];
  const without: string[] = [];
  const watch = codeModeWatch(
    asked,
    (why) => refused.push(why),
    (words) => without.push(words),
  );
  for (const m of messages) watch(m as SDKMessage);
  return { refused, without };
};

/** The reasons a watch handed, for the messages it was given in order. */
const refusedBy = (asked: boolean, messages: readonly object[]) => handedBy(asked, messages).refused;

describe('Code Mode start: judged by the refusal Claude Code says, never by the tools', () => {
  test('asked, refused: the init that follows the notification is refused, with its reason and its text', () => {
    const [why, ...more] = refusedBy(true, [NOTE, INIT]);
    assert.equal(more.length, 0);
    assert.ok(why?.includes('admin_unread') && why.includes('not available.'));
  });
  test('asked, no notification: on, whatever the init lists', () => {
    assert.deepEqual(refusedBy(true, [INIT]), []);
    assert.deepEqual(refusedBy(true, [{ ...INIT, tools: ['REPL'] }]), []);
  });
  test('not asked: never refused, whatever Claude Code said', () => {
    assert.deepEqual(refusedBy(false, [NOTE, INIT]), []);
  });
  test('asked, told a continued session goes on without, no reason word: never refused, its words handed on', () => {
    const { refused, without } = handedBy(true, [WITHOUT, INIT]);
    assert.deepEqual(refused, []);
    assert.equal(without.length, 1);
    assert.ok(without[0]?.includes("this session isn't using it"));
  });
  test('the notification alone refuses nothing until the init', () => {
    assert.deepEqual(refusedBy(true, [NOTE]), []);
  });
});
