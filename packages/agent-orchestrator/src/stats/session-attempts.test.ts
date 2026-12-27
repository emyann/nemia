/**
 * The long-lived sessions the stats count, off hand-built rows and views: which attempts of a view become rows (`attemptsOfView`), and the
 * rows as sessions (`sessionsOf`). Which rows a pass writes and which a query keeps is its contract's
 * (`contracts/session-attempts.contract.ts`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { eachTest } from '../../test/placed.ts';
import { engineOf } from '../runtime-client.ts';
import { attemptsOfView, sessionsOf, type SessionAttemptRow } from './session-attempts.ts';

const engine = eachTest(testEngine);

const MI = 1024 ** 2;

const row = (more: Partial<SessionAttemptRow> = {}) =>
  ({
    kind: 'program',
    name: 'watch',
    factory: 'mill',
    day: '2026-12-10',
    askedBytes: 100 * MI,
    peakBytes: 90 * MI,
    inUsePeakBytes: 50 * MI,
    ...more,
  }) satisfies SessionAttemptRow;

const EVERY = { factory: null, ofRuns: false };

test('two filings of one name are one session, its figures over both and its ask the latest', () => {
  const sessions = sessionsOf([row({ inUsePeakBytes: 40 * MI }), row({ inUsePeakBytes: 120 * MI, askedBytes: 200 * MI }), row()], EVERY);
  assert.equal(sessions.length, 1);
  const [one] = sessions;
  assert.deepEqual(
    [one?.memory.tries, one?.memory.inUse.medianBytes, one?.memory.inUse.maxBytes, one?.memory.askedBytes],
    [3, 50 * MI, 120 * MI, 100 * MI],
  );
});

test('one name in two factories, or of two kinds, is as many sessions, by kind, then name, then factory', () => {
  const rows = [row({ factory: 'quarry' }), row(), row({ kind: 'agent', name: 'nemia', factory: null }), row({ name: 'land' })];
  assert.deepEqual(
    sessionsOf(rows, EVERY).map((s) => [s.kind, s.name, s.factory]),
    [
      ['agent', 'nemia', null],
      ['program', 'land', 'mill'],
      ['program', 'watch', 'mill'],
      ['program', 'watch', 'quarry'],
    ],
  );
});

test('a query of one factory is answered its sessions and those of none, and a query of a step none', () => {
  const rows = [row({ factory: 'quarry' }), row(), row({ kind: 'agent', name: 'nemia', factory: null })];
  assert.deepEqual(
    sessionsOf(rows, { factory: 'mill', ofRuns: false }).map((s) => s.name),
    ['nemia', 'watch'],
  );
  assert.deepEqual(sessionsOf(rows, { factory: null, ofRuns: true }), []);
});

test('an attempt with no memory limit, and every attempt of a job, is of no row', async () => {
  const e = engineOf(engine().layer);
  const limited = { resources: { limits: { memory: '1Gi' } } };
  await Effect.runPromise(e.file({ id: 'job', brief: 'Do it.', cwd: '/r' }));
  await Effect.runPromise(e.file({ id: 'free', brief: 'Be on.', cwd: '/r', restartPolicy: 'Always' }));
  await Effect.runPromise(e.file({ id: 'held', brief: 'Be on.', cwd: '/r', restartPolicy: 'Always' }));
  engine().settle('job', 'working', limited);
  engine().settle('free', 'working');
  engine().settle('held', 'working', limited);
  const seen = [];
  for (const id of ['job', 'free', 'held']) seen.push(...attemptsOfView(await Effect.runPromise(e.view(id))));
  assert.deepEqual(
    seen.map((a) => [a.task, a.attempt, a.ended, a.day, a.askedBytes, a.peakBytes]),
    [['held', 1, false, null, 1024 * MI, null]],
  );
});
