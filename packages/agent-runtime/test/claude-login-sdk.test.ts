/**
 * The three methods of the Agent SDK's `query()` object that Claude's account sign-in calls (`harness/claude/login.ts`), which `sdk.d.ts`
 * does not declare: an SDK that renames or drops one fails here, naming it, rather than the board's sign-in failing for a person.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { query } from '@anthropic-ai/claude-agent-sdk';
import { LOGIN_METHODS, loginMethodOf, type ClaudeLoginSdk } from '../src/harness/claude/login.ts';

test('the installed SDK has each undeclared method the account sign-in calls', () => {
  const abort = new AbortController();
  const q = query({ prompt: '', options: { abortController: abort, pathToClaudeCodeExecutable: process.execPath } });
  try {
    for (const name of LOGIN_METHODS) {
      assert.equal(typeof (q as unknown as Record<string, unknown>)[name], 'function', `the installed Agent SDK has no \`${name}\` method`);
    }
  } finally {
    abort.abort();
  }
});

test('a query object without a method fails naming it', () => {
  assert.throws(() => loginMethodOf({} satisfies ClaudeLoginSdk, 'claudeOAuthCallback'), /claudeOAuthCallback/);
});
