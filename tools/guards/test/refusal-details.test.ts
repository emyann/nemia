/**
 * Every refusal the orchestrator throws carries `details` (`packages/agent-orchestrator/CLAUDE.md`, *Refusals*): the served object it is
 * about, and what made it. A refusal built with no `details` in its first argument is counted per file of
 * `packages/agent-orchestrator/src`,
 * and `refusal-details.baseline.ts` holds what is still owed, which only shrinks: a file over its entry is refused, a file under its
 * entry is told the count to write, and an entry for a file with none is refused.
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
import { UNDETAILED } from './refusal-details.baseline.ts';

const BASELINE = 'tools/guards/test/refusal-details.baseline.ts';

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
 * What `counts` and `baseline` disagree on, each a sentence naming the fix.
 * @param counts Each file's count of refusals with no details, only the files with some.
 * @param baseline Each file's count still owed.
 */
export const breaks = (counts: Readonly<Record<string, number>>, baseline: Readonly<Record<string, number>>) => [
  ...Object.entries(counts).flatMap(([file, count]) => {
    const owed = baseline[file];
    if (owed === undefined || count > owed)
      return [
        `${file} builds ${count} refusals with no details, ${owed ?? 0} owed: give each \`details\` (kind and name of the served object), never raise ${BASELINE}`,
      ];
    return count < owed
      ? [`${file} builds ${count} refusals with no details, ${owed} owed: write ${count} in ${BASELINE}, which only shrinks`]
      : [];
  }),
  ...Object.entries(baseline)
    .filter(([file]) => !counts[file])
    .map(([file]) => `${file} builds no refusal without details: take it off ${BASELINE}, which only shrinks`),
];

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

test('every refusal the orchestrator builds carries details, but those the baseline counts, which only shrinks', () => {
  const counts = tally();
  assert.ok(Object.keys(counts).length > 0 || Object.keys(UNDETAILED).length === 0, 'the orchestrator source is read');
  assert.deepEqual(breaks(counts, UNDETAILED), []);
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

test('REFUSED: a file over its entry, one with none, one under its entry, an entry for a clean file; an exact match passes', () => {
  assert.equal(breaks({ 'a.ts': 3 }, { 'a.ts': 2 }).length, 1, 'over');
  assert.equal(breaks({ 'a.ts': 1 }, {}).length, 1, 'no entry');
  assert.equal(breaks({ 'a.ts': 1 }, { 'a.ts': 2 }).length, 1, 'under');
  assert.equal(breaks({}, { 'a.ts': 2 }).length, 1, 'an entry for a clean file');
  assert.deepEqual(breaks({ 'a.ts': 2 }, { 'a.ts': 2 }), []);
});
