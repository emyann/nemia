/**
 * The Card door's contract (`CardDoor`, `src/cards/cards.store.ts`), as walks (`door-walks.ts`): every method's rows, run on the keyspace
 * by `src/cards/cards.store.test.ts` and on the memory stand-in by `src/cards/memory.store.test.ts`. A card filed is listed and read
 * back, written back and read again with its filing time kept, dropped and gone; a try written is listed, written over and removed. And
 * the write check: a card under a name that is no card's, at a name taken, or whose text does not read as a card or breaks the model's
 * `Card`, a card written back that is not there, and a try under a bad name or that is no `MissedStart`, are refused and nothing is
 * written.
 *
 * Each walk is on a side of its own: a fresh store, or a fresh stand-in.
 */
import type { DoorWalk } from './door-walks.ts';
import { act, done } from './door-walks.ts';
import { Effect, Exit, Cause } from 'effect';
import { CARD_NAME_MOST } from 'objects';
import type { CardDoorShape } from '../src/cards/cards.store.ts';
import { CardName } from '../src/inbox/inbox.model.ts';
import type { MissedStart } from '../src/inbox/index.ts';

type Walk = DoorWalk<CardDoorShape>;
type Door = CardDoorShape;

const nameOf = (name: string) => CardName.read(name) satisfies CardName;

/** A card's text as `nemia inbox add` files one (`ideaCard`): its keys as YAML frontmatter, where it has any, then its body. */
export const aCard = (body: string, keys: Readonly<Record<string, string>> = {}) => {
  const pairs = Object.entries(keys);
  return pairs.length ? `---\n${pairs.map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n\n${body}\n` : `${body}\n`;
};

/** An act that must be refused: the refusal's kind and its `details`. */
const detailed = (effect: Effect.Effect<unknown, { readonly _tag: string; readonly details?: unknown }>) => {
  const exit = Effect.runSyncExit(effect);
  if (Exit.isSuccess(exit)) throw new Error('refused');
  const failed = exit.cause.reasons.find(Cause.isFailReason);
  if (!failed) throw Cause.squash(exit.cause);
  return { refused: failed.error._tag, details: failed.error.details };
};

/** `name` filed on `door`, with `text`. */
const filed = (door: Door, name: string, text = aCard('An idea')) => done(door.cards.add(nameOf(name), text));

/** A try as the tick writes one. */
const aTry = (why: string) =>
  ({ at: '2026-11-01T00:00:00.000Z', text: aCard('An idea'), repo: '/repo', why, refused: true }) satisfies MissedStart;

/** The names of the cards filed on `door`. */
const listed = (door: Door) => done(door.cards.entries()).map((e) => e.file) satisfies string[];

export const CARD_WALKS: Readonly<Record<string, readonly Walk[]>> = {
  'cards.entries': [
    { name: 'none in an empty inbox', walk: ({ door }) => done(door.cards.entries()), says: [] },
    {
      name: 'each card filed, with its text, sorted by its file',
      walk: ({ door }) => {
        filed(door, 'zeta-idea', aCard('Zeta'));
        filed(door, 'alpha-idea', aCard('Alpha', { workflow: 'build' }));
        return done(door.cards.entries()).map(({ file, text, filedAt, revision }) => ({
          file,
          text,
          filed: typeof filedAt === 'string',
          revised: typeof revision === 'number',
        }));
      },
      says: [
        { file: 'alpha-idea.md', text: aCard('Alpha', { workflow: 'build' }), filed: true, revised: true },
        { file: 'zeta-idea.md', text: aCard('Zeta'), filed: true, revised: true },
      ],
    },
  ],
  'cards.head': [
    {
      name: 'a number, which a card filed moves ahead',
      walk: ({ door }) => {
        const before = done(door.cards.head());
        filed(door, 'an-idea');
        const after = done(door.cards.head());
        return { number: typeof before === 'number', ahead: after > before };
      },
      says: { number: true, ahead: true },
    },
  ],
  'cards.read': [
    { name: 'no card is null', walk: ({ door }) => done(door.cards.read(nameOf('gone-idea'))), says: null },
    {
      name: 'what was filed',
      walk: ({ door }) => {
        filed(door, 'an-idea', aCard('Read me'));
        return done(door.cards.read(nameOf('an-idea')));
      },
      says: aCard('Read me'),
    },
  ],
  'cards.filedAt': [
    { name: 'no card is null', walk: ({ door }) => done(door.cards.filedAt(nameOf('gone-idea'))), says: null },
    {
      name: 'a time, the same across a write back',
      walk: ({ door }) => {
        filed(door, 'an-idea');
        const before = done(door.cards.filedAt(nameOf('an-idea')));
        done(door.cards.rewrite(nameOf('an-idea'), aCard('Rewritten')));
        return { time: typeof before === 'string', kept: done(door.cards.filedAt(nameOf('an-idea'))) === before };
      },
      says: { time: true, kept: true },
    },
  ],
  'cards.revision': [
    { name: 'no card is null', walk: ({ door }) => done(door.cards.revision(nameOf('gone-idea'))), says: null },
    {
      name: 'a number, which a write back moves ahead',
      walk: ({ door }) => {
        filed(door, 'an-idea');
        const before = done(door.cards.revision(nameOf('an-idea')));
        done(door.cards.rewrite(nameOf('an-idea'), aCard('Rewritten')));
        const after = done(door.cards.revision(nameOf('an-idea')));
        return { number: typeof before === 'number', ahead: before !== null && after !== null && after > before };
      },
      says: { number: true, ahead: true },
    },
  ],
  'cards.entryAt': [
    { name: 'an entry not there is null', walk: ({ door }) => done(door.cards.entryAt({ file: 'gone-idea.md' })), says: null },
    {
      name: "a card's entry is dated as its card is filed",
      walk: ({ door }) => {
        filed(door, 'an-idea');
        return done(door.cards.entryAt({ file: 'an-idea.md' })) === done(door.cards.filedAt(nameOf('an-idea')));
      },
      says: true,
    },
  ],
  'cards.entryText': [
    { name: 'an entry not there is null', walk: ({ door }) => done(door.cards.entryText({ file: 'gone-idea.md' })), says: null },
    {
      name: "a card's entry reads as its card's text",
      walk: ({ door }) => {
        filed(door, 'an-idea', aCard('Read me'));
        return done(door.cards.entryText({ file: 'an-idea.md' }));
      },
      says: aCard('Read me'),
    },
  ],
  'cards.add': [
    {
      name: 'filed at its name, named by the command that shows it',
      walk: ({ door }) => filed(door, 'an-idea'),
      says: 'nemia get card an-idea',
    },
    {
      name: 'REFUSED: a name taken is AlreadyExists, the first card kept',
      walk: ({ door }) => {
        filed(door, 'an-idea', aCard('First'));
        return { again: detailed(door.cards.add(nameOf('an-idea'), aCard('Second'))), text: done(door.cards.read(nameOf('an-idea'))) };
      },
      says: { again: { refused: 'AlreadyExists', details: { kind: 'Card', name: 'an-idea' } }, text: aCard('First') },
    },
    {
      name: "REFUSED: a name that is no card's is Invalid, nothing filed",
      walk: ({ door }) => ({
        made: ['../x', '.hidden', 'a/b', 'n'.repeat(CARD_NAME_MOST + 1)].map((name) => act(door.cards.add(nameOf(name), aCard('Out')))),
        list: listed(door),
      }),
      says: { made: [{ refused: 'Invalid' }, { refused: 'Invalid' }, { refused: 'Invalid' }, { refused: 'Invalid' }], list: [] },
    },
    {
      name: 'a name as long as a name may be is filed',
      walk: ({ door }) => {
        filed(door, 'n'.repeat(CARD_NAME_MOST));
        return listed(door);
      },
      says: [`${'n'.repeat(CARD_NAME_MOST)}.md`],
    },
    {
      name: 'REFUSED: a text that does not read as a card is Invalid, nothing filed',
      walk: ({ door }) => ({ made: act(door.cards.add(nameOf('an-idea'), '---\nworkflow: build\n\nNo end to it\n')), list: listed(door) }),
      says: { made: { refused: 'Invalid' }, list: [] },
    },
    {
      name: "REFUSED: a card breaking the model's Card — queued with no workflow, a run named twice in from: — is Invalid, nothing filed",
      walk: ({ door }) => ({
        made: [
          act(door.cards.add(nameOf('a-queued'), aCard('Queued', { queued: '2026-11-01T00:00:00.000Z' }))),
          act(door.cards.add(nameOf('a-from'), aCard('From', { from: '[r-one-a1b2, r-one-a1b2]' }))),
        ],
        list: listed(door),
      }),
      says: { made: [{ refused: 'Invalid' }, { refused: 'Invalid' }], list: [] },
    },
  ],
  'cards.rewrite': [
    {
      name: 'read back',
      walk: ({ door }) => {
        filed(door, 'an-idea');
        done(door.cards.rewrite(nameOf('an-idea'), aCard('After', { workflow: 'build' })));
        return done(door.cards.read(nameOf('an-idea')));
      },
      says: aCard('After', { workflow: 'build' }),
    },
    {
      name: 'REFUSED: no card is NotFound, and none is filed',
      walk: ({ door }) => ({ written: detailed(door.cards.rewrite(nameOf('gone-idea'), aCard('Anew'))), list: listed(door) }),
      says: { written: { refused: 'NotFound', details: { kind: 'Card', name: 'gone-idea' } }, list: [] },
    },
    {
      name: "REFUSED: a text breaking the model's Card is Invalid, the old text kept",
      walk: ({ door }) => {
        filed(door, 'an-idea', aCard('Before'));
        const written = act(door.cards.rewrite(nameOf('an-idea'), aCard('Queued', { queued: '2026-11-01T00:00:00.000Z' })));
        return { written, text: done(door.cards.read(nameOf('an-idea'))) };
      },
      says: { written: { refused: 'Invalid' }, text: aCard('Before') },
    },
  ],
  'cards.drop': [
    {
      name: 'true, then false, then read is null',
      walk: ({ door }) => {
        filed(door, 'an-idea');
        const name = nameOf('an-idea');
        return [done(door.cards.drop(name)), done(door.cards.drop(name)), done(door.cards.read(name))];
      },
      says: [true, false, null],
    },
  ],
  'cards.selected': [
    {
      name: 'every card where no selector and no namespace is given, none in an empty inbox',
      walk: ({ door }) => {
        const none = [...done(door.cards.selected([], undefined))];
        filed(door, 'a-1');
        return [none, [...done(door.cards.selected([], undefined))]];
      },
      says: [[], ['a-1']],
    },
    {
      name: 'each form of a selector keeps the cards its labels say, selectors OR, and a factory is a namespace',
      walk: ({ door }) => {
        filed(door, 'a-1', aCard('A', { labels: '{ team: core }' }));
        filed(door, 'b-2', aCard('B', { labels: '{ team: web }' }));
        filed(door, 'c-3', aCard('C', { labels: '{ team: core, tier: one }', factory: 'acme' }));
        const names = (selectors: Parameters<Door['cards']['selected']>[0], namespace?: string) =>
          [...done(door.cards.selected(selectors, namespace))].sort();
        return [
          names([[{ key: 'team', op: '=', value: 'core' }]]),
          names([[{ key: 'team', op: '!=', value: 'core' }]]),
          names([[{ key: 'team', op: 'in', values: ['web', 'core'] }]]),
          names([[{ key: 'team', op: 'notin', values: ['web'] }]]),
          names([[{ key: 'tier', op: 'exists' }]]),
          names([[{ key: 'team', op: '=', value: 'web' }], [{ key: 'tier', op: 'exists' }]]),
          names([], 'acme'),
          names([[{ key: 'team', op: '=', value: 'core' }]], 'default'),
        ];
      },
      says: [['a-1', 'c-3'], ['b-2'], ['a-1', 'b-2', 'c-3'], ['a-1', 'c-3'], ['c-3'], ['b-2', 'c-3'], ['c-3'], ['a-1']],
    },
    {
      name: 'a card dropped takes its labels with it, and a card written back is selected by its new ones',
      walk: ({ door }) => {
        filed(door, 'a-1', aCard('A', { labels: '{ team: core }' }));
        filed(door, 'b-2', aCard('B', { labels: '{ team: core }' }));
        done(door.cards.rewrite(nameOf('b-2'), aCard('B', { labels: '{ team: web }' })));
        done(door.cards.drop(nameOf('a-1')));
        const of = (value: string) => [...done(door.cards.selected([[{ key: 'team', op: '=', value }]], undefined))];
        return [of('core'), of('web')];
      },
      says: [[], ['b-2']],
    },
  ],
  'cards.where': [
    { name: 'the command that shows it', walk: ({ door }) => done(door.cards.where(nameOf('an-idea'))), says: 'nemia get card an-idea' },
  ],
  'tries.list': [
    { name: 'none with no try', walk: ({ door }) => done(door.tries.list()), says: {} },
    {
      name: 'each try written, by its card',
      walk: ({ door }) => {
        done(door.tries.put(nameOf('zeta-idea'), aTry('gone')));
        done(door.tries.put(nameOf('alpha-idea'), aTry('refused')));
        return [...done(door.tries.list()).keys()];
      },
      says: ['alpha-idea', 'zeta-idea'],
    },
  ],
  'tries.put': [
    {
      name: 'the latest of two is kept',
      walk: ({ door }) => {
        done(door.tries.put(nameOf('an-idea'), aTry('first')));
        done(door.tries.put(nameOf('an-idea'), aTry('second')));
        return done(door.tries.list());
      },
      says: { 'an-idea': aTry('second') },
    },
    {
      name: "REFUSED: a name that is no card's is Invalid, nothing written",
      walk: ({ door }) => ({ put: act(door.tries.put(nameOf('../x'), aTry('out'))), tries: done(door.tries.list()) }),
      says: { put: { refused: 'Invalid' }, tries: {} },
    },
    {
      name: 'REFUSED: a try missing `refused` is Invalid, nothing written',
      walk: ({ door }) => {
        const { refused: _, ...torn } = aTry('torn');
        return { put: act(door.tries.put(nameOf('an-idea'), torn as MissedStart)), tries: done(door.tries.list()) };
      },
      says: { put: { refused: 'Invalid' }, tries: {} },
    },
  ],
  'tries.drop': [
    {
      name: 'gone, and a try not there is no refusal',
      walk: ({ door }) => {
        done(door.tries.put(nameOf('an-idea'), aTry('first')));
        done(door.tries.drop(nameOf('an-idea')));
        done(door.tries.drop(nameOf('never-idea')));
        return done(door.tries.list());
      },
      says: {},
    },
  ],
};
