/** What the bundle takes as the board's icons (`boardIcons`, `src/bundle/icons.ts`), read from the checkout's own imports. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { boardIcons } from '../src/bundle/icons.ts';

test("the board's icons: each by its lucide name where a file renames it, and a type imported from lucide is none", () => {
  const icons = boardIcons();
  assert.ok(icons.includes('Tag'), 'imported as TagGlyph by the audit feed');
  assert.ok(!icons.includes('TagGlyph'));
  assert.ok(!icons.includes('LucideIcon'), 'a type imported alone by the linked tag');
});
