/**
 * Which keys of a template's copy of a step are written by one of its settings (`templatedKeysOf`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { templatedKeysOf } from './templated.ts';

const step = [
  '---',
  'kind: step',
  'memoryRequest: ${{ settings.m }}',
  "mcp: \"${{ case(settings.github, 'github', '') }}\"",
  'context: 400k',
  'checks: [ { name: own, run: "{ ${{ settings.c }}; }", after: [] } ]',
  'claude:',
  '  fence:',
  '    allowedTools:',
  '      - ${{ settings.allow }}',
  '    permissionMode: dontAsk',
  '---',
  '${{ if settings.github }}',
  'body: ${{ settings.x }}',
].join('\n');

test('a key whose line holds a setting is templated, a plain one is not, and the body is never read', () => {
  assert.deepEqual(templatedKeysOf(step).sort(), ['allowedTools', 'checks', 'mcp', 'memoryRequest']);
});

test('a text with no frontmatter has no templated key', () => {
  assert.deepEqual(templatedKeysOf('memoryRequest: ${{ settings.m }}'), []);
});
