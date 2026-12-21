import assert from 'node:assert';
import { describe, it } from 'vitest';
import { SHARED_TEXT_MIN, sharedTexts } from './shared-text.ts';

const text = (tag: string) => tag.repeat(SHARED_TEXT_MIN);

describe('sharedTexts', () => {
  it('holds a long text it revived, never a short one', () => {
    const table = sharedTexts(10 * SHARED_TEXT_MIN);
    table('', text('a'));
    table('', 'short');
    assert.equal(table.holds(text('a')), true);
    assert.equal(table.holds('short'), false);
  });

  it('lets go of the least recently used text past its limit, keeping the newest', () => {
    const table = sharedTexts(2 * SHARED_TEXT_MIN);
    table('', text('a'));
    table('', text('b'));
    table('', text('c'));
    assert.equal(table.holds(text('a')), false);
    assert.equal(table.holds(text('b')), true);
    assert.equal(table.holds(text('c')), true);
  });

  it('keeps a text revived again past the next eviction', () => {
    const table = sharedTexts(2 * SHARED_TEXT_MIN);
    table('', text('a'));
    table('', text('b'));
    table('', text('a'));
    table('', text('c'));
    assert.equal(table.holds(text('a')), true);
    assert.equal(table.holds(text('b')), false);
  });
});
