/**
 * The command reference is what the CLI's help says today: a verb added or removed, a verb with no help, a flag the help never says and a
 * left-out flag no verb takes are each refused, naming the command to run or the verb to mend.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CLI_COMMAND, CLI_DOC, cliDocument, lineOf, staleness, type Verb, VERBS } from './cli-reference.ts';

/** A verb planted in the list: `help` its lines, `flags` the spellings its spec takes. */
const planted = (help: string[], flags: { flag: string; key: string }[] = [], usage = '<thing>') =>
  ({ name: 'zz planted', usage, help, spec: { flags } }) satisfies Verb;

/** The document of one planted verb, with no flag left out. */
const documentOf = (verb: Verb) => cliDocument([verb], []);

/** The text of the committed document. */
const committed = () => fs.readFileSync(CLI_DOC, 'utf8');

test("the committed document is what the CLI's help gives", () => {
  assert.deepEqual(staleness(committed(), cliDocument()), []);
});

test('REFUSED: a verb added, removed or reworded without the document written again', () => {
  const reworded = VERBS.map((verb) => (verb.name === 'cancel' ? { ...verb, help: ['do another thing'] } : verb));
  for (const verbs of [[...VERBS, planted(['do a thing'])], VERBS.filter((verb) => verb.name !== 'cancel'), reworded]) {
    const faults = staleness(committed(), cliDocument(verbs));
    assert.equal(faults.length, 1);
    assert.ok(faults[0].includes(CLI_COMMAND));
  }
});

test('REFUSED: a verb with no help to take its line from', () => {
  for (const help of [[], [''], ['(nemia zz planted --help)']]) assert.throws(() => documentOf(planted(help)), /zz planted/);
});

test('REFUSED: a flag the help never says, unless its other spelling is said', () => {
  const flags = [
    { flag: '-n', key: 'namespace' },
    { flag: '--namespace', key: 'namespace' },
  ];
  assert.throws(() => documentOf(planted(['do a thing', '--namespaces: many'], flags)), /zz planted/);
  assert.ok(documentOf(planted(['do a thing'], flags, '[-n <name>]')).includes('`-n` or `--namespace`'));
});

test('REFUSED: a left-out flag that no verb takes any more', () => {
  const verb = planted(['do a thing'], [{ flag: '--old', key: 'old' }]);
  const row = { verb: verb.name, flag: '--old', why: 'retired' };
  assert.ok(!cliDocument([verb], [row]).includes('--old'));
  assert.throws(() => cliDocument([planted(['do a thing'])], [row]), /--old/);
});

test('a verb with no spec has the flags its usage and its manual say', () => {
  const verb: Verb = { name: 'zz', usage: '[--back]', help: ['do a thing'], manual: 'nemia zz [--back]\nnemia zz --file <file>' };
  assert.ok(documentOf(verb).includes('Flags: `--back`, `--file`'));
});

test('a manual several verbs share is named, not repeated', () => {
  const manual = 'the long help of both';
  const text = cliDocument(
    [
      { name: 'zz a', usage: '', help: ['do a'], manual },
      { name: 'zz b', usage: '', help: ['do b'], manual },
    ],
    [],
  );
  assert.ok(!text.includes(manual));
  assert.ok(text.includes('`nemia zz a --help`'));
});

test('the one line is the opening clause of the help, whole and readable as markdown', () => {
  const rows: [string[], string][] = [
    [
      ['write a condition a check waits on (condition: <name> in its checks:): True lets it go'],
      'Write a condition a check waits on (condition: \\<name\\> in its checks:).',
    ],
    [['start a run from a brief', '--workflows <name>: the workflow'], 'Start a run from a brief.'],
    [['pair this machine with the server at <url>, as a context'], 'Pair this machine with the server at \\<url\\>, as a context.'],
    [['open one object', 'in your editor (nemia edit --help)'], 'Open one object in your editor.'],
    [['read tick-stats.json. Then stop'], 'Read tick-stats.json.'],
    [['the lines of a file, at the base branch, --ref or --run; more'], 'The lines of a file, at the base branch, `--ref` or `--run`.'],
  ];
  for (const [help, line] of rows) assert.equal(lineOf(planted(help)), line);
});
