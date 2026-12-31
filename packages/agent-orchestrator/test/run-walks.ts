/**
 * The Run door's contract (`RunDoor`, `src/runs/runs.store.ts`), as walks (`door-walks.ts`): every method's rows, run on the files by
 * `run-store.test.ts` and on the memory stand-in by `src/runs/memory.store.test.ts`. A run made is read back with a person's files composed
 * onto it and written back with none; a record gone is not made again; whether a run is there, taken and called off; the stamps a pass
 * compares; an ask of each kind written once at its name, read, consumed and answered from; a hold, a refresh ask and a prune marker put
 * and taken back; a run's labels put whole and taken away by an empty map; words said before a step was filed kept each, in order; a
 * cancellation kept as first written; a run forgotten; the markers of what `nemia delete runs` forgets. And the write check: a
 * new run or one
 * written back that breaks an invariant of the model's `Run` is refused `Invalid` and nothing is written, and a new run at an id already
 * made is refused `Conflict`, the first left as it was, as is a second run from one card while the first holds its claim; a card node
 * releases that claim (`release`), and the next run from the card takes it over.
 *
 * Each row's ids are its own: the files side is one store for the whole file.
 */
import { Effect } from 'effect';
import type { DoorWalk } from './door-walks.ts';
import { act, acted, done, settled } from './door-walks.ts';
import type { RunDoorShape } from '../src/runs/runs.store.ts';
import { RunId } from '../src/record/record.model.ts';
import type { PersonRequest, Run } from '../src/record/record.ts';
import { LIFECYCLE_EVENTS, type Actor } from 'objects';
import { upgraded, type RunLine } from '../src/feed/index.ts';
import { STRAY_KEPT } from '../src/store-files/index.ts';
import type { StrayLook } from '../src/store-files/strays.store.ts';
import { runEventsDue, untold } from '../src/run-events/run-events.ts';

type Walk = DoorWalk<RunDoorShape>;
type Door = RunDoorShape;

const at = '2026-09-30T09:00:00.000Z';

/** Who acted, as the api hands each write its caller's actor: the person on a token, and an agent's session. */
const ON_LAPTOP: Actor = { kind: 'user', user: 'owner', token: 'laptop' };
const REVIEWER: Actor = { kind: 'agent', agent: 'reviewer', run: 'r-1', step: 'review' };
/** The name of a product no row is of, and what a state no file is in sums to. */
const NO_PRODUCT = 'w-products-never.1.0000000000000000';
const NO_FILES = { files: 0, bytes: 0 };
const idOf = (id: string) => RunId.read(id) satisfies RunId;

/** A repository run's record as the tick writes one today, naming no frozen steps: the tests that read steps keep them themselves. */
export const aRun = (id: string) =>
  ({
    id,
    repo: '/repo',
    workspace: '/repo',
    baseRef: 'abc123',
    branch: 'main',
    isolate: true,
    brief: 'add a flag',
    workflowDir: '/repo/workflows/dev',
    steps: { implement: { taskId: `${id}-implement`, workspace: '/w/implement', branch: `wf/${id}/implement` }, review: { taskId: null } },
    createdAt: '2026-09-01T00:00:00.000Z',
  }) satisfies Run;

/** A run made through the door under `id`. */
const made = (door: Door, id: string) => {
  const run = aRun(id);
  act(door.runs.create(run));
  return run satisfies Run;
};

/** A run made under `id` that holds one duty of its setup and one of its teardown, neither asked. */
const madeOwing = (door: Door, id: string) =>
  act(
    door.runs.create({
      ...aRun(id),
      duties: (['setup', 'teardown'] as const).map((phase) => ({
        name: phase === 'setup' ? 'space' : 'space-gone',
        phase,
        required: true,
        program: 'spaces',
        held: true,
        mark: 'idle',
        tries: 0,
        askedAt: null,
        answer: null,
      })),
    }),
  );

/** The first asking of a duty answered by the program that holds it. */
const SPACES = { writer: { person: false, holds: true }, tried: 1 } as const;

/** Each duty of `id` as the door reads it: its name, its mark and how often it was asked. */
const dutiesRead = (door: Door, id: string) => done(door.duties.of(idOf(id))).map(({ name, mark, tries }) => [name, mark, tries]);

/** What a read of `id` answers: its brief, or the refusal's kind. */
const briefOf = (door: Door, id: string) => {
  const read = act(door.runs.read(idOf(id)));
  return ('refused' in read ? read : read.brief) satisfies unknown;
};

/** A run whose implement step's second try ran under a task no filing names. */
const misnamed = (id: string) => {
  const run = aRun(id);
  return {
    ...run,
    steps: { ...run.steps, implement: { ...run.steps.implement, taskId: 't-1', tries: [{ taskId: `${id}-implement`, cause: 'fresh' }] } },
  } satisfies Run;
};

/** A run under `id` started out of the inbox's card `card`. */
const fromCard = (id: string, card: string) => ({ ...aRun(id), from: { inbox: card } }) satisfies Run;

/** A run under `id` that the node `node` of the run `parent` started. */
const startedAt = (id: string, parent: string, node: string, part?: string) =>
  ({ ...aRun(id), startedBy: { run: parent, node, ...(part === undefined ? {} : { part }) } }) satisfies Run;

/** A run that waits on itself. */
const selfWaiting = (id: string) => ({ ...aRun(id), after: [id] }) satisfies Run;

/** One ask of each kind a person writes, and its key's number. */
const ASKS: Array<{ asked: PersonRequest; n: number }> = [
  { asked: { kind: 'retry', of: 'try', ask: { step: 'implement', try: 2, mode: 'fresh', message: 'again', at } }, n: 2 },
  { asked: { kind: 'retry', of: 'round', ask: { step: 'review', round: 3, at } }, n: 3 },
  { asked: { kind: 'approve', of: 'gate', ask: { step: 'implement', try: 1, at, message: 'yes' } }, n: 1 },
  { asked: { kind: 'approve', of: 'loop', ask: { step: 'review', try: 1, at, message: 'good enough' } }, n: 1 },
  {
    asked: {
      kind: 'refresh',
      of: 'base',
      ask: { step: 'review', round: 2, at, merge: { target: 'implement', try: 3, onto: 'main', sha: 'a'.repeat(40) } },
    },
    n: 3,
  },
];
const stepOf = (asked: PersonRequest) => (asked.of === 'base' ? asked.ask.merge.target : asked.ask.step);

const READ: Walk[] = [
  {
    name: 'a run made is read back with the hold, the approval with the caps it sets, and the cancellation beside it composed onto it',
    walk: ({ door }) => {
      made(door, 'w-read');
      const hold = act(door.holds.put(idOf('w-read'), ['other-run'], {}));
      const ask = { step: 'implement', try: 1, at, message: 'yes', budgets: { review: 4 } };
      act(door.asks.write(idOf('w-read'), { kind: 'approve', of: 'gate', ask }));
      const cancelledAt = act(door.runs.cancel(idOf('w-read')));
      const read = act(door.runs.read(idOf('w-read'))) as Run;
      return {
        brief: read.brief,
        hold: read.hold?.until,
        held: read.hold?.at === (hold as { at: string }).at,
        approvals: read.approvals,
        cancelled: read.cancelledAt === cancelledAt,
      };
    },
    says: {
      brief: 'add a flag',
      hold: ['other-run'],
      held: true,
      approvals: [{ step: 'implement', try: 1, at, message: 'yes', budgets: { review: 4 } }],
      cancelled: true,
    },
  },
  { name: 'an id never made is refused as missing', walk: ({ door }) => briefOf(door, 'w-never-made'), says: { refused: 'NotFound' } },
];

const CREATE: Walk[] = [
  {
    name: 'REFUSED: a new run whose try ran under a task no filing names is not made (triesNamed)',
    walk: ({ door }) => [act(door.runs.create(misnamed('w-misnamed'))), act(door.runs.exists(idOf('w-misnamed')))],
    says: [{ refused: 'Invalid' }, false],
  },
  {
    name: 'REFUSED: a new run that waits on itself is not made (afterOthers)',
    walk: ({ door }) => [act(door.runs.create(selfWaiting('w-self'))), act(door.runs.exists(idOf('w-self')))],
    says: [{ refused: 'Invalid' }, false],
  },
  {
    name: 'REFUSED: a new run under an id outside the pattern runId mints is not made (RunId.OnCreate)',
    walk: ({ door }) => [act(door.runs.create(aRun('W_Upper'))), act(door.runs.exists(idOf('W_Upper')))],
    says: [{ refused: 'Invalid' }, false],
  },
  {
    name: 'REFUSED: a new run at an id already made conflicts, and the first stays as it was',
    walk: ({ door }) => {
      made(door, 'w-twice');
      const again = act(door.runs.create({ ...aRun('w-twice'), brief: 'another' }));
      return [again, briefOf(door, 'w-twice')];
    },
    says: [{ refused: 'AlreadyExists' }, 'add a flag'],
  },
  {
    name: 'REFUSED: a second run from one card is a Conflict, the first kept, nothing left under the second id',
    walk: ({ door }) => {
      act(door.runs.create(fromCard('w-card-first', 'w-card-twice')));
      const again = act(door.runs.create(fromCard('w-card-second', 'w-card-twice')));
      return [again, briefOf(door, 'w-card-first'), act(door.runs.taken(idOf('w-card-second')))];
    },
    says: [{ refused: 'AlreadyExists' }, 'add a flag', false],
  },
  {
    name: 'a card whose run was forgotten starts again',
    walk: ({ door }) => {
      act(door.runs.create(fromCard('w-card-gone', 'w-card-again')));
      act(door.runs.forget(idOf('w-card-gone')));
      return [act(door.runs.create(fromCard('w-card-anew', 'w-card-again'))), briefOf(door, 'w-card-anew')];
    },
    says: [undefined, 'add a flag'],
  },
  {
    name: 'REFUSED: a second run from one node of a run is a Conflict, the first kept, nothing left under the second id',
    walk: ({ door }) => {
      act(door.runs.create(startedAt('w-child-first', 'w-parent', 'next')));
      const again = act(door.runs.create(startedAt('w-child-second', 'w-parent', 'next')));
      return [again, briefOf(door, 'w-child-first'), act(door.runs.taken(idOf('w-child-second')))];
    },
    says: [{ refused: 'AlreadyExists' }, 'add a flag', false],
  },
  {
    name: 'a node whose run was forgotten starts again, and another node of the same run is its own',
    walk: ({ door }) => {
      act(door.runs.create(startedAt('w-child-gone', 'w-parent-b', 'next')));
      act(door.runs.forget(idOf('w-child-gone')));
      return [
        act(door.runs.create(startedAt('w-child-anew', 'w-parent-b', 'next'))),
        act(door.runs.create(startedAt('w-child-other', 'w-parent-b', 'other'))),
      ];
    },
    says: [undefined, undefined],
  },
  {
    name: 'REFUSED: a second run for one part of a node is a Conflict, while another part of the node is its own',
    walk: ({ door }) => {
      act(door.runs.create(startedAt('w-part-first', 'w-parent-c', 'cut', 'one')));
      return [
        act(door.runs.create(startedAt('w-part-again', 'w-parent-c', 'cut', 'one'))),
        act(door.runs.create(startedAt('w-part-other', 'w-parent-c', 'cut', 'two'))),
        act(door.runs.create(startedAt('w-part-bare', 'w-parent-c', 'cut'))),
      ];
    },
    says: [{ refused: 'AlreadyExists' }, undefined, undefined],
  },
  {
    name: 'forgetting the run of one part frees its claim only: that part starts again, the other stays held',
    walk: ({ door }) => {
      act(door.runs.create(startedAt('w-part-a', 'w-parent-d', 'cut', 'one')));
      act(door.runs.create(startedAt('w-part-b', 'w-parent-d', 'cut', 'two')));
      act(door.runs.forget(idOf('w-part-a')));
      return [
        act(door.runs.create(startedAt('w-part-a2', 'w-parent-d', 'cut', 'one'))),
        act(door.runs.create(startedAt('w-part-b2', 'w-parent-d', 'cut', 'two'))),
      ];
    },
    says: [undefined, { refused: 'AlreadyExists' }],
  },
];

const REWRITE: Walk[] = [
  {
    name: 'a record removed is not written back: rewrite answers false and makes no record',
    walk: ({ door }) => {
      const run = made(door, 'w-gone');
      act(door.runs.forget(idOf(run.id)));
      return [act(door.runs.rewrite(run)), act(door.runs.exists(idOf(run.id)))];
    },
    says: [false, false],
  },
  {
    name: 'a settle of a run forgotten answers false and writes nothing back',
    walk: ({ door }) => {
      const run = made(door, 'w-settle-gone');
      act(door.runs.forget(idOf(run.id)));
      return [act(door.runs.settle(run, { write: true, asks: [], rounds: [] })), act(door.runs.exists(idOf(run.id)))];
    },
    says: [false, false],
  },
  {
    name: 'a settle that writes the record sets aside, with it, an approval its record spent and keeps the answer of a retry',
    walk: ({ door }) => {
      const run = made(door, 'w-settle');
      act(door.asks.write(idOf(run.id), { kind: 'approve', of: 'gate', ask: { step: 'implement', try: 1, at } }));
      act(door.asks.write(idOf(run.id), ASKS[0].asked));
      const { asks, rounds } = done(door.asks.read(idOf(run.id)));
      const tried = {
        ...run,
        steps: {
          ...run.steps,
          implement: {
            ...run.steps.implement,
            tries: [{ taskId: `${run.id}-implement`, cause: 'fresh' as const }],
            taskId: `${run.id}-implement-try2`,
          },
        },
      };
      const settled = act(door.runs.settle(tried, { write: true, asks, rounds }));
      const read = act(door.runs.read(idOf(run.id))) as Run;
      const left = done(door.asks.read(idOf(run.id)));
      const answers = (act(door.asks.answers(idOf(run.id))) as Array<{ message?: string }>).map((a) => a.message);
      return [settled, read.steps.implement?.tries?.length, left.asks.length, read.approvals, answers];
    },
    says: [true, 1, 0, undefined, ['again']],
  },
  {
    name: "a run written back carries none of a person's files composed onto it, and reads back with them still",
    walk: ({ door }) => {
      const run = made(door, 'w-one-writer');
      act(door.holds.put(idOf(run.id), ['other-run'], {}));
      act(door.runs.prune(idOf(run.id), { at, worktrees: [] }));
      act(door.labels.put(idOf(run.id), { team: 'core' }));
      const read = act(door.runs.read(idOf(run.id))) as Run;
      act(door.runs.rewrite({ ...read, brief: 'changed' }));
      act(door.holds.lift(idOf(run.id), read.hold!.at));
      act(door.runs.prune(idOf(run.id), undefined));
      act(door.labels.put(idOf(run.id), {}));
      const again = act(door.runs.read(idOf(run.id))) as Run;
      return { brief: again.brief, hold: again.hold, pruned: again.pruned, labels: again.labels };
    },
    says: { brief: 'changed', hold: undefined, pruned: undefined, labels: undefined },
  },
  {
    name: 'REFUSED: a run written back whose try ran under a task no filing names is not written, and the record is left as it was',
    walk: ({ door }) => {
      made(door, 'w-rewrite-misnamed');
      const refused = act(door.runs.rewrite({ ...misnamed('w-rewrite-misnamed'), brief: 'broken' }));
      return [refused, briefOf(door, 'w-rewrite-misnamed')];
    },
    says: [{ refused: 'Invalid' }, 'add a flag'],
  },
];

const RUNS: Record<string, Walk[]> = {
  'runs.read': READ,
  'runs.page': [
    {
      name: 'the runs made are read by id a page at a time, each page saying where the next starts, and a limit of none is refused',
      walk: ({ door }) => {
        const ids = ['w-page-a', 'w-page-b', 'w-page-c'];
        for (const id of ids) made(door, id);
        const first = act(door.runs.page({ where: { among: ids }, limit: 2 }));
        const rest = act(door.runs.page({ where: { among: ids }, after: 'w-page-b' }));
        return [first, rest]
          .map((page) => ('refused' in page ? page : [page.items.map((r) => r.id), page.next ?? null]))
          .concat([act(door.runs.page({ limit: 0 })) as { refused: string }]);
      },
      says: [[['w-page-a', 'w-page-b'], 'w-page-b'], [['w-page-c'], null], { refused: 'Invalid' }],
    },
  ],
  'runs.refs': [
    {
      name: 'a run is read by its columns alone, narrowed by the run that started it',
      walk: ({ door }) => {
        made(door, 'w-refs-a');
        act(door.runs.create({ ...aRun('w-refs-b'), startedBy: { run: 'w-refs-a', node: 'ship' } }));
        const page = act(door.runs.refs({ where: { parent: 'w-refs-a' } }));
        return 'refused' in page ? page : page.items.map((r) => [r.id, r.startedBy ?? null]);
      },
      says: [['w-refs-b', { run: 'w-refs-a', node: 'ship' }]],
    },
  ],
  'runs.count': [
    {
      name: 'the runs a filter keeps are counted',
      walk: ({ door }) => {
        made(door, 'w-count-a');
        return act(door.runs.count({ among: ['w-count-a', 'w-count-none'] }));
      },
      says: 1,
    },
  ],
  'runs.find': [
    {
      name: 'a run made is found, and an id never made is not',
      walk: ({ door }) => {
        made(door, 'w-find');
        return [(act(door.runs.find(idOf('w-find'))) as Run | undefined)?.brief, act(door.runs.find(idOf('w-find-never')))];
      },
      says: ['add a flag', undefined],
    },
  ],
  'runs.create': CREATE,
  'runs.rewrite': REWRITE,
  'events.tell': [
    {
      name: "a run's event is told once, its line on the feed with what is remembered of it, and the run's row does not move",
      walk: ({ door }) => {
        const id = idOf(made(door, 'w-events').id);
        const stamp = () => done(door.runs.stamp(id));
        const before = stamp();
        const fact = { key: 'RunStarted', event: 'RunStarted', standing: false };
        const tell = () =>
          done(
            door.events.tell(id, (told) => {
              const due = runEventsDue(LIFECYCLE_EVENTS.v1, told, [fact]);
              return {
                told: due.told,
                lines: due.write.map(
                  () => upgraded({ at, run: id, word: 'run started', reason: 'RunStarted', lifecycle: 'v1' }) as RunLine,
                ),
              };
            }),
          );
        return [tell()?.lines.length, tell(), stamp() === before];
      },
      says: [1, null, true],
    },
    {
      name: 'a run with no row is told nothing',
      walk: ({ door }) => done(door.events.tell(idOf('w-events-none'), (told) => ({ told: told ?? untold(), lines: [] }))),
      says: null,
    },
  ],
  'duties.of': [
    {
      name: 'the duties a run was made with are read, none asked',
      walk: ({ door }) => {
        madeOwing(door, 'w-duties');
        return dutiesRead(door, 'w-duties');
      },
      says: [
        ['space', 'idle', 0],
        ['space-gone', 'idle', 0],
      ],
    },
  ],
  'duties.ask': [
    {
      name: "a phase's duties are asked once, the other phase's left, and none where the run moved since the stamp",
      walk: ({ door }) => {
        madeOwing(door, 'w-duties-ask');
        const stale = done(door.duties.ask(idOf('w-duties-ask'), 'teardown', null, 'before'));
        done(door.duties.ask(idOf('w-duties-ask'), 'setup', null));
        done(door.duties.ask(idOf('w-duties-ask'), 'setup', null));
        return [stale, dutiesRead(door, 'w-duties-ask')];
      },
      says: [
        null,
        [
          ['space', 'asked', 1],
          ['space-gone', 'idle', 0],
        ],
      ],
    },
  ],
  'duties.answer': [
    {
      name: 'a duty answered True is done, and a later Unknown leaves it so',
      walk: ({ door }) => {
        madeOwing(door, 'w-duties-answer');
        done(door.duties.ask(idOf('w-duties-answer'), 'setup', null));
        for (const status of ['True', 'Unknown'] as const)
          done(door.duties.answer(idOf('w-duties-answer'), 'space', SPACES, { status, message: status, at, by: 'spaces' }));
        return dutiesRead(door, 'w-duties-answer');
      },
      says: [
        ['space', 'done', 1],
        ['space-gone', 'idle', 0],
      ],
    },
  ],
  'duties.reopen': [
    {
      name: 'an answer to the asking before is refused where it is written, once the duty is reopened and once it is asked again',
      walk: ({ door }) => {
        const id = idOf('w-duties-stale');
        madeOwing(door, 'w-duties-stale');
        const answer = () => done(door.duties.answer(id, 'space', SPACES, { status: 'True', message: 'ready', at, by: 'spaces' })).refusal;
        done(door.duties.ask(id, 'setup', null));
        done(door.duties.reopen(id));
        const reopened = answer();
        done(door.duties.ask(id, 'setup', null));
        return [reopened, answer(), dutiesRead(door, 'w-duties-stale')];
      },
      says: [
        'NotAsked',
        'OtherTry',
        [
          ['space', 'asked', 2],
          ['space-gone', 'idle', 0],
        ],
      ],
    },
    {
      name: 'a duty asked is to be asked anew, how often it was asked kept',
      walk: ({ door }) => {
        madeOwing(door, 'w-duties-reopen');
        done(door.duties.ask(idOf('w-duties-reopen'), 'teardown', null));
        done(door.duties.reopen(idOf('w-duties-reopen')));
        return dutiesRead(door, 'w-duties-reopen');
      },
      says: [
        ['space', 'idle', 0],
        ['space-gone', 'idle', 1],
      ],
    },
  ],
  'asks.route': [
    {
      name: 'a route written twice reads as the second, and no settle spends it',
      walk: ({ door }) => {
        const run = made(door, 'w-route');
        act(door.asks.route(idOf(run.id), 'implement', 1, { route: 'first', at }));
        const where = done(door.asks.route(idOf(run.id), 'implement', 1, { route: 'second', at }));
        const read = act(door.runs.read(idOf(run.id))) as Run;
        act(door.runs.settle(read, { write: true, asks: [], rounds: [] }));
        const after = act(door.runs.read(idOf(run.id))) as Run;
        return [where.startsWith('runs/w-route/asks/'), read.steps.implement?.route?.route, after.steps.implement?.route?.route];
      },
      says: [true, 'second', 'second'],
    },
  ],
  'asks.condition': [
    {
      name: "a condition written again reads as the second on the step's try, and keeps when its status last changed while the status stands",
      walk: ({ door }) => {
        const run = made(door, 'w-condition');
        const first = { step: 'implement', name: 'ci', try: 1, status: 'True' as const, message: 'one', at, by: null };
        act(door.asks.condition(idOf(run.id), first));
        const again = act(door.asks.condition(idOf(run.id), { ...first, message: 'two', at: `${at}1` })) as { transitionedAt: string };
        const read = act(door.runs.read(idOf(run.id))) as Run;
        const kept = read.steps.implement?.conditions?.ci;
        return [kept?.message, kept?.status, again.transitionedAt === at];
      },
      says: ['two', 'True', true],
    },
  ],
  'runs.stamps': [
    {
      name: "an ask moves its run's stamp, and another run's stands",
      walk: ({ door }) => {
        made(door, 'w-stamp');
        made(door, 'w-stamp-other');
        const before = act(door.runs.stamps()) as Map<string, string>;
        act(door.asks.write(idOf('w-stamp'), ASKS[0].asked));
        const after = act(door.runs.stamps()) as Map<string, string>;
        return [
          Boolean(before.get('w-stamp')),
          before.get('w-stamp') === after.get('w-stamp'),
          before.get('w-stamp-other') === after.get('w-stamp-other'),
        ];
      },
      says: [true, false, true],
    },
  ],
  'runs.fromCards': [
    {
      name: 'the run a card was started from is found by its claim, and a card nothing was started from has none',
      walk: ({ door }) => {
        act(door.runs.create(fromCard('w-from-card', 'w-card-started')));
        const found = act(door.runs.fromCards(['w-card-started', 'w-card-unstarted'])) as Run[];
        return found.map((run) => run.id);
      },
      says: ['w-from-card'],
    },
  ],
  'runs.release': [
    {
      name: "a card's claim is released once by the run that holds it, and a start from the card then takes it over; a second start while it is held is refused",
      walk: ({ door }) => {
        act(door.runs.create(fromCard('w-sent-1', 'w-card-sent')));
        const refusedWhileHeld = act(door.runs.create(fromCard('w-sent-2', 'w-card-sent')));
        const first = act(door.runs.release(idOf('w-sent-1')));
        const again = act(door.runs.release(idOf('w-sent-1')));
        const released = (act(door.runs.claims()) as ReadonlyMap<string, unknown>).get('w-card-sent');
        act(door.runs.create(fromCard('w-sent-2', 'w-card-sent')));
        const taken = (act(door.runs.claims()) as ReadonlyMap<string, unknown>).get('w-card-sent');
        return [refusedWhileHeld, first, again, released, taken];
      },
      says: [{ refused: 'AlreadyExists' }, true, false, { run: 'w-sent-1', released: true }, { run: 'w-sent-2', released: false }],
    },
    {
      name: 'forgetting the run a claim names removes the claim, and forgetting an earlier run that sent the card back leaves it',
      walk: ({ door }) => {
        act(door.runs.create(fromCard('w-gone-1', 'w-card-gone')));
        act(door.runs.release(idOf('w-gone-1')));
        act(door.runs.create(fromCard('w-gone-2', 'w-card-gone')));
        act(door.runs.forget(idOf('w-gone-1')));
        const kept = (act(door.runs.claims()) as ReadonlyMap<string, { run: string }>).get('w-card-gone')?.run;
        act(door.runs.forget(idOf('w-gone-2')));
        return [kept, (act(door.runs.claims()) as ReadonlyMap<string, unknown>).has('w-card-gone')];
      },
      says: ['w-gone-2', false],
    },
  ],
  'runs.claims': [
    {
      name: 'every card a run was started from has its claim, naming the run, unreleased; a card nothing was started from has none',
      walk: ({ door }) => {
        act(door.runs.create(fromCard('w-claims-run', 'w-claims-card')));
        const claims = act(door.runs.claims()) as ReadonlyMap<string, unknown>;
        return [claims.get('w-claims-card'), claims.has('w-claims-none')];
      },
      says: [{ run: 'w-claims-run', released: false }, false],
    },
  ],
  'runs.opened': [
    {
      name: 'a run made is open, and a run forgotten is not',
      walk: ({ door }) => {
        made(door, 'w-open');
        const made1 = act(door.runs.opened()) as string[];
        act(door.runs.forget(idOf('w-open')));
        const after = act(door.runs.opened()) as string[];
        return [made1.includes('w-open'), after.includes('w-open')];
      },
      says: [true, false],
    },
  ],
  'runs.finished': [
    {
      name: 'a run made, its status never observed, is not finished, open as it is',
      walk: ({ door }) => {
        made(door, 'w-finished-unseen');
        const open = (act(door.runs.opened()) as string[]).includes('w-finished-unseen');
        return [open, (act(door.runs.finished()) as string[]).includes('w-finished-unseen')];
      },
      says: [true, false],
    },
  ],
  'runs.close': [
    {
      name: 'a run closed at the stamp it was read at is no longer open',
      walk: ({ door }) => {
        made(door, 'w-close');
        const stamp = act(door.runs.stamp(idOf('w-close'))) as string;
        const closed = act(door.runs.close(idOf('w-close'), stamp));
        return [closed, (act(door.runs.opened()) as string[]).includes('w-close')];
      },
      says: [true, false],
    },
    {
      name: 'a write that names the run after its stamp was read keeps it open, and a write after it is closed opens it again',
      walk: ({ door }) => {
        made(door, 'w-close-raced');
        const stamp = act(door.runs.stamp(idOf('w-close-raced'))) as string;
        act(door.runs.cancel(idOf('w-close-raced')));
        const closed = act(door.runs.close(idOf('w-close-raced'), stamp));
        const kept = (act(door.runs.opened()) as string[]).includes('w-close-raced');
        act(door.runs.close(idOf('w-close-raced'), act(door.runs.stamp(idOf('w-close-raced'))) as string));
        const shut = !(act(door.runs.opened()) as string[]).includes('w-close-raced');
        act(door.runs.rewrite(act(door.runs.read(idOf('w-close-raced'))) as Run));
        const back = (act(door.runs.opened()) as string[]).includes('w-close-raced');
        return [closed, kept, shut, back];
      },
      says: [false, true, true, true],
    },
  ],
  'runs.stamp': [
    {
      name: "a run's stamp is the one the stamps hold, and a run never made has none",
      walk: ({ door }) => {
        made(door, 'w-stamp-one');
        const stamps = act(door.runs.stamps()) as Map<string, string>;
        return [act(door.runs.stamp(idOf('w-stamp-one'))) === stamps.get('w-stamp-one'), act(door.runs.stamp(idOf('w-stamp-never')))];
      },
      says: [true, undefined],
    },
  ],
  'runs.exists': [
    {
      name: 'a run exists once made and not once forgotten, and an id never made does not',
      walk: ({ door }) => {
        const before = act(door.runs.exists(idOf('w-exists')));
        made(door, 'w-exists');
        const there = act(door.runs.exists(idOf('w-exists')));
        act(door.runs.forget(idOf('w-exists')));
        return [before, there, act(door.runs.exists(idOf('w-exists')))];
      },
      says: [false, true, false],
    },
  ],
  'runs.taken': [
    {
      name: 'an id is taken by a record or a forgetting marker alone, and free with neither',
      walk: ({ door }) => {
        made(door, 'w-taken');
        act(door.forgetting.write(idOf('w-taken-held'), []));
        return ['w-taken', 'w-taken-held', 'w-taken-free'].map((id) => act(door.runs.taken(idOf(id))));
      },
      says: [true, true, false],
    },
  ],
  'runs.calledOff': [
    {
      name: 'a plain run is not called off; a cancelled, a held and a pruned one is',
      walk: ({ door }) => {
        for (const id of ['w-off-plain', 'w-off-cancelled', 'w-off-held', 'w-off-pruned']) made(door, id);
        act(door.runs.cancel(idOf('w-off-cancelled')));
        act(door.holds.put(idOf('w-off-held'), ['x'], {}));
        act(door.runs.prune(idOf('w-off-pruned'), { at, worktrees: [] }));
        return ['w-off-plain', 'w-off-cancelled', 'w-off-held', 'w-off-pruned'].map((id) => act(door.runs.calledOff(idOf(id))));
      },
      says: [false, true, true, true],
    },
  ],
  'runs.cancel': [
    {
      name: 'a run cancelled twice keeps the first time, and is read with it',
      walk: ({ door }) => {
        made(door, 'w-cancel');
        const first = act(door.runs.cancel(idOf('w-cancel')));
        return [act(door.runs.cancel(idOf('w-cancel'))) === first, (act(door.runs.read(idOf('w-cancel'))) as Run).cancelledAt === first];
      },
      says: [true, true],
    },
    {
      name: "a run cancelled by an actor keeps the first cancellation's actor with its time, and one cancelled with none reads with none",
      walk: ({ door }) => {
        made(door, 'w-cancel-by');
        made(door, 'w-cancel-none');
        const first = act(door.runs.cancel(idOf('w-cancel-by'), ON_LAPTOP));
        const again = act(door.runs.cancel(idOf('w-cancel-by'), REVIEWER));
        act(door.runs.cancel(idOf('w-cancel-none')));
        const read = act(door.runs.read(idOf('w-cancel-by'))) as Run;
        const none = act(door.runs.read(idOf('w-cancel-none'))) as Run;
        return [again === first, read.cancelledAt === first, read.cancelledBy, 'cancelledBy' in none, Boolean(none.cancelledAt)];
      },
      says: [true, true, ON_LAPTOP, false, true],
    },
  ],
  'runs.forget': [
    {
      name: 'a run forgotten loses its record, its asks and every marker, in key order, another run keeps its own, and a second forget removes nothing',
      walk: ({ door }) => {
        for (const id of ['w-forget', 'w-forget-other']) {
          made(door, id);
          act(door.holds.put(idOf(id), ['x'], {}));
          act(door.runs.cancel(idOf(id)));
          act(door.asks.write(idOf(id), { kind: 'approve', of: 'gate', ask: { step: 'implement', try: 1, at } }));
          act(door.runs.prune(idOf(id), { at, worktrees: [] }));
          act(door.refresh.put(idOf(id)));
          act(door.labels.put(idOf(id), { team: 'core' }));
          act(door.said.put(idOf(id), 'implement', 'Widen the scope.'));
        }
        const removed = act(door.runs.forget(idOf('w-forget')));
        const kept = act(door.runs.read(idOf('w-forget-other'))) as Run;
        return {
          removed,
          taken: act(door.runs.taken(idOf('w-forget'))),
          kept: Boolean(kept.cancelledAt && kept.pruned && kept.hold && kept.labels && kept.approvals && kept.saidBefore),
          again: act(door.runs.forget(idOf('w-forget'))),
        };
      },
      says: {
        removed: [
          'runs/w-forget',
          'runs/w-forget/asks/approve-implement-1',
          'runs/w-forget/cancelled',
          'runs/w-forget/hold',
          'runs/w-forget/labels',
          'runs/w-forget/pruned',
          'runs/w-forget/refresh',
          'runs/w-forget/said/1',
        ],
        taken: false,
        kept: true,
        again: [],
      },
    },
    {
      name: 'a run from a card forgotten takes its claim of the card with it',
      walk: ({ door }) => {
        act(door.runs.create(fromCard('w-forget-card', 'w-claimed')));
        return act(door.runs.forget(idOf('w-forget-card')));
      },
      says: ['runs/w-forget-card', 'cards/w-claimed/claim'],
    },
  ],
  'runs.ids': [
    {
      name: 'the id of every run made, sorted',
      walk: ({ door }) => {
        made(door, 'w-ids-b');
        made(door, 'w-ids-a');
        return (act(door.runs.ids()) as string[]).filter((id) => id.startsWith('w-ids-'));
      },
      says: ['w-ids-a', 'w-ids-b'],
    },
  ],
  'runs.filesAt': [
    {
      name: 'a run that handed on no file has no files directory',
      walk: ({ door }) => (made(door, 'w-files'), act(door.runs.filesAt(idOf('w-files')))),
      says: undefined,
    },
  ],
  'runs.ended': [
    {
      name: 'a run made and not ended is no ended run',
      walk: ({ door }) => (made(door, 'w-ended-not'), act(door.runs.ended(['w-ended-not', 'w-ended-never']))),
      says: [],
    },
  ],
  'runs.teardownDue': [
    {
      name: 'a run made and not ended is due for no teardown',
      walk: ({ door }) => {
        made(door, 'w-due-not');
        return (act(door.runs.teardownDue(Number.MAX_SAFE_INTEGER, 1000)) as readonly { id: string }[]).some(
          (row) => row.id === 'w-due-not',
        );
      },
      says: false,
    },
  ],
  'runs.looked': [
    {
      name: 'what was found of a run is written at the stamp it was judged at, and not at one it has moved from',
      walk: ({ door }) => {
        made(door, 'w-looked');
        const stamp = act(door.runs.stamp(idOf('w-looked'))) as string;
        const found = { state: 'kept', reason: 'Held', at: at, message: null } as const;
        const look = () => act(door.runs.looked([{ id: 'w-looked', stamp, found, again: 1 }]));
        const first = look();
        act(door.runs.prune(idOf('w-looked'), { at, worktrees: [] }));
        return [first, look()];
      },
      says: [['w-looked'], []],
    },
  ],
  'runs.unsaved': [
    {
      name: 'a run found to hold unsaved work is counted with its bytes',
      walk: ({ door }) => {
        const count = () => act(door.runs.unsaved()) as { runs: number; bytes: number };
        const before = count();
        made(door, 'w-unsaved');
        const stamp = act(door.runs.stamp(idOf('w-unsaved'))) as string;
        const found = { state: 'kept', reason: 'Unsaved', at, message: null, bytes: 7 } as const;
        act(door.runs.looked([{ id: 'w-unsaved', stamp, found, again: 1 }]));
        const after = count();
        return [after.runs - before.runs, after.bytes - before.bytes];
      },
      says: [1, 7],
    },
  ],
  'runs.keepBeside': [
    {
      name: 'a folder never there keeps nothing',
      walk: ({ door }) => {
        made(door, 'w-beside');
        return (act(door.runs.keepBeside(idOf('w-beside'), '/w/never-there', at)) as { entries: number }).entries;
      },
      says: 0,
    },
  ],
  'runs.keptBeside': [
    {
      name: 'a run nothing was moved for keeps nothing beside',
      walk: ({ door }) => (made(door, 'w-kept'), act(door.runs.keptBeside(idOf('w-kept')))),
      says: undefined,
    },
  ],
  'runs.followed': [
    {
      name: 'a run another in flight was started after is followed, and that one is not',
      walk: ({ door }) => {
        made(door, 'w-led');
        act(door.runs.create({ ...aRun('w-following'), after: ['w-led'] }));
        const followed = act(door.runs.followed()) as readonly string[];
        return [followed.includes('w-led'), followed.includes('w-following')];
      },
      says: [true, false],
    },
  ],
  'runs.pastDays': [
    {
      name: 'a factory whose runs have not ended has none past its days',
      walk: ({ door }) => {
        const all = Number.MAX_SAFE_INTEGER;
        return act(door.runs.pastDays({ factory: 'w-none', succeededBefore: all, failedBefore: all, transcriptsBefore: all }));
      },
      says: { runs: 0, bytes: 0 },
    },
  ],
  'runs.announced': [
    {
      name: 'a run whose folder was announced to go is counted, by what it takes and when it goes',
      walk: ({ door }) => {
        const count = () => act(door.runs.announced()) as { runs: number; bytes: number; first: string | null };
        const before = count();
        made(door, 'w-announced');
        const stamp = act(door.runs.stamp(idOf('w-announced'))) as string;
        const found = { state: 'waiting', reason: 'NotDue', at, message: null, bytes: 7, announced: at, dueAt: at } as const;
        act(door.runs.looked([{ id: 'w-announced', stamp, found, again: 1 }]));
        const after = count();
        return [after.runs - before.runs, after.bytes - before.bytes, after.first];
      },
      says: [1, 7, at],
    },
    {
      name: 'a run announced and then held, which has no day any more, is not',
      walk: ({ door }) => {
        const before = act(door.runs.announced()) as { runs: number };
        made(door, 'w-announced-held');
        const stamp = act(door.runs.stamp(idOf('w-announced-held'))) as string;
        const found = { state: 'kept', reason: 'Held', at, message: null, bytes: 7, announced: at } as const;
        act(door.runs.looked([{ id: 'w-announced-held', stamp, found, again: 1 }]));
        return (act(door.runs.announced()) as { runs: number }).runs - before.runs;
      },
      says: 0,
    },
  ],
  'runs.letGo': [
    {
      name: 'marked at the stamp it was judged at, and not at one it has moved from',
      walk: ({ door }) => {
        made(door, 'w-let-go');
        const id = idOf('w-let-go');
        const stamp = act(door.runs.stamp(id)) as string;
        act(door.runs.prune(id, { at, worktrees: [] }));
        const moved = act(door.runs.letGo(id, { at, tasks: ['w-let-go-implement'], bytes: 1 }, stamp));
        return [moved, act(door.runs.letGo(id, { at, tasks: ['w-let-go-implement'], bytes: 1 }, act(door.runs.stamp(id)) as string))];
      },
      says: [false, true],
    },
  ],
  'products.removed': [
    {
      name: 'a run with no folder has none to say gone',
      walk: ({ door }) => act(door.products.removed(idOf('w-products-never'), { kinds: ['work'] })),
      says: undefined,
    },
  ],
  'products.due': [
    {
      name: 'a run just made is due a look at its files',
      walk: ({ door }) => (made(door, 'w-products-due'), done(door.products.due()).includes('w-products-due')),
      says: true,
    },
  ],
  'products.list': [
    {
      name: 'a run with no row has nothing to list',
      walk: ({ door }) => act(door.products.list(idOf('w-products-never'), () => Effect.succeed([]))),
      says: false,
    },
  ],
  'products.listWhole': [
    {
      name: 'a run with no row has nothing to list whole',
      walk: ({ door }) => act(door.products.listWhole(idOf('w-products-never'), () => Effect.succeed([]))),
      says: undefined,
    },
  ],
  'products.counted': [
    {
      name: 'a run with no row has no file to count',
      walk: ({ door }) => done(door.products.counted(idOf('w-products-never'))),
      says: { files: 0, bytes: 0 },
    },
  ],
  'products.standing': [
    {
      name: 'a run with no row has no folder',
      walk: ({ door }) => settled(door.products.standing(idOf('w-products-never'))),
      says: [],
    },
  ],
  'products.keeps': [
    { name: 'a run with no row keeps no file', walk: ({ door }) => act(door.products.keeps(idOf('w-products-never'))), says: false },
  ],
  'products.page': [
    {
      name: 'a folder with no row has an empty page',
      walk: ({ door }) => act(door.products.page(idOf('w-products-never'), 'make', '', 10)),
      says: { items: [], next: null },
    },
  ],
  'products.named': [
    {
      name: 'a path with no row is not known',
      walk: ({ door }) => act(door.products.named(idOf('w-products-never'), 'make', ['a'])),
      says: [],
    },
  ],
  'products.top': [
    {
      name: 'a folder never there has no top',
      walk: ({ door }) => settled(door.products.top(idOf('w-products-never'), 'make')),
      says: undefined,
    },
  ],
  'products.now': [
    {
      name: 'a run with no row has no folder to walk',
      walk: ({ door }) => settled(door.products.now(idOf('w-products-never'), 'make', () => Effect.succeed([]))),
      says: [],
    },
  ],
  'products.namedNow': [
    {
      name: 'a file never there is not known',
      walk: ({ door }) => settled(door.products.namedNow(idOf('w-products-never'), 'make', ['a'])),
      says: [],
    },
  ],
  'products.opened': [
    {
      name: 'a file never there is absent',
      walk: ({ door }) =>
        settled(
          door.products.opened({ id: idOf('w-products-never'), step: 'make', path: 'a', told: () => Effect.succeed([]), listed: true }),
        ),
      says: { said: 'absent', bytes: null, from: 'rows' },
    },
  ],
  'products.measured': [
    {
      name: 'a run with no row is given no folder',
      walk: ({ door }) => settled(door.products.measured(idOf('w-products-never'), { stamp: '0', sizes: new Map(), transcripts: [] })),
      says: undefined,
    },
  ],
  'products.lookAgain': [
    {
      name: 'a run with no row is due no look',
      walk: ({ door }) => (
        settled(door.products.lookAgain(idOf('w-products-never'))),
        done(door.products.due()).includes('w-products-never')
      ),
      says: false,
    },
  ],
  'products.holders': [
    {
      name: 'a run just made is one a folder can be of',
      walk: ({ door }) => (made(door, 'w-products-holders'), done(door.products.holders()).runs.has('w-products-holders')),
      says: true,
    },
  ],
  'products.workLeft': [
    {
      name: 'a run with no row left nothing',
      walk: ({ door }) => [...done(door.products.workLeft(idOf('w-products-never')))],
      says: [],
    },
  ],
  'products.storage': [
    {
      name: 'a run with no row holds nothing',
      walk: ({ door }) => done(door.products.storage(idOf('w-products-never'))).products,
      says: { count: 0, size: 0 },
    },
  ],
  'products.factoryStorage': [
    {
      name: 'a factory with no run holds nothing',
      walk: ({ door }) => done(door.products.factoryStorage('w-products-never', 3)).largest,
      says: [],
    },
  ],
  'products.paged': [
    {
      name: 'a factory with no file has an empty page',
      walk: ({ door }) => act(door.products.paged({ factory: 'w-never', selected: {} }, null, 10)),
      says: [],
    },
  ],
  'products.summed': [
    {
      name: 'a factory with no file sums to nothing in every state',
      walk: ({ door }) => settled(door.products.summed({ factory: 'w-never', selected: {} }, null)),
      says: { totals: { kept: NO_FILES, removed: NO_FILES, lost: NO_FILES }, remaining: 0 },
    },
  ],
  'products.called': [
    { name: 'a name no file has is not known', walk: ({ door }) => act(door.products.called(NO_PRODUCT)), says: undefined },
  ],
  'products.remove': [
    {
      name: 'a name no file has is refused as not found',
      walk: ({ door }) => acted(door.products.remove(NO_PRODUCT)),
      says: { refused: 'NotFound' },
    },
  ],
  'products.compared': [
    {
      name: 'nothing compared writes nothing',
      walk: ({ door }) => act(door.products.compared(idOf('w-products-never'), 'make', [])),
      says: undefined,
    },
  ],
  'runs.dropFiles': [
    { name: 'a files directory never there drops as gone', walk: ({ door }) => act(door.runs.dropFiles(idOf('w-drop-never'))), says: null },
  ],
  'runs.prune': [
    {
      name: 'a prune marker put is read back, and taken back is not',
      walk: ({ door }) => {
        made(door, 'w-prune');
        const marker = { at, worktrees: [{ path: '/w/implement', bytes: 12 }], artifacts: { at, bytes: 3 } };
        act(door.runs.prune(idOf('w-prune'), marker));
        const put = (act(door.runs.read(idOf('w-prune'))) as Run).pruned;
        act(door.runs.prune(idOf('w-prune'), undefined));
        return [put, (act(door.runs.read(idOf('w-prune'))) as Run).pruned];
      },
      says: [{ at, worktrees: [{ path: '/w/implement', bytes: 12 }], artifacts: { at, bytes: 3 } }, undefined],
    },
    {
      name: 'a prune marker for a stamp is put while the row is at it, and not once the run was written since',
      walk: ({ door }) => {
        const id = idOf('w-prune-stamp');
        made(door, 'w-prune-stamp');
        const stampNow = () => act(door.runs.stamp(id)) as string;
        const judged = stampNow();
        act(door.holds.put(id, ['other-run'], {}));
        const late = act(door.runs.prune(id, { at, worktrees: [] }, judged));
        const none = act(door.runs.pruned(id));
        return [late, none, act(door.runs.prune(id, { at, worktrees: [] }, stampNow()))];
      },
      says: [false, undefined, true],
    },
  ],
  'runs.pruned': [
    {
      name: 'the prune marker is read by its own reader, and none for a run with none',
      walk: ({ door }) => {
        made(door, 'w-pruned');
        made(door, 'w-pruned-none');
        act(door.runs.prune(idOf('w-pruned'), { at, worktrees: [] }));
        return [act(door.runs.pruned(idOf('w-pruned'))), act(door.runs.pruned(idOf('w-pruned-none')))];
      },
      says: [{ at, worktrees: [] }, undefined],
    },
  ],
};

const ASK_WALKS: Record<string, Walk[]> = {
  'asks.write': [
    {
      name: 'an ask of each kind is written once where `where` finds it, and a second there is refused as no stray',
      walk: ({ door }) => {
        made(door, 'w-write-asks');
        const wheres = ASKS.map(({ asked, n }) => act(door.asks.where(idOf('w-write-asks'), { of: asked.of, step: stepOf(asked), n })));
        return ASKS.map(({ asked }, i) => {
          const first = done(door.asks.write(idOf('w-write-asks'), asked));
          const again = done(
            door.asks.write(idOf('w-write-asks'), { ...asked, ask: { ...asked.ask, at: '2026-10-01T00:00:00.000Z' } } as PersonRequest),
          );
          const stray = again.written ? undefined : again.stray;
          return [first.written, first.where === wheres[i], again.written, again.where === wheres[i], stray];
        }).concat([[new Set(wheres).size === ASKS.length]]);
      },
      says: [...ASKS.map(() => [true, true, false, true, null]), [true]],
    },
    {
      name: 'an ask judged at a stamp is not written once the run has moved from it, and is at the stamp the run has',
      walk: ({ door }) => {
        const run = made(door, 'w-write-stamp');
        const then = done(door.runs.stamp(idOf(run.id)));
        act(door.runs.rewrite({ ...run, brief: 'moved on' }));
        const late = done(door.asks.write(idOf(run.id), { ...ASKS[0].asked, stamp: then }));
        const held = done(door.asks.held(idOf(run.id), { of: 'try', step: 'implement', n: 2 }));
        const now = done(door.runs.stamp(idOf(run.id)));
        const given = done(door.asks.write(idOf(run.id), { ...ASKS[0].asked, stamp: now }));
        return [late.written, !late.written && late.moved, held, given.written];
      },
      says: [false, true, 'none', true],
    },
  ],
  'asks.where': [
    {
      name: "an ask is found in its run's asks, by which of its verb it is, its step and its number",
      walk: ({ door }) => {
        const where = done(door.asks.where(idOf('w-where'), { of: 'try', step: 'implement', n: 2 }));
        return [where.startsWith('runs/w-where/asks/'), where.endsWith('-implement-2')];
      },
      says: [true, true],
    },
  ],
  'asks.held': [
    {
      name: 'what waits at an ask key is held as an ask once written, as none before, and none at the key of another kind',
      walk: ({ door }) => {
        made(door, 'w-held');
        const key = { of: 'try', step: 'implement', n: 2 } as const;
        const before = done(door.asks.held(idOf('w-held'), key));
        act(door.asks.write(idOf('w-held'), ASKS[0].asked));
        const after = done(door.asks.held(idOf('w-held'), key));
        const other = done(door.asks.held(idOf('w-held'), { of: 'round', step: 'implement', n: 2 }));
        return [before, after, other];
      },
      says: ['none', 'ask', 'none'],
    },
  ],
  'asks.takeBack': [
    {
      name: "an approval taken back is set aside in its run's done/, no longer composed onto the run, and a second take-back finds none",
      walk: ({ door }) => {
        made(door, 'w-take');
        const ask = { step: 'implement', try: 1, at, work: { implement: 1 } };
        act(door.asks.write(idOf('w-take'), { kind: 'approve', of: 'gate', ask }));
        const key = { of: 'gate', step: 'implement', n: 1 } as const;
        const taken = done(door.asks.takeBack(idOf('w-take'), key, { at, actor: ON_LAPTOP }));
        const again = done(door.asks.takeBack(idOf('w-take'), key, { at }));
        const run = act(door.runs.read(idOf('w-take'))) as Run;
        const given = done(door.asks.write(idOf('w-take'), { kind: 'approve', of: 'gate', ask }));
        return [taken?.where.startsWith('runs/w-take/asks/done/'), taken?.stray, again, run.approvals, given.written];
      },
      says: [true, false, null, undefined, true],
    },
    {
      name: 'a take-back of an approval never written finds none',
      walk: ({ door }) => {
        made(door, 'w-take-none');
        return done(door.asks.takeBack(idOf('w-take-none'), { of: 'gate', step: 'implement', n: 1 }, { at }));
      },
      says: null,
    },
    ...ASKS.map(
      ({ asked, n }) =>
        ({
          name: `an ask of ${asked.of} is held, then taken back by its key: set aside in done/, held no more, a second take-back finds none, and it is asked again`,
          walk: ({ door }) => {
            const id = `w-back-${asked.of}`;
            made(door, id);
            const key = { of: asked.of, step: stepOf(asked), n };
            const before = done(door.asks.held(idOf(id), key));
            act(door.asks.write(idOf(id), asked));
            const held = done(door.asks.held(idOf(id), key));
            const taken = done(door.asks.takeBack(idOf(id), key, { at, actor: ON_LAPTOP }));
            const after = done(door.asks.held(idOf(id), key));
            const read = act(door.asks.read(idOf(id))) as { asks: unknown[]; rounds: unknown[] };
            const again = done(door.asks.takeBack(idOf(id), key, { at }));
            const given = done(door.asks.write(idOf(id), asked));
            return [
              before,
              held,
              taken?.where.startsWith(`runs/${id}/asks/done/`),
              taken?.stray,
              after,
              asked.of === 'try' ? read.asks.length : asked.of === 'round' || asked.of === 'base' ? read.rounds.length : 0,
              again,
              given.written,
            ];
          },
          says: ['none', 'ask', true, false, 'none', 0, null, true],
        }) satisfies Walk,
    ),
  ],
  'asks.read': [
    {
      name: 'the asks waiting are read: a retry among the asks, a round and a merge among the rounds, and approvals onto the run',
      walk: ({ door }) => {
        made(door, 'w-read-asks');
        for (const { asked } of ASKS) act(door.asks.write(idOf('w-read-asks'), asked));
        const read = act(door.asks.read(idOf('w-read-asks'))) as {
          asks: unknown[];
          rounds: Array<{ step: string; round: number; merge?: unknown }>;
          notes: string[];
        };
        const run = act(door.runs.read(idOf('w-read-asks'))) as Run;
        return {
          asks: read.asks,
          rounds: read.rounds.map((r) => [r.step, r.round, Boolean(r.merge)]).sort((a, b) => String(a).localeCompare(String(b))),
          notes: read.notes,
          approvals: run.approvals?.length,
          acceptances: run.acceptances?.length,
        };
      },
      says: {
        asks: [ASKS[0].asked.ask],
        rounds: [
          ['review', 2, true],
          ['review', 3, false],
        ],
        notes: [],
        approvals: 1,
        acceptances: 1,
      },
    },
  ],
  'runs.settle': [
    {
      name: 'each ask written with its actor is read back with it: a retry, a round, an approval at a gate and a loop accepted',
      walk: ({ door }) => {
        made(door, 'w-asks-by');
        const asked: PersonRequest[] = [
          { kind: 'retry', of: 'try', ask: { step: 'implement', try: 2, mode: 'continue', message: 'again', at, actor: REVIEWER } },
          { kind: 'retry', of: 'round', ask: { step: 'review', round: 3, at, actor: ON_LAPTOP } },
          { kind: 'approve', of: 'gate', ask: { step: 'implement', try: 1, at, actor: ON_LAPTOP } },
          { kind: 'approve', of: 'loop', ask: { step: 'review', try: 1, at, message: 'good enough', actor: REVIEWER } },
        ];
        for (const ask of asked) act(door.asks.write(idOf('w-asks-by'), ask));
        const read = act(door.asks.read(idOf('w-asks-by'))) as { asks: Array<{ actor?: Actor }>; rounds: Array<{ actor?: Actor }> };
        const run = act(door.runs.read(idOf('w-asks-by'))) as Run;
        const answered = act(door.asks.answers(idOf('w-asks-by'))) as Array<{ actor?: Actor }>;
        return [
          read.asks.map((a) => a.actor),
          read.rounds.map((r) => r.actor),
          run.approvals?.map((a) => a.actor),
          run.acceptances?.map((a) => a.actor),
          answered.map((a) => a.actor),
        ];
      },
      says: [[REVIEWER], [ON_LAPTOP], [ON_LAPTOP], [REVIEWER], [REVIEWER]],
    },
    {
      name: 'an ask stays until the record holds its try, is consumed once it does, and is still answered from',
      walk: ({ door }) => {
        const run = made(door, 'w-consume');
        act(door.asks.write(idOf(run.id), ASKS[0].asked));
        const { asks, rounds } = done(door.asks.read(idOf(run.id)));
        act(door.runs.settle(run, { write: false, asks, rounds }));
        const stays = (act(door.asks.read(idOf(run.id))) as { asks: unknown[] }).asks.length;
        const tried = {
          ...run,
          steps: {
            ...run.steps,
            implement: {
              ...run.steps.implement,
              tries: [{ taskId: `${run.id}-implement`, cause: 'fresh' as const }],
              taskId: `${run.id}-implement-try2`,
            },
          },
        };
        act(door.runs.settle(tried, { write: false, asks, rounds }));
        return [stays, (act(door.asks.read(idOf(run.id))) as { asks: unknown[] }).asks.length];
      },
      says: [1, 0],
    },
  ],
  'asks.answers': [
    {
      name: 'every retry that carried a message is answered from, waiting or consumed',
      walk: ({ door }) => {
        made(door, 'w-answers');
        act(door.asks.write(idOf('w-answers'), ASKS[0].asked));
        act(door.asks.write(idOf('w-answers'), { kind: 'retry', of: 'try', ask: { step: 'review', try: 2, mode: 'fresh', at } }));
        return (act(door.asks.answers(idOf('w-answers'))) as Array<{ message?: string }>).map((a) => a.message);
      },
      says: ['again'],
    },
    {
      name: 'a retry a person took back is no answer: its words were never told',
      walk: ({ door }) => {
        made(door, 'w-answers-back');
        act(door.asks.write(idOf('w-answers-back'), ASKS[0].asked));
        done(door.asks.takeBack(idOf('w-answers-back'), { of: 'try', step: 'implement', n: 2 }, { at }));
        return act(door.asks.answers(idOf('w-answers-back')));
      },
      says: [],
    },
  ],
};

const HOLDS: Record<string, Walk[]> = {
  'holds.put': [
    {
      name: 'a hold is put once: a second put answers null and the first stands',
      walk: ({ door }) => {
        made(door, 'w-put');
        const hold = act(door.holds.put(idOf('w-put'), ['other-run'], { why: 'wait for it', by: 'ann' })) as {
          until: string[];
          why: string;
          by: string;
          at: string;
        };
        const again = act(door.holds.put(idOf('w-put'), ['third-run'], {}));
        const read = (act(door.runs.read(idOf('w-put'))) as Run).hold;
        return [hold.until, hold.why, hold.by, again, read?.at === hold.at];
      },
      says: [['other-run'], 'wait for it', 'ann', null, true],
    },
    {
      name: 'a hold put by an actor keeps it beside `by`, and is read back with both',
      walk: ({ door }) => {
        made(door, 'w-put-by');
        const hold = act(door.holds.put(idOf('w-put-by'), [], { by: 'ann', actor: ON_LAPTOP })) as { actor?: Actor };
        const read = (act(door.runs.read(idOf('w-put-by'))) as Run).hold;
        return [hold.actor, read?.by, read?.actor];
      },
      says: [ON_LAPTOP, 'ann', ON_LAPTOP],
    },
  ],
  'holds.lift': [
    {
      name: 'a hold is lifted only as it was put: not one put at another time, and the one standing',
      walk: ({ door }) => {
        made(door, 'w-lift');
        const hold = act(door.holds.put(idOf('w-lift'), ['other-run'], {})) as { at: string };
        return [
          act(door.holds.lift(idOf('w-lift'), '2020-01-01T00:00:00.000Z')) !== null,
          act(door.holds.stands(idOf('w-lift'))),
          act(door.holds.lift(idOf('w-lift'), hold.at)) !== null,
          act(door.holds.stands(idOf('w-lift'))),
        ];
      },
      says: [false, true, true, false],
    },
    {
      name: 'each hold lifted is kept on the run with what it waited on and the moment the lift answered, one that waits on nobody too',
      walk: ({ door }) => {
        made(door, 'w-lifted');
        const lifted = [['other-run'], []].map((until) => {
          const { at: from } = act(door.holds.put(idOf('w-lifted'), until, {})) as { at: string };
          return { from, to: act(door.holds.lift(idOf('w-lifted'), from)), until };
        });
        const read = act(door.runs.read(idOf('w-lifted'))) as Run;
        act(door.runs.rewrite(read));
        const again = act(door.runs.read(idOf('w-lifted'))) as Run;
        return [read, again].map((run) => JSON.stringify(run.lifted) === JSON.stringify(lifted));
      },
      says: [true, true],
    },
  ],
  'holds.stands': [
    {
      name: 'no hold stands for a run nobody held',
      walk: ({ door }) => act(door.holds.stands(idOf('w-stands-none'))),
      says: false,
    },
  ],
  'released.put': [
    {
      name: 'a release is put once: a second answers null, and the first stands on the run, read back with its actor',
      walk: ({ door }) => {
        made(door, 'w-release');
        const first = act(door.released.put(idOf('w-release'), ON_LAPTOP)) as { at: string; actor?: Actor } | null;
        const again = act(door.released.put(idOf('w-release')));
        const read = (act(door.runs.read(idOf('w-release'))) as Run).released;
        return [Boolean(first?.at), first?.actor, again, read?.at === first?.at, read?.actor];
      },
      says: [true, ON_LAPTOP, null, true, ON_LAPTOP],
    },
  ],
  'refresh.put': [
    {
      name: 'a refresh ask is put once: a second answers null, and it stands until lifted',
      walk: ({ door }) => {
        made(door, 'w-refresh');
        const first = act(door.refresh.put(idOf('w-refresh'))) as { at: string } | null;
        return [Boolean(first?.at), act(door.refresh.put(idOf('w-refresh'))), act(door.refresh.stands(idOf('w-refresh')))];
      },
      says: [true, null, true],
    },
  ],
  'refresh.lift': [
    {
      name: 'a refresh ask lifted says it was there, and lifted again that it was not',
      walk: ({ door }) => {
        made(door, 'w-refresh-lift');
        act(door.refresh.put(idOf('w-refresh-lift')));
        return [
          act(door.refresh.lift(idOf('w-refresh-lift'))),
          act(door.refresh.lift(idOf('w-refresh-lift'))),
          act(door.refresh.stands(idOf('w-refresh-lift'))),
        ];
      },
      says: [true, false, false],
    },
  ],
  'refresh.stands': [
    {
      name: 'no refresh ask stands for a run nobody asked to refresh',
      walk: ({ door }) => act(door.refresh.stands(idOf('w-refresh-none'))),
      says: false,
    },
  ],
};

const LABELS: Record<string, Walk[]> = {
  'labels.of': [
    {
      name: "a run's labels are read alone as they were put, and as none where it has none or a put of none took them away",
      walk: ({ door }) => {
        made(door, 'w-labels-of');
        const none = act(door.labels.of(idOf('w-labels-of')));
        act(door.labels.put(idOf('w-labels-of'), { team: 'core', tier: 'gold' }));
        const put = act(door.labels.of(idOf('w-labels-of')));
        act(door.labels.put(idOf('w-labels-of'), {}));
        return { none, put, gone: act(door.labels.of(idOf('w-labels-of'))) };
      },
      says: { none: {}, put: { team: 'core', tier: 'gold' }, gone: {} },
    },
  ],
  'labels.put': [
    {
      name: "a run's labels are put whole, read back composed onto the run, replaced whole by the next put, and taken away by an empty one",
      walk: ({ door }) => {
        made(door, 'w-labels');
        const plain = (act(door.runs.read(idOf('w-labels'))) as Run).labels;
        act(door.labels.put(idOf('w-labels'), { team: 'core', tier: 'gold' }));
        const first = (act(door.runs.read(idOf('w-labels'))) as Run).labels;
        act(door.labels.put(idOf('w-labels'), { team: 'web' }));
        const second = (act(door.runs.read(idOf('w-labels'))) as Run).labels;
        const found = (act(door.runs.find(idOf('w-labels'))) as Run | undefined)?.labels;
        act(door.labels.put(idOf('w-labels'), {}));
        const gone = (act(door.runs.read(idOf('w-labels'))) as Run).labels;
        return { plain, first, second, found, gone };
      },
      says: { plain: undefined, first: { team: 'core', tier: 'gold' }, second: { team: 'web' }, found: { team: 'web' }, gone: undefined },
    },
    {
      name: "a relabel moves its run's stamp, and another run's stands",
      walk: ({ door }) => {
        made(door, 'w-labels-stamp');
        made(door, 'w-labels-stamp-other');
        const before = act(door.runs.stamps()) as Map<string, string>;
        act(door.labels.put(idOf('w-labels-stamp'), { team: 'core' }));
        const put = act(door.runs.stamps()) as Map<string, string>;
        act(door.labels.put(idOf('w-labels-stamp'), {}));
        const removed = act(door.runs.stamps()) as Map<string, string>;
        return [
          before.get('w-labels-stamp') === put.get('w-labels-stamp'),
          put.get('w-labels-stamp') === removed.get('w-labels-stamp'),
          before.get('w-labels-stamp-other') === removed.get('w-labels-stamp-other'),
        ];
      },
      says: [false, false, true],
    },
  ],
};

const SAID: Record<string, Walk[]> = {
  'said.put': [
    {
      name: 'words said before a step was filed are kept each, read back composed onto the run by step in the order said, with when',
      walk: ({ door }) => {
        made(door, 'w-said');
        const plain = (act(door.runs.read(idOf('w-said'))) as Run).saidBefore;
        const first = act(door.said.put(idOf('w-said'), 'review', 'Look at the parser first.')) as { at: string; text: string };
        act(door.said.put(idOf('w-said'), 'implement', 'Widen the scope.'));
        act(door.said.put(idOf('w-said'), 'review', 'And the lexer.'));
        const read = (act(door.runs.read(idOf('w-said'))) as Run).saidBefore;
        const found = (act(door.runs.find(idOf('w-said'))) as Run | undefined)?.saidBefore;
        const texts = (said: Run['saidBefore']) =>
          Object.fromEntries(Object.entries(said ?? {}).map(([step, words]) => [step, words.map((w) => w.text)]));
        return {
          plain,
          first: [first.text, read?.review?.[0]?.at === first.at],
          read: texts(read),
          found: texts(found),
        };
      },
      says: {
        plain: undefined,
        first: ['Look at the parser first.', true],
        read: { review: ['Look at the parser first.', 'And the lexer.'], implement: ['Widen the scope.'] },
        found: { review: ['Look at the parser first.', 'And the lexer.'], implement: ['Widen the scope.'] },
      },
    },
    {
      name: "a word kept moves its run's stamp, and another run's stands",
      walk: ({ door }) => {
        made(door, 'w-said-stamp');
        made(door, 'w-said-stamp-other');
        const before = act(door.runs.stamps()) as Map<string, string>;
        act(door.said.put(idOf('w-said-stamp'), 'implement', 'Widen the scope.'));
        const after = act(door.runs.stamps()) as Map<string, string>;
        return [
          before.get('w-said-stamp') === after.get('w-said-stamp'),
          before.get('w-said-stamp-other') === after.get('w-said-stamp-other'),
        ];
      },
      says: [false, true],
    },
  ],
  'said.handed': [
    {
      name: 'a filing is handed the words kept for its step alone, in the order said, and none where none were, and its task is the answer',
      walk: ({ door }) => {
        made(door, 'w-handed');
        act(door.said.put(idOf('w-handed'), 'implement', 'Widen the scope.'));
        act(door.said.put(idOf('w-handed'), 'review', 'Look at the parser first.'));
        act(door.said.put(idOf('w-handed'), 'implement', 'And the docs.'));
        const filing = (step: string) =>
          act(door.said.handed(idOf('w-handed'), step, (words) => Effect.succeed([step, ...words.map((w) => w.text)].join(' | '))));
        return [filing('implement'), filing('land')];
      },
      says: ['implement | Widen the scope. | And the docs.', 'land'],
    },
  ],
};

const FORGETTING: Record<string, Walk[]> = {
  'forgetting.write': [
    {
      name: "a marker written is read back whole over the one there, and listed by its run's id",
      walk: ({ door }) => {
        act(door.forgetting.write(idOf('w-forgetting'), ['t-1']));
        act(door.forgetting.write(idOf('w-forgetting'), ['t-1', 't-2']));
        return [
          act(door.forgetting.read(idOf('w-forgetting'))),
          (act(door.forgetting.list()) as string[]).filter((id) => id.startsWith('w-forgetting')),
        ];
      },
      says: [['t-1', 't-2'], ['w-forgetting']],
    },
  ],
  'forgetting.read': [
    {
      name: 'no marker is read for a run with none',
      walk: ({ door }) => act(door.forgetting.read(idOf('w-forgetting-none'))),
      says: undefined,
    },
  ],
  'forgetting.list': [
    {
      name: 'the runs a marker stands for, sorted',
      walk: ({ door }) => {
        act(door.forgetting.write(idOf('w-fl-b'), []));
        act(door.forgetting.write(idOf('w-fl-a'), []));
        return (act(door.forgetting.list()) as string[]).filter((id) => id.startsWith('w-fl-'));
      },
      says: ['w-fl-a', 'w-fl-b'],
    },
  ],
  'forgetting.lift': [
    {
      name: 'a marker lifted is gone, and lifted again is no refusal',
      walk: ({ door }) => {
        act(door.forgetting.write(idOf('w-fg-lift'), ['t-1']));
        act(door.forgetting.lift(idOf('w-fg-lift')));
        return [act(door.forgetting.read(idOf('w-fg-lift'))), act(door.forgetting.lift(idOf('w-fg-lift')))];
      },
      says: [undefined, undefined],
    },
  ],
  'forgetting.where': [
    {
      name: "a run's marker is named runs/<id>/forgetting",
      walk: ({ door }) => act(door.forgetting.where(idOf('w-fg-where'))),
      says: 'runs/w-fg-where/forgetting',
    },
  ],
};

/** The Run door's walks, by method: every method of `RunDoorShape` has one, or `walksOn`'s first test fails. */
const ASSIGNEES: Record<string, Walk[]> = {
  'assignees.put': [
    {
      name: 'an assignee is put once: a second put answers null and the first stands, read back with who put it',
      walk: ({ door }) => {
        made(door, 'w-assign');
        const put = act(door.assignees.put(idOf('w-assign'), { forMs: 3_600_000, name: 'ann', why: 'reading it', actor: ON_LAPTOP })) as {
          at: string;
          name?: string;
          forMs: number;
        };
        const again = act(door.assignees.put(idOf('w-assign'), { forMs: 60_000, name: 'bob' }));
        const read = (act(door.runs.read(idOf('w-assign'))) as Run).assignee;
        return [put.name, put.forMs, again, read?.at === put.at, read?.why, read?.actor];
      },
      says: ['ann', 3_600_000, null, true, 'reading it', ON_LAPTOP],
    },
  ],
  'assignees.end': [
    {
      name: 'an assignee is ended only as it was put, leaving a receipt of how and by whom',
      walk: ({ door }) => {
        made(door, 'w-unassign');
        const put = act(door.assignees.put(idOf('w-unassign'), { forMs: 3_600_000 })) as { at: string };
        const other = act(door.assignees.end(idOf('w-unassign'), '2020-01-01T00:00:00.000Z', 'given-back'));
        const ended = act(door.assignees.end(idOf('w-unassign'), put.at, 'given-back', ON_LAPTOP));
        const read = act(door.runs.read(idOf('w-unassign'))) as Run;
        const receipt = read.unassigned;
        return [
          other,
          ended,
          act(door.assignees.stands(idOf('w-unassign'))),
          read.assignee,
          receipt?.since === put.at,
          receipt?.how,
          receipt?.actor,
        ];
      },
      says: [false, true, false, undefined, true, 'given-back', ON_LAPTOP],
    },
  ],
  'assignees.stands': [
    {
      name: 'no assignee stands for a run nobody assigned',
      walk: ({ door }) => act(door.assignees.stands(idOf('w-assignee-none'))),
      says: false,
    },
  ],
};

/** What a sweep looked at under `name`: the worktrees of a run nobody holds, `size` bytes of them. */
const straying = (name: string, size = 5) =>
  ({ kind: 'run-worktrees', name, size, there: true, checkout: false, unread: false }) satisfies StrayLook;

/** The day a stray of a walk is found, and the one its 7 days are over. */
const FOUND = Date.parse(at);
const DUE = FOUND + STRAY_KEPT;

/** A stray found and, its days over, marked to be removed. */
const marked = (door: Door, name: string) => {
  done(door.products.straysJudged([straying(name)], 0, FOUND));
  done(door.products.straysJudged([straying(name)], 0, DUE));
};

/** The finding of `name` as the door reads it, undefined where there is none. */
const findingOf = (door: Door, name: string) => done(door.products.strays())?.find((one) => one.name === name);

/** The door's strays, and what a sweep makes agree. */
const STRAYS: Record<string, Walk[]> = {
  'products.strays': [
    {
      name: 'a finding is read back as it was found',
      walk: ({ door }) => {
        const before = findingOf(door, 'w-stray-read');
        done(door.products.straysJudged([straying('w-stray-read')], 0, FOUND));
        return [before, { ...findingOf(door, 'w-stray-read') }];
      },
      says: [undefined, { kind: 'run-worktrees', name: 'w-stray-read', size: 5, foundMs: FOUND, waits: false, removing: false }],
    },
  ],
  'products.straysJudged': [
    {
      name: 'a stray is said once, stays its days, and is then to be taken; one a run names is no finding',
      walk: ({ door }) => {
        made(door, 'w-stray-held');
        const looks = [straying('w-stray-judged'), straying('w-stray-held')];
        const judged = [FOUND, DUE - 1, DUE].map((now) => done(door.products.straysJudged(looks, 0, now)));
        return [judged.map(({ said, take }) => [said.length > 0, take.map((one) => one.name)]), findingOf(door, 'w-stray-held')];
      },
      says: [
        [
          [true, []],
          [false, []],
          [false, ['w-stray-judged']],
        ],
        undefined,
      ],
    },
  ],
  'products.straysLet': [
    {
      name: "one past the clock's bound waits, and goes on a person's word; one the clock takes is not theirs to let go",
      walk: ({ door }) => {
        const [large, small] = [straying('w-stray-large', 2 * 1024 * 1024), straying('w-stray-small')];
        done(door.products.straysJudged([small], 0, FOUND));
        done(door.products.straysJudged([large], 0, FOUND));
        const waits = findingOf(door, large.name)?.waits;
        const let_ = done(door.products.straysLet([large, small])).map((one) => one.name);
        return [waits, let_, findingOf(door, large.name)?.removing, findingOf(door, small.name)?.removing];
      },
      says: [true, ['w-stray-large'], true, false],
    },
  ],
  'products.strayTaken': [
    {
      name: 'the bytes of one found go only once its removal is marked',
      walk: async ({ door }) => {
        const stray = straying('w-stray-taken');
        done(door.products.straysJudged([stray], 0, FOUND));
        const early = await settled(door.products.strayTaken(stray));
        done(door.products.straysJudged([stray], 0, DUE));
        return [early, await settled(door.products.strayTaken(stray))];
      },
      says: [false, true],
    },
  ],
  'products.closeoutsTaken': [
    {
      name: 'the closeouts found go only once their removal is marked',
      walk: ({ door }) => {
        const closeout = { ...straying('w-closeout-taken'), kind: 'check-closeout' } satisfies StrayLook;
        const took = () => done(door.products.closeoutsTaken([closeout])).map((one) => one.name);
        done(door.products.straysJudged([closeout], 0, FOUND));
        const early = took();
        done(door.products.straysJudged([closeout], 0, DUE));
        return [early, took()];
      },
      says: [[], ['w-closeout-taken']],
    },
  ],
  'products.straysGone': [
    {
      name: 'a finding removed is said once and its row goes; one not marked stays',
      walk: ({ door }) => {
        marked(door, 'w-stray-gone');
        done(door.products.straysJudged([straying('w-stray-stays')], 0, FOUND));
        const gone = () => done(door.products.straysGone([straying('w-stray-gone'), straying('w-stray-stays')], at)) !== null;
        return [gone(), gone(), findingOf(door, 'w-stray-gone'), findingOf(door, 'w-stray-stays')?.removing];
      },
      says: [true, false, undefined, false],
    },
  ],
  'products.agreed': [
    {
      name: 'nothing is judged of the files of a run with no row',
      walk: ({ door }) => settled(door.products.agreed('w-products-never', '0', new Map([['make', new Map()]]))),
      says: [],
    },
  ],
  'products.keepers': [
    {
      name: 'a run with no file, and one with no row, keep none',
      walk: ({ door }) => (made(door, 'w-keepers'), done(door.products.keepers(['w-keepers', 'w-products-never']))),
      says: [],
    },
  ],
};

export const RUN_WALKS: Readonly<Record<string, readonly Walk[]>> = {
  ...RUNS,
  ...ASK_WALKS,
  ...HOLDS,
  ...ASSIGNEES,
  ...SAID,
  ...LABELS,
  ...FORGETTING,
  ...STRAYS,
};
