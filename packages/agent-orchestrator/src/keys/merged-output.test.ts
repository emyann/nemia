/** That the board merges a proposed step's output (`objects`' `outputSchemaMerged`) as the loader does, which never loads it. */
import assert from 'node:assert/strict';
import { outputSchemaMerged } from 'objects';
import { test } from 'vitest';
import type { StepOutput } from '../step/step.ts';
import { mergedOutput } from './merged-output.ts';

/** An output of the fields named, each a text it requires, with `title` beside them. */
const declares = (title: string, ...fields: string[]) =>
  ({
    file: `${title}.schema.json`,
    schema: {
      type: 'object',
      title,
      properties: Object.fromEntries(fields.map((field) => [field, { type: 'string', description: title }])),
      required: fields,
      additionalProperties: false,
    },
  }) satisfies StepOutput as StepOutput;

test("the schema the board draws a proposed step's view from is the one the loader makes of its agent's and its own", () => {
  const [agent, own] = [declares('agent', 'notes', 'files'), declares('own', 'asks')];
  for (const [first, last] of [
    [agent, own],
    [agent, undefined],
    [undefined, own],
    [undefined, undefined],
  ] as const) {
    const loaded = mergedOutput('plan', 'writer', first, last)?.schema;
    const drawn = outputSchemaMerged(first?.schema, last?.schema);
    assert.deepEqual(drawn, loaded);
    assert.deepEqual(Object.keys(drawn?.properties ?? {}), Object.keys(loaded?.properties ?? {}));
  }
});
