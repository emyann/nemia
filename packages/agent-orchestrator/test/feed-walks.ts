/**
 * The Feed door's contract (`FeedDoor`, `src/feed/feed.store.ts`), as walks (`door-walks.ts`): every method's rows, run on the store's
 * table by `src/feed/feed.store.test.ts` and on the memory stand-in by `src/feed/memory.store.test.ts`. A feed not written ends at 0;
 * lines appended are read back from 0 with the id of each row and the cursor to read on from, which is the feed's end; a read at the end
 * reads none. Past its room a drop takes the oldest lines, folded into what the feed carries, and moves the floor, the end where it was;
 * within it, nothing is written. And the door's checks: a cursor that is no whole number from 0 is refused `Invalid`; a line the model's
 * `FeedLine` refuses is refused `Invalid`, and nothing of its append is written.
 *
 * Each walk is on a side of its own: a fresh store, or a fresh stand-in. What only the store can be asked — the import of the file of
 * before — is its own test's, never a walk.
 */
import type { DoorWalk } from './door-walks.ts';
import { act, done } from './door-walks.ts';
import type { FeedDoorShape } from '../src/feed/feed.store.ts';
import type { FeedLine, RunLine } from '../src/feed/feed.ts';

type Walk = DoorWalk<FeedDoorShape>;
type Door = FeedDoorShape;

/** A run's line as a pass writes one. */
const aLine = (word: string, run = 'r-1') => ({ at: '2026-11-01T00:00:00.000Z', run, word }) satisfies RunLine;

const TWO = [aLine('running'), aLine('done · a note with a dash — in it')];

/** The room these walks keep: two lines, and one more before a drop. */
const SMALL = { lines: 2, slack: 1 };

/** `count` lines appended on `door`, one run each. */
const many = (door: Door, count: number) =>
  done(door.lines.append(Array.from({ length: count }, (_, i) => aLine('running', `r-${i + 1}`))));

/** The runs the fold the feed carries has a word of, and the row it is folded to. */
const carried = (door: Door) => {
  const { cursor, fold } = done(door.lines.folded());
  return { cursor, said: [...fold.said.keys()] };
};

/** `TWO` appended on `door`, and the ids of their rows. */
const appended = (door: Door) => done(door.lines.append(TWO)).ids;

export const FEED_WALKS: Readonly<Record<string, readonly Walk[]>> = {
  'lines.end': [
    { name: 'a feed not written ends at 0', walk: ({ door }) => done(door.lines.end()), says: 0 },
    {
      name: 'the id of the last row written, across appends',
      walk: ({ door }) => {
        done(door.lines.append([aLine('running')]));
        const first = done(door.lines.end());
        done(door.lines.append([aLine('done')]));
        return [first, done(door.lines.end())];
      },
      says: [1, 2],
    },
  ],
  'lines.span': [
    { name: 'a feed not written stands at 0', walk: ({ door }) => done(door.lines.span()), says: { floor: 0, end: 0 } },
    {
      name: 'its end moves with each line, its floor where nothing was dropped at 0',
      walk: ({ door }) => {
        appended(door);
        return done(door.lines.span());
      },
      says: { floor: 0, end: 2 },
    },
  ],
  'lines.folded': [
    { name: 'a feed that dropped nothing carries a fresh fold, from 0', walk: ({ door }) => carried(door), says: { cursor: 0, said: [] } },
    {
      name: 'the fold of the lines dropped, its cursor the floor',
      walk: ({ door }) => {
        many(door, 4);
        done(door.lines.drop(SMALL));
        return carried(door);
      },
      says: { cursor: 2, said: ['Run/r-1', 'Run/r-2'] },
    },
  ],
  'lines.drop': [
    {
      name: 'within its room nothing goes and nothing is carried',
      walk: ({ door }) => {
        many(door, 3);
        return [done(door.lines.drop(SMALL)), done(door.lines.span()), carried(door)];
      },
      says: [0, { floor: 0, end: 3 }, { cursor: 0, said: [] }],
    },
    {
      name: 'past it the newest lines stay, read from 0, and the end does not move; the next line follows it',
      walk: ({ door }) => {
        many(door, 5);
        const dropped = done(door.lines.drop(SMALL));
        const kept = done(door.lines.read(0));
        const span = done(door.lines.span());
        return [dropped, kept.ids, kept.cursor, span, done(door.lines.append([aLine('done')])).ids];
      },
      says: [3, [4, 5], 5, { floor: 3, end: 5 }, [6]],
    },
    {
      name: 'a second drop folds onto the first',
      walk: ({ door }) => {
        many(door, 4);
        done(door.lines.drop(SMALL));
        many(door, 2);
        return [done(door.lines.drop(SMALL)), carried(door)];
      },
      says: [2, { cursor: 4, said: ['Run/r-1', 'Run/r-2', 'Run/r-3', 'Run/r-4'] }],
    },
  ],
  'lines.read': [
    { name: 'a feed not written reads none, at 0', walk: ({ door }) => done(door.lines.read(0)), says: { lines: [], ids: [], cursor: 0 } },
    {
      name: 'from 0: each line appended, the id of its row, and the cursor at the end',
      walk: ({ door }) => {
        appended(door);
        const read = done(door.lines.read(0));
        return { words: read.lines.map((l) => l.word), ids: read.ids, cursor: read.cursor };
      },
      says: { words: TWO.map((l) => l.word), ids: [1, 2], cursor: 2 },
    },
    {
      name: 'from the row of a line: the lines after it alone',
      walk: ({ door }) => {
        appended(door);
        return done(door.lines.read(1)).lines.map((l) => l.word);
      },
      says: [TWO[1]?.word],
    },
    {
      name: 'of at most one line: the first alone, and the cursor after it',
      walk: ({ door }) => {
        appended(door);
        const read = done(door.lines.read(0, 1));
        return { words: read.lines.map((l) => l.word), ids: read.ids, cursor: read.cursor };
      },
      says: { words: [TWO[0]?.word], ids: [1], cursor: 1 },
    },
    {
      name: 'at the end: none, and the cursor where it was',
      walk: ({ door }) => {
        appended(door);
        return done(door.lines.read(2));
      },
      says: { lines: [], ids: [], cursor: 2 },
    },
    { name: 'REFUSED: a negative cursor is Invalid', walk: ({ door }) => act(door.lines.read(-1)), says: { refused: 'Invalid' } },
    {
      name: 'REFUSED: a cursor of no whole number is Invalid',
      walk: ({ door }) => act(door.lines.read(1.5)),
      says: { refused: 'Invalid' },
    },
  ],
  'lines.append': [
    {
      name: 'the lines written and the id of each row, the next append after the last',
      walk: ({ door }) => {
        const first = done(door.lines.append(TWO.slice(0, 1)));
        const second = done(door.lines.append(TWO.slice(1)));
        return [first, second];
      },
      says: [
        { lines: TWO.slice(0, 1), ids: [1], before: 0 },
        { lines: TWO.slice(1), ids: [2], before: 1 },
      ],
    },
    {
      name: "a daemon's line and the store's, beside a run's",
      walk: ({ door }) => {
        const daemon: FeedLine = { at: '2026-11-01T00:00:00.000Z', daemon: 42, word: 'daemon started' };
        const store: FeedLine = { at: '2026-11-01T00:00:00.000Z', store: 'store', word: 'store paused' };
        done(door.lines.append([daemon, store, aLine('running')]));
        return done(door.lines.read(0)).lines.map((l) => l.word);
      },
      says: ['daemon started', 'store paused', 'running'],
    },
    {
      name: 'REFUSED: a line the model refuses is Invalid, and nothing of the append is written',
      walk: ({ door }) => {
        const broken = { at: '2026-11-01T00:00:00.000Z', run: 'r-1', word: 42 } as unknown as FeedLine;
        return [act(door.lines.append([aLine('running'), broken])), done(door.lines.end())];
      },
      says: [{ refused: 'Invalid' }, 0],
    },
    {
      name: 'REFUSED: a line that is no line of the feed is Invalid, after lines written, which stay',
      walk: ({ door }) => {
        appended(door);
        const none = { at: '2026-11-01T00:00:00.000Z', word: 'running' } as unknown as FeedLine;
        return [act(door.lines.append([none])), done(door.lines.end())];
      },
      says: [{ refused: 'Invalid' }, 2],
    },
  ],
};
