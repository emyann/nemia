/**
 * A recorded write in a person's words (`src/lib/auditWords.ts`): every endpoint that writes has its own, and none that does not; a
 * step's write names the step and its run; one that did not go through is said as tried, refused under 500 and failed from there; a
 * take-back is told from the ask it takes back; an edit made outside Nemia names what it changed and nobody; and the entries fall on the
 * days of the person's own zone.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { READS_BY_POST, REQUEST_ATTRIBUTES, type AuditEvent, type OutsideEdit } from 'objects';
import { auditBy, auditDays, auditSaid, DEEDS, outsideSaid } from '../src/lib/auditWords.ts';

const event = (over: Partial<AuditEvent>) =>
  ({
    auditID: 'a',
    requestReceivedTimestamp: '2026-12-06T08:30:00.000Z',
    stageTimestamp: '2026-12-06T08:30:00.100Z',
    requestURI: '/api/x',
    verb: 'create',
    endpoint: 'runs.hold',
    user: { username: 'owner', groups: [] },
    objectRef: { resource: 'runs', name: 'r-1' },
    responseStatus: { code: 200, status: 'Success' },
    ...over,
  }) satisfies AuditEvent;

/** The write as its row reads, from what was done on. */
const line = (over: Partial<AuditEvent>) => {
  const said = auditSaid(event(over));
  return [said.done, said.to, said.name].filter(Boolean).join(' ');
};

test('every endpoint that writes has words of its own, and no other does', () => {
  const writing = Object.entries(REQUEST_ATTRIBUTES)
    .filter(([name, { verb }]) => ['create', 'update', 'patch', 'delete'].includes(verb) && !READS_BY_POST.some((read) => read === name))
    .map(([name]) => name);
  assert.deepEqual(Object.keys(DEEDS).sort(), writing.sort());
});

test('a write names what it wrote: an object, a step in its run, or nothing', () => {
  const step = { resource: 'runs', name: 'r-1', step: 'build' };
  assert.equal(line({}), 'held the run r-1');
  assert.equal(line({ endpoint: 'runs.condition', objectRef: step }), 'reported on build in r-1');
  assert.equal(line({ endpoint: 'server.pause', objectRef: { resource: 'pause' } }), 'paused all factories');
  assert.equal(
    line({ endpoint: 'things.make', objectRef: { resource: 'things', name: 't' } }),
    'created things t',
    'an endpoint not known',
  );
});

test('a write that did not go through is said as tried: refused under 500, failed from there', () => {
  const ended = (code: number) => auditSaid(event({ responseStatus: { code, status: 'Failure' } })).ended;
  assert.equal(line({ responseStatus: { code: 403, status: 'Failure' } }), 'tried to hold the run r-1');
  assert.deepEqual([ended(403), ended(422), ended(500)], ['refused', 'refused', 'failed']);
});

test('a take-back is said as one, gone through or not, and an approval is not', () => {
  const approve = { endpoint: 'runs.approve', objectRef: { resource: 'runs', name: 'r-1', step: 'build' } };
  assert.equal(line({ ...approve, takeBack: { command: 'nemia approve r-1 build --off' } }), 'approved build in r-1');
  assert.equal(line({ ...approve, takesBack: true }), 'took back the approval of build in r-1');
  const refused = { code: 409, status: 'Failure' } as const;
  assert.equal(line({ ...approve, responseStatus: refused }), 'tried to approve build in r-1');
  assert.equal(line({ ...approve, takesBack: true, responseStatus: refused }), 'tried to take back the approval of build in r-1');
});

test('a refresh that merges the base is told from one of the revisions, and so is its take-back, with a step or none', () => {
  const refresh = { endpoint: 'runs.refresh' };
  const ofStep = { ...refresh, objectRef: { resource: 'runs', name: 'r-1', step: 'build' } };
  const takeBack = { command: 'nemia refresh r-1 --base --off' };
  assert.equal(line(refresh), 'refreshed the run r-1');
  assert.equal(line({ ...ofStep, takeBack }), 'asked to merge the base into build in r-1');
  assert.equal(line({ ...ofStep, words: 'fix the lint' }), 'sent back build in r-1');
  assert.equal(line({ ...refresh, takeBack }), 'asked to merge the base into the run r-1');
  assert.equal(line({ ...ofStep, takesBack: true }), 'took back the merge of the base into build in r-1');
  assert.equal(line({ ...refresh, takesBack: true }), 'took back the merge of the base into the run r-1');
});

test('who made it is said short, with the token or the run beside it', () => {
  assert.deepEqual(auditBy(event({ actor: { kind: 'user', user: 'operator', token: 'ops' } })), { who: 'operator', through: 'on ops' });
  assert.deepEqual(auditBy(event({ actor: { kind: 'agent', agent: 'reviewer', run: 'r-1', step: 'review' } })), {
    who: 'reviewer',
    through: 'from r-1',
  });
  assert.deepEqual(auditBy(event({ actor: { kind: 'factory', factory: 'bakery' } })), { who: 'the factory bakery', through: null });
  assert.equal(auditBy(event({ user: { username: 'system:anonymous', groups: [] } })).who, 'Someone unknown');
});

test('the writes fall on the days of the zone asked, in the order they came', () => {
  const made = ['2026-12-06T08:00:00Z', '2026-12-06T03:00:00Z', '2026-12-05T20:00:00Z'].map((at) =>
    event({ requestReceivedTimestamp: at }),
  );
  const days = (zone: string) => auditDays(made, zone).map((d) => [d.day, d.events.length]);
  assert.deepEqual(days('UTC'), [
    ['2026-12-06', 2],
    ['2026-12-05', 1],
  ]);
  assert.deepEqual(days('America/Toronto'), [
    ['2026-12-06', 1],
    ['2026-12-05', 2],
  ]);
});

/** An edit made outside Nemia to what `objectRef` names. */
const outside = (objectRef: OutsideEdit['objectRef']) =>
  ({
    auditID: 'o',
    noticedTimestamp: '2026-12-06T03:00:00Z',
    origin: 'outside',
    objectRef,
    files: [{ path: 'tree/workflows/dev/plan.md', change: 'changed' }],
  }) satisfies OutsideEdit;

test('an edit made outside Nemia says what it changed and where, and names nobody', () => {
  const said = (objectRef: OutsideEdit['objectRef']) => {
    const { what, name, done, factory } = outsideSaid(outside(objectRef));
    return [`${what} ${name} ${done}`, factory];
  };
  assert.deepEqual(said({ resource: 'workflows', name: 'dev', namespace: 'kit' }), ['The workflow dev was changed outside Nemia', 'kit']);
  assert.deepEqual(said({ resource: 'agents', name: 'scribe', namespace: 'kit' }), ['The agent scribe was changed outside Nemia', 'kit']);
  assert.deepEqual(said({ resource: 'factories', name: 'kit' }), ['The factory kit was changed outside Nemia', null]);
});

test('an edit made outside Nemia falls on the day it was noticed, in the zone asked', () => {
  const entries = [event({ requestReceivedTimestamp: '2026-12-06T08:00:00Z' }), outside({ resource: 'factories', name: 'kit' })];
  assert.deepEqual(
    auditDays(entries, 'America/Toronto').map((day) => [day.day, day.events.length]),
    [
      ['2026-12-06', 1],
      ['2026-12-05', 1],
    ],
  );
});
