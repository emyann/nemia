/**
 * What a hold or a step's ask waits on, as it stands: the cards it names, each by the run its work stands at (`cardsStood`), and a run's
 * waits altogether, its runs and its hold's cards (`waitsRead`). A verb: it reads the inbox and the runs, never the listing.
 */
import { Effect } from 'effect';
import { CardDoor } from '../cards/cards.store.ts';
import type { Run } from '../record/record.ts';
import { RunId } from '../record/record.model.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { EngineService } from '../runtime-client.ts';
import { keptParent, parentsRead, passParents, type Parents } from '../views/views.verb.ts';
import { cardKey, waitStanding, type ParentRun } from '../wait/wait.ts';
import { holdOf } from '../wait-point/wait-point.ts';
import { cardLooked, inboxNamesOf, releasedThrough } from './card-look.verb.ts';
import { holdsItsCard } from './card-work.ts';
import { cardOrWhy, type InboxCard } from './inbox.ts';
import { cardWaitsOf, type CardLook, type CardRelease } from './waits.ts';

/**
 * A card as a wait on it stands: where its work stands (`release`), the run it stands at read as a run waited on (`parent`), the runs of
 * its own work (`runs`) and those of them that have not released their waiters (`open`), and the card itself where the inbox has it.
 */
export type CardStood = { release: CardRelease; parent: ParentRun; runs: string[]; open: string[]; card?: InboxCard };

/** The runs of the work of one card: the run that holds its claim, then each run a workflow node of one of them started. */
const workOf = Effect.fnUntraced(function* (card: string) {
  const door = (yield* RunDoor).runs;
  const claimed = yield* door.fromCards([card]);
  const claims = claimed.length ? yield* door.claims() : new Map<string, never>();
  const work: Run[] = claimed.filter((run) => holdsItsCard(run, claims));
  const seen = new Set(work.map((run) => run.id));
  for (const run of work) {
    const started = Object.values(run.steps).flatMap(({ sent }) => {
      if (sent === undefined) return [];
      if ('run' in sent) return [sent.run];
      return 'runs' in sent ? sent.runs.map((r) => r.run) : [];
    });
    for (const id of started.filter((s) => !seen.has(s))) {
      seen.add(id);
      const child = yield* door.find(RunId.read(id));
      if (child !== undefined && child.from === undefined) work.push(child);
    }
  }
  return work;
});

/** Where the work of a card that has not released its waiters stands: its first run that has not, or no run where none was started. */
const stoodAt = Effect.fnUntraced(function* (look: CardLook | undefined, parents: Parents) {
  const at = look?.runs.find((run) => !run.released)?.id;
  if (at === undefined) return { standing: { kind: 'waiting', on: 'unread' }, at: '' } satisfies ParentRun;
  return { ...(yield* keptParent(at, parents)), at } satisfies ParentRun;
});

/** Where a card the store no longer has stands. */
const GONE = waitStanding({ known: false, status: null, released: false });

/**
 * The run that released a card's waiters, read as a run waited on: of the first card, the card itself or one its work was passed on to,
 * whose every run released them, the run a person released, else the last.
 */
const releasedAt = Effect.fnUntraced(function* (looks: ReadonlyMap<string, CardLook>, name: string, parents: Parents) {
  const cards = new Set([name]);
  for (const card of cards) {
    const look = looks.get(card);
    if (!look?.runs.length || look.runs.some((run) => !run.released)) {
      for (const next of look?.onward ?? []) cards.add(next);
      continue;
    }
    const ended: (ParentRun & { at: string })[] = [];
    for (const { id } of look.runs) ended.push({ ...(yield* keptParent(id, parents)), at: id });
    const by = ended.find(({ standing }) => standing.kind === 'released' && standing.by === 'hand') ?? ended.at(-1);
    if (by) return by satisfies ParentRun;
  }
  return { standing: { kind: 'released', by: 'succeeded' }, at: '' } satisfies ParentRun;
});

/** The look at each of `cards` and at every card one was passed on to, by name, each taken once by `lookedAt`. */
const looksFrom = Effect.fnUntraced(function* <E, R>(cards: readonly string[], lookedAt: (name: string) => Effect.Effect<CardLook, E, R>) {
  const looks = new Map<string, CardLook>();
  const queue = [...cards];
  for (const name of queue) {
    if (looks.has(name)) continue;
    const look = yield* lookedAt(name);
    looks.set(name, look);
    queue.push(...look.onward);
  }
  return looks;
});

/**
 * Each of `cards` as a wait on it stands now, following its work through the cards its runs passed it on to (`cardReleased`, as a card's
 * `after:` does), by name.
 * @param cards The names of the cards waited on.
 * @param parents The runs already read, by id; every run read here is kept in it.
 */
export const cardsStood = Effect.fnUntraced(function* (cards: readonly string[], parents: Parents) {
  const stood = new Map<string, CardStood>();
  if (!cards.length) return stood;
  const entries = yield* (yield* CardDoor).cards.entries();
  const inInbox = inboxNamesOf(entries);
  const released = releasedThrough(yield* EngineService, parents);
  const looks = yield* looksFrom(cards, (name) => Effect.flatMap(workOf(name), (work) => cardLooked(name, work, inInbox, released)));
  for (const name of new Set(cards)) {
    const [wait] = cardWaitsOf([name], (card) => looks.get(card) ?? { known: false, runs: [], onward: [] });
    const release: CardRelease = wait === undefined ? { kind: 'released' } : wait.release;
    const own = looks.get(name)?.runs ?? [];
    const runs = own.map((run) => run.id);
    const open = own.flatMap((run) => (run.released ? [] : [run.id]));
    const entry = entries.find((e) => e.file === `${name}.md`);
    const read = entry === undefined ? undefined : cardOrWhy(entry.file, entry.text);
    const card = read !== undefined && 'card' in read ? { card: read.card } : {};
    if (release.kind === 'waiting') {
      stood.set(name, { release, parent: yield* stoodAt(looks.get(release.card), parents), runs, open, ...card });
      continue;
    }
    const parent = release.kind === 'released' ? yield* releasedAt(looks, name, parents) : { standing: GONE, at: runs.at(-1) ?? '' };
    stood.set(name, { release, parent, runs, open, ...card });
  }
  return stood;
});

/**
 * What a run waits on, each read once: its runs as `parentsRead` reads them, by id, and the cards its hold names, by `cardKey`.
 * @param run The run whose waits are read.
 * @param parents The runs already read, by id; every run read here is kept in it.
 */
export const waitsRead = Effect.fnUntraced(function* (run: Run, parents: Parents = passParents()) {
  const own = yield* parentsRead(run, parents);
  const cards = run.cancelledAt ? [] : (holdOf(run)?.cards ?? []);
  if (!cards.length) return own;
  const stood = yield* cardsStood(cards, parents);
  const byKey = new Map([...stood].map(([name, at]) => [cardKey(name), at.parent]));
  return (key: string) => byKey.get(key) ?? own(key);
});
