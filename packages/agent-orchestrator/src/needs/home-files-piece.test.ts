/**
 * What the doctor says of files of a factory's home nobody owns: one piece a factory that holds some, met, with the command that removes
 * them.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { homeFilesPieces } from './home-files-piece.ts';

test('a factory whose home holds files nobody owns is a piece of its own, and stops nothing; one whose files are all owned is none', () => {
  const long = 'notes/on-how-the-mill-was-first-built/and-by-whom/in-which-year.md';
  const pieces = homeFilesPieces([
    { factory: 'mill', unowned: ['.mcp.json', long] },
    { factory: 'clean', unowned: [] },
  ]);
  assert.deepEqual(
    pieces.map((piece) => [piece.name, piece.state]),
    [['home-files-mill', 'met']],
  );
  const [sentence, command] = (pieces[0]?.message ?? '').split(' removal: ');
  assert.ok(sentence?.includes('.mcp.json') && !sentence.includes(long), 'a long path is cut in the sentence');
  assert.ok(command?.includes(long), 'and whole in the command');
});
