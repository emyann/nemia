/**
 * What `nemia programs log` says beside a page's lines (`besideLines`) where what the program printed is no longer kept: that it is gone,
 * and, for a start too old to be kept, the command that reads the latest.
 */
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { besideLines } from '../src/commands/programs/runners.ts';

const ARGS = { factory: 'mill', program: 'writer', limit: '20' };
const text = (log: Parameters<typeof besideLines>[1]) => besideLines(ARGS, log).join('\n');

test('lines with nothing kept before them say so, beside the command of the later ones', () => {
  const page = { attempt: 6, running: true, lines: ['three'], next: 'f.6.19' };
  assert.ok(text({ ...page, gone: true }).includes('no longer kept'));
  assert.ok(text({ ...page, gone: true }).includes('--from f.6.19'));
  assert.ok(!text(page).includes('no longer kept'));
});

test('a start no longer kept names the command that reads the latest', () => {
  const said = text({ attempt: 1, running: false, lines: [], gone: true });
  assert.ok(said.includes('no longer kept') && said.endsWith('nemia programs log mill writer --limit 20'), said);
});
