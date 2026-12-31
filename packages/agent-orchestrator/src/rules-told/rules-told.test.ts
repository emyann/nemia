/**
 * What a session is told of its factory's changed rules (`rulesWords`), and when it can be (`tellAt`): the lines that moved where they say
 * less than the whole, the whole otherwise, and an instant the engine answers at without a wait. When it is owed any is proved
 * (`contracts/rules-owed.contract.ts`).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { rulesWords, tellAt } from './rules-told.ts';

const RULES = Array.from({ length: 40 }, (_, n) => `- Rule ${n}: keep the bench clear of what you do not use.`);
const rules = (change: Record<number, string> = {}) => RULES.map((line, n) => change[n] ?? line).join('\n');

describe('rulesWords: how a change of the rules is worded', () => {
  test('one line changed is told as a diff that holds the old line and the new, and names the factory', () => {
    const said = rulesWords('acme', rules(), rules({ 20: '- Rule 20: sweep it.' }));
    assert.ok(said.includes('acme'));
    assert.ok(said.includes(`\n-${RULES[20]}\n+- Rule 20: sweep it.\n`), said);
    assert.ok(!said.includes('- Rule 2:'), 'and not the rules that stand');
  });
  test('a rewrite, whose diff says no less, is told as the whole rules', () => {
    const now = RULES.map((_, n) => `- Rule ${n}: begin again.`).join('\n');
    const said = rulesWords('acme', rules(), now);
    assert.ok(said.includes(now));
    assert.ok(!said.includes(RULES[0] ?? ''));
  });
  test('a diff cut for its length is never told: the whole rules are', () => {
    const long = (word: string) =>
      Array.from({ length: 900 }, (_, n) => (n < 150 ? `${word} ${n}` : `a rule that stands, number ${n}`)).join('\n');
    assert.ok(rulesWords('acme', long('old'), long('new')).includes(long('new')));
  });
  test('a session that held none is told the whole rules', () => {
    assert.ok(rulesWords('acme', '', rules()).includes(rules()));
  });
  test('rules cleared are said to be, with nothing quoted', () => {
    const said = rulesWords('acme', rules(), '');
    assert.ok(said.includes('acme') && !said.includes('```') && !said.includes('Rule 1'));
  });
  test('rules that hold a fence stay inside theirs', () => {
    const now = 'Run:\n```sh\nmake\n```';
    assert.ok(rulesWords('acme', '', now).includes(`\n\`\`\`\`markdown\n${now}\n\`\`\`\``));
  });
});

test('tellAt: a task not begun now, a session just started once the engine looks for it no more, an attempt over at no instant', () => {
  const startedAt = '2026-12-01T10:00:00.000Z';
  const start = Date.parse(startedAt);
  assert.equal(tellAt(undefined, start, 15_000), start);
  assert.equal(tellAt({ startedAt, ended: null }, start + 1_000, 15_000), start + 15_000);
  assert.equal(tellAt({ startedAt, ended: null }, start + 20_000, 15_000), start + 20_000);
  assert.equal(tellAt({ startedAt, ended: 'failed' }, start + 20_000, 15_000), null);
});
