/**
 * The run file's store against its machine (attached-machine.ts): each event brought to a run file at each word, or to none, leaves the
 * file at the word `attachedMove` answers with the fact written, or leaves it as it was where the move is refused; and the words the
 * machine lists are those the file decodes.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { scratch } from 'test-kit/scratch';
import { filesOf, readRun, writeRun, type AttachedRun } from '../src/harness/claude/attached-file.ts';
import {
  ATTACHED_EVENTS,
  ATTACHED_STATES,
  OPEN,
  attachedMove,
  type AttachedEvent,
  type AttachedFrom,
} from '../src/harness/claude/attached-machine.ts';
import { plantRun } from './attached-held.ts';

const NAME = 'ae/machine/1';

const planted = (state: AttachedRun['state']) =>
  ({ name: NAME, state, owner: process.pid, startedAt: '2026-01-01T00:00:00.000Z', request: {} }) satisfies AttachedRun;

const FROM: readonly AttachedFrom[] = ['none', ...ATTACHED_STATES];
const EVENTS = Object.keys(ATTACHED_EVENTS) as AttachedEvent[];

describe('the run file against its machine: a move the machine does not make is one the store does not write', () => {
  for (const from of FROM) {
    test(`at ${from}, each event leaves the file as attachedMove answers`, () => {
      for (const event of EVENTS) {
        const root = scratch('ae-attached-machine-');
        if (from !== 'none') plantRun(root, planted(from));
        const file = filesOf(root, NAME).run;
        const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : undefined;
        const { state: _, ...facts } = planted('working');
        const written = writeRun(root, { ...facts, sessionId: 'marked' }, event);
        const move = attachedMove(from, event);
        if (move.kind === 'refused') {
          assert.equal(written, undefined, `${event} at ${from} is refused`);
          assert.equal(fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : undefined, before, 'and the file is as it was');
        } else {
          const word = move.kind === 'edge' ? move.to : from;
          assert.equal(readRun(file)?.state, word, `${event} at ${from} lands on ${word}`);
          assert.equal(readRun(file)?.sessionId, 'marked', 'with the fact written');
          assert.equal(written?.state, word);
        }
      }
    });
  }
  test('the machine lists each word of the file once, and the file decodes each and no other', () => {
    assert.deepEqual([...ATTACHED_STATES].sort(), Object.keys(OPEN).sort());
    assert.equal(new Set(ATTACHED_STATES).size, ATTACHED_STATES.length);
    for (const state of ATTACHED_STATES) {
      const root = scratch('ae-attached-machine-');
      plantRun(root, planted(state));
      assert.equal(readRun(filesOf(root, NAME).run)?.state, state);
    }
    const root = scratch('ae-attached-machine-');
    plantRun(root, { ...planted('working'), state: 'adopting' as AttachedRun['state'] });
    assert.equal(readRun(filesOf(root, NAME).run), undefined);
  });
});
