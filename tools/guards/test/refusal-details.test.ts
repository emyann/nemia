/**
 * Every refusal the orchestrator throws carries `details` (`packages/agent-orchestrator/CLAUDE.md`, *Refusals*): the served object it is
 * about, and what made it. A refusal built with no `details` in its first argument is counted per file of
 * `packages/agent-orchestrator/src` and refused, with no baseline.
 *
 * The judgement is a pure function over texts (`undetailed`, `breaks`), proven on planted ones; it parses the text rather than counting
 * parentheses, since a message holds an unbalanced one or the word `details`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { isIdentifier, isNewExpression, isObjectLiteralExpression, isPropertyAssignment, isShorthandPropertyAssignment } from 'tsrs/ast';
import type { Node } from 'tsrs/ast';
import { parsed } from 'test-kit/compiler';
import { files, textOf } from 'test-kit/repo';

/** The orchestrator's refusal classes (`src/refusal/refusal.ts`). */
const CLASSES: ReadonlySet<string> = new Set(['NotFound', 'AlreadyExists', 'Conflict', 'Invalid', 'Forbidden']);

/** Whether `node` is an object literal that names `details`, as a property or a shorthand. */
const namesDetails = (node: Node | undefined) =>
  node !== undefined &&
  isObjectLiteralExpression(node) &&
  node.properties.some(
    (p) => (isPropertyAssignment(p) || isShorthandPropertyAssignment(p)) && isIdentifier(p.name) && p.name.text === 'details',
  );

/**
 * How many refusals `text` builds with no `details`: each `new` of a class of the orchestrator's whose first argument is not an object
 * literal naming `details`. A spread, a variable or no argument counts.
 * @param file The file's path, for the parser.
 * @param text The file's text.
 */
export const undetailed = (file: string, text: string) => {
  let count = 0;
  const visit = (node: Node) => {
    if (isNewExpression(node) && isIdentifier(node.expression) && CLASSES.has(node.expression.text) && !namesDetails(node.arguments?.[0]))
      count++;
    node.forEachChild(visit);
  };
  visit(parsed(file, text));
  return count;
};

/**
 * What `counts` refuses, each a sentence naming the fix.
 * @param counts Each file's count of refusals with no details, only the files with some.
 */
export const breaks = (counts: Readonly<Record<string, number>>) =>
  Object.entries(counts).map(
    ([file, count]) => `${file} builds ${count} refusals with no details: give each \`details\` (kind and name of the served object)`,
  );

/** Each source file of the orchestrator's `src` that builds refusals with no details, with how many. */
export const tally = (read: (file: string) => string | undefined = textOf) =>
  Object.fromEntries(
    files()
      .filter((f) => f.startsWith('packages/agent-orchestrator/src/') && f.endsWith('.ts') && !f.endsWith('.test.ts'))
      .flatMap((f) => {
        const text = read(f);
        const count = text === undefined ? 0 : undetailed(f, text);
        return count > 0 ? [[f, count] as const] : [];
      }),
  );

test('every refusal the orchestrator builds carries details', () => {
  let read = 0;
  const counts = tally((file) => {
    read++;
    return textOf(file);
  });
  assert.ok(read > 100, 'the orchestrator source is read');
  assert.deepEqual(breaks(counts), []);
});

test('REFUSED: a refusal built with no details, whatever its message holds, and passed when it carries them', () => {
  const refused = [
    "new NotFound({ message: 'a (b' });",
    'new Conflict({ message, ...rest });',
    'new Invalid(words);',
    "new AlreadyExists({ message: 'details are missing' });",
    'new Forbidden();',
  ];
  for (const text of refused) assert.equal(undetailed('src/x.ts', text), 1, text);
  const passed = [
    "new NotFound({ message, details: { kind: 'Run', name } });",
    'new Conflict({ message, details });',
    "new WorkflowError([{ reason: 'FieldValueInvalid', message }]);",
    "new Error('x');",
  ];
  for (const text of passed) assert.equal(undetailed('src/x.ts', text), 0, text);
  assert.equal(undetailed('src/x.ts', refused.join('\n')), refused.length);
});

test('REFUSED: a file with any refusal built with no details; none passes', () => {
  assert.equal(breaks({ 'a.ts': 1 }).length, 1);
  assert.deepEqual(breaks({}), []);
});
