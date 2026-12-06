import assert from 'node:assert';
import { describe, it, vi } from 'vitest';
import { knownSchemas, sameSchema } from './shape.ts';

const known = {
  type: 'array',
  items: { type: 'object', properties: { text: { type: 'string' }, options: { type: 'array' } }, required: ['text'] },
};
const KNOWN = knownSchemas([known]);

describe('sameSchema', () => {
  it('answers for a schema whose keys are reordered or whose description changed', () => {
    const reordered = {
      items: { required: ['text'], properties: { options: { type: 'array' }, text: { type: 'string' } }, type: 'object' },
      type: 'array',
      description: 'other words',
    };
    assert.equal(sameSchema(reordered, KNOWN), true);
    assert.equal(sameSchema(known, KNOWN), true);
  });

  it('refuses a schema that differs in a nested field, a type or a required list', () => {
    assert.equal(sameSchema({ ...known, items: { ...known.items, required: [] } }, KNOWN), false);
    assert.equal(sameSchema({ ...known, type: 'object' }, KNOWN), false);
    assert.equal(sameSchema('text', KNOWN), false);
  });

  it("writes no schema out where its type and its items' property names differ from every known one", () => {
    const stringify = vi.spyOn(JSON, 'stringify');
    try {
      const other = { type: 'array', items: { type: 'object', properties: { name: { type: 'string' } } } };
      assert.equal(sameSchema(other, KNOWN), false);
      assert.equal(stringify.mock.calls.length, 0);
    } finally {
      stringify.mockRestore();
    }
  });
});
