/**
 * The inbox's verbs: its cards read (`readInbox`), filed (`addToInbox`), queued and taken back (`queueInInbox`), dropped
 * (`dropFromInbox`), and a path named as a card (`inboxNameAt`), each card and each try the tick wrote down of a queued card's start read
 * and written through the Card door (`CardDoor`, `src/cards/cards.store.ts`): each verb an Effect program that yields it, so a program
 * given `StoreRoot` reads the store's files and a test gives `cardDoorMemory()`. The judgement is `inbox.ts`'s.
 *
 * Beneath the verbs, beside `files.store.ts`: it imports neither the engine nor a verb, nor the files' store, whose Files a
 * verb reads and hands it as data (`filesKept`), and `runner.ts` re-exports what the
 * package exports of it. A card's start — `startFromInbox`, and `startQueued`, the tick's — starts a run, and
 * is `inbox.verb.ts`'s, through `startRun`.
 */
import { setting } from '../config/config.store.ts';
import { CARD_FILES_BYTES_MOST, CARD_FILES_MOST, DEFAULT_NAMESPACE, type StatusCause } from 'objects';
import { type CardFileGiven, type CardFilesRefusal, cardFilesRefusal, cardFilesWords } from './card-files.ts';
import fs from 'node:fs';
import { Effect } from 'effect';
import {
  cardsListed,
  cardWorkflowRefusal,
  ideaCard,
  labelledText,
  inboxNameRefusal,
  noCardLine,
  parseInboxCard,
  queueOrder,
  queuedText,
  queueRefusal,
  retiredRepoRefusal,
  type CardFiles,
  type InboxCard,
  type Triggering,
} from './inbox.ts';
import { queueFactoryRefusal } from './queue-factory.ts';
import { Conflict, Invalid, NotFound, type Refusal } from '../refusal/refusal.ts';
import {
  FILE_CALL,
  noCardFixes,
  noWorkflowFixes,
  queueCall,
  queuedFixes,
  queueFactoryFixes,
  type RefusedCall,
  startedFixes,
  unofferedFixes,
} from '../fixes/index.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { inheritedLabels, labelsRefusal, parseLabelEdits, type LeftOut } from '../labels/labels.ts';
import { CardDoor, cardNameAt, type CardEntry } from '../cards/cards.store.ts';
import { CardName } from './inbox.model.ts';
import { firstPiece } from '../piece/piece.ts';
import { FactoryDoor, factoryOrNone, labelValuesJudged } from '../factory/door/factories.store.ts';
import { unattachedRefusal, type Factory } from '../factory/factory.ts';
import { runId } from '../record/record.store.ts';
import { keptRuns } from '../runs/runs.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { everyCardTrigger } from '../factory/trigger/card-triggers.store.ts';

/** The names of the inbox's cards, as `nemia get cards` lists them. */
export const inboxCards = Effect.fn('inboxCards')(function* () {
  const entries = yield* (yield* CardDoor).cards.entries();
  return cardsListed(entries, [], undefined, undefined, undefined, undefined, new Map())
    .filter((l) => l.file.endsWith('.md'))
    .map((l) => l.name);
});

/**
 * Every card in the inbox, by name, with the runs a record says it was started as (`cardsListed`) — and every entry that does not read as
 * a card, with why — before any run's phase is read, so with no `state`: what the queue's writes and the workflows' users read. The run
 * records are read for their `from`, so a card a run was started from is out of the queue; the tick's tries, so a queued card whose start
 * was refused, or failed, says why; and the factories that read, so a card says the repository its factory works on for its workflow
 * (`factoryRepo`).
 * `nemia get cards` lists the cards with their state through `inboxJudged` (inbox.verb.ts), which reads each run's phase. No card here
 * waits (`waits`): what each card of an `after:` is reads git and the engine, which the queue and the listing read (`waitingOf`).
 */
export const readInbox = Effect.fn('readInbox')(function* () {
  const door = yield* CardDoor;
  const entries = yield* door.cards.entries();
  const tries = yield* door.tries.list();
  const factories = yield* readableFactories();
  return cardsListed(
    entries,
    yield* keptRuns(undefined, (run) => ({ id: run.id, ...(run.from === undefined ? {} : { from: run.from }) }), false),
    tries,
    factories,
    yield* triggeringOf(entries, factories.values()),
    undefined,
    yield* (yield* RunDoor).runs.claims(),
  );
});

/**
 * The store's factories that read, by name, as the Factory door lists them: what a queued card's repository is chosen from (`queueRepo`).
 * One not read is none.
 */
export const readableFactories = () =>
  Effect.map(
    Effect.flatMap(FactoryDoor, (door) => door.factories.listed()),
    (listed) => new Map(listed.flatMap((f) => ('error' in f ? [] : [[f.name, f] as const]))),
  ) satisfies Effect.Effect<Map<string, Factory>, Refusal> as Effect.Effect<Map<string, Factory>, Refusal>;

/** The names of the factories filed, as the door lists them, the default left out: what a refusal names to choose from. */
export const filedNames = () =>
  Effect.map(
    Effect.flatMap(FactoryDoor, (door) => door.factories.list()),
    (names) => names.filter((name) => name !== DEFAULT_NAMESPACE),
  );

/**
 * Whether a card's add failed because the name was taken, or its write raced: another is drawn.
 * @param failure What the add failed with.
 */
const filedAlready = (failure: Refusal) => failure._tag === 'AlreadyExists' || failure._tag === 'Conflict';

/** What a card gives in place of a label of each closed key: the api's key for it, a factory being the card's namespace, and its flag. */
const CLOSED_LABEL_FIX = {
  workflow: "it is the card's own key. Give it as `workflow` (--workflow <name>)",
  factory: "a card's factory is its namespace. Give it as `namespace` (--factory <name>)",
} as const;

/**
 * The label edits `labels` spell for a card to be filed, refused `Invalid`, before anything is, where one does not parse or sets a key the
 * card takes as its own (`CLOSED_LABEL_FIX`), that refusal naming the key to give instead and its flag. A run or a
 * step has no such key beside its labels, so the shared rule of a label (`labelRefusal`) says only that none may be set.
 */
const labelEditsOf = Effect.fnUntraced(function* (labels: readonly string[]) {
  const closed = Object.entries(CLOSED_LABEL_FIX).find(([key]) => labels.some((label) => label.startsWith(`${key}=`)));
  const edits = parseLabelEdits(labels);
  if (closed === undefined && !('refused' in edits)) return edits.edits;
  const why =
    closed !== undefined
      ? `${closed[0]} is no label of a card: ${closed[1]}, and leave the label out`
      : 'refused' in edits
        ? edits.refused
        : '';
  return yield* Effect.fail(
    new Invalid({
      details: { kind: 'Card', causes: [{ reason: 'FieldValueInvalid', field: 'metadata.labels' }] },
      message: `--label: ${why}. Nothing was filed.`,
    }),
  );
});

/**
 * Refuses `Invalid` a label written anew on a card that no person's label may be (`labelsRefusal`): the card's own reader takes one that
 * stands, whose key was reserved after it was written (`standingLabelRefusal`).
 * @param labels The labels the write gives, none that stands.
 * @param notDone What was not done, said last.
 */
export const newLabelsJudged = (labels: Readonly<Record<string, string>>, notDone: string) => {
  const refused = labelsRefusal(labels);
  return refused === undefined
    ? Effect.void
    : Effect.fail(
        new Invalid({
          details: { kind: 'Card', causes: [{ reason: 'FieldValueInvalid', field: 'metadata.labels' }] },
          message: `${refused}. ${notDone}`,
        }),
      );
};

/**
 * `nemia inbox add`: an idea filed as a card (`ideaCard`), under the slug `runId` makes of its body's first line, suffix and all, so two
 * ideas alike are two cards, and a name already taken is drawn again, never written over. `text` is a note, or a file's text; `from` is
 * what a refusal calls it. `workflow` and `factory` are written as the card's keys, over the text's own: `workflow` a workflow's name, and
 * `factory` a factory's name. The card is filed exclusively (`cards.add`): a name another card took meanwhile (`Conflict`) is drawn again.
 *
 * Refused `Invalid` before anything is written: a `repo` given, or a `repo:` in the text — retired: a card names its factory and its
 * workflow, and the factory's wiring places its run (`retiredRepoRefusal`, naming `nemia edit factories/<factory>`); a
 * `workflow` that is no
 * workflow's name (`cardWorkflowRefusal`); and in a factory filed, a workflow it does not attach (`unattachedRefusal`, naming the attach).
 * A factory not filed is the start's to refuse.
 *
 * `after` names the cards it waits on (`--after`), written over the text's own `after:`: whether each is a card is the listing's to say,
 * every pass, never the filing's — a card named may be filed later, and one the store does not know is listed as a wait only a person
 * releases. Refused, `Invalid`, as the card's reader refuses it: a card named twice, the card itself, a name that is no card's.
 *
 * `labels` are label edits (`--label`, `key=value` / `key-`), refused `Invalid` before anything is written where one does not parse
 * (`parseLabelEdits`), or sets a key the card takes as its own (`labelEditsOf`). The card is filed with the labels its `from:` runs agree
 * on, its text's own `labels:` over them, and the edits over those (`inheritedLabels`); a key two of those runs disagree on is left out,
 * and answered on `labelsLeftOut`. A label of that map whose key the card's factory names with a value it does not take is refused
 * `Invalid`, nothing filed (`labelValuesJudged`): a new card has no value that stands, so its whole map is judged.
 */
export const addToInbox = Effect.fn('addToInbox')(function* (opts: {
  text: string;
  from?: string;
  workflow?: string;
  /** Retired: refused whenever given (`retiredRepoRefusal`). */
  repo?: string;
  factory?: string;
  labels?: readonly string[];
  /** The cards it waits on (`after:`), by name, written over the text's own: none named twice, nor the card itself. */
  after?: readonly string[];
  /** The files it carries, each a File uploaded to its namespace first, with its name and the size of the File kept (`filesKept`). */
  files?: readonly CardFileGiven[];
}) {
  const edits = yield* labelEditsOf(opts.labels ?? []);
  if (opts.repo !== undefined)
    return yield* Effect.fail(
      new Invalid({
        details: { kind: 'Card', causes: [{ reason: 'FieldValueNotSupported', field: 'spec.repo' }] },
        message: `repository ${opts.repo}: ${retiredRepoRefusal('Nothing was filed.')}`,
      }),
    );
  const files = opts.files?.length ? yield* cardFilesJudged('filed', opts.files, [], false, false) : undefined;
  const given = {
    workflow: opts.workflow,
    factory: opts.factory,
    ...(files !== undefined ? { files } : {}),
    ...(opts.after?.length ? { after: opts.after } : {}),
  };
  const idea = ideaCard(opts.from ?? 'the idea', opts.text, given);
  const { body } = idea;
  const read = parseInboxCard(opts.from ?? 'the idea', idea.text);
  yield* newLabelsJudged(read.labels ?? {}, 'Nothing was filed.');
  yield* refuseUnattached(read, 'Nothing was filed.', FILE_CALL);
  const runDoor = yield* RunDoor;
  const parents = yield* Effect.forEach(read.from ?? [], (run) =>
    Effect.map(
      runDoor.runs.find(RunId.read(run), () => {}),
      (found) => ({ run, labels: found?.labels ?? {} }),
    ),
  );
  const inherited = inheritedLabels({ parents, ...(read.labels !== undefined ? { card: read.labels } : {}), edits });
  yield* labelValuesJudged(read.factory, inherited.labels, 'Nothing was filed.', FILE_CALL);
  const labelled = parents.length > 0 || edits.length > 0;
  const text = labelled ? labelledText(read, inherited.labels) : idea.text;
  const leftOut: readonly LeftOut[] = inherited.leftOut;
  const door = yield* CardDoor;
  for (;;) {
    const name = CardName.read(runId(firstPiece(body, '\n')));
    const filed = yield* Effect.result(door.cards.add(name, text));
    if (filed._tag === 'Failure' && filedAlready(filed.failure)) continue;
    if (filed._tag === 'Failure') return yield* Effect.fail(filed.failure);
    const out: { card: InboxCard; file: string; labelsLeftOut?: readonly LeftOut[] } = {
      card: parseInboxCard(`${name}.md`, text),
      file: filed.success,
      ...(leftOut.length ? { labelsLeftOut: leftOut } : {}),
    };
    return out;
  }
});

/** How many files, and how many bytes in all, a card carries at most. */
const CARD_MOST = { count: CARD_FILES_MOST, bytes: CARD_FILES_BYTES_MOST };

/**
 * The cause of a card's files refused, by its reason: a name given that is no file's, given twice or kept nowhere, or a count or size past
 * what a card carries.
 * @param refusal What `cardFilesRefusal` refused, other than the files of a started card.
 */
const cardFilesCause = (refusal: Exclude<CardFilesRefusal, { reason: 'started' }>) =>
  ({
    reason:
      refusal.reason === 'name'
        ? 'FieldValueInvalid'
        : refusal.reason === 'twice'
          ? 'FieldValueDuplicate'
          : refusal.reason === 'unkept'
            ? 'FieldValueNotFound'
            : 'FieldValueInvalid',
    field: 'name' in refusal ? `spec.files[${refusal.name}]` : 'spec.files',
  }) satisfies StatusCause;

/**
 * The files `given` as the card `card` is to carry them, judged against what the card holds now (`held`) by `cardFilesRefusal`:
 * refused `Conflict` where the card was started and they change, and `Invalid` where a name is no file's own, is given twice, names no
 * File the namespace keeps (a size of null), or the files pass what a card carries.
 * @param card The card's name, as a refusal names it.
 * @param given The files as they are to be, each its name, its File's id and that File's size where it is kept (`filesKept`).
 * @param held The files the card carries now.
 * @param started Whether a run was started from the card.
 * @param named Whether `card` is the name of a card filed, and not a word for one still to be filed.
 */
export const cardFilesJudged = Effect.fn('cardFilesJudged')(function* (
  card: string,
  given: readonly CardFileGiven[],
  held: CardFiles,
  started: boolean,
  named = true,
) {
  const bytes = given.reduce((sum, f) => sum + (f.size ?? 0), 0);
  const refusal = cardFilesRefusal(given, held, started, CARD_MOST, bytes);
  if (refusal !== undefined) {
    const message = `${cardFilesWords(refusal, card, CARD_MOST)} Nothing was written.`;
    const subject = named ? { kind: 'Card' as const, name: card } : { kind: 'Card' as const };
    if (refusal.reason === 'started') return yield* Effect.fail(new Conflict({ details: subject, message }));
    const cause = cardFilesCause(refusal);
    return yield* Effect.fail(new Invalid({ details: { ...subject, causes: [cause] }, message }));
  }
  const files: CardFiles = given.map(({ name, file }) => ({ name, file }));
  return files;
});

/**
 * Refuses `Invalid` a card whose factory is filed and does not attach its workflow (`unattachedRefusal`), then what was not done, the
 * call refused (`call`) made again among its ways out. Silent for a card of the default factory, one with no workflow, and one whose
 * factory is not filed or does not read: the start says that.
 */
const refuseUnattached = Effect.fn('refuseUnattached')(function* (
  card: Pick<InboxCard, 'workflow' | 'factory'>,
  notDone: string,
  call: RefusedCall,
  name?: string,
) {
  const { workflow } = card;
  if (workflow === undefined || card.factory === undefined || card.factory === DEFAULT_NAMESPACE) return;
  const filed = yield* factoryOrNone(card.factory).pipe(Effect.orElseSucceed(() => undefined));
  const refused = filed === undefined ? undefined : unattachedRefusal(filed, workflow);
  if (filed !== undefined && refused !== undefined)
    return yield* Effect.fail(
      new Invalid({
        details: {
          kind: 'Card',
          ...(name !== undefined ? { name } : {}),
          causes: [{ reason: 'FieldValueNotSupported', field: 'spec.workflow' }],
          remedies: unofferedFixes(filed, call),
        },
        message: `${refused} ${notDone}`,
      }),
    );
});

/**
 * What `nemia inbox queue` did: the card as it now reads, its file, and — once queued — its place in the queue's order, how many are in
 * it, and the repository its factory works on for its workflow (`factoryRepo`), null when it names none or the card is not queued.
 */
export type InboxQueued = {
  card: InboxCard;
  file: string;
  place?: number;
  of?: number;
  was: 'queued' | 'taken back' | 'not queued';
  factoryRepo: string | null;
};

/** What `queueInInbox` answers, as its type says it. */
const queued = (done: InboxQueued) => done;

/**
 * A queue `queueRefusal` refused, by its kind: a card a run's record names, or one already queued, is a `Conflict`; the rest `Invalid`,
 * with the workflows `offered` to name one of.
 */
const queueRefused = (
  { by, message }: NonNullable<ReturnType<typeof queueRefusal>>,
  card: InboxCard,
  startedAs: readonly string[],
  offered: readonly string[] | undefined,
) => {
  const at = { kind: 'Card', name: card.name } as const;
  if (by === 'started')
    return new Conflict({ details: { ...at, users: startedAs, remedies: startedFixes(card.name, card.factory) }, message });
  if (by === 'queued') return new Conflict({ details: { ...at, remedies: queuedFixes(card.name, card.factory) }, message });
  const causes = [{ reason: 'FieldValueRequired', field: 'spec.workflow' }] as const;
  return new Invalid({ details: { ...at, causes, remedies: noWorkflowFixes(queueCall(card.name), offered) }, message });
};

/**
 * Throws what refuses the queue of `card`, in `file`, on `workflow` when one is given: `queueRefusal`'s reasons by their kind
 * (`queueRefused`), then its factory's (`queueFactoryRefusal`), an `Invalid`, by the factories on file and `StoreConfig`'s
 * `defaultFactoryStarts`.
 */
const refuseQueue = Effect.fn('refuseQueue')(function* (card: InboxCard, file: string, workflow: string | undefined) {
  const listed = (yield* readInbox()).find((l) => l.name === card.name);
  const startedAs = listed?.startedAs ?? [];
  const why = queueRefusal(card, startedAs, listed?.queued?.place ?? null, workflow);
  if (why) {
    const filed = yield* factoryOrNone(card.factory).pipe(Effect.orElseSucceed(() => undefined));
    throw queueRefused(why, card, startedAs, filed?.workflows);
  }
  const whyFactory = queueFactoryRefusal(card, file, yield* setting('defaultFactoryStarts'));
  if (whyFactory) {
    throw new Invalid({
      details: {
        kind: 'Card',
        name: card.name,
        causes: [
          { reason: card.factory === DEFAULT_NAMESPACE ? 'FieldValueNotSupported' : 'FieldValueRequired', field: 'metadata.namespace' },
        ],
        remedies: queueFactoryFixes(file, yield* filedNames()),
      },
      message: whyFactory,
    });
  }
});

/**
 * `nemia inbox queue <name>`: the card marked to start on its own, `queued:` the time now, and `workflow:` written over its own when given;
 * `off` takes the mark back, whatever the card's `repo:` names: a card whose repository is gone leaves the queue as any card does. The
 * card's file is written whole, through a hidden file renamed over it, so a pass never reads half a card — and the file keeps the time it
 * was last written, as the rename would give it the time of the queue, and a card has no filing time of its own but its mtime: a board
 * orders its cards by it, and a card queued or taken back would jump to the top of the list. A queue is no edit of the idea. When that time
 * cannot be set back, the queue is written all the same.
 *
 * Refused by name, exit 2, before anything is written: a name that is not a card's (`inboxNameRefusal`), a name with no card (`NotFound`) —
 * naming the cards there are — a card that does not read, and what `queueRefusal` refuses: a card a run's record names and one already
 * queued (`Conflict`), and one with no workflow and none given; then a card that names no factory, unless `StoreConfig`'s
 * `defaultFactoryStarts`, or names the default one (`refuseQueue`), which `off` never asks. A `workflow` given, queued or taken back, is
 * written over the card's own, and refused where it is no workflow's name (`cardWorkflowRefusal`) or, in a factory filed, one it does
 * not attach (`unattachedRefusal`). An old card's `repo:` is kept as it is, never judged. `off` on a card not queued writes nothing, and
 * says so.
 */
export const queueInInbox = Effect.fn('queueInInbox')(function* (name: string, how: { off?: boolean; workflow?: string } = {}) {
  const refused = inboxNameRefusal(name);
  if (refused) {
    return yield* Effect.fail(
      new Invalid({ details: { kind: 'Card', name, causes: [{ reason: 'FieldValueInvalid', field: 'metadata.name' }] }, message: refused }),
    );
  }
  const door = yield* CardDoor;
  const card$ = CardName.read(name);
  const file = yield* door.cards.where(card$);
  const text = yield* door.cards.read(card$);
  if (text === null) {
    return yield* new NotFound({
      details: { kind: 'Card', name, remedies: noCardFixes('inbox queue') },
      message: noCardLine(name, yield* inboxCards()),
    });
  }
  const card = parseInboxCard(`${name}.md`, text);
  if (how.off && card.queued === undefined) return queued({ card, file, was: 'not queued', factoryRepo: null });
  if (how.workflow !== undefined) {
    const refusedWorkflow = cardWorkflowRefusal('--workflow', how.workflow, 'Nothing was queued.');
    if (refusedWorkflow !== undefined)
      return yield* Effect.fail(
        new Invalid({
          details: { kind: 'Card', name, causes: [{ reason: 'FieldValueInvalid', field: 'spec.workflow' }] },
          message: refusedWorkflow,
        }),
      );
    yield* refuseUnattached(
      { workflow: how.workflow, ...(card.factory !== undefined ? { factory: card.factory } : {}) },
      'Nothing was queued.',
      queueCall(name),
      name,
    );
  }
  if (!how.off) yield* refuseQueue(card, file, how.workflow);
  const written = queuedText(card, how.off ? null : new Date().toISOString(), how.workflow);
  yield* door.cards.rewrite(card$, written);
  const now = parseInboxCard(`${name}.md`, written);
  if (how.off) return queued({ card: now, file, was: 'taken back', factoryRepo: null });
  const order = queueOrder(yield* readInbox());
  const place = order.findIndex((l) => l.name === name) + 1;
  const factoryRepo = order.find((l) => l.name === name)?.factoryRepo ?? null;
  return queued({ card: now, file, ...(place ? { place } : {}), of: order.length, was: 'queued', factoryRepo });
});

/** What `nemia delete cards/<name>` did: the card's file removed, or no card of that name, and the cards the inbox has. */
export type InboxDropped = { removed: true; file: string } | { removed: false; cards: string[] };

/**
 * `nemia delete cards/<name>`: a card dropped without being started. Refused, exit 2, for a name that is not a card's
 * (`inboxNameRefusal`). A name with no card is normal — dropped already, or never filed — and says which cards there are.
 */
export const dropFromInbox = Effect.fn('dropFromInbox')(function* (name: string) {
  const refused = inboxNameRefusal(name);
  if (refused) {
    return yield* Effect.fail(
      new Invalid({ details: { kind: 'Card', name, causes: [{ reason: 'FieldValueInvalid', field: 'metadata.name' }] }, message: refused }),
    );
  }
  const door = yield* CardDoor;
  const file = yield* door.cards.where(CardName.read(name));
  const removed = yield* door.cards
    .drop(CardName.read(name))
    .pipe(
      Effect.catchDefect((err) =>
        Effect.die(
          Object.assign(
            new Error(
              `nemia delete cards/<name>: the card ${name} (${file}) could not be removed — ${(err as Error).message}. Nothing was dropped: fix what stops it and drop it again.`,
            ),
            { exitCode: 1 },
          ),
        ),
      ),
    );
  const out: InboxDropped = removed ? { removed: true, file } : { removed: false, cards: yield* inboxCards() };
  return out;
});

/**
 * The name of the card `given` is a path to in the store `home`'s inbox (`cardNameAt`) — any path under the inbox, links resolved — or
 * the card's name `given` says, with or without its `.md`, where the inbox has that card and no file of that name stands where it is
 * typed; else null, for a path outside it and for text: what makes `nemia start <path|name>` go through `startFromInbox`. A card not
 * there at its path is still a card's path, refused by name at start; a name no card has is text.
 * @param home The store's root, whose inbox is read.
 * @param given What was typed: a path, a card's name with or without its `.md`, or any other text.
 */
export const inboxNameAt = Effect.fn('inboxNameAt')(function* (home: string, given: string) {
  const at = cardNameAt(home, given);
  if (at !== null) return at;
  if (inboxNameRefusal(given) !== undefined || fs.existsSync(given)) return null;
  const bare = given.endsWith('.md') ? given.slice(0, -'.md'.length) : undefined;
  const door = yield* CardDoor;
  for (const name of [given, ...(bare ? [bare] : [])])
    if (inboxNameRefusal(name) === undefined && (yield* door.cards.read(CardName.read(name))) !== null) return name;
  return null;
});

/**
 * What the card triggers read on a pass (`Triggering`): every factory's that reads, and when each card of `files` was filed, read once
 * through the Card door; none where no factory has a card trigger.
 * @param files The inbox's entries, each with when it was filed.
 * @param factories The store's factories that read.
 */
export const triggeringOf = Effect.fn('triggeringOf')(function* (files: readonly CardEntry[], factories: Iterable<Factory>) {
  const triggers = everyCardTrigger(yield* StoreRoot, factories);
  if (!triggers.length) return undefined;
  const filed = new Map(files.filter((f) => f.file.endsWith('.md')).map((f) => [f.file.slice(0, -'.md'.length), f.filedAt] as const));
  const triggering: Triggering = { triggers, filedAt: (name) => filed.get(name) ?? null };
  return triggering;
});
