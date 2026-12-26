/**
 * A refusal's message says what went wrong, and its ways out are remedies (`details.remedies`), which the CLI prints, the board draws as
 * buttons and the MCP port says as tools. The messages written before the rule, which hold a `nemia` command, are counted per file in
 * `refusal-commands.baseline.json`, which only shrinks: a file with more than its count is refused, and so is a count above today's, so a
 * change that turns a message's command into a remedy lowers its file's count in the same commit. Today's counts, as the baseline's text:
 * `node tools/guards/test/refusal-commands.ts`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { commandsIn, counted, held } from './refusal-commands.ts';

const BASELINE = 'tools/guards/test/refusal-commands.baseline.json';

/** What today's counts and `baseline` disagree on, each a sentence naming the fix. */
const breaks = (today: Readonly<Record<string, number>>, baseline: Readonly<Record<string, number>>) => [
  ...Object.entries(today)
    .filter(([file, count]) => count > (baseline[file] ?? 0))
    .map(
      ([file, count]) =>
        `${file} has ${count} refusal message(s) that hold a nemia command, and ${BASELINE} allows ${baseline[file] ?? 0}: say in the message ` +
        "only what went wrong, and give the command as a remedy in the refusal's details (packages/agent-orchestrator/src/fixes/fixes.ts); never raise the count",
    ),
  ...Object.entries(baseline)
    .filter(([file, count]) => count > (today[file] ?? 0))
    .map(([file, count]) => `${file} has ${today[file] ?? 0} now, and ${BASELINE} holds ${count}: lower it there, which only shrinks`),
];

test('no refusal message holds a nemia command, but those the baseline counts, which only shrinks', () => {
  const baseline = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'refusal-commands.baseline.json'), 'utf8')) as Record<
    string,
    number
  >;
  assert.deepEqual(breaks(counted(held()), baseline), []);
});

test('REFUSED: a command in the message of a refusal built, thrown by refuse, or worded by a function named for one', () => {
  const file = 'packages/agent-orchestrator/src/a.ts';
  const planted = {
    'a class taken under the name Refused': "throw new Refused({ message: 'File it: nemia inbox add x' });",
    'a Status declared by its shape': "throw declaredAs(ALL, { message: 'File it: nemia inbox add x' });",
    'a message': "throw new Invalid({ message: 'No card: nemia inbox add it.' });",
    'a template, once whole': 'throw new NotFound({ message: `No ${name}: nemia get runs, nemia get ${kind}.` });',
    'a cause': "throw new WorkflowError([{ reason: 'FieldValueInvalid', message: 'Set it: nemia edit it.' }]);",
    'a call of refuse': "refuse('Not one: nemia get cards.');",
    'a function that words one': "export function cardRefusal(card: string) {\n  return card + ': nemia inbox add it';\n}",
    'an arrow that words one': "const refuseCard = (card: string) => card + ': nemia inbox add it';",
  };
  for (const [what, source] of Object.entries(planted)) assert.equal(commandsIn(file, source), 1, what);
  const others = {
    'a usage line': "export const USAGE = 'usage: nemia start <brief>';",
    'a comment': "// nemia start\nthrow new Invalid({ message: 'No card.' });",
    "a remedy's command":
      "throw new Invalid({ message: 'No card.', details: { remedies: [{ name: 'File', acts: [{ command: 'inbox add' }] }] } });",
    'the name alone': "throw new Invalid({ message: 'nemia: no card.' });",
  };
  for (const [what, source] of Object.entries(others)) assert.equal(commandsIn(file, source), 0, what);
});

test('REFUSED: a count over the baseline, and one under it', () => {
  assert.equal(breaks({ 'a.ts': 1 }, {}).length, 1);
  assert.equal(breaks({ 'a.ts': 1 }, { 'a.ts': 1 }).length, 0);
  assert.equal(breaks({ 'a.ts': 1 }, { 'a.ts': 2 }).length, 1);
});
