/** The idle time's pure figures: how a task counts for its factory, the days a row's time falls on, and what a look writes. */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { ENGINE_PHASES } from 'objects';
import { factsOf, GAP_MS, idleDays, idleViewOf, type SeenTask, type SpanRow, spanWrites, standsAs, TOGETHER } from './idle.ts';

const HOUR = 3_600_000;
const at = (iso: string) => Date.parse(`${iso}Z`);

const task = (over: Partial<SeenTask> = {}) =>
  ({ phase: 'working', state: { settled: null, attempts: [], brief: 'do it' }, ...over }) as SeenTask;

const row = (factory: string, state: SpanRow['state'], from: string, to: string | null, seen = to) =>
  ({
    factory,
    state,
    fromMs: at(from),
    toMs: to === null ? null : at(to),
    seenMs: at(seen ?? from),
    idleSinceMs: state === 'busy' ? null : at(from),
  }) satisfies SpanRow;

describe('how a task counts for its factory', () => {
  test('a phase is at work while its session is up, or on its way up or down', () => {
    assert.deepEqual(
      ENGINE_PHASES.filter((phase) => standsAs(task({ phase })) === 'working'),
      ['starting', 'working', 'quiescent', 'restarting', 'between-attempts', 'ending', 'stopping'],
    );
  });

  test.each([
    ['queued and not judged yet', task({ phase: 'pending', admission: 'queued' }), 'queued'],
    ['queued for a slot', task({ phase: 'pending', admission: 'queued', waits: { for: 'slot', pool: 'claude', ceiling: 1 } }), 'queued'],
    [
      'refused for memory',
      task({ phase: 'pending', admission: 'queued', waits: { for: 'memory', needBytes: 2, roomBytes: 1 } }),
      'refused',
    ],
    ['refused by the pause', task({ phase: 'between-attempts', admission: 'queued', waits: { for: 'unschedulable' } }), 'refused'],
    ['admitted', task({ phase: 'pending', admission: 'admitted' }), 'working'],
    ['held back at its hook by the pause', task({ heldBack: { since: '2026-12-01T00:00:00Z' } }), 'refused'],
    ['settled', task({ state: { settled: 'succeeded', attempts: [] } as unknown as SeenTask['state'] }), null],
  ] as const)('%s', (_name, seen, word) => assert.equal(standsAs(seen), word));

  test('a factory with no run open and a card queued has something open, and nothing at work', () => {
    assert.deepEqual(factsOf([], true, false), { working: false, queued: false, refused: false, paused: false, asked: false, open: true });
  });
});

describe('the figures of a range', () => {
  const now = at('2026-12-03T12:00:00');
  const view = (rows: readonly SpanRow[], from: string, to: string, factory?: string) =>
    idleViewOf(rows, idleDays({ from, to }, null, now), now, factory);

  test('a stretch over midnight gives each day its part, and the range is cut to its days', () => {
    const rows = [
      row('a', 'outside', '2026-12-01T22:00:00', '2026-12-02T03:00:00'),
      row('a', 'busy', '2026-12-02T03:00:00', '2026-12-02T04:00:00'),
    ];
    const [a] = view(rows, '2026-12-01', '2026-12-02').factories;
    assert.deepEqual(
      a?.days.map((d) => [d.day, d.outsideMs, d.measuredMs]),
      [
        ['2026-12-01', 2 * HOUR, 2 * HOUR],
        ['2026-12-02', 3 * HOUR, 4 * HOUR],
      ],
    );
    const [later] = view(rows, '2026-12-02', '2026-12-02').factories;
    assert.equal(later?.range.share, 0.75);
    assert.equal(later?.before?.outsideMs, 2 * HOUR);
  });

  test('an open row counts up to where it was last seen, and says no state once the daemon stopped looking', () => {
    const [a] = view([row('a', 'held', '2026-12-03T10:00:00', null, '2026-12-03T11:00:00')], '2026-12-03', '2026-12-03').factories;
    assert.equal(a?.range.heldMs, HOUR);
    assert.equal(a?.now, null);
    const [b] = view([row('b', 'held', '2026-12-03T10:00:00', null, '2026-12-03T11:59:00')], '2026-12-03', '2026-12-03').factories;
    assert.deepEqual(b?.now, { state: 'held', since: '2026-12-03T10:00:00.000Z' });
  });

  test('nothing measured has no share, and one factory asked leaves all together whole', () => {
    const none = view([], '2026-12-03', '2026-12-03');
    assert.equal(none.total.range.share, null);
    assert.equal(none.total.before, null);
    const rows = [
      row(TOGETHER, 'busy', '2026-12-03T10:00:00', '2026-12-03T11:00:00'),
      row('a', 'empty', '2026-12-03T10:00:00', '2026-12-03T11:00:00'),
      row('b', 'busy', '2026-12-03T10:00:00', '2026-12-03T11:00:00'),
    ];
    const kept = view(rows, '2026-12-03', '2026-12-03', 'a');
    assert.deepEqual(
      kept.factories.map((f) => f.factory),
      ['a'],
    );
    assert.equal(kept.total.range.measuredMs, HOUR);
  });

  test('with no day asked the range is from the first day measured to today', () => {
    assert.deepEqual(idleDays({}, at('2026-12-02T09:00:00'), now), {
      from: '2026-12-02',
      to: '2026-12-03',
      before: { from: '2026-11-30', to: '2026-12-01' },
    });
  });
});

describe('what a look writes', () => {
  const open = [row('a', 'empty', '2026-12-03T10:00:00', null), row('b', 'busy', '2026-12-03T10:00:00', null, '2026-12-03T10:00:30')];
  const same = new Map([['a', 'empty'] as const, ['b', 'busy'] as const]);
  const NONE = { closed: [], dropped: [], opened: [], seen: [] };

  test('the rows that go on are said seen together, once a minute at most', () => {
    const look = { states: same, gone: () => true };
    assert.deepEqual(spanWrites(open, look, at('2026-12-03T10:00:59')), NONE);
    assert.deepEqual(spanWrites(open, look, at('2026-12-03T10:01:00')).seen, ['a', 'b']);
  });

  test('a factory the look could not see is left as it is, and one gone is closed', () => {
    const looked = at('2026-12-03T10:00:40');
    assert.deepEqual(spanWrites(open, { states: new Map(), gone: () => false }, looked), NONE);
    assert.deepEqual(spanWrites(open, { states: new Map(), gone: () => true }, looked).closed, [
      { factory: 'a', toMs: looked },
      { factory: 'b', toMs: looked },
    ]);
  });

  test('a row that would end where it began is dropped, not kept with no length', () => {
    const writes = spanWrites(open.slice(0, 1), { states: new Map([['a', 'busy']]), gone: () => true }, at('2026-12-03T10:00:00'));
    assert.deepEqual([writes.closed, writes.dropped, writes.opened.length], [[], ['a'], 1]);
  });

  test('a daemon down for longer than the gap closes the row where it was seen and opens the next where it looks', () => {
    const looked = at('2026-12-03T10:00:00') + GAP_MS + 1;
    const writes = spanWrites(open.slice(0, 1), { states: new Map([['a', 'empty']]), gone: () => true }, looked);
    assert.deepEqual([writes.dropped, writes.opened[0]?.fromMs], [['a'], looked]);
  });
});
