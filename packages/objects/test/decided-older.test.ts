/**
 * A client of the release before whose decision an answer was: its shape of an answer of files has no `decided`, and it reads one that
 * carries it. The shape here is today's with that field taken out, so a check that refused a key it does not know would fail it.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Schema } from 'effect';
import { FilesAnswered } from '../src/run-tries.ts';

test("an older release reads an answer that says whose decision it was, and today's reads one that does not", () => {
  const given = { at: '2026-09-01T00:00:00.000Z', base: 'b1', head: 'h1', items: [] };
  const said = { ...given, decided: { how: 'relayed', of: 'ann' } };
  const { decided: _, ...former } = FilesAnswered.fields;
  assert.deepEqual(Schema.decodeUnknownSync(Schema.Struct(former))(said), given);
  assert.deepEqual(Schema.decodeUnknownSync(FilesAnswered)(said), said);
  assert.deepEqual(Schema.decodeUnknownSync(FilesAnswered)(given), given);
});
